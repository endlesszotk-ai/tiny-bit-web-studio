/**
 * A picture without empty bars around it: the scale is the largest whole one at
 * which one of the layouts still fits, and the stage then grows to fill the box.
 * The renderer draws more of the room into the extra pixels. Pure.
 */
import { fitScale, type Size } from "./shell.ts";

export interface StageRange {
  minW: number;
  minH: number;
  maxW: number;
  maxH: number;
}

export interface RoomyStage extends Size {
  /** Which of the ranges was taken. */
  range: number;
  /** CSS px per stage pixel. */
  css: number;
}

export function roomyStage(box: Size, dpr: number, ranges: readonly StageRange[]): RoomyStage {
  const grown = ranges.map(({ minW, minH, maxW, maxH }, range) => {
    const k = fitScale(box, { w: minW, h: minH }, dpr);
    // Even sizes keep centred things on whole pixels.
    const grow = (room: number, min: number, max: number) => Math.min(max, Math.max(min, Math.floor((room * dpr) / k / 2) * 2));
    return { k, css: k / dpr, w: grow(box.w, minW, maxW), h: grow(box.h, minH, maxH), range };
  });
  // The largest scale, then the one that fills more of the box.
  const [{ w, h, range, css }] = grown.sort((a, b) => b.k - a.k || b.w * b.h - a.w * a.h);
  return { w, h, range, css };
}
