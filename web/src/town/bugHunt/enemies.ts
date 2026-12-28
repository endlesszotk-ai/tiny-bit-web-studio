// Bug Hunt enemies (BH-3, BUG_HUNT_QUEST.md section 6): wave 1 bugs, the boss
// "Production Crash" state machine, "Memory Leak" sub-bugs, hit rules and hit
// feedback data. Pure: no React, no canvas. Times are seconds on the quest
// clock (the loop's dt); positions are tiles as floats like `walkerPosition`
// (an actor standing on tile (x, y) has x, y integers).
// Overhaul round 1 (Owner, 2026-12-18): the fight is the whole town. Enemies
// appear around the hero on free tiles they can walk from, walk around
// buildings, slide back when hit and the boss stuns itself on walls.
import type { HeroClass } from "../townAttack.ts";
import { findPath } from "../townLogic.ts";
import { isTownTileSolid, type TilePoint } from "../townMap.ts";
import { spawnAround } from "./arena.ts";

export type EnemyKind = "404" | "undefined" | "leak" | "boss";
export type BossMode = "idle" | "telegraph" | "charge" | "stun" | "shift" | "reaim";

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  /** Quest-clock second until which the enemy shows its hit flash. */
  flashUntil: number;
  /** Quest-clock second it appeared: it rises out of the ground, harmless, for SPAWN_IN_SECONDS. */
  bornAt: number;
  /** Quest-clock second of the last hit (squash and hurt pose), or -Infinity. */
  hurtAt: number;
  /** Knockback velocity, tiles per second; it eases to a stop (no teleport). */
  kx: number;
  ky: number;
  /** Tiles walked so far (drives the walk cycle) and which way it looks (-1 left, 1 right). */
  stride: number;
  face: number;
  /** Cached tile path toward the hero (steps exclude the start tile; `i` is the next step). */
  path?: { heroKey: string; steps: TilePoint[]; i: number };
}

export interface Boss extends Enemy {
  kind: "boss";
  mode: BossMode;
  /** Quest-clock second the last charge hit a wall (the crash), or -Infinity. */
  crashAt: number;
  /** Quest-clock second the current mode began. */
  since: number;
  /** Locked charge direction (unit vector), set when the telegraph ends. */
  dx: number;
  dy: number;
  /** Tiles the current charge has covered. */
  run: number;
  /** Boss phase (BH-R2-5): 1 above 20 HP, 2 above 10 HP, 3 below. */
  phase: 1 | 2 | 3;
  /** Charges done in the current attack round (phase 3 charges twice). */
  charges: number;
  /** The shift's small enemies were spawned / its "shiftPoint" event was sent. */
  shiftSpawned: boolean;
  shiftPointed: boolean;
  /** Quest-clock second of the last "stomp" event, or -Infinity. */
  lastStompAt: number;
}

export interface Popup {
  text: string;
  x: number;
  y: number;
  born: number;
  seconds?: number;
  gold?: boolean;
}

export type WorldPhase = "wave1" | "intro" | "wave2" | "won";

export interface QuestWorld {
  phase: WorldPhase;
  phaseStart: number;
  bugs: Enemy[];
  boss: Boss | null;
  /** The boss's full health in this fight, and how long its entrance lasts. */
  bossHp: number;
  introSeconds: number;
  /** Enemies stand still until this quest-clock second (hit stop). */
  stopUntil: number;
  /** Tiles enemies never appear on besides the hero's (Jai's), kept current by the scene. */
  keepClear: TilePoint[];
  popups: Popup[];
  /** Where and when the boss burst (the win's pixel burst), for drawing. */
  burst: { x: number; y: number; born: number } | null;
  nextId: number;
  /** Random numbers for where enemies appear (injected, so tests are deterministic). */
  rand: () => number;
}

/** "crash": the boss's charge hit a wall or a building (the scene shakes). */
/** "shiftPoint": 0.5 s into a phase shift (Jai points at the boss); "stomp": a charge footfall. */
/** "bossTouch" comes with "hurt" when the boss is the one that touched the hero (warrior shields, Owner 2026-12-18). */
export type QuestWorldEvent = "hurt" | "bossTouch" | "toIntro" | "toWave2" | "win" | "crash" | "shiftPoint" | "stomp";

// ----------------------------------------------------------- tuning (team values)
export const BUG_HP = 1;
export const BUG_SPEED = 1.3; // tiles per second
export const LEAK_HP = 2;
export const LEAK_SPEED = 1.7;
export const BOSS_HP = 30;
/**
 * The boss's health for each hero, so every fight lasts about as long: the
 * mage hits twice as hard and the archer twice as often (Owner, 2026-12-18),
 * which stays; one full charge on the stunned boss is 10 for the warrior, just short
 * of a phase. The bar shows the share that is left, not the number.
 */
export const BOSS_HP_FOR: Readonly<Record<HeroClass, number>> = { warrior: 33, mage: 75, archer: 63, cat: 51 };
/** HP lines between the boss phases, at two thirds and one third: a hit never skips one. */
export const phaseLines = (maxHp: number): readonly [number, number] => [(maxHp * 2) / 3, maxHp / 3];
export function phaseForHp(hp: number, maxHp: number = BOSS_HP): 1 | 2 | 3 {
  const [first, second] = phaseLines(maxHp);
  if (hp > first) return 1;
  return hp > second ? 2 : 3;
}
export interface BossTuning {
  idleSpeed: number;
  idleSeconds: number;
  telegraphSeconds: number;
  chargeSpeed: number;
  stunSeconds: number;
  /** Charges per attack round. */
  charges: number;
}
/** Boss timings per phase (spec 13.7). Phase 1 is the original fight. */
export const BOSS_PHASES: readonly [BossTuning, BossTuning, BossTuning] = [
  { idleSpeed: 1.4, idleSeconds: 1.5, telegraphSeconds: 1, chargeSpeed: 11, stunSeconds: 1.5, charges: 1 },
  { idleSpeed: 1.6, idleSeconds: 1.2, telegraphSeconds: 0.85, chargeSpeed: 12.5, stunSeconds: 1.3, charges: 1 },
  { idleSpeed: 1.8, idleSeconds: 1, telegraphSeconds: 0.7, chargeSpeed: 14, stunSeconds: 1.8, charges: 2 },
];
export const bossTuning = (b: Boss): BossTuning => BOSS_PHASES[b.phase - 1];
export const BOSS_IDLE_SPEED = BOSS_PHASES[0].idleSpeed;
export const BOSS_IDLE_SECONDS = BOSS_PHASES[0].idleSeconds;
/** Spec: the red telegraph lasts 1 s. */
export const BOSS_TELEGRAPH_SECONDS = BOSS_PHASES[0].telegraphSeconds;
export const BOSS_CHARGE_SPEED = BOSS_PHASES[0].chargeSpeed;
/** Spec: stun 1.5 s after the charge. */
export const BOSS_STUN_SECONDS = BOSS_PHASES[0].stunSeconds;
export const BOSS_CHARGE_MAX_TILES = 14;
/** The phase shift: how long it lasts, when the boss points, when the new small enemies appear (seconds into it). */
export const BOSS_SHIFT_SECONDS = 1.2;
export const BOSS_SHIFT_POINT_AT = 0.5;
export const BOSS_SHIFT_SPAWN_AT = 0.6;
/** Phase 3: the boss stands still this long between its two charges, then locks a new direction. */
export const BOSS_REAIM_SECONDS = 0.45;
/** At most this many small enemies alive after a shift's spawn; extras are skipped. */
export const MAX_SMALL_ALIVE = 4;
/** A charge stomps every this many tiles, at least STOMP_MIN_GAP seconds apart. */
export const STOMP_EVERY_TILES = 3;
export const STOMP_MIN_GAP = 0.17;
/** Damage a boss takes while stunned is doubled (the opening the dodge earns). */
export const STUN_DAMAGE_FACTOR = 2;
/** The boss intro: "WARNING" (the scene adds the shake). */
export const INTRO_SECONDS = 2.5;
/** The entrance on a retry or a rematch: seen before, so shorter. */
export const INTRO_AGAIN_SECONDS = 1.2;
export const HITSTOP_SECONDS = 0.07;
export const POPUP_SECONDS = 0.8;
/** The win burst: how long it plays, and how many pixels (a few, still, with reduced motion). */
export const BURST_SECONDS = 1.2;
export const BURST_PIXELS = { full: 28, reduced: 8 } as const;
export const KNOCKBACK_TILES = 1;
/** How fast a knockback eases out (per second); the slide covers KNOCKBACK_TILES in total. */
export const KNOCK_DECAY = 10;
/** An enemy rises out of the ground for this long, harmless and still. */
export const SPAWN_IN_SECONDS = 0.6;
/** Enemies keep this far apart (tiles), so a crowd does not stack on one tile. */
export const ENEMY_SPACING = 0.8;
// Review #57 (b), BH-R2-1 (2026-12-18): path cache, at most PATH_CALLS_PER_FRAME BFS per frame (spec §13.12).
export const PATH_CALLS_PER_FRAME = 2;
/** Floating hit words on screen at once; a new one replaces the oldest. */
export const MAX_POPUPS = 8;

/** Counts every findPath call made here (tests read it). */
export const pathStats = { calls: 0 };
export function resetPathStats(): void {
  pathStats.calls = 0;
}
let pathBudget = PATH_CALLS_PER_FRAME;

export function addPopup(w: QuestWorld, popup: Popup): void {
  if (w.popups.length < MAX_POPUPS) {
    w.popups.push(popup);
    return;
  }
  let oldest = 0;
  for (let i = 1; i < w.popups.length; i += 1) if (w.popups[i].born < w.popups[oldest].born) oldest = i;
  w.popups[oldest] = popup;
}

/** Damage per hit: normal attack and charge move. */
export const DAMAGE = { normal: 1, charge: 5 } as const;

/** Contact radius (tiles, centre to centre) at which an enemy hurts the hero. */
export const CONTACT_RADIUS = { small: 0.65, boss: 1 } as const;

/** Floating hit words (Owner copy, to approve): bug fixed, boss hit, boss down. */
export const POPUP_TEXT = { bug: "FIXED!", boss: "PATCHED!", bossDown: "DEPLOYED!" } as const;

export const WAVE1_KINDS: readonly EnemyKind[] = ["404", "undefined", "undefined", "404"];
/** Where wave 1 appears: around the hero, a few streets away, spread out. */
export const WAVE1_RULES = { min: 5, max: 10, spacing: 3 } as const;
/** The boss lands a little further off, so its entrance can be seen. */
export const BOSS_RULES = { min: 5, max: 8, spacing: 0 } as const;
/** The two "Memory Leak" bugs crawl out beside the boss. */
export const LEAK_RULES = { min: 2, max: 4, spacing: 2 } as const;

/** Enemies walk on every free tile of the town; buildings, walls and water stop them. */
export const enemyBlocked = (x: number, y: number): boolean => isTownTileSolid(x, y);

const tileOf = (p: { x: number; y: number }): TilePoint => ({ x: Math.round(p.x), y: Math.round(p.y) });

const spawn = (w: QuestWorld, kind: EnemyKind, at: TilePoint, hp: number, now: number): Enemy => ({
  id: w.nextId++,
  kind,
  x: at.x,
  y: at.y,
  hp,
  maxHp: hp,
  flashUntil: 0,
  bornAt: now,
  hurtAt: -Infinity,
  kx: 0,
  ky: 0,
  stride: 0,
  face: 1,
});

/** Still rising out of the ground: it neither moves nor hurts. */
export const spawning = (e: Enemy, now: number): boolean => now - e.bornAt < SPAWN_IN_SECONDS;

/** Wave 1 around the hero's tile (`rand` defaults to Math.random). */
export function startWave1(
  now: number,
  hero: TilePoint,
  rand: () => number = Math.random,
  keepClear: readonly TilePoint[] = [],
  bossHp: number = BOSS_HP,
): QuestWorld {
  const w: QuestWorld = {
    phase: "wave1",
    phaseStart: now,
    bugs: [],
    boss: null,
    bossHp,
    introSeconds: INTRO_SECONDS,
    stopUntil: 0,
    keepClear: [...keepClear],
    popups: [],
    burst: null,
    nextId: 1,
    rand,
  };
  const at = spawnAround(hero, WAVE1_KINDS.length, rand, enemyBlocked, WAVE1_RULES, [hero, ...keepClear]);
  at.forEach((t, i) => w.bugs.push(spawn(w, WAVE1_KINDS[i], t, BUG_HP, now)));
  return w;
}

/** The boss again, without the bugs before it: a retry after the boss was reached, or a rematch. */
export function startBossAgain(
  now: number,
  hero: TilePoint,
  rand: () => number = Math.random,
  keepClear: readonly TilePoint[] = [],
  bossHp: number = BOSS_HP,
): QuestWorld {
  const w = { ...startWave1(now, hero, rand, keepClear, bossHp), bugs: [], introSeconds: INTRO_AGAIN_SECONDS };
  startIntro(w, hero, now);
  return w;
}

function startIntro(w: QuestWorld, hero: { x: number; y: number }, now: number): void {
  w.phase = "intro";
  w.phaseStart = now;
  const h = tileOf(hero);
  const at = spawnAround(h, 1, w.rand, enemyBlocked, BOSS_RULES, [h, ...w.keepClear])[0] ?? h;
  const b = spawn(w, "boss", at, w.bossHp, now) as Boss;
  w.boss = {
    ...b,
    kind: "boss",
    mode: "idle",
    since: now,
    dx: 0,
    dy: 0,
    run: 0,
    crashAt: -Infinity,
    phase: 1,
    charges: 0,
    shiftSpawned: false,
    shiftPointed: false,
    lastStompAt: -Infinity,
  };
}

function startWave2(w: QuestWorld, now: number): void {
  w.phase = "wave2";
  w.phaseStart = now;
  if (w.boss) w.boss.since = now;
}

// ------------------------------------------------------------------ movement
const centre = (e: { x: number; y: number }) => ({ x: e.x + 0.5, y: e.y + 0.5 });

/** Moves toward (tx, ty) by `step` tiles; each axis only if the tile it enters is free. */
function stepToward(e: Enemy, tx: number, ty: number, step: number, blocked: (x: number, y: number) => boolean): void {
  const ddx = tx - e.x;
  const ddy = ty - e.y;
  const len = Math.hypot(ddx, ddy);
  if (len < 1e-6) return;
  const k = Math.min(step, len) / len;
  const nx = e.x + ddx * k;
  const ny = e.y + ddy * k;
  const x0 = e.x;
  const y0 = e.y;
  if (!blocked(Math.round(nx), Math.round(e.y))) e.x = nx;
  if (!blocked(Math.round(e.x), Math.round(ny))) e.y = ny;
  e.stride += Math.hypot(e.x - x0, e.y - y0);
  if (Math.abs(ddx) > 0.05) e.face = ddx < 0 ? -1 : 1;
}

/** Is the straight line between two points free of blocked tiles? */
function clearLine(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 4);
  for (let i = 1; i < n; i += 1) {
    const k = i / n;
    if (enemyBlocked(Math.round(a.x + (b.x - a.x) * k), Math.round(a.y + (b.y - a.y) * k))) return false;
  }
  return true;
}

/**
 * Walks toward the hero: straight when nothing solid is in between, else
 * along the shortest tile path (so nothing gets stuck behind a building).
 */
function chase(e: Enemy, hero: { x: number; y: number }, step: number): void {
  if (clearLine(e, hero)) return stepToward(e, hero.x, hero.y, step, enemyBlocked);
  const from = tileOf(e);
  const heroTile = tileOf(hero);
  const heroKey = `${heroTile.x},${heroTile.y}`;
  let p = e.path;
  if (p) {
    while (p.i < p.steps.length && p.steps[p.i].x === from.x && p.steps[p.i].y === from.y) p.i += 1;
  }
  const usable = (q: typeof p): boolean => !!q && q.i < q.steps.length && !enemyBlocked(q.steps[q.i].x, q.steps[q.i].y);
  if ((!p || p.heroKey !== heroKey || !usable(p)) && pathBudget > 0) {
    pathBudget -= 1;
    pathStats.calls += 1;
    p = { heroKey, steps: findPath(from, heroTile, enemyBlocked) ?? [], i: 0 };
    e.path = p;
  }
  const next = p && usable(p) ? p.steps[p.i] : undefined;
  if (next) stepToward(e, next.x, next.y, step, enemyBlocked);
  else stepToward(e, hero.x, hero.y, step, enemyBlocked);
}

/** Contact: is the enemy touching the hero (centre distance under the radius)? */
export function touches(e: Enemy, hero: { x: number; y: number }): boolean {
  const a = centre(e);
  const b = centre(hero);
  const r = e.kind === "boss" ? CONTACT_RADIUS.boss : CONTACT_RADIUS.small;
  return Math.hypot(a.x - b.x, a.y - b.y) < r;
}

/** A boss in these modes hurts on contact (a stunned or still-telegraphing boss does not). */
export const bossHarmful = (mode: BossMode): boolean => mode === "idle" || mode === "charge";

/** Locks the charge direction toward the hero and starts the charge. */
function lockCharge(boss: Boss, hero: { x: number; y: number }, now: number): void {
  const dx = hero.x - boss.x;
  const dy = hero.y - boss.y;
  const len = Math.hypot(dx, dy) || 1;
  Object.assign(boss, { mode: "charge" as const, since: now, dx: dx / len, dy: dy / len, run: 0 });
}

/** A charge ended: charge again (reaim) while the phase has charges left, else stun. */
function endCharge(boss: Boss, now: number): void {
  boss.charges += 1;
  const mode = boss.charges < bossTuning(boss).charges ? ("reaim" as const) : ("stun" as const);
  Object.assign(boss, { mode, since: now });
}

/** The phase shift's small enemies: 2 leaks (phase 2) or 2 "404" (phase 3), never over MAX_SMALL_ALIVE. */
function spawnShiftAdds(w: QuestWorld, boss: Boss, hero: { x: number; y: number }, now: number): void {
  const count = Math.min(2, MAX_SMALL_ALIVE - w.bugs.length);
  if (count <= 0) return;
  const kind: EnemyKind = boss.phase === 2 ? "leak" : "404";
  const hp = boss.phase === 2 ? LEAK_HP : BUG_HP;
  const h = tileOf(hero);
  for (const at of spawnAround(tileOf(boss), count, w.rand, enemyBlocked, LEAK_RULES, [h, ...w.keepClear])) w.bugs.push(spawn(w, kind, at, hp, now));
}

function stepBoss(w: QuestWorld, hero: { x: number; y: number }, now: number, dt: number, events: QuestWorldEvent[]): void {
  const boss = w.boss;
  if (!boss) return;
  const t = now - boss.since;
  const tuning = bossTuning(boss);
  switch (boss.mode) {
    case "idle":
      chase(boss, hero, tuning.idleSpeed * dt);
      if (t >= tuning.idleSeconds) Object.assign(boss, { mode: "telegraph" as const, since: now, charges: 0 });
      break;
    case "telegraph":
      // Stands still, flashing red, a danger lane on the ground; the target is locked when it ends.
      if (Math.abs(hero.x - boss.x) > 0.05) boss.face = hero.x < boss.x ? -1 : 1;
      if (t >= tuning.telegraphSeconds) lockCharge(boss, hero, now);
      break;
    case "reaim":
      // Phase 3, between its two charges: stands still, then locks a new direction.
      if (Math.abs(hero.x - boss.x) > 0.05) boss.face = hero.x < boss.x ? -1 : 1;
      if (t >= BOSS_REAIM_SECONDS) lockCharge(boss, hero, now);
      break;
    case "charge": {
      const step = tuning.chargeSpeed * dt;
      const nx = boss.x + boss.dx * step;
      const ny = boss.y + boss.dy * step;
      // Crashes into a wall or a building; runs out of steam after the longest charge.
      if (enemyBlocked(Math.round(nx), Math.round(ny))) {
        boss.crashAt = now;
        events.push("crash");
        endCharge(boss, now);
      } else if (boss.run + step >= BOSS_CHARGE_MAX_TILES) {
        endCharge(boss, now);
      } else {
        const prevRun = boss.run;
        boss.x = nx;
        boss.y = ny;
        boss.run += step;
        boss.stride += step;
        if (Math.floor(prevRun / STOMP_EVERY_TILES) < Math.floor(boss.run / STOMP_EVERY_TILES) && now - boss.lastStompAt >= STOMP_MIN_GAP) {
          events.push("stomp");
          boss.lastStompAt = now;
        }
      }
      break;
    }
    case "stun":
      if (t >= tuning.stunSeconds) Object.assign(boss, { mode: "idle" as const, since: now, charges: 0 });
      break;
    case "shift":
      // Still and harmless: sends "shiftPoint", then calls the phase's small enemies.
      if (t >= BOSS_SHIFT_POINT_AT && !boss.shiftPointed) {
        boss.shiftPointed = true;
        events.push("shiftPoint");
      }
      if (t >= BOSS_SHIFT_SPAWN_AT && !boss.shiftSpawned) {
        boss.shiftSpawned = true;
        spawnShiftAdds(w, boss, hero, now);
      }
      if (t >= BOSS_SHIFT_SECONDS) Object.assign(boss, { mode: "idle" as const, since: now });
      break;
  }
  if (bossHarmful(boss.mode) && touches(boss, hero)) events.push("hurt", "bossTouch");
}

/**
 * A hit enemy slides back and eases to a stop. Returns true while it is
 * still sliding (it does not chase meanwhile). Never into a solid tile.
 */
function knockback(e: Enemy, dt: number): boolean {
  const speed = Math.hypot(e.kx, e.ky);
  if (speed < 0.05) {
    e.kx = 0;
    e.ky = 0;
    return false;
  }
  const nx = e.x + e.kx * dt;
  const ny = e.y + e.ky * dt;
  if (!enemyBlocked(Math.round(nx), Math.round(e.y))) e.x = nx;
  else e.kx = 0;
  if (!enemyBlocked(Math.round(e.x), Math.round(ny))) e.y = ny;
  else e.ky = 0;
  const k = Math.exp(-KNOCK_DECAY * dt);
  e.kx *= k;
  e.ky *= k;
  return speed > 1;
}

/** Bugs that crowd closer than ENEMY_SPACING step apart, each onto free ground only. */
function separate(list: Enemy[]): void {
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d >= ENEMY_SPACING) continue;
      const push = (ENEMY_SPACING - d) / 2;
      if (d < 1e-6) {
        // Exactly on top of each other: split sideways.
        dx = a.id % 2 ? 1 : -1;
        dy = 0;
        d = 1;
      }
      const ux = (dx / d) * push;
      const uy = (dy / d) * push;
      if (!enemyBlocked(Math.round(a.x - ux), Math.round(a.y - uy))) {
        a.x -= ux;
        a.y -= uy;
      }
      if (!enemyBlocked(Math.round(b.x + ux), Math.round(b.y + uy))) {
        b.x += ux;
        b.y += uy;
      }
    }
  }
}

/**
 * The boss's danger lane while it telegraphs: the unit direction toward the
 * hero and how far the charge would run before a wall (at most
 * BOSS_CHARGE_MAX_TILES). Drawn on the ground so the dodge can be read.
 */
export function chargeLane(boss: { x: number; y: number }, hero: { x: number; y: number }): { dx: number; dy: number; len: number } {
  const dx0 = hero.x - boss.x;
  const dy0 = hero.y - boss.y;
  const l = Math.hypot(dx0, dy0) || 1;
  const dx = dx0 / l;
  const dy = dy0 / l;
  let len = 0;
  const step = 0.25;
  while (len + step <= BOSS_CHARGE_MAX_TILES && !enemyBlocked(Math.round(boss.x + dx * (len + step)), Math.round(boss.y + dy * (len + step)))) len += step;
  return { dx, dy, len };
}

/** Advances the enemies by `dt`. Mutates `w`; returns what the scene must react to. */
export function stepWorld(
  w: QuestWorld,
  hero: { x: number; y: number },
  now: number,
  dt: number,
): QuestWorldEvent[] {
  const events: QuestWorldEvent[] = [];
  pathBudget = PATH_CALLS_PER_FRAME;
  for (let i = w.popups.length - 1; i >= 0; i -= 1) {
    const p = w.popups[i];
    if (now - p.born < (p.seconds ?? POPUP_SECONDS)) continue;
    w.popups[i] = w.popups[w.popups.length - 1];
    w.popups.length -= 1;
  }
  if (w.phase === "won") return events;
  if (now < w.stopUntil) return events;

  for (const b of w.bugs) {
    if (spawning(b, now)) continue;
    if (knockback(b, dt)) continue;
    chase(b, hero, (b.kind === "leak" ? LEAK_SPEED : BUG_SPEED) * dt);
    if (touches(b, hero)) events.push("hurt");
  }
  separate(w.bugs);

  if (w.phase === "wave1" && w.bugs.length === 0) {
    startIntro(w, hero, now);
    events.push("toIntro");
  } else if (w.phase === "intro" && now - w.phaseStart >= w.introSeconds) {
    startWave2(w, now);
    events.push("toWave2");
  } else if (w.phase === "wave2") {
    stepBoss(w, hero, now, dt, events);
  }
  return events;
}

// -------------------------------------------------------------------- damage
export interface HitPoint {
  kind: EnemyKind;
  /** Where the enemy stood (tiles, like Enemy.x, y). */
  x: number;
  y: number;
  killed: boolean;
}

export interface HitResult {
  hits: number;
  kills: number;
  /** The boss went down: the quest is won. */
  won: boolean;
  /** Each enemy hit, for the hit sparks and the death pops. */
  points: HitPoint[];
  /** The boss entered this phase with this hit (its shift begins), or null. */
  shiftedTo: 2 | 3 | null;
  /** Centre of a shifting boss that was swung at: the hit did nothing ("blocked"). */
  blocked: { x: number; y: number }[];
}

export const near = (e: Enemy, t: TilePoint): boolean => {
  const half = e.kind === "boss" ? 1.25 : 0.75;
  return Math.abs(t.x - e.x) < half && Math.abs(t.y - e.y) < half;
};

/**
 * Applies `damage` to the enemies on `tiles`. `firstOnly` (a normal attack):
 * only the enemies at the first tile along the line (nearest first) that has
 * any are hit; otherwise (a charge move) every enemy on every tile. Survivors
 * other than the boss slide back about KNOCKBACK_TILES along `knock`, easing
 * to a stop and never into a wall. Hit stop and floating words are recorded
 * on the world.
 */
export function damageTiles(
  w: QuestWorld,
  tiles: readonly TilePoint[],
  damage: number,
  now: number,
  opts: { firstOnly: boolean; knock: { x: number; y: number }; reduced?: boolean },
): HitResult {
  const all: Enemy[] = w.boss ? [...w.bugs, w.boss] : [...w.bugs];
  const res: HitResult = { hits: 0, kills: 0, won: false, points: [], shiftedTo: null, blocked: [] };
  // A boss changing phase cannot be hurt: the swing is "blocked" (reported once per call).
  const shifting = (e: Enemy): boolean => e.kind === "boss" && (e as Boss).mode === "shift";
  let targets: Enemy[] = [];
  let swungAtShift = false;
  if (opts.firstOnly) {
    for (const t of tiles) {
      const found = all.filter((e) => near(e, t));
      if (!found.length) continue;
      swungAtShift = found.some(shifting);
      targets = found.filter((e) => !shifting(e));
      break;
    }
  } else {
    swungAtShift = all.some((e) => shifting(e) && tiles.some((t) => near(e, t)));
    targets = all.filter((e) => !shifting(e) && tiles.some((t) => near(e, t)));
  }
  if (swungAtShift && w.boss) res.blocked.push({ x: w.boss.x, y: w.boss.y });

  for (const e of targets) {
    const boss = e.kind === "boss" ? (e as Boss) : null;
    const dmg = boss && boss.mode === "stun" ? damage * STUN_DAMAGE_FACTOR : damage;
    let hp = e.hp - dmg;
    if (boss && boss.phase < 3) {
      // A hit never skips a phase: it stops on the line of the next one.
      const line = phaseLines(boss.maxHp)[boss.phase - 1];
      if (e.hp > line) hp = Math.max(hp, line);
    }
    e.hp = hp;
    e.flashUntil = now + 0.15;
    e.hurtAt = now;
    res.hits += 1;
    const at = { x: e.x, y: e.y };
    res.points.push({ kind: e.kind, ...at, killed: e.hp <= 0 });
    if (e.hp <= 0) {
      res.kills += 1;
      if (boss) {
        res.won = true;
        w.phase = "won";
        w.boss = null;
        w.burst = { ...at, born: now };
        // The last bugs vanish with the boss (the scene pops them from these points).
        for (const b of w.bugs) res.points.push({ kind: b.kind, x: b.x, y: b.y, killed: true });
        w.bugs = [];
        addPopup(w, { text: POPUP_TEXT.bossDown, ...at, born: now });
      } else {
        w.bugs = w.bugs.filter((b) => b.id !== e.id);
        addPopup(w, { text: POPUP_TEXT.bug, ...at, born: now });
      }
    } else {
      addPopup(w, { text: boss ? POPUP_TEXT.boss : POPUP_TEXT.bug, ...at, born: now });
      if (boss) {
        const next = phaseForHp(boss.hp, boss.maxHp);
        if (next > boss.phase && next !== 1) {
          boss.phase = next;
          Object.assign(boss, { mode: "shift" as const, since: now, charges: 0, shiftSpawned: false, shiftPointed: false });
          res.shiftedTo = next;
        }
      } else {
        e.kx = opts.knock.x * KNOCKBACK_TILES * KNOCK_DECAY;
        e.ky = opts.knock.y * KNOCKBACK_TILES * KNOCK_DECAY;
        e.path = undefined;
      }
    }
  }
  if (res.hits > 0 && !opts.reduced) w.stopUntil = Math.max(w.stopUntil, now + HITSTOP_SECONDS);
  return res;
}

/** Pushes small bugs within `radius` away from `from` without hurting them; the boss stays put. */
export function pushBugs(w: QuestWorld, from: { x: number; y: number }, radius: number, tiles: number): void {
  for (const b of w.bugs) {
    const dx = b.x - from.x;
    const dy = b.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) continue;
    const ux = dist < 1e-6 ? 0 : dx / dist;
    const uy = dist < 1e-6 ? -1 : dy / dist;
    b.kx = ux * tiles * KNOCK_DECAY;
    b.ky = uy * tiles * KNOCK_DECAY;
    b.path = undefined;
  }
}

/** Enemies still alive (bugs, leaks, boss), for the scene and tests. */
export const enemiesLeft = (w: QuestWorld): number => w.bugs.length + (w.boss ? 1 : 0);

/** Jai's three beats (Owner copy): the third is BH-4's end. */
export const JAI_BEATS = {
  wave1Tag: "!",
  wave1: "เฮ้ย! ลืมเช็ก Staging!",
} as const;
/**
 * Jai's words as the boss moves in (Owner copy, 2026-12-18). The keys are named
 * only on a keyboard, and the hold is the hero's own (audit B7, 2026-12-24).
 */
export const jaiBossTip = (chargeSeconds: number, touch: boolean): string =>
  touch
    ? `หลบ Infinite Loop ให้ดี! แดช หลบ แล้วกดโจมตีค้าง ${chargeSeconds} วิเพื่อชาร์จเลย!`
    : `หลบ Infinite Loop ให้ดี! แดช (Shift) หลบ (C) แล้วชาร์จโจมตี (X) ค้าง ${chargeSeconds} วิเลย!`;
export const BANNER_WARNING = "WARNING: CRITICAL ERROR DETECTED";
