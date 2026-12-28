/**
 * Wanted poster for the lantern-night case, 1080×1920 (W-31 1B).
 * Pure: imports inside town/ end with .ts; no DOM access at import time.
 */
import type { CardFonts } from "./games/postcard/card.ts";
import { fitSize } from "./honoraryCard.ts";
import type { Pixels } from "./townDecor.ts";

export const LANTERN_POSTER = { w: 1080, h: 1920 } as const;
export const POSTER_SAFE = { top: 250, bottom: 340 } as const;

export const WANTED_LANTERN_ROWS = [
  "..oo..",
  ".oyyo.",
  "oyccyo",
  "oyccyo",
  ".oyyo.",
  "..oo..",
] as const;

const LANTERN_COLORS: Readonly<Record<string, string>> = {
  o: "#3a2418",
  y: "#f0b44a",
  c: "#fff4c8",
};

export interface WantedWords {
  heading: string;
  caseName: string;
  story: string;
  name: string;
  nick: string;
  partnerName: string;
  partnerNick: string;
  charge: string;
  bounty: string;
  fee: string;
  address: string;
  credit: string;
}

export interface PosterCtx {
  imageSmoothingEnabled: boolean;
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  font: string;
  drawImage(
    image: CanvasImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  measureText(text: string): { width: number };
  fillText(text: string, x: number, y: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
  fill(): void;
  createRadialGradient(
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
  ): CanvasGradient;
}

/** Turns every opaque pixel into silhouette ink #2a202c except the cat's green eyes #9ee04e. */
export function silhouette(p: Pixels): void {
  const { data } = p;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    if (data[i] === 0x9e && data[i + 1] === 0xe0 && data[i + 2] === 0x4e) continue;
    data[i] = 0x2a;
    data[i + 1] = 0x20;
    data[i + 2] = 0x2c;
  }
}

function tracePaper(ctx: PosterCtx, ox: number, oy: number): void {
  ctx.beginPath();
  ctx.moveTo(70 + ox, 262 + oy);
  ctx.lineTo(1010 + ox, 250 + oy);
  ctx.lineTo(1000 + ox, 1590 + oy);
  let x = 1000;
  let high = false;
  while (x > 70) {
    x = Math.max(70, x - 30);
    high = !high;
    ctx.lineTo(x + ox, (high ? 1576 : 1590) + oy);
  }
  ctx.closePath();
}

function drawBigLantern(ctx: PosterCtx, x: number, y: number, cell: number): void {
  for (let row = 0; row < WANTED_LANTERN_ROWS.length; row += 1) {
    const line = WANTED_LANTERN_ROWS[row];
    for (let col = 0; col < line.length; col += 1) {
      const ch = line[col];
      if (ch === ".") continue;
      ctx.fillStyle = LANTERN_COLORS[ch];
      ctx.fillRect(x + col * cell, y + row * cell, cell, cell);
    }
  }
}

function fitText(ctx: PosterCtx, size: number, max: number, fontFor: (s: number) => string, text: string): number {
  return fitSize(size, max, (s) => {
    ctx.font = fontFor(s);
    return ctx.measureText(text).width;
  });
}

export function paintWanted(
  ctx: PosterCtx,
  pics: { hero: CanvasImageSource; partner: CanvasImageSource },
  words: WantedWords,
  fonts: CardFonts,
): void {
  ctx.imageSmoothingEnabled = false;

  // 8 wooden notice-board planks.
  for (let i = 0; i < 8; i += 1) {
    const py = i * 240;
    ctx.fillStyle = i % 2 === 0 ? "#352733" : "#3b2c3a";
    ctx.fillRect(0, py, LANTERN_POSTER.w, 240);
    ctx.fillStyle = "#241a26";
    ctx.fillRect(0, py, LANTERN_POSTER.w, 8);
  }

  // Two hanging lanterns and their warm radial glow.
  for (const [gx, gy] of [
    [170, 150],
    [910, 150],
  ] as const) {
    const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, 330);
    grad.addColorStop(0, "rgba(255, 217, 138, 0.75)");
    grad.addColorStop(1, "rgba(255, 217, 138, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(gx - 330, gy - 330, 660, 660);
  }
  drawBigLantern(ctx, 122, 90, 16);
  drawBigLantern(ctx, 862, 90, 16);

  // Paper shadow, paper sheet, inner border, and top pin.
  tracePaper(ctx, 14, 16);
  ctx.fillStyle = "rgba(28, 20, 32, 0.45)";
  ctx.fill();

  tracePaper(ctx, 0, 0);
  ctx.fillStyle = "#ecdcb6";
  ctx.fill();

  ctx.strokeStyle = "#a88a56";
  ctx.lineWidth = 6;
  ctx.strokeRect(110, 300, 860, 1250);

  ctx.fillStyle = "#8a3a24";
  ctx.fillRect(528, 268, 24, 24);
  ctx.fillStyle = "#e08a6a";
  ctx.fillRect(532, 272, 8, 8);

  // Header text.
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const cx = 540;

  ctx.fillStyle = "#8a3a24";
  ctx.font = `128px ${fonts.heading}`;
  ctx.fillText(words.heading, cx, 440);

  ctx.fillStyle = "#3a2418";
  ctx.font = `60px ${fonts.heading}`;
  ctx.fillText(words.caseName, cx, 530);

  ctx.fillStyle = "#3a2418";
  ctx.font = `500 34px ${fonts.body}`;
  ctx.fillText(words.story, cx, 600);

  // Two mugshot slots (24x24 pixel crops drawn at 16x = 384x384).
  const slots = [
    { x: 135, pic: pics.hero, name: words.name, nick: words.nick },
    { x: 555, pic: pics.partner, name: words.partnerName, nick: words.partnerNick },
  ] as const;
  const nameFont = (s: number) => `700 ${s}px ${fonts.body}`;
  const nickFont = (s: number) => `700 ${s}px ${fonts.body}`;

  for (const slot of slots) {
    ctx.fillStyle = "#c9b48c";
    ctx.fillRect(slot.x, 640, 390, 400);

    ctx.fillStyle = "#b39c72";
    for (let i = 0; i < 5; i += 1) {
      ctx.fillRect(slot.x, 690 + i * 70, 390, 4);
    }

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(slot.pic, 0, 0, 24, 24, slot.x + 3, 652, 384, 384);

    ctx.strokeStyle = "#3a2418";
    ctx.lineWidth = 10;
    ctx.strokeRect(slot.x + 5, 645, 380, 390);

    const tx = slot.x + 195;
    ctx.fillStyle = "#3a2418";
    ctx.font = nameFont(fitText(ctx, 42, 390, nameFont, slot.name));
    ctx.fillText(slot.name, tx, 1100);

    ctx.fillStyle = "#8a3a24";
    ctx.font = nickFont(fitText(ctx, 32, 390, nickFont, slot.nick));
    ctx.fillText(slot.nick, tx, 1150);
  }

  // Divider and bottom charges/bounty/credits.
  ctx.fillStyle = "#a88a56";
  ctx.fillRect(150, 1190, 780, 4);

  ctx.fillStyle = "#3a2418";
  ctx.font = `700 40px ${fonts.body}`;
  ctx.fillText(words.charge, cx, 1256);

  ctx.fillStyle = "#8a3a24";
  ctx.font = `700 40px ${fonts.body}`;
  ctx.fillText(words.bounty, cx, 1322);

  ctx.fillStyle = "#3a2418";
  ctx.font = `500 30px ${fonts.body}`;
  ctx.fillText(words.fee, cx, 1372);

  ctx.fillStyle = "#3a2418";
  ctx.font = `700 32px ${fonts.body}`;
  ctx.fillText(words.address, cx, 1470);

  ctx.fillStyle = "#3a2418";
  ctx.font = `500 24px ${fonts.body}`;
  ctx.fillText(words.credit, cx, 1514);
}
