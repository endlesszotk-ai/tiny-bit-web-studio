/**
 * Tap-to-walk and tap-to-use planning for walk-in rooms (interiors and the
 * photo gallery, W-32 group 3). Pure: no React, no DOM.
 */
import { heroTile, type Dir8 } from "./freeMove.ts";
import { nearestFree } from "./tapAct.ts";
import { findPath, type BlockedFn, type Dir } from "./townLogic.ts";
import type { TilePoint } from "./townMap.ts";

export interface RoomTapTarget {
  kind: "host" | "game" | "frame" | "item";
}

export interface RoomTapSpec {
  host: TilePoint;
  isSolid: (x: number, y: number) => boolean;
  findTarget: (hero: { x: number; y: number; facing: Dir8 }) => RoomTapTarget | null;
  isAtExit: (hero: { x: number; y: number }) => boolean;
  cols: number;
  rows: number;
}

export interface RoomTapResult {
  path: TilePoint[];
  facing: Dir;
  act: "use" | "exit" | null;
}

function faceTowardTile(from: TilePoint, to: TilePoint): Dir {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "down" : "up";
}

function findUseSpot(
  room: RoomTapSpec,
  start: TilePoint,
  tapped: TilePoint,
  blocked: BlockedFn,
  byHost: boolean,
): { path: TilePoint[]; facing: Dir } | null {
  const radius = byHost ? 2 : 1;

  let best: { path: TilePoint[]; facing: Dir; dist2: number } | null = null;
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const cx = tapped.x + dx;
      const cy = tapped.y + dy;
      const isHere = cx === start.x && cy === start.y;
      if (!isHere && blocked(cx, cy)) continue;
      const facing = faceTowardTile({ x: cx, y: cy }, tapped);
      const target = room.findTarget({ x: cx, y: cy, facing });
      if (!target) continue;
      if (byHost ? target.kind !== "host" : target.kind === "host") continue;
      const path = isHere ? [] : findPath(start, { x: cx, y: cy }, blocked);
      if (path === null) continue;
      const dist2 = dx * dx + dy * dy;
      if (!best || dist2 < best.dist2 || (dist2 === best.dist2 && path.length < best.path.length)) {
        best = { path, facing, dist2 };
      }
    }
  }
  return best ? { path: best.path, facing: best.facing } : null;
}

/**
 * Plan a tap inside a walk-in room.
 * - Free tile: walk there (4-direction path inside the room).
 * - Solid tile (or the host's): find a reachable free tile within 1 tile
 *   (within 2 when tapping within 1 of `host`), facing the tapped tile, where
 *   `findTarget` returns something (only "host" when tapping by the host,
 *   only non-host otherwise). If nothing fits, try the tile below, then walk
 *   to the nearest free tile within 2.
 * Returns `{ path, facing, act: "use" | "exit" | null } | null`.
 */
export function roomTap(
  room: RoomTapSpec,
  hero: { x: number; y: number },
  tapped: TilePoint,
): RoomTapResult | null {
  const start = heroTile(hero);
  const blocked: BlockedFn = (x, y) =>
    x < 0 || y < 0 || x >= room.cols || y >= room.rows || room.isSolid(x, y);

  const isHost = tapped.x === room.host.x && tapped.y === room.host.y;
  const solid = blocked(tapped.x, tapped.y) || isHost;

  if (!solid) {
    const isHere = tapped.x === start.x && tapped.y === start.y;
    const path = isHere ? [] : findPath(start, tapped, blocked);
    if (path === null) return null;
    const last = path.length > 0 ? path[path.length - 1] : start;
    if (room.isAtExit(last)) return { path, facing: "down", act: "exit" };
    const prev = path.length > 1 ? path[path.length - 2] : start;
    const facing = path.length > 0 ? faceTowardTile(prev, last) : "down";
    return { path, facing, act: null };
  }

  const byHost = Math.max(Math.abs(tapped.x - room.host.x), Math.abs(tapped.y - room.host.y)) <= 1;
  const hit =
    findUseSpot(room, start, tapped, blocked, byHost) ??
    findUseSpot(room, start, { x: tapped.x, y: tapped.y + 1 }, blocked, byHost);
  if (hit) {
    return { path: hit.path, facing: hit.facing, act: "use" };
  }

  const fallback = nearestFree(tapped, start, blocked, 2);
  if (!fallback) return null;
  const last = fallback.tile;
  if (room.isAtExit(last)) return { path: fallback.path, facing: "down", act: "exit" };
  return { path: fallback.path, facing: faceTowardTile(last, tapped), act: null };
}
