/**
 * Pixel art drawing helpers for ambient town events (birds, butterfly, chat
 * bubbles). Pure canvas; crisp integer pixels only.
 */
import { pixelArt, type PixelArt } from "./townDecor.ts";
import { rect, type Ctx } from "./games/kitArt.ts";
import { birdAt, type BirdsEvent, type ButterflyEvent } from "./townEvents.ts";
import { TOWN_TILE } from "./townMap.ts";

export const EVENT_PALETTE: Readonly<Record<string, string>> = {
  k: "#292d32",
  w: "#f6f2ea",
  g: "#c3c8cf",
  o: "#d99b59",
  a: "#e8a23c",
  A: "#f8d878",
  r: "#b96f63",
  c: "#fff8ea",
  d: "#8a5f3c",
  h: "#fff4c8",
};

const NIGHT_BIRD_PALETTE: Readonly<Record<string, string>> = {
  ...EVENT_PALETTE,
  w: "#aab4c8",
  g: "#7f8aa3",
  o: "#a87c52",
};

export const EVENT_ART: Readonly<Record<"b0" | "b1" | "b2" | "f0" | "f1" | "lan" | "note" | "bub", PixelArt>> = {
  b0: pixelArt([
    "..kk......",
    "..kwk.....",
    "..kwwk....",
    "...kwwkk..",
    "kkkwwwwwk.",
    ".kgwwwwwoo",
    "..kkgggk..",
    "....kkk...",
  ]),
  b1: pixelArt([
    "..........",
    "..........",
    "..........",
    "..kkkkkk..",
    "kkwwwwwwk.",
    ".kgggwwwoo",
    "..kkkggk..",
    "....kkk...",
  ]),
  b2: pixelArt([
    "..........",
    "..........",
    "..........",
    ".....kkk..",
    "kkkwwwwwk.",
    ".kgwwwwwoo",
    "..kwwggk..",
    "..kwwkk...",
    "..kgk.....",
    "..kk......",
  ]),
  f0: pixelArt([
    "kk...kk",
    "kaAkAak",
    "kaakaak",
    ".kakak.",
    "krk.krk",
    ".k...k.",
  ]),
  f1: pixelArt([
    "..kk...",
    ".kAk...",
    ".kaak..",
    "..kak..",
    ".krk...",
    "..k....",
  ]),
  lan: pixelArt([
    "....k....",
    "...kkk...",
    ".kkaaakk.",
    "krahhhark",
    "krrrrrrrk",
    "krahhhark",
    "krrrrrrrk",
    ".kkaaakk.",
    "...kkk...",
    "....o....",
  ]),
  note: pixelArt([
    "...kkkkkk",
    "...kkkkkk",
    "...k....k",
    "...k....k",
    "...k....k",
    ".kkk..kkk",
    "kkkk.kkkk",
    "kkkk.kkkk",
    ".kk...kk.",
  ]),
  bub: pixelArt([
    "..kkkkkkkkkkk..",
    ".kccccccccccck.",
    "kccccccccccccck",
    "kccccccccccccck",
    "kccccccccccccck",
    "kccccccccccccck",
    "kccccccccccccck",
    "kccccccccccccck",
    "kccccccccccccck",
    "kccccccccccccck",
    "kccccccccccccck",
    "kccccccccccccck",
    "kccccccccccccck",
    "kccccccccccccck",
    ".kccccccccccck.",
    "..kkkkccckkkk..",
    "......kck......",
    ".......k.......",
  ]),
};

const BIRD_FRAMES = [EVENT_ART.b0, EVENT_ART.b1, EVENT_ART.b2, EVENT_ART.b1] as const;

function drawArt(
  ctx: Ctx,
  art: PixelArt,
  x: number,
  y: number,
  palette: Readonly<Record<string, string>>,
  flipX = false,
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  for (let row = 0; row < art.h; row += 1) {
    const line = art.rows[row];
    for (let col = 0; col < art.w; col += 1) {
      const ch = line[col];
      if (ch === ".") continue;
      const color = palette[ch];
      if (!color) continue;
      const dx = flipX ? art.w - 1 - col : col;
      rect(ctx, color, px + dx, py + row, 1, 1);
    }
  }
}

export function drawBirdShadows(ctx: Ctx, ev: BirdsEvent): void {
  const color = "rgba(28,18,34,0.22)";
  for (let i = 0; i < ev.count; i += 1) {
    const pos = birdAt(ev, i);
    const sx = Math.round(pos.x) + 1;
    const sy = Math.round(pos.y) + 44;
    rect(ctx, color, sx, sy, 7, 2);
  }
}

export function drawBirds(ctx: Ctx, ev: BirdsEvent, night: boolean): void {
  const palette = night ? NIGHT_BIRD_PALETTE : EVENT_PALETTE;
  const flipX = !ev.right;
  for (let i = 0; i < ev.count; i += 1) {
    const pos = birdAt(ev, i);
    const frame = BIRD_FRAMES[Math.floor(ev.t * 8 + i) % BIRD_FRAMES.length];
    drawArt(ctx, frame, pos.x, pos.y, palette, flipX);
  }
}

export function drawButterfly(ctx: Ctx, ev: ButterflyEvent): void {
  const art = Math.floor(ev.t * 8) % 2 === 0 ? EVENT_ART.f0 : EVENT_ART.f1;
  const sway = Math.round(Math.sin(ev.t * 6) * 2);
  const away = ev.phase === "away";
  const rise = away ? Math.round(Math.min(1, ev.t / 1.6) * 34) : 0;
  const alpha = away && ev.t > 0.8 ? Math.max(0, 1 - (ev.t - 0.8) / 0.8) : 1;
  const cx = (ev.fly.x + 0.5) * TOWN_TILE;
  const cy = (ev.fly.y + 0.5) * TOWN_TILE - 9 - rise;
  ctx.globalAlpha = alpha;
  drawArt(ctx, art, cx - Math.floor(art.w / 2) + sway, cy - Math.floor(art.h / 2), EVENT_PALETTE, false);
  ctx.globalAlpha = 1;
}

export function drawBubble(ctx: Ctx, x: number, y: number, icon: "lantern" | "note", age: number): void {
  const bx = Math.round(x);
  const by = Math.round(y - 18 + (age < 0.1 ? 2 : 0));
  drawArt(ctx, EVENT_ART.bub, bx, by, EVENT_PALETTE, false);
  drawArt(ctx, icon === "lantern" ? EVENT_ART.lan : EVENT_ART.note, bx + 3, by + 3, EVENT_PALETTE, false);
}
