// Bug Hunt controls v2 (Owner, 2026-12-18): class stats and passives, dodge roll,
// perfect dodge, warrior shields. Pure: no React, no canvas; times are quest-clock seconds.
import { DIR8_VEC, type Dir8 } from "../freeMove.ts";
import type { HeroClass } from "../townAttack.ts";
import type { TilePoint } from "../townMap.ts";
import { dashDistance } from "./combat.ts";

// ----------------------------------------------------------- class stats
export interface ClassStats {
  damageMul: number;
  cooldown: number;
  chargeSeconds: number;
  pierce: boolean;
}

export const CLASS_STATS: Record<HeroClass, ClassStats> = {
  // 0.45 since the audit of 2026-12-24 (was 0.55): closes part of the gap to the ranged heroes.
  warrior: { damageMul: 1, cooldown: 0.45, chargeSeconds: 2, pierce: false },
  mage: { damageMul: 2, cooldown: 0.55, chargeSeconds: 2, pierce: false },
  archer: { damageMul: 1, cooldown: 0.25, chargeSeconds: 1.2, pierce: true },
  cat: { damageMul: 1, cooldown: 0.3, chargeSeconds: 1.2, pierce: false },
};

export function canAttackAs(cls: HeroClass, now: number, lastAttack: number | null, wait = CLASS_STATS[cls].cooldown): boolean {
  return lastAttack === null || now - lastAttack >= wait - 1e-9;
}

export function chargeRatioAs(cls: HeroClass, held: number): number {
  return Math.min(1, Math.max(0, held / CLASS_STATS[cls].chargeSeconds));
}

export function releaseKindAs(cls: HeroClass, held: number): "attack" | "charge" {
  return held >= CLASS_STATS[cls].chargeSeconds - 1e-9 ? "charge" : "attack";
}

// ----------------------------------------------------------------- dodge
export const DODGE_TILES = 1;
export const DODGE_SPEED = 10; // tiles per second
export const DODGE_IFRAMES = 0.4; // seconds untouchable from the press
export const DODGE_COOLDOWN = 0.6;
export const ROLL_SECONDS = 0.3; // how long the roll pose plays (visual)

export function canDodge(now: number, lastDodge: number | null): boolean {
  return lastDodge === null || now - lastDodge >= DODGE_COOLDOWN - 1e-9;
}

/**
 * Where a dodge roll ends. Like a dash it starts from the tile the hero is
 * stepping onto, but it covers one tile at most; when the way is blocked the
 * hero rolls on the spot (and still gets the i-frames).
 */
export function dodgeEnd(
  tile: TilePoint,
  target: TilePoint | null,
  dir: Dir8,
  blocked: (x: number, y: number) => boolean,
): TilePoint {
  const from = target ?? tile;
  const n = dashDistance(from, dir, blocked, DODGE_TILES);
  if (n === 0) return from;
  const v = DIR8_VEC[dir];
  return { x: from.x + v.x * n, y: from.y + v.y * n };
}

/** Roll pose angle in radians, `t` seconds in: a full turn in 4 quarter steps; 0 with reduced motion. */
export function rollAngle(t: number, reduced: boolean): number {
  if (reduced || t < 0 || t >= ROLL_SECONDS) return 0;
  return (Math.PI / 2) * Math.floor((t / ROLL_SECONDS) * 4);
}

// -------------------------------------------------------- perfect dodge
export const PERFECT_RADIUS = 1.6; // tiles, centre to centre, for a small enemy that can hurt
export const PERFECT_BOSS_RADIUS = 3; // tiles, for a charging boss
export const SLOWMO_SECONDS = 0.6; // real seconds of slow motion
export const SLOWMO_SCALE = 0.35; // game speed during slow motion
export const PERFECT_COOLDOWN = 3; // a new perfect dodge cannot trigger within 3 s of the last

export interface Threat {
  x: number;
  y: number;
  boss: boolean;
  charging: boolean;
  harmful: boolean;
}

/** True when a dodge pressed now has a harmful threat close enough to count as "PERFECT!". */
export function isPerfectDodge(
  hero: { x: number; y: number },
  threats: readonly Threat[],
  now: number,
  lastPerfect: number | null,
): boolean {
  if (lastPerfect !== null && now - lastPerfect < PERFECT_COOLDOWN) return false;
  return threats.some((t) => {
    if (!t.harmful) return false;
    const reach = t.boss ? (t.charging ? PERFECT_BOSS_RADIUS : PERFECT_RADIUS + 0.5) : PERFECT_RADIUS;
    return Math.hypot(t.x - hero.x, t.y - hero.y) <= reach;
  });
}

export function timeScale(now: number, slowUntil: number): number {
  return now < slowUntil ? SLOWMO_SCALE : 1;
}

// -------------------------------------------------------- warrior shields
export const SHIELD_MAX = 3;
export const SHIELD_REGEN_SECONDS = 8;
export const BOSS_SHIELD_COST = 3;

export interface Guard {
  left: number;
  /** Quest second of the last hit or regen tick; starts at 0. */
  lastHit: number;
}

export const newGuard = (): Guard => ({ left: SHIELD_MAX, lastHit: 0 });

export type HitSource = "bug" | "boss";

/** A hit takes shields first (1 from a bug, 3 from a boss, no overflow); with none left it goes to the hearts. */
export function absorbHit(g: Guard, source: HitSource, now: number): { guard: Guard; absorbed: boolean } {
  if (g.left <= 0) return { guard: { left: 0, lastHit: now }, absorbed: false };
  const cost = source === "boss" ? BOSS_SHIELD_COST : 1;
  return { guard: { left: Math.max(0, g.left - cost), lastHit: now }, absorbed: true };
}

/** One shield back after 8 s without a hit; the next one needs another 8 s. */
export function regenGuard(g: Guard, now: number): Guard {
  if (g.left >= SHIELD_MAX || now - g.lastHit < SHIELD_REGEN_SECONDS - 1e-9) return g;
  return { left: g.left + 1, lastHit: now };
}

/** For screen readers: not colour alone. */
export const shieldsLabel = (g: Guard): string => `โล่ ${g.left} จาก ${SHIELD_MAX}`;
