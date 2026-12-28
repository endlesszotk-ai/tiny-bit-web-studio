/**
 * Five fight habits and beat timings for the lantern festival fishing game.
 * Pure: no React, DOM, storage, Date, or Math.random.
 */
import type { FishId } from "./fish.ts";

export type Habit = "steady" | "dart" | "dive" | "leap" | "bluff";
export type Move = "calm" | "run" | "dart" | "dive" | "leap" | "tired";

export const isFight = (m: Move): boolean =>
  m === "run" || m === "dart" || m === "dive" || m === "leap";

export interface Beat {
  readonly move: Move;
  readonly of: number;
}

export const HABIT_BEATS: Readonly<Record<Habit, readonly Beat[]>> = {
  steady: [
    { move: "calm", of: 1 },
    { move: "run", of: 1 },
  ],
  dart: [
    { move: "calm", of: 0.7 },
    { move: "dart", of: 0.45 },
    { move: "calm", of: 0.3 },
    { move: "dart", of: 0.45 },
  ],
  dive: [
    { move: "calm", of: 1.25 },
    { move: "dive", of: 1.35 },
  ],
  leap: [
    { move: "calm", of: 0.8 },
    { move: "leap", of: 0.5 },
    { move: "calm", of: 0.35 },
    { move: "leap", of: 0.5 },
  ],
  bluff: [
    { move: "calm", of: 0.6 },
    { move: "tired", of: 0.6 },
    { move: "run", of: 1.1 },
  ],
};

export const HABITS_OF: Readonly<Record<FishId, readonly Habit[]>> = {
  minnow: ["steady"],
  barb: ["steady"],
  tilapia: ["steady"],
  perch: ["dart"],
  gourami: ["dart"],
  snakehead: ["leap"],
  featherback: ["dart"],
  catfish: ["dive"],
  goldfish: ["bluff"],
  snowcarp: ["dive"],
  moondragon: ["dive", "leap"],
  lanternfish: ["bluff", "dart"],
};

export const FORCE: Readonly<Record<Move, { tension: number; pull: number }>> = {
  calm: { tension: 1, pull: 1 },
  run: { tension: 1, pull: 1 },
  dart: { tension: 1.1, pull: 1 },
  dive: { tension: 1, pull: 0.8 },
  leap: { tension: 1.05, pull: 1 },
  tired: { tension: 1, pull: 1.25 },
};

export const WARN_SECONDS = 0.35;

export function moveAt(
  habits: readonly Habit[],
  rest: number,
  fight: number,
  t: number,
): { move: Move; since: number; warn: boolean } {
  const beats: Beat[] = [];
  for (const h of habits) {
    for (const b of HABIT_BEATS[h]) beats.push(b);
  }
  if (beats.length === 0) {
    return { move: "calm", since: 0, warn: false };
  }

  const lengths = beats.map((b) => b.of * (isFight(b.move) ? fight : rest));
  let total = 0;
  for (const len of lengths) total += len;
  if (total <= 0) {
    return { move: beats[0].move, since: 0, warn: false };
  }

  let at = t <= 0 ? 0 : t % total;
  if (at >= total) at = 0;

  let acc = 0;
  for (let i = 0; i < beats.length; i += 1) {
    const len = lengths[i];
    if (at < acc + len) {
      const cur = beats[i];
      const next = beats[(i + 1) % beats.length];
      const since = at - acc;
      const left = len - since;
      const warn = !isFight(cur.move) && isFight(next.move) && left <= WARN_SECONDS;
      return { move: cur.move, since, warn };
    }
    acc += len;
  }

  const last = beats[beats.length - 1];
  const next = beats[0];
  const warn = !isFight(last.move) && isFight(next.move);
  return { move: last.move, since: 0, warn };
}
