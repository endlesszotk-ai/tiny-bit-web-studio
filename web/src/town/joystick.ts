// Floating analog stick maths (Owner, 2026-12-18): the town is a grid, so the
// stick still picks one of 4 directions. Pure: no React, no DOM.
import type { Dir } from "./townLogic.ts";

export const STICK_RADIUS = 48; // CSS px: how far the knob can travel from the base centre
export const STICK_DEAD = 12; // CSS px: below this distance no direction
export const STICK_HYSTERESIS = 1.25; // to switch axis, the other axis must exceed the current one by this ratio

/** Direction for a finger offset (dx, dy) from the base centre; screen y grows downward. */
export function stickDir(dx: number, dy: number, prev: Dir | null): Dir | null {
  if (Math.hypot(dx, dy) < STICK_DEAD) return null;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  let horizontal = ax >= ay;
  if (prev === "left" || prev === "right") horizontal = ax * STICK_HYSTERESIS >= ay;
  else if (prev === "up" || prev === "down") horizontal = ay * STICK_HYSTERESIS < ax;
  if (horizontal) return dx < 0 ? "left" : "right";
  return dy < 0 ? "up" : "down";
}

/**
 * Analog input for a finger offset (dx, dy): zero inside the dead zone, then a
 * unit direction scaled 0..1 up to `radius`. Replaces the 4-way `stickDir` for
 * walking (Owner, 2026-12-18); `stickDir` stays.
 */
export function stickVector(
  dx: number,
  dy: number,
  radius = STICK_RADIUS,
  dead = STICK_DEAD,
): { x: number; y: number } {
  const len = Math.hypot(dx, dy);
  if (len < dead) return { x: 0, y: 0 };
  const magnitude = Math.min(1, Math.max(0, (len - dead) / (radius - dead)));
  return { x: (dx / len) * magnitude, y: (dy / len) * magnitude };
}

/** The knob offset, scaled down to `radius` when the finger is further out. */
export function clampKnob(dx: number, dy: number, radius = STICK_RADIUS): { x: number; y: number } {
  const len = Math.hypot(dx, dy);
  if (len <= radius || len === 0) return { x: dx, y: dy };
  const k = radius / len;
  return { x: dx * k, y: dy * k };
}
