/**
 * Photo gallery map: the second map behind the chapel-turned-gallery door.
 * Pure (no React, no DOM): layout, collision, what the hero is looking at,
 * and the transition timings shared by the town and the gallery. Positions are
 * in tiles of TOWN_TILE px, like the town.
 */
import { heroTile, toDir4, DIR8_VEC, type Dir8 } from "./freeMove.ts";
import { readyGame } from "./games/registry.ts";
import { DIR_VEC } from "./townLogic.ts";
import type { TilePoint } from "./townMap.ts";

export const GALLERY_COLS = 15;
export const GALLERY_ROWS = 18;

export const GALLERY_EXIT: TilePoint = { x: 7, y: 17 };
/** The hero enters here facing up. */
export const GALLERY_SPAWN: TilePoint = { x: 7, y: 16 };
export const GALLERY_HOST: TilePoint = { x: 9, y: 13 };
export const GALLERY_DESK = { x: 9, y: 14, w: 3 } as const;

/** The darkroom's door on the north wall; the hero stands right below it. */
export const GALLERY_GAME = { x: 10, y: 3 } as const;

export const DARKROOM_OPEN: boolean = readyGame("gallery") !== null;

export interface GalleryFrame {
  index: number;
  /** Left tile of the two the frame spans. */
  x: number;
  /** Wall-face row it hangs on: 9 (partitions) or 1 (north wall). */
  y: number;
}

/** 0..3 on the partitions (nearest the door), 4..7 on the north wall. */
export const GALLERY_FRAMES: readonly GalleryFrame[] = [9, 1].flatMap((y, row) =>
  [2, 5, 8, 11].map((x, col) => ({ index: row * 4 + col, x, y })),
);

export interface GalleryProp {
  kind: "bench" | "vase";
  x: number;
  y: number;
  /** Tiles wide. */
  w: number;
}

export const GALLERY_PROPS: readonly GalleryProp[] = [
  { kind: "bench", x: 4, y: 6, w: 2 },
  { kind: "bench", x: 9, y: 6, w: 2 },
  { kind: "vase", x: 1, y: 4, w: 1 },
  { kind: "vase", x: 13, y: 4, w: 1 },
  { kind: "vase", x: 1, y: 16, w: 1 },
  { kind: "vase", x: 13, y: 16, w: 1 },
];

function isDesk(x: number, y: number): boolean {
  return y === GALLERY_DESK.y && x >= GALLERY_DESK.x && x < GALLERY_DESK.x + GALLERY_DESK.w;
}

function isWall(x: number, y: number): boolean {
  if (y <= 3 || x === 0 || x === GALLERY_COLS - 1) return true;
  if (y === GALLERY_ROWS - 1) return x !== GALLERY_EXIT.x;
  // Partitions, with aisles at x 1, 7 and 13.
  return y >= 8 && y <= 10 && ((x >= 2 && x <= 6) || (x >= 8 && x <= 12));
}

export function isGalleryTileSolid(x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= GALLERY_COLS || y >= GALLERY_ROWS) return true;
  if (isWall(x, y) || isDesk(x, y)) return true;
  if (x === GALLERY_HOST.x && y === GALLERY_HOST.y) return true;
  return GALLERY_PROPS.some((p) => y === p.y && x >= p.x && x < p.x + p.w);
}

/** The two floor tiles a frame is viewed from. */
export function frameStandTile(f: GalleryFrame): TilePoint[] {
  const y = f.y === 1 ? 4 : 11;
  return [
    { x: f.x, y },
    { x: f.x + 1, y },
  ];
}

/** "x,y" keys of every tile walkable from `start` (4 directions). */
export function reachableInGallery(start: TilePoint): Set<string> {
  const seen = new Set<string>([`${start.x},${start.y}`]);
  const queue: TilePoint[] = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const v of Object.values(DIR_VEC)) {
      const x = queue[i].x + v.x;
      const y = queue[i].y + v.y;
      const key = `${x},${y}`;
      if (seen.has(key) || isGalleryTileSolid(x, y)) continue;
      seen.add(key);
      queue.push({ x, y });
    }
  }
  return seen;
}

export type GalleryTarget = { kind: "frame"; index: number } | { kind: "host" } | { kind: "game" };

/** The frame, the host or the open darkroom's door the hero is facing, if any. */
export function findGalleryTarget(
  hero: { x: number; y: number; facing: Dir8 },
  darkroom: boolean = DARKROOM_OPEN,
): GalleryTarget | null {
  const tile = heroTile(hero);
  if (DIR8_VEC[hero.facing].y < 0) {
    const frame = GALLERY_FRAMES.find((f) => frameStandTile(f).some((t) => t.x === tile.x && t.y === tile.y));
    if (frame) return { kind: "frame", index: frame.index };
  }
  const v = DIR_VEC[toDir4(hero.facing)];
  const x = tile.x + v.x;
  const y = tile.y + v.y;
  if (darkroom && x === GALLERY_GAME.x && y === GALLERY_GAME.y) return { kind: "game" };
  if ((x === GALLERY_HOST.x && y === GALLERY_HOST.y) || isDesk(x, y)) return { kind: "host" };
  return null;
}

export function isAtExit(hero: { x: number; y: number }): boolean {
  return hero.y >= 16.55 && heroTile(hero).x === GALLERY_EXIT.x;
}

// ------------------------------------------------------------ transitions

export const IRIS_SECONDS = 0.45;
export const DOOR_OPEN_SECONDS = 0.35;
export const DOOR_WALK_SECONDS = 0.5;

const IRIS_STEPS = 8;
const DOOR_STEPS = 4;
/** The hero is fully visible up to this point of the walk, gone at its end. */
const FADE_FROM = 0.55;

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

/** 0..1 in whole steps, for an 8-bit feel. */
function stepped(p: number, steps: number): number {
  return Math.floor(clamp01(p) * steps) / steps;
}

function walkAlpha(walk: number): number {
  return clamp01((1 - walk) / (1 - FADE_FROM));
}

/** Radius of the iris `t` seconds after it starts: closing full to 0, opening 0 to full. */
export function irisRadius(t: number, closing: boolean, full: number): number {
  const p = stepped(t / IRIS_SECONDS, IRIS_STEPS);
  return full * (closing ? 1 - p : p);
}

export interface DoorState {
  /** 0 = shut, 1 = wide open. */
  open: number;
  /** 0 = on the tile in front, 1 = inside the doorway. */
  walk: number;
  /** Hero opacity. */
  alpha: number;
  /** Seconds into the iris, null while it is not running. */
  iris: number | null;
  done: boolean;
}

/** Going in: the door opens, the hero walks in and fades, then the iris closes. */
export function doorEntry(t: number): DoorState {
  const walkEnd = DOOR_OPEN_SECONDS + DOOR_WALK_SECONDS;
  const walk = clamp01((t - DOOR_OPEN_SECONDS) / DOOR_WALK_SECONDS);
  const iris = t >= walkEnd ? t - walkEnd : null;
  return {
    open: stepped(t / DOOR_OPEN_SECONDS, DOOR_STEPS),
    walk,
    alpha: walkAlpha(walk),
    iris,
    done: iris !== null && iris >= IRIS_SECONDS,
  };
}

/** Coming out: the iris opens first, the hero walks out, then the door shuts. */
export function doorExit(t: number): DoorState {
  const walkStart = IRIS_SECONDS * 0.6;
  const walkEnd = walkStart + DOOR_WALK_SECONDS;
  const walk = 1 - clamp01((t - walkStart) / DOOR_WALK_SECONDS);
  const open = 1 - stepped((t - walkEnd) / DOOR_OPEN_SECONDS, DOOR_STEPS);
  return {
    open,
    walk,
    alpha: walkAlpha(walk),
    iris: t < IRIS_SECONDS ? Math.max(0, t) : null,
    done: open === 0,
  };
}
