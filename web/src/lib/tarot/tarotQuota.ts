import { createHash } from "node:crypto";
import { createRateLimiter } from "./tarotRateLimit.ts";

export const DEFAULT_PER_IP_LIMIT = 20;
export const DEFAULT_GLOBAL_LIMIT = 200;
export const QUOTA_WINDOW_SECONDS = 86_400;
export const QUOTA_WINDOW_MS = QUOTA_WINDOW_SECONDS * 1000;
export const QUOTA_MAX_MEMORY_KEYS = 5000;
export const UPSTASH_TIMEOUT_MS = 2000;

export type QuotaStore = "upstash" | "memory";

export type QuotaResult =
  | { allowed: true; store: QuotaStore }
  | {
      allowed: false;
      store: QuotaStore;
      reason: "rate_limited" | "global_cap" | "upstream_error";
    };

export interface TarotQuotaOptions {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof globalThis.fetch;
  perIpLimit?: number;
  globalLimit?: number;
}

export interface TarotQuota {
  consume(ip: string, now: number): Promise<QuotaResult>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hashIp(ip: string): string {
  return createHash("sha256").update(ip).digest("hex");
}

function readUpstashConfig(
  env: Record<string, string | undefined>
): { url: string; token: string } | null {
  const url = env.UPSTASH_REDIS_REST_URL?.trim() ?? "";
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim() ?? "";
  if (url.length === 0 || token.length === 0) {
    return null;
  }
  return { url: url.replace(/\/+$/, ""), token };
}

async function incrementUpstashKey(
  fetchImpl: typeof globalThis.fetch,
  config: { url: string; token: string },
  key: string
): Promise<number | null> {
  try {
    const res = await fetchImpl(`${config.url}/multi-exec`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, String(QUOTA_WINDOW_SECONDS), "NX"],
      ]),
      signal: AbortSignal.timeout(UPSTASH_TIMEOUT_MS),
    });

    if (!res.ok) {
      return null;
    }

    const body: unknown = await res.json();
    if (!Array.isArray(body) || body.length === 0) {
      return null;
    }

    const first = body[0];
    if (!isRecord(first)) {
      return null;
    }

    if (typeof first.result !== "number" || !Number.isFinite(first.result)) {
      return null;
    }

    return first.result;
  } catch {
    return null;
  }
}

export function createTarotQuota(options: TarotQuotaOptions = {}): TarotQuota {
  const perIpLimit = options.perIpLimit ?? DEFAULT_PER_IP_LIMIT;
  const globalLimit = options.globalLimit ?? DEFAULT_GLOBAL_LIMIT;

  const ipLimiter = createRateLimiter({
    limit: perIpLimit,
    windowMs: QUOTA_WINDOW_MS,
    maxKeys: QUOTA_MAX_MEMORY_KEYS,
  });

  const globalLimiter = createRateLimiter({
    limit: globalLimit,
    windowMs: QUOTA_WINDOW_MS,
    maxKeys: 1,
  });

  return {
    async consume(ip: string, now: number): Promise<QuotaResult> {
      const env = options.env ?? process.env;
      const fetchImpl = options.fetchImpl ?? globalThis.fetch;
      const ipKey = `tarot:ip:${hashIp(ip)}`;
      const globalKey = "tarot:global";
      const upstash = readUpstashConfig(env);

      if (upstash !== null) {
        const ipCount = await incrementUpstashKey(fetchImpl, upstash, ipKey);
        if (ipCount === null) {
          return { allowed: false, store: "upstash", reason: "upstream_error" };
        }
        if (ipCount > perIpLimit) {
          return { allowed: false, store: "upstash", reason: "rate_limited" };
        }

        const globalCount = await incrementUpstashKey(fetchImpl, upstash, globalKey);
        if (globalCount === null) {
          return { allowed: false, store: "upstash", reason: "upstream_error" };
        }
        if (globalCount > globalLimit) {
          return { allowed: false, store: "upstash", reason: "global_cap" };
        }

        return { allowed: true, store: "upstash" };
      }

      if (!ipLimiter.tryConsume(ipKey, now)) {
        return { allowed: false, store: "memory", reason: "rate_limited" };
      }

      if (!globalLimiter.tryConsume(globalKey, now)) {
        return { allowed: false, store: "memory", reason: "global_cap" };
      }

      return { allowed: true, store: "memory" };
    },
  };
}
