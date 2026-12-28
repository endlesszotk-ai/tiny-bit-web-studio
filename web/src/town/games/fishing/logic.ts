/**
 * Pure rules for the lantern festival fishing mini-game (docs/FESTIVAL_QUEST_BUILD.md
 * section 4A). Phases: aim -> float -> bite -> reel -> caught | lost.
 * Pure: no React, DOM, storage, Date, or Math.random.
 */
import { clamp, triangle } from "../kit.ts";
import { fishOut, rollFish, type Catch, type FishBook, type FishTrip, type Tier } from "./fish.ts";
import { FORCE, HABITS_OF, isFight, moveAt, type Habit, type Move } from "./habits.ts";

export type FishingPhase = "aim" | "float" | "bite" | "reel" | "caught" | "lost";
export type LossReason = "early" | "late" | "snap";
export type TensionBand = "slack" | "good" | "tight";

/** Full back-and-forth period of the cast pointer in seconds. */
export const AIM_PERIOD = 1.6;
/** Maximum distance from the shadow that counts as a close cast (0..1 scale). */
export const CLOSE_AIM_DIST = 0.16;
/** Wait ranges (seconds) before the bobber sinks. */
export const CLOSE_WAIT = { min: 1.5, max: 3.0 } as const;
export const FAR_WAIT = { min: 2.5, max: 4.0 } as const;
/** Time (seconds) the bobber flies in the air before hitting the water. */
export const CAST_SECONDS = 0.5;
/** Duration of each bobber nibble in seconds. */
export const NIBBLE_SECONDS = 0.35;
/** Max nibbles before the bobber sinks (0..3). */
export const MAX_NIBBLES = 3;

/** Tension thresholds (0..1 scale). */
export const TENSION_START = 0.15;
export const TENSION_GOOD_MIN = 0.35;
export const TENSION_RED = 0.8;
export const TENSION_SNAP = 1.0;
/** Max tension allowed during the guided first catch (line never snaps). */
export const GUIDED_MAX_TENSION = 0.85;

/** Slow mode multipliers. */
export const SLOW_BITE_MULT = 1.6;
export const SLOW_TENSION_MULT = 0.6;

/** Seconds spent revealing a catch before showing its details and buttons. */
export const REVEAL_SECONDS: Readonly<Record<Tier, number>> = {
  1: 0.6,
  2: 0.6,
  3: 1.6,
  4: 2.4,
};

export interface TierTune {
  readonly biteSeconds: number;
  readonly restSeconds: number;
  readonly fightSeconds: number;
  readonly pullRest: number;
  readonly pullFight: number;
  readonly tensionRest: number;
  readonly tensionFight: number;
  readonly relaxRest: number;
  readonly relaxFight: number;
  readonly slipFight: number;
}

export const TIER_TUNE: Readonly<Record<Tier, TierTune>> = {
  1: {
    biteSeconds: 1.2,
    restSeconds: 2.2,
    fightSeconds: 1.0,
    pullRest: 0.42,
    pullFight: 0.14,
    tensionRest: 0.22,
    tensionFight: 0.52,
    relaxRest: 0.55,
    relaxFight: 0.35,
    slipFight: 0,
  },
  2: {
    biteSeconds: 1.0,
    restSeconds: 1.8,
    fightSeconds: 1.2,
    pullRest: 0.34,
    pullFight: 0.1,
    tensionRest: 0.28,
    tensionFight: 0.68,
    relaxRest: 0.5,
    relaxFight: 0.32,
    slipFight: 0.02,
  },
  3: {
    biteSeconds: 0.85,
    restSeconds: 1.1,
    fightSeconds: 1.1,
    pullRest: 0.36,
    pullFight: 0.08,
    tensionRest: 0.35,
    tensionFight: 0.72,
    relaxRest: 0.48,
    relaxFight: 0.3,
    slipFight: 0.03,
  },
  4: {
    biteSeconds: 0.75,
    restSeconds: 1.1,
    fightSeconds: 1.0,
    pullRest: 0.34,
    pullFight: 0.06,
    tensionRest: 0.4,
    tensionFight: 0.82,
    relaxRest: 0.48,
    relaxFight: 0.3,
    slipFight: 0.03,
  },
};

export interface FishingState {
  readonly phase: FishingPhase;
  readonly book: FishBook;
  readonly trip: FishTrip;
  readonly slow: boolean;
  readonly guided: boolean;
  /** Elapsed time inside the current phase (seconds). */
  readonly t: number;
  /** Shadow position along the cast bar (0..1). */
  readonly shadow: number;
  /** Current pointer position along the cast bar (0..1). */
  readonly aim: number;
  /** Whether the cast landed close to the shadow. */
  readonly close: boolean;
  /** Wait duration in `float` before the bobber sinks. */
  readonly waitSeconds: number;
  /** How many nibbles happen before sinking (0..3). */
  readonly nibbles: number;
  /** Start times (within `float`) of each nibble dip. */
  readonly nibbleAt: readonly number[];
  /** Bite window duration (seconds) after applying tier and slow mode. */
  readonly biteLimit: number;
  /** The fish rolled when casting (null before cast). */
  readonly fish: Catch | null;
  /** Reason for losing (null unless phase === "lost"). */
  readonly loss: LossReason | null;
  /** Reel progress (0..1; 1 = caught). */
  readonly progress: number;
  /** Line tension (0..1; >= 0.8 is red/tight, 1.0 snaps). */
  readonly tension: number;
  /** True while the main button is actively reeling. */
  readonly holding: boolean;
  /** True after the press that hooked the fish, until released once. */
  readonly mustRelease: boolean;
  /** True while the fish is currently fighting during `reel`. */
  readonly fighting: boolean;
  /** Current move during `reel` ("calm" outside `reel`). */
  readonly move: Move;
  /** Seconds spent in the current move (0 outside `reel`). */
  readonly moveFor: number;
  /** True shortly before a fight move begins during `reel`. */
  readonly warn: boolean;
}

export interface FishingOptions {
  readonly slow?: boolean;
  readonly guided?: boolean;
  readonly shadow?: number;
}

export function newFishing(book: FishBook, trip: FishTrip, opts: FishingOptions = {}): FishingState {
  return {
    phase: "aim",
    book,
    trip,
    slow: opts.slow ?? false,
    guided: opts.guided ?? false,
    t: 0,
    shadow: clamp(opts.shadow ?? 0.5, 0.15, 0.85),
    aim: 0,
    close: false,
    waitSeconds: 0,
    nibbles: 0,
    nibbleAt: [],
    biteLimit: 0,
    fish: null,
    loss: null,
    progress: 0,
    tension: TENSION_START,
    holding: false,
    mustRelease: false,
    fighting: false,
    move: "calm",
    moveFor: 0,
    warn: false,
  };
}

export function habitsFor(state: FishingState): readonly Habit[] {
  return state.guided || !state.fish ? ["steady"] : HABITS_OF[state.fish.id];
}

export function isRevealed(state: FishingState): boolean {
  return state.phase === "caught" && state.fish !== null && state.t >= REVEAL_SECONDS[state.fish.tier];
}

function shadowPosAt(state: FishingState, fromDx: number, at: number): { dx: number; dy: number } {
  const since = Math.max(0, at - CAST_SECONDS);
  const waitSpan = Math.max(0.1, state.waitSeconds - CAST_SECONDS);
  const p = clamp(since / waitSpan, 0, 1);

  // Circle shrinks smoothly from 26x8 to 14x5, about one turn every 2.2 s.
  const rx = 26 + (14 - 26) * p;
  const ry = 8 + (5 - 8) * p;
  const startAngle = fromDx >= 0 ? 0 : Math.PI;
  const angle = startAngle + (since / 2.2) * Math.PI * 2;
  const cx = Math.cos(angle) * rx;
  const cy = Math.sin(angle) * ry;

  // Approach during the first 40% of the wait after landing.
  const u = clamp(p / 0.4, 0, 1);
  let dx = fromDx + (cx - fromDx) * u;
  let dy = cy * u;

  // During a nibble, dart smoothly to within 4 px of the bobber and back.
  for (const start of state.nibbleAt) {
    if (at >= start && at < start + NIBBLE_SECONDS) {
      const q = (at - start) / NIBBLE_SECONDS;
      const dist = Math.hypot(dx, dy);
      if (dist > 3) {
        const targetScale = 3 / dist;
        // A fish still on its way in from a far cast only turns towards it: no jump.
        const near = clamp((50 - dist) / 25, 0, 1);
        const scale = 1 - (1 - targetScale) * near * Math.sin(q * Math.PI);
        dx *= scale;
        dy *= scale;
      }
      break;
    }
  }

  // In the last 0.25 s before the sink, swim smoothly to (0, 0).
  const rem = state.waitSeconds - at;
  if (rem <= 0.25) {
    const s = clamp(rem / 0.25, 0, 1);
    dx *= s;
    dy *= s;
  }

  return { dx, dy };
}

/**
 * Shadow offset from the bobber in art px (before rounding) during `float`
 * after `CAST_SECONDS`. Continuous in time.
 */
export function shadowAt(state: FishingState, fromDx: number): { dx: number; dy: number; left: boolean } {
  const cur = shadowPosAt(state, fromDx, state.t);
  const prev = shadowPosAt(state, fromDx, Math.max(CAST_SECONDS, state.t - 1 / 60));
  const left = cur.dx === prev.dx ? fromDx >= 0 : cur.dx < prev.dx;
  return { dx: cur.dx, dy: cur.dy, left };
}

export function tensionBand(tension: number): TensionBand {
  if (tension > TENSION_RED) return "tight";
  if (tension >= TENSION_GOOD_MIN) return "good";
  return "slack";
}

export function isRedTension(tension: number): boolean {
  return tension > TENSION_RED;
}

export function isNibbling(state: FishingState): boolean {
  if (state.phase !== "float") return false;
  return state.nibbleAt.some((start) => state.t >= start && state.t < start + NIBBLE_SECONDS);
}

export function biteLimitFor(tier: Tier, slow: boolean): number {
  const base = TIER_TUNE[tier].biteSeconds;
  return slow ? base * SLOW_BITE_MULT : base;
}

function buildNibbles(waitSeconds: number, count: number): number[] {
  if (count <= 0) return [];
  const gap = (waitSeconds - CAST_SECONDS - count * NIBBLE_SECONDS) / (count + 1);
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(CAST_SECONDS + gap * (i + 1) + i * NIBBLE_SECONDS);
  }
  return out;
}

function rollGuidedFish(trip: FishTrip, rand: () => number): Catch {
  const pool = fishOut(1, trip);
  const fish = pool[Math.floor(rand() * pool.length)];
  const [min, max] = fish.cm;
  const cm = min + Math.floor(rand() * (max - min + 1));
  return { id: fish.id, tier: 1, cm };
}

function cast(state: FishingState, rand: () => number): FishingState {
  const fish = state.guided ? rollGuidedFish(state.trip, rand) : rollFish(state.book, state.trip, rand);
  const close = Math.abs(state.aim - state.shadow) <= CLOSE_AIM_DIST;
  const range = state.guided || close ? CLOSE_WAIT : FAR_WAIT;
  const waitSeconds = range.min + rand() * (range.max - range.min);
  const maxNibbles = Math.max(
    0,
    Math.min(MAX_NIBBLES, Math.floor((waitSeconds - CAST_SECONDS) / (NIBBLE_SECONDS + 0.1))),
  );
  const nibbles = Math.min(maxNibbles, Math.floor(rand() * (maxNibbles + 1)));
  return {
    ...state,
    phase: "float",
    t: 0,
    close,
    waitSeconds,
    nibbles,
    nibbleAt: buildNibbles(waitSeconds, nibbles),
    biteLimit: biteLimitFor(fish.tier, state.slow),
    fish,
    loss: null,
    progress: 0,
    tension: TENSION_START,
    holding: false,
    mustRelease: false,
    fighting: false,
    move: "calm",
    moveFor: 0,
    warn: false,
  };
}

/** Main button down. `rand` is used when casting from `aim`. */
export function press(state: FishingState, rand: () => number): FishingState {
  switch (state.phase) {
    case "aim":
      return cast(state, rand);
    case "float":
      if (state.t < CAST_SECONDS || state.guided) return state;
      return { ...state, phase: "lost", t: 0, loss: "early", holding: false, mustRelease: false };
    case "bite":
      // The tap that hooks the fish never counts as holding in `reel`.
      return {
        ...state,
        phase: "reel",
        t: 0,
        progress: 0,
        tension: TENSION_START,
        holding: false,
        mustRelease: true,
        fighting: false,
        move: "calm",
        moveFor: 0,
        warn: false,
      };
    case "reel":
      if (state.mustRelease || state.holding) return state;
      return { ...state, holding: true };
    case "caught":
    case "lost":
      return state;
  }
}

/** Main button up. */
export function release(state: FishingState): FishingState {
  if (!state.holding && !state.mustRelease) return state;
  return { ...state, holding: false, mustRelease: false };
}

/** System cancelled the hold: counts identically to release. */
export function cancel(state: FishingState): FishingState {
  return release(state);
}

/** Start a fresh cast in `aim`, keeping book, trip, slow, and shadow settings. */
export function resetCast(state: FishingState, opts: Partial<Pick<FishingOptions, "slow" | "guided" | "shadow">> = {}): FishingState {
  return newFishing(state.book, state.trip, {
    slow: opts.slow ?? state.slow,
    guided: opts.guided ?? state.guided,
    shadow: opts.shadow ?? state.shadow,
  });
}

/** Advance game time immutably by `dt` seconds. */
export function step(state: FishingState, dt: number): FishingState {
  if (dt <= 0) return state;
  switch (state.phase) {
    case "aim": {
      const t = state.t + dt;
      return { ...state, t, aim: triangle(t, AIM_PERIOD) };
    }
    case "float": {
      const t = state.t + dt;
      if (t >= state.waitSeconds) {
        return { ...state, phase: "bite", t: 0 };
      }
      return { ...state, t };
    }
    case "bite": {
      const t = state.t + dt;
      if (!state.guided && t >= state.biteLimit) {
        return { ...state, phase: "lost", t: 0, loss: "late", holding: false, mustRelease: false };
      }
      return { ...state, t };
    }
    case "reel": {
      const fish = state.fish;
      if (!fish) return state;
      const tune = TIER_TUNE[fish.tier];
      const t = state.t + dt;
      const { move, since, warn } = moveAt(habitsFor(state), tune.restSeconds, tune.fightSeconds, t);
      const fighting = isFight(move);
      const tensionMult = state.slow ? SLOW_TENSION_MULT : 1;

      let tension = state.tension;
      let progress = state.progress;

      if (state.holding) {
        const force = FORCE[move];
        const rise = (fighting ? tune.tensionFight : tune.tensionRest) * force.tension * tensionMult;
        const pull = (fighting ? tune.pullFight : tune.pullRest) * force.pull;
        tension += rise * dt;
        progress = Math.min(1, progress + pull * dt);
      } else {
        const relax = fighting ? tune.relaxFight : tune.relaxRest;
        tension = Math.max(0, tension - relax * dt);
        if (fighting && tune.slipFight > 0) {
          progress = Math.max(0, progress - tune.slipFight * dt);
        }
      }

      if (state.guided) {
        tension = Math.min(GUIDED_MAX_TENSION, tension);
      } else if (tension >= TENSION_SNAP) {
        return {
          ...state,
          phase: "lost",
          t: 0,
          loss: "snap",
          tension: TENSION_SNAP,
          progress,
          holding: false,
          mustRelease: false,
          fighting: false,
          move: "calm",
          moveFor: 0,
          warn: false,
        };
      }

      if (progress >= 1) {
        return {
          ...state,
          phase: "caught",
          t: 0,
          progress: 1,
          tension: clamp(tension, 0, TENSION_SNAP),
          holding: false,
          mustRelease: false,
          fighting: false,
          move: "calm",
          moveFor: 0,
          warn: false,
        };
      }

      return {
        ...state,
        t,
        progress,
        tension: clamp(tension, 0, TENSION_SNAP),
        fighting,
        move,
        moveFor: since,
        warn,
      };
    }
    case "caught": {
      if (!state.fish) return state;
      const limit = REVEAL_SECONDS[state.fish.tier];
      if (state.t >= limit) return state;
      return { ...state, t: Math.min(limit, state.t + dt) };
    }
    case "lost":
      return state;
  }
}
