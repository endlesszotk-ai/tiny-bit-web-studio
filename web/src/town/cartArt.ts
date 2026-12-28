/**
 * Pixel art for the flower cart beside the plaza (W-30 step 6A).
 * Pure canvas fillRect drawing; no DOM at import time.
 */
import type { Ctx } from "./games/kitArt.ts";

export const CART_SIZE = { w: 32, h: 28 } as const;

const K = "#292d32";

const FLOWER_COLORS = {
  r: ["#d8644a", "#ffd884"],
  y: ["#f0b44a", "#a86a28"],
  w: ["#fff6e0", "#e8a23c"],
  p: ["#d98aa8", "#ffe9a8"],
  v: ["#8f7ac0", "#ffe9a8"],
} as const;

type FlowerColor = keyof typeof FLOWER_COLORS;

const FLOWERS: readonly (readonly [number, number, FlowerColor])[] = [
  [5, 10, "r"],
  [14, 11, "w"],
  [22, 10, "y"],
  [27, 12, "p"],
  [9, 9, "p"],
  [18, 9, "r"],
  [25, 8, "w"],
  [3, 13, "y"],
  [12, 6, "y"],
  [21, 6, "v"],
  [7, 5, "w"],
  [16, 4, "p"],
  [10, 13, "v"],
  [19, 13, "y"],
  [28, 7, "r"],
  [23, 14, "r"],
  [6, 14, "w"],
];

/** Draws the flower cart at world pixel `(x, y)`. */
export function drawCart(ctx: Ctx, x: number, y: number, full: boolean): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const fill = (color: string, dx: number, dy: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(px + dx, py + dy, w, h);
  };

  if (full) {
    fill(K, 1, 6, 30, 11);
    fill(K, 5, 3, 22, 4);
    fill(K, 11, 1, 11, 3);
    fill("#4f6b45", 2, 7, 28, 10);
    fill("#4f6b45", 6, 4, 20, 4);
    fill("#4f6b45", 12, 2, 9, 3);
    fill("#758c69", 4, 8, 24, 2);
    fill("#758c69", 8, 5, 14, 1);
    fill("#3c5236", 3, 14, 26, 2);
  } else {
    fill(K, 2, 12, 28, 5);
    fill("#4f6b45", 3, 13, 26, 4);
    for (const a of [5, 14, 22, 27]) fill("#4f6b45", a, 11, 1, 3);
    fill("#758c69", 8, 13, 3, 1);
    fill("#758c69", 18, 13, 3, 1);
  }

  const count = full ? FLOWERS.length : 4;
  for (let i = 0; i < count; i += 1) {
    const [fx, fy, c] = FLOWERS[i];
    const [petal, center] = FLOWER_COLORS[c];
    fill(petal, fx - 1, fy, 3, 1);
    fill(petal, fx, fy - 1, 1, 3);
    fill(center, fx, fy, 1, 1);
  }

  // Cart box
  fill(K, 0, 16, 32, 8);
  fill("#a8744a", 1, 17, 30, 2);
  fill("#8a5a34", 1, 19, 30, 2);
  fill("#6a4228", 1, 21, 30, 2);
  for (const a of [8, 16, 24]) fill("#5a3822", a, 17, 1, 6);
  fill("#c89058", 1, 17, 30, 1);

  // Bunting flags
  for (let i = 0; i < 5; i += 1) {
    const c = i % 2 === 0 ? "#b96f63" : "#f1e7d0";
    fill(c, 2 + 6 * i, 18, 4, 2);
    fill(c, 3 + 6 * i, 20, 2, 1);
  }

  // Wheels
  for (const a of [4, 21]) {
    fill(K, a + 1, 21, 5, 7);
    fill(K, a, 22, 7, 5);
    fill("#8a5a34", a + 1, 22, 5, 5);
    fill("#c89058", a + 3, 22, 1, 5);
    fill("#c89058", a + 1, 24, 5, 1);
    fill(K, a + 3, 24, 1, 1);
  }
}
