// Bug Hunt combat rules (BH-2, BUG_HUNT_QUEST.md section 4): dash,
// B hold charge, class charge moves, hearts. Pure: no React, no canvas.
// All times are seconds on the quest clock (the loop's dt), never wall time.
import type { Dir } from "../townLogic.ts";
import { DIR8_VEC, type Dir8 } from "../freeMove.ts";
import { diagonalBlocked, type HeroClass } from "../townAttack.ts";
import { isTownTileSolid, type TilePoint } from "../townMap.ts";

// ------------------------------------------------------------------ dash
export const DASH_COOLDOWN = 0.7;
export const DASH_IFRAMES = 0.2;
export const DASH_TILES = 3;
export const DASH_SPEED = 18; // tiles per second

export function canDash(now: number, lastDash: number | null): boolean {
  return lastDash === null || now - lastDash >= DASH_COOLDOWN - 1e-9;
}

/** Tiles a dash can cover from `from` toward `dir`: stops before a blocked tile. */
export function dashDistance(from: TilePoint, dir: Dir8, blocked: (x: number, y: number) => boolean, max = DASH_TILES): number {
  const v = DIR8_VEC[dir];
  let n = 0;
  while (n < max && !diagonalBlocked({ x: from.x + v.x * n, y: from.y + v.y * n }, v, blocked)) n += 1;
  return n;
}

/**
 * Where a dash ends, or null when it cannot move. A dash tapped while the
 * hero is mid-step is not lost (review fix, 2026-12-18): it starts from the
 * tile the hero is stepping onto, so the current step finishes at dash speed
 * and the dash runs on from there.
 */
export function dashEnd(
  tile: TilePoint,
  target: TilePoint | null,
  dir: Dir8,
  blocked: (x: number, y: number) => boolean,
): TilePoint | null {
  const from = target ?? tile;
  const n = dashDistance(from, dir, blocked);
  if (n === 0) return null;
  const v = DIR8_VEC[dir];
  return { x: from.x + v.x * n, y: from.y + v.y * n };
}

/** What a running dash does this frame (review fixes, 2026-12-18 repair). */
export type DashTick =
  | { kind: "run"; want: Dir | null }
  /** Arrived, or the way ahead is blocked (Jai, a wall): land with the landing pose. */
  | { kind: "land" }
  /** Called off (left the quest, a pose or a text box): settle the hero's pose. */
  | { kind: "stop" };

/** A full charge released mid-dash waits for the landing; otherwise it fires now. */
export function releaseDuringDash(dashActive: boolean): "queue" | "fire" {
  return dashActive ? "queue" : "fire";
}

/** What a waiting charge does this frame: fire on landing, drop if the dash stops or the hero is defeated. */
export function pendingChargeAction(tick: DashTick | null, defeated: boolean): "fire" | "drop" | "keep" {
  if (defeated) return "drop";
  if (tick?.kind === "land") return "fire";
  if (tick?.kind === "stop") return "drop";
  return "keep";
}

// ---------------------------------------------------------------- charge
export const CHARGE_SECONDS = 2;

export function chargeRatio(held: number): number {
  return Math.min(1, Math.max(0, held / CHARGE_SECONDS));
}

/** Released before 2 s is the class's normal attack; at 2 s or more, the charge move. */
export function releaseKind(held: number): "attack" | "charge" {
  return held >= CHARGE_SECONDS - 1e-9 ? "charge" : "attack";
}

export interface ChargeMove {
  kind: "wave" | "blast" | "volley" | "stampede";
  /** Tiles the move touches (nothing else is hit). */
  tiles: TilePoint[];
  /** Volley and stampede: how many tiles each of the lanes (side offsets) runs. */
  lanes: { offset: number; reach: number }[];
}

export const WAVE_REACH = 4;
export const BLAST_AT = 3;
export const BLAST_RADIUS = 1;
export const VOLLEY_REACH = 4;
export const STAMPEDE_REACH = 4;

/**
 * warrior: a sword wave through everything in a straight line (stops at walls);
 * mage: a fireball that bursts 3 tiles ahead over a 3x3 area;
 * archer: three arrows side by side;
 * cat: a stampede of cats across three lanes side by side.
 */
export function chargeMove(cls: HeroClass, from: TilePoint, facing: Dir8, solid = isTownTileSolid): ChargeMove {
  const v = DIR8_VEC[facing];
  const side = { x: -v.y, y: v.x };
  const line = (o: TilePoint, reach: number) => {
    const out: TilePoint[] = [];
    let cur = o;
    for (let i = 1; i <= reach; i += 1) {
      if (diagonalBlocked(cur, v, solid)) break;
      cur = { x: cur.x + v.x, y: cur.y + v.y };
      out.push(cur);
    }
    return out;
  };
  const threeLanes = (reach: number) => {
    const lanes = [-1, 0, 1].map((offset) => {
      const o = { x: from.x + side.x * offset, y: from.y + side.y * offset };
      const t = solid(o.x, o.y) ? [] : line(o, reach);
      return { offset, reach: t.length, tiles: t };
    });
    return { tiles: lanes.flatMap((l) => l.tiles), lanes: lanes.map(({ offset, reach: r }) => ({ offset, reach: r })) };
  };
  switch (cls) {
    case "warrior":
      return { kind: "wave", tiles: line(from, WAVE_REACH), lanes: [] };
    case "cat":
      return { kind: "stampede", ...threeLanes(STAMPEDE_REACH) };
    case "archer":
      return { kind: "volley", ...threeLanes(VOLLEY_REACH) };
    case "mage": {
      const ahead = line(from, BLAST_AT);
      const c = ahead.length ? ahead[ahead.length - 1] : from;
      const tiles: TilePoint[] = [];
      for (let dy = -BLAST_RADIUS; dy <= BLAST_RADIUS; dy += 1)
        for (let dx = -BLAST_RADIUS; dx <= BLAST_RADIUS; dx += 1) {
          const t = { x: c.x + dx, y: c.y + dy };
          if (!solid(t.x, t.y)) tiles.push(t);
        }
      return { kind: "blast", tiles, lanes: [] };
    }
  }
}

// ---------------------------------------------------------------- hearts
export const HEARTS_MAX = 3;
export const HIT_INVULN = 1;

export interface Hearts {
  left: number;
  /** Quest-clock second until which the hero cannot be hurt. */
  safeUntil: number;
}

export const newHearts = (): Hearts => ({ left: HEARTS_MAX, safeUntil: 0 });

/** A hit at `now`: costs one heart and gives 1 s of safety; ignored while safe (hit or dash). */
export function takeHit(h: Hearts, now: number): Hearts {
  if (h.left <= 0 || now < h.safeUntil) return h;
  return { left: h.left - 1, safeUntil: now + HIT_INVULN };
}

/** The dash makes the hero untouchable for a moment. */
export function grantSafety(h: Hearts, until: number): Hearts {
  return until > h.safeUntil ? { ...h, safeUntil: until } : h;
}

export const isDefeated = (h: Hearts): boolean => h.left <= 0;

// Owner, 2026-12-18: "เมื่อหัวใจเหลือดวงสุดท้าย จ๋ายจะให้กาแฟ แล้วเลือดฮีโร่จะเพิ่มขึ้นหนึ่งหัวใจ" (once per fight).
// Owner, 2026-12-19: the coffee is a cutscene, so these are real (scene) seconds, not quest-clock seconds.
/** Longest Jai runs toward the hero before he stops where he is (real seconds of the cutscene). */
export const COFFEE_RUN_SECONDS = 2;
/** How long the cup flies from Jai to the hero (real seconds). */
export const COFFEE_FLY_SECONDS = 0.4;
/** Jai's cutscene run, in tiles per second: calmer than his rush (14) so it reads smoothly. */
export const COFFEE_RUN_SPEED = 9;
/** Seconds between Jai arriving and his text box opening. */
export const COFFEE_ARRIVE_BEAT = 0.25;
/** Seconds after the heart is given before the fight resumes. */
export const COFFEE_AFTER_BEAT = 0.35;

/** The coffee heals one heart (never above the maximum) and gives 1 s of safety; a defeated hero is not healed. */
export function healHeart(h: Hearts, now: number): Hearts {
  if (h.left <= 0) return h;
  return { left: Math.min(HEARTS_MAX, h.left + 1), safeUntil: Math.max(h.safeUntil, now + HIT_INVULN) };
}

/** True the first time in a fight that the hearts drop to the last one. */
export const coffeeDue = (before: number, after: number, given: boolean): boolean => !given && before > 1 && after === 1;

// BH-R2-6, §13.8: hurt recoil is visual only (the hero does not change tile).
export const HERO_RECOIL_PX = 2;
export const HERO_RECOIL_SECONDS = 0.1;

/** Horizontal recoil offset in px, `t` seconds after a hit: 2 px easing linearly to 0; none with reduced motion. */
export function heroRecoil(t: number, reduced: boolean): number {
  if (reduced || t < 0 || t >= HERO_RECOIL_SECONDS) return 0;
  return HERO_RECOIL_PX * (1 - t / HERO_RECOIL_SECONDS);
}

/** Which way the hero is pushed (away from the enemy); on the same column it follows the facing. */
export function recoilSign(heroX: number, enemyX: number, facing: Dir8): -1 | 0 | 1 {
  const diff = heroX - enemyX;
  if (Math.abs(diff) >= 1e-6) return diff > 0 ? 1 : -1;
  if (facing.includes("left")) return 1;
  if (facing.includes("right")) return -1;
  return 0;
}

/** For screen readers: not colour alone. */
export const heartsLabel = (h: Hearts): string => `พลังชีวิต ${h.left} จาก ${HEARTS_MAX}`;
