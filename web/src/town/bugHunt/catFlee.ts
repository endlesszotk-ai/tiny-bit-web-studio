// Cats run from live bugs during a Bug Hunt fight (Owner 2026-12-18:
// "ให้แมวคอยวิ่งหลบบั๊กด้วย"). Pure: the scene feeds positions in tiles.
import { CAT_WANDER, DIR_VEC, type BlockedFn, type Dir, type WanderZone } from "../townLogic.ts";

/** A cat flees a bug within this many tiles (Euclidean). */
export const CAT_FLEE_RADIUS = 3;
/** Fleeing speed: twice the cat's stroll. */
export const CAT_FLEE_SPEED = 2 * CAT_WANDER.speed;
/** The "!" stays this long after the last bug was near. */
export const CAT_SCARED_SECONDS = 0.8;

interface Point {
  x: number;
  y: number;
}

const FLEE_ORDER: readonly Dir[] = ["up", "down", "left", "right"];

const nearestDistance = (p: Point, threats: readonly Point[]): number =>
  threats.reduce((best, t) => Math.min(best, Math.hypot(p.x - t.x, p.y - t.y)), Infinity);

/**
 * The direction a cat steps to get away from the nearest bug, or null when no
 * bug is within CAT_FLEE_RADIUS or no free neighbour tile (inside the zone)
 * takes it farther from the nearest bug.
 */
export function catFleeDir(
  cat: Point,
  threats: readonly Point[],
  zone: WanderZone,
  blocked: BlockedFn,
): Dir | null {
  if (nearestDistance(cat, threats) > CAT_FLEE_RADIUS) return null;
  const tile = { x: Math.round(cat.x), y: Math.round(cat.y) };
  let best: Dir | null = null;
  let bestDistance = nearestDistance(tile, threats);
  for (const dir of FLEE_ORDER) {
    const v = DIR_VEC[dir];
    const x = tile.x + v.x;
    const y = tile.y + v.y;
    if (x < zone.x0 || x > zone.x1 || y < zone.y0 || y > zone.y1 || blocked(x, y)) continue;
    const distance = nearestDistance({ x, y }, threats);
    if (distance > bestDistance) {
      best = dir;
      bestDistance = distance;
    }
  }
  return best;
}
