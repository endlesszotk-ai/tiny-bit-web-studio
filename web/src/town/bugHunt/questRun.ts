// Bug Hunt fix round 1 (audit 2026-12-24): what one boss fight is measured by, the
// stars and records it leaves on this device, and what Jai says after a defeat.
// Pure: no React, no storage access; times are quest-clock seconds.
import type { HeroClass } from "../townAttack.ts";
import type { BossMode } from "./enemies.ts";

/** What hurt the hero last. */
export type HitCause = "bug" | "touch" | "charge";

export function hitCause(source: "bug" | "boss", bossMode: BossMode | null): HitCause {
  if (source === "bug") return "bug";
  return bossMode === "charge" ? "charge" : "touch";
}

/** Jai's one tip on the defeat card, by the hit that ended the fight. */
export const DEFEAT_TIPS: Readonly<Record<HitCause, string>> = {
  bug: "บั๊กตัวเล็กก็เจ็บนะ เดินถอยไปตีไป อย่าให้มันรุม",
  touch: "แค่ชนตัวบอสก็เจ็บแล้ว เว้นระยะไว้ รอมันมึนค่อยเข้าไปตี",
  charge: "เห็นทางสีแดงเมื่อไหร่ แดชออกด้านข้างเลย ปล่อยให้มันชนกำแพงเอง",
};

// ---------------------------------------------------------------- one fight
export interface BossRun {
  /** Whole seconds from the boss's first move to its last. */
  seconds: number;
  /** Hits taken in that time, on shields too. */
  hits: number;
}

/** The second star: the boss down within this many seconds. */
export const FAST_SECONDS = 40;

export interface Stars {
  won: true;
  fast: boolean;
  clean: boolean;
}

export const starsOf = (run: BossRun): Stars => ({ won: true, fast: run.seconds <= FAST_SECONDS, clean: run.hits === 0 });
export const starCount = (s: Stars): number => 1 + Number(s.fast) + Number(s.clean);
/** Never colour alone: filled and empty stars. */
export const starRow = (count: number): string => "★".repeat(count) + "☆".repeat(3 - count);

// ------------------------------------------------------------------ records
/** The best of each hero on this device; versioned by its key. */
export const BUG_HUNT_KEY = "tinybit-town-bughunt";

export interface HeroRecord {
  seconds: number;
  stars: number;
}
export type BugHuntRecords = Partial<Record<HeroClass, HeroRecord>>;

const CLASSES: readonly HeroClass[] = ["warrior", "mage", "archer", "cat"];

/** Anything broken reads as no record. */
export function parseRecords(raw: string | null): BugHuntRecords {
  const out: BugHuntRecords = {};
  if (!raw) return out;
  try {
    const data = JSON.parse(raw) as Record<string, { seconds?: unknown; stars?: unknown } | null> | null;
    if (typeof data !== "object" || data === null) return out;
    for (const cls of CLASSES) {
      const r = Object.hasOwn(data, cls) ? data[cls] : null;
      const { seconds, stars } = r ?? {};
      if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) continue;
      if (stars !== 1 && stars !== 2 && stars !== 3) continue;
      out[cls] = { seconds, stars };
    }
  } catch {
    return {};
  }
  return out;
}

/** Keeps the shortest time and the most stars, each on its own. */
export function withRun(records: BugHuntRecords, cls: HeroClass, run: BossRun): BugHuntRecords {
  const old = records[cls];
  const stars = starCount(starsOf(run));
  return {
    ...records,
    [cls]: old ? { seconds: Math.min(old.seconds, run.seconds), stars: Math.max(old.stars, stars) } : { seconds: run.seconds, stars },
  };
}

/** How much of the boss is left, in whole percent; at least 1 while it stands. */
export const bossLeftPercent = (hp: number, maxHp: number): number => Math.max(1, Math.round((hp / maxHp) * 100));

/** Speed of the fight with the shared slow pace on. */
export const FIGHT_SLOW = 0.6;
