import assert from "node:assert/strict";
import test from "node:test";
import { drawGlow, type GlowCtx } from "../../town/glowSprite.ts";

test("drawGlow falls back to createRadialGradient and fillRect when document is unavailable", () => {
  assert.equal(typeof document, "undefined");

  const stops: Array<[number, string]> = [];
  const grad: CanvasGradient = {
    addColorStop(offset: number, color: string) {
      stops.push([offset, color]);
    },
  };
  let gradArgs: number[] | null = null;
  let rectArgs: number[] | null = null;
  let drawImageCalled = false;
  const fakeCtx: GlowCtx = {
    fillStyle: "",
    createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
      gradArgs = [x0, y0, r0, x1, y1, r1];
      return grad;
    },
    fillRect(x: number, y: number, w: number, h: number) {
      rectArgs = [x, y, w, h];
    },
    drawImage() {
      drawImageCalled = true;
    },
  };

  drawGlow(fakeCtx, 12, 34, 20, "rgba(255,196,110,0.9)", "rgba(0,0,0,0)");

  assert.equal(drawImageCalled, false);
  assert.deepEqual(gradArgs, [12, 34, 0, 12, 34, 20]);
  assert.deepEqual(stops, [
    [0, "rgba(255,196,110,0.9)"],
    [1, "rgba(0,0,0,0)"],
  ]);
  assert.equal(fakeCtx.fillStyle, grad);
  assert.deepEqual(rectArgs, [-8, 14, 40, 40]);
});
