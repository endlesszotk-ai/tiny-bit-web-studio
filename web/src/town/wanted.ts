/**
 * Nickname and partner visibility rules for the lantern festival wanted poster (W-31 1B).
 * Pure: no React, DOM, storage, Date, or Math.random.
 */
import type { BugHuntRecords } from "./bugHunt/questRun.ts";
import { FISH, type FishBook } from "./games/fishing/fish.ts";
import { STAMP_PLACES } from "./stampBook.ts";
import { HERO_CHOICES } from "./townCast.ts";

export type NicknameId = "feeder" | "angler" | "hunter" | "boss" | "sneak";

export interface NicknameFacts {
  readonly catFriend: boolean;
  readonly rareFish: boolean;
  readonly bugStars: number;
  readonly stamps: number;
}

/** First matching rule wins, in fixed priority order. */
export function nicknameOf({ catFriend, rareFish, bugStars, stamps }: NicknameFacts): NicknameId {
  if (catFriend) return "feeder";
  if (rareFish) return "angler";
  if (bugStars >= 3) return "hunter";
  if (stamps >= STAMP_PLACES.length) return "boss";
  return "sneak";
}

/** True if the fish book records at least one tier >= 3 catch. */
export function hasRareFish(book: FishBook): boolean {
  return FISH.some((f) => f.tier >= 3 && book.best[f.id] !== undefined);
}

/** Highest Bug Hunt star count recorded across heroes, or 0. */
export function bestStars(records: BugHuntRecords): number {
  let max = 0;
  for (const r of Object.values(records)) {
    if (r && r.stars > max) max = r.stars;
  }
  return max;
}

/** True once the reward reveal is complete and the active hero is not the cat hero. */
export function partnerKnown(revealed: boolean, heroIndex: number): boolean {
  const hero = HERO_CHOICES[heroIndex];
  return revealed && Boolean(hero && !hero.lockedUntilLit);
}
