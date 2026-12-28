/**
 * Home page town ("/"): map data for the European fantasy town that is
 * the portfolio's main view. Pure data + helpers, no React or DOM, so `node --test` can
 * check the invariants (spawn and every door approach reachable).
 *
 * Coordinates are tiles (16x16 px). Buildings are solid except their top
 * row (you can walk behind the roof ridge); the door is an interaction
 * point faced from the tile below it. Whether doors become walkable
 * (interiors) is an open Owner decision.
 *
 * Art: Starter Village v2.0.1 by TheTogi (see docs/licenses).
 */

export const TOWN_TILE = 16;
export const TOWN_COLS = 42;
export const TOWN_ROWS = 29;

export type Ground = "grass" | "path" | "cobble" | "water";

/** "career" is the coffee shop: the Owner's coffee-career history (Owner, 2026-12-17). */
export type TownSectionId = "about" | "works" | "services" | "quest" | "contact" | "resume" | "career";

export type BuildingStyle = "inn" | "guild" | "shop" | "post" | "library" | "career" | "gallery" | "house" | "camp";

/**
 * A Thai name board on a building, with the place's name only (Owner,
 * 2026-12-17: "ใส่ชื่ออาคารอย่างเดียว"). Owner, 2026-12-24:
 * "ป้ายบอกชื่ออาคารให้เอาไปไว้ที่หลังคาหรือตรงชั้นสอง แล้วขยายเล็กน้อยให้เห็นชื่ออาคารได้ชัดๆ".
 * What each place is for lives in the guide (TOWN_GUIDE).
 */
export interface TownSign {
  buildingId: string;
  /** World px from the building's bottom edge up to the board's middle. */
  up: number;
  titleTh: string;
  /**
   * Board width in font pixels: the name's width in TA GBA monothai MAX at
   * 16 px (measured offline) plus 3 px padding each side.
   */
  boardW: number;
}

export interface TownBuilding {
  id: string;
  style: BuildingStyle;
  /** Site section this building opens; null for the gallery and houses. */
  section: TownSectionId | null;
  /** Thai display name for the dialog box. */
  nameTh: string;
  /** Footprint in tiles; the sprite sits on the footprint's bottom edge. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Door tile column (on the bottom row of the footprint). */
  doorX: number;
  /** Sprite key for day and (optional) night-lit variant. */
  sprite: string;
  nightSprite?: string;
  /** Sprite left offset inside the footprint, px. */
  spriteOffsetX: number;
  /**
   * Centre of the drawn door in the sprite's own px (between its frame
   * posts). spriteOffsetX puts it on the centre of the door tile, so the
   * hero standing below the door is in front of it (Owner, 2026-12-17:
   * "ประตูอาคารไม่ตรงกับตัว user เวลาเดินไปอินเทอแรค มันเหลื่อมๆ").
   */
  doorPx: number;
  /** Mock-up still being built: drawn with a construction fence and tape. */
  underConstruction?: boolean;
  /** Animated sprite: frames side by side, played at fps. */
  frames?: number;
  fps?: number;
}

export type PropKind =
  | "oak"
  | "pine"
  | "lamp"
  | "bush"
  | "bush-flowers"
  | "well"
  | "fence"
  | "barrel"
  | "crate"
  | "bench"
  | "mailbox"
  | "notice-board"
  | "flowers"
  | "quest-board"
  | "flag"
  | "parcels"
  | "cafe-table"
  | "chair-right"
  | "chair-up"
  | "stump"
  | "fish-tank"
  | "flower-cart";

export interface TownProp {
  kind: PropKind;
  x: number;
  y: number;
}

export interface TilePoint {
  x: number;
  y: number;
}

// Expanded 42x29 layout (Owner, 2026-12-26: replaces the compact 34x26
// rule of 2026-12-17): an open fountain plaza, a larger pond, and at least
// 3 tiles between buildings that share rows.
//
// Doors were measured on the sprites (frame post to frame post): the 52 px
// fronts at px 20-31, the 68 px houses at px 36-47, the inn at px 31-42 and
// the gallery (the pack's chapel) at px 30-41, the guild (the pack's open
// workshop with a door added, townDecor.guildSprite) at px 18-29.
export const TOWN_BUILDINGS: readonly TownBuilding[] = [
  { id: "inn", style: "inn", section: "about", nameTh: "โรงเตี๊ยม", x: 3, y: 2, w: 6, h: 7, doorX: 5, sprite: "inn", nightSprite: "inn_night", spriteOffsetX: 3, doorPx: 36.5 },
  // The craftsmen's guild is the pack's open blacksmith's workshop (forge
  // fire animated, a door beside it); the pack's small smithy house looked like every other house.
  { id: "guild", style: "guild", section: "works", nameTh: "กิลด์ช่างฝีมือ", x: 12, y: 5, w: 4, h: 4, doorX: 13, sprite: "guild", spriteOffsetX: 0, doorPx: 23.5, frames: 6, fps: 6 },
  // Jai's fortune-teller tent (ซุ้มพ่อหมอ): drawn in code (townCamp).
  { id: "jai-house", style: "camp", section: null, nameTh: "ซุ้มพ่อหมอ", x: 19, y: 6, w: 3, h: 3, doorX: 20, sprite: "jai_tent", nightSprite: "jai_tent_night", spriteOffsetX: 0, doorPx: 23.5 },
  // "post_office" and "library" are the pack's large houses with their own
  // signs (and the library's windows full of books) added at load (townDecor).
  { id: "post", style: "post", section: "contact", nameTh: "ที่ทำการไปรษณีย์", x: 26, y: 4, w: 5, h: 5, doorX: 28, sprite: "post_office", spriteOffsetX: -2, doorPx: 41.5 },
  { id: "library", style: "library", section: "resume", nameTh: "หอสมุด", x: 35, y: 4, w: 5, h: 5, doorX: 37, sprite: "library", spriteOffsetX: -2, doorPx: 41.5 },
  { id: "shop", style: "shop", section: "services", nameTh: "ร้านค้า", x: 3, y: 13, w: 4, h: 4, doorX: 4, sprite: "shop_potions", spriteOffsetX: -2, doorPx: 25.5 },
  // The coffee shop is the pack's bakery front with a brown roof, a cup on
  // its plaque and an awning (townDecor.cafeSprite).
  { id: "career", style: "career", section: "career", nameTh: "ร้านกาแฟ", x: 28, y: 13, w: 4, h: 4, doorX: 29, sprite: "cafe", nightSprite: "cafe_night", spriteOffsetX: -2, doorPx: 25.5 },
  // The photo gallery (Owner, 2026-12-24: "อยากเปลี่ยนโบสถ์เป็นแกลลอรี่"): the
  // pack's chapel without its cross, a camera where the bell hung
  // (townDecor.gallerySprite).
  { id: "gallery", style: "gallery", section: null, nameTh: "แกลเลอรี่", x: 35, y: 12, w: 5, h: 8, doorX: 37, sprite: "gallery", nightSprite: "gallery_night", spriteOffsetX: 4, doorPx: 35.5 },
];

/** The photo gallery building (it opens no site section). */
export const GALLERY_BUILDING_ID = "gallery";

/**
 * The quest board beside the shop (Owner, 2026-12-17), a prop with its own
 * hotspot: facing any of its tiles opens the quest board window. The hero
 * stands at `approach` (below it, facing up) when the guide walks there.
 */
export const TOWN_QUEST_BOARD = { x: 7, y: 15, w: 2, approach: { x: 8, y: 16 } } as const;

/** The show fish tank beside the pond (W-30 step 4C). */
export const TOWN_FISH_TANK = { x: 13, y: 24, w: 2, approach: { x: 14, y: 25 } } as const;

/** The flower cart beside the plaza (W-30 step 6A). */
export const TOWN_FLOWER_CART = { x: 10, y: 14, w: 2 } as const;

/** The guide entry id of the quest board (it is not a building). */
export const QUEST_BOARD_GUIDE_ID = "quest-board";

/** Fountain footprint (sprite 54x50 drawn centred on it). */
export const TOWN_FOUNTAIN = { x: 18, y: 13, w: 3, h: 3 } as const;

/** Garden pond footprint (Owner, 2026-12-26). */
export const TOWN_POND = { x: 4, y: 20, w: 8, h: 5 } as const;

/** Owner, 2026-12-27: a small pier into the pond. */
export const TOWN_PIER = { x: 9, y: 23, w: 3, h: 1 } as const;

export function isPierTile(x: number, y: number): boolean {
  return y >= TOWN_PIER.y && y < TOWN_PIER.y + TOWN_PIER.h && x >= TOWN_PIER.x && x < TOWN_PIER.x + TOWN_PIER.w;
}

export const TOWN_SPAWN: TilePoint = { x: 19, y: 18 };

/**
 * Name boards hang on each building's roof (the inn's on its eaves), so
 * nothing stands in the street. "ไปรษณีย์" is the short form of
 * ที่ทำการไปรษณีย์. `up` was measured on the sprites, clear of their emblems
 * (Owner, 2026-12-24: "บางอันบังสัญลักษณ์ด้วย ลดขนาดลงสัก 30%").
 */
export const TOWN_SIGNS: readonly TownSign[] = [
  { buildingId: "inn", up: 56, titleTh: "โรงเตี๊ยม", boardW: 42 },
  { buildingId: "guild", up: 41, titleTh: "กิลด์ช่างฝีมือ", boardW: 60 },
  { buildingId: "jai-house", up: 38, titleTh: "ซุ้มพ่อหมอ", boardW: 46 },
  { buildingId: "post", up: 47, titleTh: "ไปรษณีย์", boardW: 42 },
  { buildingId: "library", up: 47, titleTh: "หอสมุด", boardW: 36 },
  { buildingId: "shop", up: 38, titleTh: "ร้านค้า", boardW: 36 },
  { buildingId: "career", up: 38, titleTh: "ร้านกาแฟ", boardW: 48 },
  { buildingId: GALLERY_BUILDING_ID, up: 44, titleTh: "แกลเลอรี่", boardW: 48 },
];

/** Largest world px per font pixel a label is drawn at (see the renderer). */
export const LABEL_MAX_RATIO = 0.75;

/**
 * Building name boards over the other labels (Owner, 2026-12-24: "ป้ายชื่ออาคารใหญ่กว่านี้อีก 10%",
 * then "ใหญ่ขึ้น 15 เปอร์เซ็น", then 10% smaller again).
 */
export const SIGN_SCALE = 1.1 * 1.15 * 0.9;

/**
 * The guide panel (Owner, 2026-12-17): each section building and what it is
 * for, in the agreed town layout, then the photo gallery (Owner,
 * 2026-12-24). No new claims.
 */
export interface TownGuideEntry {
  buildingId: string;
  nameTh: string;
  purposeTh: string;
}

export const TOWN_GUIDE: readonly TownGuideEntry[] = [
  { buildingId: "inn", nameTh: "โรงเตี๊ยม", purposeTh: "แนะนำตัวและหลักการทำงาน" },
  { buildingId: "guild", nameTh: "กิลด์ช่างฝีมือ", purposeTh: "ผลงาน" },
  { buildingId: "jai-house", nameTh: "ซุ้มพ่อหมอ", purposeTh: "ดูไพ่ทาโรต์กับพ่อหมอจ๋าย" },
  { buildingId: "shop", nameTh: "ร้านค้า", purposeTh: "บริการและราคา" },
  { buildingId: QUEST_BOARD_GUIDE_ID, nameTh: "บอร์ดเควสต์", purposeTh: "เลือกขอบเขตและฟีเจอร์เพื่อจัดทำบรีฟ" },
  { buildingId: "post", nameTh: "ที่ทำการไปรษณีย์", purposeTh: "ติดต่อและเตรียมบรีฟ" },
  // Resume hidden for now (Owner, 2026-12-17: "เรซูเม่ในหอสมุดตัดทิ้งออกไปก่อน").
  { buildingId: "library", nameTh: "หอสมุด", purposeTh: "เทคโนโลยีและวิธีทำงาน" },
  { buildingId: "career", nameTh: "ร้านกาแฟ", purposeTh: "ประวัติงานสายกาแฟ" },
  { buildingId: GALLERY_BUILDING_ID, nameTh: "แกลเลอรี่", purposeTh: "ภาพถ่ายจากกล้องฟิล์ม" },
];

/** The outer two tiles are forest (solid). */
export function isBorderTile(x: number, y: number): boolean {
  return x <= 1 || y <= 1 || x >= TOWN_COLS - 2 || y >= TOWN_ROWS - 2;
}

function buildProps(): TownProp[] {
  // The plaza sign was removed (Owner, 2026-12-17: "เอาป้ายจัตุรัสออก").
  const props: TownProp[] = [];
  for (const [x, y] of [[13, 12], [26, 12], [13, 22], [26, 22], [9, 8]]) {
    props.push({ kind: "lamp", x, y });
  }
  props.push({ kind: "well", x: 23, y: 25 });
  props.push({ kind: "mailbox", x: 25, y: 8 });
  props.push({ kind: "notice-board", x: 24, y: 12 });
  for (const [x, y] of [[2, 9], [16, 8], [39, 10]]) props.push({ kind: "barrel", x, y });
  props.push({ kind: "crate", x: 2, y: 16 });
  // What each building is (Owner, 2026-12-17): the post office's flag and
  // parcels, a café table with chairs. The quest board stands beside the
  // shop where its fruit stall was (Owner, 2026-12-17: "ทำบอร์ดเควสแยกออกมาให้
  // อยู่ที่ข้างร้านค้า เอามาแทนที่แผงขายผลไม้").
  props.push({ kind: "quest-board", x: TOWN_QUEST_BOARD.x, y: TOWN_QUEST_BOARD.y });
  props.push({ kind: "fish-tank", x: TOWN_FISH_TANK.x, y: TOWN_FISH_TANK.y });
  props.push({ kind: "flower-cart", x: TOWN_FLOWER_CART.x, y: TOWN_FLOWER_CART.y });
  props.push({ kind: "flag", x: 25, y: 7 });
  props.push({ kind: "parcels", x: 31, y: 8 });
  props.push({ kind: "cafe-table", x: 33, y: 15 });
  props.push({ kind: "stump", x: 18, y: 8 });
  props.push({ kind: "chair-right", x: 32, y: 15 });
  props.push({ kind: "chair-up", x: 34, y: 16 });
  // A fence at the site under construction.
  for (const x of [30, 31]) props.push({ kind: "fence", x, y: 17 });
  for (const [x, y] of [[13, 17], [25, 17]]) props.push({ kind: "bench", x, y });
  for (let x = 15; x <= 24; x += 1) if (x !== 19 && x !== 20) props.push({ kind: "fence", x, y: 24 });
  for (const [x, y] of [[10, 4], [24, 5], [33, 6], [2, 11], [7, 12], [33, 19], [12, 19], [29, 23], [38, 23]]) {
    props.push({ kind: (x + y) % 3 === 0 ? "bush-flowers" : "bush", x, y });
  }
  for (const [x, y] of [[17, 6], [3, 19], [17, 26], [25, 26], [33, 12], [33, 24], [36, 25]]) {
    props.push({ kind: "flowers", x, y });
  }
  // Forest border: two staggered rows of trees on every edge.
  const tree = (x: number, y: number) => props.push({ kind: (x * 7 + y * 3) % 5 < 2 ? "pine" : "oak", x, y });
  for (let x = 0; x < TOWN_COLS; x += 2) {
    tree(x, 1);
    tree(x + 1, 0);
    tree(x, TOWN_ROWS - 1);
    tree(x + 1, TOWN_ROWS - 2);
  }
  for (let y = 3; y < TOWN_ROWS - 2; y += 2) {
    tree(0, y);
    tree(1, y + 1);
    tree(TOWN_COLS - 1, y);
    tree(TOWN_COLS - 2, y + 1);
  }
  for (const [x, y] of [[2, 23], [39, 25]]) props.push({ kind: "oak", x, y });
  return props;
}

export const TOWN_PROPS: readonly TownProp[] = buildProps();

// Low props never trip the hero (Owner, 2026-12-26).
const WALK_THROUGH = new Set<PropKind>(["flowers", "bush", "bush-flowers", "stump", "chair-right", "chair-up"]);

/** How many tiles wide a prop is (it starts at its x and is solid on each). */
export function propSpan(kind: PropKind): number {
  if (kind === "quest-board") return TOWN_QUEST_BOARD.w;
  if (kind === "fish-tank") return TOWN_FISH_TANK.w;
  if (kind === "flower-cart") return TOWN_FLOWER_CART.w;
  if (kind === "bench" || kind === "well" || kind === "cafe-table") return 2;
  return 1;
}

function buildGround(): Ground[][] {
  const g: Ground[][] = Array.from({ length: TOWN_ROWS }, () => Array.from({ length: TOWN_COLS }, () => "grass" as Ground));
  const fill = (x0: number, y0: number, x1: number, y1: number, t: Ground) => {
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) g[y][x] = t;
  };
  // Main street along the north row, and the plaza (Owner, 2026-12-26).
  fill(2, 9, 39, 10, "cobble");
  fill(13, 11, 26, 22, "cobble");
  // Dirt lanes: to the shop (west), the gallery (east) and the garden (south).
  fill(3, 17, 12, 18, "path");
  fill(27, 20, 38, 21, "path");
  fill(27, 17, 29, 18, "path");
  fill(19, 23, 20, 26, "path");
  // Garden pond.
  fill(TOWN_POND.x, TOWN_POND.y, TOWN_POND.x + TOWN_POND.w - 1, TOWN_POND.y + TOWN_POND.h - 1, "water");
  return g;
}

export const TOWN_GROUND: readonly (readonly Ground[])[] = buildGround();

function buildSolid(): boolean[][] {
  const solid: boolean[][] = TOWN_GROUND.map((row, y) =>
    row.map((t, x) => (t === "water" && !isPierTile(x, y)) || isBorderTile(x, y)),
  );
  for (const b of TOWN_BUILDINGS) {
    for (let y = b.y + 1; y < b.y + b.h; y += 1) for (let x = b.x; x < b.x + b.w; x += 1) solid[y][x] = true;
  }
  const f = TOWN_FOUNTAIN;
  for (let y = f.y; y < f.y + f.h; y += 1) for (let x = f.x; x < f.x + f.w; x += 1) solid[y][x] = true;
  for (const p of TOWN_PROPS) {
    if (WALK_THROUGH.has(p.kind)) continue;
    for (let i = 0; i < propSpan(p.kind); i += 1) {
      const x = p.x + i;
      if (p.y >= 0 && p.y < TOWN_ROWS && x >= 0 && x < TOWN_COLS) solid[p.y][x] = true;
    }
  }
  return solid;
}

export const TOWN_SOLID: readonly (readonly boolean[])[] = buildSolid();

export function isTownTileSolid(x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= TOWN_COLS || y >= TOWN_ROWS) return true;
  return TOWN_SOLID[y][x];
}

/** Tile in front of a building's door (where the player stands, facing up). */
/** World px of the drawn door's centre, and of its tile's centre. */
export function doorCentres(b: TownBuilding): { door: number; tile: number } {
  return { door: b.x * TOWN_TILE + b.spriteOffsetX + b.doorPx, tile: b.doorX * TOWN_TILE + TOWN_TILE / 2 - 0.5 };
}

export function doorApproach(b: TownBuilding): TilePoint {
  return { x: b.doorX, y: b.y + b.h };
}

/** Breadth-first reachability over walkable tiles (static map only). */
export function reachableFrom(start: TilePoint): Set<string> {
  const seen = new Set<string>();
  if (isTownTileSolid(start.x, start.y)) return seen;
  const queue: TilePoint[] = [start];
  seen.add(`${start.x},${start.y}`);
  while (queue.length) {
    const p = queue.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = p.x + dx;
      const ny = p.y + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key) || isTownTileSolid(nx, ny)) continue;
      seen.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

/** Area Jai wanders in: the plaza and the roads next to it (Owner, 2026-12-26). */
export const JAI_WANDER_ZONE = { x0: 12, y0: 9, x1: 27, y1: 22 } as const;
export const JAI_START: TilePoint = { x: 22, y: 17 };

// ------------------------------------------------------------ autotiling

/**
 * Corner index used by the Starter Village corner sets: bit 8 = NW,
 * 4 = NE, 2 = SW, 1 = SE, set when that corner is the FIRST terrain of the
 * set's name (grass in grass_dirt, path in path_grass, land in shore).
 * Read off the tileset's metadata on 2026-12-17.
 */
export function cornerMask(nw: boolean, ne: boolean, sw: boolean, se: boolean): number {
  return (nw ? 8 : 0) | (ne ? 4 : 0) | (sw ? 2 : 0) | (se ? 1 : 0);
}

function groundAt(x: number, y: number): Ground | null {
  if (x < 0 || y < 0 || x >= TOWN_COLS || y >= TOWN_ROWS) return null;
  return TOWN_GROUND[y][x];
}

function vertexTiles(vx: number, vy: number): (Ground | null)[] {
  return [groundAt(vx - 1, vy - 1), groundAt(vx, vy - 1), groundAt(vx - 1, vy), groundAt(vx, vy)];
}

export type GroundTile = { set: "ground" | "water"; index: number };

/**
 * Pick the tileset tile for a map cell. Dirt and cobble spill half a tile
 * onto neighbouring grass (a corner counts if any of its four tiles has
 * it) so one-tile spurs still read as paths; water shrinks inside its own
 * tiles (a corner is water only if all of its tiles are).
 */
export function groundTileFor(x: number, y: number): GroundTile {
  const t = TOWN_GROUND[y][x];
  const corners = (test: (vx: number, vy: number) => boolean) =>
    cornerMask(test(x, y), test(x + 1, y), test(x, y + 1), test(x + 1, y + 1));
  if (t === "water") {
    const m = corners((vx, vy) => !vertexTiles(vx, vy).every((g) => g === null || g === "water"));
    return { set: "water", index: m === 0 ? 0 : 16 - m };
  }
  // Mostly the base stone, with the two bright variants scattered sparsely
  // on even-even tiles so no two touch orthogonally or diagonally and no
  // diagonal stripes appear (Owner, 2026-12-26).
  if (t === "cobble") {
    if ((x & 1) === 0 && (y & 1) === 0) {
      let ch = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
      ch = Math.imul(ch ^ (ch >>> 13), 1274126177) | 0;
      ch = (ch ^ (ch >>> 16)) >>> 0;
      const r = ch % 16;
      if (r === 0) return { set: "ground", index: 9 };
      if (r === 1) return { set: "ground", index: 10 };
    }
    return { set: "ground", index: 8 };
  }
  if (t === "path") return { set: "ground", index: 4 + ((x * 7 + y * 3) % 4) };
  const cm = corners((vx, vy) => vertexTiles(vx, vy).includes("cobble"));
  if (cm !== 0) return { set: "ground", index: 32 + (15 - cm) };
  const dm = corners((vx, vy) => !vertexTiles(vx, vy).includes("path"));
  if (dm !== 15) return { set: "ground", index: 16 + (15 - dm) };
  const h = (x * 73 + y * 151) % 23;
  return { set: "ground", index: h === 0 ? 0 : 1 + (h % 3) };
}
