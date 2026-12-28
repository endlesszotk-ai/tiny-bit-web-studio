// Bug Hunt game feel (overhaul round 1, Owner 2026-12-18: "อนิเมชั่นไม่สวย
// ... เอฟเฟคต่างๆย่ำแย่สุดๆ"): pixel particles, rings, scorch marks, dash
// afterimages, camera shake, hit stop and squash & stretch, all drawn by code
// (no new art files). Pure: no React, no canvas; fxArt.ts draws it.
// Times are scene seconds (the loop's clock); positions are world px.
// With reduced motion nothing flies or shakes: a few still pixels at most.
import type { Dir8 } from "../freeMove.ts";
import type { HeroClass } from "../townAttack.ts";

export const INK = "#292d32";
export const CREAM = "#f4ebd8";
export const RED = "#d8483f";
export const TERRACOTTA = "#b96f63";
export const GREEN = "#758c69";
export const AMBER = "#d99b59";
export const SAND = "#e3d8c3";

/** Each hero's effect colours (main, highlight): the sword wave, the fire, the arrows. */
export const CLASS_FX: Record<HeroClass, { main: string; hi: string }> = {
  warrior: { main: "#8fb4e8", hi: "#d8e8ff" },
  mage: { main: "#e8642c", hi: "#f8d878" },
  archer: { main: "#9cc46e", hi: "#e6f2c8" },
  cat: { main: "#e89a9a", hi: "#fbefdc" },
};

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Gravity, px/s² (0 floats). */
  g: number;
  /** Speed kept per second (0..1): 1 never slows. */
  drag: number;
  born: number;
  life: number;
  color: string;
  size: number;
  /** Ground particles (dust, debris that settled) draw under everyone. */
  ground?: boolean;
}

export interface Ring {
  x: number;
  y: number;
  born: number;
  life: number;
  r0: number;
  r1: number;
  color: string;
  width: number;
  /** Start alpha (default 1); it fades out from here. */
  alpha?: number;
}

export interface Scorch {
  x: number;
  y: number;
  born: number;
  life: number;
  r: number;
}

export interface Ghost {
  x: number;
  y: number;
  facing: Dir8;
  walkClock: number;
  born: number;
}

export interface FxState {
  parts: Particle[];
  rings: Ring[];
  scorches: Scorch[];
  ghosts: Ghost[];
  shake: { start: number; until: number; mag: number };
  /** Scene second until which the fight holds still (hit stop). */
  stopUntil: number;
  /** The boss's death sequence in progress (scene time), or null. */
  bossDeath: { x: number; y: number; face: 1 | -1; at: number; fired: number; popped: boolean } | null;
}

export const newFx = (): FxState => ({
  parts: [],
  rings: [],
  scorches: [],
  ghosts: [],
  shake: { start: 0, until: 0, mag: 0 },
  stopUntil: 0,
  bossDeath: null,
});

/** Afterimages fade over this long (seconds). */
export const GHOST_SECONDS = 0.22;
/** At most this many particles live at once (a phone stays smooth). */
export const MAX_PARTICLES = 260;
// BH-R2-1 (2026-12-18): phone budget, no per-frame arrays (spec §13.12).
export const MAX_RINGS = 8;
export const MAX_GHOSTS = 6;
export const MAX_SCORCHES = 4;

// ------------------------------------------------------------ hit stop

/** Hit stop lengths (seconds): a tap, a kill, the charge move, nine lives revive, the boss going down. */
export const HITSTOP = { hit: 0.05, kill: 0.08, charge: 0.11, nine: 0.25, bossDown: 0.28 } as const;

/** Freeze the fight for `seconds` (never shortens one already running; none with reduced motion). */
export function hitStop(fx: FxState, now: number, seconds: number, reduced: boolean): void {
  if (reduced) return;
  fx.stopUntil = Math.max(fx.stopUntil, now + seconds);
}

export const stopped = (fx: FxState, now: number): boolean => now < fx.stopUntil;

// --------------------------------------------------------------- shake

/** Shake strength (world px) and length (s) per event. Tuned small: the town must stay readable. */
export const SHAKE = {
  charge: { mag: 1.5, seconds: 0.16 },
  hurt: { mag: 2, seconds: 0.2 },
  crash: { mag: 3, seconds: 0.32 },
  bossDown: { mag: 3.5, seconds: 0.5 },
  intro: { mag: 1.5, seconds: 0.5 },
  shift: { mag: 2, seconds: 0.3 },
} as const;

/** Start a shake; a stronger one in progress wins. None with reduced motion. */
export function addShake(fx: FxState, now: number, mag: number, seconds: number, reduced: boolean): void {
  if (reduced) return;
  const left = shakeAmplitude(fx, now);
  if (left >= mag) return;
  fx.shake = { start: now, until: now + seconds, mag };
}

/** The shake's strength now: it fades out linearly. */
export function shakeAmplitude(fx: FxState, now: number): number {
  const s = fx.shake;
  if (now >= s.until || s.until <= s.start) return 0;
  return s.mag * ((s.until - now) / (s.until - s.start));
}

/** Camera offset (world px) for the shake at `now`. */
export function shakeOffset(fx: FxState, now: number): { x: number; y: number } {
  const a = shakeAmplitude(fx, now);
  if (a <= 0) return { x: 0, y: 0 };
  return { x: Math.sin(now * 91) * a, y: Math.cos(now * 73) * a };
}

// ----------------------------------------------------------- particles

/** Add to a capped list; when full, the oldest item (smallest `born`) is overwritten in place. */
function addCapped<T extends { born: number }>(list: T[], item: T, max: number): void {
  if (list.length < max) {
    list.push(item);
    return;
  }
  let oldest = 0;
  for (let i = 1; i < list.length; i += 1) {
    if (list[i].born < list[oldest].born) oldest = i;
  }
  list[oldest] = item;
}

/** Remove dead items in place (swap with the last); the order of survivors may change. */
function pruneExpired<T>(list: T[], alive: (t: T) => boolean): void {
  let i = 0;
  while (i < list.length) {
    if (alive(list[i])) {
      i += 1;
    } else {
      list[i] = list[list.length - 1];
      list.length -= 1;
    }
  }
}

function push(fx: FxState, p: Particle): void {
  addCapped(fx.parts, p, MAX_PARTICLES);
}

export interface SparkOpts {
  count: number;
  colors: readonly string[];
  /** Px per second: each particle gets between half and all of it. */
  speed: number;
  life: number;
  g?: number;
  drag?: number;
  size?: number;
  /** Throw toward this angle (radians) within `spread`; all round when absent. */
  angle?: number;
  spread?: number;
  ground?: boolean;
}

/** Particles thrown out from (x, y). With reduced motion: a few still pixels for a moment. */
export function addSparks(fx: FxState, x: number, y: number, now: number, rand: () => number, o: SparkOpts, reduced: boolean): void {
  const count = reduced ? Math.min(3, o.count) : o.count;
  for (let i = 0; i < count; i += 1) {
    const a = o.angle === undefined ? rand() * Math.PI * 2 : o.angle + (rand() - 0.5) * (o.spread ?? 1);
    const v = reduced ? 0 : o.speed * (0.5 + rand() * 0.5);
    const off = reduced ? 3 + rand() * 3 : 0;
    push(fx, {
      x: x + Math.cos(a) * off,
      y: y + Math.sin(a) * off,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      g: reduced ? 0 : (o.g ?? 0),
      drag: o.drag ?? 0.02,
      born: now,
      life: reduced ? Math.min(0.2, o.life) : o.life * (0.7 + rand() * 0.3),
      color: o.colors[i % o.colors.length],
      size: o.size ?? (rand() < 0.35 ? 2 : 1),
      ground: o.ground,
    });
  }
}

export function addRing(fx: FxState, r: Omit<Ring, "born">, now: number, reduced: boolean): void {
  if (reduced) return;
  addCapped(fx.rings, { ...r, born: now }, MAX_RINGS);
}

/** Moves the particles on and drops what has faded. */
export function stepFx(fx: FxState, now: number, dt: number): void {
  for (const p of fx.parts) {
    const k = Math.pow(p.drag, dt);
    p.vx *= k;
    p.vy = p.vy * k + p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  pruneExpired(fx.parts, (p) => now - p.born < p.life);
  pruneExpired(fx.rings, (r) => now - r.born < r.life);
  pruneExpired(fx.scorches, (s) => now - s.born < s.life);
  pruneExpired(fx.ghosts, (g) => now - g.born < GHOST_SECONDS);
}

// -------------------------------------------------------------- presets

/** A hit lands: bright sparks and a small ring. Boss hits are bigger. */
export function hitSparks(fx: FxState, x: number, y: number, now: number, rand: () => number, boss: boolean, reduced: boolean): void {
  addSparks(fx, x, y, now, rand, { count: boss ? 12 : 8, colors: [CREAM, AMBER, "#fff4c8"], speed: boss ? 110 : 90, life: 0.28, drag: 0.01, size: 1 }, reduced);
  addRing(fx, { x, y, life: 0.18, r0: 2, r1: boss ? 14 : 10, color: CREAM, width: 1 }, now, reduced);
}

/** Cat hero nine lives revive: expanding gold shockwave rings around the hero. */
export function nineLivesRings(fx: FxState, x: number, y: number, now: number, radiusPx: number, reduced: boolean): void {
  if (reduced) return;
  addRing(fx, { x, y, life: 0.5, r0: 6, r1: radiusPx, color: "#F2C14E", width: 3 }, now, reduced);
  addRing(fx, { x, y, life: 0.45, r0: 4, r1: Math.round(radiusPx * 0.78), color: "#F2C14E", width: 2, alpha: 0.85 }, now, reduced);
}

/** An enemy pops into pixel bits of its own colours, with a puff ring. */
export function deathPop(fx: FxState, x: number, y: number, now: number, rand: () => number, colors: readonly string[], reduced: boolean): void {
  addSparks(fx, x, y, now, rand, { count: 18, colors, speed: 120, life: 0.75, g: 260, drag: 0.15, size: 2, angle: -Math.PI / 2, spread: Math.PI * 1.6 }, reduced);
  addSparks(fx, x, y + 4, now, rand, { count: 6, colors: [SAND, "#c9b89a"], speed: 30, life: 0.5, drag: 0.05, size: 2, ground: true }, reduced);
  addRing(fx, { x, y, life: 0.3, r0: 3, r1: 16, color: CREAM, width: 2 }, now, reduced);
}

/** The boss's charge hits a wall: stones and dust fly. */
export function crashDebris(fx: FxState, x: number, y: number, now: number, rand: () => number, reduced: boolean): void {
  addSparks(fx, x, y, now, rand, { count: 16, colors: [SAND, "#9a8f7e", INK], speed: 140, life: 0.6, g: 300, drag: 0.1, size: 2, angle: -Math.PI / 2, spread: Math.PI * 1.4 }, reduced);
  addSparks(fx, x, y + 6, now, rand, { count: 8, colors: ["#c9b89a", SAND], speed: 45, life: 0.7, drag: 0.04, size: 2, ground: true }, reduced);
  addRing(fx, { x, y: y + 6, life: 0.35, r0: 4, r1: 22, color: SAND, width: 2 }, now, reduced);
}

/** Motes drawn inward to the hero while B is held (one or two a frame). */
export function chargeMotes(fx: FxState, x: number, y: number, now: number, rand: () => number, color: { main: string; hi: string }, full: boolean, reduced: boolean): void {
  if (reduced) return;
  const n = full ? 2 : 1;
  for (let i = 0; i < n; i += 1) {
    const a = rand() * Math.PI * 2;
    const r = 14 + rand() * 6;
    const life = 0.35;
    // Starts on a circle and flies to the centre in `life` seconds.
    push(fx, {
      x: x + Math.cos(a) * r,
      y: y + Math.sin(a) * r,
      vx: (-Math.cos(a) * r) / life,
      vy: (-Math.sin(a) * r) / life,
      g: 0,
      drag: 1,
      born: now,
      life,
      color: rand() < 0.5 ? color.main : color.hi,
      size: 1,
    });
  }
}

/** The mage's fireball explodes: flash rings, flames, smoke, a scorch mark left on the ground. */
export function explosion(fx: FxState, x: number, y: number, now: number, rand: () => number, reduced: boolean): void {
  addSparks(fx, x, y, now, rand, { count: 26, colors: ["#e8642c", "#f8d878", "#fff4c8", "#b03a24"], speed: 150, life: 0.5, g: -40, drag: 0.03, size: 2 }, reduced);
  addSparks(fx, x, y, now, rand, { count: 10, colors: ["#6b6660", "#8a837a"], speed: 50, life: 0.9, g: -30, drag: 0.1, size: 2 }, reduced);
  addRing(fx, { x, y, life: 0.25, r0: 4, r1: 26, color: "#fff4c8", width: 3 }, now, reduced);
  addRing(fx, { x, y, life: 0.4, r0: 6, r1: 34, color: "#e8642c", width: 2 }, now, reduced);
  addCapped(fx.scorches, { x, y: y + 2, born: now, life: 1.6, r: 14 }, MAX_SCORCHES);
}

/** A smaller blast (the boss's death blasts): no orange ring, no scorch mark. */
export function smallExplosion(fx: FxState, x: number, y: number, now: number, rand: () => number, reduced: boolean): void {
  addSparks(fx, x, y, now, rand, { count: 13, colors: ["#e8642c", "#f8d878", "#fff4c8", "#b03a24"], speed: 150, life: 0.5, g: -40, drag: 0.03, size: 2 }, reduced);
  addSparks(fx, x, y, now, rand, { count: 5, colors: ["#6b6660", "#8a837a"], speed: 50, life: 0.9, g: -30, drag: 0.1, size: 2 }, reduced);
  addRing(fx, { x, y, life: 0.25, r0: 4, r1: 26, color: "#fff4c8", width: 3 }, now, reduced);
}

/** A hit that did nothing (the boss is shielded): a few pale sparks, no ring. */
export function blockedSparks(fx: FxState, x: number, y: number, now: number, rand: () => number, reduced: boolean): void {
  addSparks(fx, x, y, now, rand, { count: 4, colors: [SAND, CREAM], speed: 40, life: 0.2, size: 1 }, reduced);
}

// ------------------------------------------------------- boss phase shift

/** The second shift ring starts this long (s) after the first. */
export const SHIFT_RING_DELAY = 0.12;
/** The boss flashes white at these seconds after a shift begins, each for SHIFT_FLASH_SECONDS (3 in 1 s at most). */
export const SHIFT_FLASH_AT = [0, 0.4, 0.8] as const;
export const SHIFT_FLASH_SECONDS = 0.12;

/** Two red rings leave the boss as it shifts phase (none with reduced motion). */
export function shiftRings(fx: FxState, x: number, y: number, now: number, reduced: boolean): void {
  if (reduced) return;
  const ring = { x, y, life: 0.5, r0: 0, r1: 40, color: RED, width: 2, alpha: 0.6 };
  addCapped(fx.rings, { ...ring, born: now }, MAX_RINGS);
  addCapped(fx.rings, { ...ring, born: now + SHIFT_RING_DELAY }, MAX_RINGS);
}

/** Is the boss's white flash on, `t` seconds after a shift began? Reduced motion flashes once. */
export function shiftFlashOn(t: number, reduced: boolean): boolean {
  const count = reduced ? 1 : SHIFT_FLASH_AT.length;
  for (let i = 0; i < count; i += 1) {
    if (t >= SHIFT_FLASH_AT[i] && t < SHIFT_FLASH_AT[i] + SHIFT_FLASH_SECONDS) return true;
  }
  return false;
}

// ------------------------------------------------------- boss death

export const BOSS_DEATH_SECONDS = 1.5;
/** Seconds after the death begins when each small blast goes off. */
export const BOSS_DEATH_EXPLODE_AT = [0.8, 1.0, 1.2] as const;
/** Where each blast goes off, px from the boss centre. */
export const BOSS_DEATH_OFFSETS = [[-8, -6], [8, -2], [0, -12]] as const;
/** The boss trembles until this second, flipping sides every STEP seconds. */
export const BOSS_DEATH_SHAKE_UNTIL = 0.8;
export const BOSS_DEATH_SHAKE_STEP = 0.05;
/** The boss fades out between these seconds (the reduced motion version is quicker). */
export const BOSS_DEATH_FADE = { from: 1.2, to: 1.5 } as const;
export const BOSS_DEATH_FADE_REDUCED = { from: 0.3, to: 0.6 } as const;

/** How the dying boss looks `t` seconds in: sideways tremble, opacity, and which blasts have gone off. */
export function bossDeathPose(t: number, reduced: boolean): { dx: number; alpha: number; explode: number[] } {
  const dx = !reduced && t < BOSS_DEATH_SHAKE_UNTIL ? (Math.floor(t / BOSS_DEATH_SHAKE_STEP) % 2 ? 1 : -1) : 0;
  const fade = reduced ? BOSS_DEATH_FADE_REDUCED : BOSS_DEATH_FADE;
  const alpha = t < fade.from ? 1 : t >= fade.to ? 0 : 1 - (t - fade.from) / (fade.to - fade.from);
  const explode: number[] = [];
  if (!reduced) {
    for (let i = 0; i < BOSS_DEATH_EXPLODE_AT.length; i += 1) {
      if (BOSS_DEATH_EXPLODE_AT[i] <= t) explode.push(i);
    }
  }
  return { dx, alpha, explode };
}

export function startBossDeath(fx: FxState, x: number, y: number, face: 1 | -1, now: number): void {
  fx.bossDeath = { x, y, face, at: now, fired: 0, popped: false };
}

/** Runs the death sequence; returns how many small blasts went off this call (the scene plays a burst each). */
export function stepBossDeath(fx: FxState, now: number, rand: () => number, reduced: boolean): number {
  const d = fx.bossDeath;
  if (!d) return 0;
  const t = now - d.at;
  let blasts = 0;
  if (!reduced) {
    while (d.fired < BOSS_DEATH_EXPLODE_AT.length && t >= BOSS_DEATH_EXPLODE_AT[d.fired]) {
      const [ox, oy] = BOSS_DEATH_OFFSETS[d.fired];
      smallExplosion(fx, d.x + ox, d.y + oy, now, rand, reduced);
      d.fired += 1;
      blasts += 1;
    }
  }
  const fade = reduced ? BOSS_DEATH_FADE_REDUCED : BOSS_DEATH_FADE;
  if (!d.popped && t >= fade.from) {
    deathPop(fx, d.x, d.y, now, rand, enemyColors("boss"), reduced);
    d.popped = true;
  }
  if (t >= (reduced ? fade.to : BOSS_DEATH_SECONDS)) fx.bossDeath = null;
  return blasts;
}

/** A dash leaves a fading copy of the hero behind (none with reduced motion). */
export function addGhost(fx: FxState, g: Omit<Ghost, "born">, now: number, reduced: boolean): void {
  if (reduced) return;
  addCapped(fx.ghosts, { ...g, born: now }, MAX_GHOSTS);
}

// ----------------------------------------------------- squash & stretch

/** Seconds the dash stretch holds, then fades out by DASH_SQUASH_MAX (a full dash takes about 0.2 s). */
export const DASH_SQUASH_HOLD = 0.35;
export const DASH_SQUASH_MAX = 0.5;

export type SquashKind = "land" | "hurt" | "hit" | "dash" | "spawn" | "telegraph";

/**
 * Scale of a sprite around its feet `t` seconds into a squash (1, 1 is
 * normal). `axis` is the dash direction's axis. Every kind settles to 1, 1;
 * with reduced motion it is always 1, 1.
 */
export function squash(kind: SquashKind, t: number, reduced: boolean, axis: "x" | "y" = "x"): { sx: number; sy: number } {
  if (reduced || t < 0) return { sx: 1, sy: 1 };
  const ease = (dur: number) => Math.max(0, 1 - t / dur);
  switch (kind) {
    case "land": {
      const k = ease(0.16);
      return { sx: 1 + 0.22 * k, sy: 1 - 0.2 * k };
    }
    case "hurt":
    case "hit": {
      const k = ease(kind === "hurt" ? 0.2 : 0.16);
      // Squashed flat, then a little bounce taller before it settles.
      const wobble = Math.cos(Math.min(1, t / 0.16) * Math.PI * 1.5) * k;
      return { sx: 1 + 0.25 * wobble, sy: 1 - 0.25 * wobble };
    }
    case "dash": {
      // Held while the dash runs (a few frames); if nothing lands it, it
      // still settles after DASH_SQUASH_MAX so the pose can never stick.
      const k = t <= DASH_SQUASH_HOLD ? 1 : Math.max(0, 1 - (t - DASH_SQUASH_HOLD) / (DASH_SQUASH_MAX - DASH_SQUASH_HOLD));
      return axis === "x" ? { sx: 1 + 0.18 * k, sy: 1 - 0.12 * k } : { sx: 1 - 0.14 * k, sy: 1 + 0.16 * k };
    }
    case "spawn": {
      // Grows out of the ground and overshoots a little.
      const k = Math.min(1, t / 0.6);
      const s = k < 0.75 ? k / 0.75 : 1 + Math.sin(((k - 0.75) / 0.25) * Math.PI) * 0.12;
      return { sx: Math.max(0.05, 0.6 + 0.4 * s), sy: Math.max(0.05, s) };
    }
    case "telegraph": {
      // Crouches lower and wider as the charge winds up (t in 0..1 s).
      const k = Math.min(1, t);
      return { sx: 1 + 0.12 * k, sy: 1 - 0.14 * k };
    }
  }
}

/** Death pop colours of each enemy (its body, highlight and ink). */
export function enemyColors(kind: "404" | "undefined" | "leak" | "boss"): string[] {
  if (kind === "404") return [TERRACOTTA, CREAM, INK, "#d98f84"];
  if (kind === "undefined") return [GREEN, CREAM, INK, "#a3b897"];
  if (kind === "leak") return [AMBER, CREAM, INK, "#f0c48e"];
  return [RED, TERRACOTTA, CREAM, AMBER, INK];
}
