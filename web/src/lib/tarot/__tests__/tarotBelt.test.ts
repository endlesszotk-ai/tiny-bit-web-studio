import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BELT_CARD_COUNT,
  BELT_CARD_W,
  BELT_DRAG_THRESHOLD_PX,
  BELT_LOOP_W,
  BELT_PITCH,
  fillRemainingIndexes,
  getBeltCardLayout,
  getBeltIndexAtCenter,
  getBeltMetrics,
  getCenteredBeltOffset,
  getInitialCursorIndex,
  getNextUntakenIndex,
  isBeltTap,
  normalizeBeltOffset,
} from "../tarotBelt.ts";

describe("normalizeBeltOffset", () => {
  it("wraps negative and overflowing offsets into [0, loopW)", () => {
    assert.equal(normalizeBeltOffset(0), 0);
    assert.equal(normalizeBeltOffset(BELT_LOOP_W), 0);
    assert.equal(normalizeBeltOffset(-10), BELT_LOOP_W - 10);
    assert.equal(normalizeBeltOffset(BELT_LOOP_W + 42), 42);
    assert.equal(normalizeBeltOffset(-BELT_LOOP_W - 5), BELT_LOOP_W - 5);
  });
});

describe("getBeltCardLayout", () => {
  it("marks cards near viewport visible and distant cards hidden", () => {
    const center = getBeltCardLayout(0, 140, 390);
    assert.equal(center.visible, true);
    assert.ok(Math.abs(center.x - 140) < 0.01);
    assert.ok(Math.abs(center.y) < 1);
    assert.ok(Math.abs(center.rotDeg) < 1);

    const far = getBeltCardLayout(40, 0, 390);
    assert.equal(far.visible, false);
  });

  it("wraps the last card cleanly to the left edge when offset is near 0", () => {
    const wrapped = getBeltCardLayout(BELT_CARD_COUNT - 1, 10, 390);
    assert.equal(wrapped.visible, true);
    assert.ok(Math.abs(wrapped.x - (10 - BELT_PITCH)) < 0.01);
  });

  it("fans cards symmetrically at viewport edges", () => {
    const leftEdge = getBeltCardLayout(0, -48, 390);
    const rightEdge = getBeltCardLayout(0, 390 - 48, 390);
    assert.ok(leftEdge.y > 10);
    assert.ok(rightEdge.y > 10);
    assert.ok(leftEdge.rotDeg < 0);
    assert.ok(rightEdge.rotDeg > 0);
  });
});

describe("isBeltTap", () => {
  it("treats moves strictly under 9px as taps and >= 9px as drags", () => {
    assert.equal(BELT_DRAG_THRESHOLD_PX, 9);
    assert.equal(isBeltTap(0), true);
    assert.equal(isBeltTap(8.99), true);
    assert.equal(isBeltTap(9), false);
    assert.equal(isBeltTap(25), false);
  });
});

describe("keyboard centering and untaken navigation", () => {
  it("centers a card and recovers its index at center", () => {
    const vw = 390;
    const offset = getCenteredBeltOffset(12, vw);
    assert.equal(getBeltIndexAtCenter(offset, vw), 12);

    const offset0 = getCenteredBeltOffset(0, vw);
    assert.equal(getBeltIndexAtCenter(offset0, vw), 0);

    const offsetLast = getCenteredBeltOffset(BELT_CARD_COUNT - 1, vw);
    assert.equal(getBeltIndexAtCenter(offsetLast, vw), BELT_CARD_COUNT - 1);
  });

  it("skips taken cards in both directions and wraps around", () => {
    const taken = new Set<number>([1, 2, 77]);
    assert.equal(getNextUntakenIndex(0, 1, taken), 3);
    assert.equal(getNextUntakenIndex(0, -1, taken), 76);

    const allTaken = new Set<number>(Array.from({ length: BELT_CARD_COUNT }, (_, i) => i));
    assert.equal(getNextUntakenIndex(0, 1, allTaken), null);
  });

  it("picks centered card if untaken or next untaken otherwise", () => {
    const vw = 390;
    const offset = getCenteredBeltOffset(5, vw);
    assert.equal(getInitialCursorIndex(offset, vw, new Set()), 5);
    assert.equal(getInitialCursorIndex(offset, vw, new Set([5])), 6);
  });
});

describe("fillRemainingIndexes", () => {
  it("preserves picked order and adds unique untaken indexes up to targetCount", () => {
    const result = fillRemainingIndexes([10, 20, 30], 8, 78, () => 0);
    assert.equal(result.length, 8);
    assert.deepEqual(result.slice(0, 3), [10, 20, 30]);
    assert.equal(new Set(result).size, 8);
    assert.equal(
      result.every((idx) => idx >= 0 && idx < 78),
      true
    );
  });

  it("returns copy unchanged when already full", () => {
    const picked = [1, 2, 3];
    const result = fillRemainingIndexes(picked, 3);
    assert.deepEqual(result, picked);
    assert.notEqual(result, picked);
  });
});

describe("getBeltMetrics", () => {
  it("computes pitch and loopW from cardW and falls back for invalid values", () => {
    assert.deepEqual(getBeltMetrics(96), { cardW: 96, pitch: 106, loopW: BELT_LOOP_W });
    assert.deepEqual(getBeltMetrics(78), { cardW: 78, pitch: 88, loopW: 6864 });
    assert.deepEqual(getBeltMetrics(0), { cardW: BELT_CARD_W, pitch: BELT_PITCH, loopW: BELT_LOOP_W });
    assert.deepEqual(getBeltMetrics(Number.NaN), { cardW: BELT_CARD_W, pitch: BELT_PITCH, loopW: BELT_LOOP_W });
  });

  it("centers and recovers indexes accurately for 78px cards at 320px viewport", () => {
    const metrics = getBeltMetrics(78);
    const vw = 320;
    for (const index of [0, 40, 77]) {
      const offset = getCenteredBeltOffset(index, vw, metrics.loopW, metrics.pitch, metrics.cardW);
      assert.equal(getBeltIndexAtCenter(offset, vw, BELT_CARD_COUNT, metrics.pitch, metrics.cardW), index);
      const layout = getBeltCardLayout(index, offset, vw, metrics.loopW, metrics.pitch, metrics.cardW);
      assert.ok(Math.abs(layout.x + metrics.cardW / 2 - vw / 2) < 0.01);
    }
  });
});
