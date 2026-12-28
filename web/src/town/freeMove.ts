/**
 * Free 360-degree hero movement (Owner, 2026-12-18: "ฮีโร่เดินในแนวเฉียงได้ …
 * เคลื่อนที่แบบหมุนได้รอบเหมือนการเคลื่อนไหวของอนาล็อคจอย"). Pure: no React,
 * no DOM. Positions are in tile units, screen y grows downward. A position
 * (x, y) means the hero's feet box is centred at (x + 0.5, y + 0.5), so an
 * integer position is "standing centred on that tile"; tile t covers [t, t+1).
 */
import { DIR_VEC, WALK_SPEED, type BlockedFn, type Dir, type Walker } from "./townLogic.ts";
import type { TilePoint } from "./townMap.ts";

export type Dir8 = Dir | "up-right" | "down-right" | "down-left" | "up-left";

/** Unnormalised direction vectors (components in -1, 0, 1). */
export const DIR8_VEC: Record<Dir8, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  "up-right": { x: 1, y: -1 },
  right: { x: 1, y: 0 },
  "down-right": { x: 1, y: 1 },
  down: { x: 0, y: 1 },
  "down-left": { x: -1, y: 1 },
  left: { x: -1, y: 0 },
  "up-left": { x: -1, y: -1 },
};

/** Row of the 8-direction hero sheet for each facing. */
export const PUNY_ROW8: Record<Dir8, number> = {
  down: 0,
  "down-right": 1,
  right: 2,
  "up-right": 3,
  up: 4,
  "up-left": 5,
  left: 6,
  "down-left": 7,
};

/** Half-size of the square feet box, in tiles. */
export const HERO_HALF = 0.3;
/** Seconds the velocity takes to ease toward the target velocity. */
export const ACCEL_TIME = 0.06;
/** Owner 2026-12-19 "ดูเหมือนไถลไป ไม่ค่อยมีน้ำหนัก": stop sooner (coast ~0.27 tile) and step faster (2-tile stride, was 3). */
export const DECEL_TIME = 0.045;
export const WALK_CADENCE = 1.5;
/** Speed multiplier while the attack animation plays. */
export const ATTACK_MOVE_FACTOR = 0.7;
/** How far (tiles) the hero may be slid around a wall corner. */
export const CORNER_NUDGE = 0.45;
/** Input length below which facing is left unchanged. */
export const FACING_MIN_INPUT = 0.2;

const EDGE_EPS = 1e-6;
const WALL_GAP = 1e-4;
const MAX_SUBSTEP = 0.25;
const NUDGE_PROBE = 0.05;
const NUDGE_AXIS_RATIO = 0.3;
const STOP_SPEED = 0.05;

export interface FreeHero {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: Dir8;
  /** Tiles walked divided by WALK_SPEED, so `walkFrame` maths still apply. */
  walkClock: number;
}

export function createFreeHero(tile: TilePoint, facing: Dir8 = "down"): FreeHero {
  return { x: tile.x, y: tile.y, vx: 0, vy: 0, facing, walkClock: 0 };
}

const DIR8_BY_SECTOR: readonly Dir8[] = [
  "right",
  "down-right",
  "down",
  "down-left",
  "left",
  "up-left",
  "up",
  "up-right",
];

/** Nearest of the 8 directions (45 degree sectors), or null for no direction. */
export function dir8FromVector(x: number, y: number): Dir8 | null {
  if (Math.hypot(x, y) < 1e-6) return null;
  const sector = Math.round(Math.atan2(y, x) / (Math.PI / 4));
  return DIR8_BY_SECTOR[((sector % 8) + 8) % 8];
}

/** Cardinal facing for doors and interaction; a diagonal keeps its vertical part. */
export function toDir4(d: Dir8): Dir {
  switch (d) {
    case "up-left":
    case "up-right":
      return "up";
    case "down-left":
    case "down-right":
      return "down";
    default:
      return d;
  }
}

/** The tile the hero is mostly standing on. */
export function heroTile(h: { x: number; y: number }): TilePoint {
  return { x: Math.round(h.x), y: Math.round(h.y) };
}

/** The hero as a standing grid walker: the read-only view doors, saves and attacks use. */
export function heroWalker(h: FreeHero): Walker {
  return { tile: heroTile(h), target: null, progress: 0, facing: toDir4(h.facing), walkClock: h.walkClock };
}

/** Every tile the feet box overlaps (1, 2 or 4); a box flush to an edge does not count the next tile. */
export function heroTiles(h: { x: number; y: number }): TilePoint[] {
  const x0 = Math.floor(h.x + 0.5 - HERO_HALF + EDGE_EPS);
  const x1 = Math.floor(h.x + 0.5 + HERO_HALF - EDGE_EPS);
  const y0 = Math.floor(h.y + 0.5 - HERO_HALF + EDGE_EPS);
  const y1 = Math.floor(h.y + 0.5 + HERO_HALF - EDGE_EPS);
  const tiles: TilePoint[] = [];
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

/** True when any tile under the feet box at (x, y) is blocked. */
export function boxBlocked(x: number, y: number, blocked: BlockedFn): boolean {
  return heroTiles({ x, y }).some((t) => blocked(t.x, t.y));
}

/**
 * Move one axis in sub-steps, stopping flush against the first blocked tile.
 * Returns the new coordinate and whether it was stopped.
 */
function moveAxis(
  x: number,
  y: number,
  delta: number,
  alongX: boolean,
  blocked: BlockedFn,
): { value: number; hit: boolean } {
  let value = alongX ? x : y;
  if (delta === 0) return { value, hit: false };
  const steps = Math.ceil(Math.abs(delta) / MAX_SUBSTEP);
  const step = delta / steps;
  for (let i = 0; i < steps; i++) {
    const next = value + step;
    const isBlocked = alongX ? boxBlocked(next, y, blocked) : boxBlocked(x, next, blocked);
    if (isBlocked) {
      // The leading edge entered tile t; rest the box against its near side.
      if (step > 0) {
        const t = Math.floor(next + 0.5 + HERO_HALF);
        value = Math.max(value, t - 0.5 - HERO_HALF - WALL_GAP);
      } else {
        const t = Math.floor(next + 0.5 - HERO_HALF);
        value = Math.min(value, t + 1 - 0.5 + HERO_HALF + WALL_GAP);
      }
      return { value, hit: true };
    }
    value = next;
  }
  return { value, hit: false };
}

/**
 * Move the feet box by (dx, dy) with axis-separated collision (x first, then
 * y). If the start box is already blocked the move is free, never frozen.
 */
export function moveWithCollision(
  x: number,
  y: number,
  dx: number,
  dy: number,
  blocked: BlockedFn,
): { x: number; y: number; hitX: boolean; hitY: boolean } {
  if (boxBlocked(x, y, blocked)) return { x: x + dx, y: y + dy, hitX: false, hitY: false };
  const mx = moveAxis(x, y, dx, true, blocked);
  const my = moveAxis(mx.value, y, dy, false, blocked);
  return { x: mx.value, y: my.value, hitX: mx.hit, hitY: my.hit };
}

/** Held direction keys to a unit input vector (opposites cancel). */
export function inputFromKeys(held: readonly Dir[]): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const d of new Set(held)) {
    x += DIR_VEC[d].x;
    y += DIR_VEC[d].y;
  }
  const len = Math.hypot(x, y);
  if (len === 0) return { x: 0, y: 0 };
  return { x: x / len, y: y / len };
}

/**
 * Slide the hero around a wall corner it just bumped into: when the lane
 * beside it (within CORNER_NUDGE) is open ahead, shift toward that lane.
 */
function cornerNudge(
  x: number,
  y: number,
  alongX: boolean,
  sign: number,
  distance: number,
  blocked: BlockedFn,
): { x: number; y: number } {
  const perp = alongX ? y : x;
  const lanes = [Math.floor(perp), Math.ceil(perp)]
    .filter((c, i, all) => all.indexOf(c) === i && Math.abs(perp - c) <= CORNER_NUDGE)
    .sort((a, b) => Math.abs(perp - a) - Math.abs(perp - b));
  const lane = lanes.find((c) =>
    alongX
      ? !boxBlocked(x + sign * NUDGE_PROBE, c, blocked)
      : !boxBlocked(c, y + sign * NUDGE_PROBE, blocked),
  );
  if (lane === undefined) return { x, y };
  const shift = Math.sign(lane - perp) * Math.min(Math.abs(lane - perp), distance);
  const moved = alongX
    ? moveWithCollision(x, y, 0, shift, blocked)
    : moveWithCollision(x, y, shift, 0, blocked);
  return { x: moved.x, y: moved.y };
}

/** Advance the hero by dt seconds. Returns a new object; `h` is not mutated. */
export function stepFreeHero(
  h: FreeHero,
  input: { x: number; y: number },
  dt: number,
  blocked: BlockedFn,
  opts: { speed?: number; speedFactor?: number } = {},
): FreeHero {
  const rawLen = Math.hypot(input.x, input.y);
  const len = Math.min(1, rawLen);
  const ix = rawLen > 1 ? input.x / rawLen : input.x;
  const iy = rawLen > 1 ? input.y / rawLen : input.y;
  const speed = (opts.speed ?? WALK_SPEED) * (opts.speedFactor ?? 1);

  const ease = Math.min(1, dt / (len === 0 ? DECEL_TIME : ACCEL_TIME));
  let vx = h.vx + (ix * speed - h.vx) * ease;
  let vy = h.vy + (iy * speed - h.vy) * ease;
  if (len === 0 && Math.hypot(vx, vy) < STOP_SPEED) {
    vx = 0;
    vy = 0;
  }

  const facing = len >= FACING_MIN_INPUT ? (dir8FromVector(ix, iy) ?? h.facing) : h.facing;

  const moved = moveWithCollision(h.x, h.y, vx * dt, vy * dt, blocked);
  let { x, y } = moved;
  if (moved.hitX) vx = 0;
  if (moved.hitY) vy = 0;

  if (len > 0) {
    const mostlyX = Math.abs(iy) < NUDGE_AXIS_RATIO * len;
    const mostlyY = Math.abs(ix) < NUDGE_AXIS_RATIO * len;
    if (mostlyX && moved.hitX) {
      ({ x, y } = cornerNudge(x, y, true, Math.sign(ix), speed * dt, blocked));
    } else if (mostlyY && moved.hitY) {
      ({ x, y } = cornerNudge(x, y, false, Math.sign(iy), speed * dt, blocked));
    }
  }

  let walkClock = h.walkClock + (Math.hypot(x - h.x, y - h.y) * WALK_CADENCE) / WALK_SPEED;
  if (vx === 0 && vy === 0 && len === 0) walkClock = 0;
  return { x, y, vx, vy, facing, walkClock };
}

/**
 * One frame of a free-position dash along `dir` (unit vector, so a diagonal
 * is not faster). Travels at most `left` tiles; done when none are left or
 * the hero made no progress (a wall). Facing is unchanged.
 */
export function dashStep(
  h: FreeHero,
  dir: Dir8,
  speed: number,
  left: number,
  dt: number,
  blocked: BlockedFn,
): { hero: FreeHero; left: number; done: boolean } {
  const v = DIR8_VEC[dir];
  const len = Math.hypot(v.x, v.y);
  const ux = v.x / len;
  const uy = v.y / len;
  const dist = Math.min(speed * dt, left);
  const moved = moveWithCollision(h.x, h.y, ux * dist, uy * dist, blocked);
  const travelled = Math.hypot(moved.x - h.x, moved.y - h.y);
  const remaining = left - travelled;
  const done = remaining <= 1e-6 || travelled < 1e-6;
  const hero: FreeHero = {
    ...h,
    x: moved.x,
    y: moved.y,
    vx: done ? 0 : ux * speed,
    vy: done ? 0 : uy * speed,
    walkClock: h.walkClock + travelled / WALK_SPEED,
  };
  return { hero, left: Math.max(0, remaining), done };
}

/** Unit input from the hero toward position (tx, ty); zero when within 0.05. */
export function steerToward(h: { x: number; y: number }, tx: number, ty: number): { x: number; y: number } {
  const dx = tx - h.x;
  const dy = ty - h.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.05) return { x: 0, y: 0 };
  return { x: dx / d, y: dy / d };
}
