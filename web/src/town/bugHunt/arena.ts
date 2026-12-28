// Bug Hunt, whole-town fight (overhaul round 1, Owner 2026-12-18: "ขยาย
// พื้นที่ต่อสู้ให้ต่อสู้ได้ทั้งเมือง"): where enemies may appear. Pure: no
// React, no canvas. Tiles come from the town's own collision map, so nothing
// appears inside a building, on water or on a wall.
import { TOWN_COLS, TOWN_ROWS, type TilePoint } from "../townMap.ts";

type Blocked = (x: number, y: number) => boolean;

const STEPS: readonly TilePoint[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** Walking steps from `start` to every free tile that can be reached (key "x,y"). */
export function stepsFrom(start: TilePoint, blocked: Blocked): Map<string, number> {
  const out = new Map<string, number>();
  if (blocked(start.x, start.y)) return out;
  out.set(`${start.x},${start.y}`, 0);
  const queue: TilePoint[] = [start];
  for (let i = 0; i < queue.length; i += 1) {
    const t = queue[i];
    const d = out.get(`${t.x},${t.y}`)!;
    for (const s of STEPS) {
      const x = t.x + s.x;
      const y = t.y + s.y;
      if (x < 0 || y < 0 || x >= TOWN_COLS || y >= TOWN_ROWS) continue;
      const k = `${x},${y}`;
      if (out.has(k) || blocked(x, y)) continue;
      out.set(k, d + 1);
      queue.push({ x, y });
    }
  }
  return out;
}

export interface SpawnRules {
  /** Fewest walking steps from the centre (so nothing appears on top of the hero). */
  min: number;
  /** Most walking steps from the centre (so the fight stays near). */
  max: number;
  /** Least straight-line distance, in tiles, between two chosen tiles. */
  spacing: number;
}

/**
 * `count` free tiles the centre can walk to, between `min` and `max` steps
 * away and `spacing` apart, chosen with `rand` (injected, so tests are
 * deterministic). When too few tiles qualify, the rules relax step by step
 * (spacing first, then the step window) rather than spawn nothing. Tiles in
 * `avoid` (the hero, Jai) are never chosen.
 */
export function spawnAround(
  centre: TilePoint,
  count: number,
  rand: () => number,
  blocked: Blocked,
  rules: SpawnRules,
  avoid: readonly TilePoint[] = [],
): TilePoint[] {
  const steps = stepsFrom(centre, blocked);
  const all: { t: TilePoint; d: number; r: number }[] = [];
  for (const [k, d] of steps) {
    const [x, y] = k.split(",").map(Number);
    if (avoid.some((a) => a.x === x && a.y === y) || (x === centre.x && y === centre.y)) continue;
    all.push({ t: { x, y }, d, r: rand() });
  }
  all.sort((a, b) => a.r - b.r);
  const tries: SpawnRules[] = [
    rules,
    { ...rules, spacing: Math.max(1, rules.spacing - 1) },
    { min: Math.max(1, rules.min - 2), max: rules.max + 4, spacing: 1 },
    { min: 1, max: Infinity, spacing: 0 },
  ];
  for (const r of tries) {
    const picked: TilePoint[] = [];
    for (const c of all) {
      if (picked.length >= count) break;
      if (c.d < r.min || c.d > r.max) continue;
      if (picked.some((p) => Math.hypot(p.x - c.t.x, p.y - c.t.y) < r.spacing)) continue;
      picked.push(c.t);
    }
    if (picked.length >= count) return picked;
  }
  return all.slice(0, count).map((c) => c.t);
}
