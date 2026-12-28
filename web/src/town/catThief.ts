/**
 * The cat thief who stole the festival invitations (W-31 phase 3, set 2).
 * Pure: no React, DOM, storage, Date, or Math.random; `rand` is injected.
 */
import { dir8FromVector, type Dir8 } from "./freeMove.ts";
import { nextInvite, questStatus, type InviteSpot, type QuestSave } from "./lanternQuest.ts";
import { activeLures } from "./questLures.ts";
import { stepFlee, type HeroView } from "./runaway.ts";
import { FOLK_ANCHORS, PAW_ANCHORS, RUN_ZONES } from "./townAnchors.ts";
import { findPath, type BlockedFn, type Dir } from "./townLogic.ts";
import { isTownTileSolid, type TilePoint } from "./townMap.ts";

const MAX_DT = 0.1;
const POP_DIST = 1.6;
const BAG_WAKE_DIST = 2.2;
const BAG_CATCH_DIST = 0.8;
const RETURN_HOME_DIST = 14;
export const BOLT_SPEED = 9;
export const BOLT_SECONDS = 1.4;
const CHASE_SPEED = 5.2;
const CHASE_RUN_SECONDS = 3;
const CHASE_PANT_SECONDS = 1.1;

export type ThiefEvent = "pop" | "caught";

export type ThiefState =
  | { readonly kind: "none" }
  | { readonly kind: "hide"; readonly spot: InviteSpot }
  | { readonly kind: "bolt"; readonly spot: InviteSpot; readonly path: readonly TilePoint[]; readonly t: number }
  | {
      readonly kind: "chase";
      readonly x: number;
      readonly y: number;
      readonly mode: "run" | "pant";
      readonly timer: number;
      readonly dir: Dir8 | null;
      readonly dirHold: number;
      readonly hop: number;
    };

export interface PawStep {
  readonly x: number;
  readonly y: number;
  readonly dir: Dir;
}

const pawCache = new Map<InviteSpot, readonly PawStep[]>();

function dirBetween(from: TilePoint, to: TilePoint): Dir {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "down" : "up";
}

function legStart(spot: InviteSpot): TilePoint {
  if (spot === "bush") return FOLK_ANCHORS.song.start;
  if (spot === "crate") return PAW_ANCHORS.bush;
  return PAW_ANCHORS.crate;
}

function nextSpotAfter(spot: InviteSpot): InviteSpot | null {
  if (spot === "bush") return "crate";
  if (spot === "crate") return "bag";
  return null;
}

function legSteps(target: InviteSpot): readonly PawStep[] {
  const cached = pawCache.get(target);
  if (cached) return cached;
  const start = legStart(target);
  const goal = PAW_ANCHORS[target];
  const path = findPath(start, goal, isTownTileSolid) ?? [];
  const steps: PawStep[] = path.map((pt, i) => {
    const prev = i === 0 ? start : path[i - 1];
    return { x: pt.x, y: pt.y, dir: dirBetween(prev, pt) };
  });
  pawCache.set(target, steps);
  return steps;
}

/** Walkable paw trail for the current invite leg (cached once per leg). */
export function pawTrail(q: QuestSave): readonly PawStep[] {
  const target = nextInvite(q);
  if (!target) return [];
  return legSteps(target);
}

/** First 4 paw prints leading to the bush before the invites quest is accepted. */
export function lurePaws(q: QuestSave): readonly PawStep[] {
  if (!activeLures(q).paws) return [];
  return legSteps("bush").slice(0, 4);
}

/**
 * How much of the cat peeks from PEEK_ANCHOR before the festival is lit:
 * 0 eyes, 1 +ears, 2 +tail, 3 full head silhouette; null when lit or invites active.
 */
export function peekLevel(q: QuestSave): 0 | 1 | 2 | 3 | null {
  if (q.lit) return null;
  if (questStatus(q, "invites") === "active") return null;
  const n = Math.min(3, q.done.length);
  return n as 0 | 1 | 2 | 3;
}

export function newThief(q: QuestSave): ThiefState {
  const spot = nextInvite(q);
  return spot ? { kind: "hide", spot } : { kind: "none" };
}

/** Current interpolated position and opacity of a bolting cat. */
export function boltPosition(state: Extract<ThiefState, { kind: "bolt" }>): {
  x: number;
  y: number;
  alpha: number;
  dir: Dir8;
} {
  const path = state.path;
  const alpha = Math.max(0, 1 - state.t / BOLT_SECONDS);
  if (path.length === 0) {
    const at = PAW_ANCHORS[state.spot];
    return { x: at.x, y: at.y, alpha, dir: "down" };
  }
  const dist = state.t * BOLT_SPEED;
  const maxIdx = path.length - 1;
  const idx = Math.min(maxIdx, Math.floor(dist));
  const frac = Math.min(1, Math.max(0, dist - idx));
  const a = path[idx];
  const b = path[Math.min(maxIdx, idx + 1)];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    x: a.x + dx * frac,
    y: a.y + dy * frac,
    alpha,
    dir: dir8FromVector(dx, dy) ?? "down",
  };
}

export function stepThief(
  state: ThiefState,
  q: QuestSave,
  hero: HeroView,
  dt: number,
  blocked: BlockedFn,
  rand: () => number,
): { state: ThiefState; take: InviteSpot | null; event: ThiefEvent | null } {
  const stepDt = Math.min(MAX_DT, Math.max(0, dt));
  const want = nextInvite(q);

  if (want === null && state.kind !== "bolt") {
    return { state: state.kind === "none" ? state : { kind: "none" }, take: null, event: null };
  }

  let cur = state;
  if (cur.kind === "bolt") {
    const t = cur.t + stepDt;
    if (t >= BOLT_SECONDS) {
      return { state: want ? { kind: "hide", spot: want } : { kind: "none" }, take: null, event: null };
    }
    return { state: { ...cur, t }, take: null, event: null };
  }

  if (cur.kind === "none") {
    cur = { kind: "hide", spot: want! };
  } else if (cur.kind === "hide" && cur.spot !== want) {
    cur = { kind: "hide", spot: want! };
  } else if (cur.kind === "chase" && want !== "bag") {
    cur = want ? { kind: "hide", spot: want } : { kind: "none" };
  }

  if (cur.kind === "hide") {
    const at = PAW_ANCHORS[cur.spot];
    const dist = Math.hypot(hero.x - at.x, hero.y - at.y);
    if (cur.spot === "bush" || cur.spot === "crate") {
      if (dist <= POP_DIST) {
        const nextSpot = nextSpotAfter(cur.spot);
        const rawPath = nextSpot ? (findPath(at, PAW_ANCHORS[nextSpot], isTownTileSolid) ?? []) : [];
        const path: TilePoint[] = [at, ...rawPath];
        return { state: { kind: "bolt", spot: cur.spot, path, t: 0 }, take: cur.spot, event: "pop" };
      }
      return { state: cur, take: null, event: null };
    }
    // bag spot
    if (dist <= BAG_WAKE_DIST) {
      return {
        state: { kind: "chase", x: at.x, y: at.y, mode: "run", timer: 0, dir: null, dirHold: 0, hop: 0 },
        take: null,
        event: "pop",
      };
    }
    return { state: cur, take: null, event: null };
  }

  if (cur.kind === "chase") {
    const dist = Math.hypot(hero.x - cur.x, hero.y - cur.y);
    if (dist <= BAG_CATCH_DIST) {
      return { state: { kind: "none" }, take: "bag", event: "caught" };
    }
    if (dist > RETURN_HOME_DIST) {
      return { state: { kind: "hide", spot: "bag" }, take: null, event: null };
    }
    if (cur.mode === "pant") {
      const timer = cur.timer - stepDt;
      if (timer <= 0) {
        return { state: { ...cur, mode: "run", timer: 0 }, take: null, event: null };
      }
      return { state: { ...cur, timer }, take: null, event: null };
    }
    const moved = stepFlee(cur.x, cur.y, cur.dir, cur.dirHold, hero, CHASE_SPEED, stepDt, RUN_ZONES.thief, blocked, rand);
    if (Math.hypot(hero.x - moved.x, hero.y - moved.y) <= BAG_CATCH_DIST) {
      return { state: { kind: "none" }, take: "bag", event: "caught" };
    }
    const timer = cur.timer + stepDt;
    if (timer >= CHASE_RUN_SECONDS) {
      return {
        state: {
          kind: "chase",
          x: moved.x,
          y: moved.y,
          mode: "pant",
          timer: CHASE_PANT_SECONDS,
          dir: null,
          dirHold: 0,
          hop: cur.hop + stepDt,
        },
        take: null,
        event: null,
      };
    }
    return {
      state: {
        kind: "chase",
        x: moved.x,
        y: moved.y,
        mode: "run",
        timer,
        dir: moved.dir,
        dirHold: moved.dirHold,
        hop: cur.hop + stepDt,
      },
      take: null,
      event: null,
    };
  }

  return { state: cur, take: null, event: null };
}
