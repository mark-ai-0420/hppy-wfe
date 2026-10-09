import fs from "fs/promises";
import path from "path";
import os from "os";
import { Redis } from "@upstash/redis";
import { WishlistItem, inferProductType } from "@/types/wishlist";
import { INITIAL_WISHLIST_ITEMS } from "@/lib/storage";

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

function getRedisKey(code?: string | null): string {
  const safe = sanitizeCode(code);
  return safe ? `hppy:wishlist:${safe}` : "hppy:wishlist:default";
}

// In serverless environments like Vercel, process.cwd() is read-only.
// Use os.tmpdir() when running on Vercel or AWS Lambda.
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "hppy-wfe-data")
  : path.join(process.cwd(), "data");

export function sanitizeCode(code?: string | null): string | null {
  if (!code) return null;
  const clean = code.trim().toLowerCase();
  if (clean === "default" || clean === "none" || clean === "null") {
    throw new Error("Invalid couple code: reserved identifier");
  }
  if (clean.length > 50) {
    throw new Error("Invalid couple code: maximum length is 50 characters");
  }
  const filtered = clean.replace(/[^a-z0-9_-]/g, "");
  if (!filtered) {
    return null;
  }
  return filtered;
}

function getDataFilePath(code?: string | null): string {
  const safe = sanitizeCode(code);
  return safe ? path.join(DATA_DIR, `wishlist_${safe}.json`) : path.join(DATA_DIR, "wishlist.json");
}

function getLockKey(code?: string | null): string {
  const redis = getRedis();
  return redis ? getRedisKey(code) : getDataFilePath(code);
}

async function ensureDataFile(code?: string | null): Promise<string> {
  const filePath = getDataFilePath(code);
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    let initialContent = JSON.stringify(INITIAL_WISHLIST_ITEMS, null, 2);

    // If running in serverless and creating default file, seed from bundled data/wishlist.json if present
    if (process.env.VERCEL) {
      try {
        const bundledPath = code
          ? path.join(process.cwd(), "data", `wishlist_${sanitizeCode(code)}.json`)
          : path.join(process.cwd(), "data", "wishlist.json");
        const bundled = await fs.readFile(bundledPath, "utf-8");
        if (bundled) {
          initialContent = bundled;
        }
      } catch {
        // Bundled file not found, fall back to initialContent
      }
    }

    // Exclusive write flag 'wx' only creates if the file does not already exist
    await fs.writeFile(
      filePath,
      initialContent,
      { encoding: "utf-8", flag: "wx" }
    );
  } catch (err: unknown) {
    // If the file already exists (EEXIST), do not overwrite it
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") {
      console.warn("ensureDataFile write warning:", err);
    }
  }
  return filePath;
}

export async function readServerItems(
  role?: "wife" | "husband",
  code?: string | null
): Promise<WishlistItem[]> {
  try {
    const redis = getRedis();
    let items: WishlistItem[];

    if (redis) {
      const key = getRedisKey(code);
      const data = await redis.get<WishlistItem[]>(key);
      items = Array.isArray(data) ? data : INITIAL_WISHLIST_ITEMS;
    } else {
      const filePath = await ensureDataFile(code);
      const raw = await fs.readFile(filePath, "utf-8");
      items = JSON.parse(raw);
    }

    if (role === "wife") {
      // Wife View Filter:
      // 1. Exclude secret items (planned as surprises)
      // 2. Exclude items marked purchased or delivered (no spoilers!)
      return items.filter(
        (item) => !item.isSecret && item.status !== "purchased" && item.status !== "delivered"
      );
    }

    return items;
  } catch (error) {
    console.error("Error reading server items:", error);
    throw error;
  }
}

export async function writeServerItems(
  items: WishlistItem[],
  code?: string | null
): Promise<void> {
  const redis = getRedis();
  if (redis) {
    const key = getRedisKey(code);
    await redis.set(key, items);
    return;
  }

  const filePath = await ensureDataFile(code);
  const tempFile = `${filePath}.tmp.${Date.now()}`;
  await fs.writeFile(tempFile, JSON.stringify(items, null, 2), "utf-8");
  await fs.rename(tempFile, filePath);
}

// File-level mutex locks to prevent race conditions during concurrent read-modify-write
const fileLocks = new Map<string, Promise<unknown>>();

function withLock<T>(filePath: string, fn: () => Promise<T>): Promise<T> {
  const currentLock = fileLocks.get(filePath) || Promise.resolve();
  const nextLock = currentLock
    .then(fn, fn)
    .finally(() => {
      if (fileLocks.get(filePath) === nextLock) {
        fileLocks.delete(filePath);
      }
    });

  fileLocks.set(filePath, nextLock);
  return nextLock as Promise<T>;
}

export async function createServerItem(
  itemData: Omit<
    WishlistItem,
    "id" | "createdAt" | "updatedAt" | "priceHistory" | "hasPriceDrop" | "lastCheckedAt"
  >,
  code?: string | null
): Promise<WishlistItem> {
  const lockKey = getLockKey(code);

  return withLock(lockKey, async () => {
    const current = await readServerItems("husband", code);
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
    await writeServerItems(updated, code);
    return newItem;
  });
}

export async function updateServerItem(
  id: string,
  updates: Partial<WishlistItem>,
  code?: string | null
): Promise<WishlistItem | null> {
  const lockKey = getLockKey(code);

  return withLock(lockKey, async () => {
    const current = await readServerItems("husband", code);
    const idx = current.findIndex((i) => i.id === id);
    if (idx === -1) return null;

    const existing = current[idx];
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
    }

    const updatedItem: WishlistItem = {
      ...existing,
      ...updates,
      priceHistory: newHistory,
      hasPriceDrop: hasDrop,
      updatedAt: now,
    };

    current[idx] = updatedItem;
    await writeServerItems(current, code);
    return updatedItem;
  });
}

export async function deleteServerItem(
  id: string,
  code?: string | null
): Promise<boolean> {
  const lockKey = getLockKey(code);

  return withLock(lockKey, async () => {
    const current = await readServerItems("husband", code);
    const filtered = current.filter((i) => i.id !== id);
    if (filtered.length === current.length) return false;

    await writeServerItems(filtered, code);
    return true;
  });
}
