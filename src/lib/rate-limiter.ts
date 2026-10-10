import { Redis } from "@upstash/redis";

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

// In-memory fallback for development or when Redis is unavailable
const memoryRateLimits = new Map<string, { count: number; resetAt: number }>();

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds = 60
): Promise<{ allowed: boolean; remaining: number; resetSeconds: number }> {
  const redis = getRedis();

  if (redis) {
    try {
      const redisKey = `hppy:ratelimit:${key}`;
      // Atomic INCR + EXPIRE via Lua script to avoid orphaned keys without TTL
      const rateLimitScript = `
        local count = redis.call('incr', KEYS[1])
        if count == 1 then
          redis.call('expire', KEYS[1], ARGV[1])
        end
        local ttl = redis.call('ttl', KEYS[1])
        return {count, ttl}
      `;
      const result = (await redis.eval(
        rateLimitScript,
        [redisKey],
        [windowSeconds]
      )) as [number, number];

      const count = result[0];
      const ttl = result[1];
      const resetSeconds = Math.max(1, ttl > 0 ? ttl : windowSeconds);
      const remaining = Math.max(0, limit - count);

      return {
        allowed: count <= limit,
        remaining,
        resetSeconds,
      };
    } catch {
      // Fallback to in-memory on Redis error
    }
  }

  const now = Date.now();
  const entry = memoryRateLimits.get(key);

  // Clean up expired entries periodically
  if (memoryRateLimits.size > 2000) {
    for (const [k, v] of memoryRateLimits.entries()) {
      if (v.resetAt < now) memoryRateLimits.delete(k);
    }
  }

  if (!entry || entry.resetAt < now) {
    memoryRateLimits.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return {
      allowed: true,
      remaining: limit - 1,
      resetSeconds: windowSeconds,
    };
  }

  entry.count += 1;
  const resetSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  const remaining = Math.max(0, limit - entry.count);

  return {
    allowed: entry.count <= limit,
    remaining,
    resetSeconds,
  };
}

// Global PIN brute-force defense across ALL routes and endpoints
const MAX_PIN_FAILURES = 5;
const PIN_LOCKOUT_SECONDS = 300; // 5-minute lockout

/**
 * Atomically acquires permission to attempt a PIN guess.
 * Consumes an attempt quota BEFORE verification occurs to completely eliminate
 * concurrent brute-force race conditions.
 */
export async function acquirePinAttempt(
  coupleCode: string,
  ip: string
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const codeKey = `pin:fail:code:${coupleCode.toLowerCase().trim()}`;
  const ipKey = `pin:fail:ip:${ip}`;

  const redis = getRedis();
  if (redis) {
    try {
      const luaScript = `
        local codeKey = KEYS[1]
        local ipKey = KEYS[2]
        local maxFailures = tonumber(ARGV[1])
        local lockoutSeconds = tonumber(ARGV[2])

        local c1 = redis.call('incr', codeKey)
        if c1 == 1 then redis.call('expire', codeKey, lockoutSeconds) end

        local c2 = redis.call('incr', ipKey)
        if c2 == 1 then redis.call('expire', ipKey, lockoutSeconds) end

        if c1 > maxFailures or c2 > maxFailures then
          local ttl1 = redis.call('ttl', codeKey)
          local ttl2 = redis.call('ttl', ipKey)
          local retry = math.max(ttl1, ttl2)
          if retry <= 0 then retry = lockoutSeconds end
          return {0, retry}
        end

        return {1, 0}
      `;

      const res = (await redis.eval(
        luaScript,
        [`hppy:ratelimit:${codeKey}`, `hppy:ratelimit:${ipKey}`],
        [MAX_PIN_FAILURES, PIN_LOCKOUT_SECONDS]
      )) as [number, number];

      if (res[0] === 0) {
        return { allowed: false, retryAfterSeconds: res[1] };
      }
      return { allowed: true, retryAfterSeconds: 0 };
    } catch (err) {
      // In production with configured Redis, fail closed on PIN attempts to prevent distributed bypass
      console.error("[RateLimiter] Redis error during acquirePinAttempt:", err);
      return { allowed: false, retryAfterSeconds: 60 };
    }
  }

  const now = Date.now();
  let codeEntry = memoryRateLimits.get(codeKey);
  let ipEntry = memoryRateLimits.get(ipKey);

  if (!codeEntry || codeEntry.resetAt < now) {
    codeEntry = { count: 0, resetAt: now + PIN_LOCKOUT_SECONDS * 1000 };
    memoryRateLimits.set(codeKey, codeEntry);
  }
  if (!ipEntry || ipEntry.resetAt < now) {
    ipEntry = { count: 0, resetAt: now + PIN_LOCKOUT_SECONDS * 1000 };
    memoryRateLimits.set(ipKey, ipEntry);
  }

  codeEntry.count += 1;
  ipEntry.count += 1;

  if (codeEntry.count > MAX_PIN_FAILURES || ipEntry.count > MAX_PIN_FAILURES) {
    const retry1 = Math.max(1, Math.ceil((codeEntry.resetAt - now) / 1000));
    const retry2 = Math.max(1, Math.ceil((ipEntry.resetAt - now) / 1000));
    return { allowed: false, retryAfterSeconds: Math.max(retry1, retry2) };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export async function checkPinLockout(
  coupleCode: string,
  ip: string
): Promise<{ locked: boolean; retryAfterSeconds: number }> {
  const codeKey = `pin:fail:code:${coupleCode.toLowerCase().trim()}`;
  const ipKey = `pin:fail:ip:${ip}`;

  const redis = getRedis();
  if (redis) {
    try {
      const codeFailures = (await redis.get<number>(`hppy:ratelimit:${codeKey}`)) || 0;
      const ipFailures = (await redis.get<number>(`hppy:ratelimit:${ipKey}`)) || 0;

      if (codeFailures >= MAX_PIN_FAILURES || ipFailures >= MAX_PIN_FAILURES) {
        const codeTtl = (await redis.ttl(`hppy:ratelimit:${codeKey}`)) || PIN_LOCKOUT_SECONDS;
        const ipTtl = (await redis.ttl(`hppy:ratelimit:${ipKey}`)) || PIN_LOCKOUT_SECONDS;
        const retryAfterSeconds = Math.max(1, Math.max(codeTtl, ipTtl));
        return { locked: true, retryAfterSeconds };
      }
      return { locked: false, retryAfterSeconds: 0 };
    } catch {
      // Fallback
    }
  }

  const now = Date.now();
  const codeEntry = memoryRateLimits.get(codeKey);
  const ipEntry = memoryRateLimits.get(ipKey);

  if (codeEntry && codeEntry.resetAt > now && codeEntry.count >= MAX_PIN_FAILURES) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((codeEntry.resetAt - now) / 1000)),
    };
  }

  if (ipEntry && ipEntry.resetAt > now && ipEntry.count >= MAX_PIN_FAILURES) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((ipEntry.resetAt - now) / 1000)),
    };
  }

  return { locked: false, retryAfterSeconds: 0 };
}

export async function recordPinFailure(
  coupleCode: string,
  ip: string
): Promise<{ locked: boolean; retryAfterSeconds: number }> {
  const codeKey = `pin:fail:code:${coupleCode.toLowerCase().trim()}`;
  const ipKey = `pin:fail:ip:${ip}`;

  // Increment failure counters
  const [codeRes, ipRes] = await Promise.all([
    checkRateLimit(codeKey, MAX_PIN_FAILURES, PIN_LOCKOUT_SECONDS),
    checkRateLimit(ipKey, MAX_PIN_FAILURES, PIN_LOCKOUT_SECONDS),
  ]);

  if (!codeRes.allowed || !ipRes.allowed) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(codeRes.resetSeconds, ipRes.resetSeconds),
    };
  }

  return { locked: false, retryAfterSeconds: 0 };
}

export async function resetPinFailures(coupleCode: string, ip: string): Promise<void> {
  const codeKey = `pin:fail:code:${coupleCode.toLowerCase().trim()}`;
  const ipKey = `pin:fail:ip:${ip}`;

  const redis = getRedis();
  if (redis) {
    try {
      await Promise.all([
        redis.del(`hppy:ratelimit:${codeKey}`),
        redis.del(`hppy:ratelimit:${ipKey}`),
      ]);
    } catch {
      // Fallback
    }
  }

  memoryRateLimits.delete(codeKey);
  memoryRateLimits.delete(ipKey);
}
