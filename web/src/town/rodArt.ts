/**
 * Shared fishing rod pixel art used by both the fishing mini-game and the
 * town's "received lucky rod" item card. Pure: no DOM access at import time;
 * all drawing uses integer fillRect calls.
 */
import { OUTLINE } from "./games/kitArt.ts";

/** Minimal 2D canvas surface needed to draw the rod (accepted by CanvasRenderingContext2D). */
export type RodCtx = Pick<CanvasRenderingContext2D, "fillStyle" | "fillRect">;

function plot(ctx: RodCtx, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

export const ROD_COLORS = {
  pole: "#5b4a3a",
  grip: "#d99b59",
  butt: "#292d32",
  reel: "#8f959c",
  reelCenter: "#292d32",
  band: "#b96f63",
  tip: "#f4ebd8",
  line: "#e8edf5",
} as const;

export const BOBBER = [
  "....k....",
  "....k....",
  "....k....",
  "..kkkkk..",
  ".krrrrrk.",
  "krwwrrrrk",
  "krwrrrrrk",
  "krrrrrrrk",
  "kwwwwwwwk",
  "kwwwwwwsk",
  ".kwwwssk.",
  "..kkkkk..",
] as const;

export const BOBBER_COLORS: Readonly<Record<string, string>> = {
  k: OUTLINE,
  r: "#d0503f",
  w: "#ffffff",
  s: "#cfd6e2",
};

/** Integer pixel line (Bresenham). */
export function pixelLine(
  ctx: RodCtx,
  color: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thick = 1,
): void {
  let ax = Math.round(x0);
  let ay = Math.round(y0);
  const bx = Math.round(x1);
  const by = Math.round(y1);
  const dx = Math.abs(bx - ax);
  const dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    plot(ctx, color, ax, ay, thick, thick);
    if (ax === bx && ay === by) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ax += sx;
    }
    if (e2 < dx) {
      err += dx;
      ay += sy;
    }
  }
}

/**
 * Draw the fishing rod from the hand to the tip in whole pixels:
 * 2 px pole, 3 px grip on the first quarter with dark butt end,
 * 4x4 reel just above the grip on the side away from the bend,
 * thread bands at ~50% and ~75%, and a cream tip pixel.
 */
export function drawRod(
  ctx: RodCtx,
  handX: number,
  handY: number,
  tipX: number,
  tipY: number,
): void {
  const hx = Math.round(handX);
  const hy = Math.round(handY);
  const tx = Math.round(tipX);
  const ty = Math.round(tipY);

  const at = (t: number) => ({
    x: Math.round(hx + (tx - hx) * t),
    y: Math.round(hy + (ty - hy) * t),
  });

  // Main pole (2 px).
  pixelLine(ctx, ROD_COLORS.pole, hx, hy, tx, ty, 2);

  // Grip along the first quarter (3 px) with a dark butt end.
  const gripEnd = at(0.25);
  pixelLine(ctx, ROD_COLORS.grip, hx, hy, gripEnd.x, gripEnd.y, 3);
  plot(ctx, ROD_COLORS.butt, hx, hy, 3, 3);

  // 4x4 reel just above the grip, on the side away from the bend (left of the pole).
  const dx = tx - hx;
  const reelAnchor = at(0.22);
  const rx = dx >= 0 ? reelAnchor.x - 4 : reelAnchor.x + 3;
  const ry = reelAnchor.y - 2;
  plot(ctx, ROD_COLORS.reel, rx, ry, 4, 4);
  plot(ctx, ROD_COLORS.reelCenter, rx + 1, ry + 1, 2, 2);

  // Thread bands at about 50% and 75%.
  const b1 = at(0.5);
  const b2 = at(0.75);
  plot(ctx, ROD_COLORS.band, b1.x, b1.y, 2, 2);
  plot(ctx, ROD_COLORS.band, b2.x, b2.y, 2, 2);

  // Tip pixel.
  plot(ctx, ROD_COLORS.tip, tx, ty, 2, 2);
}

export const ROD_ITEM = { w: 48, h: 48 } as const;

/** Draws the lucky rod item card picture inside 48x48 pixels. */
export function drawRodItem(ctx: RodCtx): void {
  const handX = 12;
  const handY = 42;
  const tipX = 32;
  const tipY = 8;
  drawRod(ctx, handX, handY, tipX, tipY);

  // Fishing line hanging down from the rod tip to the float.
  const bobX = 34;
  const bobTopY = 20;
  pixelLine(ctx, ROD_COLORS.line, tipX + 1, tipY + 1, bobX, bobTopY, 1);

  // Same float bitmap and colours as the fishing mini-game.
  const x0 = bobX - 4;
  const y0 = bobTopY;
  for (let j = 0; j < BOBBER.length; j += 1) {
    const row = BOBBER[j];
    for (let i = 0; i < row.length; i += 1) {
      const ch = row[i];
      if (ch !== ".") plot(ctx, BOBBER_COLORS[ch], x0 + i, y0 + j, 1, 1);
    }
  }
}
