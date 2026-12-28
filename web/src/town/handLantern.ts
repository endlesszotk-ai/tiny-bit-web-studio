/**
 * Hand-held festival lantern position and 6x6 pixel art (W-31 1B).
 * Pure: no DOM access at import time.
 */
import type { Dir8 } from "./freeMove.ts";

export const HAND_LANTERN_ROWS = [
  "..oo..",
  ".oyyo.",
  "oyccyo",
  "oyccyo",
  ".oyyo.",
  "..oo..",
] as const;

export const HAND_LANTERN_COLORS: Readonly<Record<string, string>> = {
  o: "#3a2418",
  y: "#f0b44a",
  c: "#fff4c8",
};

/** Lantern top-left in world px relative to the hero's tile corner, plus draw order. */
export function handLanternAt(
  x: number,
  y: number,
  facing: Dir8,
  bob: number,
): { x: number; y: number; behind: boolean } {
  const by = y + bob;
  switch (facing) {
    case "down":
      return { x: x + 11, y: by + 5, behind: false };
    case "down-right":
    case "right":
      return { x: x + 12, y: by + 5, behind: false };
    case "down-left":
    case "left":
      return { x: x - 2, y: by + 5, behind: false };
    case "up":
      return { x: x + 11, y: by + 3, behind: true };
    case "up-right":
      return { x: x + 12, y: by + 3, behind: true };
    case "up-left":
      return { x: x - 2, y: by + 3, behind: true };
  }
}

/** Draws the 6x6 festival lantern at 1px per cell with a 1px handle above it. */
export function drawHandLantern(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.fillStyle = HAND_LANTERN_COLORS.o;
  ctx.fillRect(px + 2, py - 1, 1, 1);
  for (let row = 0; row < HAND_LANTERN_ROWS.length; row += 1) {
    const line = HAND_LANTERN_ROWS[row];
    for (let col = 0; col < line.length; col += 1) {
      const ch = line[col];
      if (ch === ".") continue;
      ctx.fillStyle = HAND_LANTERN_COLORS[ch];
      ctx.fillRect(px + col, py + row, 1, 1);
    }
  }
}
