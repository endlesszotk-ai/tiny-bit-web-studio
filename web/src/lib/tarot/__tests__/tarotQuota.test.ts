import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, it } from "node:test";
import { POST } from "../../../app/api/tarot/route.ts";
import { createTarotQuota } from "../tarotQuota.ts";

const THREE_CARDS = [
  { position: 1, cardId: 0, reversed: false },
  { position: 2, cardId: 1, reversed: false },
  { position: 3, cardId: 2, reversed: false },
];

const UPSTASH_URL = "https://redis.example.test";
const UPSTASH_TOKEN = "upstash-secret-token";

let originalFetch: typeof globalThis.fetch;
let originalApiKey: string | undefined;
let originalUpstashUrl: string | undefined;
let originalUpstashToken: string | undefined;
let originalWarn: typeof console.warn;
let originalError: typeof console.error;

beforeEach(() => {
  originalFetch = globalThis.fetch;
  originalApiKey = process.env.GEMINI_API_KEY;
  originalUpstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  originalUpstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  originalWarn = console.warn;
  originalError = console.error;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = originalApiKey;
  }
  if (originalUpstashUrl === undefined) {
    delete process.env.UPSTASH_REDIS_REST_URL;
  } else {
    process.env.UPSTASH_REDIS_REST_URL = originalUpstashUrl;
  }
  if (originalUpstashToken === undefined) {
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  } else {
    process.env.UPSTASH_REDIS_REST_TOKEN = originalUpstashToken;
  }
  console.warn = originalWarn;
  console.error = originalError;
});

describe("tarotQuota", () => {
  it("Upstash allow posts INCR+EXPIRE NX to multi-exec with hashed IP key", async () => {
    const calls: Array<{ url: string; auth: string | null; body: unknown }> = [];
    const fetchImpl: typeof globalThis.fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(input),
        auth: headers.get("authorization"),
        body: JSON.parse(String(init?.body)),
      });
      return new Response(JSON.stringify([{ result: 1 }, { result: 1 }]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const quota = createTarotQuota({
      env: {
        UPSTASH_REDIS_REST_URL: UPSTASH_URL,
        UPSTASH_REDIS_REST_TOKEN: UPSTASH_TOKEN,
      },
      fetchImpl,
      perIpLimit: 20,
      globalLimit: 200,
    });

    const ip = "198.51.100.42";
    const expectedIpKey = `tarot:ip:${createHash("sha256").update(ip).digest("hex")}`;
    const result = await quota.consume(ip, Date.now());

    assert.deepEqual(result, { allowed: true, store: "upstash" });
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, `${UPSTASH_URL}/multi-exec`);
    assert.equal(calls[0].auth, `Bearer ${UPSTASH_TOKEN}`);
    assert.deepEqual(calls[0].body, [
      ["INCR", expectedIpKey],
      ["EXPIRE", expectedIpKey, "86400", "NX"],
    ]);
    assert.ok(!JSON.stringify(calls[0].body).includes(ip));
    assert.equal(calls[1].url, `${UPSTASH_URL}/multi-exec`);
    assert.deepEqual(calls[1].body, [
      ["INCR", "tarot:global"],
      ["EXPIRE", "tarot:global", "86400", "NX"],
    ]);
  });

  it("Upstash per-IP limit rejects without incrementing global key", async () => {
    const calledKeys: string[] = [];
    const fetchImpl: typeof globalThis.fetch = async (_input, init) => {
      const commands = JSON.parse(String(init?.body)) as Array<[string, string]>;
      calledKeys.push(commands[0][1]);
      return new Response(JSON.stringify([{ result: 21 }, { result: 0 }]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const quota = createTarotQuota({
      env: {
        UPSTASH_REDIS_REST_URL: UPSTASH_URL,
        UPSTASH_REDIS_REST_TOKEN: UPSTASH_TOKEN,
      },
      fetchImpl,
      perIpLimit: 20,
      globalLimit: 200,
    });

    const result = await quota.consume("198.51.100.77", Date.now());
    assert.deepEqual(result, {
      allowed: false,
      store: "upstash",
      reason: "rate_limited",
    });
    assert.equal(calledKeys.length, 1);
    assert.ok(calledKeys[0].startsWith("tarot:ip:"));
  });

  it("Upstash global cap rejects after per-IP check passes", async () => {
    let step = 0;
    const fetchImpl: typeof globalThis.fetch = async () => {
      step += 1;
      const count = step === 1 ? 1 : 201;
      return new Response(JSON.stringify([{ result: count }, { result: 0 }]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const quota = createTarotQuota({
      env: {
        UPSTASH_REDIS_REST_URL: UPSTASH_URL,
        UPSTASH_REDIS_REST_TOKEN: UPSTASH_TOKEN,
      },
      fetchImpl,
      perIpLimit: 20,
      globalLimit: 200,
    });

    const result = await quota.consume("198.51.100.88", Date.now());
    assert.deepEqual(result, {
      allowed: false,
      store: "upstash",
      reason: "global_cap",
    });
    assert.equal(step, 2);
  });

  it("Upstash HTTP error, thrown fetch, and malformed body fail closed", async () => {
    const failureStubs: Array<typeof globalThis.fetch> = [
      async () => new Response("error", { status: 503 }),
      async () => {
        throw new Error("network down");
      },
      async () =>
        new Response(JSON.stringify({ unexpected: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    ];

    for (const fetchImpl of failureStubs) {
      const quota = createTarotQuota({
        env: {
          UPSTASH_REDIS_REST_URL: UPSTASH_URL,
          UPSTASH_REDIS_REST_TOKEN: UPSTASH_TOKEN,
        },
        fetchImpl,
      });

      const result = await quota.consume("198.51.100.99", Date.now());
      assert.deepEqual(result, {
        allowed: false,
        store: "upstash",
        reason: "upstream_error",
      });
    }
  });

  it("memory mode enforces per-IP limit without Upstash env", async () => {
    const quota = createTarotQuota({
      env: {},
      perIpLimit: 2,
      globalLimit: 10,
    });

    const now = 1_700_000_000_000;
    assert.deepEqual(await quota.consume("10.0.0.1", now), {
      allowed: true,
      store: "memory",
    });
    assert.deepEqual(await quota.consume("10.0.0.1", now), {
      allowed: true,
      store: "memory",
    });
    assert.deepEqual(await quota.consume("10.0.0.1", now), {
      allowed: false,
      store: "memory",
      reason: "rate_limited",
    });
    assert.deepEqual(await quota.consume("10.0.0.2", now), {
      allowed: true,
      store: "memory",
    });
  });

  it("memory mode enforces global cap without Upstash env", async () => {
    const quota = createTarotQuota({
      env: {},
      perIpLimit: 5,
      globalLimit: 3,
    });

    const now = 1_700_000_000_000;
    assert.deepEqual(await quota.consume("10.0.1.1", now), {
      allowed: true,
      store: "memory",
    });
    assert.deepEqual(await quota.consume("10.0.1.2", now), {
      allowed: true,
      store: "memory",
    });
    assert.deepEqual(await quota.consume("10.0.1.3", now), {
      allowed: true,
      store: "memory",
    });
    assert.deepEqual(await quota.consume("10.0.1.4", now), {
      allowed: false,
      store: "memory",
      reason: "global_cap",
    });
  });

  it("route emits structured JSON telemetry for every fallback reason without IP or question", async (t) => {
    const logs: Array<{ level: "warn" | "error"; raw: string; parsed: Record<string, unknown> }> = [];
    const capture = (level: "warn" | "error") => (...args: unknown[]) => {
      const raw = args.map(String).join(" ");
      logs.push({
        level,
        raw,
        parsed: JSON.parse(raw) as Record<string, unknown>,
      });
    };
    console.warn = capture("warn");
    console.error = capture("error");

    const secretIp = "203.0.113.250";
    const secretQuestion = "คำถามลับทดสอบtelemetry777";
    const makeReq = (ip: string) =>
      new Request("http://localhost/api/tarot", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": ip,
        },
        body: JSON.stringify({
          topic: "work",
          spread: "three",
          allowReversed: true,
          cards: THREE_CARDS,
          question: secretQuestion,
        }),
      });

    // 1. upstream_error (missing_api_key)
    delete process.env.GEMINI_API_KEY;
    const missingKeyRes = await POST(makeReq(secretIp));
    assert.equal(missingKeyRes.status, 200);
    assert.equal((await missingKeyRes.json()).fallbackReason, "unavailable");

    // 2. upstream_error (quota_store)
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.UPSTASH_REDIS_REST_URL = UPSTASH_URL;
    process.env.UPSTASH_REDIS_REST_TOKEN = UPSTASH_TOKEN;
    globalThis.fetch = async () => new Response("redis down", { status: 500 });
    const quotaErrRes = await POST(makeReq(secretIp));
    assert.equal((await quotaErrRes.json()).fallbackReason, "unavailable");

    // 3. rate_limited
    globalThis.fetch = async () =>
      new Response(JSON.stringify([{ result: 21 }, { result: 0 }]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    const rateRes = await POST(makeReq(secretIp));
    assert.equal((await rateRes.json()).fallbackReason, "rate_limit");

    // 4. global_cap
    let upstashCall = 0;
    globalThis.fetch = async () => {
      upstashCall += 1;
      const count = upstashCall === 1 ? 1 : 201;
      return new Response(JSON.stringify([{ result: count }, { result: 0 }]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    const globalRes = await POST(makeReq(secretIp));
    assert.equal((await globalRes.json()).fallbackReason, "unavailable");

    // 5. schema_invalid (bad JSON from Gemini)
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    globalThis.fetch = async () => new Response("{invalid", { status: 200 });
    const schemaRes = await POST(makeReq("203.0.113.251"));
    assert.equal((await schemaRes.json()).fallbackReason, "unavailable");

    // 6. timeout
    t.mock.timers.enable({ apis: ["setTimeout"] });
    t.after(() => {
      t.mock.timers.reset();
    });
    let markStarted: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    globalThis.fetch = async (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new Error("aborted"));
        });
        markStarted();
      });
    const timeoutPending = POST(makeReq("203.0.113.252"));
    await started;
    t.mock.timers.tick(30_000);
    const timeoutRes = await timeoutPending;
    assert.equal((await timeoutRes.json()).fallbackReason, "timeout");

    const reasons = logs.map((entry) => entry.parsed.reason);
    assert.ok(reasons.includes("upstream_error"));
    assert.ok(reasons.includes("rate_limited"));
    assert.ok(reasons.includes("global_cap"));
    assert.ok(reasons.includes("schema_invalid"));
    assert.ok(reasons.includes("timeout"));

    for (const entry of logs) {
      assert.equal(entry.parsed.event, "tarot_fallback");
      assert.equal(typeof entry.parsed.detail, "string");
      assert.ok(!entry.raw.includes(secretIp));
      assert.ok(!entry.raw.includes("203.0.113.251"));
      assert.ok(!entry.raw.includes("203.0.113.252"));
      assert.ok(!entry.raw.includes(secretQuestion));
      assert.ok(!entry.raw.includes(UPSTASH_TOKEN));
      assert.ok(!entry.raw.includes("test-gemini-key"));
    }

    assert.equal(
      logs.some(
        (entry) =>
          entry.level === "error" &&
          entry.parsed.reason === "upstream_error" &&
          entry.parsed.detail === "quota_store"
      ),
      true
    );
  });
});
