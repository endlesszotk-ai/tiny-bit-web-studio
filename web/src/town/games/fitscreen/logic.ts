/**
 * Rules of "fit the page to the screen" (guild): a wall closes in to where the
 * screen will end, and every hit moves one block of a web page to its next
 * shape, narrower and taller. Pure: no React, no DOM, dice are handed in.
 */
import { clamp } from "../kit.ts";

export type RowId = "menu" | "heading" | "image" | "cards" | "button";
/** Widths of a block's shapes in columns; one more hit on the last springs it back to the first. */
export const ROWS: readonly { id: RowId; widths: readonly number[] }[] = [
  { id: "menu", widths: [12, 7, 3] },
  { id: "heading", widths: [11, 8, 6, 4] },
  { id: "image", widths: [12, 9, 6, 4] },
  { id: "cards", widths: [12, 8, 4] },
  { id: "button", widths: [7, 5, 3] },
];
export const ROW_COUNT = ROWS.length;
export const COLS = 12;

export type ScreenKind = "tablet" | "phone" | "side" | "small";
export interface Screen {
  kind: ScreenKind;
  /** The column where the wall stops. */
  wall: number;
  /** Seconds until it does. */
  time: number;
  /** From level 5: the line first stands here, then jumps to `wall`. */
  decoy: { wall: number; until: number } | null;
  /** A pop-up that lands over two rows. */
  popup: { row: number; at: number } | null;
  /** The blocks start wide: a wider screen than the last, or one whose line will jump. */
  fresh: boolean;
  /** The cat that sits on a row for a while. */
  cat: { row: number; from: number; to: number } | null;
}

export const HEARTS = 3;
export const POPUP_HITS = 2;
/** The wall gathers itself before it moves; hits already count. */
export const INTRO_S = 0.45;
export const LAND_S = 0.9;
/**
 * The first levels bring one new thing each and are calm (Owner, 2026-12-25: "เร็วไปหน่อยแบบงง
 * ไม่ทันได้ตั้งตัว"): on every screen the wall stands still until the first hit.
 */
export const CALM_LEVELS = 6;
/** The first level with each new thing. */
export const FIRST = { turn: 2, popup: 3, cat: 4, flip: 5, twoPopups: 6, noWait: CALM_LEVELS + 1 } as const;
/** In the calm levels there is time to read how a screen went. */
export const CALM_LAND_S = 1.3;
export const LOSE_S = 1.15;
/** How soon the cat gets up once only its own row is left to hit. */
export const CAT_UP_S = 0.35;
/** From the last fitting hit to the wall's early landing. */
export const SLAM_S = 0.16;
/** The wall holds its breath for a moment on every hit. */
export const HIT_STOP_S = 0.04;
/** A block saved with less time than this was close. */
export const CLOSE_S = 0.8;
export const SLOW_RATE = 0.6;
/** Where the wall starts, in columns. */
export const WALL_START = 14.5;
/**
 * How long the wall takes: `look` seconds, and `hit` more for each hit asked for. The first steps
 * leave a slow newcomer (a second a hit) time to spare; after the last one each is 12 % quicker.
 */
const SPEEDS: readonly { look: number; hit: number }[] = [
  { look: 3, hit: 1.4 },
  { look: 3, hit: 1.35 },
  { look: 3, hit: 1.3 },
  { look: 2.8, hit: 1.2 },
  { look: 2.6, hit: 1.1 },
  { look: 2.4, hit: 0.95 },
  { look: 2.4, hit: 0.88 },
  { look: 2.2, hit: 0.78 },
  { look: 2, hit: 0.69 },
  { look: 1.9, hit: 0.6 },
];
const FASTEST = 0.3;
/** Share of the walls' time left, on average, that makes a round too easy for this hand. */
const EASE = 0.7;
/** The walls then come this many steps of speed sooner; a loss takes as many back. */
export const TEMPO_STEP = 2;

export type Fit = "over" | "exact" | "small";
export type FitEvent =
  | { kind: "hit"; row: number; from: number; to: number; fit: Fit; close: boolean; fits: number }
  | { kind: "popHit"; row: number }
  | { kind: "popOff"; row: number }
  | { kind: "popIn"; row: number }
  | { kind: "catIn" }
  | { kind: "cat"; row: number }
  | { kind: "flip" }
  | { kind: "screen"; turn: boolean }
  | { kind: "slam" }
  | { kind: "land"; fits: readonly Fit[]; clean: boolean; lost: boolean; bonus: number }
  | { kind: "end"; won: boolean };

export interface FitResult {
  won: boolean;
  /** Every block fitted on every screen. */
  perfect: boolean;
  /** What stuck out of the last screen. */
  crushed: readonly RowId[];
  hint: "watch" | "start" | "slow" | "fast" | "perfect" | "clean";
}

export interface FitState {
  phase: "ready" | "run" | "land" | "result";
  level: number;
  /** Steps of speed ahead of the level, for a quick hand: it meets every new thing, only sooner in danger. */
  tempo: number;
  slow: boolean;
  screens: readonly Screen[];
  index: number;
  /** Seconds into this screen; it starts below zero, while the wall gathers itself. */
  t: number;
  /** Seconds since the wall landed, or since the last fitting hit while it slams. */
  since: number;
  slam: boolean;
  /** The wall has not set off yet: it waits for the first hit. */
  waits: boolean;
  stop: number;
  /** Which shape each block has. */
  shapes: readonly number[];
  row: number;
  hearts: number;
  /** Blocks that fitted in a row. */
  chain: number;
  exact: number;
  overhits: number;
  hits: number;
  /** Shares of the walls' time left, added up; none at the slow pace. */
  spare: number;
  score: number;
  popHits: number;
  catLeaves: number;
  fits: readonly Fit[] | null;
  result: FitResult | null;
  /** What the last step did; a new list each time something happens. */
  events: readonly FitEvent[];
}

export const widthOf = (row: number, shape: number): number => ROWS[row].widths[shape];

/** The widest shape of this block that still fits. */
export function exactShape(row: number, wall: number): number {
  return ROWS[row].widths.findIndex((w) => w <= wall);
}

/** Hits this block still needs; none once it fits or is too small. */
export function hitsLeft(row: number, shape: number, wall: number): number {
  return Math.max(0, exactShape(row, wall) - shape);
}

export function fitOf(row: number, shape: number, wall: number): Fit {
  const best = exactShape(row, wall);
  return shape === best ? "exact" : shape < best ? "over" : "small";
}

/** Hits from these shapes to an exact fit. */
export function hitsNeeded(shapes: readonly number[], wall: number): number {
  return shapes.reduce((sum, shape, row) => {
    const n = ROWS[row].widths.length;
    return sum + ((exactShape(row, wall) - shape + n) % n);
  }, 0);
}

const pick = <T>(rand: () => number, from: readonly T[]): T => from[Math.min(from.length - 1, Math.floor(rand() * from.length))];
const FLAT: readonly number[] = ROWS.map(() => 0);

const ORDERS: readonly (readonly ScreenKind[])[] = [
  ["tablet", "phone", "side", "small"],
  ["phone", "side", "small", "tablet"],
  ["side", "small", "tablet", "phone"],
];

/** What the wall squeezed comes out as narrow as the screen was: the next screen asks no more of whoever fell behind. */
const squeezed = (shapes: readonly number[], wall: number): number[] => shapes.map((shape, row) => Math.max(shape, exactShape(row, wall)));

/** The screens of a round. Level 1 only ever gets narrower; the one after it turns wide again once; later ones change and speed up. */
export function makeScreens(level: number, rand: () => number, tempo = 0): Screen[] {
  const first = level <= 1;
  const order: readonly ScreenKind[] = first ? ["tablet", "phone"] : level === FIRST.turn ? ORDERS[0] : pick(rand, ORDERS);
  const walls: Record<ScreenKind, number> = first
    ? { tablet: 9, side: 8, phone: 5, small: 4 }
    : { tablet: pick(rand, [9, 10]), side: pick(rand, [7, 8]), phone: 5, small: 4 };
  const narrow = order.map((kind, i) => ({ kind, i })).filter(({ kind }) => kind === "phone" || kind === "small");
  const popAt = level >= FIRST.popup ? pick(rand, narrow).i : -1;
  const decoyAt = level >= FIRST.flip ? narrow.find(({ i }) => i !== popAt)!.i : -1;
  // With two pop-ups the phone on its side has the other one, so the cat sits elsewhere.
  const popSide = level >= FIRST.twoPopups ? order.indexOf("side") : -1;
  // Where it is new the cat comes at once and to a screen with much to do, so nobody misses it.
  const catIsNew = level === FIRST.cat;
  const catAt = catIsNew ? narrow.find(({ i }) => i !== popAt)!.i : level > FIRST.cat ? pick(rand, [0, 1, 2, 3].filter((i) => i !== popAt && i !== popSide)) : -1;
  const step = Math.max(1, level) + tempo;
  const speed = SPEEDS[Math.min(step, SPEEDS.length) - 1];
  const pace = Math.max(FASTEST, 0.88 ** Math.max(0, step - SPEEDS.length));
  let shapes = FLAT;
  return order.map((kind, i) => {
    const wall = walls[kind];
    const before = i > 0 ? walls[order[i - 1]] : COLS;
    // Where the line will jump the blocks start wide too: there is always work before it does.
    const fresh = i === 0 || wall > before || i === decoyAt;
    if (fresh) shapes = FLAT;
    const popup = i === popAt || i === popSide ? { row: Math.floor(rand() * 4), at: 0.9 } : null;
    const hits = hitsNeeded(shapes, wall) + (popup ? POPUP_HITS : 0);
    // A cat only sits where there is something to hit, so it is in the way.
    const busy = ROWS.map((_, row) => row).filter((row) => shapes[row] !== exactShape(row, wall));
    // A surprise costs a moment of looking, so it brings a little time of its own.
    const surprise = (popup ? 0.6 : 0) + (i === decoyAt ? 0.8 : 0);
    const time = (speed.look + speed.hit * hits + surprise) * pace;
    const from = catIsNew ? 0.2 : 0.5 + rand() * 0.5;
    shapes = ROWS.map((_, row) => exactShape(row, wall));
    return {
      kind,
      wall,
      time,
      fresh,
      popup,
      cat: i === catAt ? { row: pick(rand, busy), from, to: from + 1.5 } : null,
      // Early enough that a quick hand sees it too, and at once where it is new.
      decoy: i === decoyAt ? { wall: 8, until: level === FIRST.flip ? 0.4 : time * 0.24 } : null,
    };
  });
}

function enterScreen(state: FitState, index: number): FitState {
  const screen = state.screens[index];
  const turn = index > 0 && screen.fresh;
  return {
    ...state,
    phase: "run",
    index,
    t: -INTRO_S,
    since: 0,
    slam: false,
    waits: state.level <= CALM_LEVELS,
    stop: 0,
    shapes: screen.fresh ? FLAT : index > 0 ? squeezed(state.shapes, state.screens[index - 1].wall) : state.shapes,
    popHits: 0,
    catLeaves: screen.cat?.to ?? 0,
    fits: null,
    events: [{ kind: "screen", turn }],
  };
}

export function newRound(level: number, rand: () => number, slow: boolean, tempo = 0): FitState {
  return {
    phase: "ready",
    level,
    tempo,
    slow,
    screens: makeScreens(level, rand, tempo),
    index: 0,
    t: -INTRO_S,
    since: 0,
    slam: false,
    waits: false,
    stop: 0,
    shapes: FLAT,
    row: 0,
    hearts: HEARTS,
    chain: 0,
    exact: 0,
    overhits: 0,
    hits: 0,
    spare: 0,
    score: 0,
    popHits: 0,
    catLeaves: 0,
    fits: null,
    result: null,
    events: [],
  };
}

export const start = (state: FitState): FitState => (state.phase === "ready" ? enterScreen(state, 0) : state);

export const screenOf = (state: FitState): Screen => state.screens[state.index];

/** Where the line stands now. */
export function lineOf(state: FitState): number {
  const { wall, decoy } = screenOf(state);
  return decoy && state.phase === "run" && state.t < decoy.until ? decoy.wall : wall;
}

/** Where the wall stands now, in columns. */
export function wallAt(state: FitState): number {
  const line = lineOf(state);
  if (state.phase === "ready") return WALL_START;
  if (state.phase !== "run") return line;
  const p = clamp(state.t / screenOf(state).time, 0, 1);
  const at = WALL_START + (line - WALL_START) * p;
  return state.slam ? at + (line - at) * clamp(state.since / SLAM_S, 0, 1) ** 2 : at;
}

export const timeLeft = (state: FitState): number => screenOf(state).time - Math.max(0, state.t);

export function popupOn(state: FitState): boolean {
  const { popup } = screenOf(state);
  return state.phase === "run" && popup !== null && state.t >= popup.at && state.popHits < POPUP_HITS;
}

export const popupCovers = (state: FitState, row: number): boolean => {
  const top = screenOf(state).popup?.row ?? -9;
  return popupOn(state) && (row === top || row === top + 1);
};

export function catOn(state: FitState): number | null {
  const { cat } = screenOf(state);
  return state.phase === "run" && cat && state.t >= cat.from && state.t < state.catLeaves ? cat.row : null;
}

export function moveRow(state: FitState, by: -1 | 1): FitState {
  if (state.phase === "result") return state;
  return { ...state, row: (state.row + by + ROW_COUNT) % ROW_COUNT };
}

/** One hammer blow on a row. */
export function hit(before: FitState, row: number): FitState {
  const state = before.phase === "ready" ? start(before) : before;
  if (state.phase !== "run" || state.slam) return state.row === row ? state : { ...state, row };
  const events: FitEvent[] = before.phase === "ready" ? [...state.events] : [];
  const next = { ...state, row, events, waits: false };
  if (popupCovers(state, row)) {
    next.popHits += 1;
    const top = screenOf(state).popup!.row;
    events.push({ kind: next.popHits >= POPUP_HITS ? "popOff" : "popHit", row: top });
    return settle(next);
  }
  if (catOn(state) === row) {
    // Nobody hits a cat here. It takes its time after that, once.
    next.catLeaves = Math.min(state.catLeaves + 0.3, screenOf(state).cat!.to + 0.6);
    events.push({ kind: "cat", row });
    return next;
  }
  const { widths } = ROWS[row];
  const shape = (state.shapes[row] + 1) % widths.length;
  const line = lineOf(state);
  const fit = fitOf(row, shape, line);
  next.shapes = state.shapes.map((s, i) => (i === row ? shape : s));
  next.hits += 1;
  next.stop = HIT_STOP_S;
  // Hitting what already fitted is the one mistake.
  if (fitOf(row, state.shapes[row], line) !== "over") {
    next.overhits += 1;
    next.chain = 0;
  }
  const fits = next.shapes.filter((s, i) => fitOf(i, s, line) === "exact").length;
  events.push({
    kind: "hit",
    row,
    from: widths[state.shapes[row]],
    to: widths[shape],
    fit,
    close: fit === "exact" && timeLeft(state) < CLOSE_S,
    fits,
  });
  return settle(next);
}

/** Everything fits: the wall need not wait. */
function settle(state: FitState): FitState {
  const line = lineOf(state);
  if (popupOn(state) || state.shapes.some((s, i) => fitOf(i, s, line) !== "exact")) return state;
  // Finished before the line jumps: it never does.
  const { screens, index } = state;
  const kept = { ...screens[index], wall: line, decoy: null };
  return {
    ...state,
    screens: screens.map((s, i) => (i === index ? kept : s)),
    slam: true,
    since: 0,
    events: [...state.events, { kind: "slam" }],
  };
}

const worth = (state: FitState, points: number): number => Math.round(points * (1 + (state.level - 1) * 0.25));

function land(state: FitState): FitState {
  const { wall, time } = screenOf(state);
  const fits = state.shapes.map((shape, row) => fitOf(row, shape, wall));
  let { chain, score } = state;
  for (const fit of fits) {
    chain = fit === "exact" ? chain + 1 : 0;
    if (fit === "exact") score += worth(state, 40 + 10 * Math.min(chain, 10));
  }
  const clean = fits.every((f) => f === "exact");
  if (clean) score += worth(state, 100);
  /** For the time the page was ready before the wall. */
  const bonus = state.slam ? worth(state, Math.round((300 * timeLeft(state)) / time)) : 0;
  score += bonus;
  const hearts = Math.max(0, state.hearts - fits.filter((f) => f === "over").length);
  const lost = hearts === 0;
  return {
    ...state,
    phase: "land",
    since: 0,
    fits,
    chain,
    score,
    hearts,
    spare: state.spare + (state.slam && !state.slow ? timeLeft(state) / time : 0),
    exact: state.exact + fits.filter((f) => f === "exact").length,
    events: [...state.events, { kind: "land", fits, clean, lost, bonus }],
  };
}

function finish(state: FitState): FitState {
  const won = state.hearts > 0;
  const perfect = won && state.exact === ROW_COUNT * state.screens.length;
  const crushed = ROWS.filter((_, i) => state.fits?.[i] === "over").map(({ id }) => id);
  const hint = perfect ? "perfect" : won ? "clean" : state.hits === 0 ? "start" : state.overhits >= 3 ? "watch" : state.slow ? "fast" : "slow";
  return {
    ...state,
    phase: "result",
    score: state.score + (perfect ? worth(state, 500) : 0),
    result: { won, perfect, crushed, hint },
    events: [{ kind: "end", won }],
  };
}

export function tick(state: FitState, dt: number): FitState {
  if (state.phase === "ready" || state.phase === "result" || dt <= 0) return state;
  if (state.phase === "land") {
    const since = state.since + dt;
    if (since < (state.hearts === 0 ? LOSE_S : state.level <= CALM_LEVELS ? CALM_LAND_S : LAND_S)) return { ...state, since };
    if (state.hearts === 0 || state.index === state.screens.length - 1) return finish(state);
    return enterScreen(state, state.index + 1);
  }
  if (state.slam) {
    const since = state.since + dt;
    return since < SLAM_S ? { ...state, since } : land({ ...state, events: [] });
  }
  if (state.waits) return state;
  const held = Math.min(state.stop, dt);
  const t = state.t + (dt - held) * (state.slow ? SLOW_RATE : 1);
  const { time, popup, cat, decoy } = screenOf(state);
  const passed = (at: number) => state.t < at && t >= at;
  const events: FitEvent[] = [];
  if (popup && passed(popup.at)) events.push({ kind: "popIn", row: popup.row });
  if (cat && passed(cat.from)) events.push({ kind: "catIn" });
  if (decoy && passed(decoy.until)) events.push({ kind: "flip" });
  const next = { ...state, t, stop: state.stop - held, events: events.length > 0 ? events : state.events };
  const sits = catOn(next);
  const line = lineOf(next);
  if (sits !== null && !popupOn(next) && next.shapes.every((s, row) => row === sits || fitOf(row, s, line) === "exact")) {
    next.catLeaves = Math.min(next.catLeaves, t + CAT_UP_S);
  }
  return t >= time ? land({ ...next, t: time, events }) : next;
}

/**
 * A win goes one level up, so nothing new is ever jumped over; a loss starts the whole run again
 * (Owner, 2026-12-25: "ทุกเกมถ้าพลาดให้แก้ไขตั้งแต่ต้น ไม่ใช่แก้เฉพาะจุดที่พลาด").
 */
export const nextLevel = (state: FitState): number => (state.result?.won ? state.level + 1 : 1);

/** Won with every heart and most of the time left: the walls follow this hand from now on. The first round, with its lesson, says nothing of the hand. */
export const wonWithEase = (state: FitState): boolean =>
  state.result?.won === true && state.level > 1 && !state.slow && state.hearts === HEARTS && state.spare / state.screens.length > EASE;

export const nextTempo = (state: FitState): number =>
  state.result?.won ? state.tempo + (wonWithEase(state) ? TEMPO_STEP : 0) : Math.max(0, state.tempo - TEMPO_STEP);
