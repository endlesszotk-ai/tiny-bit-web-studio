/**
 * The guild's screen forge, drawn in code: a page of five blocks inside a
 * screen whose right side Jai pushes in, and the hero with the hammer at the
 * end of the block to hit. No text on the canvas: faces, marks and shapes say it.
 */
import { spriteFrame, jaiOutfitSprite, type SpriteSet } from "../../townCast.ts";
import type { Dir8 } from "../../freeMove.ts";
import type { TownArt } from "../../townArt.ts";
import { clamp, ease } from "../kit.ts";
import { BRASS, CREAM, DARK_OAK, OAK, OUTLINE, RED, STEEL, STONE, box, glow, rect, sparkle, steppedEllipse, type Ctx, type Tones } from "../kitArt.ts";
import { digits } from "../pixelDigits.ts";
import { fitScale, type Size, type StageRect } from "../shell.ts";
import {
  HEARTS,
  ROWS,
  ROW_COUNT,
  WALL_START,
  catOn,
  fitOf,
  hitsLeft,
  lineOf,
  popupOn,
  screenOf,
  wallAt,
  widthOf,
  type Fit,
  type FitState,
  type RowId,
} from "./logic.ts";

/** Stage pixels per column. */
export const COL = 10;

export interface FitLayout {
  w: number;
  h: number;
  /** Left edge and top of the page. */
  x: number;
  y: number;
  rowH: number;
}

/** For a phone held upright, tallest first. */
const UPRIGHT: readonly FitLayout[] = [
  { w: 186, h: 276, x: 14, y: 20, rowH: 44 },
  { w: 186, h: 236, x: 14, y: 20, rowH: 36 },
  { w: 186, h: 200, x: 14, y: 20, rowH: 30 },
];
/** For a phone on its side, and a whole workshop for a desk. */
const SIDEWAYS: readonly FitLayout[] = [
  { w: 320, h: 160, x: 92, y: 18, rowH: 22 },
  { w: 220, h: 160, x: 34, y: 18, rowH: 22 },
  { w: 180, h: 150, x: 14, y: 16, rowH: 22 },
];

/** The picture that comes out largest in this window, the first one when they tie. */
export const layoutFor = (view: Size, dpr: number): FitLayout => largest(view, dpr, view.h < 620 ? 264 : 288);
/** The same over the result card, which needs more of the window; less on a wide one, where the card is packed closer. */
export const resultLayoutFor = (view: Size, dpr: number): FitLayout => largest(view, dpr, view.w > view.h ? 312 : 430);

function largest(view: Size, dpr: number, below: number): FitLayout {
  const low = view.h <= 480 && view.w > view.h;
  // What the bar and the panel leave (GameShell.module.css); `below` is their height together.
  const room = low ? { w: view.w - Math.min(380, view.w / 2) - 8, h: view.h - 60 } : { w: view.w - 16, h: view.h - below };
  const all = view.h >= view.w ? UPRIGHT : SIDEWAYS;
  const tooTall = (l: FitLayout) => (l.h * fitScale(room, l, dpr)) / dpr > room.h;
  return all.reduce((a, b) => (tooTall(a) || fitScale(room, b, dpr) > fitScale(room, a, dpr) ? b : a));
}

/** Where Jai points while he shows how to play: a row, or one of these. */
export type FitTarget = number | "wall" | "line" | "popup" | "hearts";

export function targetRect(L: FitLayout, state: FitState, target: FitTarget): StageRect {
  if (typeof target === "number") {
    return { x: L.x - 2, y: L.y + target * L.rowH, w: widthOf(target, state.shapes[target]) * COL + 4, h: L.rowH - 2 };
  }
  // The middle of what runs from top to bottom, so the arrow has room above it.
  const middle = { y: L.y + L.rowH, h: L.rowH * 3 };
  if (target === "wall") return { x: L.x + Math.round(wallAt(state) * COL) - 3, w: 15, ...middle };
  if (target === "line") return { x: L.x + lineOf(state) * COL - 4, w: 10, ...middle };
  if (target === "hearts") return { x: L.x - 5, y: 0, w: HEARTS * 12 + 2, h: 12 };
  return { x: L.x + 4, y: L.y + (screenOf(state).popup?.row ?? 0) * L.rowH, w: 98, h: L.rowH * 2 - 2 };
}

/** When things last happened, on the game's clock. */
export interface FitFx {
  /** Per row: when its width last changed, from what, and whether a hammer did it. */
  rows: { at: number; from: number; hit: boolean }[];
  hitAt: number;
  hitX: number;
  hitRow: number;
  popHitAt: number;
  popOffAt: number;
  popOffRow: number;
  catAt: number;
  screenAt: number;
  turned: boolean;
  flipAt: number;
  landAt: number;
  moveAt: number;
  moveFrom: number;
}

export const newFx = (): FitFx => ({
  rows: ROWS.map(() => ({ at: -9, from: 0, hit: false })),
  hitAt: -9,
  hitX: 0,
  hitRow: 0,
  popHitAt: -9,
  popOffAt: -9,
  popOffRow: 0,
  catAt: -9,
  screenAt: -9,
  turned: false,
  flipAt: -9,
  landAt: -9,
  moveAt: -9,
  moveFrom: 0,
});

const GREEN_DARK = "#3f6b3a";
const INK = "#3a3040";
const HATCH = "#d9786a";
const PAGE_DARK = "#2a2336";
const PAGE_LIT = "#4a4060";
const BLUE = "#4f77c4";
const TERRACOTTA: Tones = ["#b04a3e", "#d9786a", "#7a2c30"];
const MENU: Tones = ["#4f63a8", "#9db0ea", "#2c3a72"];

const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// ------------------------------------------------------------------ workshop

function workshop(ctx: Ctx, L: FitLayout, clock: number, reduced: boolean) {
  const floorY = L.h - 20;
  rect(ctx, "#38303f", 0, 0, L.w, floorY);
  for (let row = 0, y = 0; y < floorY; row += 1, y += 10) {
    rect(ctx, "#2b2432", 0, y + 9, L.w, 1);
    for (let x = row % 2 ? -12 : 0, i = 0; x < L.w; x += 24, i += 1) {
      rect(ctx, "#2b2432", x + 23, y, 1, 10);
      if (noise(row * 31 + i) > 0.7) rect(ctx, "#443b4d", x + 2, y + 1, 20, 1);
    }
  }
  rect(ctx, OUTLINE, 0, floorY - 1, L.w, 1);
  for (let row = 0, y = floorY; y < L.h; row += 1, y += 7) {
    rect(ctx, row % 2 ? "#6a4234" : "#754a39", 0, y, L.w, 7);
    rect(ctx, "#8f5f40", 0, y, L.w, 1);
    for (let x = row * 17; x < L.w; x += 46) rect(ctx, "#472b2c", x, y, 1, 7);
  }
  if (L.w < 300) return;
  // A desk has room for the forge itself and a rack of tools.
  const fx = 14;
  box(ctx, STONE, fx, floorY - 56, 52, 60);
  box(ctx, STONE, fx + 10, 0, 32, floorY - 54);
  box(ctx, STONE, fx - 4, floorY - 60, 60, 8);
  for (let y = 6; y < floorY - 62; y += 8) {
    rect(ctx, STONE[2], fx + 11, y, 30, 1);
    rect(ctx, STONE[2], fx + 18 + ((y * 5) % 16), y - 7, 1, 7);
  }
  for (const [dx, dy, w] of [[3, -48, 12], [36, -46, 11], [2, -24, 5], [45, -16, 5], [44, -34, 6]]) rect(ctx, STONE[2], fx + dx, floorY + dy, w, 1);
  rect(ctx, OUTLINE, fx + 8, floorY - 38, 36, 36);
  const flick = reduced ? 0 : Math.floor(clock * 8) % 3;
  glow(ctx, "#f6a94a", 0.18, fx + 26, floorY - 14, 40 + flick, 28);
  for (let i = 0; i < 6; i += 1) {
    const hgt = 10 + noise(i + flick * 7) * 14;
    rect(ctx, "#d9573a", fx + 11 + i * 5, floorY - 4 - hgt, 5, hgt);
    rect(ctx, "#f6a94a", fx + 12 + i * 5, floorY - 4 - hgt * 0.6, 3, hgt * 0.6);
  }
  rect(ctx, "#5e2f30", fx + 9, floorY - 5, 34, 3);
  const rx = 276;
  box(ctx, DARK_OAK, rx, 34, 36, 5);
  for (const [i, len] of [18, 24, 15].entries()) {
    rect(ctx, OUTLINE, rx + 5 + i * 11, 39, 4, len);
    rect(ctx, OAK[1], rx + 6 + i * 11, 39, 2, len - 1);
    box(ctx, STEEL, rx + 1 + i * 11, 37 + len, 11, 6);
  }
}

// ------------------------------------------------------------------ the page

const bars = (ctx: Ctx, color: string, x: number, y: number, w: number, lines: number, step: number, h: number, last = 0.7) => {
  for (let i = 0; i < lines; i += 1) rect(ctx, color, x, y + i * step, Math.max(2, Math.round(i === lines - 1 && lines > 1 ? w * last : w)), h);
};

/** Two eyes: worried at the wall, happy when it fits, crossed when crushed. */
function face(ctx: Ctx, x: number, y: number, mood: Fit | "crushed", clock: number, reduced: boolean) {
  const blink = !reduced && (clock + x * 0.13 + y * 0.31) % 3.1 < 0.12;
  for (const ex of [x, x + 5]) {
    if (mood === "crushed") {
      for (const [dx, dy] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]]) rect(ctx, INK, ex + dx, y + dy, 1, 1);
    } else if (mood === "exact") {
      rect(ctx, INK, ex, y + 1, 1, 1);
      rect(ctx, INK, ex + 1, y, 1, 1);
      rect(ctx, INK, ex + 2, y + 1, 1, 1);
    } else if (blink || mood === "small") {
      rect(ctx, INK, ex, y + 1, 3, 1);
    } else {
      rect(ctx, "#ffffff", ex, y, 3, 3);
      rect(ctx, INK, ex + 1, y, 2, 3);
    }
  }
  if (mood === "over") rect(ctx, INK, x + 3, y + 5, 2, 2);
  else if (mood === "exact") {
    rect(ctx, INK, x + 2, y + 3, 1, 1);
    rect(ctx, INK, x + 3, y + 4, 2, 1);
    rect(ctx, INK, x + 5, y + 3, 1, 1);
  } else rect(ctx, INK, x + 2, y + 4, 4, 1);
}

/** What each block shows at each of its shapes: the real fix, not only a smaller box. */
function content(ctx: Ctx, id: RowId, shape: number, x: number, y: number, w: number, h: number) {
  const top = y + 3;
  const inner = h - 6;
  if (id === "menu") {
    if (shape === 2) {
      for (let i = 0; i < 3; i += 1) rect(ctx, CREAM[1], x, y + Math.round(h / 2) - 5 + i * 4, Math.min(12, w), 2);
      return;
    }
    const lines = shape === 0 ? 1 : 2;
    const each = Math.floor(w / (shape === 0 ? 5 : 3));
    for (let i = 0; i < (shape === 0 ? 5 : 6); i += 1) {
      const line = shape === 0 ? 0 : Math.floor(i / 3);
      const col = shape === 0 ? i : i % 3;
      rect(ctx, i === 0 ? BRASS[1] : CREAM[1], x + col * each, y + Math.round((h * (line + 1)) / (lines + 1)) - 1, each - 4, 2);
    }
  } else if (id === "heading") {
    const lines = shape + 1;
    const step = Math.max(4, Math.floor((inner + 1) / lines));
    bars(ctx, INK, x, top + Math.max(0, Math.floor((inner - step * lines) / 2)) + 1, w, lines, step, Math.min(3, step - 1), 0.6);
  } else if (id === "image") {
    rect(ctx, "#8fb8e8", x, top, w, inner);
    const hill = Math.round(inner * 0.45);
    rect(ctx, "#f6d46a", x + w - 8, top + 2, 4, 4);
    for (let i = 0; i < w; i += 1) {
      const p = i / w;
      const up = Math.round(hill * (0.45 + 0.55 * Math.abs(Math.sin(p * 5.2 + 0.6))));
      rect(ctx, "#5c7a52", x + i, top + inner - up, 1, up);
    }
    rect(ctx, "#a6d68c", x, top + inner - 2, w, 2);
  } else if (id === "cards") {
    const cols = 3 - shape;
    const rows = shape === 0 ? 1 : shape === 1 ? 2 : 3;
    const cw = Math.floor((w - (cols - 1) * 3) / cols);
    const ch = Math.floor((inner - (rows - 1) * 2) / rows);
    for (let i = 0; i < 3; i += 1) {
      const cx = x + (i % cols) * (cw + 3);
      const cy = top + Math.floor(i / cols) * (ch + 2);
      rect(ctx, [BLUE, "#758c69", "#c98b45"][i], cx, cy, cw, ch);
      if (ch > 5) rect(ctx, CREAM[1], cx + 2, cy + ch - 3, cw - 4, 1);
    }
  } else {
    const mid = y + Math.round(h / 2) - 1;
    rect(ctx, CREAM[1], x + 1, mid, Math.max(4, w - 10), 3);
    if (w > 12) for (let i = 0; i < 3; i += 1) rect(ctx, CREAM[1], x + w - 5 + i, mid - 1 + i, 1, 5 - 2 * i);
  }
}

const SKIN: Record<RowId, Tones> = {
  menu: MENU,
  heading: CREAM,
  image: STEEL,
  cards: ["#d9cdb4", "#f1e7d0", "#a89878"],
  button: TERRACOTTA,
};

/** A block taller as it gets narrower: what it holds has to go somewhere. */
const blockHeight = (L: FitLayout, row: number, shape: number): number => {
  const most = L.rowH - 3;
  const least = Math.round(L.rowH * 0.62);
  return Math.round(least + ((most - least) * shape) / (ROWS[row].widths.length - 1));
};

interface BlockLook {
  /** Width drawn, px. */
  w: number;
  squash: number;
}

function blockLook(state: FitState, fx: FitFx, row: number, clock: number, reduced: boolean): BlockLook {
  const target = widthOf(row, state.shapes[row]) * COL;
  const anim = fx.rows[row];
  const age = clock - anim.at;
  if (reduced || age > 0.26) return { w: target, squash: 0 };
  // Out past the new width and back, like struck metal.
  const p = clamp(age / 0.26, 0, 1);
  const bounce = Math.exp(-7 * p) * Math.cos(p * 13);
  return { w: Math.max(12, target + (anim.from * COL - target) * bounce), squash: Math.max(0, 1 - age / 0.12) };
}

function drawBlock(ctx: Ctx, L: FitLayout, state: FitState, fx: FitFx, row: number, clock: number, reduced: boolean) {
  const { id } = ROWS[row];
  const shape = state.shapes[row];
  const lineX = L.x + lineOf(state) * COL;
  const wallX = L.x + Math.round(wallAt(state) * COL);
  const fit = fitOf(row, shape, lineOf(state));
  const landed = state.fits !== null;
  const crushed = landed && state.fits![row] === "over";
  const look = blockLook(state, fx, row, clock, reduced);
  const middle = L.y + row * L.rowH + L.rowH / 2;
  let h = blockHeight(L, row, shape) - Math.round(look.squash * 4);
  let w = Math.round(look.w);
  let x = L.x;
  // The wall already leans on it: it trembles, but a hit can still save it.
  const pressed = state.phase === "run" && L.x + w > wallX;
  if (L.x + w > wallX) w = Math.max(10, wallX - L.x);
  if (pressed && !reduced) x += Math.floor(clock * 30) % 2;
  if (crushed) h = Math.min(L.rowH + 2, h + 5);
  const y = Math.round(middle - h / 2);
  const tones = SKIN[id];

  rect(ctx, "rgba(28,18,34,0.35)", x + 2, y + h, w, 2);
  box(ctx, tones, x, y, w, h);
  const plate = 13;
  rect(ctx, id === "menu" || id === "button" ? tones[1] : id === "image" ? tones[0] : tones[2], x + 1, y + 1, plate, h - 2);
  rect(ctx, OUTLINE, x + plate + 1, y + 1, 1, h - 2);
  const room = w - plate - 6;
  if (room > 3) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + plate + 2, y + 1, w - plate - 3, h - 2);
    ctx.clip();
    // Pressed or crushed, the content folds; it does not shrink.
    content(ctx, id, shape, x + plate + 4, y, pressed || crushed ? widthOf(row, shape) * COL - plate - 6 : room, h);
    if (crushed) {
      for (let i = 0; i < w; i += 6) {
        rect(ctx, "rgba(28,18,34,0.45)", x + plate + 2 + i, y, 2, h);
        rect(ctx, "rgba(255,248,234,0.5)", x + plate + 4 + i, y, 1, h);
      }
    }
    ctx.restore();
  }
  face(ctx, x + 3, y + Math.round(h / 2) - 3, crushed ? "crushed" : fit, clock, reduced);
  if (crushed) {
    // The folds stick out at both ends.
    for (let i = 0; i < h; i += 4) rect(ctx, tones[1], x + w - 3 + (i % 8 === 0 ? 2 : 0), y + i, 2, 3);
    return;
  }
  if (fit === "over" && !landed) {
    // What sticks out of the screen: hatched and edged, so it reads without colour.
    const from = Math.max(x + plate + 2, lineX);
    for (let i = from; i < x + w - 1; i += 1) {
      for (let j = (i * 3) % 5; j < h - 2; j += 5) rect(ctx, HATCH, i, y + 1 + j, 1, 2);
    }
    if (x + w > from) {
      rect(ctx, HATCH, from, y, x + w - from, 1);
      rect(ctx, HATCH, from, y + h - 1, x + w - from, 1);
      rect(ctx, HATCH, x + w - 1, y, 1, h);
    }
  }
}

/** The mark beside a row: hits to go, a tick, too small, or crushed. */
function mark(ctx: Ctx, L: FitLayout, row: number, fit: Fit | "crushed", left: number, pop: number) {
  const x = L.x - 12;
  const y = L.y + row * L.rowH + Math.round(L.rowH / 2) - 5 - pop;
  if (fit === "exact") {
    rect(ctx, OUTLINE, x, y, 10, 10);
    rect(ctx, GREEN_DARK, x + 1, y + 1, 8, 8);
    for (const [dx, dy] of [[2, 4], [3, 5], [4, 6], [5, 5], [6, 4], [7, 3]]) rect(ctx, "#eafbe0", x + dx, y + dy, 1, 2);
  } else if (fit === "small") {
    rect(ctx, OUTLINE, x, y, 10, 10);
    rect(ctx, "#6b4a12", x + 1, y + 1, 8, 8);
    // Two arrows pushing outwards: too narrow.
    for (const [dx, dy, w, h] of [[2, 4, 6, 1], [3, 3, 1, 3], [6, 3, 1, 3]]) rect(ctx, "#ffe9a8", x + dx, y + dy, w, h);
  } else if (fit === "over") {
    // How many hits it still needs; the last one turns the number into the tick.
    rect(ctx, OUTLINE, x, y - 2, 10, 14);
    digits(ctx, "#ffe08a", String(left), x + 5, y, 2);
  } else if (fit === "crushed") {
    rect(ctx, OUTLINE, x, y, 10, 10);
    rect(ctx, "#7a2c30", x + 1, y + 1, 8, 8);
    for (let i = 0; i < 6; i += 1) {
      rect(ctx, "#ffe0d8", x + 2 + i, y + 2 + i, 1, 1);
      rect(ctx, "#ffe0d8", x + 7 - i, y + 2 + i, 1, 1);
    }
  }
}

// ------------------------------------------------------------------ actors

function actor(ctx: Ctx, art: TownArt, sprite: SpriteSet, facing: Dir8, moving: boolean, clock: number, x: number, y: number) {
  const f = spriteFrame(sprite, facing, moving, clock);
  const image = art.img[f.image];
  if (image) ctx.drawImage(image, f.sx, f.sy, f.sw, f.sh, Math.round(x) + f.dx, Math.round(y) + f.dy, f.sw, f.sh);
}

/** The hammer at three moments: over the shoulder, on the block, and bouncing off. */
function hammer(ctx: Ctx, x: number, y: number, age: number, reduced: boolean) {
  const raised = age > 0.16;
  if (raised) {
    const swing = !reduced && age < 0.24 ? 2 : 0;
    for (let i = 0; i < 8; i += 1) rect(ctx, i % 7 ? OAK[1] : OUTLINE, x + 8 + i, y + 5 - i + swing, 2, 3);
    box(ctx, STEEL, x + 10, y - 13 + swing, 11, 12);
    rect(ctx, BRASS[0], x + 11, y - 9 + swing, 9, 3);
    return;
  }
  const lift = age < 0.07 ? 0 : 3;
  rect(ctx, OUTLINE, x - 3, y + 1 - lift, 13, 4);
  rect(ctx, OAK[1], x - 2, y + 2 - lift, 11, 2);
  box(ctx, STEEL, x - 11, y - 4 - lift, 9, 14);
  rect(ctx, BRASS[0], x - 10, y + 1 - lift, 7, 3);
}

/** Jai's wall: the side of a screen, riveted, on small wheels. */
function wall(ctx: Ctx, L: FitLayout, x: number, gold: boolean) {
  const top = L.y - 12;
  const bottom = L.h - 14;
  const tones = gold ? BRASS : STEEL;
  box(ctx, tones, x, top, 9, bottom - top);
  rect(ctx, tones[2], x + 5, top + 2, 2, bottom - top - 4);
  for (let y = top + 6; y < bottom - 6; y += 14) {
    rect(ctx, OUTLINE, x + 2, y, 3, 3);
    rect(ctx, tones[1], x + 2, y, 2, 2);
  }
  for (const y of [top + 18, bottom - 30]) box(ctx, DARK_OAK, x + 8, y, 6, 5);
  steppedEllipse(ctx, OUTLINE, x + 4, bottom + 1, 5, 4);
  steppedEllipse(ctx, STONE[1], x + 4, bottom + 1, 3, 2);
}

const HEART = [
  [1, 0, 2, 1],
  [5, 0, 2, 1],
  [0, 1, 8, 3],
  [1, 4, 6, 1],
  [2, 5, 4, 1],
  [3, 6, 2, 1],
] as const;

function hearts(ctx: Ctx, L: FitLayout, count: number, lostAge: number) {
  for (let i = 0; i < HEARTS; i += 1) {
    const x = L.x + i * 12 - 2;
    const y = 2 - (i === count && lostAge < 0.3 ? 1 : 0);
    rect(ctx, OUTLINE, x - 1, y - 1, 10, 9);
    for (const [dx, dy, w, h] of HEART) rect(ctx, i < count ? "#e0574a" : "#5b5266", x + dx, y + dy, w, h);
    if (i < count) rect(ctx, "#ffd0c8", x + 1, y + 1, 2, 1);
  }
}

// ------------------------------------------------------------------ all of it

export interface FitScene {
  art: TownArt;
  hero: SpriteSet;
}

export function drawFit(ctx: Ctx, L: FitLayout, state: FitState, fx: FitFx, { art, hero }: FitScene, clock: number, reduced: boolean) {
  const landAge = clock - fx.landAt;
  const landed = state.phase === "land" || state.phase === "result";
  const crushedAny = state.fits?.includes("over") ?? false;
  const clean = state.fits?.every((f) => f === "exact") ?? false;
  const lost = landed && state.hearts === 0;
  const perfect = state.result?.perfect === true;
  workshop(ctx, L, clock, reduced);

  ctx.save();
  if (!reduced && landed && landAge < 0.3) {
    const s = Math.round((crushedAny ? 4 : 2) * (1 - landAge / 0.3));
    ctx.translate(Math.floor(clock * 40) % 2 ? s : -s, 0);
  } else if (!reduced && clock - fx.hitAt < 0.06) {
    ctx.translate(-1, 0);
  }

  const line = lineOf(state);
  const lineX = L.x + line * COL;
  let wallX = L.x + Math.round(wallAt(state) * COL);
  // A new, wider screen: the wall flies back out.
  const back = clock - fx.screenAt;
  if (state.phase === "run" && state.t < 0 && fx.turned) wallX = L.x + Math.round((line + (WALL_START - line) * ease(back / 0.3)) * COL);
  const top = L.y - 4;
  const height = ROW_COUNT * L.rowH + 8;

  // The screen's inside: lit where the page may be, hatched past the line.
  box(ctx, gold(perfect), L.x - 14, top - 8, wallX - L.x + 16, 9);
  rect(ctx, PAGE_DARK, L.x - 14, top, wallX - L.x + 14, height);
  rect(ctx, PAGE_LIT, L.x - 14, top, Math.min(lineX, wallX) - L.x + 14, height);
  if (!landed) {
    for (let x = lineX + 3; x < wallX; x += 6) for (let y = top + ((x * 2) % 8); y < top + height - 3; y += 8) rect(ctx, "#5a3a4a", x, y, 2, 3);
  }
  for (let row = 1; row < ROW_COUNT; row += 1) rect(ctx, "#5d5276", L.x, L.y + row * L.rowH - 1, Math.min(lineX, wallX) - L.x, 1);
  box(ctx, gold(perfect), L.x - 16, top - 8, 5, height + 14);
  box(ctx, gold(perfect), L.x - 14, top + height, wallX - L.x + 16, 6);

  // Losing flattens the page like a sheet of paper.
  const flat = lost && state.phase === "result" ? 1 : lost ? ease((landAge - 0.5) / 0.5) : 0;
  if (flat < 1) {
    if (state.phase !== "result" && !landed && state.phase !== "ready") {
      const y = L.y + state.row * L.rowH;
      rect(ctx, "#f6d46a", L.x - 1, y, Math.min(lineX, wallX) - L.x + 1, 1);
      rect(ctx, "#f6d46a", L.x - 1, y + L.rowH - 2, Math.min(lineX, wallX) - L.x + 1, 1);
    }
    ctx.save();
    if (flat > 0) {
      const floor = top + height;
      ctx.translate(0, floor);
      ctx.scale(1, 1 - flat * 0.98);
      ctx.translate(0, -floor);
    }
    for (let row = 0; row < ROW_COUNT; row += 1) drawBlock(ctx, L, state, fx, row, clock, reduced);
    ctx.restore();
    for (let row = 0; row < ROW_COUNT; row += 1) {
      const fit = state.fits?.[row] === "over" ? "crushed" : fitOf(row, state.shapes[row], line);
      const age = clock - fx.rows[row].at;
      mark(ctx, L, row, fit, hitsLeft(row, state.shapes[row], line), !reduced && fx.rows[row].hit && age < 0.12 ? 2 : 0);
    }
  } else {
    const y = top + height - 9;
    const w = line * COL;
    box(ctx, CREAM, L.x, y + 3, w, 6);
    rect(ctx, MENU[0], L.x + 3, y + 5, 8, 2);
    rect(ctx, BLUE, L.x + 14, y + 5, 10, 2);
    if (w > 34) rect(ctx, TERRACOTTA[0], L.x + w - 12, y + 5, 7, 2);
    const wave = reduced ? 0 : Math.floor(clock * 3) % 2;
    box(ctx, CREAM, L.x + w - 6, y - 1 - wave, 5, 6 + wave);
  }

  // The line the wall is coming to.
  if (!landed) {
    const jump = clock - fx.flipAt < 0.4 || back < 0.35;
    const wide = !reduced && jump && Math.floor(clock * 16) % 2 ? 4 : 2;
    for (let y = top; y < top + height; y += 8) {
      rect(ctx, OUTLINE, lineX - 1, y, wide + 2, 6);
      rect(ctx, "#ffe08a", lineX, y + 1, wide, 4);
    }
    for (const [y, dir] of [[top - 1, 1], [top + height, -1]] as const) {
      for (let i = 0; i < 4; i += 1) rect(ctx, "#ffe08a", lineX + 1 - (3 - i), y + dir * i, 7 - 2 * i, 1);
    }
  }

  // Pop-up over two rows.
  const pop = screenOf(state).popup;
  const offAge = clock - fx.popOffAt;
  if (pop && (popupOn(state) || offAge < 0.5)) {
    const row = popupOn(state) ? pop.row : fx.popOffRow;
    const fall = popupOn(state) && !reduced ? Math.max(0, 1 - (state.t - pop.at) / 0.14) : 0;
    const knock = clock - fx.popHitAt < 0.1 && !reduced ? 3 : 0;
    let x = L.x + 6 + knock;
    let y = L.y + row * L.rowH + 2 - Math.round(fall * 60);
    if (!popupOn(state)) {
      x += Math.round(offAge * 260);
      y += Math.round(-160 * offAge + 520 * offAge * offAge);
      if (reduced) y = -99;
    }
    popup(ctx, x, y, 92, L.rowH * 2 - 6, state.popHits > 0, clock, reduced);
  }

  // The cat, on whatever is in its way.
  const cat = catOn(state);
  if (cat !== null) {
    const info = screenOf(state).cat!;
    const hop = reduced ? 0 : clamp(1 - (state.t - info.from) / 0.2, 0, 1);
    const angry = clock - fx.catAt < 0.6;
    const x = L.x + 22 - Math.round(hop * 40);
    const y = L.y + cat * L.rowH + Math.round(L.rowH / 2) - 12 - Math.round(Math.sin(hop * Math.PI) * 10);
    rect(ctx, "rgba(28,18,34,0.35)", x, y + 15, 14, 2);
    actor(ctx, art, { kind: "cat", coat: "ginger" }, "down", false, reduced ? 0 : clock, x, y);
    if (angry) {
      box(ctx, CREAM, x + 15, y - 5, 9, 12);
      rect(ctx, RED[0], x + 18, y - 3, 3, 5);
      rect(ctx, RED[0], x + 18, y + 3, 3, 2);
    }
  }

  // Jai and his wall.
  const pushing = state.phase === "run" && state.t > 0;
  const golden = clean || perfect;
  const stomp = pushing && !reduced ? (Math.floor(clock * 6) % 2 ? 1 : 0) : 0;
  wall(ctx, L, wallX, golden && landed);
  const jaiX = wallX + 11;
  const floorY = L.h - 26;
  const cheer = landed && !lost && !crushedAny && !reduced ? Math.round(Math.abs(Math.sin(clock * 9)) * 4) : 0;
  steppedEllipse(ctx, "rgba(28,18,34,0.35)", jaiX + 8, floorY + 15, 6, 2);
  actor(ctx, art, jaiOutfitSprite("guild"), landed ? "down" : "left", pushing && !reduced, clock * (state.slam ? 2.4 : 1), jaiX - stomp, floorY - cheer);

  // Dust where the wall rolls and where it lands.
  if (!reduced) {
    const dust = (n: number, age: number, x: number, y: number, spread: number) => {
      for (let i = 0; i < n; i += 1) {
        const life = clamp(1 - age / 0.45, 0, 1);
        const s = Math.round(4 * life);
        if (s > 0) rect(ctx, "#d8cbb2", Math.round(x + (noise(i) - 0.3) * spread * age * 3), Math.round(y - noise(i + 9) * 14 * age * 3), s, s);
      }
    };
    if (landed) for (let row = 0; row < 6; row += 1) dust(3, landAge, wallX + 2, L.y + row * L.rowH, 40);
    if (pushing) dust(3, (clock * 2) % 0.45, wallX + 14, L.h - 12, 26);
  }

  // The hero waits at the end of the block to hit.
  heroAtWork(ctx, L, state, fx, art, hero, wallX, clock, reduced, landed, lost);

  // Sparks of the last hit.
  const hitAge = clock - fx.hitAt;
  if (hitAge < (reduced ? 0.14 : 0.32)) {
    const y = L.y + fx.hitRow * L.rowH + L.rowH / 2;
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      const far = reduced ? 9 : 6 + hitAge * (60 + noise(i) * 70);
      const s = hitAge < 0.1 ? 3 : hitAge < 0.2 ? 2 : 1;
      rect(ctx, i % 3 ? "#ffe08a" : "#ffffff", Math.round(fx.hitX + Math.cos(a) * far), Math.round(y + Math.sin(a) * far * 0.7 + hitAge * hitAge * 90), s, s);
    }
  }
  if (landed && golden) {
    const n = perfect ? 18 : 10;
    for (let i = 0; i < n; i += 1) {
      const beat = reduced ? 0 : (landAge * 1.6 + noise(i + 3)) % 1;
      if (!reduced && beat > 0.6) continue;
      sparkle(ctx, i % 2 ? "#fff4c8" : "#f6d46a", Math.round(L.x - 6 + noise(i * 3) * (line * COL + 14)), Math.round(top + noise(i * 7 + 1) * height));
    }
  }
  ctx.restore();
  hearts(ctx, L, state.hearts, landAge);
}

const gold = (on: boolean): Tones => (on ? BRASS : STEEL);

function popup(ctx: Ctx, x: number, y: number, w: number, h: number, dented: boolean, clock: number, reduced: boolean) {
  rect(ctx, "rgba(28,18,34,0.4)", x + 3, y + 3, w, h);
  box(ctx, CREAM, x, y, w, h);
  rect(ctx, RED[0], x + 1, y + 1, w - 2, 9);
  box(ctx, CREAM, x + w - 10, y + 1, 9, 9);
  for (let i = 0; i < 4; i += 1) {
    rect(ctx, RED[0], x + w - 8 + i, y + 3 + i, 1, 1);
    rect(ctx, RED[0], x + w - 5 - i, y + 3 + i, 1, 1);
  }
  const beat = reduced ? 0 : Math.floor(clock * 5) % 2;
  const mid = y + 10 + Math.round((h - 10) / 2);
  // A present nobody asked for.
  box(ctx, ["#c98b45", "#f6d46a", "#8a5a24"], x + 12, mid - 8 - beat, 18, 15);
  rect(ctx, RED[0], x + 19, mid - 8 - beat, 4, 15);
  rect(ctx, RED[0], x + 12, mid - 4 - beat, 18, 3);
  bars(ctx, INK, x + 38, mid - 7, 40, 2, 5, 2);
  rect(ctx, TERRACOTTA[0], x + 38, mid + 3, 26, 5);
  if (dented) for (const [dx, dy] of [[0, 0], [2, 3], [1, 6], [4, 8], [3, 11], [6, 13]]) rect(ctx, OUTLINE, x + 66 + dx, y + 10 + dy, 2, 3);
}

function heroAtWork(
  ctx: Ctx,
  L: FitLayout,
  state: FitState,
  fx: FitFx,
  art: TownArt,
  hero: SpriteSet,
  wallX: number,
  clock: number,
  reduced: boolean,
  landed: boolean,
  lost: boolean,
) {
  const move = reduced ? 1 : ease((clock - fx.moveAt) / 0.09);
  const at = fx.moveFrom + (state.row - fx.moveFrom) * move;
  const row = state.row;
  const end = L.x + Math.round(blockLook(state, fx, row, clock, reduced).w);
  const blocked = state.phase === "run" && screenOf(state).popup && popupOn(state) && (row === screenOf(state).popup!.row || row === screenOf(state).popup!.row + 1);
  const x = Math.min(blocked ? Math.max(end, L.x + 98) : end, wallX - 15) + 1;
  const y = L.y + at * L.rowH + L.rowH / 2 - 9;
  if (lost) {
    // Out cold beside the page, stars going round.
    const sx = Math.max(2, wallX - 40);
    const sy = L.y + ROW_COUNT * L.rowH - 26;
    actor(ctx, art, hero, "down", false, 0, sx, sy);
    for (let i = 0; i < 3; i += 1) {
      const a = (reduced ? 0 : clock * 5) + (i * Math.PI * 2) / 3;
      sparkle(ctx, "#f6d46a", Math.round(sx + 8 + Math.cos(a) * 9), Math.round(sy - 4 + Math.sin(a) * 3));
    }
    return;
  }
  if (landed) {
    const hop = reduced ? 0 : Math.round(Math.abs(Math.sin((clock - fx.landAt) * 10)) * 7);
    actor(ctx, art, hero, "down", false, 0, Math.max(L.x + 16, wallX - 20), L.y + row * L.rowH + L.rowH / 2 - 9 - hop);
    return;
  }
  const idle = reduced ? 0 : Math.floor(clock * 4) % 2;
  const swung = clock - fx.hitAt;
  const resting = swung > 0.16;
  if (resting) hammer(ctx, x, y + 6 + idle, swung, reduced);
  actor(ctx, art, hero, "left", !reduced && move < 1, clock, x, y + idle);
  if (!resting) hammer(ctx, x, y + 6 + idle, swung, reduced);
}
