/**
 * Three runaway quest flowers with distinct behaviours (W-31 phase 3, set 2).
 * Pure: no React, DOM, storage, Date, or Math.random; `rand` is injected.
 * Coordinates are tile floats (top-left of actor, matching FreeHero).
 */
import { DIR8_VEC, type Dir8 } from "./freeMove.ts";
import type { FlowerSpot } from "./lanternQuest.ts";
import { FAKER_PATCH, FLOWER_ANCHORS, RUN_ZONES, type TileZone } from "./townAnchors.ts";
import type { BlockedFn } from "./townLogic.ts";

export const CATCH_DIST = 0.75;
const MAX_DT = 0.1;
const RETURN_HOME_DIST = 14;
const DIR_HOLD_SECONDS = 0.2;

const SHY_WAKE_DIST = 3;
const SHY_CALM_DIST = 5;
const SHY_SPEED = 4.6;
const SHY_RUN_SECONDS = 2.2;
const SHY_PANT_SECONDS = 1;

const FAKER_SHAKE_DIST = 3.5;
const FAKER_SHAKE_PERIOD = 1.3;
const FAKER_SHAKE_ON = 0.45;
const FAKER_WRONG_RESET_DIST = 1.2;
const FAKER_MOVE_MIN_DIST = 1.5;

const CLINGY_WAKE_DIST = 4;
const CLINGY_LOOK_DOT = 0.35;
const CLINGY_FOLLOW_SPEED = 5.4;
const CLINGY_STOP_DIST = 1.15;
const CLINGY_FREEZE_SECONDS = 0.8;
const CLINGY_RETREAT_DIST = 3;
/** Faster than the hero (6): walking straight at it rarely works, the turn-around does. */
const CLINGY_RETREAT_SPEED = 6.3;
/** Only a flower this close behind the hero is startled into freezing. */
const CLINGY_STARTLE_DIST = 1.8;

const ALL_DIR8: readonly Dir8[] = [
  "up",
  "up-right",
  "right",
  "down-right",
  "down",
  "down-left",
  "left",
  "up-left",
];

export interface HeroView {
  readonly x: number;
  readonly y: number;
  readonly facing: Dir8;
  readonly moving: boolean;
}

export type RunawayEvent = "flee" | "wrong" | "freeze";

export interface ShyState {
  readonly x: number;
  readonly y: number;
  readonly mode: "idle" | "flee" | "pant";
  readonly dir: Dir8 | null;
  readonly dirHold: number;
  readonly runTimer: number;
  readonly pantTimer: number;
  readonly hop: number;
}

export interface FakerState {
  readonly real: number;
  readonly x: number;
  readonly y: number;
  readonly shakeClock: number;
  readonly shaking: boolean;
  readonly wrongIdx: number | null;
}

export interface ClingyState {
  readonly x: number;
  readonly y: number;
  readonly started: boolean;
  readonly mode: "idle" | "follow" | "freeze" | "retreat";
  readonly freezeTimer: number;
  readonly dir: Dir8 | null;
  readonly dirHold: number;
  readonly hop: number;
}

export interface Runaways {
  readonly west: ShyState;
  readonly east: FakerState;
  readonly south: ClingyState;
}

export interface FleeStepResult {
  readonly x: number;
  readonly y: number;
  readonly dir: Dir8 | null;
  readonly dirHold: number;
}

function unitVec(d: Dir8): { x: number; y: number } {
  const v = DIR8_VEC[d];
  const len = Math.hypot(v.x, v.y);
  return { x: v.x / len, y: v.y / len };
}

function inZone(x: number, y: number, zone: TileZone): boolean {
  return x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1;
}

function canStand(x: number, y: number, zone: TileZone, blocked: BlockedFn): boolean {
  return inZone(x, y, zone) && !blocked(Math.round(x), Math.round(y));
}

function clampToZone(x: number, y: number, zone: TileZone): { x: number; y: number } {
  return {
    x: Math.min(zone.x1, Math.max(zone.x0, x)),
    y: Math.min(zone.y1, Math.max(zone.y0, y)),
  };
}

function moveWithSlide(
  x: number,
  y: number,
  dx: number,
  dy: number,
  zone: TileZone,
  blocked: BlockedFn,
): { x: number; y: number } {
  const nextX = clampToZone(x + dx, y, zone).x;
  const cx = canStand(nextX, y, zone, blocked) ? nextX : x;
  const nextY = clampToZone(cx, y + dy, zone).y;
  const cy = canStand(cx, nextY, zone, blocked) ? nextY : y;
  return { x: cx, y: cy };
}

/**
 * Shared 8-direction flee helper used by the shy flower and the cat thief.
 * Keeps its direction for at least `DIR_HOLD_SECONDS` if still valid to avoid jitter.
 */
export function stepFlee(
  x: number,
  y: number,
  dir: Dir8 | null,
  dirHold: number,
  hero: { readonly x: number; readonly y: number },
  speed: number,
  dt: number,
  zone: TileZone,
  blocked: BlockedFn,
  rand: () => number,
): FleeStepResult {
  const dist = speed * dt;
  const probe = Math.max(dist, 0.25);

  const canGo = (d: Dir8, stepLen: number): boolean => {
    const u = unitVec(d);
    return canStand(x + u.x * stepLen, y + u.y * stepLen, zone, blocked);
  };

  let chosen: Dir8 | null = dir;
  let nextHold = Math.max(0, dirHold - dt);

  const keepCurrent = chosen !== null && nextHold > 0 && canGo(chosen, probe);
  if (!keepCurrent) {
    let bestDir: Dir8 | null = null;
    let bestDist = -1;
    let ties: Dir8[] = [];
    for (const d of ALL_DIR8) {
      if (!canGo(d, probe) && !canGo(d, dist)) continue;
      const u = unitVec(d);
      const nx = x + u.x * probe;
      const ny = y + u.y * probe;
      const score = Math.hypot(nx - hero.x, ny - hero.y);
      if (score > bestDist + 1e-4) {
        bestDist = score;
        bestDir = d;
        ties = [d];
      } else if (Math.abs(score - bestDist) <= 1e-4) {
        ties.push(d);
      }
    }
    if (ties.length > 1) {
      chosen = ties[Math.floor(rand() * ties.length) % ties.length];
    } else {
      chosen = bestDir;
    }
    nextHold = chosen ? DIR_HOLD_SECONDS : 0;
  }

  if (!chosen) {
    return { x, y, dir: null, dirHold: 0 };
  }

  const u = unitVec(chosen);
  const directX = x + u.x * dist;
  const directY = y + u.y * dist;
  if (canStand(directX, directY, zone, blocked)) {
    return { x: directX, y: directY, dir: chosen, dirHold: nextHold };
  }
  const slid = moveWithSlide(x, y, u.x * dist, u.y * dist, zone, blocked);
  const moved = Math.hypot(slid.x - x, slid.y - y) > 1e-5;
  return {
    x: slid.x,
    y: slid.y,
    dir: moved ? chosen : null,
    dirHold: moved ? nextHold : 0,
  };
}

function pickPatchIndex(rand: () => number, exclude?: number, awayFrom?: HeroView): number {
  const candidates: number[] = [];
  const fallback: number[] = [];
  for (let i = 0; i < FAKER_PATCH.length; i += 1) {
    if (i === exclude) continue;
    fallback.push(i);
    if (!awayFrom || Math.hypot(FAKER_PATCH[i].x - awayFrom.x, FAKER_PATCH[i].y - awayFrom.y) > FAKER_MOVE_MIN_DIST) {
      candidates.push(i);
    }
  }
  const pool = candidates.length > 0 ? candidates : fallback;
  if (pool.length === 0) return 0;
  return pool[Math.floor(rand() * pool.length) % pool.length];
}

export function newRunaways(rand: () => number): Runaways {
  const real = pickPatchIndex(rand);
  const patch = FAKER_PATCH[real];
  return {
    west: {
      x: FLOWER_ANCHORS.west.x,
      y: FLOWER_ANCHORS.west.y,
      mode: "idle",
      dir: null,
      dirHold: 0,
      runTimer: 0,
      pantTimer: 0,
      hop: 0,
    },
    east: {
      real,
      x: patch.x,
      y: patch.y,
      shakeClock: 0,
      shaking: false,
      wrongIdx: null,
    },
    south: {
      x: FLOWER_ANCHORS.south.x,
      y: FLOWER_ANCHORS.south.y,
      started: false,
      mode: "idle",
      freezeTimer: 0,
      dir: null,
      dirHold: 0,
      hop: 0,
    },
  };
}

export function isShaking(state: Runaways): boolean {
  return state.east.shaking;
}

function stepShy(
  s: ShyState,
  hero: HeroView,
  dt: number,
  blocked: BlockedFn,
  rand: () => number,
): { state: ShyState; caught: boolean; event: RunawayEvent | null } {
  const home = FLOWER_ANCHORS.west;
  const dist = Math.hypot(hero.x - s.x, hero.y - s.y);

  if (dist > RETURN_HOME_DIST) {
    return {
      state: { x: home.x, y: home.y, mode: "idle", dir: null, dirHold: 0, runTimer: 0, pantTimer: 0, hop: 0 },
      caught: false,
      event: null,
    };
  }

  let next = s;
  let event: RunawayEvent | null = null;

  if (s.mode === "pant") {
    const pantTimer = s.pantTimer - dt;
    if (pantTimer <= 0) {
      if (dist <= SHY_WAKE_DIST) {
        event = "flee";
        next = { ...s, mode: "flee", runTimer: 0, pantTimer: 0 };
      } else {
        next = { ...s, mode: "idle", runTimer: 0, pantTimer: 0, dir: null, dirHold: 0 };
      }
    } else {
      next = { ...s, pantTimer };
    }
  } else if (s.mode === "flee") {
    if (dist > SHY_CALM_DIST) {
      next = { ...s, mode: "idle", runTimer: 0, dir: null, dirHold: 0 };
    } else {
      const moved = stepFlee(s.x, s.y, s.dir, s.dirHold, hero, SHY_SPEED, dt, RUN_ZONES.west, blocked, rand);
      const runTimer = s.runTimer + dt;
      if (runTimer >= SHY_RUN_SECONDS) {
        next = {
          x: moved.x,
          y: moved.y,
          mode: "pant",
          dir: null,
          dirHold: 0,
          runTimer: 0,
          pantTimer: SHY_PANT_SECONDS,
          hop: s.hop + dt,
        };
      } else {
        next = {
          x: moved.x,
          y: moved.y,
          mode: "flee",
          dir: moved.dir,
          dirHold: moved.dirHold,
          runTimer,
          pantTimer: 0,
          hop: s.hop + dt,
        };
      }
    }
  } else if (dist <= SHY_WAKE_DIST) {
    event = "flee";
    const moved = stepFlee(s.x, s.y, s.dir, s.dirHold, hero, SHY_SPEED, dt, RUN_ZONES.west, blocked, rand);
    next = {
      x: moved.x,
      y: moved.y,
      mode: "flee",
      dir: moved.dir,
      dirHold: moved.dirHold,
      runTimer: dt,
      pantTimer: 0,
      hop: s.hop + dt,
    };
  }

  const caught = Math.hypot(hero.x - next.x, hero.y - next.y) <= CATCH_DIST;
  return { state: next, caught, event };
}

function stepFaker(
  s: FakerState,
  hero: HeroView,
  dt: number,
  rand: () => number,
  auto: boolean,
): { state: FakerState; caught: boolean; event: RunawayEvent | null } {
  let wrongIdx = s.wrongIdx;
  if (wrongIdx !== null) {
    const wp = FAKER_PATCH[wrongIdx];
    if (Math.hypot(hero.x - wp.x, hero.y - wp.y) > FAKER_WRONG_RESET_DIST) {
      wrongIdx = null;
    }
  }

  let real = s.real;
  const realPos = FAKER_PATCH[real];
  const distToReal = Math.hypot(hero.x - realPos.x, hero.y - realPos.y);

  if (distToReal <= CATCH_DIST) {
    return { state: { ...s, shaking: false, wrongIdx }, caught: true, event: null };
  }

  let event: RunawayEvent | null = null;
  if (!auto && wrongIdx === null) {
    const fakeIdx = FAKER_PATCH.findIndex(
      (p, i) => i !== real && Math.hypot(hero.x - p.x, hero.y - p.y) <= CATCH_DIST,
    );
    if (fakeIdx >= 0) {
      event = "wrong";
      wrongIdx = fakeIdx;
      real = pickPatchIndex(rand, real, hero);
    }
  }

  const curPos = FAKER_PATCH[real];
  const curDist = Math.hypot(hero.x - curPos.x, hero.y - curPos.y);
  let shakeClock = 0;
  let shaking = false;
  if (curDist <= FAKER_SHAKE_DIST) {
    shakeClock = (s.shakeClock + dt) % FAKER_SHAKE_PERIOD;
    shaking = shakeClock < FAKER_SHAKE_ON;
  }

  return {
    state: {
      real,
      x: curPos.x,
      y: curPos.y,
      shakeClock,
      shaking,
      wrongIdx,
    },
    caught: false,
    event,
  };
}

function isHeroLookingAt(hero: HeroView, x: number, y: number): boolean {
  const dx = x - hero.x;
  const dy = y - hero.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return true;
  const f = unitVec(hero.facing);
  return (f.x * dx + f.y * dy) / d > CLINGY_LOOK_DOT;
}

function stepClingy(
  s: ClingyState,
  hero: HeroView,
  dt: number,
  blocked: BlockedFn,
  rand: () => number,
): { state: ClingyState; caught: boolean; event: RunawayEvent | null } {
  const home = FLOWER_ANCHORS.south;
  const dist = Math.hypot(hero.x - s.x, hero.y - s.y);

  if (dist > RETURN_HOME_DIST) {
    return {
      state: { x: home.x, y: home.y, started: false, mode: "idle", freezeTimer: 0, dir: null, dirHold: 0, hop: 0 },
      caught: false,
      event: null,
    };
  }

  const started = s.started || dist <= CLINGY_WAKE_DIST;
  if (!started) {
    return { state: s, caught: false, event: null };
  }

  const looking = isHeroLookingAt(hero, s.x, s.y);
  if (looking && dist <= CATCH_DIST) {
    return { state: { ...s, started, mode: "freeze" }, caught: true, event: null };
  }

  if (looking) {
    if (s.mode !== "freeze" && s.mode !== "retreat" && dist <= CLINGY_STARTLE_DIST) {
      return {
        state: { ...s, started, mode: "freeze", freezeTimer: CLINGY_FREEZE_SECONDS },
        caught: false,
        event: "freeze",
      };
    }
    if (s.mode === "freeze") {
      const freezeTimer = s.freezeTimer - dt;
      if (freezeTimer <= 0) {
        if (dist < CLINGY_RETREAT_DIST) {
          return { state: { ...s, started, mode: "retreat", freezeTimer: 0 }, caught: false, event: null };
        }
        return { state: { ...s, started, mode: "idle", freezeTimer: 0 }, caught: false, event: null };
      }
      return { state: { ...s, started, freezeTimer }, caught: false, event: null };
    }
    // retreat
    if (dist >= CLINGY_RETREAT_DIST) {
      return { state: { ...s, started, mode: "idle", freezeTimer: 0 }, caught: false, event: null };
    }
    const moved = stepFlee(s.x, s.y, s.dir, s.dirHold, hero, CLINGY_RETREAT_SPEED, dt, RUN_ZONES.south, blocked, rand);
    const caught = Math.hypot(hero.x - moved.x, hero.y - moved.y) <= CATCH_DIST;
    return {
      state: { ...moved, started, mode: "retreat", freezeTimer: 0, hop: s.hop + dt },
      caught,
      event: null,
    };
  }

  // Not looked at: follow the hero until CLINGY_STOP_DIST; never caught by running into the hero.
  if (dist > CLINGY_STOP_DIST) {
    const dx = hero.x - s.x;
    const dy = hero.y - s.y;
    const maxMove = Math.min(CLINGY_FOLLOW_SPEED * dt, dist - CLINGY_STOP_DIST);
    const moved = moveWithSlide(s.x, s.y, (dx / dist) * maxMove, (dy / dist) * maxMove, RUN_ZONES.south, blocked);
    return {
      state: { x: moved.x, y: moved.y, started, mode: "follow", freezeTimer: 0, dir: null, dirHold: 0, hop: s.hop + dt },
      caught: false,
      event: null,
    };
  }

  return { state: { ...s, started, mode: "idle", freezeTimer: 0 }, caught: false, event: null };
}

export function stepRunaways(
  state: Runaways,
  active: readonly FlowerSpot[],
  hero: HeroView,
  dt: number,
  blocked: BlockedFn,
  rand: () => number,
  auto: boolean,
): { state: Runaways; caught: FlowerSpot | null; event: RunawayEvent | null } {
  const stepDt = Math.min(MAX_DT, Math.max(0, dt));
  let west = state.west;
  let east = state.east;
  let south = state.south;
  let caught: FlowerSpot | null = null;
  let event: RunawayEvent | null = null;

  if (active.includes("west")) {
    const res = stepShy(west, hero, stepDt, blocked, rand);
    west = res.state;
    if (res.event && !event) event = res.event;
    if (res.caught && !caught) caught = "west";
  }

  if (active.includes("east")) {
    const res = stepFaker(east, hero, stepDt, rand, auto);
    east = res.state;
    if (res.event && !event) event = res.event;
    if (res.caught && !caught) caught = "east";
  } else if (east.shaking) {
    east = { ...east, shaking: false, shakeClock: 0 };
  }

  if (active.includes("south")) {
    const res = stepClingy(south, hero, stepDt, blocked, rand);
    south = res.state;
    if (res.event && !event) event = res.event;
    if (res.caught && !caught) caught = "south";
  }

  return {
    state: { west, east, south },
    caught,
    event,
  };
}
