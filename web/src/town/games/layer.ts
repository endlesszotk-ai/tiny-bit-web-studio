/**
 * A part of the picture that seldom changes, painted once and then copied. A
 * room drawn in thousands of small rectangles every frame is too slow on a
 * weak phone.
 */
import type { Ctx } from "./kitArt.ts";

export type Layer = (ctx: Ctx, key: string, w: number, h: number, paint: (ctx: Ctx) => void) => void;

export function createLayer(): Layer {
  let canvas: HTMLCanvasElement | null = null;
  let painted = "";
  return (ctx, key, w, h, paint) => {
    canvas ??= document.createElement("canvas");
    if (painted !== key || canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      // Kept in main memory, so a lost GPU context cannot blank it (BH-R8-1).
      const own = canvas.getContext("2d", { willReadFrequently: true });
      if (!own) {
        paint(ctx);
        return;
      }
      paint(own);
      painted = key;
    }
    ctx.drawImage(canvas, 0, 0);
  };
}
