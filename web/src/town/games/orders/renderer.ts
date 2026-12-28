/**
 * The picture of the orders game, seen from behind the counter of a small food
 * shop: the queue outside, three customers, under each their words, their slip
 * and the kitchen. Drawn in code in the shared tones; words are page text.
 */
import type { TownArt } from "../../townArt.ts";
import { HERO_CHOICES } from "../../townCast.ts";
import { clamp, ease } from "../kit.ts";
import { CREAM, DARK_OAK, OAK, OUTLINE, PINE, RED, SHADOW, STEEL, STONE, box, glow, rect, sparkle, type Ctx } from "../kitArt.ts";
import type { Layer } from "../layer.ts";
import { archer, drawFigure, drawSheetFigure, mage, warrior, type Look } from "../recast.ts";
import type { StageRange } from "../roomyStage.ts";
import type { Size, StageRect } from "../shell.ts";
import { FOOD, FOOD_COLORS, FOOD_W } from "./food.ts";
import { LEVER_COMES, PLACES, handAt, moodOf, moodShare, waits, wrongItems, type Cursor, type Dish, type OrdersState, type Place } from "./logic.ts";

const CORE = { w: 144, h: 146 };
export const RANGES: readonly StageRange[] = [{ minW: CORE.w, minH: CORE.h, maxW: 480, maxH: 186 }];

/** Heights inside the core. */
const COUNTER = 50;
const BUBBLE = 52;
const SLIP = 75;
const KITCHEN = 101;
/** A picture's cell on a bubble or slip. */
const CELL = 22;

const PAPER = "#fff3cf";
const AMBER = "#f6b93b";
const GREEN = "#6fae4e";
const ALARM = "#d0503f";

const LOOKS: readonly Look[] = [
  mage(["#f6d46a", "#e0a02c", "#a8741c", "#6b4a12"]),
  archer(["#9cc9ea", "#4f8fc4", "#2f5f92", "#1d3c5e"]),
  warrior(["#d9786a", "#b04a3e", "#7d3440", "#4a1f28"]),
  mage(["#a6d68c", "#5c7a52", "#3d5a3a", "#25382a"]),
  archer(["#f59ac0", "#c56a90", "#8a4468", "#56283f"]),
  warrior(["#d9b2f0", "#8a5ab0", "#5f3c80", "#3a2352"]),
  mage(["#8fb8e8", "#5484cc", "#2f4f8a", "#1b3263"]),
  archer(["#f1e7d0", "#cdbd9d", "#86704a", "#54452c"]),
];

/** Moments on the game's clock that the drawing reacts to. */
export interface OrdersFx {
  servedAt: number;
  servedCount: number;
  /** Per place: when its slip was mended, and which picture. */
  fixedAt: readonly { at: number; item: number }[];
  fineAt: readonly { at: number; item: number }[];
}

// ------------------------------------------------------------------ where things are

export function layoutOf({ w, h }: Size) {
  const pitch = clamp(Math.floor(w / PLACES), 48, 60);
  const left = Math.floor(w / 2) - Math.floor((PLACES * pitch) / 2) + Math.floor(pitch / 2);
  return { top: h - CORE.h, pitch, cx: (place: number) => left + place * pitch };
}

export const wholePlace = (stage: Size, place: number): StageRect => {
  const { top, pitch, cx } = layoutOf(stage);
  return { x: cx(place) - pitch / 2 + 1, y: top + 20, w: pitch - 2, h: CORE.h - 20 };
};
/** A picture in the bubble together with the one under it on the slip. */
export const pairRect = (stage: Size, place: number, item: number): StageRect => {
  const { top, cx } = layoutOf(stage);
  return { x: cx(place) - CELL + item * CELL, y: top + BUBBLE - 2, w: CELL, h: SLIP + 24 - BUBBLE };
};
export const customerRect = (stage: Size, place: number): StageRect => {
  const { top, cx } = layoutOf(stage);
  return { x: cx(place) - 22, y: top + 20, w: 44, h: 32 };
};
export const kitchenRect = (stage: Size, place: number): StageRect => {
  const { top, cx } = layoutOf(stage);
  return { x: cx(place) - 22, y: top + KITCHEN - 1, w: 44, h: CORE.h - KITCHEN };
};
export const leverRect = ({ w, h }: Size): StageRect => ({ x: Math.floor(w / 2) - 34, y: h - 122, w: 68, h: 92 });

/** The thing that `cursor` means now, for the frame and the hand. */
export function targetRect(stage: Size, s: OrdersState, { place, item }: Cursor): StageRect {
  if (s.phase === "over") return leverRect(stage);
  const { step, asks } = s.places[place];
  if (step === "call") return customerRect(stage, place);
  if (step !== "check" && step !== "back") return kitchenRect(stage, place);
  if (item >= 0) return pairRect(stage, place, item);
  if (asks || ((s.phase === "guide" || s.places[place].returned) && wrongItems(s.places[place]).length > 0)) return rowsRect(stage, place);
  // The pan, so that Jai's arrow does not stand on the slip.
  const { y, ...pan } = kitchenRect(stage, place);
  return { ...pan, y: y + 13, h: pan.h - 13 };
}
/** What was ordered and what was written: the two rows to compare. */
const rowsRect = (stage: Size, place: number): StageRect => {
  const { top, cx } = layoutOf(stage);
  return { x: cx(place) - CELL - 2, y: top + BUBBLE - 1, w: 2 * CELL + 4, h: SLIP + 25 - BUBBLE };
};

// ------------------------------------------------------------------ small pictures

const pictures = new Map<string, HTMLCanvasElement>();

/** A picture from rows of letters, painted once. */
function picture(ctx: Ctx, name: string, rows: readonly string[], colors: Readonly<Record<string, string>>, x: number, y: number) {
  let canvas = pictures.get(name);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = rows[0].length;
    canvas.height = rows.length;
    const own = canvas.getContext("2d", { willReadFrequently: true });
    if (!own) return;
    rows.forEach((row, j) => [...row].forEach((c, i) => c !== "." && rect(own, colors[c], i, j, 1, 1)));
    pictures.set(name, canvas);
  }
  ctx.drawImage(canvas, Math.round(x), Math.round(y));
}

const food = (ctx: Ctx, dish: Dish, x: number, y: number) => picture(ctx, dish, FOOD[dish], FOOD_COLORS, x, y);

const HAND = [
  "....kk......",
  "...kwwk.....",
  "...kwwk.....",
  "...kwwk.....",
  "...kwwkkk...",
  "...kwwkwwkk.",
  ".kkkwwkwwkwk",
  "kwwkwwwwwwwk",
  "kwwwwwwwwwwk",
  ".kwwwwwwwwwk",
  "..kwwwwwwwgk",
  "..kgwwwwwgk.",
  "...kggggggk.",
  "...krrrrrrk.",
  "...krrrrrrk.",
  "....kkkkkk..",
] as const;
const HAND_COLORS = { k: OUTLINE, w: "#ffffff", g: "#cfd6e2", r: "#d0503f" };

const HEART = [".kk.kk.", "krrkrrk", "krwrrrk", "krrrrrk", ".krrrk.", "..krk..", "...k..."] as const;
const HEART_COLORS = { k: OUTLINE, r: "#e4574c", w: "#ffd0c8" };

const FORK = [
  "w.w.w..ww",
  "w.w.w..ww",
  "w.w.w..ww",
  ".www...ww",
  "..w....ww",
  "..w....w.",
  "..w....w.",
  "..w....w.",
  "..w....w.",
] as const;

/** The small bell of a shop counter. */
const BELL = [
  "......kkkk......",
  "......kwwk......",
  "......kkkk......",
  ".......kk.......",
  ".....kkkkkk.....",
  "...kkYYyyyykk...",
  "..kYYwYyyyyyok..",
  "..kYwYyyyyyook..",
  ".kYYYyyyyyyyook.",
  ".kYYyyyyyyyyook.",
  ".kYyyyyyyyyyook.",
  "kkkkkkkkkkkkkkkk",
  "krrrrrrrrrrrrrrk",
  "krddddddddddddrk",
  "kkkkkkkkkkkkkkkk",
] as const;
const BELL_COLORS = { k: OUTLINE, w: "#ffffff", Y: "#f6d46a", y: "#e0a02c", o: "#a8741c", r: "#b04a3e", d: "#5e1f28" };

function tick(ctx: Ctx, x: number, y: number) {
  rect(ctx, OUTLINE, x - 1, y - 1, 9, 9);
  rect(ctx, GREEN, x, y, 7, 7);
  for (const [dx, dy] of [[1, 3], [2, 4], [3, 3], [4, 2], [5, 1]]) rect(ctx, "#ffffff", x + dx, y + dy, 1, 2);
}

const BANG = [
  "....kkkkk....",
  "..kkRRRRRkk..",
  ".kRRRwwwRRRk.",
  ".kRRRwwwRRRk.",
  "kRRRRwwwRRRRk",
  "kRRRRwwwRRRRk",
  "kRRRRwwwRRRRk",
  "kRRRRRRRRRRRk",
  "kRRRRwwwRRRRk",
  ".kRRRwwwRRRk.",
  ".kRRRRRRRRRk.",
  "..kkRRRRRkk..",
  "....kkkkk....",
] as const;

function corners(ctx: Ctx, { x, y, w, h }: StageRect, color: string) {
  for (const [dx, dy, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]] as const) {
    const px = Math.round(x + dx) - (sx < 0 ? 1 : 0);
    const py = Math.round(y + dy) - (sy < 0 ? 1 : 0);
    for (let i = 0; i < 6; i += 1) {
      rect(ctx, OUTLINE, px + i * sx, py + sy, 1, 1);
      rect(ctx, OUTLINE, px + sx, py + i * sy, 1, 1);
      rect(ctx, color, px + i * sx, py, 1, 1);
      rect(ctx, color, px, py + i * sy, 1, 1);
    }
  }
}

// ------------------------------------------------------------------ the shop

const hash = (i: number, j: number) => (((i * 73856093) ^ (j * 19349663)) >>> 0) % 997;

function street(ctx: Ctx, { w, h }: Size) {
  const foot = h - CORE.h + COUNTER + 4;
  rect(ctx, "#b7a58a", 0, 0, w, foot);
  for (let y = 0; y < foot; y += 8) {
    for (let x = (y / 8) % 2 ? -7 : 0; x < w; x += 14) {
      rect(ctx, hash(x, y) % 4 ? "#c3b295" : "#ad9b80", x, y, 13, 7);
      rect(ctx, "#d2c3a8", x, y, 13, 1);
    }
  }
}

/** The awning we look out from under. */
function awning(ctx: Ctx, { w }: Size) {
  for (let x = 0; x < w; x += 12) {
    const stripe = (x / 12) % 2 ? CREAM[1] : RED[0];
    rect(ctx, stripe, x, 0, 12, 6);
    rect(ctx, stripe, x + 1, 6, 10, 2);
    rect(ctx, OUTLINE, x + 1, 8, 10, 1);
    rect(ctx, OUTLINE, x, 6, 1, 2);
    rect(ctx, OUTLINE, x + 11, 6, 1, 2);
  }
  rect(ctx, SHADOW, 0, 9, w, 3);
}

/** What stands across the street, from the town's own pictures. */
function scenery(ctx: Ctx, stage: Size, art: TownArt) {
  const { top } = layoutOf(stage);
  const mid = Math.floor(stage.w / 2);
  const stand = (name: string, x: number, foot: number) => {
    const image = art.img[name];
    if (image) ctx.drawImage(image, Math.round(x - image.width / 2), foot - image.height);
  };
  for (let x = mid - 34; x > -20; x -= 74) stand("bush_flowers_pink", x, top + 14);
  for (let x = mid + 34; x < stage.w + 20; x += 74) stand("bush_green", x, top + 14);
  stand("flowers_mixed", mid, top + 13);
}

/** Counter and kitchen; `lit` places have the system's screen, pipe and lamp. */
function counter(ctx: Ctx, stage: Size, lit: number) {
  const { w } = stage;
  const { top, pitch, cx } = layoutOf(stage);
  const y = top + COUNTER;
  rect(ctx, OUTLINE, 0, y - 1, w, 1);
  rect(ctx, PINE[0], 0, y, w, KITCHEN - COUNTER);
  rect(ctx, PINE[1], 0, y, w, 2);
  for (let i = 0; i < 4; i += 1) rect(ctx, PINE[2], 0, y + 13 + i * 12, w, 1);
  // The kitchen's side: steel and dark tiles.
  const k = top + KITCHEN - 2;
  rect(ctx, OUTLINE, 0, k - 1, w, 1);
  rect(ctx, STONE[2], 0, k, w, stage.h - k);
  for (let tx = 0; tx < w; tx += 12) for (let ty = k; ty < stage.h; ty += 12) rect(ctx, "#4e4c66", tx, ty, 11, 11);
  rect(ctx, STEEL[1], 0, k, w, 1);
  rect(ctx, STEEL[0], 0, k + 1, w, 2);

  for (let i = 0; i < PLACES; i += 1) {
    const x = cx(i);
    const half = Math.floor(pitch / 2) - 1;
    // Each place is one strip from the customer down to the kitchen.
    rect(ctx, "rgba(255,248,234,0.22)", x - half, y + 2, half * 2, KITCHEN - COUNTER - 4);
    rect(ctx, PINE[2], x - half - 1, y + 2, 1, KITCHEN - COUNTER - 4);
    rect(ctx, PINE[2], x + half, y + 2, 1, KITCHEN - COUNTER - 4);
    // The stove.
    box(ctx, i < lit ? STEEL : DARK_OAK, x - 21, k + 32, 42, 13);
    rect(ctx, OUTLINE, x - 15, k + 30, 30, 3);
    for (const dx of [-14, -6, 2, 10]) rect(ctx, STONE[0], x + dx, k + 36, 4, 4);
    if (i < lit) {
      // The system's screen stands where the paper lay; its chute drops into the pan by itself.
      box(ctx, STEEL, x - 8, k - 4, 16, 14);
      rect(ctx, OUTLINE, x - 5, k + 1, 10, 9);
      box(ctx, STEEL, x - 26, top + SLIP - 3, 52, 28);
      rect(ctx, "#2c2436", x - 23, top + SLIP, 46, 22);
      rect(ctx, "#8fd06a", x + 18, top + SLIP + 22, 4, 2);
    }
  }
}

/** Where someone in the queue stands: rows of people, the first right behind the counter's customers. */
function queueSpot(stage: Size, i: number) {
  const { top } = layoutOf(stage);
  const perRow = clamp(Math.floor((stage.w - 8) / 16), 8, 12);
  const row = Math.floor(i / perRow);
  const col = i % perRow;
  // From the middle outwards, so a short queue stands in sight.
  const side = col % 2 ? Math.ceil(col / 2) : -col / 2;
  return { x: Math.floor(stage.w / 2) + side * 16 + (row % 2 ? 8 : 0), y: top + 24 - row * 11, row };
}

function queue(ctx: Ctx, stage: Size, art: TownArt, s: OrdersState, clock: number, reduced: boolean, fx: OrdersFx) {
  const shown = Math.min(s.queue, 30);
  const crowd = s.phase === "over" || (s.phase === "rush" && s.queue > 7);
  for (let i = shown - 1; i >= 0; i -= 1) {
    const { x, y } = queueSpot(stage, i);
    if (y < 8 || x < 4 || x > stage.w - 4) continue;
    const hop = crowd && !reduced ? Math.round(Math.abs(Math.sin(clock * 5 + i * 1.7)) * 2) : 0;
    glow(ctx, OUTLINE, 0.25, x, y, 6, 2);
    drawFigure(ctx, art, LOOKS[(i * 5 + 3) % LOOKS.length], x, y - hop, "down", 0);
    if (crowd && (i + Math.floor(clock / 1.3)) % 5 === 0) {
      rect(ctx, OUTLINE, x + 3, y - 25, 9, 8);
      rect(ctx, "#ffffff", x + 4, y - 24, 7, 6);
      for (const dx of [1, 3, 5]) rect(ctx, OUTLINE, x + 4 + dx - 1, y - 22, 1, 2);
    }
  }
  // Someone out there has just been served.
  const since = clock - fx.servedAt;
  if ((s.phase === "switch" || s.phase === "flow") && since < 0.7) {
    const { x, y } = queueSpot(stage, (fx.servedCount * 3) % 8);
    picture(ctx, "heart", HEART, HEART_COLORS, x - 3, y - 22 - (reduced ? 0 : since * 14));
  }
}

function bubble(ctx: Ctx, cx: number, y: number, h: number, fill: string) {
  rect(ctx, OUTLINE, cx - 23, y + 1, 46, h - 2);
  rect(ctx, OUTLINE, cx - 22, y, 44, h);
  rect(ctx, fill, cx - 22, y + 1, 44, h - 2);
  rect(ctx, OUTLINE, cx - 3, y - 2, 6, 2);
  rect(ctx, fill, cx - 2, y - 1, 4, 2);
}

function customer(ctx: Ctx, stage: Size, art: TownArt, p: Place, i: number, clock: number, reduced: boolean) {
  if (p.step === "empty") return;
  const { top, cx } = layoutOf(stage);
  // High enough that the counter leaves the face free.
  const foot = top + 57;
  let x = cx(i);
  let y = foot;
  let facing: "down" | "up" | "left" = "down";
  const beat = reduced ? 0 : clock;
  let step = 0;
  if (p.step === "come") {
    y -= Math.round((1 - ease(p.at / 0.3)) * 16);
    step = beat * 9;
  } else if (p.step === "call") y -= Math.round(Math.abs(Math.sin(beat * 6)) * 4);
  else if (p.step === "send" || p.step === "cook" || p.step === "ready") facing = "up";
  else if (p.step === "back") x += reduced ? 0 : Math.round(Math.sin(p.at * 22) * 3);
  else if (p.step === "happy") y -= Math.round(Math.abs(Math.sin((reduced ? 0.1 : p.at) * 10)) * 10);
  else if (p.step === "leave") {
    facing = "left";
    x -= Math.round(p.at * 40);
    y -= Math.round(p.at * 12);
    step = beat * 9;
  }
  if (moodOf(p) === 2 && p.step !== "leave" && !reduced) x += Math.round(Math.sin(clock * 30));
  drawFigure(ctx, art, LOOKS[p.who], x, y, facing, step, 2);
}

/** After the day: the visitor's hero, Jai and a customer at the counter, glad or not. */
function finale(ctx: Ctx, stage: Size, s: OrdersState, art: TownArt, heroIndex: number, clock: number, reduced: boolean) {
  const { top, cx } = layoutOf(stage);
  const won = s.verdict === "win";
  const foot = top + 57;
  const hop = (i: number) => (won && !reduced ? Math.round(Math.abs(Math.sin(clock * 7 + i)) * 7) : 0);
  drawSheetFigure(ctx, art, HERO_CHOICES[heroIndex]?.sprite.sheet ?? "Warrior-Blue", cx(0), foot - hop(0), "down", 0, 2);
  drawSheetFigure(ctx, art, jaiSheet(art), cx(1), foot - hop(1), "down", 0, 2);
  drawFigure(ctx, art, LOOKS[0], cx(2), foot - hop(2), won ? "down" : "up", 0, 2);
  if (won) for (let i = 0; i < 3; i += 1) picture(ctx, "heart", HEART, HEART_COLORS, cx(i) + 12, top + 20 - hop(i + 2));
}

const jaiSheet = (art: TownArt) => (art.img["puny:jai:library"] ? "jai:library" : "jai");

function patience(ctx: Ctx, stage: Size, p: Place, i: number) {
  const { top, cx } = layoutOf(stage);
  const x = cx(i) - 22;
  const y = top + 47;
  const mood = moodOf(p);
  rect(ctx, OUTLINE, x, y, 44, 6);
  rect(ctx, "#5b4a4e", x + 1, y + 1, 42, 4);
  rect(ctx, mood === 0 ? "#8fd06a" : mood === 1 ? AMBER : "#ff7a66", x + 1, y + 1, Math.max(1, Math.round(moodShare(p) * 42)), 4);
}

/** The customer's words, the slip right under them, and the kitchen's side of one place. */
function place(ctx: Ctx, stage: Size, s: OrdersState, i: number, clock: number, reduced: boolean, fx: OrdersFx, lit: boolean) {
  const p = s.places[i];
  const { top, cx } = layoutOf(stage);
  const x = cx(i);
  const by = top + BUBBLE;
  const sy = top + SLIP;
  const ky = top + KITCHEN;
  const blink = reduced || Math.floor(clock * 5) % 2 === 0;
  const dishX = (item: number) => x - CELL + item * CELL + (CELL - FOOD_W) / 2;

  const talks = p.step === "write" || p.step === "check" || p.step === "back" || p.step === "send";
  if (p.step === "call") {
    bubble(ctx, x, by, 18, "#ffffff");
    picture(ctx, "fork", FORK, { w: OUTLINE }, x - 4, by + 4);
  } else if (talks) {
    const swapped = p.asks && p.step === "check" && p.at < 0.9;
    bubble(ctx, x, by, 20, "#ffffff");
    p.want.forEach((dish, item) => food(ctx, dish, dishX(item), by + 3 - (swapped && !reduced && p.slip[item] !== dish ? Math.round(Math.abs(Math.sin(p.at * 9)) * 4) : 0)));
  }
  if (p.asks && p.step === "check") picture(ctx, "bang", BANG, { k: OUTLINE, R: ALARM, w: "#ffffff" }, x - 23, top + 30 - (blink || reduced ? 0 : 2));
  if (p.step === "back") {
    // Not what they asked for.
    for (let d = 0; d < 9; d += 1) {
      rect(ctx, ALARM, x + 14 + d, top + 28 + d, 2, 2);
      rect(ctx, ALARM, x + 22 - d, top + 28 + d, 2, 2);
    }
  }

  if (talks) {
    const fall = p.step === "send" ? ease(p.at / 0.3) * 26 : 0;
    const y = Math.round(sy + fall);
    const ask = p.asks && p.step === "check";
    rect(ctx, SHADOW, x - 22, y + 2, 46, 23);
    rect(ctx, ask ? (blink ? AMBER : "#c98a1c") : OUTLINE, x - 24, y - 1, 48, 25);
    rect(ctx, OUTLINE, x - 23, y, 46, 23);
    rect(ctx, ask ? "#ffe08a" : lit ? "#d8ecf4" : PAPER, x - 22, y + 1, 44, 21);
    if (!lit) for (let d = 0; d < 44; d += 4) rect(ctx, OUTLINE, x - 22 + d, y + 21, 2, 1);
    rect(ctx, lit ? "#b4d2de" : "#e6d3a0", x, y + 3, 1, 16);
    p.slip.forEach((dish, item) => {
      // The pen gets to the second picture a little later.
      if (p.step === "write" && p.at < 0.08 + item * 0.17) return;
      const wrong = p.returned && dish !== p.want[item];
      if (wrong && blink) rect(ctx, "#ffb3a4", x - 22 + item * CELL, y + 1, CELL, 21);
      const mended = clock - fx.fixedAt[i].at;
      const pop = mended < 0.25 && fx.fixedAt[i].item === item && !reduced ? Math.round((0.25 - mended) * 16) : 0;
      food(ctx, dish, dishX(item), y + 4 - pop);
      if (p.fine[item]) tick(ctx, x - CELL + item * CELL + 14, y + 14);
      if (mended < 0.4 && fx.fixedAt[i].item === item) sparkle(ctx, "#fff8ea", dishX(item) + 1, y + 4);
    });
    if (p.step === "write" && !lit) {
      const px = x - 14 + Math.round(p.at * 60);
      const py = y + 8 + (reduced ? 0 : Math.round(Math.sin(clock * 40) * 3));
      for (let d = 0; d < 9; d += 1) rect(ctx, d < 2 ? OUTLINE : "#e0a02c", px + d, py - d, 3, 3);
    }
  }

  // The kitchen.
  const cooking = p.step === "cook";
  if (p.step === "ready" || p.step === "happy") {
    const up = p.step === "happy" ? ease(p.at / 0.35) * 62 : 0;
    if (p.step === "ready") {
      glow(ctx, "#ffe6a0", 0.35, x, ky + 12, 21, 12);
      if (!reduced) for (let d = 0; d < 3; d += 1) rect(ctx, "#fff8ea", x - 12 + d * 11 + Math.round(Math.sin(clock * 4 + d) * 2), ky + 2 - Math.round((clock * 9 + d * 4) % 8), 2, 3);
    }
    if (p.step === "ready" || p.at < 0.4) p.slip.forEach((dish, item) => food(ctx, dish, dishX(item), ky + 4 - up));
    // The bell that calls the customer back.
    const swing = p.step === "happy" || (!reduced && Math.floor(clock * 2) % 2 === 0) ? Math.round(Math.sin(clock * 30)) : 0;
    const bell = { x: x + swing, y: ky + 21 };
    picture(ctx, "bell", BELL, BELL_COLORS, bell.x - 8, bell.y - 1);
    // Its sound on both sides, so it is a bell and not a dish cover.
    if (reduced || Math.floor(clock * 2) % 2 === 0) {
      for (const side of [-1, 1]) {
        rect(ctx, "#ffe6a0", x + side * 12, bell.y + 3, 1, 6);
        rect(ctx, "#ffe6a0", x + side * 16, bell.y + 1, 1, 10);
      }
    }
  } else {
    const shake = cooking && !reduced ? Math.round(Math.sin(clock * 28)) : 0;
    const y = ky + 19;
    if (cooking) for (let d = 0; d < 5; d += 1) rect(ctx, d % 2 ? "#ffb066" : "#e4574c", x - 12 + d * 5, y + 9 - (reduced ? 0 : Math.round(Math.abs(Math.sin(clock * 11 + d)) * 2)), 3, 4);
    rect(ctx, OUTLINE, x - 16 + shake, y, 28, 9);
    rect(ctx, cooking ? "#5f6278" : "#434258", x - 15 + shake, y + 1, 26, 7);
    rect(ctx, "#868aa0", x - 15 + shake, y + 1, 26, 1);
    rect(ctx, OUTLINE, x + 11 + shake, y + 2, 11, 4);
    rect(ctx, OAK[1], x + 12 + shake, y + 3, 9, 2);
    if (cooking) {
      const toss = reduced ? 0 : Math.round(Math.abs(Math.sin(clock * 9)) * 8);
      rect(ctx, "#f6c445", x - 10 + shake, y - 3 - toss, 4, 3);
      rect(ctx, "#5fa04a", x - 3 + shake, y - 2 - Math.round(toss * 0.6), 3, 3);
      rect(ctx, "#e8833a", x + 4 + shake, y - 3 - Math.round(toss * 0.8), 4, 3);
      if (!reduced) for (let d = 0; d < 3; d += 1) rect(ctx, "rgba(255,248,234,0.8)", x - 10 + d * 9, y - 8 - Math.round((clock * 14 + d * 5) % 10), 3, 3);
    }
  }
  if (p.step === "happy") picture(ctx, "heart", HEART, HEART_COLORS, x + 12, top + 16 - (reduced ? 0 : Math.round(p.at * 14)));
}

/** The big switch, and the lamps it lights. */
function lever(ctx: Ctx, stage: Size, down: number, come: number, clock: number, reduced: boolean) {
  const { x, w, ...rest } = leverRect(stage);
  const y = rest.y - Math.round((1 - ease(come)) * 120);
  box(ctx, STEEL, x, y, w, 74);
  box(ctx, STONE, x + 5, y + 5, w - 10, 64);
  // The ordering screen it switches on, and the lever's slot.
  const lit = down >= 1;
  rect(ctx, OUTLINE, x + 8, y + 9, 24, 40);
  rect(ctx, lit ? "#d8ecf4" : "#6b7a8c", x + 9, y + 10, 22, 38);
  food(ctx, "noodles", x + 12, y + 13);
  food(ctx, "tea", x + 12, y + 31);
  if (!lit) {
    ctx.fillStyle = "rgba(60,66,86,0.45)";
    ctx.fillRect(x + 9, y + 10, 22, 38);
  }
  rect(ctx, OUTLINE, x + 8, y + 53, 24, 9);
  rect(ctx, lit ? "#8fd06a" : "#5b4a4e", x + 9, y + 54, 22, 7);
  rect(ctx, OUTLINE, x + 44, y + 12, 8, 50);
  rect(ctx, "#2c2436", x + 45, y + 13, 6, 48);
  const hy = Math.round(y + 12 + ease(down) * 36 + (down === 0 && !reduced ? Math.abs(Math.sin(clock * 3)) * 2 : 0));
  box(ctx, RED, x + 37, hy, 22, 12);
  rect(ctx, RED[1], x + 39, hy + 2, 18, 2);
}

/** Jai and the visitor's hero beside the counter, where the picture is wide. */
function helpers(ctx: Ctx, stage: Size, s: OrdersState, art: TownArt, heroIndex: number, clock: number, reduced: boolean) {
  const { top, pitch, cx } = layoutOf(stage);
  const room = cx(0) - pitch / 2;
  if (room < 40 || s.phase === "result") return;
  const glad = s.phase === "switch";
  const hurry = s.phase === "rush" || s.phase === "over";
  const beat = reduced ? 0 : clock;
  const hop = glad ? Math.round(Math.abs(Math.sin(beat * 8)) * 8) : hurry ? Math.round(Math.abs(Math.sin(beat * 7)) * 3) : 0;
  const foot = top + 132;
  const right = stage.w - Math.floor(room / 2);
  const left = Math.floor(room / 2);
  glow(ctx, OUTLINE, 0.35, left, foot, 15, 4);
  glow(ctx, OUTLINE, 0.35, right, foot, 15, 4);
  drawSheetFigure(ctx, art, HERO_CHOICES[heroIndex]?.sprite.sheet ?? "Warrior-Blue", left, foot - hop, "down", hurry ? beat * 8 : 0, 2);
  drawSheetFigure(ctx, art, jaiSheet(art), right, foot - (glad ? hop : 0), "down", hurry ? beat * 8 : 0, 2);
}

function hand(ctx: Ctx, stage: Size, target: StageRect, clock: number, reduced: boolean) {
  const bob = reduced ? 0 : Math.round(Math.abs(Math.sin(clock * 4)) * 3);
  // The fingertip on the lower middle of the thing, the hand below it.
  const x = clamp(Math.round(target.x + target.w / 2) - 4, 0, stage.w - 12);
  const y = clamp(Math.round(target.y + target.h * 0.62) + bob, 0, stage.h - 16);
  picture(ctx, "hand", HAND, HAND_COLORS, x, y);
}

export interface OrdersView {
  state: OrdersState;
  stage: Size;
  art: TownArt;
  heroIndex: number;
  /** The frame round what the main button does. */
  showCursor: boolean;
  /** The hand that helps who does nothing; Jai's own arrow takes its place in the guided steps. */
  showHand: boolean;
  fx: OrdersFx;
  streetLayer: Layer;
  counterLayer: Layer;
}

/** How many places the system's lamps have reached. */
function litPlaces(s: OrdersState): number {
  if (s.phase === "guide" || s.phase === "rush" || s.phase === "over") return 0;
  return s.phase === "switch" ? clamp(Math.floor((s.at - 0.5) / 0.3), 0, PLACES) : PLACES;
}

export function drawOrders(ctx: Ctx, v: OrdersView, clock: number, reduced: boolean) {
  const { state: s, stage, art, heroIndex, fx } = v;
  const { w, h } = stage;
  const size = `${w}x${h}`;
  const lit = litPlaces(s);
  v.streetLayer(ctx, size, w, h, (own) => {
    street(own, stage);
    scenery(own, stage, art);
    awning(own, stage);
  });
  queue(ctx, stage, art, s, clock, reduced, fx);
  if (s.phase === "result") finale(ctx, stage, s, art, heroIndex, clock, reduced);
  else s.places.forEach((p, i) => customer(ctx, stage, art, p, i, clock, reduced));
  v.counterLayer(ctx, `${size} ${lit}`, w, h, (own) => counter(own, stage, lit));
  helpers(ctx, stage, s, art, heroIndex, clock, reduced);
  s.places.forEach((p, i) => {
    place(ctx, stage, s, i, clock, reduced, fx, i < lit);
    const counts = s.phase === "rush" || s.phase === "flow";
    if (counts && waits(s, i)) patience(ctx, stage, p, i);
  });
  if (lit > 0) {
    // Lamps along the counter's edge, running while the system works.
    const y = h - CORE.h + KITCHEN - 3;
    for (let x = 4; x < w; x += 10) rect(ctx, (Math.floor(x / 10) + (reduced ? 0 : Math.floor(clock * 6))) % 3 ? "#5b7a4a" : "#c8ff9a", x, y, 3, 2);
  }
  if (s.phase === "over" || (s.phase === "switch" && s.at < 1.1)) {
    ctx.fillStyle = "rgba(28,18,34,0.45)";
    if (s.phase === "over") ctx.fillRect(0, 0, w, h);
    lever(ctx, stage, s.phase === "over" ? 0 : clamp(s.at / 0.35, 0, 1), s.phase === "over" && !reduced ? s.at / LEVER_COMES : 1, clock, reduced);
  }
  if (v.showCursor && (waits(s, s.cursor.place) || s.phase === "over")) {
    const target = targetRect(stage, s, s.cursor);
    if (s.cursor.item >= 0) {
      // A picture picked by key: a full frame, clear of Jai's own.
      rect(ctx, "rgba(246,185,59,0.35)", target.x, target.y, target.w, target.h);
      for (const [d, color] of [[0, OUTLINE], [1, "#ffffff"], [2, ALARM]] as const) {
        rect(ctx, color, target.x + d, target.y + d, target.w - 2 * d, 1);
        rect(ctx, color, target.x + d, target.y + target.h - 1 - d, target.w - 2 * d, 1);
        rect(ctx, color, target.x + d, target.y + d, 1, target.h - 2 * d);
        rect(ctx, color, target.x + target.w - 1 - d, target.y + d, 1, target.h - 2 * d);
      }
    } else corners(ctx, target, AMBER);
  }
  const at = v.showHand ? handAt(s) : null;
  if (at) hand(ctx, stage, targetRect(stage, s, at), clock, reduced);
}

