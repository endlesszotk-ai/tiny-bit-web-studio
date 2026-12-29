import { TAROT_SPREADS, TAROT_TOPICS } from "../../data/tarotDeck.ts";
import type { DrawnCard, TarotSpread, TarotSuit, TarotTopic } from "../../data/tarotDeck.ts";
import { buildLocalReading, isValidDraw } from "./tarotEngine.ts";
import type { TarotApiResponse, TarotCardReading, TarotFallbackReason } from "./tarotEngine.ts";
import {
  loadDailyReading,
  loadMonthlyReading,
  recordAiReading,
  remainingAiReadings,
} from "./tarotStorage.ts";
import type { SavedTarotReading, TarotStorage } from "./tarotStorage.ts";

export const TAROT_ATLAS_URL = "/lab/town/art/tarot/tarot_atlas.png";
export const TAROT_ATLAS_WIDTH = 480;
export const TAROT_ATLAS_HEIGHT = 640;
export const TAROT_ATLAS_COLS = 10;
export const TAROT_ATLAS_ROWS = 8;
export const TAROT_CARD_W = 48;
export const TAROT_CARD_H = 80;
export const TAROT_CARD_BACK_INDEX = 78;

export const TAROT_UI_TITLE = "ซุ้มพ่อหมอ";
export const TAROT_CLOSE_LABEL = "ปิด";
export const TAROT_CREDIT_TEXT = "ไพ่ทาโรต์พิกเซลวาดใหม่ อิงสัญลักษณ์คลาสสิกปี 1909";
export const TAROT_PRIVACY_NOTE =
  "คำถามและไพ่ที่ได้จะถูกส่งให้ AI ของ Google (Gemini) ช่วยอ่าน กรุณาไม่ระบุชื่อจริง เบอร์โทร หรือข้อมูลส่วนตัวในคำถาม";
export const TAROT_ADVICE_HEADING = "คำแนะนำจากพ่อหมอจ๋าย";
export const TAROT_REJECTED_QUESTION_NOTE =
  "คำถามนี้ไม่เกี่ยวกับการเปิดไพ่ พ่อหมอจ๋ายจึงอ่านไพ่ตามหัวข้อที่เลือกแทน";
export const TAROT_TODAY_LOCKED_NOTE = "วันนี้คุณเปิดไพ่ชีวิตวันนี้ไปแล้ว นี่คือผลเดิมของวันนี้";
export const TAROT_LOADING_TEXT = "พ่อหมอจ๋ายกำลังเรียบเรียงคำทำนาย...";
export const TAROT_LOADING_TEXT_ONE = "พ่อหมอจ๋ายกำลังเพ่งดูหน้าไพ่...";

export const TAROT_REQUEST_TIMEOUT_MS = 35_000;
export const TAROT_QUESTION_MAX_LENGTH = 100;

export const TAROT_BANNED_TERMS = [
  "Rider-Waite",
  "Rider Waite",
  "ไรเดอร์",
  "เวท-ไรเดอร์",
] as const;

export const TAROT_SUIT_LABELS: Record<TarotSuit, string> = {
  major: "ชุดใหญ่",
  wands: "ไม้เท้า",
  cups: "ถ้วย",
  swords: "ดาบ",
  pentacles: "เหรียญ",
};

export const TAROT_ORIENTATION_LABELS = {
  upright: "ตั้งตรง",
  reversed: "กลับหัว",
} as const;

export type TarotStep = "desk" | "shuffle" | "pick" | "reveal" | "result";

export type TarotReaderPage =
  | { kind: "card"; position: number }
  | { kind: "summary" }
  | { kind: "essence" }
  | { kind: "advice" };

const MONTH_AHEAD_READER_ORDER = [1, 5, 2, 6, 3, 7, 4, 8] as const;

export function getReaderPages(
  spread: TarotSpread,
  positions: readonly number[]
): TarotReaderPage[] {
  let orderedPositions: number[];
  if (spread === "month_ahead") {
    const posSet = new Set<number>(positions);
    orderedPositions = MONTH_AHEAD_READER_ORDER.filter((pos) => posSet.has(pos));
  } else {
    orderedPositions = [...positions].sort((a, b) => a - b);
  }
  const pages: TarotReaderPage[] = orderedPositions.map((position) => ({
    kind: "card",
    position,
  }));
  pages.push({ kind: "summary" }, { kind: "essence" }, { kind: "advice" });
  return pages;
}

export type YesNoBadgeLabel = "ใช่" | "ไม่ใช่" | "ยังไม่แน่ชัด";

export interface AtlasCell {
  index: number;
  col: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TarotFlowState {
  topic: TarotTopic | null;
  spread: TarotSpread | null;
  cardsCount: number;
  hasResult: boolean;
}

export interface TarotRequestPayload {
  topic: TarotTopic;
  spread: TarotSpread;
  allowReversed: boolean;
  cards: DrawnCard[];
  question?: string;
}

export type TopicSelectionResult =
  | { locked: true; saved: SavedTarotReading }
  | { locked: false; defaultSpread: TarotSpread; savedMonth: SavedTarotReading | null };

export type TarotFetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export interface RequestTarotReadingInput {
  topic: TarotTopic;
  spread: TarotSpread;
  allowReversed: boolean;
  cards: readonly DrawnCard[];
  question?: string;
  storage: TarotStorage | null;
  now: Date;
  fetchImpl?: TarotFetchFn;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export function getAiSkippedNotice(reading: TarotApiResponse): string | null {
  if (reading.source !== "local") return null;
  switch (reading.fallbackReason) {
    case "rate_limit":
      return "รอบนี้ AI ไม่ได้อ่านคำถาม เพราะใช้ครบโควตาของวันนี้แล้ว คำทำนายนี้เป็นความหมายไพ่ทั่วไปครับ";
    case "timeout":
      return "รอบนี้ AI ไม่ได้อ่านคำถาม เพราะตอบช้าเกินเวลา คำทำนายนี้เป็นความหมายไพ่ทั่วไปครับ";
    default:
      return "รอบนี้ AI ไม่ได้อ่านคำถาม เพราะเชื่อมต่อไม่ได้ชั่วคราว คำทำนายนี้เป็นความหมายไพ่ทั่วไปครับ";
  }
}

export function getAtlasCell(index: number): AtlasCell {
  if (!Number.isInteger(index) || index < 0 || index > TAROT_CARD_BACK_INDEX) {
    throw new RangeError(`Atlas index must be an integer in 0..${TAROT_CARD_BACK_INDEX}, received ${index}`);
  }
  const col = index % TAROT_ATLAS_COLS;
  const row = Math.floor(index / TAROT_ATLAS_COLS);
  return {
    index,
    col,
    row,
    x: col * TAROT_CARD_W,
    y: row * TAROT_CARD_H,
    w: TAROT_CARD_W,
    h: TAROT_CARD_H,
  };
}

export function getAllowedSpreads(topic: TarotTopic): TarotSpread[] {
  switch (topic) {
    case "today":
      return ["one"];
    case "month":
      return ["month_ahead", "celtic", "three"];
    case "work":
    case "finance":
    case "love":
      return ["three", "celtic", "yes_no"];
  }
}

export function canEnterStep(step: TarotStep, state: TarotFlowState): boolean {
  switch (step) {
    case "desk":
      return true;
    case "shuffle":
    case "pick":
    case "reveal":
      return state.topic !== null && state.spread !== null;
    case "result":
      return (
        state.topic !== null &&
        state.spread !== null &&
        state.hasResult &&
        state.cardsCount === TAROT_SPREADS[state.spread].cardCount
      );
  }
}

export function getPreviousStep(step: TarotStep, isPickComplete = false): TarotStep | null {
  switch (step) {
    case "desk":
    case "reveal":
    case "result":
      return null;
    case "shuffle":
      return "desk";
    case "pick":
      return isPickComplete ? null : "desk";
  }
}

export function resolveTopicSelection(
  topic: TarotTopic,
  storage: TarotStorage | null,
  now: Date
): TopicSelectionResult {
  if (topic === "today") {
    const saved = loadDailyReading(storage, now);
    if (saved !== null) {
      return { locked: true, saved };
    }
  }
  const topicDef = TAROT_TOPICS.find((item) => item.id === topic);
  const defaultSpread = topicDef !== undefined ? topicDef.defaultSpread : getAllowedSpreads(topic)[0];
  const savedMonth = topic === "month" ? loadMonthlyReading(storage, now) : null;
  return { locked: false, defaultSpread, savedMonth };
}

export function sanitizeQuestionInput(raw: string): string {
  return raw.trim().slice(0, TAROT_QUESTION_MAX_LENGTH);
}

export function buildProvisionalDailyReading(input: {
  spread: TarotSpread;
  allowReversed: boolean;
  question: string;
  cards: readonly DrawnCard[];
}): SavedTarotReading {
  const cards: DrawnCard[] = input.cards.map((card) => ({
    position: card.position,
    cardId: card.cardId,
    reversed: input.allowReversed ? card.reversed : false,
  }));
  return {
    topic: "today",
    spread: input.spread,
    allowReversed: input.allowReversed,
    question: sanitizeQuestionInput(input.question),
    cards,
    response: buildLocalReading({
      topic: "today",
      spread: input.spread,
      allowReversed: input.allowReversed,
      cards,
      fallbackReason: "unavailable",
    }),
  };
}

export function buildTarotRequestPayload(input: {
  topic: TarotTopic;
  spread: TarotSpread;
  allowReversed: boolean;
  cards: readonly DrawnCard[];
  question?: string;
}): TarotRequestPayload {
  const payload: TarotRequestPayload = {
    topic: input.topic,
    spread: input.spread,
    allowReversed: input.allowReversed,
    cards: input.cards.map((card) => ({
      position: card.position,
      cardId: card.cardId,
      reversed: input.allowReversed ? card.reversed : false,
    })),
  };
  if (input.question !== undefined) {
    const cleaned = sanitizeQuestionInput(input.question);
    if (cleaned.length > 0) {
      payload.question = cleaned;
    }
  }
  return payload;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFallbackReason(value: unknown): value is TarotFallbackReason {
  return (
    value === "one_card_instant" ||
    value === "rate_limit" ||
    value === "timeout" ||
    value === "unavailable"
  );
}

export function parseTarotApiResponse(
  value: unknown,
  expectedPositions: readonly number[]
): TarotApiResponse | null {
  if (!isRecord(value)) return null;

  const {
    source,
    fallbackReason,
    rejectedQuestion,
    tenOfWandsWarning,
    yesNoVerdict,
    headline,
    cardReadings,
    synthesis,
    essenceNote,
    closingAdvice,
  } = value;

  if (source !== "gemini" && source !== "local") return null;
  if (fallbackReason !== undefined && !isFallbackReason(fallbackReason)) return null;
  if (rejectedQuestion !== undefined && typeof rejectedQuestion !== "boolean") return null;
  if (tenOfWandsWarning !== undefined && typeof tenOfWandsWarning !== "boolean") return null;
  if (yesNoVerdict !== undefined && typeof yesNoVerdict !== "string") return null;

  if (
    typeof headline !== "string" ||
    headline.trim().length === 0 ||
    typeof synthesis !== "string" ||
    typeof essenceNote !== "string" ||
    typeof closingAdvice !== "string"
  ) {
    return null;
  }

  if (!Array.isArray(cardReadings) || cardReadings.length !== expectedPositions.length) {
    return null;
  }

  const expectedSet = new Set<number>(expectedPositions);
  const seen = new Set<number>();
  const parsedReadings: TarotCardReading[] = [];

  for (const item of cardReadings) {
    if (!isRecord(item)) return null;
    const { position, insight } = item;
    if (
      typeof position !== "number" ||
      !Number.isInteger(position) ||
      typeof insight !== "string" ||
      !expectedSet.has(position) ||
      seen.has(position)
    ) {
      return null;
    }
    seen.add(position);
    parsedReadings.push({ position, insight });
  }

  const parsed: TarotApiResponse = {
    source,
    headline,
    cardReadings: parsedReadings,
    synthesis,
    essenceNote,
    closingAdvice,
  };
  if (fallbackReason !== undefined) {
    parsed.fallbackReason = fallbackReason;
  }
  if (rejectedQuestion !== undefined) {
    parsed.rejectedQuestion = rejectedQuestion;
  }
  if (tenOfWandsWarning !== undefined) {
    parsed.tenOfWandsWarning = tenOfWandsWarning;
  }
  if (yesNoVerdict !== undefined) {
    parsed.yesNoVerdict = yesNoVerdict;
  }
  return parsed;
}

export async function requestTarotReading(
  input: RequestTarotReadingInput
): Promise<TarotApiResponse> {
  const {
    topic,
    spread,
    allowReversed,
    cards,
    question,
    storage,
    now,
    fetchImpl = globalThis.fetch,
    timeoutMs = TAROT_REQUEST_TIMEOUT_MS,
    signal,
  } = input;

  if (!isValidDraw(spread, cards)) {
    throw new RangeError(`Invalid cards for spread "${spread}"`);
  }

  const localFallback = (reason: TarotFallbackReason): TarotApiResponse =>
    buildLocalReading({
      topic,
      spread,
      allowReversed,
      cards,
      fallbackReason: reason,
    });

  if (remainingAiReadings(storage, now) <= 0) {
    return localFallback("rate_limit");
  }

  const payload = buildTarotRequestPayload({
    topic,
    spread,
    allowReversed,
    cards,
    question,
  });

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = (): void => {
    controller.abort();
  };

  if (signal !== undefined) {
    if (signal.aborted) {
      return localFallback("unavailable");
    }
    signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetchImpl("/api/tarot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      return localFallback("unavailable");
    }

    let rawJson: unknown;
    try {
      rawJson = await res.json();
    } catch {
      return localFallback("unavailable");
    }

    if (signal?.aborted) {
      return localFallback("unavailable");
    }

    const expectedPositions = cards.map((card) => card.position);
    const parsed = parseTarotApiResponse(rawJson, expectedPositions);
    if (parsed === null) {
      return localFallback("unavailable");
    }

    if (parsed.source === "gemini") {
      recordAiReading(storage, now);
    }

    return parsed;
  } catch {
    if (timedOut) {
      return localFallback("timeout");
    }
    return localFallback("unavailable");
  } finally {
    clearTimeout(timeoutId);
    if (signal !== undefined) {
      signal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export function getYesNoBadgeText(verdict: string | undefined): YesNoBadgeLabel {
  if (verdict === undefined) return "ยังไม่แน่ชัด";
  if (verdict.includes("ไม่ใช่")) return "ไม่ใช่";
  if (verdict.includes("ยังไม่ชัด") || verdict.includes("ยังไม่แน่ชัด")) return "ยังไม่แน่ชัด";
  if (verdict.includes("ใช่")) return "ใช่";
  return "ยังไม่แน่ชัด";
}

export function getCardAriaLabel(
  nameTh: string,
  suitLabel: string,
  reversed: boolean,
  faceUp: boolean
): string {
  if (!faceUp) {
    return "หลังไพ่ทาโรต์";
  }
  const orientation = reversed
    ? TAROT_ORIENTATION_LABELS.reversed
    : TAROT_ORIENTATION_LABELS.upright;
  return `ไพ่ ${nameTh} ${suitLabel} ${orientation}`;
}

export function containsBannedTerm(text: string): string | null {
  const lower = text.toLowerCase();
  for (const term of TAROT_BANNED_TERMS) {
    if (lower.includes(term.toLowerCase())) {
      return term;
    }
  }
  return null;
}
