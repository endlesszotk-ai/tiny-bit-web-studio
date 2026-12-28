/**
 * Fish roster, rarity dice, and fish book save rules for the lantern festival
 * fishing game (Owner, 2026-12-26, docs/FESTIVAL_QUEST_PLAN.md, section 3).
 * Pure: no React, DOM, storage, Date, or Math.random.
 */
import type { Season, TimeOfDay } from "../../townLogic.ts";

export type Tier = 1 | 2 | 3 | 4;

export const TIER_ODDS: Readonly<Record<Tier, number>> = {
  1: 0.6,
  2: 0.27,
  3: 0.11,
  4: 0.02,
};

export const FISH = [
  { id: "minnow", tier: 1, cm: [3, 8] },
  { id: "barb", tier: 1, cm: [12, 30] },
  { id: "tilapia", tier: 1, cm: [15, 40] },
  { id: "perch", tier: 1, cm: [10, 22] },
  { id: "gourami", tier: 1, cm: [10, 20], times: ["day"] },
  { id: "snakehead", tier: 2, cm: [30, 80] },
  { id: "featherback", tier: 2, cm: [35, 90], times: ["day"] },
  { id: "catfish", tier: 2, cm: [25, 70], times: ["night"] },
  { id: "goldfish", tier: 3, cm: [12, 35] },
  { id: "snowcarp", tier: 3, cm: [40, 80], seasons: ["winter"] },
  { id: "moondragon", tier: 4, cm: [90, 160] },
  { id: "lanternfish", tier: 4, cm: [50, 110], afterFestival: true },
] as const;

export type FishId = (typeof FISH)[number]["id"];

interface FishEntry {
  readonly id: FishId;
  readonly tier: Tier;
  readonly cm: readonly [number, number];
  readonly times?: readonly TimeOfDay[];
  readonly seasons?: readonly Season[];
  readonly afterFestival?: true;
}

const FISH_LIST: readonly FishEntry[] = FISH;

export interface FishTrip {
  readonly season: Season;
  readonly time: TimeOfDay;
  readonly afterFestival: boolean;
}

export function fishOut(tier: Tier, trip: FishTrip): readonly FishEntry[] {
  return FISH_LIST.filter((f) => {
    if (f.tier !== tier) return false;
    if (f.times && !f.times.includes(trip.time)) return false;
    if (f.seasons && !f.seasons.includes(trip.season)) return false;
    if (f.afterFestival && !trip.afterFestival) return false;
    return true;
  });
}

export const FISH_KEY = "tinybit-town-fish";
export const RARE_BY = 12;
export const LEGEND_BY = 60;

export interface FishBook {
  readonly v: 1;
  readonly best: Readonly<Partial<Record<FishId, number>>>;
  readonly sinceRare: number;
  readonly sinceLegend: number;
}

export const NEW_FISH_BOOK: FishBook = {
  v: 1,
  best: {},
  sinceRare: 0,
  sinceLegend: 0,
};

function clampCounter(value: unknown, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) return 0;
  return Math.min(max, value);
}

/** Anything broken or from another version reads as a new book. Never throws. */
export function parseFishBook(raw: string | null): FishBook {
  try {
    const d = JSON.parse(raw ?? "null") as Record<string, unknown> | null;
    if (typeof d !== "object" || d === null || Array.isArray(d) || d.v !== 1) {
      return NEW_FISH_BOOK;
    }
    const rawBest =
      typeof d.best === "object" && d.best !== null && !Array.isArray(d.best)
        ? (d.best as Record<string, unknown>)
        : {};
    const best: Partial<Record<FishId, number>> = {};
    for (const f of FISH_LIST) {
      const val = rawBest[f.id];
      if (typeof val === "number" && Number.isInteger(val) && val >= f.cm[0] && val <= f.cm[1]) {
        best[f.id] = val;
      }
    }
    return {
      v: 1,
      best,
      sinceRare: clampCounter(d.sinceRare, RARE_BY - 1),
      sinceLegend: clampCounter(d.sinceLegend, LEGEND_BY - 1),
    };
  } catch {
    return NEW_FISH_BOOK;
  }
}

export function fishBookValue(book: FishBook): string {
  return JSON.stringify(book);
}

export interface Catch {
  readonly id: FishId;
  readonly tier: Tier;
  readonly cm: number;
}

/** Rolls tier, kind, and whole-cm size using `rand` three times. Does not alter `book`. */
export function rollFish(book: FishBook, trip: FishTrip, rand: () => number): Catch {
  const rTier = rand();
  const rKind = rand();
  const rSize = rand();

  let tier: Tier;
  if (book.sinceLegend >= LEGEND_BY - 1) {
    tier = 4;
  } else if (book.sinceRare >= RARE_BY - 1) {
    const rareShare = TIER_ODDS[3] / (TIER_ODDS[3] + TIER_ODDS[4]);
    tier = rTier < rareShare ? 3 : 4;
  } else if (rTier < TIER_ODDS[1]) {
    tier = 1;
  } else if (rTier < TIER_ODDS[1] + TIER_ODDS[2]) {
    tier = 2;
  } else if (rTier < TIER_ODDS[1] + TIER_ODDS[2] + TIER_ODDS[3]) {
    tier = 3;
  } else {
    tier = 4;
  }

  const pool = fishOut(tier, trip);
  const fish = pool[Math.floor(rKind * pool.length)];
  const [min, max] = fish.cm;
  const cm = min + Math.floor(rSize * (max - min + 1));

  return { id: fish.id, tier: fish.tier, cm };
}

export function landFish(book: FishBook, c: Catch): FishBook {
  const prev = book.best[c.id];
  const best = prev === undefined || c.cm > prev ? { ...book.best, [c.id]: c.cm } : book.best;
  const sinceRare = c.tier >= 3 ? 0 : book.sinceRare + 1;
  const sinceLegend = c.tier === 4 ? 0 : book.sinceLegend + 1;
  return { v: 1, best, sinceRare, sinceLegend };
}

export function isNewKind(book: FishBook, id: FishId): boolean {
  return book.best[id] === undefined;
}
