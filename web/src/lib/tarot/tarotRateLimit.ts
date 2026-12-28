export interface RateLimiterOptions {
  limit: number;
  windowMs: number;
  maxKeys: number;
}

export interface RateLimiter {
  tryConsume(key: string, now: number): boolean;
}

interface RateLimitEntry {
  count: number;
  windowStart: number;
}

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const { limit, windowMs, maxKeys } = options;
  const entries = new Map<string, RateLimitEntry>();

  function pruneExpired(now: number): void {
    for (const [key, entry] of entries) {
      if (now - entry.windowStart >= windowMs) {
        entries.delete(key);
      }
    }
  }

  return {
    tryConsume(key: string, now: number): boolean {
      const existing = entries.get(key);
      if (existing !== undefined) {
        if (now - existing.windowStart >= windowMs) {
          entries.delete(key);
          entries.set(key, { count: 1, windowStart: now });
          return true;
        }
        if (existing.count >= limit) {
          return false;
        }
        existing.count += 1;
        return true;
      }

      if (entries.size >= maxKeys) {
        pruneExpired(now);
      }
      if (entries.size >= maxKeys) {
        const oldestKey = entries.keys().next().value;
        if (oldestKey !== undefined) {
          entries.delete(oldestKey);
        }
      }

      entries.set(key, { count: 1, windowStart: now });
      return true;
    },
  };
}
