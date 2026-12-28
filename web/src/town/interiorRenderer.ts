/**
 * Renderer of the six walk-in rooms: each has its own floor and north wall,
 * drawn once (prerenderInterior), then furniture, Jai and the hero sorted by
 * their base row. The context is scaled and translated to the camera like the
 * town's, so all coordinates are world pixels; labels use their own
 * font-pixel grid.
 */
import {
  INTERIOR_COLS,
  INTERIOR_EXIT,
  INTERIOR_ROWS,
  type Interior,
  type WalkInId,
} from "./interiors.ts";
import { drawCounter, drawEspressoSteam, drawInteriorProp, drawTableOrders, drawSprite } from "./interiorProps.ts";
import { applyTarotLight } from "./tarotLight.ts";
import { OUTLINE, SHADOW, box, glow, rect, questMark, steppedEllipse } from "./games/kitArt.ts";
import type { Dir8 } from "./freeMove.ts";
import { TOWN_TILE } from "./townMap.ts";
import { drawMugSteam, drawNameTag } from "./townRenderer.ts";
import { figureScale, spriteFrame, type SpriteSet } from "./townCast.ts";
import type { TownArt } from "./townArt.ts";

type Ctx = CanvasRenderingContext2D;
const T = TOWN_TILE;
const WIDTH = INTERIOR_COLS * T;
const HEIGHT = INTERIOR_ROWS * T;

/** The north wall face: between the side walls, rows 1 and 2. */
const WALL_X = T;
const WALL_W = WIDTH - 2 * T;
const WALL_Y = T;
const FLOOR_Y = 3 * T;

export interface InteriorFrame {
  art: TownArt;
  /** Pre-rendered static room (prerenderInterior). */
  background: HTMLCanvasElement;
  /** x, y in tile units. */
  hero: { x: number; y: number; facing: Dir8; moving: boolean; walkClock: number; sprite: SpriteSet };
  hostSprite: SpriteSet;
  hostFacing: Dir8;
  /** The hero is facing Jai or his counter. */
  nearHost: boolean;
  /** The hero is facing the tiles of the mini-game. */
  nearGame: boolean;
  clock: number;
  reduced: boolean;
  labelFont: string | null;
  labelUnit: number;
  hostName: string;
  talkHint: string;
  playHint: string;
  exitLabel: string;
}

function hash(a: number, b: number): number {
  return (Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663)) >>> 0;
}

// ------------------------------------------------------------------ floors

/** Wide boards with staggered joints, grain and the odd knot. */
function timberFloor(ctx: Ctx) {
  const shades = ["#8f5f40", "#9a6a46", "#865839"];
  for (let row = 0, y = FLOOR_Y; y < HEIGHT; row++, y += 8) {
    for (let i = 0, x = -(hash(row, 1) % 40); x < WIDTH; i++, x += 44) {
      const h = hash(i, row);
      rect(ctx, shades[h % 3], x, y, 44, 8);
      rect(ctx, "#b9835a", x + 1, y, 43, 1);
      rect(ctx, "#5a3628", x, y + 7, 44, 1);
      rect(ctx, "#5a3628", x, y, 1, 8);
      rect(ctx, "#7a4e36", x + 6 + (h % 14), y + 3, 12, 1);
      rect(ctx, "#7a4e36", x + 22 + ((h >>> 5) % 12), y + 5, 7, 1);
      if (h % 4 === 0) {
        rect(ctx, "#5a3628", x + 14 + ((h >>> 9) % 20), y + 2, 3, 3);
        rect(ctx, "#b9835a", x + 15 + ((h >>> 9) % 20), y + 3, 1, 1);
      }
    }
  }
}

/** Grey flagstones with cracks, and soot by the forge. */
function flagstoneFloor(ctx: Ctx) {
  const shades = ["#6f7285", "#666a7e", "#787b8c"];
  for (let row = 0, y = FLOOR_Y; y < HEIGHT; row++, y += 14) {
    for (let i = 0, x = -(hash(row, 3) % 18); x < WIDTH; i++) {
      const h = hash(i, row);
      const w = 18 + (h % 3) * 5;
      rect(ctx, shades[(h >>> 4) % 3], x, y, w, 14);
      rect(ctx, "#8d90a2", x + 1, y + 1, w - 2, 1);
      rect(ctx, "#8d90a2", x + 1, y + 1, 1, 11);
      rect(ctx, "#434258", x, y + 13, w, 1);
      rect(ctx, "#434258", x + w - 1, y, 1, 14);
      rect(ctx, "#5f6278", x + 5 + (h % 7), y + 8, 2, 1);
      if (h % 5 === 0) {
        for (const [dx, dy] of [[4, 3], [5, 4], [6, 4], [7, 5], [8, 7], [9, 7], [8, 4], [9, 3]]) {
          rect(ctx, "#434258", x + dx, y + dy, 1, 1);
        }
      }
      x += w;
    }
  }
  glow(ctx, OUTLINE, 0.22, 40, 70, 34, 18);
  glow(ctx, OUTLINE, 0.18, 40, 66, 22, 10);
  for (let i = 0; i < 26; i++) {
    const h = hash(i, 17);
    rect(ctx, "#3a3448", 18 + (h % 50), 62 + ((h >>> 8) % 24), 1, 1);
  }
}

/** Squares of short boards turned alternately, as in a woven parquet. */
function parquetFloor(ctx: Ctx, size: number, base: readonly [string, string], light: string, joint: string) {
  for (let row = 0, y = FLOOR_Y; y < HEIGHT; row++, y += size) {
    for (let col = 0, x = 0; x < WIDTH; col++, x += size) {
      const across = (col + row) % 2 === 0;
      const h = hash(col, row);
      rect(ctx, base[across ? 0 : 1], x, y, size, size);
      for (let k = 0; k < size; k += 4) {
        if (across) {
          rect(ctx, joint, x, y + k + 3, size, 1);
          rect(ctx, light, x + 1 + ((h >>> k) % 4), y + k, size - 6, 1);
        } else {
          rect(ctx, joint, x + k + 3, y, 1, size);
          rect(ctx, light, x + k, y + 1 + ((h >>> k) % 4), 1, size - 6);
        }
      }
      rect(ctx, joint, x, y, across ? 1 : size, across ? size : 1);
    }
  }
}

/** A checkerboard of glazed tiles with joints, a lit edge and small flecks. */
function tileFloor(ctx: Ctx, colors: readonly [string, string], light: readonly [string, string], joint: string) {
  for (let ty = 3; ty < INTERIOR_ROWS; ty++) {
    for (let tx = 0; tx < INTERIOR_COLS; tx++) {
      const k = (tx + ty) % 2;
      const x = tx * T;
      const y = ty * T;
      const h = hash(tx, ty);
      rect(ctx, colors[k], x, y, T, T);
      rect(ctx, light[k], x + 1, y + 1, T - 2, 1);
      rect(ctx, light[k], x + 1, y + 1, 1, T - 2);
      rect(ctx, joint, x, y + T - 1, T, 1);
      rect(ctx, joint, x + T - 1, y, 1, T);
      rect(ctx, light[k], x + 4 + (h % 8), y + 5 + ((h >>> 4) % 7), 2, 1);
      rect(ctx, joint, x + 3 + ((h >>> 8) % 9), y + 9 + ((h >>> 12) % 4), 1, 1);
    }
  }
}

/** Dark horizontal planks for the tarot tent (from room.js). */
function darkTimberFloor(ctx: Ctx) {
  for (let y = FLOOR_Y; y < HEIGHT - T; y += 10) {
    rect(ctx, Math.floor(y / 10) % 2 ? "#4a3029" : "#432b26", WALL_X, y, WALL_W, 10);
    rect(ctx, "#2e1c1b", WALL_X, y + 9, WALL_W, 1);
    for (let x = WALL_X + ((y * 7) % 50); x < WALL_X + WALL_W; x += 50) {
      rect(ctx, "#2e1c1b", x, y, 1, 9);
    }
  }
}

const FLOORS: Record<WalkInId, (ctx: Ctx) => void> = {
  inn: timberFloor,
  guild: flagstoneFloor,
  shop: (ctx) => parquetFloor(ctx, 16, ["#c28f55", "#b07e48"], "#deb272", "#8a5c36"),
  post: (ctx) => tileFloor(ctx, ["#8c99ad", "#d9d2bf"], ["#aab6c8", "#f1e7d0"], "#6b7489"),
  library: (ctx) => parquetFloor(ctx, 12, ["#5a3830", "#4a2c28"], "#74493a", "#2c1a20"),
  career: (ctx) => tileFloor(ctx, ["#e8dcc0", "#b96f50"], ["#f7eeda", "#d08a68"], "#8a6250"),
  "jai-house": darkTimberFloor,
};

// -------------------------------------------------------------------- rugs

/** A flat rug with a dark hem, bordered bands, fringes and a diamond. */
function rug(ctx: Ctx, x: number, y: number, w: number, h: number, field: string, trim: string, dark: string) {
  const layer = (color: string, inset: number) => rect(ctx, color, x + inset, y + inset, w - 2 * inset, h - 2 * inset);
  rect(ctx, SHADOW, x + 1, y + 2, w, h);
  layer(dark, 0);
  layer(trim, 1);
  layer(field, 3);
  layer(trim, 5);
  layer(field, 6);
  for (let px = x + 8; px < x + w - 8; px += 6) {
    rect(ctx, dark, px, y + 3, 2, 2);
    rect(ctx, dark, px, y + h - 5, 2, 2);
  }
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  const r = Math.min(8, Math.floor(h / 2) - 7);
  for (let dy = -r; dy <= r; dy++) {
    const half = (r - Math.abs(dy)) * 2 + 1;
    rect(ctx, trim, cx - half, cy + dy, half * 2, 1);
  }
  rect(ctx, dark, cx - 3, cy - 1, 6, 2);
  for (let py = y + 2; py < y + h - 1; py += 3) {
    rect(ctx, trim, x - 2, py, 2, 1);
    rect(ctx, trim, x + w, py, 2, 1);
  }
}

const RUGS: Record<WalkInId, (ctx: Ctx, room: Interior) => void> = {
  inn: (ctx) => rug(ctx, T + 2, 4 * T, 3 * T - 4, 2 * T, "#9a3a36", "#e0a02c", "#5e1f28"),
  guild: (ctx, room) => {
    // Worn leather mat in front of the counter.
    const x = room.counter.x * T + 2;
    const y = (room.counter.y + 1) * T + 1;
    rect(ctx, SHADOW, x + 1, y + 2, 44, 13);
    box(ctx, ["#7a5036", "#9a6c48", "#4e3024"], x, y, 44, 13);
    for (let px = x + 4; px < x + 40; px += 5) {
      rect(ctx, "#c49a6c", px, y + 3, 2, 1);
      rect(ctx, "#c49a6c", px, y + 9, 2, 1);
    }
    rect(ctx, "#9a6c48", x + 12, y + 5, 9, 2);
    rect(ctx, "#4e3024", x + 27, y + 6, 6, 1);
  },
  shop: (ctx) => {
    const x = 5 * T;
    const y = 7 * T;
    // Stepped corners: two overlapping blocks per layer.
    for (const [color, inset] of [["#e0a02c", 1], ["#6b4a8a", 3], ["#f6d46a", 6], ["#8a5ab0", 7]] as const) {
      rect(ctx, color, x + inset + 3, y + inset, 3 * T - 2 * inset - 6, 2 * T - 2 * inset);
      rect(ctx, color, x + inset, y + inset + 3, 3 * T - 2 * inset, 2 * T - 2 * inset - 6);
    }
    for (let dy = -6; dy <= 6; dy++) {
      const half = 6 - Math.abs(dy);
      rect(ctx, "#f6d46a", x + 24 - half * 2, y + 16 + dy, half * 4 + 1, 1);
    }
    rect(ctx, "#6b4a8a", x + 22, y + 15, 5, 3);
  },
  post: (ctx) => {
    const x = INTERIOR_EXIT.x * T;
    const y = 6 * T;
    rect(ctx, "#24365e", x, y, T, HEIGHT - y);
    rect(ctx, "#3f5f9f", x + 4, y, T - 8, HEIGHT - y);
    rect(ctx, "#e0a02c", x + 1, y, 1, HEIGHT - y);
    rect(ctx, "#e0a02c", x + T - 2, y, 1, HEIGHT - y);
    rect(ctx, "#e0a02c", x, y, T, 2);
    for (let cy = y + 9; cy < HEIGHT; cy += 12) {
      rect(ctx, "#f6d46a", x + 7, cy - 1, 2, 4);
      rect(ctx, "#f6d46a", x + 6, cy, 4, 2);
    }
  },
  library: (ctx) => rug(ctx, 4 * T + 2, 7 * T, 5 * T - 4, 3 * T, "#2f5a44", "#e0a02c", "#1e3a30"),
  career: () => {},
  "jai-house": (ctx) => {
    // Round navy star mat with gold border and crescent moon, plus cushion (from room.js).
    const cx = 104;
    const cy = 134;
    for (let y = -22; y <= 22; y += 1) {
      const w = Math.round(46 * Math.sqrt(1 - (y / 23) ** 2));
      rect(ctx, "#23264a", cx - w, cy + y, w * 2, 1);
      rect(ctx, "#c98a2b", cx - w, cy + y, 3, 1);
      rect(ctx, "#c98a2b", cx + w - 3, cy + y, 3, 1);
    }
    for (let y = -14; y <= 14; y += 1) {
      const w = Math.round(30 * Math.sqrt(1 - (y / 15) ** 2));
      rect(ctx, "#8a7bb0", cx - w, cy + y, 1, 1);
      rect(ctx, "#8a7bb0", cx + w - 1, cy + y, 1, 1);
    }
    for (const [sx, sy] of [[cx, cy - 11], [cx, cy + 11], [cx - 22, cy], [cx + 22, cy]] as const) {
      rect(ctx, "#f6d46a", sx - 1, sy, 3, 1);
      rect(ctx, "#f6d46a", sx, sy - 1, 1, 3);
    }
    for (let y = -5; y <= 5; y += 1) {
      for (let x = -5; x <= 5; x += 1) {
        if (x * x + y * y <= 26 && (x - 3) ** 2 + (y + 1) ** 2 > 17) {
          rect(ctx, "#f6d46a", cx + x, cy + y, 1, 1);
        }
      }
    }
    // Red cushion in front of the doorway.
    rect(ctx, "#7a1f26", 92, 158, 24, 8);
    rect(ctx, "#94303a", 94, 156, 20, 10);
    rect(ctx, "#f6d46a", 103, 160, 2, 2);
  },
};

// ------------------------------------------------------------------- walls

/** A window in a wooden frame: sky and glint by day, stars by night. */
function wallWindow(ctx: Ctx, x: number, y: number, w: number, h: number, night: boolean, arched: boolean) {
  const shape = (color: string, inset: number) => {
    if (!arched) return rect(ctx, color, x + inset, y + inset, w - 2 * inset, h - 2 * inset);
    rect(ctx, color, x + inset + 3, y + inset, w - 2 * inset - 6, 2);
    rect(ctx, color, x + inset + 1, y + inset + 2, w - 2 * inset - 2, 2);
    rect(ctx, color, x + inset, y + inset + 4, w - 2 * inset, h - 2 * inset - 4);
  };
  shape(OUTLINE, -1);
  shape("#b9835a", 0);
  shape("#472b2c", 1);
  shape(night ? "#1f2a55" : "#9fd0ee", 2);
  if (night) {
    for (const [dx, dy] of [[4, 6], [w - 6, 9], [5, h - 7]]) rect(ctx, "#fff4c8", x + dx, y + dy, 1, 1);
  } else {
    rect(ctx, "#cdeafa", x + 3, y + h - 9, w - 6, 6);
    for (let i = 0; i < 4; i++) rect(ctx, "#ffffff", x + 4 + i, y + 8 - i, 1, 2);
  }
  rect(ctx, "#6a4234", x + Math.floor(w / 2) - 1, y + 2, 2, h - 4);
  rect(ctx, "#6a4234", x + 2, y + Math.floor(h / 2), w - 4, 2);
  box(ctx, ["#8f5f40", "#d9a86c", "#472b2c"], x - 3, y + h - 1, w + 6, 4);
}

/** The pale patch of daylight a window throws on the floor. */
function lightPatch(ctx: Ctx, x: number, w: number) {
  ctx.globalAlpha = 0.14;
  for (let i = 0; i < 12; i++) rect(ctx, "#fff4c8", x + i, FLOOR_Y + 3 + i * 2, w, 2);
  ctx.globalAlpha = 1;
}

/** Top trim and skirting common to every wall face. */
function wallTrim(ctx: Ctx, trim: string, lit: string, skirting: string) {
  rect(ctx, trim, WALL_X, WALL_Y, WALL_W, 3);
  rect(ctx, lit, WALL_X, WALL_Y + 1, WALL_W, 1);
  rect(ctx, OUTLINE, WALL_X, WALL_Y + 3, WALL_W, 1);
  rect(ctx, skirting, WALL_X, FLOOR_Y - 5, WALL_W, 5);
  rect(ctx, lit, WALL_X, FLOOR_Y - 4, WALL_W, 1);
  rect(ctx, OUTLINE, WALL_X, FLOOR_Y - 1, WALL_W, 1);
}

function plaster(ctx: Ctx, body: string, fleck: string, y: number, h: number) {
  rect(ctx, body, WALL_X, y, WALL_W, h);
  for (let i = 0; i < 70; i++) {
    const n = hash(i, y);
    rect(ctx, fleck, WALL_X + (n % (WALL_W - 3)), y + ((n >>> 9) % h), 1 + (n % 2), 1);
  }
}

interface WallContext {
  art: TownArt;
  night: boolean;
}

function innWall(ctx: Ctx, { night }: WallContext) {
  plaster(ctx, "#e8d9b8", "#cdb893", WALL_Y, 2 * T);
  wallTrim(ctx, "#472b2c", "#8f5f40", "#6a4234");
  const timber = ["#6a4234", "#8f5f40", "#472b2c"] as const;
  // Diagonal braces.
  for (let i = 0; i < 22; i++) {
    rect(ctx, "#6a4234", 177 + Math.floor(i / 2), 42 - i, 4, 1);
    rect(ctx, "#472b2c", 180 + Math.floor(i / 2), 42 - i, 1, 1);
  }
  for (const x of [WALL_X, 78, 109, 187]) box(ctx, timber, x, WALL_Y + 3, 5, 2 * T - 8);
  wallWindow(ctx, 85, 21, 22, 19, night, false);
  // Shield over crossed swords.
  for (let i = 0; i < 17; i++) {
    rect(ctx, "#aab0c2", 64 + i, 22 + i, 2, 1);
    rect(ctx, "#aab0c2", 78 - i, 22 + i, 2, 1);
  }
  for (const x of [64, 76]) {
    rect(ctx, "#e0a02c", x, 35, 4, 2);
    rect(ctx, "#6a4234", x + 1, 37, 2, 3);
  }
  drawSprite(ctx, "shield", 67, 34);
}

/** Courses of dark brick. */
function brickWork(ctx: Ctx) {
  rect(ctx, "#4a2e34", WALL_X, WALL_Y, WALL_W, 2 * T);
  for (let row = 0; row < 5; row++) {
    const y = WALL_Y + 3 + row * 5;
    for (let i = 0, x = WALL_X - (row % 2) * 6; x < WALL_X + WALL_W; i++, x += 12) {
      const left = Math.max(x, WALL_X);
      const w = Math.min(x + 11, WALL_X + WALL_W) - left;
      if (w <= 0) continue;
      rect(ctx, ["#7a4440", "#6e3c3c", "#85504a"][hash(i, row) % 3], left, y, w, 4);
      rect(ctx, "#9a665a", left, y, w, 1);
    }
  }
}

function guildWall(ctx: Ctx, { art }: WallContext) {
  brickWork(ctx);
  wallTrim(ctx, "#434258", "#868aa0", "#5f6278");
  // Tool rack: hammer, tongs and saw on pegs.
  box(ctx, ["#8f5f40", "#b9835a", "#6a4234"], 66, 21, 44, 20);
  for (const x of [72, 86, 100]) rect(ctx, "#f6d46a", x, 23, 2, 2);
  rect(ctx, OUTLINE, 71, 25, 4, 13);
  rect(ctx, "#d9a86c", 72, 26, 2, 11);
  box(ctx, ["#868aa0", "#c4c8d6", "#434258"], 68, 24, 10, 5);
  for (let i = 0; i < 12; i++) {
    rect(ctx, OUTLINE, 83 + Math.floor(i / 3), 25 + i, 2, 1);
    rect(ctx, OUTLINE, 89 - Math.floor(i / 3), 25 + i, 2, 1);
  }
  rect(ctx, "#868aa0", 86, 30, 2, 2);
  box(ctx, ["#aab0c2", "#e4e8f0", "#5f6278"], 93, 29, 15, 6);
  for (let x = 94; x < 107; x += 2) rect(ctx, OUTLINE, x, 35, 1, 1);
  box(ctx, ["#b04a3e", "#d9786a", "#5e1f28"], 103, 26, 6, 9);
  // The guild's banner, one frame of the pack's flag.
  const flag = art.img.flag_banner;
  if (flag) {
    const w = Math.floor(flag.width / 6);
    ctx.drawImage(flag, 0, 0, w, flag.height, 113, 22, w, flag.height);
  }
  // Blueprints pinned over the workbench.
  for (const [x, y, w] of [[137, 20, 20], [159, 22, 16]]) {
    box(ctx, ["#3f5f9f", "#5a7ab8", "#24365e"], x, y, w, 14);
    rect(ctx, "#dff1f7", x + 3, y + 3, w - 9, 1);
    rect(ctx, "#dff1f7", x + 3, y + 3, 1, 8);
    rect(ctx, "#dff1f7", x + 3, y + 10, w - 9, 1);
    rect(ctx, "#dff1f7", x + w - 7, y + 3, 1, 8);
    rect(ctx, "#dff1f7", x + 6, y + 6, w - 13, 2);
    rect(ctx, "#dff1f7", x + w - 4, y + 5, 2, 1);
    rect(ctx, "#f6d46a", x + Math.floor(w / 2), y, 1, 2);
  }
}

function shopWall(ctx: Ctx) {
  plaster(ctx, "#3f7a72", "#4c8a80", WALL_Y, 2 * T);
  wallTrim(ctx, "#a8741c", "#f6d46a", "#6a4234");
  rect(ctx, "#8f5f40", WALL_X, 34, WALL_W, 9);
  rect(ctx, "#e0a02c", WALL_X, 33, WALL_W, 2);
  rect(ctx, "#f6d46a", WALL_X, 33, WALL_W, 1);
  for (let x = WALL_X + 2; x + 12 <= WALL_X + WALL_W; x += T) box(ctx, ["#8f5f40", "#b9835a", "#6a4234"], x, 36, 12, 7);
  // Hanging sign with a potion and a coin.
  for (const x of [90, 117]) {
    for (let y = 19; y < 24; y += 2) rect(ctx, "#f6d46a", x, y, 1, 1);
  }
  box(ctx, ["#6a4234", "#8f5f40", "#472b2c"], 85, 23, 38, 19);
  rect(ctx, "#e0a02c", 87, 25, 34, 1);
  rect(ctx, "#e0a02c", 87, 39, 34, 1);
  steppedEllipse(ctx, OUTLINE, 97, 34, 6, 6);
  steppedEllipse(ctx, "#8a5ab0", 97, 34, 5, 4);
  rect(ctx, "#f1e7d0", 95, 27, 4, 3);
  rect(ctx, "#d9a86c", 96, 26, 2, 2);
  rect(ctx, "#ffffff", 94, 32, 1, 2);
  steppedEllipse(ctx, OUTLINE, 112, 32, 7, 8);
  steppedEllipse(ctx, "#e0a02c", 112, 32, 6, 6);
  rect(ctx, "#f6d46a", 109, 28, 3, 2);
  rect(ctx, "#a8741c", 111, 29, 2, 6);
}

/** Abstract lands of the framed map, as [x, y, w, h] inside its sea. */
const LANDS: readonly (readonly [number, number, number, number])[] = [
  [3, 3, 9, 4], [5, 7, 5, 3], [7, 10, 3, 4], [18, 2, 8, 5], [21, 7, 5, 6], [30, 4, 9, 4], [33, 8, 4, 2], [36, 12, 4, 3],
];

function postWall(ctx: Ctx) {
  plaster(ctx, "#ece2c8", "#d6c8a8", WALL_Y, 2 * T);
  wallTrim(ctx, "#24365e", "#7fa6d9", "#1f2f52");
  rect(ctx, "#31507f", WALL_X, 32, WALL_W, 11);
  rect(ctx, "#e0a02c", WALL_X, 31, WALL_W, 1);
  for (let x = WALL_X + 7; x < WALL_X + WALL_W; x += 10) {
    rect(ctx, "#24365e", x, 33, 1, 10);
    rect(ctx, "#4a6c9c", x + 1, 33, 1, 10);
  }
  // Round clock.
  steppedEllipse(ctx, OUTLINE, 104, 30, 8, 10);
  steppedEllipse(ctx, "#e0a02c", 104, 30, 7, 8);
  steppedEllipse(ctx, "#f1e7d0", 104, 30, 5, 6);
  rect(ctx, OUTLINE, 103, 26, 1, 5);
  rect(ctx, OUTLINE, 104, 30, 3, 1);
  for (const [x, y] of [[104, 24], [104, 35], [100, 30], [108, 30]]) rect(ctx, "#8f5f40", x, y, 1, 1);
  // Framed world map with a dotted route.
  box(ctx, ["#a8741c", "#f6d46a", "#6a4234"], 114, 20, 45, 23);
  rect(ctx, "#8fbcd6", 116, 22, 41, 19);
  for (const [x, y, w, h] of LANDS) {
    rect(ctx, "#8a9a5c", 116 + x, 22 + y, w, h);
    rect(ctx, "#b5c07e", 116 + x, 22 + y, w, 1);
  }
  for (const [x, y] of [[8, 6], [11, 5], [14, 6], [17, 8], [20, 9], [24, 8], [27, 6], [30, 5], [33, 6]]) {
    rect(ctx, "#b04a3e", 116 + x, 22 + y, 2, 1);
  }
  rect(ctx, "#5e1f28", 150, 26, 3, 3);
}

function libraryWall(ctx: Ctx, { night }: WallContext) {
  plaster(ctx, "#2f4a3c", "#3a5848", WALL_Y, 2 * T);
  wallTrim(ctx, "#5e1f28", "#e0a02c", "#4a2430");
  for (let x = WALL_X + 2; x + 13 <= WALL_X + WALL_W; x += T) {
    box(ctx, ["#6e2c38", "#8f4250", "#4a1c28"], x, 22, 13, 20);
    rect(ctx, "#2f4a3c", x + 3, 25, 7, 14);
    rect(ctx, "#e0a02c", x + 3, 24, 7, 1);
    rect(ctx, "#a8741c", x + 3, 39, 7, 1);
  }
  wallWindow(ctx, 98, 20, 12, 23, night, true);
}

function careerWall(ctx: Ctx, { night }: WallContext) {
  plaster(ctx, "#f1e7d0", "#dccdae", WALL_Y, 2 * T);
  wallTrim(ctx, "#6a4234", "#b9835a", "#472b2c");
  for (let x = WALL_X; x < WALL_X + WALL_W; x += 6) {
    rect(ctx, hash(x, 5) % 2 === 0 ? "#8f5f40" : "#855638", x, 30, 6, 13);
    rect(ctx, "#b9835a", x, 30, 1, 13);
    rect(ctx, "#5a3628", x + 5, 30, 1, 13);
  }
  box(ctx, ["#b9835a", "#d9a86c", "#6a4234"], WALL_X, 29, WALL_W, 3);
  // Chalkboard menu: a drawn cup and lines of chalk.
  box(ctx, ["#8f5f40", "#d9a86c", "#472b2c"], 113, 19, 46, 24);
  rect(ctx, "#2c3a34", 115, 21, 42, 20);
  const chalk = "#e8ece4";
  rect(ctx, chalk, 119, 30, 10, 1);
  rect(ctx, chalk, 119, 30, 1, 6);
  rect(ctx, chalk, 128, 30, 1, 6);
  rect(ctx, chalk, 120, 36, 8, 1);
  rect(ctx, chalk, 129, 31, 2, 1);
  rect(ctx, chalk, 130, 32, 1, 2);
  rect(ctx, chalk, 118, 38, 12, 1);
  for (const x of [121, 125]) {
    rect(ctx, chalk, x, 27, 1, 2);
    rect(ctx, chalk, x + 1, 25, 1, 2);
    rect(ctx, chalk, x, 23, 1, 2);
  }
  for (let row = 0; row < 4; row++) {
    for (let x = 135, i = 0; x < 150; i++) {
      const w = 2 + (hash(i, row) % 4);
      rect(ctx, row === 0 ? "#f6d46a" : chalk, x, 24 + row * 4, w, 1);
      x += w + 2;
    }
    rect(ctx, "#e3a99c", 153, 24 + row * 4, 2, 1);
  }
  wallWindow(ctx, 164, 21, 24, 19, night, false);
}

function tarotWall(ctx: Ctx) {
  // Maroon cloth walls in folds with gold hem, white thread and hanging eye-in-star cloth (from room.js).
  for (let x = WALL_X; x < WALL_X + WALL_W; x += 1) {
    const k = x % 12;
    rect(ctx, k < 2 ? "#4b1219" : k < 7 ? "#7a1f26" : k < 10 ? "#671a22" : "#58151d", x, WALL_Y, 1, 2 * T);
  }
  rect(ctx, "#c98a2b", WALL_X, WALL_Y, WALL_W, 2);
  rect(ctx, "#2a0c12", WALL_X, FLOOR_Y - 2, WALL_W, 2);
  for (let x = WALL_X; x < WALL_X + WALL_W; x += 8) {
    rect(ctx, "#c98a2b", x, WALL_Y + 2, 7, 2);
    rect(ctx, "#c98a2b", x + 1, WALL_Y + 4, 5, 1);
    rect(ctx, "#f6d46a", x + 3, WALL_Y + 5, 1, 2);
  }
  // White draped thread with paper tags.
  for (let x = WALL_X + 4; x < WALL_X + WALL_W - 4; x += 1) {
    const y = WALL_Y + 11 + Math.round(5 * Math.abs(Math.sin(((x - WALL_X - 4) / (WALL_W - 8)) * Math.PI * 4)));
    rect(ctx, "#efe6d2", x, y, 1, 1);
    if ((x - WALL_X - 4) % 23 === 11) {
      rect(ctx, "#efe6d2", x - 1, y + 1, 3, 5);
      rect(ctx, "#b8322c", x, y + 2, 1, 2);
    }
  }
  // Hanging navy cloth with our own eye-in-star drawing.
  rect(ctx, "#1d2440", 86, WALL_Y, 36, 31);
  rect(ctx, "#e0a02c", 86, WALL_Y, 36, 1);
  rect(ctx, "#e0a02c", 86, WALL_Y + 30, 36, 1);
  rect(ctx, "#e0a02c", 86, WALL_Y, 1, 31);
  rect(ctx, "#e0a02c", 121, WALL_Y, 1, 31);
  for (let i = 0; i < 12; i += 1) {
    rect(ctx, "#e0a02c", 104 - i, WALL_Y + 15 - (11 - i), 1, 1);
    rect(ctx, "#e0a02c", 103 + i, WALL_Y + 4 + i, 1, 1);
    rect(ctx, "#e0a02c", 92 + i, WALL_Y + 15 + i, 1, 1);
    rect(ctx, "#e0a02c", 115 - i, WALL_Y + 15 + i, 1, 1);
  }
  rect(ctx, "#efe6d2", 98, WALL_Y + 14, 12, 3);
  rect(ctx, "#efe6d2", 100, WALL_Y + 12, 8, 7);
  rect(ctx, "#3f8f97", 102, WALL_Y + 12, 4, 7);
  rect(ctx, "#0b0d18", 103, WALL_Y + 14, 2, 3);
}

const WALLS: Record<WalkInId, (ctx: Ctx, w: WallContext) => void> = {
  inn: innWall,
  guild: guildWall,
  shop: shopWall,
  post: postWall,
  library: libraryWall,
  career: careerWall,
  "jai-house": tarotWall,
};

/** Where daylight falls per room: [x, width] below its window. */
const PATCHES: Record<WalkInId, readonly (readonly [number, number])[]> = {
  inn: [[85, 22]],
  guild: [],
  shop: [],
  post: [],
  library: [[96, 16]],
  career: [[164, 14]],
  "jai-house": [],
};

/** The dark tops of the walls around the room and the open doorway. */
function drawCaps(ctx: Ctx) {
  const cap = "#3a2a36";
  const edge = "#8a6e66";
  const south = HEIGHT - T;
  const door = INTERIOR_EXIT.x * T;
  rect(ctx, cap, 0, 0, WIDTH, T);
  rect(ctx, edge, T, T - 1, WALL_W, 1);
  rect(ctx, cap, 0, 0, T, HEIGHT);
  rect(ctx, cap, WIDTH - T, 0, T, HEIGHT);
  rect(ctx, cap, T, south, door - T, T);
  rect(ctx, cap, door + T, south, WIDTH - T - (door + T), T);
  rect(ctx, edge, T - 1, T, 1, HEIGHT - 2 * T);
  rect(ctx, edge, WIDTH - T, T, 1, HEIGHT - 2 * T);
  rect(ctx, edge, T - 1, south, door - T + 1, 1);
  rect(ctx, edge, door + T, south, WIDTH - T - (door + T) + 1, 1);
  // Seams in the stone of the caps.
  for (let y = 10; y < HEIGHT; y += 20) {
    rect(ctx, "#2a1c28", 1, y, T - 3, 1);
    rect(ctx, "#2a1c28", WIDTH - T + 2, y + 8, T - 3, 1);
  }
  for (let x = 24; x < WIDTH - T; x += 26) {
    rect(ctx, "#2a1c28", x, 2, 1, T - 5);
    if (x < door - 4 || x > door + T + 4) rect(ctx, "#2a1c28", x, south + 3, 1, T - 5);
  }
  // Door jambs, warm light and the doormat: the way out.
  for (const x of [door - 2, door + T]) box(ctx, ["#8f5f40", "#d9a86c", "#472b2c"], x, south, 4, T);
  rect(ctx, "rgba(246,212,106,0.25)", door + 2, south, T - 4, T);
  box(ctx, ["#8a6240", "#b59a6a", "#5a3a28"], door + 2, south + 2, T - 4, 11);
  for (let y = south + 5; y < south + 11; y += 2) rect(ctx, "#b59a6a", door + 4, y, T - 8, 1);
  rect(ctx, "rgba(246,212,106,0.25)", door + 3, south + 3, T - 6, T - 6);
}

export function prerenderInterior(room: Interior, art: TownArt, night: boolean): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = WIDTH;
  c.height = HEIGHT;
  // Drawn once and kept: CPU-backed so a GPU context loss cannot blank it (as in prerenderGround).
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return c;
  ctx.imageSmoothingEnabled = false;
  FLOORS[room.id](ctx);
  RUGS[room.id](ctx, room);
  WALLS[room.id](ctx, { art, night });
  rect(ctx, SHADOW, WALL_X, FLOOR_Y, WALL_W, 3);
  if (!night) for (const [x, w] of PATCHES[room.id]) lightPatch(ctx, x, w);
  drawCaps(ctx);
  return c;
}

// ------------------------------------------------------------------- scene

/** Pendant lamps of the coffee shop, x of each cord; none hangs over Jai. */
const PENDANTS: readonly number[] = [46, 119, 141];

function drawPendants(ctx: Ctx) {
  for (const x of PENDANTS) {
    rect(ctx, OUTLINE, x, T, 1, 22);
    box(ctx, ["#b04a3e", "#d9786a", "#5e1f28"], x - 2, 37, 5, 4);
    box(ctx, ["#b04a3e", "#d9786a", "#5e1f28"], x - 4, 40, 9, 5);
    rect(ctx, "#fff4c8", x - 1, 45, 3, 2);
    glow(ctx, "#f6d46a", 0.1, x, 48, 10, 8);
  }
}

/** Run `draw` clipped to the room's inside, so light never spills over the wall caps or the dark outside. */
function insideRoom(ctx: Ctx, draw: () => void) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(T, T, WALL_W, HEIGHT - 2 * T);
  ctx.clip();
  draw();
  ctx.restore();
}

/** Props that draw their own glow. All stand clear of the south wall, so clipping them cuts no shadow. */
const GLOWING_PROPS: ReadonlySet<string> = new Set(["hearth", "forge", "lamp", "display", "candles", "crystal", "incense"]);

/** Warm light around the fires and lamps; it flickers unless motion is reduced. */
function drawLights(ctx: Ctx, room: Interior, clock: number, reduced: boolean) {
  const flicker = reduced ? 1 : 0.9 + Math.sin(clock * 7) * 0.1;
  for (const p of room.props) {
    if (p.kind !== "hearth" && p.kind !== "forge" && p.kind !== "lamp" && p.kind !== "candles") continue;
    const cx = p.x * T + (p.w * T) / 2;
    const cy = (p.y + 1) * T - (p.kind === "lamp" ? 30 : p.kind === "candles" ? 26 : 8);
    for (const [rx, ry] of [[36, 26], [24, 18]]) glow(ctx, "#f6b45a", 0.06 * flicker, cx, cy, rx, ry);
  }
  if (room.id !== "career") return;
  for (const x of PENDANTS) glow(ctx, "#f6d46a", 0.05, x, 5 * T, 18, 14);
}

/** Where the "!" stands over a game's object when its room does not say. */
const GAME_MARK_TOP = 24;

/**
 * The quest board's "!" on what starts the mini-game, and nowhere else (Owner,
 * 2026-12-24: "เปลี่ยนประกายแสงเป็นเครื่องหมายตกใจเหมือนบอร์ดเควสแทน"); steady with reduced motion.
 */
function drawGameMark(ctx: Ctx, room: Interior, clock: number, reduced: boolean) {
  if (!room.game) return;
  const { x, y, w, top = GAME_MARK_TOP, dx = 0 } = room.game;
  questMark(ctx, (x + w / 2) * T + dx, (y + 1) * T - top, clock, reduced, true);
}

/** A character standing at tile position (x, y), with a soft shadow. */
function drawCharacter(
  ctx: Ctx,
  art: TownArt,
  a: InteriorFrame["hero"],
  clock: number,
  reduced: boolean,
) {
  const wx = Math.round(a.x * T);
  const wy = Math.round(a.y * T);
  const fr = spriteFrame(a.sprite, a.facing, a.moving, a.walkClock);
  const im = art.img[fr.image];
  rect(ctx, "rgba(28,18,34,0.3)", wx + 4, wy + 13, 8, 2);
  // As big as in the town (Owner, 2026-12-26), from the feet up.
  const k = figureScale(a.sprite);
  ctx.save();
  ctx.translate(wx + T / 2, wy + T);
  ctx.scale(k, k);
  if (im) ctx.drawImage(im, fr.sx, fr.sy, fr.sw, fr.sh, fr.dx - T / 2, fr.dy - T, fr.sw, fr.sh);
  drawMugSteam(ctx, art, fr, fr.dx - T / 2, fr.dy - T, clock, reduced);
  ctx.restore();
}

/** A name tag in font pixels, its bottom centre `lift` font px above world point (wx, wy). */
function drawLabel(ctx: Ctx, family: string, unit: number, wx: number, wy: number, text: string, style: "name" | "notice", lift = 0) {
  const t = ctx.getTransform();
  const dx = Math.round(t.a * wx + t.c * wy + t.e);
  const dy = Math.round(t.b * wx + t.d * wy + t.f);
  ctx.save();
  ctx.setTransform(unit, 0, 0, unit, dx, dy);
  drawNameTag(ctx, family, 0, -lift, text, style);
  ctx.restore();
}

/** Height of a name tag in font px, plus a 1 px gap. */
const TAG_STEP = 16;

export function drawInterior(ctx: Ctx, room: Interior, f: InteriorFrame): void {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(f.background, 0, 0);

  const host = { ...room.host, facing: f.hostFacing, moving: false, walkClock: 0, sprite: f.hostSprite };
  // Sorted by the world y of each thing's base, so nearer things cover farther ones.
  const drawables = [
    ...room.props.map((p) => {
      const draw = () => {
        drawInteriorProp(ctx, f.art, p, f.clock, f.reduced);
        if (p.kind === "reading") drawTableOrders(ctx, room, f.clock, f.reduced);
      };
      // The crystal stands on the counter, so it sorts just in front of it.
      return { base: (p.y + 1) * T + (p.kind === "crystal" ? 1 : 0), draw: GLOWING_PROPS.has(p.kind) ? () => insideRoom(ctx, draw) : draw };
    }),
    {
      base: (room.counter.y + 1) * T,
      draw: () => {
        drawCounter(ctx, room, f.clock, f.reduced);
        if (room.id === "career") drawEspressoSteam(ctx, room, f.clock, f.reduced);
      },
    },
    { base: (host.y + 1) * T, draw: () => drawCharacter(ctx, f.art, host, f.clock, f.reduced) },
    { base: (f.hero.y + 1) * T, draw: () => drawCharacter(ctx, f.art, f.hero, f.clock, f.reduced) },
  ];
  drawables.sort((a, b) => a.base - b.base);
  for (const d of drawables) d.draw();

  if (room.id === "career") drawPendants(ctx);
  if (room.id === "jai-house") {
    applyTarotLight(ctx, f.clock, f.reduced, { x: f.hero.x * T + T / 2, y: f.hero.y * T + T / 2 });
  } else {
    insideRoom(ctx, () => drawLights(ctx, room, f.clock, f.reduced));
  }
  drawGameMark(ctx, room, f.clock, f.reduced);

  const family = f.labelFont;
  if (!family) return;
  const hostX = host.x * T + T / 2;
  const hostTop = host.y * T - 4;
  drawLabel(ctx, family, f.labelUnit, hostX, hostTop, f.hostName, "name");
  drawLabel(ctx, family, f.labelUnit, INTERIOR_EXIT.x * T + T / 2, INTERIOR_EXIT.y * T - 1, f.exitLabel, "name");
  if (f.nearHost) drawLabel(ctx, family, f.labelUnit, hostX, hostTop, f.talkHint, "notice", TAG_STEP);
  // Over its object and its "!", one tag step up so it never covers Jai's name.
  if (f.nearGame && room.game) {
    const { x, y, w, top = GAME_MARK_TOP } = room.game;
    drawLabel(ctx, family, f.labelUnit, (x + w / 2) * T, Math.min((y - 1) * T, (y + 1) * T - top - 5), f.playHint, "notice", TAG_STEP);
  }
}
