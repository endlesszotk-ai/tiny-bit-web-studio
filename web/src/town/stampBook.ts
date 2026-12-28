/**
 * The town's stamp book (Owner, 2026-12-25: "อยากให้มีกิมมิคตราประทับ ว่าเอาไปทำอะไรได้
 * เก็บได้กี่อันแล้วมีอะไร เก็บครบทำอะไรได้"): eight places, what 3, 5 and 8 stamps give,
 * and what this device remembers of it. Nothing on the site is locked behind a
 * stamp and nothing leaves the device. Pure: no React, no storage access.
 */
import { parseRecords } from "./bugHunt/questRun.ts";
import type { GameRoom } from "./games/registry.ts";
import { seasonForMonth, timeOfDayForHour, type Season, type TimeOfDay } from "./townLogic.ts";
import { parseStamps } from "./townSave.ts";

/** A stamp belongs to the place, not to the game played there. */
export type StampPlace = GameRoom | "bughunt";

/** In the order of the book. */
export const STAMP_PLACES: readonly StampPlace[] = ["inn", "guild", "shop", "post", "library", "career", "gallery", "bughunt"];

export type GiftId = "cat" | "weather" | "festival";
export const GIFTS: readonly { id: GiftId; need: number }[] = [
  { id: "cat", need: 3 },
  { id: "weather", need: 5 },
  { id: "festival", need: STAMP_PLACES.length },
];

export const hasGift = (count: number, id: GiftId): boolean => GIFTS.some((g) => g.id === id && count >= g.need);

/** The places whose stamp is earned; Bug Hunt's is any win on record. */
export function earnedPlaces(stampsRaw: string | null, bugHuntRaw: string | null): StampPlace[] {
  const rooms: readonly StampPlace[] = parseStamps(stampsRaw);
  const won = Object.keys(parseRecords(bugHuntRaw)).length > 0;
  return STAMP_PLACES.filter((p) => (p === "bughunt" ? won : rooms.includes(p)));
}

/** `?stamps=4` (review only, saves nothing): the town as with the first four stamps. */
export function stampsForReview(search: string): StampPlace[] | null {
  const raw = new URLSearchParams(search).get("stamps");
  return raw !== null && /^[0-8]$/.test(raw) ? STAMP_PLACES.slice(0, Number(raw)) : null;
}

// ------------------------------------------------------------ this device

export const BOOK_KEY = "tinybit-town-book";
/** Longest name on the townsperson's postcard. */
export const NAME_MAX = 24;

export interface BookSave {
  /** Stamps already pressed into the book before the player's eyes. */
  pressed: readonly StampPlace[];
  /** The cat was sent home. */
  catHome: boolean;
  /** Chosen in the book; null follows the real season and time. */
  season: Season | null;
  time: TimeOfDay | null;
  /** On the townsperson's postcard; it stays on this device. */
  name: string;
}

export const NEW_BOOK: BookSave = { pressed: [], catHome: false, season: null, time: null, name: "" };
export const SEASONS: readonly Season[] = ["spring", "summer", "autumn", "winter"];
export const TIMES: readonly TimeOfDay[] = ["dawn", "day", "evening", "night"];

/** Anything broken reads as a new book. Never throws. */
export function parseBook(raw: string | null): BookSave {
  try {
    const d = JSON.parse(raw ?? "null") as Record<string, unknown> | null;
    if (typeof d !== "object" || d === null) return NEW_BOOK;
    const pressed = Array.isArray(d.pressed) ? d.pressed : [];
    return {
      pressed: STAMP_PLACES.filter((p) => pressed.includes(p)),
      catHome: d.catHome === true,
      season: SEASONS.find((s) => s === d.season) ?? null,
      time: TIMES.find((t) => t === d.time) ?? null,
      name: typeof d.name === "string" ? cleanName(d.name) : "",
    };
  } catch {
    return NEW_BOOK;
  }
}

/** One line, no control characters, at most NAME_MAX letters as the reader counts them. */
export function cleanName(text: string): string {
  const line = text.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ");
  return [...new Intl.Segmenter("th", { granularity: "grapheme" }).segment(line)].slice(0, NAME_MAX).map((s) => s.segment).join("");
}

/** Earned, but not yet pressed into the book. */
export const toPress = (earned: readonly StampPlace[], pressed: readonly StampPlace[]): StampPlace[] =>
  earned.filter((p) => !pressed.includes(p));

/**
 * Season and time in town, its rooms and its games: the review query first,
 * then the player's choice (with the gift for it), then the visitor's clock.
 */
export function townWeather(
  debug: { season: Season | null; time: TimeOfDay | null },
  book: BookSave,
  count: number,
  now: Date,
): { season: Season; time: TimeOfDay } {
  const own = hasGift(count, "weather") ? book : NEW_BOOK;
  return {
    season: debug.season ?? own.season ?? seasonForMonth(now.getMonth()),
    time: debug.time ?? own.time ?? timeOfDayForHour(now.getHours()),
  };
}
