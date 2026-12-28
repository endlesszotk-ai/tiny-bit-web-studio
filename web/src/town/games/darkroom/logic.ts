/**
 * The darkroom's rules (docs/MINIGAMES_SPEC.md section 4): see which test print
 * is right, give the paper as much light, tap the tray until the picture has
 * come, lift it out. Light and tray use the same needle and green zone, and the
 * needle moves only while the player does something: holds the button, taps the
 * tray. In the first print of all (`level` 0) it cannot pass the green and
 * nothing can fail; after it each good print brings one new thing. Pure: time
 * comes from `tick`, dice from `rand`, every function returns a new state.
 */
import { clamp } from "../kit.ts";

/** The test prints: little light, some, much. Which one is right differs from film to film. */
export const TESTS = 3;
/** Real seconds of light on each test print: the middle of its green zone. */
export const LIGHT_AT = [2, 3.6, 5.2] as const;
/** The green zone reaches this far either side, and this much past it still passes. */
export const LIGHT_GREEN = 0.5;
const LIGHT_LATE = 0.3;
export const LIGHT_MAX = 6.6;
/** Stops too much in one second past the green. */
const STOPS_PER_SECOND = 1.6;

/** How far one tap moves the needle of the tray; the very first tap of a print goes further, so that something shows. */
export const TAP = 12;
export const FIRST_TAP = 15;
/** How fast the needle follows a tap: it has arrived before the next one, so it never runs on by itself. */
const GLIDE = 120;
export const DEVELOP_MAX = 95;
/** The green zone in the tray: only from here on can the print be lifted; after it the white clouds over. */
export const DEV_READY = 48;
export const DEV_FOG = 64;
/** Where the first print stays and waits to be lifted. */
export const DEV_WAITS = 56;
/** Lifting up to here still passes. */
export const DEV_PASS_MAX = 72;

/** The wave crosses the tray in this many real seconds. */
export const WAVE_SECONDS = 0.6;
/** Tapping when the wave has arrived climbs the scale; it is a pleasure, not a duty. */
export const ROCK_GOOD_MIN = 0.45;
export const ROCK_GOOD_MAX = 0.95;
/** Real seconds from the door opening to spoiled paper. */
export const LEAK_SECONDS = 3;
/** Real seconds after the door shuts or spoils the sheet in which the button lifts nothing: people hit an alarm twice. */
export const DOOR_GUARD = 0.7;
/** Real seconds the paper takes to reach the tray, and the dark between lifting and the lamp. */
export const SLIDE_SECONDS = 0.5;
export const DARK_SECONDS = 1.8;

/** The level at which each new thing comes, one at a time. */
export const FIRST = { tray: 1, cat: 2, lamp: 3, quick: 4 } as const;
/** How much quicker needle and tray run from `FIRST.quick` on. */
export const QUICK = 1.25;

export type Step = "film" | "strip" | "expose" | "slide" | "develop" | "dark" | "result";
export type Fault = "over" | "late" | "leak";
export type Grade = "perfect" | "pass" | "bad";

/** The door that opens by itself: a cat. `t` is real seconds since it opened. */
export interface Leak {
  /** Where the tray's needle is when it opens; null for no visit. */
  at: number | null;
  phase: "waiting" | "open" | "shut" | "spoiled";
  t: number;
}

export interface Print {
  photo: number;
  /** Stops too much (+) or too little (−) light, 0 anywhere in the right green zone. */
  stops: number;
  dev: number;
  leaked: boolean;
}

export interface Judged extends Print {
  exposure: Grade;
  developing: Grade;
  verdict: Grade;
  /** What to fix first; null when nothing is wrong. */
  fault: Fault | null;
  score: number;
}

export interface DarkroomState {
  step: Step;
  slow: boolean;
  /** 0 is the first print of all, led by Jai; every good print adds one. */
  level: number;
  /** Photos still to come in this visit; the first is on the easel. */
  photos: readonly number[];
  /** The test print with the right light, 0..2, and the one the player chose. */
  ideal: number;
  pick: number | null;
  /** Sheets that have been through the tray. */
  sheets: number;
  lit: boolean;
  /** Real seconds of light so far: the needle. Letting go early only stops it. */
  exposed: number;
  /** The lamp was let go before the green zone. */
  tooSoon: boolean;
  /** The tray's needle, and where the taps have sent it. */
  dev: number;
  devTo: number;
  /** Which way the tray leans, and real seconds since the last tap; null before the first. */
  side: "left" | "right" | null;
  sinceRock: number;
  rocks: number;
  streak: number;
  leak: Leak;
  /** Real seconds into `slide` or `dark`. */
  wait: number;
  result: Judged | null;
  /** Every print of this visit, for the line across the room. */
  hanging: readonly Judged[];
  /** The wall as this device remembers it, this visit included. */
  wall: Wall;
}

// ------------------------------------------------------------------- the wall

/** Photos that hang on the wall, and those in a golden frame, one bit each; and the best score. */
export interface Wall {
  hung: number;
  gold: number;
  score: number;
}

const WALL_BITS = 6;
const WALL_SIZE = 1 << WALL_BITS;

/** The wall in the one number a game may keep: score above, frames below. It never gets smaller. */
export function readWall(best: number | null): Wall {
  const value = best ?? 0;
  const gold = Math.floor(value / WALL_SIZE) % WALL_SIZE;
  return { hung: (value % WALL_SIZE) | gold, gold, score: Math.min(100, Math.floor(value / WALL_SIZE ** 2)) };
}
export const wallValue = ({ hung, gold, score }: Wall): number => (score * WALL_SIZE + gold) * WALL_SIZE + hung;

export const hasPhoto = (bits: number, photo: number): boolean => (bits & (1 << photo)) !== 0;
export const countPhotos = (bits: number): number => Array.from({ length: WALL_BITS }, (_, i) => i).filter((i) => hasPhoto(bits, i)).length;

/** Two memories of the same wall, joined. */
export const joinWalls = (a: Wall, b: Wall): Wall => ({ hung: a.hung | b.hung, gold: a.gold | b.gold, score: Math.max(a.score, b.score) });

/** A failed print hangs nowhere, but its score still counts as the best so far. */
export function hangOn(wall: Wall, print: Pick<Judged, "photo" | "verdict" | "score">): Wall {
  const bit = print.verdict === "bad" ? 0 : 1 << print.photo;
  return joinWalls(wall, { hung: bit, gold: print.verdict === "perfect" ? bit : 0, score: print.score });
}

const isOneOf = <T>(list: readonly T[], roll: number): T => list[Math.min(list.length - 1, Math.floor(roll * list.length))];

/** The cat opens the visit and the others follow in any order; photos the wall still misses come first, golden ones last. */
function photoOrder(count: number, wall: Wall, rand: () => number): number[] {
  const list = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 1; i -= 1) {
    const j = 1 + Math.floor(rand() * i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return byNeed(list, wall);
}

/** Photos the wall misses, then plain frames, then golden ones; the rest of the order stays. */
function byNeed(photos: readonly number[], wall: Wall): number[] {
  const done = (photo: number) => Number(hasPhoto(wall.hung, photo)) + Number(hasPhoto(wall.gold, photo));
  return [...photos].sort((a, b) => done(a) - done(b));
}

const FRESH = {
  pick: null,
  lit: false,
  exposed: 0,
  tooSoon: false,
  dev: 0,
  devTo: 0,
  side: null,
  sinceRock: 0,
  rocks: 0,
  streak: 0,
  wait: 0,
  result: null,
} as const;

/** The cat calls once a sheet, while there is still time to shut the door and go on. */
const rollLeak = (level: number, rand: () => number): Leak => ({ at: level < FIRST.cat ? null : 16 + rand() * 16, phase: "waiting", t: 0 });

/** The first film wants the middle one, so there is a paler and a darker print to see it by. */
const rollIdeal = (level: number, rand: () => number): number => (level === 0 ? 1 : isOneOf([0, 1, 2], rand()));

export function newDarkroom(photoCount: number, rand: () => number, slow = false, wall: Wall = readWall(null), level = 0): DarkroomState {
  return {
    ...FRESH,
    step: level === 0 ? "film" : "strip",
    slow,
    level,
    photos: photoOrder(photoCount, wall, rand),
    ideal: rollIdeal(level, rand),
    sheets: 0,
    leak: rollLeak(level, rand),
    hanging: [],
    wall,
  };
}

/** The first print of all: nothing can go too far. */
export const guidedPrint = (s: DarkroomState): boolean => s.level === 0;

/** The photo on the easel. */
export const photoOf = (s: DarkroomState): number => s.photos[0];

export function choose(s: DarkroomState, pick: number): DarkroomState {
  if (s.step !== "strip") return s;
  const next = clamp(pick, 0, TESTS - 1);
  return next === s.pick ? s : { ...s, pick: next };
}

/** The green zone on the light's bar: that of the chosen test print. */
export const lightZone = (s: DarkroomState): { from: number; to: number } => {
  const at = LIGHT_AT[s.pick ?? s.ideal];
  return { from: at - LIGHT_GREEN, to: at + LIGHT_GREEN };
};
/** Up to `FIRST.lamp` the lamp stops itself at the end of the green zone. */
export const lampStops = (s: DarkroomState): boolean => s.level < FIRST.lamp;
export const lightReady = (s: DarkroomState): boolean => s.exposed >= lightZone(s).from;
export const developReady = (s: DarkroomState): boolean => s.dev >= DEV_READY;

/** This photo in place of one that would not load. */
export const swapPhoto = (s: DarkroomState, photo: number): DarkroomState =>
  s.photos.includes(photo) ? { ...s, photos: [photo, ...s.photos.filter((p) => p !== photo)] } : s;

/** A good print brings the next photo and the next level; a spoiled one the whole job again, from the test prints. */
function nextSheet(s: DarkroomState, rand: () => number): DarkroomState {
  const good = s.result?.verdict !== "bad";
  const level = s.level + (good ? 1 : 0);
  const base: DarkroomState = { ...s, ...FRESH, step: "strip", level, leak: rollLeak(level, rand) };
  if (!good) return base;
  const [done, ...rest] = s.photos;
  return { ...base, photos: [...byNeed(rest, s.wall), done], ideal: rollIdeal(level, rand) };
}

/** The main button goes down. */
export function press(s: DarkroomState, rand: () => number): DarkroomState {
  if (s.step === "film") return { ...s, step: "strip" };
  // A wrong test print goes no further: one is told why, at once.
  if (s.step === "strip") return s.pick !== s.ideal ? s : { ...s, step: "expose" };
  if (s.step === "expose") return s.lit ? s : { ...s, lit: true, tooSoon: false };
  if (s.step === "develop") {
    if (s.leak.phase === "open") return { ...s, leak: { ...s.leak, phase: "shut", t: 0 } };
    if (doorGuard(s)) return s;
    return developReady(s) ? { ...s, step: "dark", wait: 0 } : s;
  }
  if (s.step === "result") return nextSheet(s, rand);
  return s;
}

/** Just after the door's alarm the button does nothing yet: a second press meant the door. */
export const doorGuard = (s: DarkroomState): boolean => (s.leak.phase === "shut" || s.leak.phase === "spoiled") && s.leak.t < DOOR_GUARD;

/** How fast needle and tray run. */
export const paceOf = (s: DarkroomState): number => (s.level >= FIRST.quick ? QUICK : 1);

const endExposure = (s: DarkroomState): DarkroomState => ({ ...s, lit: false, step: "slide", wait: 0 });

/** The main button is let go: the lamp goes out. Too little light so far? Then simply hold on again. */
export function release(s: DarkroomState): DarkroomState {
  if (s.step !== "expose" || !s.lit) return s;
  return lightReady(s) ? endExposure(s) : { ...s, lit: false, tooSoon: true };
}

/** The hold was taken away by the system: the light so far stays, nothing is judged. */
export function cancelHold(s: DarkroomState): DarkroomState {
  return s.step === "expose" && s.lit ? { ...s, lit: false } : s;
}

/** A tap tips the tray to its other side and brings the picture on a little. */
export function rock(s: DarkroomState): DarkroomState {
  // A tap while the paper still slides in counts too.
  if (s.step === "slide") return rock({ ...s, step: "develop", wait: 0 });
  if (s.step !== "develop") return s;
  const good = s.side !== null && s.sinceRock >= ROCK_GOOD_MIN && s.sinceRock <= ROCK_GOOD_MAX;
  const devTo = Math.min(guidedPrint(s) ? DEV_WAITS : DEVELOP_MAX, s.devTo + (s.rocks === 0 ? FIRST_TAP : TAP));
  return { ...s, devTo, side: s.side === "left" ? "right" : "left", sinceRock: 0, rocks: s.rocks + 1, streak: good ? s.streak + 1 : 1 };
}

export function tick(s: DarkroomState, realDt: number): DarkroomState {
  if (realDt <= 0) return s;
  const dt = s.slow && (s.lit || s.step === "develop") ? realDt * 0.65 : realDt;
  switch (s.step) {
    case "expose": {
      if (!s.lit) return s;
      const end = lampStops(s) ? lightZone(s).to : LIGHT_MAX;
      const exposed = Math.min(end, s.exposed + dt * paceOf(s));
      return exposed >= end ? endExposure({ ...s, exposed }) : { ...s, exposed };
    }
    case "slide": {
      const wait = s.wait + dt;
      return wait >= SLIDE_SECONDS ? { ...s, step: "develop", wait: 0 } : { ...s, wait };
    }
    case "develop": {
      return { ...s, sinceRock: s.sinceRock + dt, dev: Math.min(s.devTo, s.dev + dt * GLIDE * paceOf(s)), leak: stepLeak(s, dt) };
    }
    case "dark": {
      const wait = s.wait + dt;
      if (wait < DARK_SECONDS) return { ...s, wait };
      const result = judge(s);
      return {
        ...s,
        step: "result",
        wait: 0,
        result,
        sheets: s.sheets + 1,
        hanging: [...s.hanging, result].slice(-6),
        wall: hangOn(s.wall, result),
      };
    }
    default:
      return s;
  }
}

function stepLeak(s: DarkroomState, dt: number): Leak {
  const { leak } = s;
  if (leak.phase === "waiting") return leak.at !== null && s.dev >= leak.at ? { ...leak, phase: "open", t: 0 } : leak;
  const t = leak.t + dt;
  return leak.phase === "open" && t >= LEAK_SECONDS ? { ...leak, phase: "spoiled", t: 0 } : { ...leak, t };
}

// ---------------------------------------------------------------- the picture

/** How far the developer has worked, 0..1. */
export const developed = (dev: number): number => 1 - Math.exp(-((Math.max(0, dev) / 22) ** 1.6));

/** Whites clouding over, 0..1: from too long in the tray. */
export const fogOf = (dev: number): number => clamp((dev - DEV_FOG) / 30, 0, 1);

/** A photo's paper: `grade` is its contrast, `tone` moves all of it so that the right light gives a real black. */
export interface Paper {
  grade: number;
  tone: number;
}
export const PLAIN_PAPER: Paper = { grade: 1, tone: 0 };

/** How black the darkest part is at the right light: as black as the paper goes, for the eye. */
export const FULL_BLACK = 0.94;
/** How strongly a stop of light shows. */
const STOP_GAIN = 4;
const odds = (light: number) => Math.log(light / (1 - light));
const inRange = (light: number) => clamp(light, 0.015, 0.985);

/**
 * Paper for one photo, from the light values of its test corner: at the right
 * time its shadows just reach full black and its whites stay clean. So "the
 * first print that is really black" is the right one for every photo.
 */
export function paperFor(corner: ArrayLike<number>): Paper {
  const sorted = Array.from(corner, inRange).sort((a, b) => a - b);
  const [dark, bright] = [0.05, 0.95].map((q) => odds(sorted[Math.floor(q * (sorted.length - 1))]));
  const grade = clamp((2 * odds(FULL_BLACK)) / Math.max(0.1, bright - dark), 0.9, 1.7);
  return { grade, tone: odds(FULL_BLACK) + grade * dark };
}

/**
 * How black the paper turns, 0 white to 1 black, where the scene was `light`
 * (0..1). Shadows come up first; the faint tones in the white come last.
 */
export function density(light: number, stops: number, dev: number, fog = 0, paper: Paper = PLAIN_PAPER): number {
  const full = 1 / (1 + Math.exp(paper.grade * odds(inRange(light)) - paper.tone - Math.LN2 * STOP_GAIN * stops));
  const lag = 0.45 * (1 - full);
  const shown = full * clamp((developed(dev) - lag) / (1 - lag), 0, 1);
  return clamp(shown + (1 - shown) * fog * 0.55, 0, 1);
}

// ----------------------------------------------------------------- the verdict

const gradeOf = (value: number, perfect: number, pass: number): Grade =>
  value <= perfect ? "perfect" : value <= pass ? "pass" : "bad";
const RANK: Readonly<Record<Grade, number>> = { perfect: 0, pass: 1, bad: 2 };

/** Stops past the right light: none in its green zone. */
export const stopsOf = (exposed: number, ideal: number): number => Math.max(0, exposed - LIGHT_AT[ideal] - LIGHT_GREEN) * STOPS_PER_SECOND;
/** The light of test print `i` against the right one, in stops. */
export const testStops = (i: number, ideal: number): number => (i - ideal) * 1.6;

export function judge(s: DarkroomState): Judged {
  const stops = stopsOf(s.exposed, s.ideal);
  const leaked = s.leak.phase === "spoiled" || (s.leak.phase === "open" && s.leak.t > LEAK_SECONDS / 2);
  const exposure = gradeOf(stops, 1e-6, LIGHT_LATE * STOPS_PER_SECOND);
  const developing = gradeOf(s.dev, DEV_FOG, DEV_PASS_MAX);

  // Points lost to each part; the biggest loss is the hint.
  const lost: [Fault, Grade, number][] = [
    ["over", exposure, clamp(stops / (LIGHT_LATE * STOPS_PER_SECOND), 0, 2) * 25],
    ["late", developing, clamp((s.dev - DEV_FOG) / (DEV_PASS_MAX - DEV_FOG), 0, 2.5) * 20],
    ["leak", leaked ? "bad" : "perfect", leaked ? 45 : 0],
  ];
  const worst = [...lost].sort((a, b) => RANK[b[1]] - RANK[a[1]] || b[2] - a[2])[0];
  const score = Math.round(clamp(100 - lost.reduce((sum, [, , points]) => sum + points, 0), 0, worst[1] === "bad" ? 59 : 100));
  return {
    photo: photoOf(s),
    stops,
    dev: s.dev,
    leaked,
    exposure,
    developing,
    verdict: worst[1],
    fault: worst[2] >= 1 ? worst[0] : null,
    score,
  };
}
