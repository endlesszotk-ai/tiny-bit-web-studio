/**
 * The library's mini-game: take a small food shop's orders by hand, one step
 * at a time, until there are too many; then switch on the ordering system and
 * look after only what needs a person. Pure; all dice come in as `rand`.
 *
 * Owner, 2026-12-25: the old game "งงทั้งคอนเซ็ป วิธีเล่น". So the clock waits
 * until the first two orders are done, one act a step, shown on the thing itself.
 */
import { clamp } from "../kit.ts";

/** Pictures of food: noodles, rice with egg, iced tea, chicken, ice cream, fish. */
export const DISHES = ["noodles", "rice", "tea", "chicken", "icecream", "fish"] as const;
export type Dish = (typeof DISHES)[number];

export const PLACES = 3;
/** Pictures on a slip. */
export const ITEMS = 2;
/** People who may give up once the system is on. */
export const HEARTS = 3;

/**
 * One place at the counter:
 * empty → come → call (waits for "รับ") → write → check (waits) → send → cook
 * → ready (waits for the bell) → happy; a wrong slip goes check → back → check at once; leave when patience ends.
 */
export type Step = "empty" | "come" | "call" | "write" | "check" | "send" | "cook" | "ready" | "back" | "happy" | "leave";

export interface Place {
  step: Step;
  /** Seconds in this step. */
  at: number;
  /** Picks the customer's looks. */
  who: number;
  want: readonly Dish[];
  slip: readonly Dish[];
  /** Patience left, 1..0. */
  mood: number;
  /** With the system on: this customer changed their mind, so a person must look. */
  asks: boolean;
  /** Will change it once more after the first mend. */
  fickle: boolean;
  /** The customer has sent the slip back: the wrong picture blinks. */
  returned: boolean;
  /** Pictures the player has made sure of: mended, or touched although they were right. */
  fine: readonly boolean[];
}

/**
 * guide: two orders without a clock · rush: by hand against the clock · over: too many, the lever waits
 * · switch: the system shows itself · ask: the first change of mind, everything waits · flow · result
 */
export type Phase = "guide" | "rush" | "over" | "switch" | "ask" | "flow" | "result";

export interface Cursor {
  place: number;
  /** A picture, or -1 for the step's one act (customer, kitchen, bell). */
  item: number;
}

export interface Count {
  served: number;
  seconds: number;
}

/** What happened, counted up; sounds and the picture listen to the changes. */
export interface Tally {
  received: number;
  fixed: number;
  sent: number;
  served: number;
  /** Slips the customer sent back because they were wrong. */
  back: number;
  gone: number;
  /** A right picture was touched. */
  fine: number;
  asks: number;
}

export interface OrdersState {
  phase: Phase;
  /** Seconds in this phase. */
  at: number;
  day: number;
  slow: boolean;
  places: readonly Place[];
  /** By hand it grows; with the system it only gets shorter, and the day ends with it. */
  queue: number;
  /** The crowd stands still until the first press. */
  waiting: boolean;
  nextIn: number;
  /** Until the next person in the queue orders alone, and until the next change of mind. */
  selfIn: number;
  askIn: number;
  /** Who changed their mind last, and which picture: the next one is mostly elsewhere. */
  lastAsk: Cursor;
  /** Changes of mind today. */
  asked: number;
  /** Orders begun; the first two are the guide's. */
  taken: number;
  /** Wrong slips, or right ones, in a row. */
  sameSlips: number;
  hand: Count;
  system: Count;
  /** People served on the days already won, today's not included. */
  banked: number;
  hearts: number;
  /** Changes mended in a row without touching a right picture. */
  streak: number;
  cursor: Cursor;
  /** Seconds since the last press, for the pointing hand. */
  idle: number;
  /** The player asked where to look. */
  hint: boolean;
  tally: Tally;
  verdict: "win" | "lose" | null;
}

// ------------------------------------------------------------------ numbers

/** How long each step takes that nobody has to do. */
const TAKES = {
  hand: { come: 0.45, write: 0.45, send: 0.35, cook: 2, back: 0.8, happy: 0.7, leave: 0.7, empty: 0.3 },
  system: { come: 0.3, call: 0.15, write: 0.2, check: 0.3, send: 0.25, cook: 0.6, ready: 0.2, back: 0.5, happy: 0.45, leave: 0.6, empty: 0.12 },
} as const;
/** The guide's kitchen is quick: nothing else is to be done meanwhile. */
const GUIDE_COOK = 1.3;

/** Seconds a customer waits for a hand. */
const HAND_PATIENCE = 10;
/** The queue that makes hands give up, and the least and most time until then. */
export const TOO_MANY = 15;
const RUSH_LEAST = 24;
export const RUSH_MOST = 38;
/** The third place opens a little later. */
const THIRD_PLACE = 7;

export const SWITCH_SECONDS = 2.8;
/** Idle seconds before the hand points, after the guide. */
export const IDLE_HINT = 2.5;

export interface DayPlan {
  /** The coach party: everybody the day has to serve, besides those already at the counter. */
  crowd: number;
  selfEvery: number;
  askEvery: number;
  patience: number;
}

/** What a change of mind brings, by day: from day 2 every third changes both pictures, from day 3 every third comes twice. */
const changesBoth = (day: number, asked: number) => day >= 2 && asked % 3 === 1;
const changesAgain = (day: number, asked: number) => day >= 3 && asked % 3 === 2;

export function dayPlan(day: number): DayPlan {
  const d = day - 1;
  return {
    crowd: 40 + Math.min(d, 6) * 4,
    selfEvery: 0.95,
    askEvery: Math.max(0.45, 0.85 * 0.88 ** d),
    patience: Math.max(2.6, 6 * 0.88 ** d),
  };
}

const slowly = (s: Pick<OrdersState, "slow">, seconds: number) => (s.slow ? seconds * 1.7 : seconds);

/** Seconds between two arrivals by hand: from calm to a crowd. */
export function arrivalGap(at: number): number {
  return Math.max(0.5, 3 - at * 0.09);
}

// ------------------------------------------------------------------ dealing

const pick = <T>(list: readonly T[], rand: () => number): T => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

function twoDishes(rand: () => number): Dish[] {
  const first = pick(DISHES, rand);
  return [first, pick(DISHES.filter((d) => d !== first), rand)];
}

/** The same order with the pictures at `wrong` swapped for food that is not in it. */
function spoil(order: readonly Dish[], wrong: readonly number[], rand: () => number): Dish[] {
  const out = [...order];
  for (const i of wrong) out[i] = pick(DISHES.filter((d) => !order.includes(d) && !out.includes(d)), rand);
  return out;
}

export const EMPTY: Place = { step: "empty", at: 0, who: 0, want: [], slip: [], mood: 1, asks: false, fickle: false, returned: false, fine: [false, false] };

/** A new customer walks in with an order; by hand the slip is sometimes written wrong. */
function arrive(s: OrdersState, rand: () => number, by: "hand" | "system"): { place: Place; sameSlips: number } {
  const last = s.places.map((p) => p.who);
  let who = Math.floor(rand() * 8);
  while (last.includes(who)) who = (who + 1) % 8;
  if (by === "system") {
    const want = twoDishes(rand);
    return { place: { ...EMPTY, step: "come", who, want, slip: want }, sameSlips: 0 };
  }
  // The first slip is wrong, the second right: both cases are met before the clock.
  if (s.taken < 2) {
    const want: Dish[] = s.taken === 0 ? ["noodles", "tea"] : ["chicken", "icecream"];
    return { place: { ...EMPTY, step: "come", who: s.taken, want, slip: s.taken === 0 ? ["rice", "tea"] : want }, sameSlips: 0 };
  }
  const want = twoDishes(rand);
  const wrong = s.sameSlips >= 2 ? false : s.sameSlips <= -2 ? true : rand() < 0.55;
  const slip = wrong ? spoil(want, [rand() < 0.5 ? 0 : 1], rand) : want;
  const sameSlips = wrong ? Math.max(1, s.sameSlips + 1) : Math.min(-1, s.sameSlips - 1);
  return { place: { ...EMPTY, step: "come", who, want, slip }, sameSlips };
}

const NO_TALLY: Tally = { received: 0, fixed: 0, sent: 0, served: 0, back: 0, gone: 0, fine: 0, asks: 0 };

/** `seen`: Jai has shown this visitor the first orders, so it starts with the crowd. */
export function newGame(rand: () => number, slow: boolean, seen = false): OrdersState {
  const s: OrdersState = {
    phase: "guide",
    at: 0,
    day: 1,
    slow,
    places: Array.from({ length: PLACES }, () => EMPTY),
    queue: 0,
    waiting: false,
    nextIn: 0,
    selfIn: 0,
    askIn: 0,
    lastAsk: { place: -1, item: 1 },
    asked: 0,
    taken: 0,
    sameSlips: 0,
    hand: { served: 0, seconds: 0 },
    system: { served: 0, seconds: 0 },
    banked: 0,
    hearts: HEARTS,
    streak: 0,
    cursor: { place: 1, item: -1 },
    idle: 0,
    hint: false,
    tally: NO_TALLY,
    verdict: null,
  };
  if (seen) return startRush({ ...s, taken: 2 });
  // The first customer already stands there: the first screen is the game.
  const { place } = arrive(s, rand, "hand");
  return { ...s, taken: 1, places: s.places.map((p, i) => (i === 1 ? { ...place, step: "call" as const } : p)) };
}

function startRush(s: OrdersState): OrdersState {
  return { ...s, phase: "rush", at: 0, idle: 0, hint: false, waiting: true, queue: 2, nextIn: 2.5 };
}

/** "ข้ามสอน": straight to the crowd. */
export function skipGuide(s: OrdersState): OrdersState {
  return s.phase === "guide" ? startRush({ ...s, taken: 2, places: s.places.map(() => EMPTY) }) : s;
}

/** The system is on: the same crowd, nothing lost, and everybody calm again. */
function openDay(s: OrdersState, phase: "switch" | "flow"): OrdersState {
  const plan = dayPlan(s.day);
  return {
    ...s,
    phase,
    at: 0,
    idle: 0,
    hint: false,
    queue: phase === "switch" ? s.queue : plan.crowd,
    selfIn: phase === "switch" ? 1.2 : 0.5,
    askIn: phase === "switch" ? SWITCH_SECONDS : 0.3,
    asked: 0,
    system: { served: 0, seconds: 0 },
    hearts: HEARTS,
    streak: 0,
    verdict: null,
    places: s.places.map((p) =>
      p.step === "empty" || p.step === "leave" || p.step === "happy" ? { ...EMPTY } : { ...p, slip: p.want, mood: 1, asks: false, returned: false, fine: [false, false] },
    ),
  };
}

// ------------------------------------------------------------------ reading

/** Does this place wait for the player? */
export function waits(s: OrdersState, i: number): boolean {
  const { step, asks } = s.places[i];
  if (s.phase === "guide" || s.phase === "rush") return step === "call" || step === "check" || step === "back" || step === "ready";
  if (s.phase === "ask" || s.phase === "flow") return step === "check" && asks;
  return false;
}

export const wrongItems = (p: Place): number[] => p.want.flatMap((dish, i) => (p.slip[i] !== dish ? [i] : []));

/** Everybody served in this run, today's included. */
export const totalOf = (s: OrdersState) => s.hand.served + s.banked + s.system.served;

export const perMinute = ({ served, seconds }: Count) => Math.round((served * 60) / Math.max(1, seconds));

/** Where the hand points: always in the guide and at the first change of mind, later only when nothing is pressed. */
export function handAt(s: OrdersState): Cursor | null {
  if (s.phase === "over") return s.at > LEVER_COMES ? { place: 1, item: -1 } : null;
  const place = [...s.places.keys()].filter((i) => waits(s, i)).sort((a, b) => s.places[a].mood - s.places[b].mood)[0];
  if (place === undefined) return null;
  const p = s.places[place];
  const wrong = wrongItems(p);
  const guided = (s.phase === "guide" && s.taken === 1) || s.phase === "ask";
  // Let them look for it first; then show.
  if (p.step === "check" && wrong.length > 0) return s.hint || (guided && s.idle > 4) || s.idle > IDLE_HINT * 2 ? { place, item: wrong[0] } : null;
  return s.hint || guided || s.idle > IDLE_HINT ? { place, item: -1 } : null;
}

/** The place the big button serves: food first, then slips, then orders, the most impatient first. */
function bestPlace(s: OrdersState): number | null {
  const rank = { ready: 0, back: 1, check: 1, call: 2 } as Partial<Record<Step, number>>;
  const waiting = [...s.places.keys()].filter((i) => waits(s, i));
  waiting.sort((a, b) => (rank[s.places[a].step] ?? 9) - (rank[s.places[b].step] ?? 9) || s.places[a].mood - s.places[b].mood);
  return waiting[0] ?? null;
}

/** The cursor stays where the player has something to do. */
function follow(s: OrdersState): OrdersState {
  const { place, item } = s.cursor;
  if (waits(s, place)) return item >= 0 && s.places[place].step !== "check" && s.places[place].step !== "back" ? { ...s, cursor: { place, item: -1 } } : s;
  const next = bestPlace(s);
  return next === null ? s : { ...s, cursor: { place: next, item: -1 } };
}

// ------------------------------------------------------------------ the player

const setPlace = (s: OrdersState, i: number, change: Partial<Place>): OrdersState => ({
  ...s,
  places: s.places.map((p, at) => (at === i ? { ...p, ...change } : p)),
});
const count = (s: OrdersState, what: keyof Tally): OrdersState => ({ ...s, tally: { ...s.tally, [what]: s.tally[what] + 1 } });
const touched = (s: OrdersState): OrdersState => ({ ...s, idle: 0, hint: false, waiting: false });

/** The player presses a place: one of its pictures, or (`item` -1) the place itself. */
export function press(s: OrdersState, place: number, item: number, rand: () => number): OrdersState {
  if (!waits(s, place)) return s;
  const p = s.places[place];
  const byHand = s.phase === "guide" || s.phase === "rush";
  const at = setPlace({ ...s, cursor: { place, item } }, place, p.step === "back" && item >= 0 ? { step: "check", at: 0 } : {});
  if (p.step === "call") return follow(touched(count(setPlace({ ...at, cursor: { place, item: -1 } }, place, { step: "write", at: 0 }), "received")));
  if (p.step === "ready") return follow(touched(serve(setPlace({ ...at, cursor: { place, item: -1 } }, place, { step: "happy", at: 0 }))));
  if (item >= 0) {
    if (p.slip[item] === p.want[item]) {
      // Not wrong, only a look too short: a tick on the picture says so.
      const hurt = s.phase === "flow" ? 0.12 : 0;
      return { ...touched(count(setPlace(at, place, { fine: p.fine.map((f, i) => f || i === item), mood: Math.max(0.05, p.mood - hurt) }), "fine")), streak: 0 };
    }
    const fixed = count(setPlace(at, place, { slip: p.slip.map((d, i) => (i === item ? p.want[i] : d)), fine: p.fine.map((f, i) => f || i === item), returned: false }), "fixed");
    if (byHand) return touched({ ...fixed, cursor: { place, item: -1 } });
    if (wrongItems(fixed.places[place]).length > 0) return touched(fixed);
    const streak = s.streak + 1;
    if (p.fickle) {
      // "Or rather..."
      const want = spoil(p.want, [item], rand);
      return touched({ ...count(setPlace(fixed, place, { want, fickle: false, at: 0, mood: Math.max(p.mood, 0.6), fine: [false, false] }), "asks"), streak });
    }
    // The system takes it from here.
    const done = touched({ ...setPlace(fixed, place, { asks: false, step: "send", at: 0 }), streak });
    // After the first one a coach party arrives: now it shows what a system is for.
    return follow(s.phase === "ask" ? { ...done, phase: "flow", at: 0, askIn: 0.6, queue: dayPlan(s.day).crowd } : done);
  }
  // Its lamp or its customer: point at the picture instead.
  if (!byHand) return askHint(s);
  // In the very first order, and once the customer has sent it back, a wrong slip is not sent.
  if ((s.phase === "guide" || p.returned) && wrongItems(p).length > 0) return askHint(s);
  // The customer sees a wrong slip go and calls it back at once.
  if (wrongItems(p).length > 0) return touched(count(setPlace(at, place, { step: "back", at: 0, returned: true, fine: [false, false], mood: Math.max(0.3, p.mood - 0.15) }), "back"));
  return follow(touched(count(setPlace(at, place, { step: "send", at: 0 }), "sent")));
}

function serve(s: OrdersState): OrdersState {
  const side = s.phase === "guide" || s.phase === "rush" ? "hand" : "system";
  return count({ ...s, [side]: { ...s[side], served: s[side].served + 1 } }, "served");
}

/** "ขอคำใบ้": the hand points at the thing to touch. */
export function askHint(s: OrdersState): OrdersState {
  return s.places.some((_, i) => waits(s, i)) ? { ...s, hint: true, idle: 0 } : s;
}

export function pressCursor(s: OrdersState, rand: () => number): OrdersState {
  return press(s, s.cursor.place, s.cursor.item, rand);
}

/** Arrows: between the pictures of a slip, down to the kitchen, over to the next place that waits. */
export function moveCursor(s: OrdersState, dir: "up" | "down" | "left" | "right"): OrdersState {
  const { place, item } = s.cursor;
  const p = s.places[place];
  const pictures = waits(s, place) && (p.step === "check" || p.step === "back");
  if (dir === "down") return pictures && item >= 0 ? { ...s, cursor: { place, item: -1 } } : s;
  if (dir === "up") return pictures && item < 0 ? { ...s, cursor: { place, item: 0 } } : s;
  const by = dir === "left" ? -1 : 1;
  // Where only a picture can be the answer, the arrows go to the pictures at once.
  if (pictures && item < 0 && wrongItems(p).length > 0 && (p.asks || p.returned || s.phase === "guide")) return { ...s, cursor: { place, item: by > 0 ? 1 : 0 } };
  if (pictures && item >= 0 && item + by >= 0 && item + by < ITEMS) return { ...s, cursor: { place, item: item + by } };
  for (let i = place + by; i >= 0 && i < PLACES; i += by) {
    if (!waits(s, i)) continue;
    const entered = s.places[i].step === "check" && item >= 0;
    return { ...s, cursor: { place: i, item: entered ? (by > 0 ? 0 : ITEMS - 1) : -1 } };
  }
  return s;
}

/** Seconds the switch takes to come down on its rope; until then a tap still meant a customer. */
export const LEVER_COMES = 0.45;
/** The lever. */
export function switchOn(s: OrdersState): OrdersState {
  return s.phase === "over" && s.at >= LEVER_COMES ? openDay(s, "switch") : s;
}

/**
 * From the result: the next day; after a loss everything from the first order on
 * (Owner, 2026-12-25: "ทุกเกมถ้าพลาดให้แก้ไขตั้งแต่ต้น ไม่ใช่แก้เฉพาะจุดที่พลาด").
 */
export function goOn(s: OrdersState, rand: () => number): OrdersState {
  if (s.phase !== "result") return s;
  if (s.verdict === "lose") return newGame(rand, s.slow, true);
  const next = { ...s, banked: s.banked + s.system.served, day: s.day + 1 };
  return follow(openDay({ ...next, places: s.places.map(() => EMPTY) }, "flow"));
}

// ------------------------------------------------------------------ time

export function tick(s: OrdersState, dt: number, rand: () => number): OrdersState {
  if (s.phase === "result") return s;
  const systemOn = s.phase === "switch" || s.phase === "ask" || s.phase === "flow";
  let next: OrdersState = { ...s, at: s.at + dt, idle: s.idle + dt };
  if (s.phase === "over") return next;

  const plan = dayPlan(s.day);
  for (let i = 0; i < PLACES; i += 1) next = tickPlace(next, i, dt, rand, systemOn);

  if (next.phase === "guide") {
    // The second order done: now the clock may start.
    if (next.hand.served === 2 && next.places.every((p) => p.step === "empty")) next = startRush(next);
  } else if (next.phase === "rush") {
    // The first press starts the clock.
    if (next.waiting) return follow({ ...next, at: 0 });
    next = { ...next, hand: { ...next.hand, seconds: next.hand.seconds + dt }, nextIn: next.nextIn - dt };
    if (next.nextIn <= 0) next = { ...next, queue: next.queue + 1, nextIn: slowly(next, arrivalGap(next.at)) };
    if ((next.queue >= TOO_MANY && next.at >= RUSH_LEAST) || next.at >= slowly(next, RUSH_MOST)) next = { ...next, phase: "over", at: 0, hint: false, queue: Math.max(TOO_MANY, next.queue) };
  } else if (next.phase !== "ask") {
    next = { ...next, system: { ...next.system, seconds: next.system.seconds + dt }, selfIn: next.selfIn - dt, askIn: next.askIn - dt };
    // People order from where they stand; the last ones are left to the counter.
    if (next.selfIn <= 0 && next.queue > PLACES) next = serve({ ...next, queue: next.queue - 1, selfIn: slowly(next, plan.selfEvery) });
    if (next.phase === "switch" && next.at >= SWITCH_SECONDS && next.places.some((p) => p.asks && p.step === "check")) next = { ...next, phase: "ask", at: 0, idle: 0, hint: false };
    if (next.phase === "flow" && next.hearts <= 0) return { ...next, phase: "result", at: 0, verdict: "lose" };
    if (next.phase === "flow" && next.queue === 0 && next.places.every((p) => p.step === "empty")) return { ...next, phase: "result", at: 0, verdict: "win" };
  }
  return follow(next);
}

function tickPlace(s: OrdersState, i: number, dt: number, rand: () => number, systemOn: boolean): OrdersState {
  const p = s.places[i];
  // While the first change of mind waits, nobody else moves on.
  if (s.phase === "ask" && !p.asks) return s;
  const at = p.at + dt;
  const go = (step: Step, more: Partial<Place> = {}) => setPlace(s, i, { step, at: 0, ...more });
  const stay = setPlace(s, i, { at });
  const takes: Partial<Record<Step, number>> = systemOn ? TAKES.system : TAKES.hand;
  const done = at >= (takes[p.step] ?? Infinity);

  // Patience: by hand while anything is still to do, with the system only while it asks.
  const tired = (s.phase === "rush" && !s.waiting && (p.step === "call" || p.step === "check" || p.step === "ready")) || (s.phase === "flow" && p.step === "check" && p.asks);
  if (tired) {
    const mood = p.mood - dt / slowly(s, systemOn ? dayPlan(s.day).patience : HAND_PATIENCE);
    if (mood <= 0) {
      const left = count(go("leave", { mood: 0, asks: false }), "gone");
      return systemOn ? { ...left, hearts: s.hearts - 1, streak: 0 } : left;
    }
    return setPlace(s, i, { at, mood });
  }

  switch (p.step) {
    case "empty": {
      if (!done) return stay;
      if (s.phase === "guide") {
        if (i !== 1 || s.taken >= 2 || s.hand.served < s.taken) return stay;
      } else if (s.queue <= 0 || (s.phase === "rush" && i === 2 && s.at < THIRD_PLACE)) return stay;
      const { place, sameSlips } = arrive(s, rand, systemOn ? "system" : "hand");
      return { ...setPlace(s, i, place), sameSlips, taken: s.taken + 1, queue: s.phase === "guide" ? 0 : s.queue - 1 };
    }
    case "come":
      return done ? go("call") : stay;
    case "call":
      return done ? go("write") : stay;
    case "write": {
      if (!done) return stay;
      if (!systemOn || s.askIn > 0) return go("check");
      // Changes of mind come at a steady beat, never more than one place at a time in the show.
      if (s.phase === "switch" && s.places.some((q) => q.asks)) return go("check");
      // Mostly not where the last one was, so the eyes keep moving.
      if (s.lastAsk.place === i && rand() < 0.5) return go("check");
      const item = rand() < 0.65 ? 1 - s.lastAsk.item : s.lastAsk.item;
      const want = spoil(p.want, changesBoth(s.day, s.asked) ? [0, 1] : [item], rand);
      const asking = count(go("check", { want, asks: true, fickle: changesAgain(s.day, s.asked) }), "asks");
      return { ...asking, asked: s.asked + 1, lastAsk: { place: i, item }, askIn: slowly(s, dayPlan(s.day).askEvery * (0.8 + rand() * 0.4)) };
    }
    case "check":
      return done && !p.asks ? go("send") : stay;
    case "send":
      return done ? go("cook") : stay;
    case "cook":
      return done || (s.phase === "guide" && at >= GUIDE_COOK) ? go("ready") : stay;
    case "ready":
      return done && systemOn ? serve(go("happy")) : stay;
    case "back":
      return done ? go("check") : stay;
    case "happy":
    case "leave":
      return done ? go("empty") : stay;
  }
}

/** Patience as the picture shows it: 0 calm, 1 restless, 2 about to leave. */
export const moodOf = (p: Place) => (p.mood > 0.6 ? 0 : p.mood > 0.3 ? 1 : 2);

/** The step the strip lights up: what the big button does now. */
export function stepShown(s: OrdersState): 0 | 1 | 2 | 3 | null {
  if (s.phase !== "guide" && s.phase !== "ask") return null;
  const p = s.places.find((q) => q.step !== "empty");
  if (!p) return null;
  if (p.step === "come" || p.step === "call" || p.step === "write") return 0;
  if (p.step === "check") return s.phase === "ask" || wrongItems(p).length > 0 ? 1 : 2;
  return p.step === "send" || p.step === "cook" ? 2 : 3;
}

export const moodShare = (p: Place) => clamp(p.mood, 0, 1);
