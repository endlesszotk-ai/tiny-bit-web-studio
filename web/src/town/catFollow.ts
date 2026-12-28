// The cat that follows the player (stampBook.ts, three stamps). Pure: the scene
// feeds tiles and decides whom the cat may not walk through.
import { faceToward, findPath, followPath, WALK_SPEED, type BlockedFn, type Walker } from "./townLogic.ts";
import type { TilePoint } from "./townMap.ts";

/** It sits down this many steps away, and gets up once the hero is farther. */
const NEAR = 1;
const FAR = 2;

/** One frame of following; `blocked` must hold the hero's own tiles too. */
export function followHero(cat: Walker, hero: TilePoint, dt: number, blocked: BlockedFn): Walker {
  const steps = Math.abs(hero.x - cat.tile.x) + Math.abs(hero.y - cat.tile.y);
  if (!cat.target && steps >= NEAR && steps < FAR) return faceToward({ ...cat, walkClock: 0 }, hero);
  const toHero = findPath(cat.target ?? cat.tile, hero, (x, y) => (x !== hero.x || y !== hero.y) && blocked(x, y)) ?? [];
  // Under the hero's feet it steps aside; else it stops one tile short of them.
  const path = steps === 0 && !cat.target ? besides(hero, blocked) : toHero.slice(0, -1);
  return followPath(cat, path, dt, blocked, steps > 4 ? WALK_SPEED * 1.5 : WALK_SPEED).walker;
}

function besides(hero: TilePoint, blocked: BlockedFn): TilePoint[] {
  const spot = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([x, y]) => ({ x: hero.x + x, y: hero.y + y })).find((t) => !blocked(t.x, t.y));
  return spot ? [spot] : [];
}
