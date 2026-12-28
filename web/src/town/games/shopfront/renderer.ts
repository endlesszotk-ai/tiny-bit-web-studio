/**
 * The picture of the shopfront game: a street with the shop in the middle, the
 * people walking by, the sky, and three cards on the table below. After the
 * day it is the street with every front the player made.
 */
import type { TownArt } from "../../townArt.ts";
import type { Dir } from "../../townLogic.ts";
import { clamp } from "../kit.ts";
import { BRASS, CREAM, DARK_OAK, OAK, OUTLINE, PINE, SHADOW, STONE, box, glow, rect, steppedEllipse, type Ctx, type Tones } from "../kitArt.ts";
import type { Layer } from "../layer.ts";
import { archer, drawFigure, mage, warrior, type Look } from "../recast.ts";
import type { StageRange } from "../roomyStage.ts";
import { iconOf, type ClientId, type Part, type Sky } from "./clients.ts";
import { ICON, drawIcon } from "./icons.ts";
import type { ShopTarget } from "./lesson.ts";
import { ENTER, SPAWN_X, SULK, cardsOut, crowdSize, isDressed, skyOf, sulkOf, type ShopState, type Walker } from "./logic.ts";

export const RANGES: readonly StageRange[] = [{ minW: 172, minH: 188, maxW: 640, maxH: 250 }];

export interface Size {
  w: number;
  h: number;
}
export interface Rect extends Size {
  x: number;
  y: number;
}

const TRAY_H = 58;
/** Pavement in front of the shop. */
const PAVE_H = 28;
const SHOP_W = 116;
/** Where people walk, below the shop's foot. */
const FOOT = 16;
const PEOPLE = 2;
/** From one shop's middle to the next on the street of the day. */
const SHOP_STEP = 150;

export interface Layout extends Size {
  cx: number;
  /** The shop's foot. */
  base: number;
  parts: Readonly<Record<Part, Rect>>;
  card: (i: number) => Rect;
  cards: Rect;
}

const partsAt = (cx: number, base: number): Record<Part, Rect> => ({
  sign: { x: cx - 48, y: base - 92, w: 96, h: 22 },
  pic: { x: cx - 53, y: base - 57, w: 42, h: 41 },
  btn: { x: cx - 8, y: base - 53, w: 43, h: 33 },
});

export function layoutOf({ w, h }: Size): Layout {
  const cx = Math.floor(w / 2);
  const base = h - TRAY_H - PAVE_H;
  const cw = Math.min(62, Math.floor((w - 8) / 3) - 2);
  const left = cx - Math.floor((cw * 3 + 6) / 2);
  const card = (i: number) => ({ x: left + i * (cw + 3), y: h - TRAY_H + 4, w: cw, h: TRAY_H - 6 });
  return { w, h, cx, base, parts: partsAt(cx, base), card, cards: { ...card(0), w: cw * 3 + 6 } };
}

/** What Jai points at. */
export function targetRect(l: Layout, s: ShopState, target: ShopTarget): Rect & { plain?: boolean } {
  // No arrow: it would stand over the middle card as if that were the answer.
  if (target === "cards") return { ...l.cards, plain: true };
  if (typeof target === "string") return l.parts[target];
  const x = l.cx + (s.walkers[target.walker]?.x ?? SPAWN_X);
  return { x: clamp(x - 15, 1, l.w - 31), y: l.base + FOOT - 60, w: 30, h: 62 };
}

// ------------------------------------------------------------------ people

const base = (hair: Readonly<Record<string, string>>): Look => ({ sheet: "Character-Base", colors: hair });
const WALKERS: readonly Look[] = [
  archer(["#e6788a", "#c24d5e", "#8f3040", "#5e1f2b"]),
  mage(["#6fb0e8", "#3c74c4", "#28529a", "#16305e"]),
  warrior(["#f6d46a", "#e0a02c", "#a8741c", "#6e4a10"]),
  archer(["#93c96f", "#5b8f3f", "#3d6b2a", "#24421a"]),
  mage(["#ffb06a", "#d9702e", "#9c4a1a", "#5e2a0e"]),
  warrior(["#e59ad0", "#b45a9c", "#7a3568", "#481c3c"]),
  archer(["#d5bd8a", "#a88550", "#73582f", "#46351b"]),
];
const KEEPERS: Readonly<Record<ClientId, Look>> = {
  baker: mage(["#ffffff", "#f3dfe6", "#d3a8b8", "#8f6474"]),
  barber: warrior(["#8fcbe6", "#4a8fb0", "#2a5a72", "#173644"]),
  cook: mage(["#ffffff", "#e8ddc6", "#bcab88", "#7a6c50"]),
  toys: archer(["#f2929e", "#d04c5c", "#8f2c3c", "#5a1824"]),
  coats: mage(["#ffe27a", "#e0a02c", "#a8741c", "#6e4a10"]),
  florist: archer(["#ffc0dc", "#e07aa8", "#a84c78", "#6a2a48"]),
  cats: archer(["#f8c98a", "#e0954a", "#a85f2c", "#6a3816"]),
  fruit: base({ "#d97f40": "#5b9a3f", "#f7d099": "#a6d68c", "#aa5a33": "#3d6b2a", "#fae7b5": "#cbeeb0", "#f6a954": "#7cbc5a", "#84482a": "#2a4a1c" }),
  fans: mage(["#b98ae8", "#7d4fb4", "#573382", "#331c52"]),
};
/** Awning and door of each shop. */
const PAINT: Readonly<Record<ClientId, readonly [string, string]>> = {
  baker: ["#c8743c", "#f1e7d0"],
  barber: ["#3c74c4", "#f1e7d0"],
  cook: ["#b04a3e", "#ffd98a"],
  toys: ["#8763bd", "#ffd98a"],
  coats: ["#e0a02c", "#5f6278"],
  florist: ["#d0608e", "#f1e7d0"],
  cats: ["#d9803c", "#fff8ea"],
  fruit: ["#5b8f3f", "#f1e7d0"],
  fans: ["#573382", "#f2929e"],
};

function figure(ctx: Ctx, art: TownArt, look: Look, x: number, foot: number, facing: Dir, step: number) {
  steppedEllipse(ctx, SHADOW, Math.round(x), Math.round(foot) - 1, 11, 3);
  drawFigure(ctx, art, look, x, foot, facing, step, PEOPLE);
}

/** A thought or word over a head: `point` is where it comes from. */
function bubble(ctx: Ctx, x: number, y: number, pointX: number, border = OUTLINE) {
  rect(ctx, border, x + 1, y, 24, 24);
  rect(ctx, border, x, y + 1, 26, 22);
  rect(ctx, "#fffdf6", x + 1, y + 1, 24, 22);
  rect(ctx, border, pointX - 2, y + 23, 5, 3);
  rect(ctx, "#fffdf6", pointX - 1, y + 22, 3, 3);
}

function cross(ctx: Ctx, x: number, y: number, size: number, thick = 3) {
  for (const [color, grow] of [[OUTLINE, 1], ["#d62f3f", 0]] as const) {
    for (let i = -grow; i < size + grow; i += 1) {
      rect(ctx, color, x + i - grow, y + i, thick + 2 * grow, 1);
      rect(ctx, color, x + size - 1 - i - grow, y + i, thick + 2 * grow, 1);
    }
  }
}

function tickMark(ctx: Ctx, x: number, y: number) {
  const steps = [[0, 4], [1, 5], [2, 6], [3, 5], [4, 4], [5, 3], [6, 2], [7, 1]] as const;
  for (const [dx, dy] of steps) rect(ctx, OUTLINE, x + dx - 1, y + dy - 1, 4, 5);
  for (const [dx, dy] of steps) rect(ctx, "#7fd15a", x + dx, y + dy, 2, 3);
}

// ------------------------------------------------------------------ the shop

export interface Marks {
  /** Seconds since a card was hung on each part. */
  hung: Readonly<Record<Part, number>>;
  /** Seconds since each part was seen and liked, or refused. */
  liked: Readonly<Record<Part, number>>;
  refused: Readonly<Record<Part, number>>;
}
const NONE: Marks["hung"] = { sign: Infinity, pic: Infinity, btn: Infinity };
const STILL: Marks = { hung: NONE, liked: NONE, refused: NONE };

interface Front {
  client: ClientId;
  up: ShopState["up"];
  sky: Sky;
  open: boolean;
  /** Seconds since the door was last pushed. */
  door: number;
}

const FACADE: Tones = ["#d8c4a0", "#efe0c0", "#a68f6c"];

function drawShop(ctx: Ctx, cx: number, foot: number, front: Front, marks: Marks, reduced: boolean) {
  const left = cx - SHOP_W / 2;
  const parts = partsAt(cx, foot);
  const [paint, stripe] = PAINT[front.client];
  const night = front.sky === "night";
  // Wall, plinth and corner posts.
  box(ctx, FACADE, left, foot - 72, SHOP_W, 72);
  for (let y = foot - 58; y < foot - 10; y += 8) rect(ctx, "#cdb78f", left + 4, y, SHOP_W - 8, 1);
  box(ctx, STONE, left - 2, foot - 9, SHOP_W + 4, 9);
  box(ctx, OAK, left - 2, foot - 72, 5, 64);
  box(ctx, OAK, left + SHOP_W - 3, foot - 72, 5, 64);
  // The awning.
  rect(ctx, OUTLINE, left - 5, foot - 71, SHOP_W + 10, 13);
  for (let i = 0; i < Math.ceil((SHOP_W + 8) / 8); i += 1) {
    const x = left - 4 + i * 8;
    const w = Math.min(8, left + SHOP_W + 4 - x);
    const c = i % 2 ? stripe : paint;
    rect(ctx, c, x, foot - 70, w, 9);
    if (w > 2) rect(ctx, c, x + 1, foot - 61, w - 2, 2);
  }
  rect(ctx, "rgba(255,255,255,0.25)", left - 4, foot - 70, SHOP_W + 8, 1);
  rect(ctx, SHADOW, left + 3, foot - 58, SHOP_W - 6, 3);
  if (front.sky === "snow") {
    rect(ctx, "#ffffff", left - 5, foot - 73, SHOP_W + 10, 3);
    for (let i = 0; i < 9; i += 1) rect(ctx, "#ffffff", left + i * 13, foot - 71, 6, 3);
  }

  const nudge = (part: Part) => (!reduced && marks.refused[part] < 0.5 ? (Math.floor(marks.refused[part] * 16) % 2 ? 1 : -1) : 0);
  const drop = (part: Part) => (reduced ? 0 : -Math.round(6 * Math.max(0, 1 - marks.hung[part] / 0.14)));

  // The board.
  const { sign, pic, btn } = parts;
  if (front.up.sign) {
    const x = sign.x + nudge("sign");
    const y = sign.y + drop("sign");
    rect(ctx, OUTLINE, x + 14, sign.y + sign.h - 2, 2, 4);
    rect(ctx, OUTLINE, x + sign.w - 16, sign.y + sign.h - 2, 2, 4);
    box(ctx, DARK_OAK, x, y, sign.w, sign.h);
    box(ctx, PINE, x + 2, y + 2, sign.w - 4, sign.h - 4);
    drawIcon(ctx, iconOf(front.up.sign), x + 4, y + 2);
    drawIcon(ctx, iconOf(front.up.sign), x + sign.w - 22, y + 2);
  } else emptyPlace(ctx, sign);

  // The window with its picture.
  box(ctx, DARK_OAK, pic.x, pic.y, pic.w, pic.h);
  if (front.up.pic) {
    const x = pic.x + nudge("pic");
    rect(ctx, night ? "#fff0b8" : "#fbf3e0", x + 2, pic.y + 2, pic.w - 4, pic.h - 4);
    drawIcon(ctx, iconOf(front.up.pic), x + 3, pic.y + 3 + drop("pic"), 2);
  } else {
    rect(ctx, "#4d5a74", pic.x + 2, pic.y + 2, pic.w - 4, pic.h - 4);
    rect(ctx, "#6b7a98", pic.x + 6, pic.y + 4, 3, pic.h - 12);
  }

  // The door.
  const door = { x: cx + 37, y: foot - 45, w: 19, h: 45 };
  box(ctx, OAK, door.x, door.y, door.w, door.h);
  if (front.door < ENTER) {
    rect(ctx, "#ffdf8a", door.x + 2, door.y + 2, door.w - 4, door.h - 2);
    box(ctx, PINE, door.x + 1, door.y + 2, 5, door.h - 2);
  } else {
    box(ctx, front.open ? PINE : DARK_OAK, door.x + 2, door.y + 2, door.w - 4, door.h - 2);
    rect(ctx, BRASS[1], door.x + door.w - 6, door.y + 24, 2, 3);
    if (!front.open) {
      rect(ctx, OUTLINE, door.x + 4, door.y + 10, door.w - 8, 7);
      rect(ctx, CREAM[0], door.x + 5, door.y + 11, door.w - 10, 5);
    }
  }

  // The board by the door, on two strings.
  if (front.up.btn) {
    const x = btn.x + nudge("btn");
    const y = btn.y + drop("btn");
    for (const at of [7, btn.w - 8]) rect(ctx, OUTLINE, btn.x + at, btn.y - 5, 1, 6);
    rect(ctx, OUTLINE, x, y, btn.w, btn.h);
    rect(ctx, "#f1b56e", x + 1, y + 1, btn.w - 2, btn.h - 2);
    rect(ctx, "#ffdba6", x + 1, y + 1, btn.w - 2, 1);
    drawIcon(ctx, iconOf(front.up.btn), x + Math.floor((btn.w - ICON) / 2), y + 1);
  } else emptyPlace(ctx, btn);

  // What a passer-by thought of each part.
  for (const part of ["sign", "pic", "btn"] as const) {
    const r = parts[part];
    if (marks.refused[part] < SULK) cross(ctx, r.x + Math.floor(r.w / 2) - 8, r.y + Math.floor(r.h / 2) - 9, 16);
    else if (marks.liked[part] < 0.7) tickMark(ctx, r.x + r.w - 9, r.y - 2);
  }
}

/** A dashed frame where something is missing. */
function emptyPlace(ctx: Ctx, r: Rect) {
  rect(ctx, "rgba(28,18,34,0.18)", r.x, r.y, r.w, r.h);
  for (let x = 0; x < r.w; x += 8) {
    rect(ctx, "#6a4234", r.x + x, r.y, Math.min(4, r.w - x), 2);
    rect(ctx, "#6a4234", r.x + x, r.y + r.h - 2, Math.min(4, r.w - x), 2);
  }
  for (let y = 0; y < r.h; y += 8) {
    rect(ctx, "#6a4234", r.x, r.y + y, 2, Math.min(4, r.h - y));
    rect(ctx, "#6a4234", r.x + r.w - 2, r.y + y, 2, Math.min(4, r.h - y));
  }
}

// ------------------------------------------------------------------ street and sky

const SKY: Readonly<Record<Sky, readonly [string, string, string]>> = {
  day: ["#a9d3e8", "#cfe8ee", "#8f8a86"],
  sun: ["#7cc4ee", "#ffeab0", "#b79f78"],
  snow: ["#9fb0c6", "#d3dde8", "#dfe7f1"],
  rain: ["#5d6b82", "#8593a6", "#5e6472"],
  night: ["#1a2145", "#343c70", "#3c3f5c"],
};

function drawStreet(ctx: Ctx, w: number, foot: number, bottom: number, sky: Sky, cx: number) {
  const [top, low, ground] = SKY[sky];
  rect(ctx, top, 0, 0, w, foot);
  rect(ctx, low, 0, foot - 60, w, 60);
  for (let i = 0; i < 6; i += 1) rect(ctx, i % 2 ? low : top, 0, foot - 60 - i * 3, w, 2);
  // Clouds, where there is room for them.
  if (sky === "day" || sky === "sun") {
    for (let x = 14, i = 0; x < w; x += 78, i += 1) {
      const y = 20 + ((i * 13) % 22);
      if (y > foot - 104) continue;
      steppedEllipse(ctx, "#f4fbfd", x, y, 13, 5);
      steppedEllipse(ctx, "#ffffff", x + 9, y - 3, 9, 5);
    }
  }
  // Roofs far away.
  const far = { day: "#93b0ad", sun: "#c9b98e", snow: "#b4c2d2", rain: "#4c586c", night: "#232a52" }[sky];
  for (let x = -30; x < w; x += 46) {
    for (let i = 0; i < 14; i += 1) rect(ctx, far, x + i, foot - 54 + 13 - i, 46 - 2 * i, 1);
    rect(ctx, far, x, foot - 41, 46, 41);
    if (sky === "night") rect(ctx, "#ffd76a", x + 14, foot - 32, 4, 5);
  }
  // Cobbles.
  rect(ctx, ground, 0, foot, w, bottom - foot);
  const joint = { day: "#75716f", sun: "#9a835f", snow: "#c6d2e0", rain: "#494e5c", night: "#2b2e49" }[sky];
  for (let y = foot, row = 0; y < bottom; y += 7, row += 1) {
    rect(ctx, joint, 0, y, w, 1);
    for (let x = (row % 2) * 7 - ((cx % 14) + 14); x < w; x += 14) rect(ctx, joint, x, y, 1, 7);
  }
  rect(ctx, OUTLINE, 0, foot, w, 1);
}

/** A hedge on each side, where people come from and go to. */
function drawHedge(ctx: Ctx, x: number, bottom: number, sky: Sky) {
  const [dark, mid, light] = sky === "snow" ? ["#8ea6b8", "#dfe9f3", "#ffffff"] : sky === "night" ? ["#16303a", "#1f4648", "#2f5f58"] : ["#3d6b2a", "#5b8f3f", "#93c96f"];
  rect(ctx, OUTLINE, x - 1, bottom - 63, 46, 64);
  rect(ctx, dark, x, bottom - 62, 44, 62);
  for (let i = 0; i < 22; i += 1) {
    const px = x + ((i * 17) % 38);
    const py = bottom - 60 + ((i * 23) % 54);
    rect(ctx, mid, px, py, 6, 4);
    rect(ctx, light, px + 1, py, 3, 1);
  }
}

/** Falling and shining things, over the street only. */
function drawWeather(ctx: Ctx, w: number, bottom: number, sky: Sky, clock: number, reduced: boolean) {
  const t = reduced ? 0 : clock;
  if (sky === "sun") {
    const x = w - 26;
    glow(ctx, "#fff4c8", 0.5, x, 22, 20, 20);
    steppedEllipse(ctx, "#ffd23c", x, 22, 11, 11);
    steppedEllipse(ctx, "#fff0a0", x - 2, 20, 6, 6);
    const long = Math.floor(t * 2) % 2;
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      rect(ctx, "#ffd23c", Math.round(x + Math.cos(a) * (15 + long)) - 1, Math.round(22 + Math.sin(a) * (15 + long)) - 1, 3, 3);
    }
  }
  if (sky === "snow" || sky === "rain") {
    const count = Math.round(w / (sky === "snow" ? 4 : 3));
    for (let i = 0; i < count; i += 1) {
      const speed = sky === "snow" ? 22 + (i % 5) * 5 : 150 + (i % 4) * 25;
      const y = (i * 37 + t * speed) % (bottom + 8);
      const x = (i * 53 + (sky === "snow" ? Math.sin(t + i) * 5 : -t * 30)) % w;
      const px = Math.round(((x % w) + w) % w);
      if (sky === "snow") rect(ctx, "#ffffff", px, Math.round(y) - 4, i % 3 ? 2 : 3, i % 3 ? 2 : 3);
      else rect(ctx, "#a8c8f0", px, Math.round(y) - 8, 1, 7);
    }
  }
}

/** Night falls over the street, but not on what is lit. */
function drawNight(ctx: Ctx, w: number, bottom: number, cx: number, foot: number) {
  ctx.fillStyle = "rgba(16,20,58,0.42)";
  const { sign, pic, btn } = partsAt(cx, foot);
  const lit = { x: sign.x - 2, y: sign.y - 1, w: sign.w + 4, h: pic.y + pic.h - sign.y + 2 };
  ctx.fillRect(0, 0, w, lit.y);
  ctx.fillRect(0, lit.y, lit.x, lit.h);
  ctx.fillRect(lit.x + lit.w, lit.y, w - lit.x - lit.w, lit.h);
  ctx.fillRect(0, lit.y + lit.h, w, bottom - lit.y - lit.h);
  glow(ctx, "#ffdf8a", 0.16, cx, foot + 10, 60, 12);
  rect(ctx, "rgba(255,223,138,0.12)", btn.x, btn.y, btn.w, btn.h);
  for (let i = 0; i < 14; i += 1) rect(ctx, "#fff4c8", (i * 67 + 11) % w, (i * 29 + 5) % Math.max(20, foot - 100), 1, 1);
}

// ------------------------------------------------------------------ one frame

export interface Fx extends Marks {
  now: number;
  phaseAt: number;
  newsAt: number;
  windAt: number;
  doorAt: number;
  hangAt: Record<Part, number>;
  likeAt: Record<Part, number>;
  refuseAt: Record<Part, number>;
}
const never = (): Record<Part, number> => ({ sign: -9, pic: -9, btn: -9 });
export const newFx = (): Fx => ({ ...STILL, now: 0, phaseAt: 0, newsAt: -9, windAt: -9, doorAt: -9, hangAt: never(), likeAt: never(), refuseAt: never() });

export interface Scene {
  state: ShopState;
  layout: Layout;
  art: TownArt;
  fx: Fx;
  street: Layer;
  /** What Jai points at, so the picture leaves its own marks out. */
  guided: boolean;
}

const since = (fx: Fx, at: Record<Part, number>): Record<Part, number> => ({ sign: fx.now - at.sign, pic: fx.now - at.pic, btn: fx.now - at.btn });

function drawWalker(ctx: Ctx, { state: s, layout: l, art }: Scene, w: Walker, clock: number, reduced: boolean) {
  if (w.fate === "gone" || (w.fate === "in" && w.t > ENTER)) return;
  const look = WALKERS[w.look % WALKERS.length];
  const lane = (w.id % 3) * 3 - 2;
  let x = l.cx + w.x;
  let foot = l.base + FOOT + lane;
  const loaded = s.client === "florist" && w.want === "deliver";
  const mood = w.why?.mood;
  const sulking = w.fate === "away" && w.t < sulkOf(s);
  const moving = (w.fate === "coming" && w.t === 0 && !(w.leg === 0 && w.x >= -70)) || (w.fate === "away" && !sulking);
  let facing: Dir = "right";
  if (w.fate === "in") {
    facing = "up";
    foot -= Math.round((w.t / ENTER) * (FOOT + lane + 1));
  } else if (sulking) facing = "down";
  else if (!moving) facing = "up";
  const stride = moving || w.fate === "in" ? clock * (mood === "run" && !sulking ? 14 : 7) : 0;
  if (sulking && mood === "shiver" && !reduced) x += Math.floor(clock * 18) % 2 ? 1 : -1;
  if (sulking && mood === "run" && w.t < 0.3 && !reduced) foot -= 5;
  if (w.fate === "in") {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, l.base - 44, l.w, 200);
    ctx.clip();
  }
  figure(ctx, art, look, x, foot, facing, stride);
  if (loaded) {
    const fall = mood === "drop" ? Math.round(Math.min(18, w.t * 60)) : 0;
    drawIcon(ctx, "boxes", x - 3 + (fall ? 8 : 0), Math.min(foot - 17, foot - 34 + fall));
  }
  if (w.fate === "in") {
    ctx.restore();
    return;
  }
  const head = foot - 36;
  if (sulking) {
    if (mood === "love") {
      for (let i = 0; i < 3; i += 1) drawIcon(ctx, "heart", x - 16 + i * 10, head - 18 - (reduced ? i * 4 : (w.t * 14 + i * 7) % 20));
      return;
    }
    const bx = Math.round(clamp(x - (w.leg === 0 ? 13 : 34), 1, l.w - 28));
    bubble(ctx, bx, head - 22, Math.round(clamp(x - 6, bx + 5, bx + 20)), "#d62f3f");
    const card = w.why?.card;
    if (card) {
      drawIcon(ctx, iconOf(card), bx + 4, head - 19);
      cross(ctx, bx + 8, head - 16, 10, 2);
    } else {
      for (let i = 0; i < 3; i += 1) rect(ctx, OUTLINE, bx + 6 + i * 5, head - 11, 3, 3);
    }
    if (mood === "melt" || mood === "shiver") {
      const color = mood === "melt" ? "#6aa8e8" : "#a8d4ff";
      for (let i = 0; i < 3; i += 1) rect(ctx, color, x + 8 + i * 3, head + 4 + ((i * 5 + Math.floor(reduced ? 0 : clock * 12)) % 10), 2, 3);
    }
    return;
  }
  if (w.fate !== "coming" || loaded) return;
  // What they are thinking of, until they have seen the picture. A bubble always means just that.
  const thinks = s.client === "toys" || s.client === "fruit" || s.client === "baker";
  // Not while the shopkeeper speaks: one bubble at a time.
  if (thinks && w.leg <= 1 && x > -8 && !(s.phase === "dress" && s.up.sign === null)) {
    // Beside the window, not over it.
    const bx = Math.round(clamp(x - 13 - 1.4 * Math.max(0, w.x + 58), 1, l.w - 28));
    bubble(ctx, bx, head - 24, Math.round(clamp(x, bx + 5, bx + 20)));
    drawIcon(ctx, iconOf(w.want), bx + 4, head - 21);
  }
}

/** One small head per person: still to come, in the shop, or walked past. */
function drawHeads(ctx: Ctx, l: Layout, s: ShopState) {
  const n = crowdSize(s);
  const left = l.cx - Math.floor((n * 11 + 6) / 2);
  rect(ctx, "rgba(28,18,34,0.72)", left, 1, n * 11 + 6, 12);
  for (let i = 0; i < n; i += 1) {
    const w = s.walkers[i];
    const x = left + 4 + i * 11;
    const inside = w?.fate === "in";
    const lost = w?.fate === "away" || w?.fate === "gone";
    const skin = inside ? "#ffd23c" : lost ? "#5d5666" : "#d9d3c4";
    // Head and shoulders, so it reads as a person.
    rect(ctx, skin, x + 2, 2, 5, 5);
    rect(ctx, skin, x + 1, 3, 7, 3);
    rect(ctx, inside ? "#5b8f3f" : skin, x + 1, 8, 7, 4);
    rect(ctx, inside ? "#5b8f3f" : skin, x, 9, 9, 3);
    if (inside) {
      rect(ctx, OUTLINE, x + 2, 3, 1, 1);
      rect(ctx, OUTLINE, x + 6, 3, 1, 1);
      rect(ctx, OUTLINE, x + 2, 5, 1, 1);
      rect(ctx, OUTLINE, x + 6, 5, 1, 1);
      rect(ctx, OUTLINE, x + 3, 6, 3, 1);
    } else if (lost) cross(ctx, x + 1, 3, 6, 1);
  }
}

function drawCards(ctx: Ctx, { state: s, layout: l }: Scene, clock: number, reduced: boolean) {
  const y = l.h - TRAY_H;
  rect(ctx, OUTLINE, 0, y, l.w, TRAY_H);
  rect(ctx, DARK_OAK[0], 0, y + 2, l.w, TRAY_H - 2);
  rect(ctx, DARK_OAK[1], 0, y + 2, l.w, 1);
  for (let x = 23; x < l.w; x += 46) rect(ctx, DARK_OAK[2], x, y + 3, 1, TRAY_H);
  if (!cardsOut(s)) {
    // Nothing to take: between two shops, or while there is only something to watch.
    return;
  }
  s.cards[s.part].forEach((card, i) => {
    const r = l.card(i);
    const hung = s.up[s.part] === card;
    const pointed = s.cursor === i;
    // Untouched cards hop one after the other: they can be taken.
    const idle = s.phase === "dress" && s.up[s.part] === null && s.cursor === null && !reduced;
    const hop = pointed ? -4 : idle && Math.floor(clock * 2.5) % 5 === i ? -2 : hung ? -2 : 0;
    const top = r.y + hop;
    rect(ctx, SHADOW, r.x + 2, r.y + 3, r.w, r.h);
    rect(ctx, hung || pointed ? "#ffb84a" : OUTLINE, r.x - 1, top - 1, r.w + 2, r.h + 2);
    if (pointed) rect(ctx, "#ffffff", r.x, top, r.w, r.h);
    rect(ctx, pointed ? "#ffb84a" : OUTLINE, r.x + 1, top + 1, r.w - 2, r.h - 2);
    const paper = { sign: "#d9a86c", pic: "#fbf3e0", btn: "#f1b56e" }[s.part];
    rect(ctx, paper, r.x + 2, top + 2, r.w - 4, r.h - 4);
    rect(ctx, "rgba(255,255,255,0.4)", r.x + 2, top + 2, r.w - 4, 1);
    drawIcon(ctx, iconOf(card), r.x + Math.floor((r.w - ICON * 2) / 2), top + 3, 2);
  });
}

/** The part whose cards lie on the table. */
function drawChosen(ctx: Ctx, r: Rect, clock: number, reduced: boolean, loud: boolean) {
  if (loud && !reduced && Math.floor(clock * 3) % 2) return;
  for (const [x, y, w, h] of [[r.x - 3, r.y - 3, r.w + 6, 2], [r.x - 3, r.y + r.h + 1, r.w + 6, 2], [r.x - 3, r.y - 3, 2, r.h + 6], [r.x + r.w + 1, r.y - 3, 2, r.h + 6]] as const) {
    rect(ctx, "#ffb84a", x, y, w, h);
  }
}

export function drawShopfront(ctx: Ctx, scene: Scene, clock: number, reduced: boolean) {
  const { state: s, layout: l, art, fx, street } = scene;
  if (s.phase === "result") {
    drawDay(ctx, scene, clock, reduced);
    return;
  }
  const sky = skyOf(s);
  const bottom = l.h - TRAY_H;
  street(ctx, `${sky}`, l.w, l.h, (c) => drawStreet(c, l.w, l.base, bottom, sky, l.cx));
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, l.w, bottom);
  ctx.clip();
  const marks: Marks = { hung: since(fx, fx.hangAt), liked: since(fx, fx.likeAt), refused: since(fx, fx.refuseAt) };
  // The cross stays until the front comes down.
  if (s.redo && s.lastMiss && s.lastMiss.part !== "closed") marks.refused = { ...marks.refused, [s.lastMiss.part]: Math.min(marks.refused[s.lastMiss.part], SULK - 0.01) };
  const quiet = s.phase === "quiet";
  const up = quiet ? { sign: null, pic: null, btn: null } : s.up;
  drawShop(ctx, l.cx, l.base, { client: s.client, up, sky, open: s.phase !== "dress", door: fx.now - fx.doorAt }, marks, reduced);
  if (!scene.guided && cardsOut(s) && !(s.phase === "dress" && isDressed(s))) {
    drawChosen(ctx, l.parts[s.part], clock, reduced, s.up[s.part] === null);
  }

  // The board that the wind took.
  const blown = fx.now - fx.windAt;
  if (blown < 0.9) {
    const p = blown / 0.9;
    const x = l.parts.sign.x + p * 90;
    box(ctx, PINE, Math.round(x), Math.round(l.parts.sign.y - Math.sin(p * Math.PI) * 14 + p * 70), 60, 14);
  }

  // The shopkeeper beside the shop.
  const news = fx.now - fx.newsAt;
  const excited = news < 2.2 || s.phase === "cheer";
  const hop = excited && !reduced ? Math.abs(Math.round(Math.sin(clock * 9) * 6)) : 0;
  const kx = l.cx + 71;
  figure(ctx, art, KEEPERS[s.client], kx, l.base + 6 - hop, "down", 0);
  // An apron, so the shopkeeper is not taken for a customer.
  rect(ctx, "#fff8ea", kx - 5, l.base - 6 - hop, 10, 7);
  rect(ctx, "#cdbd9d", kx - 5, l.base - hop, 10, 1);
  if (s.phase === "dress" && s.up.sign === null) {
    // They are the one who speaks.
    bubble(ctx, kx - 13, l.base - 58, kx);
    for (let i = 0; i < 3; i += 1) rect(ctx, OUTLINE, kx - 7 + i * 5, l.base - 48 - (!reduced && Math.floor(clock * 3) % 4 === i ? 2 : 0), 3, 3);
  }
  if (news < 2.2) {
    bubble(ctx, kx - 13, l.base - 58 - hop, kx, "#d9803c");
    rect(ctx, "#d62f3f", kx - 2, l.base - 53 - hop, 4, 9);
    rect(ctx, "#d62f3f", kx - 2, l.base - 41 - hop, 4, 3);
  }

  if (s.phase === "cheer") {
    const n = Math.min(4, s.cameIn);
    for (let i = 0; i < n; i += 1) {
      const x = l.cx - 58 + i * 28;
      const up2 = reduced ? 0 : Math.abs(Math.round(Math.sin(clock * 7 + i) * 5));
      figure(ctx, art, WALKERS[s.walkers.filter((w) => w.fate === "in")[i].look % WALKERS.length], x, l.base + FOOT + 4 - up2, "down", 0);
      drawIcon(ctx, "heart", x - 9, l.base + FOOT - 52 - up2);
    }
    for (let i = 0; i < 26; i += 1) {
      const fall = reduced ? i * 3 : ((clock - fx.phaseAt) * 34 + i * 11) % (l.base + 10);
      rect(ctx, ["#ffd23c", "#f2929e", "#83b2f0", "#93c96f"][i % 4], (i * 47 + 9) % l.w, Math.round(fall), 3, 2);
    }
  } else if (!quiet) {
    // The nearer to the player, the later drawn.
    for (const w of [...s.walkers].sort((a, b) => (a.id % 3) - (b.id % 3))) drawWalker(ctx, scene, w, clock, reduced);
  }
  drawHedge(ctx, l.cx - 142, bottom, sky);
  drawHedge(ctx, l.cx + 98, bottom, sky);
  if (sky === "night") drawNight(ctx, l.w, bottom, l.cx, l.base);
  drawWeather(ctx, l.w, bottom, sky, clock, reduced);
  drawHeads(ctx, l, s);
  ctx.restore();
  drawCards(ctx, scene, clock, reduced);
}

/** The street at dusk with every front of the day; on a narrow screen it passes by. */
function drawDay(ctx: Ctx, { state: s, layout: l, art, fx }: Scene, clock: number, reduced: boolean) {
  const foot = l.h - 40;
  drawStreet(ctx, l.w, foot, l.h, "night", 0);
  steppedEllipse(ctx, "#fff4c8", l.w - 24, 20, 9, 9);
  steppedEllipse(ctx, SKY.night[0], l.w - 20, 17, 8, 8);
  for (let i = 0; i < l.w / 9; i += 1) rect(ctx, "#fff4c8", (i * 67 + 11) % l.w, (i * 29 + 5) % Math.max(16, foot - 100), 1, 1);
  const fronts = s.fronts;
  const n = Math.max(1, fronts.length);
  const room = (n - 1) * SHOP_STEP;
  const wide = l.w >= room + SHOP_W + 20;
  const t = clock - fx.phaseAt;
  // Stand at each shop for a while, then walk on.
  const beat = 2.6;
  const at = Math.floor(t / beat) % n;
  const p = reduced ? 0 : clamp(((t % beat) - (beat - 0.7)) / 0.7, 0, 1);
  const camera = wide ? room / 2 : (at + (at === n - 1 ? -p * (n - 1) : p)) * SHOP_STEP;
  fronts.forEach((front, i) => {
    const cx = Math.round(l.w / 2 + i * SHOP_STEP - camera);
    if (cx < -SHOP_W || cx > l.w + SHOP_W) return;
    drawShop(ctx, cx, foot, { client: front.client, up: front.up, sky: "night", open: true, door: Infinity }, STILL, reduced);
    figure(ctx, art, KEEPERS[front.client], cx + 71, foot + 6, "down", 0);
    for (let k = 0; k < Math.min(3, front.count); k += 1) {
      const hop = reduced ? 0 : Math.abs(Math.round(Math.sin(clock * 5 + k * 2 + i) * 3));
      figure(ctx, art, WALKERS[(i * 3 + k) % WALKERS.length], cx - 44 + k * 30, foot + 22 - hop, "down", 0);
    }
  });
  if (fronts.length === 0) drawShop(ctx, Math.round(l.w / 2), foot, { client: s.client, up: s.up, sky: "night", open: true, door: Infinity }, STILL, reduced);
}
