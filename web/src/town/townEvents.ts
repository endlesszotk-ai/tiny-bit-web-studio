/**
 * Ambient town events (birds flying over, two townspeople chatting, a cat
 * chasing a butterfly). Pure rules with injected `rand`; no DOM, Date, or
 * Math.random.
 */
import { FOLK } from "./folk.ts";
import {
  NPC_WALK_SPEED,
  faceToward,
  findPath,
  followPath,
  makeBlocked,
  occupiedTiles,
  walkerPosition,
  type WanderState,
  type Walker,
} from "./townLogic.ts";
import { CHAT_ANCHORS, EVENT_CAT_ZONE } from "./townAnchors.ts";
import type { TilePoint } from "./townMap.ts";

export type EventKind = "birds" | "chat" | "butterfly";

export const EVENT_KINDS: readonly EventKind[] = ["birds", "chat", "butterfly"];

export const BIRD_SECONDS = 6;
export const CHAT_WALK_SECONDS = 12;
export const CHAT_TALK_SECONDS = 6;
/** Meeting spots for Note and Saeng in the fountain plaza (Owner, 2026-12-26). */
export const CHAT_SPOTS: Readonly<{ note: TilePoint; saeng: TilePoint }> = CHAT_ANCHORS;
export { EVENT_CAT_ZONE };

const BIRD_W = 10;
const BIRD_MARGIN = 16;
const CAT_CHASE_SPEED = 3;
const BUTTERFLY_SPEED = 4.2;
const CAT_STUCK_SECONDS = 0.6;
const BUTTERFLY_CHASE_SECONDS = 6;
const BUTTERFLY_AWAY_SECONDS = 1.6;
const EVENT_WAIT_MIN = 40;
const EVENT_WAIT_SPREAD = 40;
const EVENT_RETRY_WAIT = 5;

export interface BirdsEvent {
  readonly kind: "birds";
  readonly t: number;
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly right: boolean;
  readonly count: number;
}

export interface ChatEvent {
  readonly kind: "chat";
  readonly t: number;
  readonly phase: "walk" | "talk";
  readonly noteIndex: number;
  readonly saengIndex: number;
}

export interface ButterflyEvent {
  readonly kind: "butterfly";
  readonly t: number;
  readonly phase: "chase" | "away";
  readonly catIndex: number;
  readonly path: readonly TilePoint[];
  readonly fly: { readonly x: number; readonly y: number };
  readonly stuck: number;
  readonly lastPos: { readonly x: number; readonly y: number };
}

export type TownEvent = BirdsEvent | ChatEvent | ButterflyEvent;

export interface EventsState {
  readonly wait: number;
  readonly last: EventKind | null;
  readonly next: EventKind | null;
  readonly now: TownEvent | null;
}

export interface EventWorld {
  readonly quiet: boolean;
  readonly hero: TilePoint;
  readonly people: readonly TilePoint[];
  readonly view: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  readonly cats: readonly Walker[];
  readonly follower: number | null;
  readonly folk: readonly WanderState[];
}

export interface EventStepResult {
  readonly state: EventsState;
  readonly folk: readonly WanderState[];
  readonly heldFolk: readonly number[];
  readonly cat: { readonly index: number; readonly walker: Walker } | null;
}

function nextWait(rand: () => number): number {
  return EVENT_WAIT_MIN + rand() * EVENT_WAIT_SPREAD;
}

export function newEvents(rand: () => number, first: EventKind | null = null): EventsState {
  if (first !== null) {
    return { wait: 2, last: null, next: first, now: null };
  }
  return { wait: nextWait(rand), last: null, next: null, now: null };
}

export function eventFromSearch(search: string): EventKind | null {
  const value = new URLSearchParams(search).get("event");
  if (value === "birds" || value === "chat" || value === "butterfly") return value;
  return null;
}

/** Top-left world px of the `i`-th bird in the V formation. */
export function birdAt(ev: BirdsEvent, i: number): { x: number; y: number } {
  const p = Math.max(0, Math.min(1, ev.t / BIRD_SECONDS));
  const lx = ev.x0 + (ev.x1 - ev.x0) * p;
  const ly = ev.y0 + (ev.y1 - ev.y0) * p;
  const rank = Math.ceil(i / 2);
  const back = rank * 13;
  const dy = i === 0 ? 0 : (i % 2 === 1 ? -1 : 1) * rank * 8;
  return {
    x: ev.right ? lx - back : lx + back,
    y: ly + dy,
  };
}

export function chatBubbles(ev: TownEvent): { note: boolean; saeng: boolean } {
  if (ev.kind !== "chat" || ev.phase !== "talk") {
    return { note: false, saeng: false };
  }
  if (ev.t < 2) return { note: false, saeng: true };
  if (ev.t < 4) return { note: true, saeng: false };
  return { note: true, saeng: true };
}

function holdState(s: WanderState, walker: Walker = s.walker): WanderState {
  return { ...s, walker, dir: null, stepsLeft: 0, wait: 0.4 };
}

function tileKey(p: TilePoint): string {
  return `${p.x},${p.y}`;
}

function startBirds(world: EventWorld, rand: () => number): BirdsEvent | null {
  const { x, y, w, h } = world.view;
  if (w <= 0 || h <= 0) return null;
  const right = rand() < 0.5;
  const count = 5 + Math.floor(rand() * 3);
  const tail = Math.ceil((count - 1) / 2) * 13;
  const x0 = right ? x - BIRD_W - BIRD_MARGIN : x + w + BIRD_MARGIN;
  const x1 = right ? x + w + tail + BIRD_MARGIN : x - tail - BIRD_W - BIRD_MARGIN;
  const y0 = y + h * (0.25 + rand() * 0.35);
  const y1 = y0 - h * 0.12;
  return { kind: "birds", t: 0, x0, x1, y0, y1, right, count };
}

function chatBlockedFor(world: EventWorld, folk: readonly WanderState[], skipIndex: number) {
  const cats = world.cats.flatMap((c) => occupiedTiles(c));
  const others = folk.filter((_, j) => j !== skipIndex).flatMap((f) => occupiedTiles(f.walker));
  return makeBlocked([...world.people, ...cats, ...others]);
}

function startChat(world: EventWorld): ChatEvent | null {
  const noteIndex = FOLK.findIndex((f) => f.id === "note");
  const saengIndex = FOLK.findIndex((f) => f.id === "saeng");
  if (noteIndex < 0 || saengIndex < 0) return null;
  const note = world.folk[noteIndex];
  const saeng = world.folk[saengIndex];
  if (!note || !saeng) return null;
  if (
    Math.abs(world.hero.x - CHAT_SPOTS.note.x) > 8 ||
    Math.abs(world.hero.y - CHAT_SPOTS.note.y) > 8
  ) {
    return null;
  }
  const notePath = findPath(
    note.walker.target ?? note.walker.tile,
    CHAT_SPOTS.note,
    chatBlockedFor(world, world.folk, noteIndex),
  );
  if (!notePath) return null;
  const saengPath = findPath(
    saeng.walker.target ?? saeng.walker.tile,
    CHAT_SPOTS.saeng,
    chatBlockedFor(world, world.folk, saengIndex),
  );
  if (!saengPath) return null;
  return { kind: "chat", t: 0, phase: "walk", noteIndex, saengIndex };
}

function catBlockedFor(world: EventWorld, catIndex: number) {
  const otherCats = world.cats.filter((_, j) => j !== catIndex).flatMap((c) => occupiedTiles(c));
  const folk = world.folk.flatMap((f) => occupiedTiles(f.walker));
  return makeBlocked([...world.people, ...otherCats, ...folk]);
}

function startButterfly(world: EventWorld, rand: () => number): ButterflyEvent | null {
  let bestIndex = -1;
  let bestDist = Infinity;
  for (let i = 0; i < world.cats.length; i += 1) {
    if (i === world.follower) continue;
    const tile = world.cats[i].tile;
    const dx = Math.abs(tile.x - world.hero.x);
    const dy = Math.abs(tile.y - world.hero.y);
    if (dx > 8 || dy > 8) continue;
    const dist = dx + dy;
    if (dist < bestDist) {
      bestDist = dist;
      bestIndex = i;
    }
  }
  if (bestIndex < 0) return null;

  const cat = world.cats[bestIndex];
  const blocked = catBlockedFor(world, bestIndex);
  const start = cat.target ?? cat.tile;
  const visited = new Set<string>([tileKey(start)]);
  const fullPath: TilePoint[] = [];
  let cur = start;
  const zone = EVENT_CAT_ZONE;

  for (let leg = 0; leg < 2; leg += 1) {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      // Near the last goal: a pick from the whole town is nearly always too far.
      const gx = cur.x - 5 + Math.floor(rand() * 11);
      const gy = cur.y - 5 + Math.floor(rand() * 11);
      if (gx < zone.x0 || gx > zone.x1 || gy < zone.y0 || gy > zone.y1) continue;
      const p = findPath(cur, { x: gx, y: gy }, blocked);
      if (!p || p.length < 4 || p.length > 7) continue;
      if (p.some((t) => visited.has(tileKey(t)))) continue;
      for (const t of p) {
        visited.add(tileKey(t));
        fullPath.push(t);
      }
      cur = p[p.length - 1];
      break;
    }
  }
  if (fullPath.length < 6) return null;
  const flyTile = fullPath[Math.min(1, fullPath.length - 1)];
  return {
    kind: "butterfly",
    t: 0,
    phase: "chase",
    catIndex: bestIndex,
    path: fullPath,
    fly: { x: flyTile.x, y: flyTile.y },
    stuck: 0,
    lastPos: walkerPosition(cat),
  };
}

function tryStart(kind: EventKind, world: EventWorld, rand: () => number): TownEvent | null {
  if (kind === "birds") return startBirds(world, rand);
  if (kind === "chat") return startChat(world);
  return startButterfly(world, rand);
}

/** The chosen cat is held from the first frame, before it can wander off its path. */
function heldCat(ev: TownEvent, world: EventWorld): EventStepResult["cat"] {
  return ev.kind === "butterfly" ? { index: ev.catIndex, walker: world.cats[ev.catIndex] } : null;
}

function finishEvent(s: EventsState, kind: EventKind, rand: () => number): EventsState {
  return { wait: nextWait(rand), last: kind, next: s.next, now: null };
}

function stepChatEvent(
  ev: ChatEvent,
  s: EventsState,
  dt: number,
  world: EventWorld,
  rand: () => number,
): EventStepResult {
  const heldFolk = [ev.noteIndex, ev.saengIndex];
  const nextFolk = world.folk.slice();
  const nextT = ev.t + dt;

  if (ev.phase === "talk") {
    const note = nextFolk[ev.noteIndex];
    const saeng = nextFolk[ev.saengIndex];
    if (note) {
      nextFolk[ev.noteIndex] = holdState(note, { ...note.walker, facing: "right", walkClock: 0 });
    }
    if (saeng) {
      nextFolk[ev.saengIndex] = holdState(saeng, { ...saeng.walker, facing: "left", walkClock: 0 });
    }
    if (nextT >= CHAT_TALK_SECONDS) {
      return { state: finishEvent(s, "chat", rand), folk: nextFolk, heldFolk, cat: null };
    }
    return { state: { ...s, now: { ...ev, t: nextT } }, folk: nextFolk, heldFolk, cat: null };
  }

  const order: readonly { index: number; spot: TilePoint }[] = [
    { index: ev.noteIndex, spot: CHAT_SPOTS.note },
    { index: ev.saengIndex, spot: CHAT_SPOTS.saeng },
  ];
  for (const { index, spot } of order) {
    const cur = nextFolk[index];
    if (!cur) continue;
    const blocked = chatBlockedFor(world, nextFolk, index);
    const atSpot = !cur.walker.target && cur.walker.tile.x === spot.x && cur.walker.tile.y === spot.y;
    if (atSpot) {
      nextFolk[index] = holdState(cur, { ...cur.walker, walkClock: 0 });
      continue;
    }
    const path = findPath(cur.walker.target ?? cur.walker.tile, spot, blocked);
    const moved = followPath(cur.walker, path ?? [], dt, blocked, NPC_WALK_SPEED).walker;
    nextFolk[index] = holdState(cur, moved);
  }

  const noteW = nextFolk[ev.noteIndex]?.walker;
  const saengW = nextFolk[ev.saengIndex]?.walker;
  const noteDone = Boolean(
    noteW && !noteW.target && noteW.tile.x === CHAT_SPOTS.note.x && noteW.tile.y === CHAT_SPOTS.note.y,
  );
  const saengDone = Boolean(
    saengW && !saengW.target && saengW.tile.x === CHAT_SPOTS.saeng.x && saengW.tile.y === CHAT_SPOTS.saeng.y,
  );
  if (noteDone && saengDone) {
    nextFolk[ev.noteIndex] = holdState(nextFolk[ev.noteIndex], { ...noteW!, facing: "right", walkClock: 0 });
    nextFolk[ev.saengIndex] = holdState(nextFolk[ev.saengIndex], { ...saengW!, facing: "left", walkClock: 0 });
    return {
      state: { ...s, now: { ...ev, phase: "talk", t: 0 } },
      folk: nextFolk,
      heldFolk,
      cat: null,
    };
  }
  if (nextT >= CHAT_WALK_SECONDS) {
    return { state: finishEvent(s, "chat", rand), folk: nextFolk, heldFolk, cat: null };
  }
  return { state: { ...s, now: { ...ev, t: nextT } }, folk: nextFolk, heldFolk, cat: null };
}

function stepButterflyEvent(
  ev: ButterflyEvent,
  s: EventsState,
  dt: number,
  world: EventWorld,
  rand: () => number,
): EventStepResult {
  const curCat = world.cats[ev.catIndex];
  if (!curCat) {
    return { state: finishEvent(s, "butterfly", rand), folk: world.folk, heldFolk: [], cat: null };
  }
  const blocked = catBlockedFor(world, ev.catIndex);
  const nextT = ev.t + dt;

  if (ev.phase === "away") {
    const moved = followPath(curCat, [], dt, blocked, CAT_CHASE_SPEED).walker;
    const walker = moved.target
      ? moved
      : faceToward({ ...moved, walkClock: 0 }, { x: Math.round(ev.fly.x), y: Math.round(ev.fly.y) });
    if (nextT >= BUTTERFLY_AWAY_SECONDS) {
      return {
        state: finishEvent(s, "butterfly", rand),
        folk: world.folk,
        heldFolk: [],
        cat: { index: ev.catIndex, walker },
      };
    }
    return {
      state: { ...s, now: { ...ev, t: nextT } },
      folk: world.folk,
      heldFolk: [],
      cat: { index: ev.catIndex, walker },
    };
  }

  const stepped = followPath(curCat, ev.path.slice(), dt, blocked, CAT_CHASE_SPEED);
  const nextPos = walkerPosition(stepped.walker);
  const distMoved = Math.hypot(nextPos.x - ev.lastPos.x, nextPos.y - ev.lastPos.y);
  const stuck = distMoved < 1e-4 ? ev.stuck + dt : 0;

  let fly = ev.fly;
  if (stepped.path.length > 0) {
    const target = stepped.path[Math.min(1, stepped.path.length - 1)];
    const dx = target.x - ev.fly.x;
    const dy = target.y - ev.fly.y;
    const d = Math.hypot(dx, dy);
    if (d > 1e-6) {
      const move = Math.min(d, BUTTERFLY_SPEED * dt);
      fly = { x: ev.fly.x + (dx / d) * move, y: ev.fly.y + (dy / d) * move };
    }
  }

  const catOut = { index: ev.catIndex, walker: stepped.walker };
  if (stepped.path.length === 0 || stuck > CAT_STUCK_SECONDS || nextT >= BUTTERFLY_CHASE_SECONDS) {
    return {
      state: {
        ...s,
        now: { ...ev, phase: "away", t: 0, path: stepped.path, fly, stuck, lastPos: nextPos },
      },
      folk: world.folk,
      heldFolk: [],
      cat: catOut,
    };
  }
  return {
    state: {
      ...s,
      now: { ...ev, t: nextT, path: stepped.path, fly, stuck, lastPos: nextPos },
    },
    folk: world.folk,
    heldFolk: [],
    cat: catOut,
  };
}

export function stepEvents(
  s: EventsState,
  dt: number,
  world: EventWorld,
  rand: () => number,
): EventStepResult {
  if (!world.quiet) {
    if (s.now !== null) {
      return {
        state: finishEvent(s, s.now.kind, rand),
        folk: world.folk,
        heldFolk: [],
        cat: null,
      };
    }
    return { state: s, folk: world.folk, heldFolk: [], cat: null };
  }

  if (s.now === null) {
    const wait = s.wait - dt;
    if (wait > 0) {
      return { state: { ...s, wait }, folk: world.folk, heldFolk: [], cat: null };
    }
    if (s.next !== null) {
      const started = tryStart(s.next, world, rand);
      if (started) {
        return {
          state: { ...s, wait: 0, next: null, now: started },
          folk: world.folk,
          heldFolk: started.kind === "chat" ? [started.noteIndex, started.saengIndex] : [],
          cat: heldCat(started, world),
        };
      }
      return { state: { ...s, wait: EVENT_RETRY_WAIT }, folk: world.folk, heldFolk: [], cat: null };
    }
    const candidates: TownEvent[] = [];
    for (const kind of EVENT_KINDS) {
      if (kind === s.last) continue;
      const started = tryStart(kind, world, rand);
      if (started) candidates.push(started);
    }
    if (candidates.length === 0) {
      return { state: { ...s, wait: EVENT_RETRY_WAIT }, folk: world.folk, heldFolk: [], cat: null };
    }
    const picked = candidates[Math.floor(rand() * candidates.length) % candidates.length];
    return {
      state: { ...s, wait: 0, next: null, now: picked },
      folk: world.folk,
      heldFolk: picked.kind === "chat" ? [picked.noteIndex, picked.saengIndex] : [],
      cat: heldCat(picked, world),
    };
  }

  if (s.now.kind === "birds") {
    const nextT = s.now.t + dt;
    if (nextT >= BIRD_SECONDS) {
      return { state: finishEvent(s, "birds", rand), folk: world.folk, heldFolk: [], cat: null };
    }
    return {
      state: { ...s, now: { ...s.now, t: nextT } },
      folk: world.folk,
      heldFolk: [],
      cat: null,
    };
  }

  if (s.now.kind === "chat") {
    return stepChatEvent(s.now, s, dt, world, rand);
  }

  return stepButterflyEvent(s.now, s, dt, world, rand);
}
