/**
 * Pixel art for the show fish tank beside the pond (W-30 step 4C).
 * Pure helpers and canvas drawing; no DOM at import time.
 */
import { FISH_ART, drawFish } from "./games/fishing/fishArt.ts";
import type { KeptFish } from "./games/fishing/keep.ts";
import type { Ctx } from "./games/kitArt.ts";

export const TANK_SIZE = { w: 32, h: 26 } as const;

const WATER_X = 1;
const WATER_Y = 3;
const WATER_W = 30;
const WATER_H = 13;
const ROW_OFFSETS = [0, 3, 1, 2, 3] as const;

function frac(n: number): number {
  return n - Math.floor(n);
}

/** Position and facing direction of the `i`-th fish inside the tank water box. */
export function tankFishAt(
  i: number,
  w: number,
  h: number,
  clock: number,
  reduced: boolean,
): { x: number; y: number; right: boolean } {
  const p = reduced ? frac(i * 0.37) : frac(clock * (0.05 + 0.012 * i) + i * 0.37);
  const t = p < 0.5 ? 2 * p : 2 - 2 * p;
  const x = WATER_X + Math.round(t * (WATER_W - w));
  const row = ROW_OFFSETS[i % ROW_OFFSETS.length];
  const y = Math.max(WATER_Y, WATER_Y + Math.min(row, WATER_H - h));
  return { x, y, right: p < 0.5 };
}

/** Draws the fish tank with up to 5 swimming fish at world pixel `(x, y)`. */
export function drawTank(
  ctx: Ctx,
  x: number,
  y: number,
  fish: readonly KeptFish[],
  clock: number,
  reduced: boolean,
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const fill = (color: string, dx: number, dy: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(px + dx, py + dy, w, h);
  };

  // Legs
  fill("#6a4c34", 3, 22, 3, 4);
  fill("#6a4c34", 26, 22, 3, 4);
  // Shelf
  fill("#8a5f3c", 0, 19, 32, 4);
  fill("#292D32", 0, 22, 32, 1);
  // Frame
  fill("#292D32", 0, 0, 32, 20);
  // Top rim
  fill("#8a5f3c", 1, 1, 30, 1);
  // Air
  fill("#bfe0e4", 1, 2, 30, 1);
  // Water
  fill("#4f9bb0", WATER_X, WATER_Y, WATER_W, WATER_H);
  // Sand and gravel
  fill("#c9a56b", 1, 16, 30, 3);
  fill("#a88450", 4, 17, 2, 1);
  fill("#a88450", 12, 16, 2, 1);
  fill("#a88450", 19, 17, 2, 1);
  fill("#a88450", 26, 16, 2, 1);
  // Seaweed
  fill("#758C69", 6, 11, 1, 5);
  fill("#758C69", 7, 9, 1, 7);
  fill("#758C69", 24, 12, 1, 4);
  fill("#758C69", 25, 10, 1, 6);

  // Fish clipped to the water area
  ctx.save();
  ctx.beginPath();
  ctx.rect(px + WATER_X, py + WATER_Y, WATER_W, WATER_H);
  ctx.clip();
  const shown = fish.slice(0, 5);
  for (let i = 0; i < shown.length; i += 1) {
    const f = shown[i];
    const art = FISH_ART[f.id];
    const pos = tankFishAt(i, art.w, art.h, clock, reduced);
    if (pos.right) {
      ctx.save();
      ctx.translate(px + pos.x + art.w, py + pos.y);
      ctx.scale(-1, 1);
      drawFish(ctx, f.id, 0, 0, 1);
      ctx.restore();
    } else {
      drawFish(ctx, f.id, px + pos.x, py + pos.y, 1);
    }
  }
  ctx.restore();

  // Glass glare
  fill("#e6f4f5", 3, 4, 1, 6);
  fill("#e6f4f5", 5, 4, 1, 3);
}
