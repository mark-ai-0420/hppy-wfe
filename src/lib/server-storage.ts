import fs from "fs/promises";
import path from "path";
import os from "os";
import crypto from "crypto";
import { Redis } from "@upstash/redis";
import { WishlistItem, inferProductType } from "@/types/wishlist";

let redisClient: Redis | null = null;

function getRedis(): Redis | null {
  if (redisClient) return redisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token && token !== "[SENSITIVE]") {
    redisClient = new Redis({ url, token });
    return redisClient;
  }
  return null;
}

const RESERVED_CODES = new Set([
  "default",
  "none",
  "null",
  "admin",
  "api",
  "all",
  "system",
  "root",
  "public",
  "shared",
]);

import {
  acquirePinAttempt,
  resetPinFailures,
} from "@/lib/rate-limiter";

const SEQUENTIAL_PATTERNS = [
  // Numbers
  "0123", "1234", "2345", "3456", "4567", "5678", "6789", "7890",
  "9876", "8765", "7654", "6543", "5432", "4321", "3210", "2109",
  // Alphabet ascending
  "abcd", "bcde", "cdef", "defg", "efgh", "fghi", "ghij", "hijk",
  "ijkl", "jklm", "klmn", "lmno", "mnop", "nopq", "opqr", "pqrs",
  "qrst", "rstu", "stuv", "tuvw", "uvwx", "vwxy", "wxyz",
  // Alphabet descending
  "dcba", "edcb", "fedc", "gfed", "hgfe", "ihgf", "jihg", "kjih",
  "lkji", "mlkj", "nmlk", "onml", "ponm", "qpon", "rqpo", "srqp",
  "tsrq", "utsr", "vuts", "wvut", "xwvu", "yxwv", "zyxw",
  // Keyboard walks
  "qwer", "wert", "erty", "rtyu", "tyui", "yuio", "uiop",
  "asdf", "sdfg", "dfgh", "fghj", "ghjk", "hjkl",
  "zxcv", "xcvb", "cvbn", "vbnm",
  // Common keywords
  "password", "welcome", "tracker", "wishlist", "couples",
];

export function sanitizeCode(code?: string | null): string {
  if (!code || typeof code !== "string") {
    throw new Error("Invalid couple code: code is required");
  }
  const clean = code.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{7,49}$/.test(clean)) {
    throw new Error(
      "Invalid couple code: must be 8-50 alphanumeric characters (e.g. mark-and-wife or hw-8f3a9b2c4e1d)"
    );
  }
  if (RESERVED_CODES.has(clean)) {
    throw new Error("Invalid couple code: reserved identifier");
  }
  // Reject sequential or keyboard walk patterns
  for (const seq of SEQUENTIAL_PATTERNS) {
    if (clean.includes(seq)) {
      throw new Error("Invalid couple code: code is too predictable or easily guessable");
    }
  }
  // Reject repeating single characters of length >= 3 (e.g. aaa, 111)
  if (/(.)\1{2,}/.test(clean)) {
    throw new Error("Invalid couple code: code is too predictable or easily guessable");
  }
  // Reject repeating substring chunks of length >= 3 (e.g. abcdabcd, qwerqwer)
  if (/([a-z0-9]{3,})\1+/.test(clean)) {
    throw new Error("Invalid couple code: code is too predictable or easily guessable");
  }
  const uniqueChars = new Set(clean.replace(/[-_]/g, "")).size;
  if (uniqueChars < 4) {
    throw new Error("Invalid couple code: code lacks sufficient randomness");
  }
  return clean;
}

function getRedisKey(code: string): string {
  const safe = sanitizeCode(code);
  return `hppy:wishlist:${safe}`;
}

// In serverless environments like Vercel, process.cwd() is read-only.
// Use os.tmpdir() when running on Vercel or AWS Lambda.
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "hppy-wfe-data")
  : path.join(process.cwd(), "data");

const EPOCH_FILE = path.join(DATA_DIR, ".epoch");

async function getLocalFsEpoch(): Promise<string> {
  try {
    const raw = await fs.readFile(EPOCH_FILE, "utf-8");
    return raw.trim() || "0";
  } catch {
    return "0";
  }
}

async function bumpLocalFsEpoch(): Promise<string> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const newEpoch = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tempEpoch = `${EPOCH_FILE}.tmp.${Date.now()}`;
  await fs.writeFile(tempEpoch, newEpoch, "utf-8");
  await fs.rename(tempEpoch, EPOCH_FILE);
  return newEpoch;
}

function getDataFilePath(code: string): string {
  const safe = sanitizeCode(code);
  return path.join(DATA_DIR, `wishlist_${safe}.json`);
}

function getLockKey(code: string): string {
  const redis = getRedis();
  return redis ? getRedisKey(code) : getDataFilePath(code);
}

async function ensureDataFile(code: string): Promise<string> {
  const filePath = getDataFilePath(code);
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const initialContent = JSON.stringify([], null, 2);
    // Exclusive write flag 'wx' only creates if the file does not already exist
    await fs.writeFile(
      filePath,
      initialContent,
      { encoding: "utf-8", flag: "wx" }
    );
  } catch (err: unknown) {
    // If the file already exists (EEXIST), do not overwrite it
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") {
      console.warn("ensureDataFile write warning: failed to initialize data file");
    }
  }
  return filePath;
}

function getPinRedisKey(code: string): string {
  const safe = sanitizeCode(code);
  return `hppy:pin:${safe}`;
}

function getPinFilePath(code: string): string {
  const safe = sanitizeCode(code);
  return path.join(DATA_DIR, `pin_${safe}.json`);
}

function hashPin(pin: string, code: string): string {
  return crypto.createHash("sha256").update(`${pin.trim()}:${code}`).digest("hex");
}

export async function setHusbandPin(code: string, pin: string): Promise<void> {
  const safeCode = sanitizeCode(code);
  const trimmed = pin.trim();
  if (!/^[0-9]{4,8}$/.test(trimmed)) {
    throw new Error("Invalid PIN: must be 4 to 8 numeric digits");
  }
  const hash = hashPin(trimmed, safeCode);
  const redis = getRedis();
  if (redis) {
    await redis.set(getPinRedisKey(safeCode), hash);
    return;
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(getPinFilePath(safeCode), JSON.stringify({ hash }), "utf-8");
}

export async function setHusbandPinIfAbsent(code: string, pin: string): Promise<boolean> {
  const safeCode = sanitizeCode(code);
  const trimmed = pin.trim();
  if (!/^[0-9]{4,8}$/.test(trimmed)) {
    throw new Error("Invalid PIN: must be 4 to 8 numeric digits");
  }
  const hash = hashPin(trimmed, safeCode);
  const redis = getRedis();
  if (redis) {
    const res = await redis.set(getPinRedisKey(safeCode), hash, { nx: true });
    return res === "OK";
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.writeFile(getPinFilePath(safeCode), JSON.stringify({ hash }), {
      encoding: "utf-8",
      flag: "wx",
    });
    return true;
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") {
      return false;
    }
    throw err;
  }
}

export async function hasHusbandPin(code: string): Promise<boolean> {
  const safeCode = sanitizeCode(code);
  const redis = getRedis();
  if (redis) {
    const val = await redis.get<string>(getPinRedisKey(safeCode));
    return Boolean(val);
  }
  try {
    const raw = await fs.readFile(getPinFilePath(safeCode), "utf-8");
    const parsed = JSON.parse(raw);
    return Boolean(parsed?.hash);
  } catch {
    return false;
  }
}

export async function verifyHusbandPin(code: string, pin?: string | null): Promise<boolean> {
  const safeCode = sanitizeCode(code);
  const redis = getRedis();
  let storedHash: string | null = null;
  if (redis) {
    storedHash = await redis.get<string>(getPinRedisKey(safeCode));
  } else {
    try {
      const raw = await fs.readFile(getPinFilePath(safeCode), "utf-8");
      const parsed = JSON.parse(raw);
      storedHash = typeof parsed?.hash === "string" ? parsed.hash : null;
    } catch {
      storedHash = null;
    }
  }

  // If no PIN has been set yet on this space, verification always fails.
  // PIN enrollment must be performed explicitly via setHusbandPinIfAbsent / /api/pin.
  if (!storedHash) {
    return false;
  }

  if (!pin || typeof pin !== "string") {
    return false;
  }

  const computedHash = hashPin(pin, safeCode);
  const a = Buffer.from(computedHash);
  const b = Buffer.from(storedHash);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function authenticateHusbandPin(
  code: string,
  ip: string,
  pin?: string | null
): Promise<{ authorized: boolean; locked?: boolean; retryAfterSeconds?: number }> {
  const safeCode = sanitizeCode(code);

  // 1. Atomic attempt admission: consume quota BEFORE crypto verification
  const admission = await acquirePinAttempt(safeCode, ip);
  if (!admission.allowed) {
    return {
      authorized: false,
      locked: true,
      retryAfterSeconds: admission.retryAfterSeconds,
    };
  }

  // 2. Only admitted attempts reach verification
  const isAuth = await verifyHusbandPin(safeCode, pin);
  if (isAuth) {
    await resetPinFailures(safeCode, ip);
    return { authorized: true };
  }

  return {
    authorized: false,
    locked: false,
  };
}

export async function readServerItems(
  role?: "wife" | "husband",
  code?: string | null,
  isHusbandAuthenticated = false
): Promise<WishlistItem[]> {
  const safeCode = sanitizeCode(code);
  try {
    const redis = getRedis();
    let items: WishlistItem[];

    if (redis) {
      const key = getRedisKey(safeCode);
      const data = await redis.get<WishlistItem[]>(key);
      if (data !== null && !Array.isArray(data)) {
        throw new Error(
          "Invalid storage data in Redis: expected an array"
        );
      }
      items = Array.isArray(data) ? data : [];
    } else {
      const filePath = await ensureDataFile(safeCode);
      let raw: string;
      try {
        raw = await fs.readFile(filePath, "utf-8");
      } catch {
        throw new Error("Failed to read wishlist storage file");
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new Error("Corrupted storage file: failed to parse wishlist JSON");
      }
      if (!Array.isArray(parsed)) {
        throw new Error(
          "Invalid storage data: expected an array"
        );
      }
      items = parsed;
    }

    if (role !== "husband" || !isHusbandAuthenticated) {
      // Wife View / Non-authenticated Filter:
      // 1. Exclude secret items (planned as surprises)
      // 2. Exclude items marked purchased or delivered (no spoilers!)
      return items.filter(
        (item) => !item.isSecret && item.status !== "purchased" && item.status !== "delivered"
      );
    }

    return items;
  } catch {
    console.error("Error reading server items: storage read failed");
    throw new Error("Failed to read server items");
  }
}

export interface LockContext {
  token: string;
  lockKey: string;
  epoch: string;
}

export async function writeServerItems(
  items: WishlistItem[],
  code?: string | null,
  lockContext?: LockContext
): Promise<void> {
  const safeCode = sanitizeCode(code);
  const redis = getRedis();
  if (redis) {
    const key = getRedisKey(safeCode);
    if (lockContext) {
      // Atomic Lua check:
      // KEYS[1] = wishlist key ("hppy:wishlist:<safe>")
      // KEYS[2] = lock key ("hppy:lock:<lockName>")
      // KEYS[3] = epoch key ("hppy:epoch")
      // ARGV[1] = JSON items
      // ARGV[2] = lock token
      // ARGV[3] = expected epoch
      const fencedWriteScript = `
        local currentLock = redis.call("get", KEYS[2])
        if currentLock ~= ARGV[2] then
          return -1
        end
        local currentEpoch = redis.call("get", KEYS[3]) or "0"
        if tostring(currentEpoch) ~= tostring(ARGV[3]) then
          return -2
        end
        redis.call("set", KEYS[1], ARGV[1])
        return 1
      `;
      const res = await redis.eval(
        fencedWriteScript,
        [key, lockContext.lockKey, "hppy:epoch"],
        [JSON.stringify(items), lockContext.token, lockContext.epoch]
      );
      if (res === -1) {
        throw new Error("Storage write rejected: lease expired or owned by another worker");
      }
      if (res === -2) {
        throw new Error("Storage write rejected: database was cleared during operation");
      }
      return;
    }

    await redis.set(key, items);
    return;
  }

  const filePath = await ensureDataFile(safeCode);
  const fileContent = JSON.stringify(items, null, 2);
  const tempFile = `${filePath}.tmp.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
  await fs.writeFile(tempFile, fileContent, "utf-8");
  if (lockContext) {
    const preRenameEpoch = await getLocalFsEpoch();
    if (lockContext.epoch !== preRenameEpoch) {
      await fs.unlink(tempFile).catch(() => {});
      throw new Error("Storage write rejected: local database was cleared during operation");
    }
  }
  await fs.rename(tempFile, filePath);
  if (lockContext) {
    const postRenameEpoch = await getLocalFsEpoch();
    if (lockContext.epoch !== postRenameEpoch) {
      const currentContent = await fs.readFile(filePath, "utf-8").catch(() => null);
      if (currentContent === fileContent) {
        await fs.unlink(filePath).catch(() => {});
      }
      throw new Error("Storage write rejected: local database was cleared during operation");
    }
  }
}

// Distributed and process mutex locks to prevent race conditions during concurrent read-modify-write
const fileLocks = new Map<string, Promise<unknown>>();
const activeExecutions = new Set<Promise<unknown>>();
let localClearPromise: Promise<void> | null = null;

async function acquireDistributedLock(
  lockName: string,
  ttlSeconds = 15,
  maxWaitMs = 5000
): Promise<{ release: () => Promise<void>; context?: LockContext }> {
  const redis = getRedis();
  if (!redis) {
    const fsEpoch = await getLocalFsEpoch();
    return {
      release: async () => {},
      context: { token: "local", lockKey: lockName, epoch: fsEpoch },
    };
  }

  const token = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const fullLockKey = `hppy:lock:${lockName}`;
  const start = Date.now();

  // Atomic Lua script to check maintenance, acquire lock with NX/EX, and capture current epoch
  const acquireScript = `
    if ARGV[3] ~= "global_clear" then
      local isClearing = redis.call("get", "hppy:lock:global_clear")
      if isClearing then
        return {"BUSY"}
      end
    end
    if redis.call("set", KEYS[1], ARGV[1], "NX", "EX", tonumber(ARGV[2])) then
      local epoch = redis.call("get", "hppy:epoch") or "0"
      return {"OK", tostring(epoch)}
    else
      return {"LOCKED"}
    end
  `;

  while (Date.now() - start < maxWaitMs) {
    try {
      const res = await redis.eval(
        acquireScript,
        [fullLockKey],
        [token, String(ttlSeconds), lockName]
      ) as unknown;

      const [status, epochVal] = Array.isArray(res) ? (res as [string, string?]) : [res];

      if (status === "BUSY") {
        throw new Error("Storage operation temporarily unavailable: database maintenance in progress");
      }

      if (status === "OK") {
        const epoch = String(epochVal ?? "0");

        // Periodic lease renewal (heartbeat) while worker holds the lock
        let renewTimer: NodeJS.Timeout | null = null;
        if (ttlSeconds > 1) {
          renewTimer = setInterval(async () => {
            try {
              const renewScript = `
                if redis.call("get", KEYS[1]) == ARGV[1] then
                  return redis.call("expire", KEYS[1], tonumber(ARGV[2]))
                else
                  return 0
                end
              `;
              await redis.eval(renewScript, [fullLockKey], [token, String(ttlSeconds)]);
            } catch {
              // ignore renewal error
            }
          }, Math.max(1000, Math.floor((ttlSeconds * 1000) / 3)));
        }

        const release = async () => {
          if (renewTimer) {
            clearInterval(renewTimer);
            renewTimer = null;
          }
          try {
            // Atomic token-checked release via Lua script
            const releaseScript = `
              if redis.call("get", KEYS[1]) == ARGV[1] then
                return redis.call("del", KEYS[1])
              else
                return 0
              end
            `;
            await redis.eval(releaseScript, [fullLockKey], [token]);
          } catch {
            // ignore release failures
          }
        };

        return {
          release,
          context: { token, lockKey: fullLockKey, epoch },
        };
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("database maintenance")) {
        throw err;
      }
      console.error("Redis lock error:", err);
      throw new Error("Storage lock service unavailable");
    }
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 40));
  }

  // Fail-closed to prevent concurrent write races
  throw new Error("Storage operation timeout: concurrent update in progress");
}

function withLock<T>(lockKey: string, fn: (ctx?: LockContext) => Promise<T>): Promise<T> {
  const isClear = lockKey === "global_clear";

  const execute = async (): Promise<T> => {
    // If not clearing, wait if a local clear operation is currently running
    while (!isClear && localClearPromise) {
      await localClearPromise;
    }

    const { release, context } = await acquireDistributedLock(lockKey);
    let executionPromise: Promise<T> | null = null;
    try {
      executionPromise = fn(context);
      if (!isClear) {
        activeExecutions.add(executionPromise);
      }
      return await executionPromise;
    } finally {
      if (!isClear && executionPromise) {
        activeExecutions.delete(executionPromise);
      }
      await release();
    }
  };

  const currentLock = fileLocks.get(lockKey) || Promise.resolve();
  const nextLock = currentLock
    .then(execute, execute)
    .finally(() => {
      if (fileLocks.get(lockKey) === nextLock) {
        fileLocks.delete(lockKey);
      }
    });

  fileLocks.set(lockKey, nextLock);
  return nextLock as Promise<T>;
}

export async function createServerItem(
  itemData: Omit<
    WishlistItem,
    "id" | "createdAt" | "updatedAt" | "priceHistory" | "hasPriceDrop" | "lastCheckedAt"
  >,
  code?: string | null
): Promise<WishlistItem> {
  const safeCode = sanitizeCode(code);
  const lockKey = getLockKey(safeCode);

  return withLock(lockKey, async (ctx) => {
    const current = await readServerItems("husband", safeCode, true);
    if (current.length >= 200) {
      throw new Error("Wishlist capacity limit reached (maximum 200 items per couple space)");
    }
    const now = new Date().toISOString();
    const id = "item-" + Date.now() + "-" + Math.random().toString(36).substring(2, 6);

    const newItem: WishlistItem = {
      ...itemData,
      id,
      productType: itemData.productType || inferProductType(itemData.title, itemData.url),
      isStarred: Boolean(itemData.isStarred),
      priceHistory: [
        {
          id: "p-" + Date.now(),
          itemId: id,
          price: itemData.currentPrice,
          date: now.split("T")[0],
        },
      ],
      hasPriceDrop: itemData.currentPrice < itemData.originalPrice,
      lastCheckedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    const updated = [newItem, ...current];
    await writeServerItems(updated, safeCode, ctx);
    return newItem;
  });
}

export async function updateServerItem(
  id: string,
  updates: Partial<WishlistItem>,
  code?: string | null,
  isHusbandAuth = false
): Promise<WishlistItem | null> {
  const safeCode = sanitizeCode(code);
  const lockKey = getLockKey(safeCode);

  return withLock(lockKey, async (ctx) => {
    const current = await readServerItems("husband", safeCode, true);
    const idx = current.findIndex((i) => i.id === id);
    if (idx === -1) return null;

    const existing = current[idx];

    // Atomic permission verification inside lock
    const isExistingSensitive =
      existing.isSecret ||
      existing.status === "purchased" ||
      existing.status === "delivered";

    const isUpdatingSensitive =
      updates.isSecret !== undefined ||
      updates.status === "purchased" ||
      updates.status === "delivered";

    if ((isExistingSensitive || isUpdatingSensitive) && !isHusbandAuth) {
      throw new Error("Husband HQ Passcode required to modify this item.");
    }

    const now = new Date().toISOString();

    let newHistory = existing.priceHistory;

    const finalCurrent = updates.currentPrice !== undefined ? updates.currentPrice : existing.currentPrice;
    const finalOriginal = updates.originalPrice !== undefined ? updates.originalPrice : existing.originalPrice;
    const hasDrop = finalCurrent < finalOriginal;

    if (
      updates.currentPrice !== undefined &&
      updates.currentPrice !== existing.currentPrice
    ) {
      newHistory = [
        ...existing.priceHistory,
        {
          id: "p-" + Date.now(),
          itemId: id,
          price: updates.currentPrice,
          date: now.split("T")[0],
        },
      ];
      // Bound price history size to avoid unbounded memory growth
      if (newHistory.length > 50) {
        newHistory = newHistory.slice(-50);
      }
    }

    const updatedItem: WishlistItem = {
      ...existing,
      ...updates,
      priceHistory: newHistory,
      hasPriceDrop: hasDrop,
      updatedAt: now,
    };

    current[idx] = updatedItem;
    await writeServerItems(current, safeCode, ctx);
    return updatedItem;
  });
}

export async function deleteServerItem(
  id: string,
  code?: string | null,
  isHusbandAuth = false
): Promise<boolean> {
  const safeCode = sanitizeCode(code);
  const lockKey = getLockKey(safeCode);

  return withLock(lockKey, async (ctx) => {
    const current = await readServerItems("husband", safeCode, true);
    const existing = current.find((i) => i.id === id);
    if (!existing) return false;

    // Atomic permission verification inside lock
    const isExistingSensitive =
      existing.isSecret ||
      existing.status === "purchased" ||
      existing.status === "delivered";

    if (isExistingSensitive && !isHusbandAuth) {
      throw new Error("Husband HQ Passcode required to delete this item.");
    }

    const filtered = current.filter((i) => i.id !== id);
    await writeServerItems(filtered, safeCode, ctx);
    return true;
  });
}

export async function clearAllServerItems(): Promise<{ success: boolean; clearedCount: number }> {
  return withLock("global_clear", async (ctx) => {
    // Set up local barrier so new local mutations wait until clear finishes
    let notifyClearDone: () => void = () => {};
    localClearPromise = new Promise<void>((resolve) => {
      notifyClearDone = resolve;
    });

    try {
      // Drain and wait ONLY for operations actively executing their critical section!
      // Any queued operations waiting for locks are held at localClearPromise outside activeExecutions.
      if (activeExecutions.size > 0) {
        await Promise.allSettled(Array.from(activeExecutions));
      }

      const redis = getRedis();

      if (redis) {
        if (!ctx?.token) {
          throw new Error("Missing lock context for clear operation");
        }

        // Atomic Lua clear script: verifies token, increments epoch, and deletes wishlist keys atomically
        const atomicClearScript = `
          local currentLock = redis.call("get", KEYS[1])
          if currentLock ~= ARGV[1] then
            return -1
          end
          redis.call("incr", "hppy:epoch")
          local keys = redis.call("keys", "hppy:wishlist:*")
          local count = 0
          for _, k in ipairs(keys) do
            if redis.call("del", k) == 1 then
              count = count + 1
            end
          end
          local pinKeys = redis.call("keys", "hppy:pin:*")
          for _, pk in ipairs(pinKeys) do
            redis.call("del", pk)
          end
          return count
        `;

        const res = (await redis.eval(
          atomicClearScript,
          [ctx.lockKey],
          [ctx.token]
        )) as number;

        if (res === -1) {
          throw new Error("Clear operation rejected: global clear lease expired");
        }

        // Best-effort cleanup of local files in dev; do not fail if filesystem is read-only (e.g. Vercel)
        try {
          await bumpLocalFsEpoch();
          const files = await fs.readdir(DATA_DIR);
          for (const file of files) {
            if ((file.startsWith("wishlist") || file.startsWith("pin_")) && file.endsWith(".json")) {
              await fs.unlink(path.join(DATA_DIR, file)).catch(() => {});
            }
          }
        } catch {
          // Ignore local filesystem errors in serverless/read-only environments
        }

        // Final verification that the global clear lock was not lost
        const currentLock = await redis.get(ctx.lockKey);
        if (currentLock !== ctx.token) {
          throw new Error("Clear operation timed out: global lock lease expired during execution");
        }

        return { success: true, clearedCount: res };
      }

      // Local filesystem mode (when Redis is not configured):
      await bumpLocalFsEpoch();
      let count = 0;

      try {
        const files = await fs.readdir(DATA_DIR);
        for (const file of files) {
          if ((file.startsWith("wishlist") || file.startsWith("pin_")) && file.endsWith(".json")) {
            try {
              await fs.unlink(path.join(DATA_DIR, file));
              if (file.startsWith("wishlist")) {
                count++;
              }
            } catch (unlinkErr: unknown) {
              if ((unlinkErr as NodeJS.ErrnoException).code !== "ENOENT") {
                throw unlinkErr;
              }
            }
          }
        }
      } catch (err: unknown) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
          throw err;
        }
      }

      return { success: true, clearedCount: count };
    } finally {
      localClearPromise = null;
      notifyClearDone();
    }
  });
}
