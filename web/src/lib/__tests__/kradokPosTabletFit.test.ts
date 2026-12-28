/**
 * Kradok POS demo page: how the tablet frame fits the window (Owner 2026-12-17, option 1).
 * With a mouse the frame may shrink down to 0.85: the POS's 52px buttons stay at 44px or more and
 * its 44px and 48px buttons shrink to about 37px and 41px. On a touch screen the frame only shows
 * at full size, so every button keeps its real size. Otherwise the screen fills the stage at real size.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BEZEL, GAP, MIN_FRAME_SCALE, SCREEN_H, SCREEN_W, fitTablet } from "../../app/work/kradok-pos/tabletFit.ts";

const FRAME_W = SCREEN_W + BEZEL * 2;
const FRAME_H = SCREEN_H + BEZEL * 2;
/** Button heights used by the copied POS screens (sheet ปิด 44, cart −/+ and confirm 48, main 52). */
const BUTTONS = [44, 48, 52];

function eachStage(visit: (w: number, h: number) => void) {
  for (let w = 600; w <= 2600; w += 37) {
    for (let h = 400; h <= 1600; h += 29) visit(w, h);
  }
}

describe("fitTablet with a mouse (pointer: fine)", () => {
  it("shows the frame at full size when the stage is big enough, never scaling up", () => {
    assert.deepEqual(fitTablet(2560, 1300, false), { mode: "frame", scale: 1 });
    assert.deepEqual(fitTablet(FRAME_W + GAP * 2, FRAME_H + GAP * 2, false), { mode: "frame", scale: 1 });
  });

  it("scales the frame down to fit while the scale stays at or above 0.85", () => {
    const fit = fitTablet(1920, 860, false);
    assert.ok(fit.mode === "frame" && fit.scale >= MIN_FRAME_SCALE && fit.scale < 1);
    assert.equal(fitTablet(1920, Math.ceil(FRAME_H * MIN_FRAME_SCALE) + GAP * 2, false).mode, "frame");
  });

  it("fills the stage at real size when the frame would shrink below 0.85", () => {
    assert.deepEqual(fitTablet(1366, 690, false), { mode: "fill" });
    assert.deepEqual(fitTablet(1440, 760, false), { mode: "fill" });
    assert.deepEqual(fitTablet(900, 1200, false), { mode: "fill" });
  });

  it("keeps the 52px buttons at 44px or more and the 44px/48px buttons at 37px or more", () => {
    eachStage((w, h) => {
      const fit = fitTablet(w, h, false);
      if (fit.mode !== "frame") return;
      assert.ok(52 * fit.scale >= 44, `${w}x${h} scale ${fit.scale}`);
      for (const size of BUTTONS) assert.ok(size * fit.scale >= 37, `${size}px at ${w}x${h} scale ${fit.scale}`);
    });
  });
});

describe("fitTablet on a touch screen (pointer: coarse)", () => {
  it("shows the frame only at full size", () => {
    assert.deepEqual(fitTablet(2560, 1300, true), { mode: "frame", scale: 1 });
    assert.deepEqual(fitTablet(FRAME_W + GAP * 2, FRAME_H + GAP * 2, true), { mode: "frame", scale: 1 });
    // Big enough for a mouse at a smaller scale, but not for touch.
    assert.equal(fitTablet(1920, 860, false).mode, "frame");
    assert.deepEqual(fitTablet(1920, 860, true), { mode: "fill" });
  });

  it("fills the stage at real size on iPads in landscape", () => {
    assert.deepEqual(fitTablet(1024, 700, true), { mode: "fill" });
    assert.deepEqual(fitTablet(1180, 760, true), { mode: "fill" });
    // 12.9-inch iPad: about 880 high below the browser bars and the demo bar.
    assert.deepEqual(fitTablet(1366, 880, true), { mode: "fill" });
  });

  it("keeps every button, 44px and up, at its real size whenever the frame is shown", () => {
    eachStage((w, h) => {
      const fit = fitTablet(w, h, true);
      if (fit.mode !== "frame") return;
      assert.equal(fit.scale, 1, `${w}x${h}`);
      for (const size of BUTTONS) assert.ok(size * fit.scale >= 44, `${size}px at ${w}x${h}`);
    });
  });
});
