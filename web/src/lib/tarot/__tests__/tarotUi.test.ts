import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { TAROT_DECK, TAROT_SPREADS, TAROT_TOPICS } from "../../../data/tarotDeck.ts";
import type { DrawnCard } from "../../../data/tarotDeck.ts";
import { buildLocalReading } from "../tarotEngine.ts";
import {
  TAROT_DAILY_AI_LIMIT,
  recordAiReading,
  remainingAiReadings,
  saveDailyReading,
} from "../tarotStorage.ts";
import type { SavedTarotReading, TarotStorage } from "../tarotStorage.ts";
import { TAROT_PORTFOLIO_HREF, TAROT_PORTFOLIO_LABEL } from "../tarotLinks.ts";
import {
  TAROT_BANNED_TERMS,
  TAROT_CARD_BACK_INDEX,
  TAROT_CREDIT_TEXT,
  TAROT_LOADING_TEXT_ONE,
  TAROT_PRIVACY_NOTE,
  buildProvisionalDailyReading,
  buildTarotRequestPayload,
  containsBannedTerm,
  getAiSkippedNotice,
  getAllowedSpreads,
  getAtlasCell,
  getPreviousStep,
  getReaderPages,
  getYesNoBadgeText,
  parseTarotApiResponse,
  requestTarotReading,
  resolveTopicSelection,
} from "../tarotUi.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const TAROT_LIB_DIR = join(__dirname, "..");
const TAROT_COMPONENTS_DIR = join(__dirname, "..", "..", "..", "components", "town", "tarot");

function createMemoryStorage(): TarotStorage {
  const data = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
  };
}

function createBrokenStorage(): TarotStorage {
  return {
    getItem(): string | null {
      throw new Error("storage blocked");
    },
    setItem(): void {
      throw new Error("storage blocked");
    },
  };
}

const THREE_CARDS: DrawnCard[] = [
  { position: 1, cardId: 0, reversed: false },
  { position: 2, cardId: 1, reversed: true },
  { position: 3, cardId: 2, reversed: false },
];

const ONE_CARD: DrawnCard[] = [{ position: 1, cardId: 0, reversed: false }];

describe("atlas positions", () => {
  it("computes cell coordinates for indices 0, 9, 10, 77, and 78", () => {
    assert.deepEqual(getAtlasCell(0), { index: 0, col: 0, row: 0, x: 0, y: 0, w: 48, h: 80 });
    assert.deepEqual(getAtlasCell(9), { index: 9, col: 9, row: 0, x: 432, y: 0, w: 48, h: 80 });
    assert.deepEqual(getAtlasCell(10), { index: 10, col: 0, row: 1, x: 0, y: 80, w: 48, h: 80 });
    assert.deepEqual(getAtlasCell(77), { index: 77, col: 7, row: 7, x: 336, y: 560, w: 48, h: 80 });
    assert.deepEqual(getAtlasCell(TAROT_CARD_BACK_INDEX), {
      index: 78,
      col: 8,
      row: 7,
      x: 384,
      y: 560,
      w: 48,
      h: 80,
    });
  });

  it("rejects out-of-range and non-integer indices", () => {
    assert.throws(() => getAtlasCell(-1), RangeError);
    assert.throws(() => getAtlasCell(79), RangeError);
    assert.throws(() => getAtlasCell(1.5), RangeError);
  });
});

describe("getAiSkippedNotice", () => {
  it("returns null for gemini readings and specific Thai messages for local fallbacks", () => {
    const base = buildLocalReading({
      topic: "work",
      spread: "three",
      allowReversed: true,
      cards: THREE_CARDS,
      fallbackReason: "unavailable",
    });

    assert.equal(getAiSkippedNotice({ ...base, source: "gemini" }), null);
    assert.equal(
      getAiSkippedNotice({ ...base, source: "local", fallbackReason: "rate_limit" }),
      "รอบนี้ AI ไม่ได้อ่านคำถาม เพราะใช้ครบโควตาของวันนี้แล้ว คำทำนายนี้เป็นความหมายไพ่ทั่วไปครับ"
    );
    assert.equal(
      getAiSkippedNotice({ ...base, source: "local", fallbackReason: "timeout" }),
      "รอบนี้ AI ไม่ได้อ่านคำถาม เพราะตอบช้าเกินเวลา คำทำนายนี้เป็นความหมายไพ่ทั่วไปครับ"
    );
    assert.equal(
      getAiSkippedNotice({ ...base, source: "local", fallbackReason: "unavailable" }),
      "รอบนี้ AI ไม่ได้อ่านคำถาม เพราะเชื่อมต่อไม่ได้ชั่วคราว คำทำนายนี้เป็นความหมายไพ่ทั่วไปครับ"
    );
    assert.equal(
      getAiSkippedNotice({ ...base, source: "local", fallbackReason: undefined }),
      "รอบนี้ AI ไม่ได้อ่านคำถาม เพราะเชื่อมต่อไม่ได้ชั่วคราว คำทำนายนี้เป็นความหมายไพ่ทั่วไปครับ"
    );
  });
});

describe("spreads and step back navigation", () => {
  it("returns expected reader pages for each spread without mutating input", () => {
    const oneInput = [1];
    assert.deepEqual(getReaderPages("one", oneInput), [
      { kind: "card", position: 1 },
      { kind: "summary" },
      { kind: "essence" },
      { kind: "advice" },
    ]);

    const threeInput = [3, 1, 2];
    const threeSnapshot = [...threeInput];
    assert.deepEqual(getReaderPages("three", threeInput), [
      { kind: "card", position: 1 },
      { kind: "card", position: 2 },
      { kind: "card", position: 3 },
      { kind: "summary" },
      { kind: "essence" },
      { kind: "advice" },
    ]);
    assert.deepEqual(threeInput, threeSnapshot);

    const monthInput = [8, 4, 2, 7, 1, 5, 3, 6];
    const monthSnapshot = [...monthInput];
    assert.deepEqual(getReaderPages("month_ahead", monthInput), [
      { kind: "card", position: 1 },
      { kind: "card", position: 5 },
      { kind: "card", position: 2 },
      { kind: "card", position: 6 },
      { kind: "card", position: 3 },
      { kind: "card", position: 7 },
      { kind: "card", position: 4 },
      { kind: "card", position: 8 },
      { kind: "summary" },
      { kind: "essence" },
      { kind: "advice" },
    ]);
    assert.deepEqual(monthInput, monthSnapshot);

    assert.deepEqual(getReaderPages("month_ahead", [2, 6, 1]), [
      { kind: "card", position: 1 },
      { kind: "card", position: 2 },
      { kind: "card", position: 6 },
      { kind: "summary" },
      { kind: "essence" },
      { kind: "advice" },
    ]);

    const celticInput = [10, 4, 2, 8, 1, 9, 6, 3, 7, 5];
    const celticPages = getReaderPages("celtic", celticInput);
    assert.equal(celticPages.length, 13);
    assert.deepEqual(
      celticPages.slice(0, 10),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((position) => ({ kind: "card", position }))
    );
    assert.deepEqual(celticPages.slice(10), [
      { kind: "summary" },
      { kind: "essence" },
      { kind: "advice" },
    ]);
  });

  it("returns allowed spreads with recommended one first", () => {
    assert.deepEqual(getAllowedSpreads("today"), ["one"]);
    assert.deepEqual(getAllowedSpreads("month"), ["month_ahead", "celtic", "three"]);
    assert.deepEqual(getAllowedSpreads("work"), ["three", "celtic", "yes_no"]);
    assert.deepEqual(getAllowedSpreads("finance"), ["three", "celtic", "yes_no"]);
    assert.deepEqual(getAllowedSpreads("love"), ["three", "celtic", "yes_no"]);
  });

  it("returns expected previous step across the new card flow", () => {
    assert.equal(getPreviousStep("desk"), null);
    assert.equal(getPreviousStep("shuffle"), "desk");
    assert.equal(getPreviousStep("pick", false), "desk");
    assert.equal(getPreviousStep("pick", true), null);
    assert.equal(getPreviousStep("reveal"), null);
    assert.equal(getPreviousStep("result"), null);
  });
});

describe("daily lock and broken storage", () => {
  it("locks today topic on the same local day and unlocks the next day", () => {
    const storage = createMemoryStorage();
    const day1 = new Date(2026, 11, 28, 9, 0, 0);
    const day2 = new Date(2026, 11, 29, 9, 0, 0);

    const before = resolveTopicSelection("today", storage, day1);
    assert.equal(before.locked, false);

    const saved: SavedTarotReading = {
      topic: "today",
      spread: "one",
      allowReversed: true,
      question: "",
      cards: ONE_CARD,
      response: buildLocalReading({
        topic: "today",
        spread: "one",
        allowReversed: true,
        cards: ONE_CARD,
        fallbackReason: "one_card_instant",
      }),
    };
    assert.equal(saveDailyReading(storage, day1, saved), true);

    const sameDay = resolveTopicSelection("today", storage, day1);
    assert.equal(sameDay.locked, true);
    if (sameDay.locked) {
      assert.equal(sameDay.saved.spread, "one");
    }

    const nextDay = resolveTopicSelection("today", storage, day2);
    assert.equal(nextDay.locked, false);
  });

  it("locks topic selection immediately with a provisional daily record", () => {
    const storage = createMemoryStorage();
    const now = new Date(2026, 11, 28, 9, 30, 0);
    const provisional = buildProvisionalDailyReading({
      spread: "one",
      allowReversed: true,
      question: "  วันนี้ควรโฟกัสอะไร  ",
      cards: ONE_CARD,
    });
    assert.equal(provisional.topic, "today");
    assert.equal(provisional.spread, "one");
    assert.equal(provisional.question, "วันนี้ควรโฟกัสอะไร");
    assert.equal(provisional.response.source, "local");
    assert.equal(provisional.response.fallbackReason, "unavailable");

    assert.equal(saveDailyReading(storage, now, provisional), true);
    const locked = resolveTopicSelection("today", storage, now);
    assert.equal(locked.locked, true);
    if (locked.locked) {
      assert.deepEqual(locked.saved, provisional);
    }
    assert.equal(TAROT_LOADING_TEXT_ONE, "พ่อหมอจ๋ายกำลังเพ่งดูหน้าไพ่...");
  });

  it("handles broken storage without crashing", () => {
    const storage = createBrokenStorage();
    const now = new Date(2026, 11, 28, 12, 0, 0);
    const result = resolveTopicSelection("today", storage, now);
    assert.equal(result.locked, false);
    const monthResult = resolveTopicSelection("month", storage, now);
    assert.equal(monthResult.locked, false);
  });
});

describe("requestTarotReading and fallback behavior", () => {
  it("calls /api/tarot once for one-card spread and records AI reading on gemini source", async () => {
    const storage = createMemoryStorage();
    const now = new Date(2026, 11, 28, 10, 0, 0);
    const geminiReading = {
      ...buildLocalReading({
        topic: "today",
        spread: "one",
        allowReversed: true,
        cards: ONE_CARD,
      }),
      source: "gemini" as const,
    };
    delete geminiReading.fallbackReason;

    let calls = 0;
    let calledUrl = "";
    const response = await requestTarotReading({
      topic: "today",
      spread: "one",
      allowReversed: true,
      cards: ONE_CARD,
      storage,
      now,
      fetchImpl: async (input) => {
        calls += 1;
        calledUrl = String(input);
        return new Response(JSON.stringify(geminiReading), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    });
    assert.equal(calls, 1);
    assert.equal(calledUrl, "/api/tarot");
    assert.equal(response.source, "gemini");
    assert.equal(remainingAiReadings(storage, now), TAROT_DAILY_AI_LIMIT - 1);
  });

  it("sends only the allowed request payload keys", () => {
    const withoutQ = buildTarotRequestPayload({
      topic: "work",
      spread: "three",
      allowReversed: true,
      cards: THREE_CARDS,
      question: "   ",
    });
    assert.deepEqual(Object.keys(withoutQ).sort(), ["allowReversed", "cards", "spread", "topic"]);

    const withQ = buildTarotRequestPayload({
      topic: "work",
      spread: "three",
      allowReversed: false,
      cards: THREE_CARDS,
      question: "งานใหม่เป็นอย่างไร",
    });
    assert.deepEqual(Object.keys(withQ).sort(), [
      "allowReversed",
      "cards",
      "question",
      "spread",
      "topic",
    ]);
    assert.equal(withQ.question, "งานใหม่เป็นอย่างไร");
  });

  it("falls back silently on network rejection, timeout, 400, 500, bad shape, and used-up limit", async () => {
    const now = new Date(2026, 11, 28, 10, 0, 0);

    const rejected = await requestTarotReading({
      topic: "work",
      spread: "three",
      allowReversed: true,
      cards: THREE_CARDS,
      storage: createMemoryStorage(),
      now,
      fetchImpl: async () => {
        throw new Error("offline");
      },
    });
    assert.equal(rejected.source, "local");
    assert.equal(rejected.fallbackReason, "unavailable");

    const timedOut = await requestTarotReading({
      topic: "work",
      spread: "three",
      allowReversed: true,
      cards: THREE_CARDS,
      storage: createMemoryStorage(),
      now,
      timeoutMs: 15,
      fetchImpl: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        }),
    });
    assert.equal(timedOut.source, "local");
    assert.equal(timedOut.fallbackReason, "timeout");

    const http400 = await requestTarotReading({
      topic: "work",
      spread: "three",
      allowReversed: true,
      cards: THREE_CARDS,
      storage: createMemoryStorage(),
      now,
      fetchImpl: async () => new Response(JSON.stringify({ error: "bad" }), { status: 400 }),
    });
    assert.equal(http400.source, "local");
    assert.equal(http400.fallbackReason, "unavailable");

    const http500 = await requestTarotReading({
      topic: "work",
      spread: "three",
      allowReversed: true,
      cards: THREE_CARDS,
      storage: createMemoryStorage(),
      now,
      fetchImpl: async () => new Response("err", { status: 500 }),
    });
    assert.equal(http500.source, "local");
    assert.equal(http500.fallbackReason, "unavailable");

    const badShape = await requestTarotReading({
      topic: "work",
      spread: "three",
      allowReversed: true,
      cards: THREE_CARDS,
      storage: createMemoryStorage(),
      now,
      fetchImpl: async () => new Response(JSON.stringify({ source: "gemini" }), { status: 200 }),
    });
    assert.equal(badShape.source, "local");
    assert.equal(badShape.fallbackReason, "unavailable");

    const maxedStorage = createMemoryStorage();
    for (let i = 0; i < TAROT_DAILY_AI_LIMIT; i += 1) {
      recordAiReading(maxedStorage, now);
    }
    let calledOnLimit = false;
    const limited = await requestTarotReading({
      topic: "work",
      spread: "three",
      allowReversed: true,
      cards: THREE_CARDS,
      storage: maxedStorage,
      now,
      fetchImpl: async () => {
        calledOnLimit = true;
        return new Response("{}", { status: 200 });
      },
    });
    assert.equal(calledOnLimit, false);
    assert.equal(limited.source, "local");
    assert.equal(limited.fallbackReason, "rate_limit");
  });

  it("does not record AI reading when signal is aborted after res.json()", async () => {
    const storage = createMemoryStorage();
    const now = new Date(2026, 11, 28, 10, 0, 0);
    const controller = new AbortController();
    const geminiReading = {
      ...buildLocalReading({
        topic: "work",
        spread: "three",
        allowReversed: true,
        cards: THREE_CARDS,
      }),
      source: "gemini" as const,
    };
    delete geminiReading.fallbackReason;

    const response = await requestTarotReading({
      topic: "work",
      spread: "three",
      allowReversed: true,
      cards: THREE_CARDS,
      storage,
      now,
      signal: controller.signal,
      fetchImpl: async () => {
        const res = new Response(JSON.stringify(geminiReading), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
        const originalJson = res.json.bind(res);
        res.json = async () => {
          controller.abort();
          return originalJson();
        };
        return res;
      },
    });

    assert.equal(response.source, "local");
    assert.equal(response.fallbackReason, "unavailable");
    assert.equal(remainingAiReadings(storage, now), TAROT_DAILY_AI_LIMIT);
  });

  it("validates parsed API response shape strictly", () => {
    const valid = buildLocalReading({
      topic: "work",
      spread: "three",
      allowReversed: true,
      cards: THREE_CARDS,
    });
    assert.ok(parseTarotApiResponse(valid, [1, 2, 3]) !== null);
    assert.equal(parseTarotApiResponse(valid, [1, 2]), null);
    assert.equal(parseTarotApiResponse({ headline: "" }, [1]), null);
  });

  it("maps yes/no verdict text to badge labels", () => {
    assert.equal(getYesNoBadgeText("ใช่แน่นอน"), "ใช่");
    assert.equal(getYesNoBadgeText("คำตอบมีแนวโน้มเป็นลบ (ไม่ใช่ในตอนนี้)"), "ไม่ใช่");
    assert.equal(getYesNoBadgeText("คำตอบยังไม่ชัดเจนในตอนนี้"), "ยังไม่แน่ชัด");
    assert.equal(getYesNoBadgeText(undefined), "ยังไม่แน่ชัด");
  });
});

describe("source text invariants", () => {
  it("contains no banned terms in tarotUi.ts, tarot components, or deck/topics/spreads JSON", () => {
    const tarotUiSource = readFileSync(join(TAROT_LIB_DIR, "tarotUi.ts"), "utf8");
    // tarotUi.ts intentionally lists the banned terms constant itself; check the rest of the file.
    const withoutBannedList = tarotUiSource.replace(
      /export const TAROT_BANNED_TERMS = \[[\s\S]*?\] as const;/,
      ""
    );
    assert.equal(containsBannedTerm(withoutBannedList), null);

    const componentFiles = readdirSync(TAROT_COMPONENTS_DIR).filter(
      (name) => name.endsWith(".tsx") || name.endsWith(".ts") || name.endsWith(".css")
    );
    assert.ok(componentFiles.length >= 6);
    for (const file of componentFiles) {
      const content = readFileSync(join(TAROT_COMPONENTS_DIR, file), "utf8");
      const hit = containsBannedTerm(content);
      assert.equal(hit, null, `Found banned term "${hit}" in ${file}`);
    }

    const deckJson = JSON.stringify({ TAROT_DECK, TAROT_TOPICS, TAROT_SPREADS });
    for (const term of TAROT_BANNED_TERMS) {
      assert.equal(
        deckJson.toLowerCase().includes(term.toLowerCase()),
        false,
        `Found banned term "${term}" in exported deck/topics/spreads`
      );
    }
  });

  it("uses rotateY only (no rotateX) and includes prefers-reduced-motion in sprite and reveal CSS", () => {
    const spriteCss = readFileSync(join(TAROT_COMPONENTS_DIR, "TarotCardSprite.module.css"), "utf8");
    assert.equal(spriteCss.includes("rotateX"), false);
    assert.equal(spriteCss.includes("rotateY"), true);
    assert.equal(spriteCss.includes("prefers-reduced-motion: reduce"), true);

    const tentCss = readFileSync(join(TAROT_COMPONENTS_DIR, "TarotTentScene.module.css"), "utf8");
    assert.equal(tentCss.includes("rotateX"), false);
    assert.equal(tentCss.includes("rotateY"), true);
    assert.equal(tentCss.includes("prefers-reduced-motion: reduce"), true);
  });

  it("includes exact privacy note and credit strings", () => {
    assert.equal(
      TAROT_PRIVACY_NOTE,
      "คำถามและไพ่ที่ได้จะถูกส่งให้ AI ของ Google (Gemini) ช่วยอ่าน กรุณาไม่ระบุชื่อจริง เบอร์โทร หรือข้อมูลส่วนตัวในคำถาม"
    );
    assert.equal(TAROT_CREDIT_TEXT, "ไพ่ทาโรต์พิกเซลวาดใหม่ อิงสัญลักษณ์คลาสสิกปี 1909");

    const deskSource = readFileSync(join(TAROT_COMPONENTS_DIR, "TarotDeskStep.tsx"), "utf8");
    const boardSource = readFileSync(join(TAROT_COMPONENTS_DIR, "TarotSpreadBoard.tsx"), "utf8");
    assert.equal(deskSource.includes("TAROT_PRIVACY_NOTE"), true);
    assert.equal(deskSource.includes("TAROT_CREDIT_TEXT"), true);
    assert.equal(boardSource.includes("TAROT_CREDIT_TEXT"), true);
  });

  it("wires TarotRoomScene lazily in PortfolioHome and TarotTentScene lazily in TarotRoomScene", () => {
    const townScenePath = join(__dirname, "..", "..", "..", "components", "town", "TownScene.tsx");
    const townScene = readFileSync(townScenePath, "utf8");
    assert.equal(townScene.includes("TarotTentScene"), false);
    assert.equal(townScene.includes("ห้ามเข้า"), false);

    const tarotRoomPath = join(TAROT_COMPONENTS_DIR, "TarotRoomScene.tsx");
    const tarotRoom = readFileSync(tarotRoomPath, "utf8");
    assert.match(tarotRoom, /const TarotTentScene = dynamic\(\(\) => import\("\.\/TarotTentScene"\), \{ ssr: false \}\);/);
    assert.doesNotMatch(tarotRoom, /^import\s.*TarotTentScene/m);

    const homePath = join(__dirname, "..", "..", "..", "components", "home", "PortfolioHome.tsx");
    const home = readFileSync(homePath, "utf8");
    assert.match(home, /const TarotRoomScene = dynamic\(\(\) => import\("@\/components\/town\/tarot\/TarotRoomScene"\), \{ ssr: false \}\);/);
    assert.doesNotMatch(home, /^import\s.*components\/town\/tarot/m);
  });

  it("satisfies W-50 audit invariants (short screens, backdrop, single heading, portfolio link)", () => {
    const tentCss = readFileSync(join(TAROT_COMPONENTS_DIR, "TarotTentScene.module.css"), "utf8");
    assert.equal(tentCss.includes("@media (max-height: 680px)"), true);

    const tentScene = readFileSync(join(TAROT_COMPONENTS_DIR, "TarotTentScene.tsx"), "utf8");
    assert.equal(tentScene.includes('closeOnBackdrop={step === "desk" || step === "result"}'), true);
    assert.equal(tentScene.includes("srOnly"), false);
    const headingHits = tentScene.split("อยากให้ไพ่ช่วยส่องเรื่องไหนครับ").length - 1;
    assert.equal(headingHits, 1);

    assert.equal(TAROT_PORTFOLIO_LABEL, "ดูพอร์ตผลงาน & QA ↗");
    assert.equal(TAROT_PORTFOLIO_HREF, "/?view=list#work");

    const linkPagePath = join(__dirname, "..", "..", "..", "app", "tarot", "TarotLinkPage.tsx");
    const linkPage = readFileSync(linkPagePath, "utf8");
    assert.equal(linkPage.includes("showPortfolioLink"), true);
    assert.equal(linkPage.includes("tarotUi"), false);

    const tarotRoom = readFileSync(join(TAROT_COMPONENTS_DIR, "TarotRoomScene.tsx"), "utf8");
    assert.equal(tarotRoom.includes("showPortfolioLink"), false);
  });
});
