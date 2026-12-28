/**
 * The state machine of the coffee shop's espresso mini-game ("เพอร์เฟ็คช็อต").
 * Owner, 2026-12-24: "โดยโจทย์บังคับให้กดสกัดช็อต ... กดหยุดที่ 38 แล้วน้ำกาแฟจะไหลไป 40 พอดี
 * และเวลาที่ได้ต้องอยู่ในช่วง 23-28 วินาที" and "เรื่องเวลาช็อตกาแฟผมอยากให้ปัดเศษเป็นวินาทีเต็ม".
 * Pure (no React, no DOM); every function returns a new state, or the same one if nothing changed.
 */
export const DOSE_G = 18;
export const TARGET_G = 40;
export const STOP_G = 38;
export const DRIP_G = 2;
export const TIME_MIN = 23;
export const TIME_MAX = 28;
export const YIELD_MIN = 39;
export const YIELD_MAX = 41;
export const OVERFLOW_G = 60;
/** A lower grind number is finer, so the shot runs slower. */
export const GRIND_MIN = 1;
export const GRIND_MAX = 20;
/** Shot seconds per real second: until the first drop, while the cup fills, and close to the stop. */
export const SHOT_CLOCK = { dry: 5, fill: 3.5, close: 2 } as const;
/** From this many grams the shot runs at its close pace and the picture moves in. */
export const CLOSE_G = 28;
/** A shot this long (shot seconds) without STOP_G in the cup is over by itself: the grind is far too fine. */
export const CHOKED_SECONDS = 36;
/** Speed of the gauges in slow mode, and of the shot. */
export const SLOW = 0.6;
export const SLOW_SHOT = 0.5;
/** Real seconds the result of a step is shown, with input ignored: a good one is quick, a fault can be read. */
export const SETTLE_GOOD = 0.5;
export const SETTLE_BAD = 0.9;
export const DRIP_SECONDS = 1.2;
/** Real seconds before stop is accepted, so a double tap does not end the shot. */
export const SHOT_LOCKOUT = 0.5;

export type Roast = "light" | "medium" | "dark";
/** Where the right grind of a roast can lie: dense light beans need a finer grind, brittle dark ones a coarser. */
export const ROAST_GRINDS: Readonly<Record<Roast, readonly [number, number]>> = {
  light: [3, 9],
  medium: [7, 13],
  dark: [11, 17],
};
const ROASTS: readonly Roast[] = ["light", "medium", "dark"];

/** Which part of its roast's range the beans lie in; one grind serves every sweet spot of a part. */
export type Lean = "fine" | "middle" | "coarse";
export function grindLean(roast: Roast, sweet: number): Lean {
  const [from, to] = ROAST_GRINDS[roast];
  return sweet <= from + 1 ? "fine" : sweet >= to - 1 ? "coarse" : "middle";
}

/** Degrees turned by the leveller: its speed, the good range and where it ends by itself. */
export const LEVEL_SPEED = 200;
export const LEVEL_ZONE = [330, 410] as const;
export const LEVEL_MAX = 540;
export const TAMP_PERIOD = 2;
export const TAMP_ZONE = [0.6, 0.8] as const;
export const LOCK_PERIOD = 2.6;
export const LOCK_ZONE = 0.25;
export const LOCK_NEAR = 0.45;

export type Fault = "spread" | "level" | "tamp" | "lock";
/** 0 is good, 1 is worst. */
export type Faults = Record<Fault, number>;
export const FAULT_WEIGHT: Readonly<Faults> = { spread: 0.28, level: 0.15, tamp: 0.3, lock: 0.3 };
const FAULTS: readonly Fault[] = ["spread", "level", "tamp", "lock"];

/** "Far": one click will not be enough. */
export type Hint = "perfect" | "yieldLow" | "yieldHigh" | Fault | "coarse" | "fine" | "coarseFar" | "fineFar";
export type Step = "grind" | "spread" | "level" | "tamp" | "lock" | "ready" | "shot" | "drip" | "result";
export type StepNote = "good" | "under" | "over" | "near" | "bang";

export interface Judgement {
  /** Whole seconds and grams; every verdict is made on these. */
  seconds: number;
  grams: number;
  time: "fast" | "ok" | "slow";
  yield: "low" | "ok" | "high";
  channel: number;
  worst: Fault | null;
  verdict: "perfect" | "pass" | "fail";
  hint: Hint;
}

export interface Shot extends Judgement {
  grind: number;
}

/** The powder in the basket; a tilt above 0 means it is higher on the right. */
export interface Bed {
  peak: number;
  tilt: number;
  taps: number;
}

export interface CoffeeState {
  step: Step;
  roast: Roast;
  /** Which shot of these beans this is, from 1. */
  shots: number;
  /** Cups in a row before this one that were perfect on the first shot. */
  streak: number;
  /** The grind that gives a 25.5 s shot with a clean puck. */
  sweet: number;
  grind: number;
  faults: Faults;
  /** Real seconds left of the pause that shows how a step went. */
  settle: number;
  note: StepNote | null;
  bed: Bed;
  angle: number;
  holding: boolean;
  /** Real seconds the current gauge (or the shot, or the drip) has run. */
  phase: number;
  shotTime: number;
  /** Shot seconds until STOP_G is in the cup. */
  total: number;
  grams: number;
  stopTime: number;
  result: Shot | null;
  previous: Shot | null;
  slow: boolean;
}

const START_TILTS = [-0.6, -0.4, 0.4, 0.6] as const;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const outside = (value: number, [min, max]: readonly [number, number]) => Math.max(min - value, value - max, 0);

export function channeling(faults: Faults): number {
  return clamp(
    FAULTS.reduce((sum, f) => sum + FAULT_WEIGHT[f] * faults[f], 0),
    0,
    1,
  );
}

/** Shot seconds until STOP_G is in the cup. */
export function shotSeconds(grind: number, sweet: number, channel: number): number {
  return 25.5 * Math.exp(0.09 * (sweet - grind)) * (1 - 0.45 * channel);
}

/** Grams in the cup after `t` shot seconds; keeps growing past `total`. */
export function gramsAt(t: number, total: number): number {
  const u = (t - 0.2 * total) / (0.8 * total);
  return u <= 0 ? 0 : STOP_G * u ** 1.1;
}

/** Whole seconds outside the good range that one click of the grinder puts right. */
const ONE_CLICK = 3;
/** Less than this in the cup after TIME_MAX: the shot was heading for a time one click cannot put right. */
const CUT_SHORT_G = 35;

export function judge(shot: { seconds: number; grams: number; faults: Faults }): Judgement {
  const seconds = Math.round(shot.seconds);
  const grams = Math.round(shot.grams);
  const time = seconds < TIME_MIN ? "fast" : seconds > TIME_MAX ? "slow" : "ok";
  const cup = grams < YIELD_MIN ? "low" : grams > YIELD_MAX ? "high" : "ok";
  const channel = channeling(shot.faults);
  const weight = (f: Fault) => FAULT_WEIGHT[f] * shot.faults[f];
  // Any step the game called a miss counts: the words on the way and the verdict must agree.
  const worst = FAULTS.filter((f) => shot.faults[f] > 0).reduce<Fault | null>((a, b) => (a && weight(a) >= weight(b) ? a : b), null);
  const verdict = time !== "ok" || cup !== "ok" ? "fail" : worst ? "pass" : "perfect";
  // One thing at a time: the yield, then the puck, then the grind. Cutting short a shot that is
  // already too slow is no mistake of the hand, so that one names the puck or the grind.
  const grindHint: Hint =
    time === "fast"
      ? seconds < TIME_MIN - ONE_CLICK
        ? "coarseFar"
        : "coarse"
      : time === "slow"
        ? seconds > TIME_MAX + ONE_CLICK || grams < CUT_SHORT_G
          ? "fineFar"
          : "fine"
        : "perfect";
  const hint: Hint =
    cup === "low" && time !== "slow" ? "yieldLow" : cup === "high" ? "yieldHigh" : (worst ?? grindHint);
  return { seconds, grams, time, yield: cup, channel, worst, verdict, hint };
}

type Puck = Pick<CoffeeState, "roast" | "sweet" | "grind" | "shots" | "streak" | "faults" | "previous" | "slow">;

function freshPuck(puck: Puck, rand: () => number): CoffeeState {
  return {
    ...puck,
    step: "grind",
    settle: 0,
    note: null,
    bed: { peak: 1, tilt: START_TILTS[Math.floor(rand() * START_TILTS.length)], taps: 0 },
    angle: 0,
    holding: false,
    phase: 0,
    shotTime: 0,
    total: 0,
    grams: 0,
    stopTime: 0,
    result: null,
  };
}

/** New beans; the grinder still stands where the last roast needed it, 3 to 5 clicks off. */
export function newGame(rand: () => number, slow: boolean, streak = 0): CoffeeState {
  const roast = ROASTS[Math.floor(rand() * ROASTS.length)];
  const [from, to] = ROAST_GRINDS[roast];
  const sweet = from + Math.floor(rand() * (to - from + 1));
  const side = rand() < 0.5 ? -1 : 1;
  const off = side * (3 + Math.floor(rand() * 3));
  const grind = sweet + off < GRIND_MIN || sweet + off > GRIND_MAX ? sweet - off : sweet + off;
  const faults = { spread: 0, level: 0, tamp: 0, lock: 0 };
  return freshPuck({ roast, sweet, grind, shots: 1, streak, faults, previous: null, slow }, rand);
}

/** After a perfect cup: new beans; a cup perfect on its first shot lengthens the run, any other ends it. */
export function nextCup(state: CoffeeState, rand: () => number): CoffeeState {
  return newGame(rand, state.slow, state.shots === 1 ? state.streak + 1 : 0);
}

/**
 * The next attempt: same beans and grind, the last shot kept to compare, and every step from
 * the start (Owner, 2026-12-25: "ไม่ควรให้เลือกแก้ได้แค่อย่างเดียว ควรเริ่มต้นทำทั้งหมดใหม่
 * แค่บอกใบ้ว่าควรต้องปรับตรงไหน").
 */
export function newPuck(state: CoffeeState, rand: () => number): CoffeeState {
  const { roast, sweet, grind, slow, shots, streak, result, previous } = state;
  const faults = { spread: 0, level: 0, tamp: 0, lock: 0 };
  return freshPuck(
    { roast, sweet, grind, slow, shots: shots + 1, streak, faults, previous: result ?? previous },
    rand,
  );
}

/** Seconds the shot would have taken with this grind and a clean puck. */
export function cleanSeconds(shot: Pick<Shot, "grind">, sweet: number): number {
  return Math.round(shotSeconds(shot.grind, sweet, 0));
}

/** The longest run of first-shot cups, kept on this device. */
export const RUN_KEY = "tinybit-town-coffee";
/** Anything broken reads as no run yet. */
export function parseRun(raw: string | null): number {
  const run = Number(raw ?? 0);
  return Number.isInteger(run) && run > 0 ? run : 0;
}

/** The milk poured on a perfect shot: the fewer shots it took, the finer the picture. */
export type LatteArt = "swan" | "tulip" | "heart";
export const latteFor = (shots: number): LatteArt => (shots === 1 ? "swan" : shots === 2 ? "tulip" : "heart");

export function turnGrind(state: CoffeeState, delta: number): CoffeeState {
  if (state.step !== "grind") return state;
  const grind = clamp(state.grind + delta, GRIND_MIN, GRIND_MAX);
  return grind === state.grind ? state : { ...state, grind };
}

/** How much of the heap is left after a tap: a level bed takes 3 or 4 good ones. */
const TAP_KEEPS = 0.62;
/** A bed this even looks level, so it counts as level. */
export const EVEN = 0.15;

/** A tap on one side of the portafilter moves powder to the other side. */
export function tap(state: CoffeeState, side: "left" | "right"): CoffeeState {
  if (state.step !== "spread" || state.settle > 0) return state;
  const { peak, tilt, taps } = state.bed;
  const moved = clamp(tilt + (side === "left" ? 0.2 : -0.2), -1, 1);
  return { ...state, bed: { peak: peak * TAP_KEEPS, tilt: Math.round(moved * 10) / 10, taps: taps + 1 } };
}

export function unevenness(bed: Bed): number {
  return 0.6 * bed.peak + 0.5 * Math.abs(bed.tilt);
}

/** Tamping force, 0..1..0 as a triangle wave. */
export function tampAt(phase: number): number {
  const p = (phase % TAMP_PERIOD) / TAMP_PERIOD;
  return p < 0.5 ? 2 * p : 2 - 2 * p;
}

/** Where the portafilter is under the group head, -1..1; 0 is lined up. */
export function lockAt(phase: number): number {
  return -Math.cos((2 * Math.PI * phase) / LOCK_PERIOD);
}

function finishStep(state: CoffeeState, fault: Fault, severity: number, note: StepNote): CoffeeState {
  return {
    ...state,
    faults: { ...state.faults, [fault]: severity },
    note,
    holding: false,
    settle: note === "good" ? SETTLE_GOOD : SETTLE_BAD,
  };
}

function stopShot(state: CoffeeState): CoffeeState {
  return { ...state, step: "drip", stopTime: state.shotTime, phase: 0 };
}

/** The step after `done`. */
const stepAfter = (done: Fault): Step => FAULTS[FAULTS.indexOf(done) + 1] ?? "ready";

/** The one action button, going down. */
export function press(state: CoffeeState): CoffeeState {
  if (state.settle > 0) return state;
  switch (state.step) {
    case "grind":
      return { ...state, step: "spread", phase: 0 };
    case "spread": {
      const severity = clamp((unevenness(state.bed) - EVEN) / 0.45, 0, 1);
      return finishStep(state, "spread", severity, severity === 0 ? "good" : "under");
    }
    case "level":
      return state.holding ? state : { ...state, holding: true, angle: 0 };
    case "tamp": {
      const force = tampAt(state.phase);
      const off = outside(force, TAMP_ZONE);
      if (off === 0) return finishStep(state, "tamp", 0, "good");
      return finishStep(state, "tamp", Math.min(1, 0.5 + off / 0.4), force < TAMP_ZONE[0] ? "under" : "over");
    }
    case "lock": {
      const off = Math.abs(lockAt(state.phase));
      if (off <= LOCK_ZONE) return finishStep(state, "lock", 0, "good");
      return off <= LOCK_NEAR ? finishStep(state, "lock", 0.5, "near") : finishStep(state, "lock", 1, "bang");
    }
    case "ready":
      return {
        ...state,
        step: "shot",
        total: shotSeconds(state.grind, state.sweet, channeling(state.faults)),
        phase: 0,
        shotTime: 0,
        grams: 0,
      };
    case "shot":
      return state.phase < SHOT_LOCKOUT ? state : stopShot(state);
    default:
      return state;
  }
}

/** The action button coming up; only the leveller is held. */
export function release(state: CoffeeState): CoffeeState {
  if (state.step !== "level" || !state.holding) return state;
  const off = outside(state.angle, LEVEL_ZONE);
  if (off === 0) return finishStep(state, "level", 0, "good");
  return finishStep(state, "level", Math.min(1, 0.4 + off / 200), state.angle < LEVEL_ZONE[0] ? "under" : "over");
}

/** The hold was broken off by the system (the window lost focus): the leveller starts over, no verdict. */
export function cancelHold(state: CoffeeState): CoffeeState {
  return state.step === "level" && state.holding ? { ...state, holding: false, angle: 0 } : state;
}

/** Each first-shot cup in a row makes the shop busier: the gauges run this much faster, up to a limit. */
const BUSY_STEP = 0.15;
const BUSY_MAX = 1.6;

/** Speed of the leveller, the tamper and the portafilter. */
export function gaugePace(state: Pick<CoffeeState, "streak" | "slow">): number {
  return Math.min(BUSY_MAX, 1 + BUSY_STEP * state.streak) * (state.slow ? SLOW : 1);
}

/** Shot seconds per real second right now. */
export function shotPace(state: Pick<CoffeeState, "grams" | "slow">): number {
  const { dry, fill, close } = SHOT_CLOCK;
  return (state.grams <= 0 ? dry : state.grams < CLOSE_G ? fill : close) * (state.slow ? SLOW_SHOT : 1);
}

/** Advances the game by `dt` real seconds. */
export function tick(state: CoffeeState, dt: number): CoffeeState {
  if (state.settle > 0) {
    const settle = Math.max(0, state.settle - dt);
    const { step } = state;
    if (settle > 0 || (step !== "spread" && step !== "level" && step !== "tamp" && step !== "lock")) {
      return { ...state, settle };
    }
    return { ...state, settle, step: stepAfter(step), note: null, phase: 0, angle: 0 };
  }
  const speed = gaugePace(state);
  switch (state.step) {
    case "level": {
      if (!state.holding) return state;
      const angle = Math.min(LEVEL_MAX, state.angle + LEVEL_SPEED * speed * dt);
      const turned = { ...state, angle };
      return angle < LEVEL_MAX ? turned : release(turned);
    }
    case "tamp":
    case "lock":
      return { ...state, phase: state.phase + dt * speed };
    case "shot": {
      const shotTime = state.shotTime + dt * shotPace(state);
      const poured = { ...state, phase: state.phase + dt, shotTime, grams: gramsAt(shotTime, state.total) };
      const choked = shotTime >= CHOKED_SECONDS && poured.grams < STOP_G;
      return choked || poured.grams >= OVERFLOW_G ? stopShot(poured) : poured;
    }
    case "drip": {
      const phase = state.phase + dt;
      const stopped = gramsAt(state.stopTime, state.total);
      // Nothing had come out yet: nothing drips.
      const drip = stopped > 0 ? DRIP_G : 0;
      const grams = stopped + drip * Math.min(1, phase / DRIP_SECONDS);
      if (phase < DRIP_SECONDS) return { ...state, phase, grams };
      const shot = judge({ seconds: state.stopTime, grams, faults: state.faults });
      return { ...state, step: "result", phase, grams, result: { ...shot, grind: state.grind } };
    }
    default:
      return state;
  }
}
