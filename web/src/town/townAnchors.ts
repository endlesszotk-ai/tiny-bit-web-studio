/**
 * Named town coordinates shared across scenes, NPCs, quests and events
 * (Owner, 2026-12-26). Pure: imports only townMap so there are no cycles.
 */
import { TOWN_COLS, TOWN_FOUNTAIN, TOWN_POND, TOWN_ROWS, type TilePoint } from "./townMap.ts";

export interface TileZone {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Tile offset from the fountain's top-left corner (TOWN_FOUNTAIN). */
export function plazaPoint(dx: number, dy: number): TilePoint {
  return { x: TOWN_FOUNTAIN.x + dx, y: TOWN_FOUNTAIN.y + dy };
}

/** Tile offset from the pond's top-left corner (TOWN_POND). */
export function pondPoint(dx: number, dy: number): TilePoint {
  return { x: TOWN_POND.x + dx, y: TOWN_POND.y + dy };
}

export interface FolkAnchor {
  readonly start: TilePoint;
  readonly day: TileZone;
  readonly night: TileZone;
}

/** Starting tiles and day/night wander zones for the five townspeople (Owner, 2026-12-26). */
export const FOLK_ANCHORS: Readonly<Record<"mali" | "saeng" | "note" | "song" | "bueng", FolkAnchor>> = {
  mali: {
    // East of the bench at (13,17): stepWander cannot walk round a solid tile.
    start: { x: 15, y: 16 },
    day: { x0: 15, y0: 16, x1: 16, y1: 17 },
    night: { x0: 15, y0: 20, x1: 16, y1: 21 },
  },
  saeng: {
    start: { x: 15, y: 10 },
    day: { x0: 15, y0: 10, x1: 17, y1: 11 },
    night: { x0: 14, y0: 12, x1: 15, y1: 13 },
  },
  note: {
    start: { x: 8, y: 10 },
    day: { x0: 8, y0: 10, x1: 9, y1: 11 },
    night: { x0: 9, y0: 11, x1: 10, y1: 12 },
  },
  song: {
    start: { x: 31, y: 10 },
    day: { x0: 31, y0: 10, x1: 32, y1: 11 },
    night: { x0: 28, y0: 11, x1: 29, y1: 12 },
  },
  bueng: {
    start: { x: 12, y: 21 },
    day: { x0: 12, y0: 20, x1: 13, y1: 21 },
    night: { x0: 12, y0: 20, x1: 13, y1: 21 },
  },
};

/** Quest flower tiles (must match the flowers props in townMap.ts). */
export const FLOWER_ANCHORS = {
  west: { x: 3, y: 19 },
  east: { x: 33, y: 24 },
  south: { x: 17, y: 26 },
} as const satisfies Readonly<Record<"west" | "east" | "south", TilePoint>>;

/** Runaway flower and cat thief zones (W-31 phase 3, set 2). */
export const RUN_ZONES = {
  west: { x0: 2, y0: 17, x1: 12, y1: 19 },
  south: { x0: 12, y0: 18, x1: 38, y1: 26 },
  thief: { x0: 19, y0: 20, x1: 38, y1: 26 },
} as const satisfies Readonly<Record<"west" | "south" | "thief", TileZone>>;

/** Five look-alike flowers for the east faker spot. */
export const FAKER_PATCH: readonly TilePoint[] = [
  { x: 31, y: 24 },
  { x: 32, y: 26 },
  { x: 34, y: 26 },
  { x: 35, y: 24 },
  { x: 33, y: 22 },
];

/** Real bush where the cat thief peeks before the invites quest starts. */
export const PEEK_ANCHOR: TilePoint = { x: 12, y: 19 };

/** ลำดับรอยเท้าแมวของเฟส 3 */
export const PAW_ANCHORS = {
  bush: { x: 33, y: 19 },
  crate: { x: 2, y: 17 },
  bag: { x: 23, y: 26 },
} as const satisfies Readonly<Record<"bush" | "crate" | "bag", TilePoint>>;

/** ใช้ในเฟส 2 */
export const FISHING_ANCHORS = {
  stand: { x: 9, y: 23 },
  bobber: pondPoint(5, 2),
} as const satisfies Readonly<Record<"stand" | "bobber", TilePoint>>;

/** Where Note and Saeng stand to chat during the ambient chat event. */
export const CHAT_ANCHORS: Readonly<{ note: TilePoint; saeng: TilePoint }> = {
  note: { x: 15, y: 13 },
  saeng: { x: 16, y: 13 },
};

/** Where cats may roam: the streets, plaza and gardens (Owner, 2026-12-26). */
export const CAT_ZONE: TileZone = { x0: 2, y0: 9, x1: TOWN_COLS - 3, y1: TOWN_ROWS - 3 };

/** Same area for the ambient butterfly event. */
export const EVENT_CAT_ZONE: TileZone = CAT_ZONE;

/** Starting tiles for the three town cats (Owner, 2026-12-26). */
export const CAT_STARTS: Readonly<Record<"ginger" | "grey" | "tuxedo", TilePoint>> = {
  ginger: { x: 22, y: 20 },
  grey: { x: 31, y: 11 },
  tuxedo: { x: 6, y: 18 },
};
