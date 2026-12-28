/**
 * Photo gallery renderer: a grand cream-marble-and-gold hall, the room and its
 * furnishings all drawn in code, with the Puny characters. The context is
 * scaled and translated to the camera like the town's, so all coordinates are
 * world pixels; labels use their own font-pixel grid.
 */
import { drawDarkroomDoor } from "./games/darkroom/prop.ts";
import { questMark } from "./games/kitArt.ts";
import {
  DARKROOM_OPEN,
  GALLERY_COLS,
  GALLERY_DESK,
  GALLERY_EXIT,
  GALLERY_FRAMES,
  GALLERY_GAME,
  GALLERY_HOST,
  GALLERY_PROPS,
  GALLERY_ROWS,
  type GalleryFrame,
  type GalleryProp,
} from "./galleryMap.ts";
import type { Dir8 } from "./freeMove.ts";
import { TOWN_TILE } from "./townMap.ts";
import { drawMugSteam, drawNameTag } from "./townRenderer.ts";
import { figureScale, spriteFrame, type SpriteSet } from "./townCast.ts";
import type { TownArt } from "./townArt.ts";

type Ctx = CanvasRenderingContext2D;
const T = TOWN_TILE;
const WIDTH = GALLERY_COLS * T;
const HEIGHT = GALLERY_ROWS * T;

const ROOM = {
  marble: "#f7f2e8",
  marbleMid: "#efe7d8",
  marbleDark: "#ddd2bf",
  vein: "#cfc2ad",
  grey: "#cbbfae",
  cap: "#b8a78c",
  capRim: "#6a5a48",
  goldLight: "#f6d46a",
  gold: "#e0a02c",
  goldDark: "#a8741c",
  burgundy: "#873036",
  red: "#b04a3e",
  darkRed: "#5e1f28",
  walnut: "#4a2c24",
  walnutLight: "#6a4234",
  outline: "#1c1222",
  shadow: "rgba(28,18,34,0.28)",
  flameCore: "#fff4c8",
  crystal: "#dff1f7",
} as const;

export interface GalleryScene {
  art: TownArt;
  /** Pre-rendered static room (prerenderGallery). */
  background: HTMLCanvasElement;
  /** Cover picture per frame index; null until there is one. */
  thumbs: readonly (CanvasImageSource | null)[];
  /** x, y in tile units. */
  hero: { x: number; y: number; facing: Dir8; moving: boolean; walkClock: number; sprite: SpriteSet; alpha?: number };
  hostSprite: SpriteSet;
  hostFacing: Dir8;
  /** Frame the hero is looking at, or null. */
  nearFrame: number | null;
  /** The hero is facing the darkroom's door. */
  nearGame: boolean;
  clock: number;
  reduced: boolean;
  labelFont: string | null;
  labelUnit: number;
  hostName: string;
  frameHint: string;
  playHint: string;
  exitLabel: string;
}

function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** Black out every cell of the view whose centre lies outside the circle. */
export function drawIris(
  ctx: Ctx,
  view: { x: number; y: number; w: number; h: number },
  cx: number,
  cy: number,
  radius: number,
  cell = 8,
): void {
  ctx.fillStyle = "#120c14";
  if (radius <= 0) {
    ctx.fillRect(view.x, view.y, view.w, view.h);
    return;
  }
  const right = view.x + view.w;
  const bottom = view.y + view.h;
  for (let y = view.y; y < bottom; y += cell) {
    for (let x = view.x; x < right; x += cell) {
      if (Math.hypot(x + cell / 2 - cx, y + cell / 2 - cy) > radius) {
        ctx.fillRect(x, y, Math.min(cell, right - x), Math.min(cell, bottom - y));
      }
    }
  }
}

// ------------------------------------------------------------- town door

/** A doorway in a building's sprite, in sprite px. */
interface Doorway {
  /** The opening, one entry per row: [y, first x, width]. */
  rows: readonly (readonly [number, number, number])[];
  /** The jambs; `right` is exclusive. */
  left: number;
  right: number;
  /** Rows of the leaves' cross bars. */
  bars: readonly number[];
}

function squareRows(left: number, right: number, top: number, bottom: number) {
  return Array.from({ length: bottom - top + 1 }, (_, i) => [top + i, left, right - left] as const);
}

/** A square-headed doorway with its cross bars at 1/4 and 3/4 of its height. */
function squareDoor(left: number, right: number, top: number, bottom: number): Doorway {
  const height = bottom - top + 1;
  const bars = [top + Math.floor(height / 4), top + Math.floor((height * 3) / 4)];
  return { rows: squareRows(left, right, top, bottom), left, right, bars };
}

/** By building id. */
const DOORWAYS: Partial<Record<string, Doorway>> = {
  // Arched.
  gallery: {
    rows: [[87, 33, 6], [88, 32, 8], [89, 31, 10], [90, 31, 10], ...squareRows(30, 42, 91, 110)],
    left: 30,
    right: 42,
    bars: [95, 104],
  },
  inn: squareDoor(31, 43, 76, 93),
  guild: squareDoor(19, 29, 36, 49),
  post: squareDoor(37, 47, 42, 56),
  library: squareDoor(37, 47, 42, 56),
  shop: squareDoor(21, 31, 38, 52),
  career: squareDoor(21, 31, 38, 52),
};

/**
 * A town building's door standing open: the dark, warmly lit opening and two
 * wooden leaves folding back to the jambs. `open` runs 0 (shut) to 1.
 */
export function drawOpenDoor(
  ctx: Ctx,
  buildingId: string,
  spriteX: number,
  spriteY: number,
  open: number,
  night: boolean,
): void {
  const door = DOORWAYS[buildingId];
  if (!door || open <= 0) return;
  const leafW = (door.right - door.left) / 2;
  const leaf = Math.round(leafW - (leafW - 1) * Math.min(1, open));
  door.rows.forEach(([y, x, w], i) => {
    const wy = spriteY + y;
    rect(ctx, "#1a1018", spriteX + x, wy, w, 1);
    ctx.globalAlpha = 0.08 + 0.3 * (i / door.rows.length) + (night ? 0.12 : 0);
    rect(ctx, "#f6d46a", spriteX + x, wy, w, 1);
    ctx.globalAlpha = 1;
    const wood = door.bars.includes(y) ? "#472b2c" : "#6a4234";
    for (const [from, to] of [[door.left, door.left + leaf], [door.right - leaf, door.right]]) {
      const left = Math.max(from, x);
      const width = Math.min(to, x + w) - left;
      if (width > 0) rect(ctx, wood, spriteX + left, wy, width, 1);
    }
  });
  if (leaf < 3) return;
  const knobY = spriteY + door.rows[Math.floor(door.rows.length / 2)][0];
  rect(ctx, "#f8dc6a", spriteX + door.left + leaf - 2, knobY, 1, 2);
  rect(ctx, "#f8dc6a", spriteX + door.right - leaf + 1, knobY, 1, 2);
}

// ------------------------------------------------------------- background

function hash(a: number, b: number): number {
  return (Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663)) >>> 0;
}

/** A filled ellipse in 2 px rows, so its edge steps like pixel art. */
function steppedEllipse(ctx: Ctx, color: string, cx: number, cy: number, rx: number, ry: number) {
  for (let dy = -ry; dy < ry; dy += 2) {
    const half = Math.round(rx * Math.sqrt(1 - ((dy + 1) / ry) ** 2));
    rect(ctx, color, cx - half, cy + dy, half * 2, 2);
  }
}

/** A filled diamond, 2r + 1 rows tall and 4r + 1 wide, centred on (cx, cy). */
function diamond(ctx: Ctx, color: string, cx: number, cy: number, r: number) {
  for (let dy = -r; dy <= r; dy++) {
    const half = (r - Math.abs(dy)) * 2;
    rect(ctx, color, cx - half, cy + dy, half * 2 + 1, 1);
  }
}

/** A 3x3 gold plus, the small inlay of the floor and the runner. */
function inlay(ctx: Ctx, cx: number, cy: number) {
  rect(ctx, ROOM.gold, cx - 1, cy, 3, 1);
  rect(ctx, ROOM.gold, cx, cy - 1, 1, 3);
}

/** One vein across a floor tile with a short fork, as [x, y] pixels. */
const VEIN: readonly (readonly [number, number])[] = [
  [1, 0], [2, 1], [3, 1], [4, 2], [5, 3], [6, 3], [7, 4], [8, 6], [9, 7], [10, 7], [11, 8], [12, 9], [13, 9],
  [8, 4], [9, 3], [10, 3], [11, 2],
];

/** Polished marble checkerboard with joints, veins and gold inlays. */
function drawFloor(ctx: Ctx) {
  for (let ty = 0; ty < GALLERY_ROWS; ty++) {
    for (let tx = 0; tx < GALLERY_COLS; tx++) {
      const x = tx * T;
      const y = ty * T;
      rect(ctx, (tx + ty) % 2 === 0 ? ROOM.marbleMid : ROOM.marbleDark, x, y, T, T);
      rect(ctx, ROOM.vein, x, y, T, 1);
      rect(ctx, ROOM.vein, x, y, 1, T);
      const h = hash(tx, ty);
      if (h % 3 !== 0) continue;
      const vy = y + 2 + ((h >>> 8) % 4);
      const flip = h % 2 === 0;
      for (const [dx, dy] of VEIN) rect(ctx, ROOM.vein, x + (flip ? T - dx : dx), vy + dy, 1, 1);
    }
  }
  for (let y = 2 * T; y < HEIGHT; y += 2 * T) {
    for (let x = 2 * T; x < WIDTH; x += 2 * T) inlay(ctx, x, y);
  }
}

function drawCarpet(ctx: Ctx) {
  const x = GALLERY_EXIT.x * T;
  const y = 4 * T;
  const h = HEIGHT - y;
  rect(ctx, ROOM.burgundy, x, y, T, h);
  rect(ctx, ROOM.red, x + 4, y, T - 8, h);
  rect(ctx, ROOM.gold, x + 1, y, 1, h);
  rect(ctx, ROOM.gold, x + T - 2, y, 1, h);
  for (let cy = y + T / 2; cy < HEIGHT; cy += T) inlay(ctx, x + T / 2, cy);
}

/** The large rug of the upper hall: tiles 3..11 by 5..7, with a 4 px margin. */
function drawRug(ctx: Ctx) {
  const x = 3 * T + 4;
  const y = 5 * T + 4;
  const w = 9 * T - 8;
  const h = 3 * T - 8;
  const layer = (color: string, inset: number) => rect(ctx, color, x + inset, y + inset, w - 2 * inset, h - 2 * inset);
  layer(ROOM.darkRed, 0);
  layer(ROOM.burgundy, 1);
  layer(ROOM.gold, 2);
  layer(ROOM.burgundy, 3);
  layer(ROOM.gold, 5);
  layer(ROOM.red, 6);
  for (const cx of [x + 13, x + w - 14]) {
    for (const cy of [y + 10, y + h - 11]) diamond(ctx, ROOM.gold, cx, cy, 2);
  }
  const cx = x + w / 2;
  const cy = y + h / 2;
  diamond(ctx, ROOM.gold, cx, cy, 10);
  diamond(ctx, ROOM.burgundy, cx, cy, 8);
  diamond(ctx, ROOM.goldLight, cx, cy, 4);
  diamond(ctx, ROOM.darkRed, cx, cy, 2);
}

/** Warm light from the chandeliers lying on the floor. */
function drawLightPools(ctx: Ctx) {
  ctx.globalAlpha = 0.05;
  for (const cy of [100, 200]) {
    for (const [rx, ry] of [[72, 44], [52, 32], [32, 20]]) steppedEllipse(ctx, ROOM.goldLight, WIDTH / 2, cy, rx, ry);
  }
  ctx.globalAlpha = 1;
}

/** A marble column, 10 px wide around cx, with a gold capital and base. */
function drawPilaster(ctx: Ctx, cx: number, y: number, h: number) {
  rect(ctx, ROOM.marbleMid, cx - 5, y, 10, h);
  rect(ctx, ROOM.marble, cx - 5, y, 2, h);
  rect(ctx, ROOM.grey, cx + 2, y, 3, h);
  rect(ctx, ROOM.vein, cx - 1, y, 1, h);
  for (const top of [y, y + h - 3]) {
    rect(ctx, ROOM.gold, cx - 6, top, 12, 3);
    rect(ctx, ROOM.goldLight, cx - 6, top, 12, 1);
    rect(ctx, ROOM.goldDark, cx - 6, top + 2, 12, 1);
  }
}

/** A gold wall sconce with a candle, its holder's top at (cx, y). */
function drawSconce(ctx: Ctx, cx: number, y: number) {
  ctx.globalAlpha = 0.14;
  steppedEllipse(ctx, ROOM.goldLight, cx, y - 2, 9, 10);
  ctx.globalAlpha = 1;
  rect(ctx, ROOM.goldLight, cx - 1, y - 8, 2, 3);
  rect(ctx, ROOM.flameCore, cx - 1, y - 6, 2, 1);
  rect(ctx, ROOM.marble, cx - 1, y - 5, 2, 5);
  rect(ctx, ROOM.goldDark, cx + 1, y - 5, 1, 5);
  rect(ctx, ROOM.gold, cx - 3, y, 6, 2);
  rect(ctx, ROOM.goldDark, cx - 1, y + 2, 2, 5);
  rect(ctx, ROOM.gold, cx - 2, y + 7, 4, 2);
}

/**
 * Cream wall face with a gold crown, panel mouldings behind the frames, a
 * marble wainscot, columns and a shadow on the floor.
 */
function drawFace(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const onFace = (left: number) => left >= x && left < x + w;
  const low = y + h - 10;
  rect(ctx, ROOM.marble, x, y, w, h);
  rect(ctx, ROOM.gold, x, y, w, 2);
  rect(ctx, ROOM.goldDark, x, y + 2, w, 1);
  for (const f of GALLERY_FRAMES) {
    if (f.y * T !== y || !onFace(f.x * T)) continue;
    const left = f.x * T - 1;
    rect(ctx, ROOM.marbleDark, left, y + 4, 34, low - y - 5);
    rect(ctx, ROOM.marble, left + 1, y + 5, 32, low - y - 7);
    rect(ctx, ROOM.gold, left, y + 4, 34, 1);
  }
  rect(ctx, ROOM.marbleMid, x, low, w, 10);
  for (let px = x + 2; px + 12 <= x + w; px += T) {
    rect(ctx, ROOM.grey, px, low + 3, 12, 5);
    rect(ctx, ROOM.marbleDark, px + 1, low + 4, 10, 3);
  }
  rect(ctx, ROOM.gold, x, low, w, 1);
  rect(ctx, ROOM.goldDark, x, y + h - 1, w, 1);
  rect(ctx, ROOM.shadow, x, y + h, w, 3);
  for (const col of [4, 10]) {
    if (onFace(col * T)) drawPilaster(ctx, col * T + T / 2, y, h);
  }
}

/** Wall faces, then the taupe marble tops with their gold inner edge. */
function drawWalls(ctx: Ctx) {
  const innerW = WIDTH - 2 * T;

  drawFace(ctx, T, T, innerW, 3 * T);
  for (const col of [1, 13]) drawSconce(ctx, col * T + T / 2, T + 14);
  rect(ctx, ROOM.cap, T, 0, innerW, T);
  rect(ctx, ROOM.gold, T, T - 1, innerW, 1);

  for (const x of [2 * T, 8 * T]) {
    const w = 5 * T;
    drawFace(ctx, x, 9 * T, w, 2 * T);
    rect(ctx, ROOM.cap, x, 8 * T, w, T);
    rect(ctx, ROOM.gold, x, 8 * T, w, 1);
    rect(ctx, ROOM.gold, x, 8 * T, 1, T);
    rect(ctx, ROOM.gold, x + w - 1, 8 * T, 1, T);
  }

  rect(ctx, ROOM.cap, 0, 0, T, HEIGHT);
  rect(ctx, ROOM.cap, WIDTH - T, 0, T, HEIGHT);
  rect(ctx, ROOM.gold, T - 1, T, 1, HEIGHT - 2 * T);
  rect(ctx, ROOM.gold, WIDTH - T, T, 1, HEIGHT - 2 * T);
  rect(ctx, ROOM.capRim, 0, 0, WIDTH, 1);
  rect(ctx, ROOM.capRim, 0, 0, 1, HEIGHT);
  rect(ctx, ROOM.capRim, WIDTH - 1, 0, 1, HEIGHT);

  const south = HEIGHT - T;
  const door = GALLERY_EXIT.x * T;
  for (const [x, w] of [[T, door - T], [door + T, WIDTH - T - (door + T)]]) {
    rect(ctx, ROOM.cap, x, south, w, T);
    rect(ctx, ROOM.gold, x, south, w, 1);
  }
  rect(ctx, ROOM.capRim, 0, HEIGHT - 1, door, 1);
  rect(ctx, ROOM.capRim, door + T, HEIGHT - 1, WIDTH - (door + T), 1);
  // Doormat glow: the way out.
  rect(ctx, "rgba(246,212,106,0.25)", door, south, T, T);
  rect(ctx, "rgba(246,212,106,0.25)", door + 3, south + 3, T - 6, T - 6);
}

export function prerenderGallery(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = WIDTH;
  c.height = HEIGHT;
  // Drawn once and kept: CPU-backed so a GPU context loss cannot blank it (as in prerenderGround).
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return c;
  drawFloor(ctx);
  drawCarpet(ctx);
  drawRug(ctx);
  drawLightPools(ctx);
  drawWalls(ctx);
  return c;
}

// ------------------------------------------------------------------ scene

function drawFrame(ctx: Ctx, f: GalleryFrame, thumb: CanvasImageSource | null, near: boolean) {
  const x = f.x * T + 2;
  const y = f.y * T + 5;
  ctx.globalAlpha = 0.12;
  rect(ctx, "#f6d46a", x - 2, y - 3, 32, 28);
  ctx.globalAlpha = 1;
  rect(ctx, "#f6d46a", x + 11, y - 3, 6, 2);
  if (near) rect(ctx, "#fff4c8", x - 1, y - 1, 30, 24);
  rect(ctx, "#1c1222", x, y, 28, 22);
  rect(ctx, "#e0a02c", x + 1, y + 1, 26, 20);
  rect(ctx, "#f6d46a", x + 1, y + 1, 26, 1);
  rect(ctx, "#f6d46a", x + 1, y + 1, 1, 20);
  rect(ctx, "#8f5f40", x + 1, y + 20, 26, 1);
  rect(ctx, "#8f5f40", x + 26, y + 1, 1, 20);
  for (const cx of [x + 1, x + 25]) {
    for (const cy of [y + 1, y + 19]) rect(ctx, ROOM.flameCore, cx, cy, 2, 2);
  }
  // Brass name plate.
  rect(ctx, ROOM.gold, x + 10, y + 23, 8, 2);
  rect(ctx, ROOM.goldDark, x + 10, y + 24, 8, 1);

  const px = x + 3;
  const py = y + 3;
  if (thumb) {
    ctx.drawImage(thumb, px, py, 22, 16);
    return;
  }
  // No photo yet: a little camera.
  rect(ctx, "#eadfc8", px, py, 22, 16);
  rect(ctx, "#6a4234", px + 8, py + 4, 4, 1);
  rect(ctx, "#6a4234", px + 6, py + 5, 10, 6);
  rect(ctx, "#1c1222", px + 9, py + 6, 4, 4);
  rect(ctx, "#eadfc8", px + 10, py + 7, 1, 1);
}

function drawDesk(ctx: Ctx) {
  const x = GALLERY_DESK.x * T;
  const w = GALLERY_DESK.w * T;
  const y = (GALLERY_DESK.y + 1) * T - 14;
  rect(ctx, ROOM.outline, x, y, w, 14);
  rect(ctx, ROOM.walnutLight, x + 1, y + 1, w - 2, 12);
  // White marble top with a gold line under it.
  rect(ctx, ROOM.marble, x + 1, y + 1, w - 2, 3);
  rect(ctx, ROOM.gold, x + 1, y + 4, w - 2, 1);
  for (let i = 0; i < GALLERY_DESK.w; i++) {
    rect(ctx, ROOM.gold, x + i * T + 2, y + 6, T - 4, 6);
    rect(ctx, ROOM.walnut, x + i * T + 3, y + 7, T - 6, 4);
  }
  // Open guest book.
  rect(ctx, "#6a4234", x + 7, y - 2, 12, 4);
  rect(ctx, "#f6f2ea", x + 8, y - 3, 10, 4);
  rect(ctx, "#d6c8ae", x + 13, y - 3, 1, 4);
  // Brass bell.
  rect(ctx, "#e0a02c", x + 34, y - 3, 7, 4);
  rect(ctx, "#e0a02c", x + 36, y - 4, 3, 1);
  rect(ctx, "#f6d46a", x + 35, y - 2, 2, 1);
  rect(ctx, "#1c1222", x + 37, y - 5, 1, 1);
}

/** A tufted velvet bench on gold legs, its base at `bottom`. */
function drawBench(ctx: Ctx, left: number, bottom: number, w: number) {
  rect(ctx, ROOM.shadow, left + 3, bottom - 1, w - 6, 2);
  rect(ctx, ROOM.outline, left + 1, bottom - 13, w - 2, 10);
  rect(ctx, ROOM.burgundy, left + 2, bottom - 12, w - 4, 7);
  rect(ctx, ROOM.red, left + 3, bottom - 12, w - 6, 2);
  for (let x = left + 6; x < left + w - 4; x += 5) rect(ctx, ROOM.darkRed, x, bottom - 8, 1, 2);
  rect(ctx, ROOM.gold, left + 2, bottom - 5, w - 4, 1);
  for (const x of [left + 3, left + w - 6]) {
    rect(ctx, ROOM.gold, x, bottom - 4, 3, 4);
    rect(ctx, ROOM.goldDark, x + 2, bottom - 4, 1, 4);
  }
}

// Owner, 2026-12-24: "เป็นต้นไม้ที่มุมห้องเป็น แจกันดอกไม้ แทน"
/** A bouquet in a porcelain vase with a cobalt band, one character per pixel. */
const VASE_PIXELS: readonly string[] = [
  "......www.....",
  "....gGwewg....",
  "..rrrgwwwgyyy.",
  "..rprGgggGyzy.",
  ".grrrgcccgyyyg",
  "..GggGcdcGggG.",
  ".yyyGgcccgGrrr",
  "gyzyggGgGggrpr",
  "GyyygwwwgGgrrr",
  ".gGggwewggGgg.",
  "..gGGwwwGGgg..",
  "....gGgGgg....",
  "....aaaaaa....",
  "....ovvvso....",
  "....ovvvso....",
  "...ovvvvvso...",
  "..ovvvvvvsso..",
  "..obbbbbbbbo..",
  "..ovbvvbvvbo..",
  "..obbbbbbbbo..",
  "..ovvvvvvsso..",
  "...ovvvvsso...",
  "....ovvsso....",
  "....aaaaaa....",
];
const VASE_PALETTE: Readonly<Record<string, string>> = {
  r: "#d9667a",
  p: "#f2a7b3",
  w: "#fff6ee",
  e: ROOM.goldLight,
  c: "#b96f63",
  d: "#e3a99c",
  y: ROOM.goldLight,
  z: ROOM.flameCore,
  g: "#566b4d",
  G: "#758c69",
  a: ROOM.gold,
  o: ROOM.outline,
  v: "#ffffff",
  s: "#e8e6ee",
  b: "#3f5f9f",
};
const PLINTH_H = 5;

/** The flower vase on its low marble plinth, filling one tile's width. */
function drawVase(ctx: Ctx, left: number, bottom: number) {
  rect(ctx, ROOM.shadow, left + 1, bottom - 1, 14, 2);
  rect(ctx, ROOM.grey, left + 2, bottom - PLINTH_H, 12, PLINTH_H);
  rect(ctx, ROOM.marble, left + 2, bottom - PLINTH_H, 12, 2);
  rect(ctx, ROOM.gold, left + 2, bottom - 3, 12, 1);
  const top = bottom - PLINTH_H - VASE_PIXELS.length;
  VASE_PIXELS.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = VASE_PALETTE[row[x]];
      if (color) rect(ctx, color, left + 1 + x, top + y, 1, 1);
    }
  });
}

function drawProp(ctx: Ctx, p: GalleryProp) {
  const left = p.x * T;
  const bottom = (p.y + 1) * T;
  if (p.kind === "bench") drawBench(ctx, left, bottom, p.w * T);
  else drawVase(ctx, left, bottom);
}

/** Candles of a chandelier: [x from its centre, y of the arm under it]. */
const CANDLES: readonly (readonly [number, number])[] = [
  [-10, 12],
  [-6, 7],
  [-1, 5],
  [4, 7],
  [8, 12],
];
/** Hanging crystals, placed the same way. */
const CRYSTALS: readonly (readonly [number, number])[] = [
  [-9, 14],
  [-6, 16],
  [-3, 16],
  [2, 16],
  [5, 16],
  [8, 14],
];

/** A two-tier gold chandelier, 20 px wide; `top` is where its chain starts. */
function drawChandelier(ctx: Ctx, cx: number, top: number, clock: number, reduced: boolean) {
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * 0.1;
  steppedEllipse(ctx, ROOM.goldLight, cx, top + 8, 18, 14);
  ctx.globalAlpha = alpha;

  for (let y = 0; y < 4; y += 2) rect(ctx, ROOM.goldDark, cx - 1, top + y, 2, 1);
  rect(ctx, ROOM.gold, cx - 1, top + 4, 2, 12);
  rect(ctx, ROOM.goldLight, cx - 1, top + 4, 1, 12);
  // Upper arms, then the wider lower ones, each curving up to its candle.
  rect(ctx, ROOM.gold, cx - 4, top + 8, 8, 1);
  rect(ctx, ROOM.gold, cx - 6, top + 7, 2, 1);
  rect(ctx, ROOM.gold, cx + 4, top + 7, 2, 1);
  rect(ctx, ROOM.gold, cx - 7, top + 14, 14, 1);
  rect(ctx, ROOM.gold, cx - 9, top + 13, 2, 1);
  rect(ctx, ROOM.gold, cx + 7, top + 13, 2, 1);
  rect(ctx, ROOM.gold, cx - 10, top + 12, 2, 1);
  rect(ctx, ROOM.gold, cx + 8, top + 12, 2, 1);
  rect(ctx, ROOM.goldDark, cx - 2, top + 15, 4, 2);

  CANDLES.forEach(([dx, arm], i) => {
    const flame = reduced ? 2 : 2 + ((Math.floor(clock * 6) + i) % 2);
    const wick = top + arm - 3;
    // Shaded wax and amber flames, so they show on the cream wall too.
    rect(ctx, ROOM.marble, cx + dx, wick, 1, 3);
    rect(ctx, ROOM.cap, cx + dx + 1, wick, 1, 3);
    rect(ctx, ROOM.gold, cx + dx, wick - flame, 2, flame);
    rect(ctx, ROOM.goldLight, cx + dx, wick - 1, 2, 1);
  });
  for (const [dx, y] of CRYSTALS) rect(ctx, ROOM.crystal, cx + dx, top + y, 1, 2);
  rect(ctx, ROOM.crystal, cx - 1, top + 18, 2, 2);
}

/** A character standing at tile position (x, y), with a soft shadow. */
function drawCharacter(
  ctx: Ctx,
  art: TownArt,
  a: { x: number; y: number; facing: Dir8; moving: boolean; walkClock: number; sprite: SpriteSet; alpha?: number },
  clock: number,
  reduced: boolean,
) {
  const wx = Math.round(a.x * T);
  const wy = Math.round(a.y * T);
  const fr = spriteFrame(a.sprite, a.facing, a.moving, a.walkClock);
  const im = art.img[fr.image];
  ctx.save();
  ctx.globalAlpha = a.alpha ?? 1;
  rect(ctx, "rgba(28,18,34,0.3)", wx + 4, wy + 13, 8, 2);
  // As big as in the town (Owner, 2026-12-26), from the feet up.
  const k = figureScale(a.sprite);
  ctx.translate(wx + T / 2, wy + T);
  ctx.scale(k, k);
  if (im) ctx.drawImage(im, fr.sx, fr.sy, fr.sw, fr.sh, fr.dx - T / 2, fr.dy - T, fr.sw, fr.sh);
  drawMugSteam(ctx, art, fr, fr.dx - T / 2, fr.dy - T, clock, reduced);
  ctx.restore();
}

/** A name tag in font pixels, its bottom centre at world point (wx, wy). */
function drawLabel(ctx: Ctx, family: string, unit: number, wx: number, wy: number, text: string, style: "name" | "notice") {
  const t = ctx.getTransform();
  const dx = Math.round(t.a * wx + t.c * wy + t.e);
  const dy = Math.round(t.b * wx + t.d * wy + t.f);
  ctx.save();
  ctx.setTransform(unit, 0, 0, unit, dx, dy);
  drawNameTag(ctx, family, 0, 0, text, style);
  ctx.restore();
}

export function drawGallery(ctx: Ctx, s: GalleryScene): void {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(s.background, 0, 0);
  for (const f of GALLERY_FRAMES) drawFrame(ctx, f, s.thumbs[f.index] ?? null, s.nearFrame === f.index);
  const doorX = GALLERY_GAME.x * T;
  const doorBase = (GALLERY_GAME.y + 1) * T;
  if (DARKROOM_OPEN) {
    drawDarkroomDoor(ctx, doorX, doorBase, s.clock, s.reduced);
    // Over the red lamp, clear of the dark door.
    questMark(ctx, doorX + T / 2, doorBase - 45, s.clock, s.reduced, true);
  }
  // On the north wall, so everyone walks in front of it.
  drawChandelier(ctx, WIDTH / 2, T + 3, s.clock, s.reduced);

  const host = { ...GALLERY_HOST, facing: s.hostFacing, moving: false, walkClock: 0, sprite: s.hostSprite };
  // Sorted by the world y of each thing's base, so nearer things cover farther ones.
  const drawables = [
    { base: (GALLERY_DESK.y + 1) * T, draw: () => drawDesk(ctx) },
    ...GALLERY_PROPS.map((p) => ({ base: (p.y + 1) * T, draw: () => drawProp(ctx, p) })),
    { base: (host.y + 1) * T, draw: () => drawCharacter(ctx, s.art, host, s.clock, s.reduced) },
    { base: (s.hero.y + 1) * T, draw: () => drawCharacter(ctx, s.art, s.hero, s.clock, s.reduced) },
  ];
  drawables.sort((a, b) => a.base - b.base);
  for (const d of drawables) d.draw();

  // The chandelier over the middle aisle turns see-through while the hero is under it.
  const top = 7 * T + 2;
  const under =
    Math.abs(s.hero.x * T + T / 2 - WIDTH / 2) <= 20 && Math.abs(s.hero.y * T + T / 2 - (top + 10)) <= 26;
  ctx.globalAlpha = under ? 0.35 : 1;
  drawChandelier(ctx, WIDTH / 2, top, s.clock, s.reduced);
  ctx.globalAlpha = 1;

  const family = s.labelFont;
  if (!family) return;
  drawLabel(ctx, family, s.labelUnit, host.x * T + T / 2, host.y * T - 4, s.hostName, "name");
  drawLabel(ctx, family, s.labelUnit, GALLERY_EXIT.x * T + T / 2, GALLERY_EXIT.y * T - 1, s.exitLabel, "name");
  // Above the frame, so the hint never covers its picture.
  const near = s.nearFrame === null ? undefined : GALLERY_FRAMES[s.nearFrame];
  if (near) drawLabel(ctx, family, s.labelUnit, near.x * T + T, near.y * T, s.frameHint, "notice");
  if (s.nearGame) drawLabel(ctx, family, s.labelUnit, doorX + T / 2, GALLERY_GAME.y * T - T, s.playHint, "notice");
}
