/**
 * The darkroom's picture, drawn in code: the film, the test prints under a
 * small white lamp, the enlarger, the tray under the red lamp and the wall
 * where the finished print hangs. Light and tray show one bar with one green
 * zone, always in the same place. Everything to play with is in the middle 184x144;
 * a bigger stage shows more of the room around it. Photos arrive as light
 * values 0..1.
 */
import { spriteFrame, type SpriteSet } from "../../townCast.ts";
import type { Dir8 } from "../../freeMove.ts";
import type { TownArt } from "../../townArt.ts";
import { BRASS, CREAM, OAK, OUTLINE, PINE, box, glow, rect, sparkle, type Ctx, type Tones } from "../kitArt.ts";
import { clamp, ease } from "../kit.ts";
import { digits } from "../pixelDigits.ts";
import {
  DARK_SECONDS,
  DEV_FOG,
  DEV_READY,
  LEAK_SECONDS,
  LIGHT_MAX,
  SLIDE_SECONDS,
  TESTS,
  WAVE_SECONDS,
  density,
  developReady,
  fogOf,
  hasPhoto,
  lightReady,
  lightZone,
  photoOf,
  stopsOf,
  testStops,
  type DarkroomState,
  type Judged,
  type Paper,
} from "./logic.ts";
import { DARKROOM_PHOTOS, PHOTO_H, PHOTO_W, TEST_H, TEST_W } from "./photos.ts";

/** The middle of the picture, where the game happens; drawing below counts from its corner. */
export const CORE = { w: 184, h: 144 } as const;
/** Where the middle starts on a stage of this size. */
export const coreAt = (stage: { w: number; h: number }) => ({
  x: Math.floor((stage.w - CORE.w) / 2),
  y: Math.floor((stage.h - CORE.h) * 0.68),
});
/** The finished print is drawn finer than the pixel art: the real photograph. */
export const FINE = 4;

/** Light in the scene, 0..1, row by row. */
export interface PhotoPixels {
  small: Float32Array;
  fine: Float32Array;
  paper: Paper;
}

/** The light values of a photo's test corner. */
export function testCorner(small: Float32Array, { x, y }: { x: number; y: number }): number[] {
  return Array.from({ length: TEST_W * TEST_H }, (_, i) => small[(y + Math.floor(i / TEST_W)) * PHOTO_W + x + (i % TEST_W)]);
}

export interface DarkroomFx {
  /** Seconds since the print was judged. */
  sinceResult: number;
  art: TownArt;
  hero: SpriteSet;
  host: SpriteSet;
}

/** What the stage shows, counted from the middle's corner. */
interface View {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Where the three test prints lie, for the drawing and the tap areas: the print, and room for its name. */
export const testSpot = (i: number) => ({ x: 4 + i * 61, y: 32, w: 54, h: 90 });
const TEST_PRINT = { w: 54, h: 72 } as const;
export const TRAY = { x: 12, y: 36, w: 160, h: 106 } as const;
/** The needle's bar, over the enlarger and over the tray alike. */
export const BAR = { x: 46, y: 9, w: 132, h: 15 } as const;
/** The needle's bar in the tray ends a little after the last good moment. */
const DEV_BAR = 82;

/** What Jai can point at. */
export type DarkTarget = "tests" | "bar" | "tray" | "door";
export const targetRect = (target: DarkTarget) =>
  ({
    tests: { x: 2, y: 30, w: 180, h: 94 },
    bar: { x: BAR.x - 3, y: BAR.y - 3, w: BAR.w + 6, h: BAR.h + 6 },
    // The sheet, so that the arrow over it leaves the needle in sight.
    tray: { x: PAPER.x - 3, y: PAPER.y - 1, w: PHOTO_W + 6, h: PHOTO_H + 4 },
    door: { x: 10, y: 0, w: 30, h: 32 },
  })[target];
const PAPER = { x: 32, y: 49 } as const;

const NIGHT = "#1c0709";
/** The coffee shop's "now" is green too. */
const GREEN = "#5c7a52";
const GREEN_LIT = "#a6d68c";
const WALL = "#2e0b0d";
const WALL_LINE = "#3c1011";
const RED_DARK = "#5a1614";
const RED_LIT = "#e0483c";
const TRAY_TONES: Tones = ["#a8443a", "#d8705e", "#6e211d"];
const DARK_WOOD: Tones = ["#4a1a18", "#6e2a24", "#2c0c0e"];
export const PAPER_RED = [240, 122, 102] as const;
export const BLACK_RED = [20, 5, 8] as const;
export const PAPER_WHITE = [244, 240, 232] as const;
export const BLACK_WHITE = [18, 16, 18] as const;

/** A print that can be drawn: one of this visit, or one the wall remembers. */
type Hung = Pick<Judged, "photo" | "verdict"> & Exposure;

interface Exposure {
  stops: number;
  dev: number;
  leaked: boolean;
}

/** Blackness of one point of the paper, faults included. */
function blackness(light: number, p: Exposure, paper: Paper, x: number, y: number): number {
  const leak = p.leaked ? clamp(1.05 - x / 95 - y / 260, 0, 1) : 0;
  const d = density(light, p.stops, p.dev, fogOf(p.dev), paper);
  return clamp(d + leak * 0.75 * (1 - d), 0, 1);
}

type Rgb = readonly [number, number, number];
export const mix = (from: Rgb, to: Rgb, t: number) =>
  `rgb(${Math.round(from[0] + (to[0] - from[0]) * t)},${Math.round(from[1] + (to[1] - from[1]) * t)},${Math.round(from[2] + (to[2] - from[2]) * t)})`;

function newCanvas(w: number, h: number): CanvasRenderingContext2D | null {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  // CPU-backed: written pixel by pixel, and safe when the GPU drops its canvases.
  return c.getContext("2d", { willReadFrequently: true });
}

/** Fills a canvas pixel by pixel with paper-to-black tones. */
function develop(ctx: CanvasRenderingContext2D, paper: Rgb, black: Rgb, at: (x: number, y: number) => number) {
  const { width, height } = ctx.canvas;
  const img = ctx.createImageData(width, height);
  for (let y = 0, i = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1, i += 4) {
      const d = at(x, y);
      for (let c = 0; c < 3; c += 1) img.data[i + c] = paper[c] + (black[c] - paper[c]) * d;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export interface DarkroomPainter {
  photos: Map<number, PhotoPixels>;
  draw: (ctx: Ctx, stage: { w: number; h: number }, s: DarkroomState, clock: number, reduced: boolean, fx: DarkroomFx) => void;
}

export function createPainter(): DarkroomPainter {
  const photos = new Map<number, PhotoPixels>();
  const layers = new Map<string, { key: string; ctx: CanvasRenderingContext2D }>();
  const finished = new WeakMap<Hung, HTMLCanvasElement>();

  /** A named canvas that is painted again only when `key` changes. */
  const layer = (name: string, key: string, w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) => {
    let found = layers.get(name);
    if (!found) {
      const ctx = newCanvas(w, h);
      if (!ctx) return null;
      found = { key: "", ctx };
      layers.set(name, found);
    }
    if (found.key !== key) {
      paint(found.ctx);
      found.key = key;
    }
    return found.ctx.canvas;
  };

  /** One print in full detail under white light. */
  const finePrint = (print: Hung): HTMLCanvasElement | null => {
    const pixels = photos.get(print.photo);
    const kept = finished.get(print);
    if (kept || !pixels) return kept ?? null;
    const ctx = newCanvas(PHOTO_W * FINE, PHOTO_H * FINE);
    if (!ctx) return null;
    develop(ctx, PAPER_WHITE, BLACK_WHITE, (x, y) => blackness(pixels.fine[y * PHOTO_W * FINE + x], print, pixels.paper, x / FINE, y / FINE));
    finished.set(print, ctx.canvas);
    return ctx.canvas;
  };

  /** Good prints from earlier visits, as the wall remembers them. */
  const kept = new Map<string, Hung>();
  const remembered = (s: DarkroomState): Hung[] =>
    DARKROOM_PHOTOS.flatMap((_, photo) => {
      if (!hasPhoto(s.wall.hung, photo) || s.hanging.some((p) => p.photo === photo) || !photos.has(photo)) return [];
      const verdict = hasPhoto(s.wall.gold, photo) ? "perfect" : "pass";
      const key = `${photo}${verdict}`;
      const print: Hung = kept.get(key) ?? { photo, verdict, stops: 0, dev: 56, leaked: false };
      kept.set(key, print);
      return [print];
    });

  /** The wall's and the visit's prints on a line across the top. */
  const hangingLine = (ctx: Ctx, v: View, s: DarkroomState, clock: number, reduced: boolean) => {
    rect(ctx, "#8a3a30", v.x0, 5, v.x1 - v.x0, 1);
    [...remembered(s), ...s.hanging].slice(-6).forEach((print, i) => {
      const small = finePrint(print);
      const x = 4 + i * 30;
      const sway = reduced ? 0 : Math.round(Math.sin(clock * 1.3 + i) * 0.7);
      rect(ctx, OUTLINE, x - 1 + sway, 7, 28, 20);
      if (small) {
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(small, x + sway, 8, 26, 18);
        ctx.imageSmoothingEnabled = false;
      }
      if (print.verdict === "perfect") {
        rect(ctx, BRASS[1], x - 1 + sway, 26, 28, 2);
        rect(ctx, BRASS[1], x - 1 + sway, 7, 28, 1);
      }
      for (const peg of [3, 21]) {
        rect(ctx, OUTLINE, x + peg - 1 + sway, 2, 4, 8);
        rect(ctx, PINE[1], x + peg + sway, 3, 2, 6);
      }
    });
  };

  /** A shelf of brown bottles and jars. */
  const shelf = (ctx: Ctx, x: number, y: number, w: number, seed: number) => {
    for (let at = x + 3, i = seed; at < x + w - 8; i += 1) {
      const kind = (i * 7 + 3) % 5;
      const wide = kind === 1 ? 10 : 7;
      const tall = 9 + ((i * 5) % 8);
      box(ctx, kind === 3 ? ["#7c4a44", "#b0726a", "#4a2224"] : ["#5e2018", "#93382a", "#3a0f0e"], at, y - tall, wide, tall);
      if (kind !== 1) box(ctx, ["#3a0f0e", "#6e211d", "#1c0709"], at + 1, y - tall - 3, wide - 2, 4);
      rect(ctx, "#d8907c", at + 2, y - Math.ceil(tall / 2) - 1, wide - 4, 3);
      at += wide + 2 + (i % 3);
    }
    box(ctx, DARK_WOOD, x, y, w, 4);
    for (const b of [x + 4, x + w - 7]) rect(ctx, "#2c0c0e", b, y + 4, 3, 4);
  };

  const room = (ctx: Ctx, v: View, clock: number, reduced: boolean) => {
    const w = v.x1 - v.x0;
    rect(ctx, WALL, v.x0, v.y0, w, v.y1 - v.y0);
    for (let y = Math.floor(v.y0 / 12) * 12 - 1; y < 122; y += 12) {
      rect(ctx, WALL_LINE, v.x0, y, w, 1);
      const shift = ((y + 1) / 12) % 2 === 0 ? 0 : 12;
      for (let x = Math.floor(v.x0 / 24) * 24 + shift; x < v.x1; x += 24) rect(ctx, WALL_LINE, x, y - 11, 1, 11);
    }
    // The safelight over the bench, where there is room for it.
    if (v.y0 < -30) {
      const y = v.y0 + 15;
      rect(ctx, OUTLINE, 91, v.y0, 2, 8);
      box(ctx, ["#4a3a44", "#7a6872", "#2a1c26"], 78, v.y0 + 7, 28, 7);
      box(ctx, [RED_LIT, "#ffb0a0", "#93261f"], 82, y - 2, 20, 5);
      glow(ctx, RED_LIT, 0.16, 92, y + 4, 40, 18);
      glow(ctx, RED_LIT, 0.1, 92, y + 14, 76, 40);
    }
    if (v.x0 < -50) {
      const wing = Math.min(84, -v.x0 - 16);
      shelf(ctx, -12 - wing, 46, wing, 2);
      shelf(ctx, -12 - wing, 84, wing, 9);
      shelf(ctx, 196, 46, wing, 5);
      // A tap and its sink on the right.
      box(ctx, ["#5b5264", "#8a8194", "#352c40"], 206, 98, 58, 24);
      rect(ctx, "#1c1222", 210, 101, 50, 4);
      box(ctx, ["#8a8194", "#c4bccc", "#5b5264"], 232, 74, 5, 24);
      box(ctx, ["#8a8194", "#c4bccc", "#5b5264"], 222, 74, 14, 5);
      if (!reduced) rect(ctx, "#d8b0b4", 223, 80 + Math.floor((clock * 26) % 20), 1, 2);
    }
    glow(ctx, RED_LIT, reduced ? 0.1 : 0.1 + 0.012 * Math.sin(clock * 2.1), 92, 58, 110, 64);
  };

  const counter = (ctx: Ctx, v: View, y: number) => {
    const w = v.x1 - v.x0;
    rect(ctx, OUTLINE, v.x0, y, w, 1);
    rect(ctx, "#8a3a30", v.x0, y + 1, w, 2);
    rect(ctx, RED_DARK, v.x0, y + 3, w, v.y1 - y);
    for (let x = Math.floor(v.x0 / 46) * 46 + 14; x < v.x1; x += 46) for (let at = y + 7; at < v.y1; at += 14) rect(ctx, "#45100f", x + (at % 3) * 9, at, 24, 1);
  };

  /** One of the three test prints: the same half of the photo with little, some or much light. */
  const testPrint = (s: DarkroomState, i: number): HTMLCanvasElement | null => {
    const photo = photoOf(s);
    const pixels = photos.get(photo);
    if (!pixels) return null;
    const { w, h } = { w: 60 * FINE, h: PHOTO_H * FINE };
    const left = clamp(DARKROOM_PHOTOS[photo].test.x + TEST_W / 2 - 30, 0, PHOTO_W - 60) * FINE;
    return layer(`test${i}`, `${photo},${s.ideal}`, w, h, (o) =>
      develop(o, PAPER_WHITE, BLACK_WHITE, (x, y) => density(pixels.fine[y * PHOTO_W * FINE + left + x], testStops(i, s.ideal), 60, 0, pixels.paper)),
    );
  };

  const smooth = (ctx: Ctx, image: CanvasImageSource | null, x: number, y: number, w: number, h: number) => {
    if (!image) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, x, y, w, h);
    ctx.imageSmoothingEnabled = false;
  };

  /** The job at a glance: a film below, an arrow, and the empty frame it is for. */
  const drawFilm = (ctx: Ctx, v: View, s: DarkroomState, clock: number, reduced: boolean) => {
    room(ctx, v, clock, reduced);
    counter(ctx, v, 92);
    glow(ctx, "#ffe9c4", 0.16, 92, 36, 70, 44);
    box(ctx, OAK, 50, 4, 84, 58);
    rect(ctx, OUTLINE, 55, 9, 74, 48);
    rect(ctx, "#efe7d8", 56, 10, 72, 46);
    for (let i = 0; i < 9; i += 1) for (const y of [14, 51]) rect(ctx, "#b8a78c", 60 + i * 7.4, y, 4, 1);
    for (let i = 0; i < 6; i += 1) for (const x of [60, 123]) rect(ctx, "#b8a78c", x, 16 + i * 6, 1, 4);
    const lift = reduced ? 0 : Math.floor(clock * 2) % 2;
    for (let i = 0; i < 6; i += 1) rect(ctx, BRASS[1], 91 - i * 2, 68 + i * 2 - lift, 2 + i * 4, 2);
    rect(ctx, BRASS[1], 88, 80 - lift, 8, 10);
    const pixels = photos.get(photoOf(s));
    rect(ctx, OUTLINE, v.x0, 96, v.x1 - v.x0, 44);
    rect(ctx, "#3a1a10", v.x0, 97, v.x1 - v.x0, 42);
    for (let x = Math.floor(v.x0 / 9) * 9; x < v.x1; x += 9) for (const y of [99, 133]) rect(ctx, "#d98a58", x + 2, y, 5, 3);
    const film = pixels && layer("film", String(photoOf(s)), PHOTO_W * 2, PHOTO_H * 2, (o) =>
      develop(o, [70, 26, 12], [240, 164, 112], (x, y) => 1 - pixels.fine[y * 2 * PHOTO_W * FINE + x * 2]),
    );
    for (let x = 92 - 23 - 49 * Math.ceil((92 - v.x0) / 49); x < v.x1; x += 49) {
      if (x === 69 && film) smooth(ctx, film, x, 104, 46, 27);
      else rect(ctx, "#8a4a2c", x, 104, 46, 27);
    }
  };

  const drawStrip = (ctx: Ctx, v: View, s: DarkroomState, clock: number, reduced: boolean) => {
    room(ctx, v, clock, reduced);
    counter(ctx, v, 124);
    // The white lamp for judging prints lights the board.
    glow(ctx, "#ffe9c4", 0.16, 92, 72, 100, 56);
    glow(ctx, "#ffe9c4", 0.14, 92, 72, 84, 46);
    for (let i = 0; i < TESTS; i += 1) {
      const chosen = i === s.pick;
      const { x, y } = testSpot(i);
      rect(ctx, "rgba(0,0,0,0.35)", x + 2, y + 3, TEST_PRINT.w, TEST_PRINT.h);
      if (chosen) {
        rect(ctx, OUTLINE, x - 3, y - 3, TEST_PRINT.w + 6, TEST_PRINT.h + 6);
        rect(ctx, BRASS[1], x - 2, y - 2, TEST_PRINT.w + 4, TEST_PRINT.h + 4);
      }
      rect(ctx, "#f4f0e8", x, y, TEST_PRINT.w, TEST_PRINT.h);
      smooth(ctx, testPrint(s, i), x + 1, y + 1, TEST_PRINT.w - 2, TEST_PRINT.h - 2);
    }
    ctx.save();
    ctx.translate(0, v.y0 < -16 ? -14 : -3);
    hangingLine(ctx, v, s, clock, reduced);
    ctx.restore();
  };

  /** Needle and green zone: the one sign for "now", over the light and over the tray. */
  const drawBar = (ctx: Ctx, at: number, from: number, to: number, ready: boolean, clock: number, reduced: boolean) => {
    const { x, y, w, h } = BAR;
    const left = x + 3;
    const wide = w - 6;
    const px = (t: number) => left + Math.round(clamp(t, 0, 1) * wide);
    box(ctx, ["#352c40", "#5b5264", "#1c1222"], x, y, w, h);
    rect(ctx, "#140c18", left, y + 4, wide, h - 8);
    const on = ready && (reduced || Math.floor(clock * 5) % 2 === 0);
    rect(ctx, on ? GREEN_LIT : GREEN, px(from), y + 3, px(to) - px(from), h - 6);
    rect(ctx, GREEN_LIT, px(from), y + 2, px(to) - px(from), 1);
    rect(ctx, GREEN_LIT, px(from), y + h - 3, px(to) - px(from), 1);
    const n = px(at);
    rect(ctx, OUTLINE, n - 2, y - 2, 5, h + 4);
    rect(ctx, "#fff8ea", n - 1, y - 1, 3, h + 2);
  };

  const drawExpose = (ctx: Ctx, v: View, s: DarkroomState, clock: number, reduced: boolean) => {
    room(ctx, v, clock, reduced);
    counter(ctx, v, 122);
    lineAbove(ctx, v, s, clock, reduced);
    // Column and head of the enlarger.
    box(ctx, ["#5b5264", "#8a8194", "#352c40"], 26, 34, 7, 90);
    box(ctx, ["#5b5264", "#8a8194", "#352c40"], 26, 40, 48, 6);
    box(ctx, DARK_WOOD, 14, 120, 142, 8);
    box(ctx, ["#5b5264", "#8a8194", "#352c40"], 68, 32, 40, 20);
    box(ctx, ["#352c40", "#5b5264", "#1c1222"], 78, 51, 20, 8);
    if (s.lit) {
      rect(ctx, "#fff4c8", 72, 37, 3, 9);
      rect(ctx, "#fff4c8", 101, 37, 3, 9);
      // The cone of light, in steps.
      const alpha = ctx.globalAlpha;
      ctx.globalAlpha = 0.28;
      for (let i = 0; i < 6; i += 1) rect(ctx, "#ffe9b0", 82 - i * 7, 59 + i * 2, 20 - 8 + 8 + i * 14 - 6, 2);
      ctx.globalAlpha = alpha;
    }
    // Paper on the easel, facing us.
    box(ctx, DARK_WOOD, 42, 70, 100, 50);
    rect(ctx, s.lit ? "#fff0c0" : "#c4574a", 45, 73, 94, 44);
    const photo = photoOf(s);
    const pixels = photos.get(photo);
    if (s.lit && pixels) {
      const cast = layer("cast", String(photo), 94, 44, (o) =>
        develop(o, [255, 244, 206], [92, 38, 20], (x, y) => pixels.small[Math.floor(8 + y * 1.5) * PHOTO_W + Math.floor(x * 1.27)]),
      );
      if (cast) ctx.drawImage(cast, 45, 73);
    }
    // The chosen test print, pinned beside the paper: this much light.
    rect(ctx, OUTLINE, 3, 59, 21, 28);
    rect(ctx, BRASS[1], 4, 60, 19, 26);
    smooth(ctx, testPrint(s, s.pick ?? s.ideal), 5, 61, 17, 24);
    rect(ctx, RED_LIT, 11, 57, 4, 4);
    const zone = lightZone(s);
    drawBar(ctx, s.exposed / LIGHT_MAX, zone.from / LIGHT_MAX, zone.to / LIGHT_MAX, lightReady(s), clock, reduced);
  };

  /** The line of prints where the stage shows the wall above the bar. */
  const lineAbove = (ctx: Ctx, v: View, s: DarkroomState, clock: number, reduced: boolean) => {
    if (v.y0 >= -30) return;
    ctx.save();
    ctx.translate(0, -34);
    hangingLine(ctx, v, s, clock, reduced);
    ctx.restore();
  };

  const drawTray = (ctx: Ctx, v: View, s: DarkroomState, clock: number, reduced: boolean) => {
    room(ctx, v, clock, reduced);
    lineAbove(ctx, v, s, clock, reduced);
    counter(ctx, v, 30);
    const lean = s.side === null ? 0 : s.side === "left" ? -1 : 1;
    const swing = s.step === "develop" ? ease(clamp(s.sinceRock / WAVE_SECONDS, 0, 1)) : 0;
    const { x, y, w, h } = TRAY;
    rect(ctx, "rgba(0,0,0,0.35)", x + 2, y + 3, w, h);
    box(ctx, TRAY_TONES, x, y, w, h);
    box(ctx, ["#7c2a24", "#5a1614", "#93362e"], x + 5, y + 5, w - 10, h - 10);
    const pool = { x: x + 6, y: y + 6, w: w - 12, h: h - 12 };
    rect(ctx, "#5e1c1a", pool.x, pool.y, pool.w, pool.h);

    // The sheet, sliding in and then rocking with the tray.
    const drop = s.step === "slide" ? Math.round((1 - ease(s.wait / SLIDE_SECONDS)) * -90) : 0;
    const px = PAPER.x + (reduced ? 0 : Math.round(lean * (swing * 2 - 1)));
    const py = PAPER.y + drop;
    const pixels = photos.get(photoOf(s));
    ctx.save();
    ctx.beginPath();
    ctx.rect(pool.x, pool.y, pool.w, pool.h);
    ctx.clip();
    const fog = fogOf(s.dev);
    rect(ctx, OUTLINE, px - 4, py - 4, PHOTO_W + 8, PHOTO_H + 8);
    rect(ctx, mix(PAPER_RED, BLACK_RED, fog * 0.6), px - 3, py - 3, PHOTO_W + 6, PHOTO_H + 6);
    if (pixels) {
      const leaked = s.leak.phase === "spoiled";
      const print = { stops: stopsOf(s.exposed, s.ideal), dev: s.dev, leaked };
      const wet = layer("wet", `${photoOf(s)},${s.exposed},${s.dev.toFixed(1)},${leaked}`, PHOTO_W, PHOTO_H, (o) =>
        // The red lamp makes a print look darker than it is.
        develop(o, PAPER_RED, BLACK_RED, (ix, iy) => Math.min(1, blackness(pixels.small[iy * PHOTO_W + ix], print, pixels.paper, ix, iy) * 1.22)),
      );
      if (wet) ctx.drawImage(wet, px, py);
    }
    // Ripples and the wave to rock with.
    if (s.step === "develop") {
      for (let i = 0; i < 14; i += 1) {
        const rx = pool.x + ((i * 47 + (reduced ? 0 : Math.floor(clock * 5) * 3)) % pool.w);
        rect(ctx, "rgba(255,176,160,0.28)", rx, pool.y + 5 + ((i * 29) % (pool.h - 8)), 7, 1);
      }
      if (lean !== 0) {
        const at = pool.x + (lean > 0 ? swing : 1 - swing) * (pool.w - 8);
        for (let row = 0; row < pool.h; row += 4) {
          const bend = Math.round(Math.sin(row * 0.09) * 3) * -lean;
          rect(ctx, "rgba(255,210,196,0.62)", Math.round(at + bend), pool.y + row, 4, 4);
          rect(ctx, "rgba(255,176,160,0.3)", Math.round(at + bend - lean * 5), pool.y + row, 5, 4);
        }
      }
    }
    ctx.restore();
    if (s.leak.at !== null) drawDoor(ctx, s, clock, reduced);
    drawBar(ctx, s.dev / DEV_BAR, DEV_READY / DEV_BAR, DEV_FOG / DEV_BAR, developReady(s) && s.dev <= DEV_FOG, clock, reduced);
  };

  const drawDoor = (ctx: Ctx, s: DarkroomState, clock: number, reduced: boolean) => {
    const { phase, t } = s.leak;
    const open = phase === "open" ? ease(clamp((t + 0.35) / 0.5, 0, 1)) : phase === "shut" ? 1 - clamp(t / 0.15, 0, 1) : phase === "spoiled" ? 1 : 0;
    const gap = Math.round(open * 13);
    rect(ctx, OUTLINE, 10, 0, 30, 31);
    rect(ctx, "#fff4d0", 12, 2, 26, 28);
    if (gap > 5) drawCatPeek(ctx, 14, reduced ? 0 : clock);
    box(ctx, DARK_WOOD, 12 + gap, 2, 26 - gap, 28);
    if (gap < 20) rect(ctx, BRASS[1], 15 + gap, 16, 2, 3);
    if (gap === 0) return;
    // The wedge of white light creeping over the tray.
    const reach = phase === "open" ? clamp(t / LEAK_SECONDS, 0, 1) : open;
    const before = ctx.globalAlpha;
    ctx.globalAlpha = phase === "open" ? 0.5 : 0.22;
    const rows = Math.round(reach * 110);
    for (let i = 0; i < rows; i += 2) rect(ctx, "#fff4d0", 12, 31 + i, Math.round(gap + i * 0.95 * open), 2);
    ctx.globalAlpha = before;
  };

  /** A ginger head in the gap of the door, blinking at us. */
  const drawCatPeek = (ctx: Ctx, x: number, clock: number) => {
    const y = 15;
    rect(ctx, OUTLINE, x - 1, y - 4, 4, 5);
    rect(ctx, OUTLINE, x + 6, y - 4, 4, 5);
    rect(ctx, "#e08a3c", x, y - 3, 2, 4);
    rect(ctx, "#e08a3c", x + 7, y - 3, 2, 4);
    rect(ctx, OUTLINE, x - 1, y, 11, 10);
    rect(ctx, "#e08a3c", x, y, 9, 9);
    rect(ctx, "#f6c890", x + 2, y + 5, 5, 4);
    rect(ctx, "#b0602a", x + 4, y, 1, 3);
    const blink = Math.floor(clock * 3) % 7 === 6;
    rect(ctx, OUTLINE, x + 1, y + (blink ? 4 : 3), 2, blink ? 1 : 2);
    rect(ctx, OUTLINE, x + 6, y + (blink ? 4 : 3), 2, blink ? 1 : 2);
    rect(ctx, "#b04a3e", x + 4, y + 5, 1, 1);
    rect(ctx, "#e08a3c", x, y + 9, 9, 6);
  };

  /** Lamps out: only the drops falling from the lifted sheet. */
  const drawDark = (ctx: Ctx, v: View, s: DarkroomState, reduced: boolean) => {
    rect(ctx, NIGHT, v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
    const up = Math.round(ease(s.wait / 0.4) * 14);
    const y = 48 - up;
    rect(ctx, "#4a1816", PAPER.x - 3, y - 3, PHOTO_W + 6, PHOTO_H + 6);
    rect(ctx, "#36100f", PAPER.x, y, PHOTO_W, PHOTO_H);
    for (const x of [50, 128]) {
      box(ctx, ["#5b4a50", "#8a7a80", "#30242a"], x, y - 26, 4, 32);
      box(ctx, ["#5b4a50", "#8a7a80", "#30242a"], x + 4, y - 26, 4, 32);
    }
    if (!reduced) {
      for (let i = 0; i < 4; i += 1) {
        const fall = (s.wait * 1.6 + i * 0.27) % 1;
        rect(ctx, "#7c3a36", 44 + i * 31, Math.round(y + PHOTO_H + 4 + fall * fall * 40), 1, 3);
      }
    }
    // The hand on the switch: the last moment before the light.
    const near = clamp((s.wait - 0.5) / (DARK_SECONDS - 0.5), 0, 1);
    box(ctx, CREAM, 164, 60, 12, 18);
    rect(ctx, near < 0.8 ? OUTLINE : BRASS[1], 168, near < 0.8 ? 69 : 64, 4, 6);
  };

  const person = (ctx: Ctx, art: TownArt, sprite: SpriteSet, facing: Dir8, x: number, feet: number, hop: number) => {
    const f = spriteFrame(sprite, facing, false, 0);
    const image = art.img[f.image];
    if (image) ctx.drawImage(image, f.sx, f.sy, f.sw, f.sh, x + f.dx, feet - 16 + f.dy - hop, f.sw, f.sh);
  };

  const drawResult = (ctx: Ctx, v: View, s: DarkroomState, clock: number, reduced: boolean, fx: DarkroomFx) => {
    const print = s.result;
    if (!print) return;
    const { verdict } = print;
    const t = fx.sinceResult;
    // The gallery's cream wall and burgundy floor.
    const w = v.x1 - v.x0;
    rect(ctx, "#efe7d8", v.x0, v.y0, w, 120 - v.y0);
    for (let x = Math.floor(v.x0 / 46) * 46; x < v.x1; x += 46) rect(ctx, "#ddd2bf", x, v.y0, 1, 116 - v.y0);
    if (v.y0 < -12) {
      rect(ctx, "#ddd2bf", v.x0, v.y0, w, 10);
      rect(ctx, BRASS[0], v.x0, v.y0 + 10, w, 2);
      rect(ctx, "#cfc2ad", v.x0, v.y0 + 12, w, 1);
    }
    rect(ctx, "#cfc2ad", v.x0, 112, w, 2);
    rect(ctx, "#b8a78c", v.x0, 116, w, 4);
    rect(ctx, OUTLINE, v.x0, 120, w, 1);
    rect(ctx, "#873036", v.x0, 121, w, v.y1 - 121);
    rect(ctx, "#b04a3e", v.x0, 123, w, 1);
    if (v.y1 > 152) {
      rect(ctx, BRASS[2], v.x0, 149, w, 1);
      rect(ctx, "#5e1f28", v.x0, 150, w, v.y1 - 150);
    }
    if (v.x0 < -50) drawEarlier(ctx, s);
    // Picture light.
    glow(ctx, "#fff4c8", 0.35, 92, 56, 90, 58);
    box(ctx, BRASS, 72, 0, 40, 5);
    const at = { x: 23, y: 12, w: 138, h: 92 };
    if (verdict === "bad") {
      rect(ctx, "rgba(28,18,34,0.28)", at.x - 1, at.y + 1, at.w + 6, at.h + 6);
      rect(ctx, "#f4f0e8", at.x - 3, at.y - 3, at.w + 6, at.h + 6);
      for (const [x, y] of [[at.x - 7, at.y - 6], [at.x + at.w - 7, at.y - 6]]) rect(ctx, "rgba(224,196,120,0.85)", x, y, 14, 6);
    } else {
      const frame = verdict === "perfect" ? BRASS : OAK;
      const edge = verdict === "perfect" ? 8 : 6;
      rect(ctx, "rgba(28,18,34,0.28)", at.x - edge + 3, at.y - edge + 4, at.w + edge * 2, at.h + edge * 2);
      box(ctx, frame, at.x - edge, at.y - edge, at.w + edge * 2, at.h + edge * 2);
      rect(ctx, frame[2], at.x - 3, at.y - 3, at.w + 6, at.h + 6);
      rect(ctx, "#fbf7ee", at.x - 2, at.y - 2, at.w + 4, at.h + 4);
    }
    // From coarse pixels to the real photograph.
    const full = finePrint(print);
    if (full) {
      const stage = reduced ? 4 : Math.min(4, Math.floor(t / 0.16));
      if (stage < 4) {
        const w = 15 * 2 ** stage;
        const h = 10 * 2 ** stage;
        const coarse = layer(`mosaic${stage}`, `${s.sheets}`, w, h, (o) => {
          o.imageSmoothingEnabled = true;
          o.imageSmoothingQuality = "high";
          o.drawImage(full, 0, 0, w, h);
        });
        if (coarse) ctx.drawImage(coarse, at.x, at.y, at.w, at.h);
      } else {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(full, at.x, at.y, at.w, at.h);
        ctx.imageSmoothingEnabled = false;
      }
    }
    // The score on a brass plate under the frame.
    if (s.level > 0 && (reduced || t > 0.7)) {
      box(ctx, BRASS, 78, 109, 28, 11);
      digits(ctx, OUTLINE, String(print.score), 92, 112, 1);
    }
    drawVisitors(ctx, s, clock, reduced, fx);
    if (verdict === "perfect") {
      const shown = reduced ? 1 : t - 0.7;
      if (shown > 0) {
        for (const [i, [x, y]] of [[14, 10], [170, 16], [12, 98], [172, 96], [92, 4]].entries()) {
          if (reduced || Math.floor(clock * 3 + i * 1.7) % 3 !== 0) sparkle(ctx, "#fff4c8", x, y);
        }
      }
    }
    if (!reduced && t < 0.14) rect(ctx, `rgba(255,250,236,${0.9 - t * 5})`, v.x0, v.y0, w, v.y1 - v.y0);
  };

  /** Earlier good prints, of this visit or another, on either side, and a rope in front of them. */
  const drawEarlier = (ctx: Ctx, s: DarkroomState) => {
    const earlier = [...remembered(s), ...s.hanging.slice(0, -1).filter((p) => p.verdict !== "bad" && p.photo !== s.result?.photo)].slice(-2);
    for (const [i, x] of [-86, 206].entries()) {
      const print = earlier[i];
      const image = print ? finePrint(print) : null;
      box(ctx, print?.verdict === "perfect" ? BRASS : OAK, x - 4, 34, 72, 50);
      rect(ctx, "#fbf7ee", x, 38, 64, 42);
      if (image) {
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(image, x + 2, 40, 60, 38);
        ctx.imageSmoothingEnabled = false;
      } else rect(ctx, "#e4dac8", x + 2, 40, 60, 38);
      for (const post of [x - 2, x + 62]) {
        box(ctx, BRASS, post, 108, 4, 22);
        box(ctx, BRASS, post - 1, 105, 6, 5);
      }
      for (let k = 0; k < 15; k += 1) rect(ctx, "#b04a3e", x + 2 + k * 4, 111 + Math.round(6 * Math.sin(((k + 0.5) / 15) * Math.PI)), 4, 3);
    }
  };

  /** Jai, the hero and a cat in front of the print; how they stand says what they think. */
  const drawVisitors = (ctx: Ctx, s: DarkroomState, clock: number, reduced: boolean, fx: DarkroomFx) => {
    const verdict = s.result?.verdict;
    const cheering = verdict === "perfect" && !reduced && fx.sinceResult > 0.7 && fx.sinceResult < 4;
    const hop = (i: number) => (cheering ? Math.round(Math.abs(Math.sin(clock * 7 + i * 1.3)) * 5) : 0);
    const turned = verdict === "bad" && fx.sinceResult > 0.9;
    const shadow = (x: number) => rect(ctx, "rgba(28,18,34,0.3)", x + 3, 141, 10, 2);
    for (const x of [44, 84, 124]) shadow(x);
    person(ctx, fx.art, fx.host, turned ? "down" : "up", 44, 143, hop(0));
    person(ctx, fx.art, fx.hero, turned ? "left" : "up", 124, 143, hop(1));
    person(ctx, fx.art, { kind: "cat", coat: "ginger" }, turned ? "down" : "up", 84, 143, hop(2));
    if (turned) {
      // Jai's three dots.
      box(ctx, CREAM, 60, 116, 16, 9);
      for (let i = 0; i < 3; i += 1) rect(ctx, OUTLINE, 63 + i * 4, 120, 2, 2);
    }
  };

  return {
    photos,
    draw: (ctx, stage, s, clock, reduced, fx) => {
      const { x, y } = coreAt(stage);
      const v: View = { x0: -x, y0: -y, x1: stage.w - x, y1: stage.h - y };
      ctx.save();
      ctx.translate(x, y);
      if (s.step === "film") drawFilm(ctx, v, s, clock, reduced);
      else if (s.step === "strip") drawStrip(ctx, v, s, clock, reduced);
      else if (s.step === "expose") drawExpose(ctx, v, s, clock, reduced);
      else if (s.step === "dark") drawDark(ctx, v, s, reduced);
      else if (s.step === "result") drawResult(ctx, v, s, clock, reduced, fx);
      else drawTray(ctx, v, s, clock, reduced);
      ctx.restore();
    },
  };
}
