/**
 * Bucket, show tank, and town cat feeding/gifts for caught fish (Owner,
 * 2026-12-26, docs/FESTIVAL_QUEST_PLAN.md, end of section 3). Pure: no React,
 * canvas, localStorage, Thai text, sound, Date, or Math.random.
 */
import type { CatCoat } from "../../townCast.ts";
import { FISH, type FishId, type Tier } from "./fish.ts";

export const KEEP_KEY = "tinybit-town-fish-keep";
export const BUCKET_MAX = 5;
export const TANK_MAX = 5;

export const CATS = ["ginger", "grey", "tuxedo"] as const satisfies readonly CatCoat[];

export const FAVOURITE: Readonly<Record<CatCoat, FishId>> = {
  ginger: "minnow",
  grey: "perch",
  tuxedo: "barb",
};

export const CAT_GIFTS = {
  ginger: ["twig", "feather", "coin"],
  grey: ["key", "shell", "marble"],
  tuxedo: ["ribbon", "bell", "note"],
} as const satisfies Readonly<Record<CatCoat, readonly string[]>>;

export type GiftId = (typeof CAT_GIFTS)[CatCoat][number];

export const GIFT_AT = [5, 8, 11] as const;

const MAX_POINTS = GIFT_AT[GIFT_AT.length - 1];

export interface KeptFish {
  readonly id: FishId;
  readonly cm: number;
}

export interface CatFriend {
  readonly points: number;
  readonly gifts: readonly GiftId[];
}

export interface FishKeep {
  readonly v: 1;
  readonly bucket: readonly KeptFish[];
  readonly tank: readonly KeptFish[];
  readonly cats: Readonly<Record<CatCoat, CatFriend>>;
}

export const NEW_KEEP: FishKeep = {
  v: 1,
  bucket: [],
  tank: [],
  cats: {
    ginger: { points: 0, gifts: [] },
    grey: { points: 0, gifts: [] },
    tuxedo: { points: 0, gifts: [] },
  },
};

interface FishMeta {
  readonly id: FishId;
  readonly tier: Tier;
  readonly cm: readonly [number, number];
}

const FISH_BY_ID: ReadonlyMap<string, FishMeta> = new Map(
  FISH.map((f) => [f.id, { id: f.id, tier: f.tier, cm: f.cm }]),
);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidIndex(index: number | undefined, length: number): index is number {
  return typeof index === "number" && Number.isInteger(index) && index >= 0 && index < length;
}

function parseFishList(value: unknown, max: number): KeptFish[] {
  if (!Array.isArray(value)) return [];
  const out: KeptFish[] = [];
  for (const entry of value) {
    if (out.length >= max) break;
    if (!isPlainObject(entry) || typeof entry.id !== "string") continue;
    const meta = FISH_BY_ID.get(entry.id);
    if (!meta) continue;
    const { cm } = entry;
    if (typeof cm !== "number" || !Number.isInteger(cm) || cm < meta.cm[0] || cm > meta.cm[1]) {
      continue;
    }
    out.push({ id: meta.id, cm });
  }
  return out;
}

function giftsEarned(points: number): number {
  let count = 0;
  for (const at of GIFT_AT) {
    if (points >= at) count++;
  }
  return count;
}

function parseCat(cat: CatCoat, value: unknown): CatFriend {
  if (!isPlainObject(value)) return { points: 0, gifts: [] };
  const rawPoints = value.points;
  const points =
    typeof rawPoints === "number" && Number.isInteger(rawPoints) && rawPoints >= 0
      ? Math.min(MAX_POINTS, rawPoints)
      : 0;
  const allowed: readonly GiftId[] = CAT_GIFTS[cat];
  const rawGifts = Array.isArray(value.gifts) ? value.gifts : [];
  const gifts = allowed.filter((g) => rawGifts.includes(g)).slice(0, giftsEarned(points));
  return { points, gifts };
}

/** Anything broken or from another version reads as a new keep. Never throws. */
export function parseKeep(raw: string | null): FishKeep {
  try {
    const d: unknown = JSON.parse(raw ?? "null");
    if (!isPlainObject(d) || d.v !== 1) return NEW_KEEP;
    const rawCats = isPlainObject(d.cats) ? d.cats : {};
    return {
      v: 1,
      bucket: parseFishList(d.bucket, BUCKET_MAX),
      tank: parseFishList(d.tank, TANK_MAX),
      cats: {
        ginger: parseCat("ginger", rawCats.ginger),
        grey: parseCat("grey", rawCats.grey),
        tuxedo: parseCat("tuxedo", rawCats.tuxedo),
      },
    };
  } catch {
    return NEW_KEEP;
  }
}

export function keepValue(keep: FishKeep): string {
  return JSON.stringify(keep);
}

/** Adds a caught fish to the end of the bucket. When full, replaces the `release` index. */
export function keepFish(keep: FishKeep, fish: KeptFish, release?: number): FishKeep {
  const item: KeptFish = { id: fish.id, cm: fish.cm };
  if (keep.bucket.length < BUCKET_MAX) {
    return { ...keep, bucket: [...keep.bucket, item] };
  }
  if (!isValidIndex(release, keep.bucket.length)) return keep;
  return { ...keep, bucket: [...keep.bucket.filter((_, i) => i !== release), item] };
}

/** Removes a fish from the bucket or tank. An invalid index leaves `keep` unchanged. */
export function releaseFish(keep: FishKeep, from: "bucket" | "tank", index: number): FishKeep {
  const list = keep[from];
  if (!isValidIndex(index, list.length)) return keep;
  const next = list.filter((_, i) => i !== index);
  return from === "bucket" ? { ...keep, bucket: next } : { ...keep, tank: next };
}

/** Moves a fish from the bucket to the end of the tank. A released tank fish is gone. */
export function showFish(keep: FishKeep, index: number, release?: number): FishKeep {
  if (!isValidIndex(index, keep.bucket.length)) return keep;
  const fish = keep.bucket[index];
  if (keep.tank.length < TANK_MAX) {
    return {
      ...keep,
      bucket: keep.bucket.filter((_, i) => i !== index),
      tank: [...keep.tank, fish],
    };
  }
  if (!isValidIndex(release, keep.tank.length)) return keep;
  return {
    ...keep,
    bucket: keep.bucket.filter((_, i) => i !== index),
    tank: [...keep.tank.filter((_, i) => i !== release), fish],
  };
}

export function isFriend(keep: FishKeep, cat: CatCoat): boolean {
  return keep.cats[cat].points >= GIFT_AT[0];
}

/** Feeds one fish from the bucket to a cat; may bring one gift when crossing GIFT_AT. */
export function feedCat(
  keep: FishKeep,
  cat: CatCoat,
  index: number,
  rand: () => number,
): { keep: FishKeep; gain: 0 | 1 | 2; gift: GiftId | null } {
  if (!isValidIndex(index, keep.bucket.length)) {
    return { keep, gain: 0, gift: null };
  }
  const fish = keep.bucket[index];
  const meta = FISH_BY_ID.get(fish.id);
  const gain: 1 | 2 =
    fish.id === FAVOURITE[cat] || (meta !== undefined && meta.tier >= 3) ? 2 : 1;
  const friend = keep.cats[cat];
  const nextPoints = Math.min(MAX_POINTS, friend.points + gain);
  const crossed = GIFT_AT.some((at) => friend.points < at && nextPoints >= at);
  const remaining = CAT_GIFTS[cat].filter((g) => !friend.gifts.includes(g));

  let gift: GiftId | null = null;
  let nextGifts = friend.gifts;
  if (crossed && remaining.length > 0) {
    gift = remaining[Math.floor(rand() * remaining.length)];
    nextGifts = CAT_GIFTS[cat].filter((g) => g === gift || friend.gifts.includes(g));
  }

  return {
    keep: {
      ...keep,
      bucket: keep.bucket.filter((_, i) => i !== index),
      cats: {
        ...keep.cats,
        [cat]: { points: nextPoints, gifts: nextGifts },
      },
    },
    gain,
    gift,
  };
}
