/**
 * Tap-to-walk, tap-to-use and tap-empty-to-close helpers for the town
 * (W-32 group 3). Pure: no React, no DOM.
 */
import { NOTICE_BOARD } from "./bugHunt/questState.ts";
import { findPath, type BlockedFn, type InteractionTarget } from "./townLogic.ts";
import {
  TOWN_BUILDINGS,
  TOWN_FISH_TANK,
  TOWN_FOUNTAIN,
  TOWN_QUEST_BOARD,
  TOWN_TILE,
  type TilePoint,
} from "./townMap.ts";

export interface TapPoint {
  x: number;
  y: number;
  t: number;
}

export interface TileFloat {
  x: number;
  y: number;
}

export interface TapRect {
  left: number;
  top: number;
}

export interface TapActors {
  jai: TileFloat;
  folk: readonly TileFloat[];
  cats: readonly TileFloat[];
}

export type TownTapResult =
  | { kind: "target"; target: InteractionTarget }
  | { kind: "ground"; tile: TilePoint };

export interface WalkPlan {
  tile: TilePoint;
  path: TilePoint[];
}

export const TAP_MAX_MOVE_PX = 10;
export const TAP_MAX_MS = 400;

/** True when a press and release moved less than 10 CSS px and took under 400 ms. */
export function isTap(down: TapPoint, up: TapPoint): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) < TAP_MAX_MOVE_PX && up.t - down.t < TAP_MAX_MS;
}

/**
 * True on the touch pad (the stick's zone, or around the A/B buttons). A short touch of the
 * stick or a press beside a button must not send the hero walking (Owner, 2026-12-26:
 * "อยู่ๆฮีโร่ก็เดินเอง"). A hidden pad has empty boxes and covers nothing.
 */
export function onTouchPad(pad: Pick<Element, "children"> | null, x: number, y: number): boolean {
  return Array.from(pad?.children ?? []).some((part) => {
    const r = part.getBoundingClientRect();
    return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
}

/**
 * Convert a viewport pointer position (CSS px) to a world point in tiles
 * (floats; tile (3,4) covers x in [3,4) and y in [4,5)).
 */
export function tapToTile(
  clientX: number,
  clientY: number,
  rect: TapRect,
  dpr: number,
  scale: number,
  cam: { x: number; y: number },
): TileFloat {
  const ratio = dpr > 0 ? dpr : 1;
  const s = scale > 0 ? scale : 1;
  const worldX = ((clientX - rect.left) * ratio) / s + cam.x;
  const worldY = ((clientY - rect.top) * ratio) / s + cam.y;
  return { x: worldX / TOWN_TILE, y: worldY / TOWN_TILE };
}

function insideBox(p: TileFloat, x0: number, y0: number, x1: number, y1: number): boolean {
  return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
}

function dist2ToCentre(p: TileFloat, cx: number, cy: number): number {
  const dx = p.x - cx;
  const dy = p.y - cy;
  return dx * dx + dy * dy;
}

/**
 * What a tap at `point` (world tiles, float) hits in the town.
 * Order: people (Jai, folk), cats, doors and boards, fountain and tank, ground.
 * The rest of a building is ground.
 */
export function townTap(point: TileFloat, actors: TapActors): TownTapResult {
  // 1. People: Jai and townsfolk (0.6 left/right, 0.8 above, 0.4 below).
  let bestPerson: { target: InteractionTarget; dist: number } | null = null;
  const checkPerson = (pos: TileFloat, target: InteractionTarget) => {
    if (!insideBox(point, pos.x - 0.6, pos.y - 0.8, pos.x + 1.6, pos.y + 1.4)) return;
    const dist = dist2ToCentre(point, pos.x + 0.5, pos.y + 0.5);
    if (!bestPerson || dist < bestPerson.dist) bestPerson = { target, dist };
  };
  checkPerson(actors.jai, { kind: "jai" });
  for (let index = 0; index < actors.folk.length; index += 1) {
    checkPerson(actors.folk[index], { kind: "folk", index });
  }
  if (bestPerson) return { kind: "target", target: (bestPerson as { target: InteractionTarget }).target };

  // 2. Cats (0.3 around their tile).
  let bestCat: { target: InteractionTarget; dist: number } | null = null;
  for (let index = 0; index < actors.cats.length; index += 1) {
    const pos = actors.cats[index];
    if (!insideBox(point, pos.x - 0.3, pos.y - 0.3, pos.x + 1.3, pos.y + 1.3)) continue;
    const dist = dist2ToCentre(point, pos.x + 0.5, pos.y + 0.5);
    if (!bestCat || dist < bestCat.dist) bestCat = { target: { kind: "cat", index }, dist };
  }
  if (bestCat) return { kind: "target", target: bestCat.target };

  // 3. Doors (grown by 0.5 sideways, 1 up, 0.5 down) and boards (grown by 0.3).
  let bestDoor: { target: InteractionTarget; dist: number } | null = null;
  for (const b of TOWN_BUILDINGS) {
    const doorY = b.y + b.h - 1;
    if (!insideBox(point, b.doorX - 0.5, doorY - 1, b.doorX + 1.5, doorY + 1.5)) continue;
    const dist = dist2ToCentre(point, b.doorX + 0.5, doorY + 0.5);
    if (!bestDoor || dist < bestDoor.dist) bestDoor = { target: { kind: "building", building: b }, dist };
  }
  if (bestDoor) return { kind: "target", target: bestDoor.target };

  const q = TOWN_QUEST_BOARD;
  if (insideBox(point, q.x - 0.3, q.y - 0.3, q.x + q.w + 0.3, q.y + 1.3)) {
    return { kind: "target", target: { kind: "quest-board" } };
  }
  if (insideBox(point, NOTICE_BOARD.x - 0.3, NOTICE_BOARD.y - 0.3, NOTICE_BOARD.x + 1.3, NOTICE_BOARD.y + 1.3)) {
    return { kind: "target", target: { kind: "notice-board" } };
  }

  // 4. Fountain and fish tank (grown by 0.3).
  const f = TOWN_FOUNTAIN;
  if (insideBox(point, f.x - 0.3, f.y - 0.3, f.x + f.w + 0.3, f.y + f.h + 0.3)) {
    return { kind: "target", target: { kind: "fountain" } };
  }
  const tk = TOWN_FISH_TANK;
  if (insideBox(point, tk.x - 0.3, tk.y - 0.3, tk.x + tk.w + 0.3, tk.y + 1.3)) {
    return { kind: "target", target: { kind: "tank" } };
  }

  // 5. Ground.
  return { kind: "ground", tile: { x: Math.floor(point.x), y: Math.floor(point.y) } };
}

const SIDE_OFFSETS: readonly TilePoint[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

const DIAG_OFFSETS: readonly TilePoint[] = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: 1, y: 1 },
];

function bestCandidate(
  tiles: readonly TilePoint[],
  offsets: readonly TilePoint[],
  from: TilePoint,
  blocked: BlockedFn,
): WalkPlan | null {
  const occupied = new Set(tiles.map((t) => `${t.x},${t.y}`));
  const seen = new Set<string>();
  let best: WalkPlan | null = null;
  for (const t of tiles) {
    for (const o of offsets) {
      const cx = t.x + o.x;
      const cy = t.y + o.y;
      const key = `${cx},${cy}`;
      if (seen.has(key) || occupied.has(key)) continue;
      seen.add(key);
      const isHere = cx === from.x && cy === from.y;
      if (!isHere && blocked(cx, cy)) continue;
      const path = isHere ? [] : findPath(from, { x: cx, y: cy }, blocked);
      if (path === null) continue;
      if (!best || path.length < best.path.length) {
        best = { tile: { x: cx, y: cy }, path };
      }
    }
  }
  return best;
}

/**
 * The reachable free tile next to any of `tiles` (4 sides first, then
 * diagonals) with the shortest `findPath`. The hero's own tile is allowed
 * (empty path).
 */
export function standFor(
  tiles: readonly TilePoint[],
  from: TilePoint,
  blocked: BlockedFn,
): WalkPlan | null {
  return bestCandidate(tiles, SIDE_OFFSETS, from, blocked) ?? bestCandidate(tiles, DIAG_OFFSETS, from, blocked);
}

/**
 * The tapped tile itself if reachable, else the closest reachable free tile
 * within `maxDist` tiles, else null. The hero's own tile is allowed (empty path).
 */
export function nearestFree(
  tile: TilePoint,
  from: TilePoint,
  blocked: BlockedFn,
  maxDist = 2,
): WalkPlan | null {
  const candidates: { cx: number; cy: number; dist2: number }[] = [];
  for (let dy = -maxDist; dy <= maxDist; dy += 1) {
    for (let dx = -maxDist; dx <= maxDist; dx += 1) {
      candidates.push({ cx: tile.x + dx, cy: tile.y + dy, dist2: dx * dx + dy * dy });
    }
  }
  candidates.sort((a, b) => a.dist2 - b.dist2);

  let best: WalkPlan | null = null;
  let bestDist2 = Infinity;
  for (const c of candidates) {
    if (c.dist2 > bestDist2) break;
    const isHere = c.cx === from.x && c.cy === from.y;
    if (!isHere && blocked(c.cx, c.cy)) continue;
    const path = isHere ? [] : findPath(from, { x: c.cx, y: c.cy }, blocked);
    if (path === null) continue;
    if (!best || c.dist2 < bestDist2 || path.length < best.path.length) {
      best = { tile: { x: c.cx, y: c.cy }, path };
      bestDist2 = c.dist2;
    }
  }
  return best;
}

/**
 * Small pixel marker drawn on the ground at a tap-walk goal tile:
 * four 2x2 px corner dots in #f4ebd8 with a 1 px #292d32 edge.
 * No blinking when reduced motion is enabled.
 */
export function drawTapMarker(
  ctx: Pick<CanvasRenderingContext2D, "fillStyle" | "fillRect" | "globalAlpha">,
  tile: TilePoint,
  clock = 0,
  reduced = false,
): void {
  const prevAlpha = ctx.globalAlpha;
  if (!reduced && Math.floor(clock * 2) % 2 === 1) ctx.globalAlpha = prevAlpha * 0.55;
  const x0 = tile.x * TOWN_TILE;
  const y0 = tile.y * TOWN_TILE;
  const corners: readonly [number, number][] = [
    [x0, y0],
    [x0 + TOWN_TILE - 4, y0],
    [x0, y0 + TOWN_TILE - 4],
    [x0 + TOWN_TILE - 4, y0 + TOWN_TILE - 4],
  ];
  ctx.fillStyle = "#292d32";
  for (const [cx, cy] of corners) ctx.fillRect(cx, cy, 4, 4);
  ctx.fillStyle = "#f4ebd8";
  for (const [cx, cy] of corners) ctx.fillRect(cx + 1, cy + 1, 2, 2);
  ctx.globalAlpha = prevAlpha;
}
