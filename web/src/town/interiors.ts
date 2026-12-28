/**
 * Walk-in rooms behind the six section buildings (Owner, 2026-12-24:
 * "อยากให้ทุกอาคารนอกจากบ้านจ๋ายเข้าไปได้จริง"). Pure (no React, no DOM):
 * layouts, collision and what the hero is looking at. Positions are in tiles
 * of TOWN_TILE px; Jai stands behind each room's counter.
 */
import { heroTile, toDir4, type Dir8 } from "./freeMove.ts";
import { readyGame } from "./games/registry.ts";
import { DIR_VEC } from "./townLogic.ts";
import type { TilePoint } from "./townMap.ts";

/** Same ids as the TOWN_BUILDINGS that open a section. */
export type InteriorId = "inn" | "guild" | "shop" | "post" | "library" | "career";

export const TAROT_ROOM_ID = "jai-house";
export type WalkInId = InteriorId | typeof TAROT_ROOM_ID;

export const INTERIOR_COLS = 13;
export const INTERIOR_ROWS = 12;

export const INTERIOR_EXIT: TilePoint = { x: 6, y: 11 };
/** The hero enters here facing up. */
export const INTERIOR_ENTRY: TilePoint = { x: 6, y: 9 };

/** The last wall row of the north wall; the floor starts below it. */
const WALL_ROW = 2;

export interface InteriorProp {
  kind:
    | "anvil"
    | "armor"
    | "bandstand"
    | "barrel"
    | "bench"
    | "bookcase"
    | "bottles"
    | "candles"
    | "cart"
    | "chair"
    | "chest"
    | "crate"
    | "crystal"
    | "display"
    | "forge"
    | "fruit"
    | "globe"
    | "hearth"
    | "incense"
    | "lamp"
    | "parcels"
    | "pigeonholes"
    | "plant"
    | "postbox"
    | "potions"
    | "quench"
    | "reading"
    | "sacks"
    | "shelf"
    | "stool"
    | "table"
    | "wares"
    | "webanvil"
    | "workbench"
    | "writing";
  x: number;
  y: number;
  /** Tiles wide. */
  w: number;
  mirror?: boolean;
  /** The hero can look at it: it shows one line (Owner, 2026-12-24). */
  look?: true;
  /** It stands on the counter, so facing it looks at it rather than talking to Jai. */
  onCounter?: true;
}

export interface Interior {
  id: WalkInId;
  host: TilePoint;
  counter: { x: number; y: number; w: number };
  /**
   * Tiles along row `y` that start the room's mini-game; a "!" stands over them,
   * its foot `top` px above their base line (24 when absent) and `dx` px right of
   * their middle, to stay clear of Jai's name.
   */
  game?: { x: number; y: number; w: number; top?: number; dx?: number };
  props: readonly InteriorProp[];
}

const LAYOUTS: Record<InteriorId, Interior> = {
  inn: {
    id: "inn",
    host: { x: 7, y: 4 },
    counter: { x: 6, y: 5, w: 4 },
    props: [
      { kind: "hearth", x: 1, y: 3, w: 3, look: true },
      { kind: "bottles", x: 7, y: 3, w: 4, look: true },
      { kind: "barrel", x: 11, y: 3, w: 1 },
      { kind: "barrel", x: 11, y: 4, w: 1 },
      { kind: "barrel", x: 11, y: 5, w: 1 },
      { kind: "table", x: 2, y: 6, w: 2 },
      { kind: "chair", x: 1, y: 6, w: 1 },
      { kind: "chair", x: 4, y: 6, w: 1, mirror: true },
      { kind: "table", x: 2, y: 9, w: 2 },
      { kind: "chair", x: 1, y: 9, w: 1 },
      { kind: "chair", x: 4, y: 9, w: 1, mirror: true },
      { kind: "table", x: 9, y: 8, w: 2 },
      { kind: "chair", x: 8, y: 8, w: 1 },
      { kind: "chair", x: 11, y: 8, w: 1, mirror: true },
    ],
  },
  guild: {
    id: "guild",
    host: { x: 7, y: 5 },
    counter: { x: 6, y: 6, w: 3 },
    props: [
      { kind: "forge", x: 1, y: 3, w: 3 },
      { kind: "anvil", x: 3, y: 5, w: 1, look: true },
      { kind: "quench", x: 1, y: 5, w: 1 },
      { kind: "workbench", x: 8, y: 3, w: 3 },
      { kind: "crate", x: 11, y: 3, w: 1 },
      { kind: "armor", x: 1, y: 8, w: 1 },
      { kind: "crate", x: 11, y: 9, w: 1 },
      { kind: "crate", x: 11, y: 10, w: 1 },
      { kind: "display", x: 2, y: 8, w: 2, look: true },
      { kind: "chest", x: 1, y: 10, w: 1 },
    ],
  },
  shop: {
    id: "shop",
    host: { x: 6, y: 4 },
    counter: { x: 5, y: 5, w: 4 },
    props: [
      { kind: "potions", x: 1, y: 3, w: 4, look: true },
      { kind: "potions", x: 8, y: 3, w: 4 },
      { kind: "fruit", x: 1, y: 6, w: 1 },
      { kind: "fruit", x: 2, y: 6, w: 1 },
      { kind: "barrel", x: 1, y: 7, w: 1 },
      { kind: "wares", x: 10, y: 7, w: 2 },
      { kind: "chest", x: 1, y: 10, w: 1 },
      { kind: "chest", x: 2, y: 10, w: 1, look: true },
      { kind: "plant", x: 11, y: 10, w: 1 },
      { kind: "crate", x: 10, y: 10, w: 1 },
    ],
  },
  post: {
    id: "post",
    host: { x: 6, y: 4 },
    counter: { x: 4, y: 5, w: 5 },
    props: [
      { kind: "pigeonholes", x: 1, y: 3, w: 5 },
      { kind: "parcels", x: 10, y: 3, w: 2 },
      { kind: "parcels", x: 10, y: 4, w: 2, look: true },
      { kind: "writing", x: 1, y: 7, w: 2 },
      { kind: "cart", x: 1, y: 10, w: 2 },
      { kind: "postbox", x: 11, y: 8, w: 1, look: true },
      { kind: "bench", x: 9, y: 10, w: 2 },
    ],
  },
  library: {
    id: "library",
    host: { x: 6, y: 4 },
    counter: { x: 5, y: 5, w: 3 },
    props: [
      { kind: "bookcase", x: 1, y: 3, w: 5 },
      { kind: "bookcase", x: 7, y: 3, w: 5 },
      { kind: "bookcase", x: 1, y: 6, w: 3, look: true },
      { kind: "bookcase", x: 9, y: 6, w: 3 },
      { kind: "reading", x: 2, y: 9, w: 3 },
      { kind: "globe", x: 11, y: 10, w: 1, look: true },
      { kind: "lamp", x: 11, y: 8, w: 1 },
      { kind: "stool", x: 1, y: 9, w: 1 },
    ],
  },
  career: {
    id: "career",
    host: { x: 5, y: 4 },
    counter: { x: 2, y: 5, w: 7 },
    props: [
      { kind: "shelf", x: 2, y: 3, w: 4 },
      { kind: "sacks", x: 1, y: 4, w: 1, look: true },
      { kind: "plant", x: 11, y: 3, w: 1, look: true },
      { kind: "plant", x: 1, y: 10, w: 1 },
      { kind: "table", x: 9, y: 7, w: 2 },
      { kind: "chair", x: 8, y: 7, w: 1 },
      { kind: "chair", x: 11, y: 7, w: 1, mirror: true },
      { kind: "table", x: 2, y: 8, w: 2 },
      { kind: "chair", x: 1, y: 8, w: 1 },
      { kind: "chair", x: 4, y: 8, w: 1, mirror: true },
      { kind: "table", x: 9, y: 10, w: 2 },
    ],
  },
};

interface GameSpot {
  game: NonNullable<Interior["game"]>;
  /** Furniture that is there only for the game. */
  prop?: InteriorProp;
}

const GAME_SPOTS: Record<InteriorId, GameSpot> = {
  // Drum and lute on a low stage.
  inn: { game: { x: 9, y: 10, w: 2 }, prop: { kind: "bandstand", x: 9, y: 10, w: 2 } },
  guild: { game: { x: 9, y: 8, w: 2, top: 31 }, prop: { kind: "webanvil", x: 9, y: 8, w: 2 } },
  // The model shop on the counter.
  shop: { game: { x: 7, y: 5, w: 2, top: 37, dx: -3 } },
  // The writing desk.
  post: { game: { x: 1, y: 7, w: 2 } },
  // The reading table.
  library: { game: { x: 2, y: 9, w: 3 } },
  // The espresso machine and grinder.
  career: { game: { x: 3, y: 5, w: 2, top: 26, dx: -14 } },
};

export const TAROT_ROOM: Interior = {
  id: TAROT_ROOM_ID,
  host: { x: 6, y: 4 },
  counter: { x: 4, y: 5, w: 5 },
  props: [
    { kind: "candles", x: 1, y: 4, w: 2 },
    { kind: "candles", x: 10, y: 4, w: 2 },
    { kind: "crystal", x: 7, y: 5, w: 1, look: true, onCounter: true },
    { kind: "incense", x: 3, y: 7, w: 1, look: true },
    { kind: "candles", x: 1, y: 8, w: 1 },
    { kind: "candles", x: 11, y: 8, w: 1 },
  ],
};

/** The rooms, each with its game's object and tiles only where `ready` says it can be played. */
export function interiorsWithGames(ready: (id: InteriorId) => boolean): Record<InteriorId, Interior> {
  const withGame = (id: InteriorId, room: Interior): Interior => {
    if (!ready(id)) return room;
    const { game, prop } = GAME_SPOTS[id];
    return { ...room, game, props: prop ? [...room.props, prop] : room.props };
  };
  return {
    inn: withGame("inn", LAYOUTS.inn),
    guild: withGame("guild", LAYOUTS.guild),
    shop: withGame("shop", LAYOUTS.shop),
    post: withGame("post", LAYOUTS.post),
    library: withGame("library", LAYOUTS.library),
    career: withGame("career", LAYOUTS.career),
  };
}

export const INTERIORS = interiorsWithGames((id) => readyGame(id) !== null);

export function isInteriorId(id: string): id is InteriorId {
  return Object.prototype.hasOwnProperty.call(INTERIORS, id);
}

/** A counter or prop: `w` tiles along its base row. */
function covers(r: { x: number; y: number; w: number }, x: number, y: number): boolean {
  return y === r.y && x >= r.x && x < r.x + r.w;
}

function isHostOrCounter(room: Interior, x: number, y: number): boolean {
  return (x === room.host.x && y === room.host.y) || covers(room.counter, x, y);
}

export function isInteriorSolid(room: Interior, x: number, y: number): boolean {
  if (x <= 0 || x >= INTERIOR_COLS - 1 || y <= WALL_ROW || y >= INTERIOR_ROWS) return true;
  if (y === INTERIOR_ROWS - 1) return x !== INTERIOR_EXIT.x;
  return isHostOrCounter(room, x, y) || room.props.some((p) => covers(p, x, y));
}

export type InteriorTarget = { kind: "host" } | { kind: "game" } | { kind: "item"; id: InteriorProp["kind"] };

/**
 * The mini-game's tiles; else Jai, if the hero is facing him or his counter; else the
 * `look` prop faced. A prop marked `onCounter` (the crystal ball) comes first.
 */
export function findInteriorTarget(room: Interior, hero: { x: number; y: number; facing: Dir8 }): InteriorTarget | null {
  const tile = heroTile(hero);
  const v = DIR_VEC[toDir4(hero.facing)];
  const x = tile.x + v.x;
  const y = tile.y + v.y;
  if (room.game && covers(room.game, x, y)) return { kind: "game" };
  const item = room.props.find((p) => p.look && covers(p, x, y));
  if (isHostOrCounter(room, x, y) && !item?.onCounter) return { kind: "host" };
  return item ? { kind: "item", id: item.kind } : null;
}

export function isAtInteriorExit(hero: { x: number; y: number }): boolean {
  return hero.y >= 10.55 && heroTile(hero).x === INTERIOR_EXIT.x;
}

/** "x,y" keys of every tile walkable from `start` (4 directions). */
export function reachableInInterior(room: Interior, start: TilePoint): Set<string> {
  const seen = new Set<string>([`${start.x},${start.y}`]);
  const queue: TilePoint[] = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const v of Object.values(DIR_VEC)) {
      const x = queue[i].x + v.x;
      const y = queue[i].y + v.y;
      const key = `${x},${y}`;
      if (seen.has(key) || isInteriorSolid(room, x, y)) continue;
      seen.add(key);
      queue.push({ x, y });
    }
  }
  return seen;
}
