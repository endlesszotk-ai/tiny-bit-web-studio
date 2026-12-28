import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildLocalReading } from "../tarotEngine.ts";
import {
  TAROT_DAILY_AI_LIMIT,
  TAROT_STORAGE_KEY,
  loadDailyReading,
  loadMonthlyReading,
  localDateKey,
  localMonthKey,
  parseTarotStore,
  recordAiReading,
  remainingAiReadings,
  saveDailyReading,
  saveMonthlyReading,
} from "../tarotStorage.ts";
import type { SavedTarotReading, TarotStorage } from "../tarotStorage.ts";

function createMemoryStorage(): TarotStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem(key: string): string | null {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
  };
}

function makeDailyReading(cardId = 0): SavedTarotReading {
  const cards = [{ position: 1, cardId, reversed: false }];
  return {
    topic: "today",
    spread: "one",
    allowReversed: false,
    question: "วันนี้ควรโฟกัสอะไร",
    cards,
    response: buildLocalReading({
      topic: "today",
      spread: "one",
      allowReversed: false,
      cards,
    }),
  };
}

function makeMonthlyReading(cardId = 1): SavedTarotReading {
  const cards = [{ position: 1, cardId, reversed: false }];
  return {
    topic: "month",
    spread: "one",
    allowReversed: false,
    question: "ภาพรวมเดือนนี้",
    cards,
    response: buildLocalReading({
      topic: "month",
      spread: "one",
      allowReversed: false,
      cards,
    }),
  };
}

describe("date keys", () => {
  it("formats localDateKey and localMonthKey with zero-padding from local time", () => {
    const date = new Date(2026, 0, 5, 0, 30, 0);
    assert.equal(localDateKey(date), "2026-01-05");
    assert.equal(localMonthKey(date), "2026-01");
  });
});

describe("daily and monthly storage", () => {
  it("round-trips daily reading, refuses second save same day, and expires next day", () => {
    const storage = createMemoryStorage();
    const day1 = new Date(2026, 11, 28, 10, 0, 0);
    const day2 = new Date(2026, 11, 29, 8, 0, 0);
    const first = makeDailyReading(0);
    const second = makeDailyReading(1);

    assert.equal(loadDailyReading(storage, day1), null);
    assert.equal(saveDailyReading(storage, day1, first), true);
    assert.deepEqual(loadDailyReading(storage, day1), first);

    assert.equal(saveDailyReading(storage, day1, second), false);
    assert.deepEqual(loadDailyReading(storage, day1), first);

    assert.equal(loadDailyReading(storage, day2), null);
    assert.equal(saveDailyReading(storage, day2, second), true);
    assert.deepEqual(loadDailyReading(storage, day2), second);
  });

  it("allows overwriting today's daily reading only when replace=true", () => {
    const storage = createMemoryStorage();
    const day = new Date(2026, 11, 28, 10, 0, 0);
    const provisional = makeDailyReading(0);
    const finalReading = makeDailyReading(2);

    assert.equal(saveDailyReading(storage, day, provisional), true);
    assert.equal(saveDailyReading(storage, day, finalReading), false);
    assert.deepEqual(loadDailyReading(storage, day), provisional);

    assert.equal(saveDailyReading(storage, day, finalReading, { replace: true }), true);
    assert.deepEqual(loadDailyReading(storage, day), finalReading);
  });

  it("refuses daily save for non-today topic and monthly save for non-month topic", () => {
    const storage = createMemoryStorage();
    const now = new Date(2026, 11, 28, 12, 0, 0);
    assert.equal(saveDailyReading(storage, now, makeMonthlyReading()), false);
    assert.equal(saveMonthlyReading(storage, now, makeDailyReading()), false);
  });

  it("replaces same month, handles month and year changes, and keeps 12 newest months", () => {
    const storage = createMemoryStorage();
    const dec2026 = new Date(2026, 11, 28, 12, 0, 0);
    const jan2027 = new Date(2027, 0, 1, 0, 5, 0);
    const readingA = makeMonthlyReading(1);
    const readingB = makeMonthlyReading(2);

    assert.equal(saveMonthlyReading(storage, dec2026, readingA), true);
    assert.deepEqual(loadMonthlyReading(storage, dec2026), readingA);
    assert.equal(saveMonthlyReading(storage, dec2026, readingB), true);
    assert.deepEqual(loadMonthlyReading(storage, dec2026), readingB);
    assert.equal(loadMonthlyReading(storage, jan2027), null);

    // Save 14 consecutive months: 2026-01 through 2027-02
    for (let i = 0; i < 14; i += 1) {
      const year = 2026 + Math.floor(i / 12);
      const month = i % 12;
      const date = new Date(year, month, 10, 12, 0, 0);
      assert.equal(saveMonthlyReading(storage, date, makeMonthlyReading(i + 1)), true);
    }

    const stored = parseTarotStore(storage.getItem(TAROT_STORAGE_KEY));
    const keys = Object.keys(stored.months).sort();
    assert.equal(keys.length, 12);
    assert.equal(keys[0], "2026-03");
    assert.equal(keys[11], "2027-02");
  });
});

describe("parseTarotStore validation", () => {
  it("returns empty store for null, corrupt JSON, or wrong version", () => {
    const empty = { version: 1, daily: null, months: {}, usage: null };
    assert.deepEqual(parseTarotStore(null), empty);
    assert.deepEqual(parseTarotStore("{bad json"), empty);
    assert.deepEqual(parseTarotStore(JSON.stringify({ version: 2, daily: null })), empty);
    assert.deepEqual(parseTarotStore("[]"), empty);
  });

  it("drops only tampered entries and ignores invalid or __proto__ month keys", () => {
    const validDaily = makeDailyReading(0);
    const validMonth = makeMonthlyReading(5);
    const tamperedCards = {
      ...validMonth,
      cards: [{ position: 1, cardId: 999, reversed: false }],
    };
    const tamperedPositions = {
      ...validMonth,
      response: {
        ...validMonth.response,
        cardReadings: [{ position: 2, insight: "mismatch" }],
      },
    };

    const raw = JSON.stringify({
      version: 1,
      daily: { dateKey: "2026-12-28", reading: validDaily },
      months: {
        "2026-12": validMonth,
        "2026-11": tamperedCards,
        "2026-10": tamperedPositions,
        "2026-00": validMonth,
        "2026-13": validMonth,
        ["__proto__"]: validMonth,
      },
      usage: { dateKey: "2026-12-28", count: 2 },
    });

    const parsed = parseTarotStore(raw);
    assert.deepEqual(parsed.daily?.reading, validDaily);
    assert.deepEqual(Object.keys(parsed.months), ["2026-12"]);
    assert.deepEqual(parsed.months["2026-12"], validMonth);
    assert.deepEqual(parsed.usage, { dateKey: "2026-12-28", count: 2 });
  });
});

describe("AI usage limit and resilient storage", () => {
  it("enforces TAROT_DAILY_AI_LIMIT and resets on a new day", () => {
    const storage = createMemoryStorage();
    const day1 = new Date(2026, 11, 28, 9, 0, 0);
    const day2 = new Date(2026, 11, 29, 9, 0, 0);

    assert.equal(remainingAiReadings(storage, day1), TAROT_DAILY_AI_LIMIT);
    for (let i = 0; i < TAROT_DAILY_AI_LIMIT; i += 1) {
      assert.equal(recordAiReading(storage, day1), true);
      assert.equal(remainingAiReadings(storage, day1), TAROT_DAILY_AI_LIMIT - (i + 1));
    }
    assert.equal(recordAiReading(storage, day1), false);
    assert.equal(remainingAiReadings(storage, day1), 0);

    assert.equal(remainingAiReadings(storage, day2), TAROT_DAILY_AI_LIMIT);
    assert.equal(recordAiReading(storage, day2), true);
    assert.equal(remainingAiReadings(storage, day2), TAROT_DAILY_AI_LIMIT - 1);
  });

  it("handles null and throwing storage without throwing", () => {
    const now = new Date(2026, 11, 28, 12, 0, 0);
    assert.equal(loadDailyReading(null, now), null);
    assert.equal(loadMonthlyReading(null, now), null);
    assert.equal(saveDailyReading(null, now, makeDailyReading()), false);
    assert.equal(saveMonthlyReading(null, now, makeMonthlyReading()), false);
    assert.equal(remainingAiReadings(null, now), TAROT_DAILY_AI_LIMIT);
    assert.equal(recordAiReading(null, now), false);

    const throwingStorage: TarotStorage = {
      getItem(): string | null {
        throw new Error("storage blocked");
      },
      setItem(): void {
        throw new Error("quota exceeded");
      },
    };
    assert.equal(loadDailyReading(throwingStorage, now), null);
    assert.equal(loadMonthlyReading(throwingStorage, now), null);
    assert.equal(saveDailyReading(throwingStorage, now, makeDailyReading()), false);
    assert.equal(saveMonthlyReading(throwingStorage, now, makeMonthlyReading()), false);
    assert.equal(remainingAiReadings(throwingStorage, now), TAROT_DAILY_AI_LIMIT);
    assert.equal(recordAiReading(throwingStorage, now), false);
  });
});
