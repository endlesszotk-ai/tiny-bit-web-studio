import type { DrawnCard, TarotSpread, TarotTopic } from "../../data/tarotDeck.ts";
import { isValidDraw } from "./tarotEngine.ts";
import type { TarotApiResponse, TarotCardReading, TarotFallbackReason } from "./tarotEngine.ts";

export const TAROT_STORAGE_KEY = "tinybit_tarot_v1";
export const TAROT_DAILY_AI_LIMIT = 20;
const MAX_STORED_MONTHS = 12;

const DATE_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTH_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface SavedTarotReading {
  topic: TarotTopic;
  spread: TarotSpread;
  allowReversed: boolean;
  question: string;
  cards: DrawnCard[];
  response: TarotApiResponse;
}

export interface TarotStore {
  version: 1;
  daily: { dateKey: string; reading: SavedTarotReading } | null;
  months: Record<string, SavedTarotReading>;
  usage: { dateKey: string; count: number } | null;
}

export type TarotStorage = Pick<Storage, "getItem" | "setItem">;

function createEmptyStore(): TarotStore {
  return {
    version: 1,
    daily: null,
    months: {},
    usage: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTarotTopic(value: unknown): value is TarotTopic {
  return (
    value === "finance" ||
    value === "work" ||
    value === "love" ||
    value === "today" ||
    value === "month"
  );
}

function isTarotSpread(value: unknown): value is TarotSpread {
  return (
    value === "one" ||
    value === "three" ||
    value === "month_ahead" ||
    value === "celtic" ||
    value === "yes_no"
  );
}

function isFallbackReason(value: unknown): value is TarotFallbackReason {
  return (
    value === "one_card_instant" ||
    value === "rate_limit" ||
    value === "timeout" ||
    value === "unavailable"
  );
}

function isValidDateKey(value: unknown): value is string {
  return typeof value === "string" && DATE_KEY_PATTERN.test(value);
}

function isValidMonthKey(value: unknown): value is string {
  return typeof value === "string" && MONTH_KEY_PATTERN.test(value);
}

function parseDrawnCards(value: unknown): DrawnCard[] | null {
  if (!Array.isArray(value)) return null;
  const cards: DrawnCard[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const { position, cardId, reversed } = item;
    if (
      typeof position !== "number" ||
      !Number.isInteger(position) ||
      typeof cardId !== "number" ||
      !Number.isInteger(cardId) ||
      typeof reversed !== "boolean"
    ) {
      return null;
    }
    cards.push({ position, cardId, reversed });
  }
  return cards;
}

function parseTarotResponse(
  value: unknown,
  cards: readonly DrawnCard[]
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
    typeof synthesis !== "string" ||
    typeof essenceNote !== "string" ||
    typeof closingAdvice !== "string"
  ) {
    return null;
  }

  if (!Array.isArray(cardReadings) || cardReadings.length !== cards.length) {
    return null;
  }

  const cardPositions = new Set<number>(cards.map((card) => card.position));
  const seenReadingPositions = new Set<number>();
  const parsedReadings: TarotCardReading[] = [];

  for (const item of cardReadings) {
    if (!isRecord(item)) return null;
    const { position, insight } = item;
    if (
      typeof position !== "number" ||
      !Number.isInteger(position) ||
      typeof insight !== "string" ||
      !cardPositions.has(position) ||
      seenReadingPositions.has(position)
    ) {
      return null;
    }
    seenReadingPositions.add(position);
    parsedReadings.push({ position, insight });
  }

  const response: TarotApiResponse = {
    source,
    headline,
    cardReadings: parsedReadings,
    synthesis,
    essenceNote,
    closingAdvice,
  };

  if (fallbackReason !== undefined) {
    response.fallbackReason = fallbackReason;
  }
  if (rejectedQuestion !== undefined) {
    response.rejectedQuestion = rejectedQuestion;
  }
  if (tenOfWandsWarning !== undefined) {
    response.tenOfWandsWarning = tenOfWandsWarning;
  }
  if (yesNoVerdict !== undefined) {
    response.yesNoVerdict = yesNoVerdict;
  }

  return response;
}

function parseSavedReading(value: unknown): SavedTarotReading | null {
  if (!isRecord(value)) return null;

  const { topic, spread, allowReversed, question, cards, response } = value;
  if (!isTarotTopic(topic)) return null;
  if (!isTarotSpread(spread)) return null;
  if (typeof allowReversed !== "boolean") return null;
  if (typeof question !== "string") return null;

  const parsedCards = parseDrawnCards(cards);
  if (parsedCards === null || !isValidDraw(spread, parsedCards)) {
    return null;
  }

  const parsedResponse = parseTarotResponse(response, parsedCards);
  if (parsedResponse === null) {
    return null;
  }

  return {
    topic,
    spread,
    allowReversed,
    question,
    cards: parsedCards,
    response: parsedResponse,
  };
}

function readRaw(storage: TarotStorage): { ok: true; raw: string | null } | { ok: false } {
  try {
    return { ok: true, raw: storage.getItem(TAROT_STORAGE_KEY) };
  } catch {
    return { ok: false };
  }
}

function writeStore(storage: TarotStorage, store: TarotStore): boolean {
  try {
    storage.setItem(TAROT_STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

function pruneMonths(months: Record<string, SavedTarotReading>): Record<string, SavedTarotReading> {
  const keys = Object.keys(months)
    .filter((key) => isValidMonthKey(key))
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
    .slice(0, MAX_STORED_MONTHS);

  const pruned: Record<string, SavedTarotReading> = {};
  for (const key of keys) {
    pruned[key] = months[key];
  }
  return pruned;
}

export function getBrowserTarotStorage(): TarotStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function localDateKey(now: Date): string {
  const year = String(now.getFullYear()).padStart(4, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function localMonthKey(now: Date): string {
  const year = String(now.getFullYear()).padStart(4, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function parseTarotStore(raw: string | null): TarotStore {
  if (raw === null || raw.length === 0) {
    return createEmptyStore();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return createEmptyStore();
  }

  if (!isRecord(parsed) || parsed.version !== 1) {
    return createEmptyStore();
  }

  let daily: TarotStore["daily"] = null;
  if (isRecord(parsed.daily) && isValidDateKey(parsed.daily.dateKey)) {
    const reading = parseSavedReading(parsed.daily.reading);
    if (reading !== null) {
      daily = { dateKey: parsed.daily.dateKey, reading };
    }
  }

  const months: Record<string, SavedTarotReading> = {};
  if (isRecord(parsed.months)) {
    for (const key of Object.keys(parsed.months)) {
      if (!isValidMonthKey(key)) continue;
      const reading = parseSavedReading(parsed.months[key]);
      if (reading !== null) {
        months[key] = reading;
      }
    }
  }

  let usage: TarotStore["usage"] = null;
  if (
    isRecord(parsed.usage) &&
    isValidDateKey(parsed.usage.dateKey) &&
    typeof parsed.usage.count === "number" &&
    Number.isInteger(parsed.usage.count) &&
    parsed.usage.count >= 0
  ) {
    usage = { dateKey: parsed.usage.dateKey, count: parsed.usage.count };
  }

  return {
    version: 1,
    daily,
    months,
    usage,
  };
}

export function loadDailyReading(
  storage: TarotStorage | null,
  now: Date
): SavedTarotReading | null {
  if (storage === null) return null;
  const rawResult = readRaw(storage);
  if (!rawResult.ok) return null;

  const store = parseTarotStore(rawResult.raw);
  if (store.daily === null || store.daily.dateKey !== localDateKey(now)) {
    return null;
  }
  return store.daily.reading;
}

export function saveDailyReading(
  storage: TarotStorage | null,
  now: Date,
  reading: SavedTarotReading,
  options?: { replace?: boolean }
): boolean {
  if (storage === null || reading.topic !== "today") {
    return false;
  }
  const rawResult = readRaw(storage);
  if (!rawResult.ok) return false;

  const store = parseTarotStore(rawResult.raw);
  const todayKey = localDateKey(now);
  if (!options?.replace && store.daily !== null && store.daily.dateKey === todayKey) {
    return false;
  }

  const nextStore: TarotStore = {
    ...store,
    daily: { dateKey: todayKey, reading },
  };
  return writeStore(storage, nextStore);
}

export function loadMonthlyReading(
  storage: TarotStorage | null,
  now: Date
): SavedTarotReading | null {
  if (storage === null) return null;
  const rawResult = readRaw(storage);
  if (!rawResult.ok) return null;

  const store = parseTarotStore(rawResult.raw);
  const monthKey = localMonthKey(now);
  if (!Object.prototype.hasOwnProperty.call(store.months, monthKey)) {
    return null;
  }
  return store.months[monthKey];
}

export function saveMonthlyReading(
  storage: TarotStorage | null,
  now: Date,
  reading: SavedTarotReading
): boolean {
  if (storage === null || reading.topic !== "month") {
    return false;
  }
  const rawResult = readRaw(storage);
  if (!rawResult.ok) return false;

  const store = parseTarotStore(rawResult.raw);
  const monthKey = localMonthKey(now);
  const nextMonths = pruneMonths({
    ...store.months,
    [monthKey]: reading,
  });

  const nextStore: TarotStore = {
    ...store,
    months: nextMonths,
  };
  return writeStore(storage, nextStore);
}

export function remainingAiReadings(storage: TarotStorage | null, now: Date): number {
  if (storage === null) return TAROT_DAILY_AI_LIMIT;
  const rawResult = readRaw(storage);
  if (!rawResult.ok) return TAROT_DAILY_AI_LIMIT;

  const store = parseTarotStore(rawResult.raw);
  if (store.usage === null || store.usage.dateKey !== localDateKey(now)) {
    return TAROT_DAILY_AI_LIMIT;
  }
  return Math.max(0, TAROT_DAILY_AI_LIMIT - store.usage.count);
}

export function recordAiReading(storage: TarotStorage | null, now: Date): boolean {
  if (storage === null) return false;
  const rawResult = readRaw(storage);
  if (!rawResult.ok) return false;

  const store = parseTarotStore(rawResult.raw);
  const todayKey = localDateKey(now);
  const currentCount =
    store.usage !== null && store.usage.dateKey === todayKey ? store.usage.count : 0;

  if (currentCount >= TAROT_DAILY_AI_LIMIT) {
    return false;
  }

  const nextStore: TarotStore = {
    ...store,
    usage: { dateKey: todayKey, count: currentCount + 1 },
  };
  return writeStore(storage, nextStore);
}
