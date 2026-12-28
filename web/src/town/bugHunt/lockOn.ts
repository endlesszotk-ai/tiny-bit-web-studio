/**
 * Bug Hunt lock-on and attack shapes (pure).
 * Owner 2026-12-19: "เวลากดโจมตีจะหันไปโจมตีใส่เป้าหมายที่ใกล้ที่สุดโดยอัตโนมัติ",
 * the sword reaches a little further (the swordsman was always hit first) and the
 * mage's normal attack is a little wider, like a small fireball blast.
 */

import { DIR8_VEC, type Dir8 } from "../freeMove.ts";
import { isTownTileSolid, type TilePoint } from "../townMap.ts";
import { near, type Enemy } from "./enemies.ts";

/** Lock-on range in tiles, centre to centre. */
export const LOCK_RADIUS = 6;

/** The nearest enemy within `radius` (ties: first in order), or null. */
export function lockTarget<T extends { x: number; y: number }>(
  hero: { x: number; y: number },
  enemies: readonly T[],
  radius = LOCK_RADIUS,
): T | null {
  let best: T | null = null;
  let bestDist = Infinity;
  for (const e of enemies) {
    const dist = Math.hypot(e.x - hero.x, e.y - hero.y);
    if (dist <= radius && dist < bestDist) {
      best = e;
      bestDist = dist;
    }
  }
  return best;
}

const SECTOR_DIRS: Record<number, Dir8> = {
  [-4]: "left",
  [-3]: "up-left",
  [-2]: "up",
  [-1]: "up-right",
  0: "right",
  1: "down-right",
  2: "down",
  3: "down-left",
  4: "left",
};

/** The 8-way facing nearest to the vector from to `to` (screen coordinates, y down). */
export function dir8Toward(from: { x: number; y: number }, to: { x: number; y: number }): Dir8 {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return "down";
  return SECTOR_DIRS[Math.round(Math.atan2(dy, dx) / (Math.PI / 4))] ?? "down";
}

/** Unit vector from `from` to `to`; straight down when they coincide. */
export function aimVector(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: 0, y: 1 };
  return { x: dx / len, y: dy / len };
}

/** A facing as a unit vector (diagonals normalised). */
export function unitDir(d: Dir8): { x: number; y: number } {
  const v = DIR8_VEC[d];
  const len = Math.hypot(v.x, v.y);
  return { x: v.x / len, y: v.y / len };
}

/** Distances (tiles) along the aim where the sword hits, from the hero's real position. */
export const SWORD_REACH = [0.6, 1.3] as const;

/** Sword hit points, nearest first; a wall (not the hero's own tile) cuts the swing short. */
export function swordPoints(
  origin: { x: number; y: number },
  aim: { x: number; y: number },
  solid: (x: number, y: number) => boolean = isTownTileSolid,
): TilePoint[] {
  const ownX = Math.round(origin.x);
  const ownY = Math.round(origin.y);
  const points: TilePoint[] = [];
  for (const d of SWORD_REACH) {
    const p = { x: origin.x + aim.x * d, y: origin.y + aim.y * d };
    const tx = Math.round(p.x);
    const ty = Math.round(p.y);
    const own = tx === ownX && ty === ownY;
    if (!own && solid(tx, ty)) break;
    points.push(p);
  }
  return points;
}

/** Half-size of the mage fireball blast, tiles. */
export const FIREBALL_SPLASH = 0.45;

/** Centre plus four offsets: a small blast about 2.4 tiles across against `near`. */
export function fireballBlast(center: TilePoint): TilePoint[] {
  return [
    center,
    { x: center.x + FIREBALL_SPLASH, y: center.y },
    { x: center.x - FIREBALL_SPLASH, y: center.y },
    { x: center.x, y: center.y + FIREBALL_SPLASH },
    { x: center.x, y: center.y - FIREBALL_SPLASH },
  ];
}

/** How many tiles the fireball flies: up to and including the first tile that touches an enemy. */
export function fireballStop(tiles: readonly TilePoint[], enemies: readonly Enemy[]): number {
  const hit = tiles.findIndex((t) => enemies.some((e) => near(e, t)));
  return hit === -1 ? tiles.length : hit + 1;
}
