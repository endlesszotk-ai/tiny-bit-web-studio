// Jai during the Bug Hunt (overhaul round 1, Owner 2026-12-18: "แอคชั่นของ
// จ๋ายก็สำคัญช่วยโฟกัสด้วยนะ"): he walks (never warps) to a safe spot near
// the hero, away from the bugs, and reacts to the fight. Pure: no React, no
// canvas. He is never hit and never blocks an enemy.
import { findPath } from "../townLogic.ts";
import { DIR8_VEC, type Dir8 } from "../freeMove.ts";
import type { TilePoint } from "../townMap.ts";
import { stepsFrom } from "./arena.ts";
import { DASH_TILES } from "./combat.ts";

type Blocked = (x: number, y: number) => boolean;

/** Jai's run during the quest, tiles per second (the hero walks 6). */
export const JAI_QUEST_SPEED = 6.5;
/** He looks for a new spot this often while the fight goes on (seconds). */
export const JAI_THINK_SECONDS = 0.5;
/** A good spot: this many tiles from the hero (straight line), and at least SAFE from every enemy. */
export const JAI_NEAR = { min: 3, max: 7 } as const;
export const JAI_SAFE_DISTANCE = 3.5;
/** In boss phase 3 he keeps farther from the enemies (BH-R2-6, §13.9). */
export const JAI_SAFE_DISTANCE_PHASE3 = 4.5;
/** He walks at most this many steps to a new spot (he stays in the scene). */
export const JAI_MAX_STEPS = 14;

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

const nearestThreat = (t: { x: number; y: number }, threats: readonly { x: number; y: number }[]) =>
  threats.reduce((m, e) => Math.min(m, dist(t, e)), Infinity);

/** How far Jai keeps from enemies: farther in boss phase 3 (BH-R2-6, §13.9). */
export function jaiSafeDistance(bossPhase: number | null | undefined): number {
  return bossPhase != null && bossPhase >= 3 ? JAI_SAFE_DISTANCE_PHASE3 : JAI_SAFE_DISTANCE;
}

/** The tiles straight ahead of the hero that a dash covers (distance 1..n); blocking is not checked. */
export function dashLane(hero: TilePoint, facing: Dir8, n = DASH_TILES): TilePoint[] {
  const v = DIR8_VEC[facing];
  return Array.from({ length: n }, (_, i) => ({ x: hero.x + v.x * (i + 1), y: hero.y + v.y * (i + 1) }));
}

/** Is Jai's spot no good any more (a bug is close, or the hero walked off)? */
export function jaiNeedsMove(
  jai: TilePoint,
  hero: { x: number; y: number },
  threats: readonly { x: number; y: number }[],
  safe = JAI_SAFE_DISTANCE,
): boolean {
  const h = dist(jai, hero);
  return h < JAI_NEAR.min - 1 || h > JAI_NEAR.max + 2 || nearestThreat(jai, threats) < safe;
}

/**
 * The best spot for Jai and the walk there: a free tile he can reach in at
 * most JAI_MAX_STEPS, JAI_NEAR tiles from the hero, as far from the enemies
 * as it gets (capped, so he does not run off), with short walks preferred.
 * Null when he has nowhere to go (he then stays put).
 */
export function pickJaiSpot(
  jai: TilePoint,
  hero: { x: number; y: number },
  threats: readonly { x: number; y: number }[],
  blocked: Blocked,
  opts?: { facing?: Dir8; safe?: number },
): { goal: TilePoint; path: TilePoint[] } | null {
  const heroTile = { x: Math.round(hero.x), y: Math.round(hero.y) };
  const lane = opts?.facing ? dashLane(heroTile, opts.facing) : [];
  const safeDist = opts?.safe ?? JAI_SAFE_DISTANCE;
  const steps = stepsFrom(jai, blocked);
  let best: { goal: TilePoint; score: number } | null = null;
  for (const [k, d] of steps) {
    if (d > JAI_MAX_STEPS) continue;
    const [x, y] = k.split(",").map(Number);
    const t = { x, y };
    if (x === heroTile.x && y === heroTile.y) continue;
    const h = dist(t, hero);
    if (h < JAI_NEAR.min || h > JAI_NEAR.max) continue;
    if (lane.some((l) => l.x === x && l.y === y)) continue;
    const nearest = nearestThreat(t, threats);
    const score = Math.min(nearest, 8) - d * 0.15 - Math.abs(h - 5) * 0.2 - (nearest < safeDist ? 10 : 0);
    if (!best || score > best.score) best = { goal: t, score };
  }
  if (!best) return null;
  if (best.goal.x === jai.x && best.goal.y === jai.y) return { goal: best.goal, path: [] };
  const path = findPath(jai, best.goal, blocked);
  return path ? { goal: best.goal, path } : null;
}

export type JaiReaction = "flinch" | "cheer" | "point" | "celebrate";

/** How long each reaction plays (seconds); the celebration lasts until the badge. */
export const JAI_REACTION_SECONDS: Record<JaiReaction, number> = {
  flinch: 0.45,
  cheer: 0.7,
  point: 1.6,
  celebrate: 6,
};

/**
 * How a reaction moves Jai's sprite at `t` seconds in (world px): `lift`
 * up for hops, `dx` sideways for the flinch shiver. With reduced motion he
 * holds still (the "!" tag still shows).
 */
export function jaiReactionPose(kind: JaiReaction, t: number, reduced: boolean): { lift: number; dx: number } {
  if (reduced || t < 0) return { lift: 0, dx: 0 };
  switch (kind) {
    case "flinch":
      return { lift: t < 0.12 ? 2 : 0, dx: t < 0.3 ? (Math.floor(t * 30) % 2 ? 1 : -1) : 0 };
    case "cheer": {
      const k = Math.min(1, t / 0.35);
      return { lift: Math.round(Math.sin(Math.PI * k) * 5), dx: 0 };
    }
    case "celebrate": {
      const k = (t % 0.45) / 0.45;
      return { lift: Math.round(Math.sin(Math.PI * k) * 4), dx: 0 };
    }
    case "point":
      return { lift: 0, dx: 0 };
  }
}
