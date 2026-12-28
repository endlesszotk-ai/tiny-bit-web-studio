/**
 * Dithered candle-and-crystal lighting for Jai's tarot tent ("ซุ้มพ่อหมอ").
 * Pure (no DOM at import) so `node --test` can verify its light levels.
 *
 * The browser path caches a small 208x192 CPU-backed offscreen lightmap
 * (`willReadFrequently: true`) updated at most ~9 times per second, composited
 * over the room with `multiply`. Under reduced motion a single still map is
 * built once.
 */
import { INTERIOR_COLS, INTERIOR_ROWS } from "./interiors.ts";
import { TOWN_TILE } from "./townMap.ts";

export const TAROT_LIGHT_W = INTERIOR_COLS * TOWN_TILE;
export const TAROT_LIGHT_H = INTERIOR_ROWS * TOWN_TILE;

/** Maximum recomputations per second for the cached flicker map. */
export const TAROT_LIGHT_HZ = 9;

export interface LightPoint {
  x: number;
  y: number;
}

/**
 * Candle flame coordinates [x, y] matching the rendered props in TAROT_ROOM:
 * - left altar (x=1, y=4, w=2) -> left=16, base=80, top step=58
 * - right altar (x=10, y=4, w=2) -> left=160, base=80, top step=58
 * - table candles on counter (x=4, y=5, w=5) -> left=64, top=82
 * - floor candles (x=1, y=8, w=1) and (x=11, y=8, w=1)
 */
export const TAROT_CANDLES: readonly LightPoint[] = [
  { x: 22, y: 44 },
  { x: 31, y: 38 },
  { x: 40, y: 46 },
  { x: 168, y: 46 },
  { x: 177, y: 38 },
  { x: 186, y: 44 },
  { x: 72, y: 72 },
  { x: 136, y: 73 },
  { x: 24, y: 128 },
  { x: 184, y: 128 },
];

/** Centre of the crystal ball on the table, prop at (x=7, y=5, w=1). */
export const TAROT_BALL: LightPoint = { x: 120, y: 76 };

/** Warm fill centres so Jai's face, the incense pot and the exit stay readable. */
export const TAROT_JAI_FILL: LightPoint = { x: 104, y: 72 };
export const TAROT_INCENSE_FILL: LightPoint = { x: 56, y: 118 };
export const TAROT_DOOR_FILL: LightPoint = { x: 104, y: 178 };

const BAYER_4X4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;

const BASE_R = 0.25;
const BASE_G = 0.22;
const BASE_B = 0.36;

/**
 * RGB multiplier (0..1) for a single pixel before quantization to 255.
 * Ports `lightAll` from `.agents/tarot-mock/room.js` with 7 stepped levels
 * and a 4x4 Bayer dither.
 */
export function tarotLightAt(
  x: number,
  y: number,
  t: number,
  still: boolean,
  hero?: LightPoint,
): [number, number, number] {
  let w = 0;

  // Jai's face and upper body stay clearly lit.
  {
    const a = (x - TAROT_JAI_FILL.x) / 24;
    const b = (y - TAROT_JAI_FILL.y) / 22;
    const q = 1 - a * a - b * b;
    if (q > 0) w = q * 0.78;
  }

  // Warm candle pools with subtle flicker.
  for (let i = 0; i < TAROT_CANDLES.length; i += 1) {
    const c = TAROT_CANDLES[i];
    const fl = still ? 1 : 1 + 0.07 * Math.sin(t * 5.3 + i * 1.7) + 0.05 * Math.sin(t * 11 + i * 3.1);
    const dx = x - c.x;
    const dy = (y - c.y) * 1.15;
    const r = 34 * fl;
    const q = 1 - (dx * dx + dy * dy) / (r * r);
    if (q > 0) w += q * q * 0.75;
  }

  // Incense pot stays readable.
  {
    const dx = x - TAROT_INCENSE_FILL.x;
    const dy = (y - TAROT_INCENSE_FILL.y) * 1.1;
    const q = 1 - (dx * dx + dy * dy) / (26 * 26);
    if (q > 0) w += q * q * 0.42;
  }

  // Doorway stays readable as the way out.
  {
    const a = (x - TAROT_DOOR_FILL.x) / 24;
    const b = (y - TAROT_DOOR_FILL.y) / 20;
    const q = 1 - a * a - b * b;
    if (q > 0) w += q * 0.65;
  }

  // Faint warm light carried by the hero.
  if (hero) {
    const dx = x - hero.x;
    const dy = (y - hero.y) * 1.1;
    const q = 1 - (dx * dx + dy * dy) / (30 * 30);
    if (q > 0) w += q * q * 0.42;
  }

  // Cool crystal ball glow with a slow pulse.
  const pulse = still ? 1 : 1 + 0.14 * Math.sin(t * 1.4);
  const bx = x - TAROT_BALL.x;
  const by = (y - TAROT_BALL.y) * 1.1;
  const br = 58 * pulse;
  const bq = 1 - (bx * bx + by * by) / (br * br);
  let cool = bq > 0 ? bq * bq * 0.85 : 0;

  const dither = (BAYER_4X4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) / 7;
  w = Math.min(1, Math.max(0, Math.round((w + dither) * 7) / 7));
  cool = Math.min(1, Math.max(0, Math.round((cool + dither) * 7) / 7));

  return [
    Math.min(1, BASE_R + w * 1.0 + cool * 0.5),
    Math.min(1, BASE_G + w * 0.76 + cool * 0.72),
    Math.min(1, BASE_B + w * 0.45 + cool * 0.78),
  ];
}

/** Quantize the time to the cache step (~9 Hz, or always 0 when still). */
export function tarotLightStep(clock: number, still: boolean): number {
  return still ? 0 : Math.floor(clock * TAROT_LIGHT_HZ);
}

/** Fill a `TAROT_LIGHT_W x TAROT_LIGHT_H` RGBA buffer with the multiply lightmap. */
export function buildTarotLightMap(
  buf: Uint8ClampedArray | Uint8Array,
  t: number,
  still: boolean,
  hero?: LightPoint,
): void {
  const fl = TAROT_CANDLES.map((_, i) =>
    still ? 1 : 1 + 0.07 * Math.sin(t * 5.3 + i * 1.7) + 0.05 * Math.sin(t * 11 + i * 3.1),
  );
  const pulse = still ? 1 : 1 + 0.14 * Math.sin(t * 1.4);
  const br2 = 58 * pulse * (58 * pulse);

  for (let y = 0; y < TAROT_LIGHT_H; y += 1) {
    const rowOff = (y & 3) * 4;
    const jB = (y - TAROT_JAI_FILL.y) / 22;
    const dB = (y - TAROT_DOOR_FILL.y) / 20;
    const iDy = (y - TAROT_INCENSE_FILL.y) * 1.1;
    const hDy = hero ? (y - hero.y) * 1.1 : 0;
    const by = (y - TAROT_BALL.y) * 1.1;
    const by2 = by * by;

    for (let x = 0; x < TAROT_LIGHT_W; x += 1) {
      let w = 0;

      const jA = (x - TAROT_JAI_FILL.x) / 24;
      const jq = 1 - jA * jA - jB * jB;
      if (jq > 0) w = jq * 0.78;

      for (let i = 0; i < TAROT_CANDLES.length; i += 1) {
        const c = TAROT_CANDLES[i];
        const dx = x - c.x;
        const dy = (y - c.y) * 1.15;
        const r = 34 * fl[i];
        const q = 1 - (dx * dx + dy * dy) / (r * r);
        if (q > 0) w += q * q * 0.75;
      }

      const iDx = x - TAROT_INCENSE_FILL.x;
      const iq = 1 - (iDx * iDx + iDy * iDy) / (26 * 26);
      if (iq > 0) w += iq * iq * 0.42;

      const dA = (x - TAROT_DOOR_FILL.x) / 24;
      const dq = 1 - dA * dA - dB * dB;
      if (dq > 0) w += dq * 0.65;

      if (hero) {
        const hDx = x - hero.x;
        const hq = 1 - (hDx * hDx + hDy * hDy) / (30 * 30);
        if (hq > 0) w += hq * hq * 0.42;
      }

      const bx = x - TAROT_BALL.x;
      const bq = 1 - (bx * bx + by2) / br2;
      let cool = bq > 0 ? bq * bq * 0.85 : 0;

      const dither = (BAYER_4X4[rowOff + (x & 3)] / 16 - 0.5) / 7;
      w = Math.min(1, Math.max(0, Math.round((w + dither) * 7) / 7));
      cool = Math.min(1, Math.max(0, Math.round((cool + dither) * 7) / 7));

      const k = (y * TAROT_LIGHT_W + x) * 4;
      buf[k] = Math.min(255, Math.round((BASE_R + w * 1.0 + cool * 0.5) * 255));
      buf[k + 1] = Math.min(255, Math.round((BASE_G + w * 0.76 + cool * 0.72) * 255));
      buf[k + 2] = Math.min(255, Math.round((BASE_B + w * 0.45 + cool * 0.78) * 255));
      buf[k + 3] = 255;
    }
  }
}

// ------------------------------------------------------------ browser cache

const HERO_SPRITE_R = 32;
const HERO_SPRITE_SIZE = HERO_SPRITE_R * 2;

let roomCanvas: HTMLCanvasElement | null = null;
let roomCtx: CanvasRenderingContext2D | null = null;
let roomImageData: ImageData | null = null;
let cachedStep = -1;
let cachedStill: boolean | null = null;

let compCanvas: HTMLCanvasElement | null = null;
let compCtx: CanvasRenderingContext2D | null = null;

let heroCanvas: HTMLCanvasElement | null = null;

function ensureCanvases(): boolean {
  if (typeof document === "undefined") return false;
  if (roomCanvas && roomCtx && roomImageData && compCanvas && compCtx && heroCanvas) return true;
  try {
    const rc = document.createElement("canvas");
    rc.width = TAROT_LIGHT_W;
    rc.height = TAROT_LIGHT_H;
    const rctx = rc.getContext("2d", { willReadFrequently: true });
    if (!rctx) return false;

    const cc = document.createElement("canvas");
    cc.width = TAROT_LIGHT_W;
    cc.height = TAROT_LIGHT_H;
    const cctx = cc.getContext("2d", { willReadFrequently: true });
    if (!cctx) return false;

    const hc = document.createElement("canvas");
    hc.width = HERO_SPRITE_SIZE;
    hc.height = HERO_SPRITE_SIZE;
    const hctx = hc.getContext("2d", { willReadFrequently: true });
    if (!hctx) return false;

    // Pre-render the hero's faint dithered warm light sprite once.
    const hData = hctx.createImageData(HERO_SPRITE_SIZE, HERO_SPRITE_SIZE);
    for (let y = 0; y < HERO_SPRITE_SIZE; y += 1) {
      const dy = (y - HERO_SPRITE_R) * 1.1;
      for (let x = 0; x < HERO_SPRITE_SIZE; x += 1) {
        const dx = x - HERO_SPRITE_R;
        const q = 1 - (dx * dx + dy * dy) / (30 * 30);
        if (q <= 0) continue;
        const dither = (BAYER_4X4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) / 7;
        const w = Math.min(1, Math.max(0, Math.round((q * q * 0.42 + dither) * 7) / 7));
        if (w <= 0) continue;
        const k = (y * HERO_SPRITE_SIZE + x) * 4;
        hData.data[k] = Math.round(w * 255);
        hData.data[k + 1] = Math.round(w * 0.76 * 255);
        hData.data[k + 2] = Math.round(w * 0.45 * 255);
        hData.data[k + 3] = 255;
      }
    }
    hctx.putImageData(hData, 0, 0);

    roomCanvas = rc;
    roomCtx = rctx;
    roomImageData = rctx.createImageData(TAROT_LIGHT_W, TAROT_LIGHT_H);
    compCanvas = cc;
    compCtx = cctx;
    heroCanvas = hc;
    return true;
  } catch {
    return false;
  }
}

/**
 * Multiply the cached candle-and-crystal lightmap onto the live room canvas.
 * Safely skips when offscreen canvas creation is unavailable (never throws).
 */
export function applyTarotLight(
  ctx: CanvasRenderingContext2D,
  clock: number,
  still: boolean,
  hero: LightPoint,
): void {
  if (!ensureCanvases() || !roomCanvas || !roomCtx || !roomImageData || !compCanvas || !compCtx || !heroCanvas) {
    return;
  }
  const step = tarotLightStep(clock, still);
  if (step !== cachedStep || still !== cachedStill) {
    buildTarotLightMap(roomImageData.data, still ? 0 : step / TAROT_LIGHT_HZ, still);
    roomCtx.putImageData(roomImageData, 0, 0);
    cachedStep = step;
    cachedStill = still;
  }

  compCtx.globalCompositeOperation = "source-over";
  compCtx.drawImage(roomCanvas, 0, 0);
  compCtx.globalCompositeOperation = "lighter";
  compCtx.drawImage(heroCanvas, Math.round(hero.x - HERO_SPRITE_R), Math.round(hero.y - HERO_SPRITE_R));

  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(compCanvas, 0, 0);
  ctx.restore();
}
