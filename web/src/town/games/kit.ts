/** Small pure helpers shared by the mini-games (no React, no DOM). */

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** A repeatable stream of numbers in 0..1 for one seed. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `?gseed=123` makes every game repeatable, for audits; anything else is null (real dice). */
export function parseGameSeed(search: string): number | null {
  const raw = new URLSearchParams(search).get("gseed");
  return raw !== null && /^\d{1,9}$/.test(raw) ? Number(raw) : null;
}

/** 0..1..0 over one period, in straight lines. */
export function triangle(phase: number, period: number): number {
  const p = (((phase % period) + period) % period) / period;
  return p < 0.5 ? 2 * p : 2 - 2 * p;
}

/** Smooth start and stop for `t` in 0..1. */
export function ease(t: number): number {
  const p = clamp(t, 0, 1);
  return p * p * (3 - 2 * p);
}
