/**
 * Renderer for the lantern festival fishing mini-game
 * (docs/FESTIVAL_FISHING_DESIGN.md sections 3-5).
 * View from behind the hero across the pond: far bank at top, shore at bottom.
 * No DOM access at import time; all fillRect coordinates are integers.
 */
import type { TownArt } from "../../townArt.ts";
import { HERO_CHOICES, spriteFrame } from "../../townCast.ts";
import type { Season } from "../../townLogic.ts";
import { clamp, ease } from "../kit.ts";
import { OUTLINE, glow, rect, sparkle, spoke, type Ctx } from "../kitArt.ts";
import type { Layer } from "../layer.ts";
import { drawSheetFigure } from "../recast.ts";
import type { StageRange } from "../roomyStage.ts";
import type { Size, StageRect } from "../shell.ts";
import { BOBBER, BOBBER_COLORS, drawRod, pixelLine } from "../../rodArt.ts";
import type { Tier } from "./fish.ts";
import { FISH_ART, drawFish } from "./fishArt.ts";
import type { Move } from "./habits.ts";
import type { KeptFish } from "./keep.ts";
import {
  CAST_SECONDS,
  CLOSE_AIM_DIST,
  REVEAL_SECONDS,
  TENSION_GOOD_MIN,
  TENSION_RED,
  isNibbling,
  shadowAt,
  tensionBand,
  type FishingState,
} from "./logic.ts";

export const RANGES: readonly StageRange[] = [{ minW: 144, minH: 146, maxW: 720, maxH: 240 }];

const GRASS_NORMAL = ["#7fa650", "#9cc065", "#5f8440"] as const;
const GRASS_WINTER = ["#dfe8ee", "#f6fbff", "#b9c9d6"] as const;
const WATER_COLOR = "#3f8a9c";
const WATER_SHADOW = "#2f7288";
const RIPPLE_COLOR = "#54a3b0";
const DIRT_COLOR = "#6a4c34";
const LILY_BODY = "#4f8a4a";
const LILY_LIT = "#7fb35a";
const AMBER = "#f6d46a";
const ALARM = "#d0503f";
const RED_LINE = "#ff5a48";
const NIBBLE_RING = "#bfe0f2";
const STAR_OFF = "#5f6278";

const SHADOW_SIZE: Readonly<Record<Tier, readonly [w: number, h: number]>> = {
  1: [14, 5],
  2: [19, 7],
  3: [25, 9],
  4: [33, 11],
};

const LOST_SECONDS = 0.6;

/** Moments on the clock that the drawing reacts to (state.t stops in caught/lost). */
export interface FishingFx {
  now: number;
  phaseAt: number;
}

/** State of the "bucket full" replacement overlay. */
export interface FishingPick {
  bucket: readonly KeptFish[];
  fresh: KeptFish;
  /** -1 means no slot is selected. */
  cursor: number;
}

export interface FishingView {
  state: FishingState;
  stage: Size;
  art: TownArt;
  heroIndex: number;
  season: Season;
  night: boolean;
  fx: FishingFx;
  layer: Layer;
  picking: FishingPick | null;
}

// ------------------------------------------------------------------ layout

export function layoutOf({ w, h }: Size) {
  const cx = Math.floor(w / 2);
  const far = Math.max(20, Math.floor(h * 0.17));
  const near = h - 42;
  const laneW = Math.min(w - 32, 168);
  const laneL = cx - Math.floor(laneW / 2);
  const lane = far + Math.floor((near - far) * 0.42);
  const laneX = (v: number) => Math.round(laneL + v * laneW);
  const ringR = Math.round(CLOSE_AIM_DIST * laneW);
  return {
    w,
    h,
    cx,
    far,
    near,
    laneW,
    laneL,
    lane,
    laneX,
    ringR,
    hero: { x: cx + 6, y: h - 14 },
    bueng: { x: cx - 40, y: h - 14 },
    hand: { x: cx + 14, y: h - 28 },
    rodTip: { x: cx + 22, y: near - 20 },
    land: { x: cx + 20, y: near - 8 },
    bar: { x: cx - 60, y: h - 11, w: 120, h: 8 },
  };
}

/** Slot rectangle for the 2x3 "bucket full" picker (shared with hotspots). */
export function pickRect(stage: Size, i: number): StageRect {
  const slotW = 66;
  const slotH = 36;
  const gap = 2;
  const totalW = slotW * 2 + gap;
  const totalH = slotH * 3 + gap * 2;
  const x0 = Math.floor((stage.w - totalW) / 2);
  const y0 = Math.floor((stage.h - totalH) / 2);
  const col = i % 2;
  const row = Math.floor(i / 2);
  return {
    x: x0 + col * (slotW + gap),
    y: y0 + row * (slotH + gap),
    w: slotW,
    h: slotH,
  };
}

// ------------------------------------------------------------------ pixel art

const BOBBER_WATER_ROW = 10;

const STAR = [
  "...k...",
  "..kyk..",
  "kkkykkk",
  "kyyyyyk",
  ".kyyyk.",
  "kyykyyk",
  "kkk.kkk",
] as const;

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

const ICON_PULL = [
  "...kkkkk...",
  "...kbbbk...",
  "...kbbbk...",
  "...kbbbk...",
  ".kkkbbbkkk.",
  "kbbbbbbbbbk",
  ".kbbbbbbbk.",
  "..kbbbbbk..",
  "...kbbbk...",
  "....kbk....",
  ".....k.....",
] as const;

const ICON_TICK = [
  "........kk.",
  ".......kggk",
  "......kgggk",
  ".....kgggk.",
  ".kk.kgggk..",
  "kggkgggk...",
  "kgggggk....",
  ".kgggk.....",
  "..kgk......",
  "...k.......",
  "...........",
] as const;

const ICON_HAND = [
  "..k.k.k.k..",
  ".krkrkrkrk.",
  ".krkrkrkrk.",
  "kkrkrkrkrkk",
  "krkrrrrrrrk",
  "krrrrrrrrrk",
  ".krrrrrrrrk",
  ".krrrrrrrk.",
  "..krrrrrk..",
  "..krrrrrk..",
  "...kkkkk...",
] as const;

const ICON_COLORS: Readonly<Record<string, string>> = {
  k: OUTLINE,
  b: "#7fa9c9",
  g: "#8fd06a",
  r: ALARM,
};

const pictures = new Map<string, HTMLCanvasElement>();

function picture(
  ctx: Ctx,
  name: string,
  rows: readonly string[],
  colors: Readonly<Record<string, string>>,
  x: number,
  y: number,
  maxRows = rows.length,
) {
  const px = Math.round(x);
  const py = Math.round(y);
  const key = `${name}:${maxRows}`;
  let canvas = pictures.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = rows[0].length;
    canvas.height = Math.min(maxRows, rows.length);
    const own = canvas.getContext("2d", { willReadFrequently: true });
    if (!own) return;
    for (let j = 0; j < canvas.height; j += 1) {
      const row = rows[j];
      for (let i = 0; i < row.length; i += 1) {
        const ch = row[i];
        if (ch !== ".") rect(own, colors[ch], i, j, 1, 1);
      }
    }
    pictures.set(key, canvas);
  }
  ctx.drawImage(canvas, px, py);
}

/** Draws the bobber centered horizontally; when `inWater`, clips below row 10. */
function drawBobber(ctx: Ctx, cx: number, waterY: number, inWater: boolean) {
  const rows = inWater ? BOBBER_WATER_ROW : BOBBER.length;
  const x = Math.round(cx) - 4;
  const y = Math.round(waterY) - rows;
  picture(ctx, "bobber", BOBBER, BOBBER_COLORS, x, y, rows);
}

// ------------------------------------------------------------------ drawing helpers

const hash = (i: number, j: number) => (((i * 73856093) ^ (j * 19349663)) >>> 0) % 997;

/** Integer quadratic curve approximated with short pixelLine segments. */
function pixelCurve(
  ctx: Ctx,
  color: string,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  thick = 1,
  steps = 10,
) {
  let px = Math.round(x0);
  let py = Math.round(y0);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    const nx = Math.round(u * u * x0 + 2 * u * t * cx + t * t * x1);
    const ny = Math.round(u * u * y0 + 2 * u * t * cy + t * t * y1);
    pixelLine(ctx, color, px, py, nx, ny, thick);
    px = nx;
    py = ny;
  }
}

/** Hollow stepped ellipse ring drawn with integer 1 px rect plots. */
function ellipseRing(ctx: Ctx, color: string, cx: number, cy: number, rx: number, ry: number) {
  const irx = Math.max(2, Math.round(rx));
  const iry = Math.max(2, Math.round(ry));
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const steps = Math.max(24, irx * 4);
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    rect(ctx, color, Math.round(icx + Math.cos(a) * irx), Math.round(icy + Math.sin(a) * iry), 1, 1);
  }
}

function corners(ctx: Ctx, { x, y, w, h }: StageRect, color: string) {
  const cornersAt: readonly [number, number, number, number][] = [
    [0, 0, 1, 1],
    [w, 0, -1, 1],
    [0, h, 1, -1],
    [w, h, -1, -1],
  ];
  for (const [dx, dy, sx, sy] of cornersAt) {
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

/** Visual motion of the hooked fish in `reel`, driven by `move` and `moveFor`. */
export function fishMotion(
  move: Move,
  moveFor: number,
  reduced: boolean,
): { dx: number; dy: number; lift: number; fade: number } {
  if (reduced) {
    return { dx: 0, dy: 0, lift: 0, fade: move === "dive" ? 0.45 : 1 };
  }
  switch (move) {
    case "calm":
      return { dx: Math.round(Math.sin(moveFor * 2.5) * 2), dy: 0, lift: 0, fade: 1 };
    case "run":
      return { dx: Math.round(Math.sin(moveFor * 24) * 8), dy: 0, lift: 0, fade: 1 };
    case "dart": {
      const slot = Math.floor(moveFor / 0.12) % 3;
      const dx = slot === 0 ? -12 : slot === 1 ? 0 : 12;
      return { dx, dy: 0, lift: 0, fade: 1 };
    }
    case "dive":
      return { dx: 0, dy: -5, lift: 0, fade: 0.45 };
    case "leap": {
      const p = clamp(moveFor / 0.5, 0, 1);
      const lift = Math.round(Math.sin(p * Math.PI) * 16);
      return { dx: 0, dy: 0, lift, fade: 1 };
    }
    case "tired":
      return { dx: 0, dy: 0, lift: 0, fade: 1 };
  }
}

/** Filled ellipse + tail facing left (or mirrored right when `left` is false). */
function drawFishShadow(ctx: Ctx, cx: number, cy: number, tier: Tier, night: boolean, alpha = 1, left = true) {
  const [sw, sh] = SHADOW_SIZE[tier];
  const rx = Math.floor(sw / 2);
  const ry = Math.floor(sh / 2);
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const color = night ? "#0a1c34" : "#123a4a";
  const baseAlpha = night ? 0.67 : 0.42;
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * baseAlpha * clamp(alpha, 0, 1);
  for (let dy = -ry; dy <= ry; dy += 1) {
    const norm = ry > 0 ? dy / (ry + 0.5) : 0;
    const half = Math.max(1, Math.round(rx * Math.sqrt(Math.max(0, 1 - norm * norm))));
    rect(ctx, color, icx - half, icy + dy, half * 2, 1);
  }
  if (left) {
    const tailX = icx + rx;
    rect(ctx, color, tailX, icy, 2, 1);
    rect(ctx, color, tailX + 1, icy - Math.max(1, ry - 1), 2, Math.max(1, ry));
    rect(ctx, color, tailX + 1, icy + 1, 2, Math.max(1, ry));
  } else {
    const tailX = icx - rx - 2;
    rect(ctx, color, tailX, icy, 2, 1);
    rect(ctx, color, tailX - 1, icy - Math.max(1, ry - 1), 2, Math.max(1, ry));
    rect(ctx, color, tailX - 1, icy + 1, 2, Math.max(1, ry));
  }
  ctx.globalAlpha = before;
}

// ------------------------------------------------------------------ static scene

function drawGrass(ctx: Ctx, x: number, y: number, w: number, h: number, tones: readonly [string, string, string]) {
  const [body, lit, dark] = tones;
  rect(ctx, body, x, y, w, h);
  for (let gy = y; gy < y + h; gy += 6) {
    for (let gx = x; gx < x + w; gx += 10) {
      const n = hash(gx, gy);
      if (n % 5 === 0) rect(ctx, lit, gx + (n % 4), gy + (n % 3), 2, 1);
      else if (n % 5 === 1) rect(ctx, dark, gx + (n % 5), gy + (n % 3), 2, 1);
    }
  }
}

function drawLilyPad(ctx: Ctx, cx: number, cy: number, rx: number) {
  rect(ctx, LILY_BODY, cx - rx + 1, cy - 2, rx * 2 - 2, 5);
  rect(ctx, LILY_BODY, cx - rx, cy - 1, rx * 2, 3);
  rect(ctx, LILY_LIT, cx - rx + 2, cy - 2, rx - 1, 1);
  rect(ctx, WATER_COLOR, cx, cy - 1, 2, 1);
}

function drawStatic(ctx: Ctx, stage: Size, art: TownArt, season: Season, night: boolean) {
  const L = layoutOf(stage);
  const { w, h, cx, far, near } = L;
  const winter = season === "winter";
  const tones = winter ? GRASS_WINTER : GRASS_NORMAL;

  // Far bank grass and near bank grass.
  drawGrass(ctx, 0, 0, w, far, tones);
  drawGrass(ctx, 0, near, w, h - near, tones);

  // Far bank dirt edge, outline, and water shadow.
  rect(ctx, DIRT_COLOR, 0, far - 3, w, 3);
  rect(ctx, OUTLINE, 0, far, w, 1);
  rect(ctx, WATER_COLOR, 0, far + 1, w, near - far - 1);
  rect(ctx, WATER_SHADOW, 0, far + 1, w, 4);

  // Three lily pads near the far bank, outside the cast lane.
  const padY = Math.min(far + 9, Math.max(far + 6, L.lane - 14));
  if (padY < L.lane - 6) {
    drawLilyPad(ctx, clamp(cx - 56, 12, w - 12), padY, 6);
    drawLilyPad(ctx, clamp(cx + 50, 12, w - 12), padY + 1, 5);
    drawLilyPad(ctx, clamp(cx + 22, 12, w - 12), far + 7, 5);
  }

  // Near bank shoreline: outline then light grass strip.
  rect(ctx, OUTLINE, 0, near, w, 1);
  rect(ctx, tones[1], 0, near + 1, w, 2);

  // Far bank greenery.
  const stand = (key: string, x: number, foot: number) => {
    const pick = winter && art.winter[key] ? art.winter[key] : art.img[key];
    if (!pick) return;
    ctx.drawImage(pick, Math.round(x - pick.width / 2), Math.round(foot - pick.height));
  };
  for (let x = cx - 58; x > -24; x -= 62) {
    stand("bush_green", x, far - 2);
  }
  const rightBush = winter ? "bush_green" : "bush_flowers_pink";
  for (let x = cx + 58; x < w + 24; x += 62) {
    stand(rightBush, x, far - 2);
  }
  stand("flowers_mixed", cx, far - 1);

  if (night) {
    const lamp = art.img.lamp_post;
    const lamps = [cx - 29, cx + 29];
    if (lamp) {
      for (const lx of lamps) {
        ctx.drawImage(lamp, 0, 0, 12, lamp.height, lx - 6, far - lamp.height + 2, 12, lamp.height);
      }
    }
    ctx.fillStyle = "rgba(20,24,70,0.38)";
    ctx.fillRect(0, 0, w, h);
    for (const lx of lamps) {
      glow(ctx, AMBER, 0.32, lx, Math.max(4, far - 12), 14, 10);
      glow(ctx, AMBER, 0.16, lx, far + 12, 10, 6);
    }
  }
}

// ------------------------------------------------------------------ dynamic scene

function drawRipples(ctx: Ctx, L: ReturnType<typeof layoutOf>, clock: number, reduced: boolean) {
  const shift = reduced ? 0 : Math.floor(clock);
  for (let i = 0; i < 6; i += 1) {
    const rx = ((i * 53 + 17 + (i % 2 === 0 ? shift : -shift)) % Math.max(20, L.w - 16)) + 8;
    const ry = L.far + 10 + ((i * 19) % Math.max(12, L.near - L.far - 22));
    if (rx < 0 || rx + 9 > L.w) continue;
    rect(ctx, RIPPLE_COLOR, rx, ry, 9, 1);
  }
}

function drawSplashDots(ctx: Ctx, cx: number, cy: number, spread: number) {
  const offsets: readonly [number, number][] = [
    [-spread - 2, -spread],
    [-spread + 1, -spread - 3],
    [0, -spread - 4],
    [spread - 1, -spread - 2],
    [spread + 2, -spread + 1],
  ];
  for (const [dx, dy] of offsets) {
    rect(ctx, "#ffffff", Math.round(cx + dx), Math.round(cy + dy), 2, 2);
  }
}

function drawTensionBar(ctx: Ctx, L: ReturnType<typeof layoutOf>, tension: number) {
  const { x, y, w, h } = L.bar;
  rect(ctx, OUTLINE, x - 1, y - 1, w + 2, h + 2);
  const goodX = Math.round(w * TENSION_GOOD_MIN);
  const redX = Math.round(w * TENSION_RED);
  // Slack / good / red zones.
  rect(ctx, "#7fa9c9", x, y, goodX, h);
  rect(ctx, "#6fae4e", x + goodX, y, redX - goodX, h);
  rect(ctx, "#d0503f", x + redX, y, w - redX, h);
  // Diagonal stripes across the red zone.
  for (let dx = redX; dx < w; dx += 4) {
    for (let dy = 0; dy < h; dy += 1) {
      if ((dx + dy) % 4 < 2) {
        rect(ctx, "#7d2430", x + dx, y + dy, 1, 1);
      }
    }
  }
  // Zone dividers.
  rect(ctx, OUTLINE, x + goodX, y, 1, h);
  rect(ctx, OUTLINE, x + redX, y, 1, h);
  // Needle (white with dark outline).
  const nx = x + clamp(Math.round(tension * (w - 1)), 0, w - 1);
  rect(ctx, OUTLINE, nx - 1, y - 1, 3, h + 2);
  rect(ctx, "#ffffff", nx, y, 1, h);
}

function drawPickingOverlay(ctx: Ctx, stage: Size, picking: FishingPick) {
  ctx.fillStyle = "rgba(28,18,34,0.55)";
  ctx.fillRect(0, 0, stage.w, stage.h);
  for (let i = 0; i < 6; i += 1) {
    const r = pickRect(stage, i);
    const isFresh = i === 5;
    const fill = isFresh ? "#5f8440" : WATER_COLOR;
    rect(ctx, OUTLINE, r.x, r.y, r.w, r.h);
    rect(ctx, fill, r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    rect(ctx, isFresh ? "#8fa85a" : RIPPLE_COLOR, r.x + 1, r.y + 1, r.w - 2, 1);

    const fish = isFresh ? picking.fresh : picking.bucket[i];
    if (fish) {
      const art = FISH_ART[fish.id];
      const fx = r.x + Math.floor((r.w - art.w * 2) / 2);
      const fy = r.y + Math.max(2, Math.floor((r.h - 10 - art.h * 2) / 2));
      drawFish(ctx, fish.id, fx, fy, 2);
    }
    if (picking.cursor === i) {
      corners(ctx, r, AMBER);
    }
  }
}

export function drawFishing(ctx: Ctx, v: FishingView, clock: number, reduced: boolean): void {
  const { state: s, stage, art, heroIndex, season, night, fx, picking } = v;
  const { w, h } = stage;
  const L = layoutOf(stage);

  // Static background (cached by size, season, night).
  v.layer(ctx, `${w}x${h}:${season}:${night ? 1 : 0}`, w, h, (own) => {
    drawStatic(own, stage, art, season, night);
  });

  // Everything after the night overlay stays fully lit.
  drawRipples(ctx, L, clock, reduced);

  const bobX = L.laneX(s.aim);
  const bobY = L.lane;
  const castX = L.laneX(s.shadow);
  const elapsed = Math.max(0, fx.now - fx.phaseAt);
  const actualTier: Tier = s.fish?.tier ?? 1;

  // Determine rod bend & line endpoint.
  const bend = s.phase === "reel" ? Math.round(s.tension * 6) : s.phase === "bite" ? 4 : 0;
  const tipX = L.rodTip.x;
  const tipY = L.rodTip.y + bend;

  // Phase visuals on the water (before people so shore/hero overlap cleanly).
  if (s.phase === "aim") {
    drawFishShadow(ctx, castX, bobY, 1, night);
    const close = Math.abs(s.aim - s.shadow) <= CLOSE_AIM_DIST;
    const rx = L.ringR;
    const ry = Math.max(4, Math.round(rx * 0.3));
    if (close) {
      ellipseRing(ctx, AMBER, bobX, bobY, rx, ry);
      ellipseRing(ctx, AMBER, bobX, bobY, Math.max(2, rx - 2), Math.max(2, ry - 1));
      sparkle(ctx, AMBER, bobX - rx - 3, bobY);
      sparkle(ctx, AMBER, bobX + rx + 3, bobY);
    } else {
      ellipseRing(ctx, "#ffffff", bobX, bobY, rx, ry);
    }
    drawBobber(ctx, bobX, bobY - 14, false);
  } else if (s.phase === "float") {
    if (s.t < CAST_SECONDS) {
      // Bobber arcs from rod tip to landing spot.
      const p = clamp(s.t / CAST_SECONDS, 0, 1);
      const ax = Math.round(tipX + (bobX - tipX) * p);
      const ay = Math.round(tipY + (bobY - tipY) * p - Math.sin(p * Math.PI) * 26);
      drawFishShadow(ctx, castX, bobY, 1, night);
      pixelCurve(ctx, "#e8edf5", tipX, tipY, Math.round((tipX + ax) / 2), Math.min(tipY, ay) - 6, ax, ay, 1);
      drawBobber(ctx, ax, ay, false);
    } else {
      const waitSpan = Math.max(0.1, s.waitSeconds - CAST_SECONDS);
      const approach = clamp((s.t - CAST_SECONDS) / waitSpan, 0, 1);
      const nibbling = isNibbling(s);
      const growTier = Math.min(actualTier, 1 + Math.floor(approach * actualTier)) as Tier;
      let sx: number;
      let sy: number;
      let left: boolean;
      if (reduced) {
        const side = castX >= bobX ? 1 : -1;
        let dx = side * 14;
        if (nibbling) {
          dx = side * 3;
        } else if (s.waitSeconds - s.t <= 0.25) {
          const frac = clamp((s.waitSeconds - s.t) / 0.25, 0, 1);
          dx = Math.round(side * 14 * frac);
        }
        sx = bobX + dx;
        sy = bobY + 2;
        left = side >= 0;
      } else {
        const pos = shadowAt(s, castX - bobX);
        sx = Math.round(bobX + pos.dx);
        sy = Math.round(bobY + 2 + pos.dy);
        left = pos.left;
      }
      drawFishShadow(ctx, sx, sy, growTier, night, 1, left);
      if (actualTier >= 3 && approach >= 0.3) {
        const glint = reduced ? 0 : Math.floor(clock * 4) % 2;
        sparkle(ctx, AMBER, sx - 8, sy - 4 - glint);
        sparkle(ctx, AMBER, sx + 9, sy + 2 + glint);
        if (actualTier === 4) {
          sparkle(ctx, AMBER, sx + 2, sy - 6 + glint);
        }
      }

      const by = bobY + (nibbling ? 3 : 0);
      if (nibbling) {
        ellipseRing(ctx, NIBBLE_RING, bobX, bobY, 8, 3);
      }
      pixelCurve(ctx, "#e8edf5", tipX, tipY, Math.round((tipX + bobX) / 2), Math.min(tipY, by) + 12, bobX, by - 4, 1);
      drawBobber(ctx, bobX, by, true);
    }
  } else if (s.phase === "bite") {
    // Bobber vanishes completely; double white rings, 5 splash dots, red "!" 30 px above.
    drawFishShadow(ctx, bobX, bobY + 1, actualTier, night);
    ellipseRing(ctx, "#ffffff", bobX, bobY, 14, 5);
    ellipseRing(ctx, "#ffffff", bobX, bobY, 9, 3);
    drawSplashDots(ctx, bobX, bobY, 5);
    pixelLine(ctx, "#ffffff", tipX, tipY, bobX, bobY, 1);
    picture(ctx, "bang", BANG, { k: OUTLINE, R: ALARM, w: "#ffffff" }, bobX - 6, Math.max(2, bobY - 30));
  } else if (s.phase === "reel") {
    const motion = fishMotion(s.move, s.moveFor, reduced);
    const fxPos = Math.round(bobX + (L.land.x - bobX) * s.progress) + motion.dx;
    const fyPos = Math.round(bobY + (L.land.y - bobY) * s.progress) + motion.dy;
    const shadowAlpha = s.move === "leap" && motion.lift > 0 ? 0.6 : motion.fade;
    drawFishShadow(ctx, fxPos, fyPos, actualTier, night, shadowAlpha);

    if (s.move === "calm") {
      ellipseRing(ctx, NIBBLE_RING, fxPos, fyPos, 10, 3);
    } else if (s.move === "run") {
      ellipseRing(ctx, "#ffffff", fxPos, fyPos, 15, 5);
      drawSplashDots(ctx, fxPos, fyPos, 6);
    } else if (s.move === "dart") {
      ellipseRing(ctx, "#ffffff", fxPos, fyPos, 13, 4);
      drawSplashDots(ctx, fxPos, fyPos, 5);
    } else if (s.move === "dive") {
      const rise = reduced ? 0 : Math.floor(s.moveFor * 12) % 8;
      rect(ctx, NIBBLE_RING, fxPos - 5, fyPos - 2 - rise, 2, 2);
      rect(ctx, NIBBLE_RING, fxPos + 1, fyPos - 4 - ((rise + 3) % 8), 2, 2);
      rect(ctx, NIBBLE_RING, fxPos + 6, fyPos - 1 - ((rise + 5) % 8), 2, 2);
    } else if (s.move === "leap") {
      ellipseRing(ctx, "#ffffff", fxPos, fyPos, 12, 4);
      drawSplashDots(ctx, fxPos, fyPos, 5);
      if (motion.lift > 0 && s.fish) {
        const fArt = FISH_ART[s.fish.id];
        drawFish(
          ctx,
          s.fish.id,
          fxPos - Math.floor(fArt.w / 2),
          fyPos - motion.lift - Math.floor(fArt.h / 2),
          1,
          "#123a4a",
        );
      }
    } else if (s.move === "tired") {
      ellipseRing(ctx, NIBBLE_RING, fxPos, fyPos, 6, 2);
      rect(ctx, NIBBLE_RING, fxPos + 7, fyPos - 3, 2, 2);
    }

    if (s.warn && (reduced || Math.floor(clock * 6) % 2 === 0)) {
      ellipseRing(ctx, "#ffffff", fxPos, fyPos, 13, 5);
      ellipseRing(ctx, "#ffffff", fxPos, fyPos, 17, 7);
    }

    const lineY = fyPos - motion.lift;
    const band = tensionBand(s.tension);
    if (band === "slack") {
      const mx = Math.round((tipX + fxPos) / 2);
      const my = Math.round((tipY + lineY) / 2) + 14;
      pixelCurve(ctx, "#e8edf5", tipX, tipY, mx, my, fxPos, lineY, 1);
    } else if (band === "good") {
      pixelLine(ctx, "#e8edf5", tipX, tipY, fxPos, lineY, 1);
    } else {
      const wobble = reduced ? 0 : Math.floor(clock * 20) % 2 === 0 ? -1 : 1;
      const mx = Math.round((tipX + fxPos) / 2);
      const my = Math.round((tipY + lineY) / 2) + wobble;
      pixelLine(ctx, RED_LINE, tipX, tipY, mx, my, 2);
      pixelLine(ctx, RED_LINE, mx, my, fxPos, lineY, 2);
    }

    const iconX = clamp(fxPos - 5, 0, w - 11);
    const iconY = clamp(fyPos - motion.lift - 18, 0, h - 11);
    if (band === "slack") {
      picture(ctx, "icon_pull", ICON_PULL, ICON_COLORS, iconX, iconY);
    } else if (band === "good") {
      picture(ctx, "icon_tick", ICON_TICK, ICON_COLORS, iconX, iconY);
    } else {
      picture(ctx, "icon_hand", ICON_HAND, ICON_COLORS, iconX, iconY);
    }
  } else if (s.phase === "lost") {
    if (elapsed < LOST_SECONDS) {
      const p = elapsed / LOST_SECONDS;
      const sx = Math.round(bobX + p * 30);
      const sy = Math.round(bobY - p * 18);
      drawFishShadow(ctx, sx, sy, actualTier, night, 1 - p);
      if (s.loss === "snap") {
        // Broken line in two pieces.
        const midX = Math.round((tipX + bobX) / 2);
        const midY = Math.round((tipY + bobY) / 2);
        pixelLine(ctx, "#e8edf5", tipX, tipY, midX - 4, midY - 2, 1);
        pixelLine(ctx, "#e8edf5", midX + 5, midY + 4, bobX, bobY, 1);
      } else {
        // early / late: bobber floats back up.
        const by = Math.round(bobY + (1 - ease(p)) * 4);
        pixelCurve(ctx, "#e8edf5", tipX, tipY, Math.round((tipX + bobX) / 2), by + 10, bobX, by - 4, 1);
        drawBobber(ctx, bobX, by, true);
      }
    } else {
      drawBobber(ctx, bobX, bobY, true);
    }
  }

  // Characters standing on the near bank.
  const heroSheet = HERO_CHOICES[heroIndex]?.sprite.sheet ?? "Warrior-Blue";
  const buengFrame = spriteFrame({ kind: "small", sheet: "OldMan3", frames: 4 }, "up", false, 0);
  const buengImg = art.img[buengFrame.image];
  if (buengImg) {
    const scale = 2;
    const dw = buengFrame.sw * scale;
    const dh = buengFrame.sh * scale;
    ctx.drawImage(
      buengImg,
      buengFrame.sx,
      buengFrame.sy,
      buengFrame.sw,
      buengFrame.sh,
      Math.round(L.bueng.x) - dw / 2,
      Math.round(L.bueng.y) - dh,
      dw,
      dh,
    );
  }
  drawSheetFigure(
    ctx,
    art,
    heroSheet,
    L.hero.x,
    L.hero.y,
    s.phase === "caught" ? "down" : "up",
    0,
    2,
  );

  // Fishing rod (drawn from hero's hand to bent tip).
  drawRod(ctx, L.hand.x, L.hand.y, tipX, tipY);

  // Caught presentation driven by state.t and REVEAL_SECONDS.
  if (s.phase === "caught" && s.fish) {
    const midY = Math.floor((L.far + L.near) / 2);
    const fArt = FISH_ART[s.fish.id];
    const limit = REVEAL_SECONDS[s.fish.tier];
    const p = reduced ? 1 : clamp(s.t / limit, 0, 1);
    const revealed = reduced || s.t >= limit;
    const starsW = 4 * 7 + 3 * 2;
    const sx0 = L.cx - Math.floor(starsW / 2);

    if (s.fish.tier <= 2) {
      if (!revealed) {
        const scale = p < 0.35 ? 1 : p < 0.7 ? 2 : 3;
        const arc = Math.round(Math.sin(p * Math.PI) * 18);
        const cxNow = Math.round(L.land.x + (L.cx - L.land.x) * p);
        const cyNow = Math.round(L.land.y + (midY - L.land.y) * p) - arc;
        drawFish(
          ctx,
          s.fish.id,
          cxNow - Math.floor((fArt.w * scale) / 2),
          cyNow - Math.floor((fArt.h * scale) / 2),
          scale,
        );
      } else {
        glow(ctx, "#f1e7d0", 0.75, L.cx, midY, 40, 20);
        const scale = 3;
        const fxPos = L.cx - Math.floor((fArt.w * scale) / 2);
        const fyPos = midY - Math.floor((fArt.h * scale) / 2);
        drawFish(ctx, s.fish.id, fxPos, fyPos, scale);
        const sy = midY + Math.floor((fArt.h * scale) / 2) + 6;
        for (let i = 0; i < 4; i += 1) {
          const lit = i < s.fish.tier;
          picture(ctx, lit ? "star_on" : "star_off", STAR, { k: OUTLINE, y: lit ? AMBER : STAR_OFF }, sx0 + i * 9, sy);
        }
      }
    } else {
      const fullScale = s.fish.tier === 4 && fArt.w * 4 <= w - 8 ? 4 : 3;
      if (!revealed) {
        const darkAlpha = p < 0.7 ? 0.55 * ease(p / 0.3) : 0.55 * (1 - ease((p - 0.7) / 0.3));
        ctx.fillStyle = `rgba(28,18,34,${darkAlpha.toFixed(2)})`;
        ctx.fillRect(0, 0, w, h);

        const rayCount = s.fish.tier === 4 ? 12 : 6;
        const raySpin = clock * 0.6;
        const rayLen = Math.min(48, Math.floor(Math.min(w, h) * 0.35));
        for (let i = 0; i < rayCount; i += 1) {
          const angle = (i / rayCount) * Math.PI * 2 + raySpin;
          const color = s.fish.tier === 4 && i % 2 === 1 ? "#f1e7d0" : AMBER;
          spoke(ctx, color, L.cx, midY, angle, 12, rayLen, (r) => (r % 4 === 0 ? 2 : 1));
        }

        const riseOffset = p < 0.7 ? Math.round((1 - ease(p / 0.7)) * 14) : 0;
        const fxPos = L.cx - Math.floor((fArt.w * fullScale) / 2);
        const fyPos = midY + riseOffset - Math.floor((fArt.h * fullScale) / 2);
        if (p < 0.7) {
          drawFish(ctx, s.fish.id, fxPos, fyPos, fullScale, OUTLINE);
        } else {
          glow(ctx, "#f1e7d0", 0.75, L.cx, midY, 44, 22);
          drawFish(ctx, s.fish.id, fxPos, fyPos, fullScale);
          const ringP = (p - 0.7) / 0.3;
          const ringR = Math.round(18 + ringP * 26);
          for (let i = 0; i < 8; i += 1) {
            const a = (i / 8) * Math.PI * 2;
            const px = Math.round(L.cx + Math.cos(a) * ringR);
            const py = Math.round(midY + Math.sin(a) * Math.round(ringR * 0.5));
            sparkle(ctx, i % 2 === 0 ? AMBER : "#f1e7d0", px, py);
          }
          const litCount = Math.min(s.fish.tier, Math.floor(ringP * (s.fish.tier + 1)));
          const sy = midY + Math.floor((fArt.h * fullScale) / 2) + 6;
          for (let i = 0; i < 4; i += 1) {
            const lit = i < litCount;
            picture(ctx, lit ? "star_on" : "star_off", STAR, { k: OUTLINE, y: lit ? AMBER : STAR_OFF }, sx0 + i * 9, sy);
          }
        }
      } else {
        glow(ctx, "#f1e7d0", 0.75, L.cx, midY, 40, 20);
        const fxPos = L.cx - Math.floor((fArt.w * fullScale) / 2);
        const fyPos = midY - Math.floor((fArt.h * fullScale) / 2);
        drawFish(ctx, s.fish.id, fxPos, fyPos, fullScale);
        const sy = midY + Math.floor((fArt.h * fullScale) / 2) + 6;
        for (let i = 0; i < 4; i += 1) {
          const lit = i < s.fish.tier;
          picture(ctx, lit ? "star_on" : "star_off", STAR, { k: OUTLINE, y: lit ? AMBER : STAR_OFF }, sx0 + i * 9, sy);
        }
        if (s.fish.tier === 4 && !reduced) {
          for (let i = 0; i < 6; i += 1) {
            const fx = Math.round(((i * 37 + L.cx) % Math.max(16, w - 16)) + 8);
            const fy = Math.round((clock * 18 + i * 29) % Math.max(20, h));
            rect(ctx, i % 2 === 0 ? AMBER : "#f1e7d0", fx, fy, 2, 2);
          }
        }
      }
    }
  }

  // Tension bar during reel.
  if (s.phase === "reel") {
    drawTensionBar(ctx, L, s.tension);
  }

  // "Bucket full" picker overlay.
  if (picking) {
    drawPickingOverlay(ctx, stage, picking);
  }
}
