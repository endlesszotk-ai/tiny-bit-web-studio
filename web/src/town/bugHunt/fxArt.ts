// Draws the Bug Hunt effects from fx.ts and a few one-off shapes (charge
// aura, warrior slash, arrow trails, Jai's pointing arrow). World px, called
// with the scene's transform. Pixel squares only, so it stays 8-bit.
import type { Dir8 } from "../freeMove.ts";
import { AMBER, CREAM, INK, type FxState } from "./fx.ts";

type Ctx = CanvasRenderingContext2D;

const DIAG = Math.SQRT1_2;
/** Unit vector per facing; every use rounds the pixel it places. */
const DIRV: Record<Dir8, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  "up-right": { x: DIAG, y: -DIAG },
  "down-right": { x: DIAG, y: DIAG },
  "down-left": { x: -DIAG, y: DIAG },
  "up-left": { x: -DIAG, y: -DIAG },
};

/** A pixel ring (squares on a circle), so it stays crisp at any zoom. */
function pixelRing(ctx: Ctx, x: number, y: number, r: number, size: number, color: string) {
  ctx.fillStyle = color;
  const n = Math.max(8, Math.round(r * 1.6));
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    ctx.fillRect(Math.round(x + Math.cos(a) * r - size / 2), Math.round(y + Math.sin(a) * r * 0.8 - size / 2), size, size);
  }
}

/** Ground layer: scorch marks and dust that lies on the ground. */
export function drawFxGround(ctx: Ctx, fx: FxState, now: number): void {
  for (const s of fx.scorches) {
    const k = 1 - (now - s.born) / s.life;
    ctx.globalAlpha = 0.45 * k;
    ctx.fillStyle = INK;
    for (let dy = -s.r * 0.5; dy <= s.r * 0.5; dy += 2) {
      const half = Math.sqrt(Math.max(0, 1 - (dy / (s.r * 0.5)) ** 2)) * s.r;
      ctx.fillRect(Math.round(s.x - half), Math.round(s.y + dy), Math.round(half * 2), 2);
    }
  }
  ctx.globalAlpha = 1;
  for (const p of fx.parts) {
    if (!p.ground) continue;
    ctx.globalAlpha = Math.max(0, 1 - (now - p.born) / p.life);
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

/** Air layer: sparks, bits and rings, over everyone. */
export function drawFxAir(ctx: Ctx, fx: FxState, now: number): void {
  for (const r of fx.rings) {
    if (now < r.born) continue;
    const k = (now - r.born) / r.life;
    ctx.globalAlpha = (r.alpha ?? 1) * Math.max(0, 1 - k);
    pixelRing(ctx, r.x, r.y, r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k)), r.width, r.color);
  }
  for (const p of fx.parts) {
    if (p.ground) continue;
    const k = (now - p.born) / p.life;
    ctx.globalAlpha = k > 0.6 ? Math.max(0, (1 - k) / 0.4) : 1;
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

/**
 * The charge build-up around the hero's feet: a ring that closes in and
 * brightens with `ratio`; once full, it pulses slowly (twice a second, never
 * red) with four sparkles. Steady with reduced motion.
 */
export function drawChargeAura(ctx: Ctx, cx: number, cy: number, ratio: number, color: { main: string; hi: string }, now: number, reduced: boolean): void {
  const full = ratio >= 1;
  const pulse = full && !reduced ? (Math.sin(now * Math.PI * 4) + 1) / 2 : 0;
  const r = full ? 11 + pulse * 2 : 18 - ratio * 7;
  ctx.globalAlpha = 0.35 + ratio * 0.45;
  pixelRing(ctx, cx, cy, r, full ? 2 : 1, full ? color.hi : color.main);
  if (full) {
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = color.hi;
    const s = reduced ? 0 : Math.floor(now * 8) % 2;
    for (const [dx, dy] of [[-14, -10], [14, -10], [-12, 6], [12, 6]]) {
      ctx.fillRect(Math.round(cx + dx), Math.round(cy + dy - 8), 1, 3 + s);
      ctx.fillRect(Math.round(cx + dx - 1), Math.round(cy + dy - 7), 3 + s, 1);
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * The warrior's sword swing in a fight (Owner 2026-12-19: "ให้ดูเป็นการเหวี่ยงดาบและ
 * อนิเมชั่นลื่นไหลกว่านี้"): a pixel crescent of 150 degrees centred on `angle`
 * (radians, screen coordinates). The leading edge sweeps across with ease-out in the
 * first 55% of `dur`, dragging a tapering trail (at most 110 degrees), then the whole
 * arc fades. With reduced motion the full arc shows still, then disappears.
 */
export function drawSlash(ctx: Ctx, cx: number, cy: number, angle: number, t: number, dur: number, reduced: boolean): void {
  if (t < 0 || t > dur) return;
  const half = (75 * Math.PI) / 180;
  const maxTrail = (110 * Math.PI) / 180;
  const outer = 18;
  const swingEnd = dur * 0.55;
  const start = angle - half;
  let lead = angle + half;
  let alpha = 1;
  if (reduced) {
    if (t > dur / 2) return;
    alpha = 0.6;
  } else if (t < swingEnd) {
    const k = t / swingEnd;
    lead = start + (1 - (1 - k) ** 3) * half * 2;
  } else {
    alpha = 1 - (t - swingEnd) / (dur - swingEnd);
  }
  const tail = reduced ? start : Math.max(start, lead - maxTrail);
  const span = lead - tail;
  if (span <= 0) return;
  ctx.globalAlpha = alpha;
  const step = 1 / outer;
  for (let a = tail; a <= lead; a += step) {
    const f = (a - tail) / span;
    // Full thickness at the leading edge, 1-2 px at the tail.
    const thick = 1 + Math.round(f * 7);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    for (let i = 0; i < thick; i += 1) {
      const r = outer - i;
      ctx.fillStyle = i <= 1 ? CREAM : i <= thick * 0.6 ? "#d8e8ff" : "#8fb4e8";
      ctx.fillRect(Math.round(cx + cos * r), Math.round(cy + sin * r), 1, 1);
    }
  }
  if (!reduced && t < swingEnd) {
    // A brighter spark at the leading edge.
    ctx.globalAlpha = 1;
    ctx.fillStyle = CREAM;
    ctx.fillRect(Math.round(cx + Math.cos(lead) * (outer - 1)) - 1, Math.round(cy + Math.sin(lead) * (outer - 1)) - 1, 2, 2);
  }
  ctx.globalAlpha = 1;
}

/**
 * The warrior's charge wave sliding along its line with two fading copies
 * behind it (`d` = tiles flown). `len` tiles long in total.
 */
export function drawWaveTrail(ctx: Ctx, x0: number, y0: number, facing: Dir8, d: number, color: { main: string; hi: string }, tile: number): void {
  const v = DIRV[facing];
  const side = { x: -v.y, y: v.x };
  for (let copy = 2; copy >= 0; copy -= 1) {
    const dd = d - copy * 0.35;
    if (dd < 0) continue;
    ctx.globalAlpha = copy === 0 ? 1 : 0.45 - copy * 0.15;
    const cx = x0 + v.x * dd * tile;
    const cy = y0 + v.y * dd * tile;
    for (let c = -7; c <= 7; c += 1) {
      const bend = Math.floor((c * c) / 10);
      for (const [along, col] of [[-bend, color.main], [1 - bend, color.hi], [2 - bend, CREAM]] as const) {
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(cx + v.x * along + side.x * c), Math.round(cy + v.y * along + side.y * c), 1, 1);
      }
    }
  }
  ctx.globalAlpha = 1;
}

/** A streak behind an arrow in flight (`len` px long, fading). */
export function drawArrowTrail(ctx: Ctx, x: number, y: number, facing: Dir8, len: number, color: string): void {
  const v = DIRV[facing];
  for (let i = 3; i < len; i += 1) {
    ctx.globalAlpha = Math.max(0, 0.7 * (1 - i / len));
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x - v.x * i), Math.round(y - v.y * i), 1, 1);
  }
  ctx.globalAlpha = 1;
}

/** Jai's coffee in flight: a tiny white mug (5x5 body, handle on the right, dark coffee, a little steam), centred at (x, y). */
export function drawCoffeeCup(ctx: Ctx, x: number, y: number): void {
  const left = Math.round(x) - 2;
  const top = Math.round(y) - 2;
  ctx.fillStyle = INK;
  ctx.fillRect(left - 1, top - 1, 7, 7);
  ctx.fillRect(left + 6, top + 1, 2, 3);
  ctx.fillStyle = CREAM;
  ctx.fillRect(left, top, 5, 5);
  ctx.fillRect(left + 6, top + 2, 1, 1);
  ctx.fillStyle = INK;
  ctx.fillRect(left, top, 5, 1);
  ctx.fillStyle = CREAM;
  ctx.fillRect(left + 1, top - 3, 1, 2);
  ctx.fillRect(left + 3, top - 3, 1, 2);
}

/** Jai points at the boss: a small amber arrow from his hand toward it. */
export function drawPointArrow(ctx: Ctx, x: number, y: number, tx: number, ty: number): void {
  const a = Math.atan2(ty - y, tx - x);
  const len = 10;
  for (let i = 0; i < len; i += 1) {
    ctx.fillStyle = INK;
    ctx.fillRect(Math.round(x + Math.cos(a) * i) - 1, Math.round(y + Math.sin(a) * i) - 1, 3, 3);
  }
  for (let i = 0; i < len; i += 1) {
    ctx.fillStyle = AMBER;
    ctx.fillRect(Math.round(x + Math.cos(a) * i), Math.round(y + Math.sin(a) * i), 1, 1);
  }
  const hx = x + Math.cos(a) * len;
  const hy = y + Math.sin(a) * len;
  for (const da of [2.5, -2.5]) {
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = AMBER;
      ctx.fillRect(Math.round(hx + Math.cos(a + da) * i), Math.round(hy + Math.sin(a + da) * i), 1, 1);
    }
  }
}
