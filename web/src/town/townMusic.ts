/**
 * Background music for the home page town: short 8-bit loops that follow the map's
 * season and time of day, played by `townAudio` with Web Audio (no audio
 * files, nothing downloaded).
 *
 * Owner, 2026-12-17: "อยากได้เพลงประกอบ ตามสภาพของแมปช่วงนั้นๆ อย่างปลายปีนี้
 * ก็เพลงแปดบิตตีมคริสมาสต์".
 *
 * Owner, 2026-12-19: "อยากได้เพลงประกอบตอนอีเว้นสู้บั๊ก เป็นเพลง8บิทพิกเซล
 * มันส์ๆ เหมาะกับช่วงต่อสู้" (the Bug Hunt battle theme, our own melody).
 *
 * Melodies are either our own (spring, summer, autumn, January winter) or
 * traditional tunes in the public domain:
 * - "Jingle Bells", James Lord Pierpont, 1857 (chorus).
 * - "Silent Night" ("Stille Nacht"), Franz Xaver Gruber, 1818.
 * Arrangements here are our own.
 *
 * The gallery ballad is our own melody: the Owner (2026-12-24) asked for an
 * 8-bit arrangement of a jazz standard still in copyright, so its tune is not
 * used.
 *
 * The six walk-in rooms each have a tune of their own, all our own melodies
 * (Owner, 2026-12-24).
 *
 * Owner, 2026-12-24: "เพิ่มเพลงฉลองตอนชนะบอสบั๊กฮันท์" (the victory tune, our
 * own melody).
 *
 * Everything in this file is pure data and pure functions, unit-tested
 * without a browser.
 */

import type { InteriorId } from "./interiors.ts";
import type { Season, TimeOfDay } from "./townLogic.ts";

export type MusicId =
  | "christmas-day"
  | "christmas-night"
  | "winter-day"
  | "winter-night"
  | "spring-day"
  | "spring-night"
  | "summer-day"
  | "summer-night"
  | "autumn-day"
  | "autumn-night"
  | "bug-battle"
  | "bug-victory"
  | "gallery"
  | `room-${InteriorId}`;

/** One note of a line: MIDI number (null = rest) and length in steps. */
export interface MusicNote {
  midi: number | null;
  steps: number;
}

export interface MusicTrack {
  id: MusicId;
  /** Seconds per step (one step = one eighth note). */
  stepSec: number;
  /** Steps in a bar (8 for 4/4, 6 for 6/8). */
  barSteps: number;
  lead: MusicNote[];
  bass: MusicNote[];
  leadWave: "square" | "triangle";
  /** Peak volume of a lead and a bass note, before the music bus. */
  leadGain: number;
  bassGain: number;
  /** A soft hi-hat (or sleigh-bell hiss) every N steps; 0 = none. */
  hatEvery: number;
  hatGain: number;
  /** Soft held chord lines (triangle), as long as the lead. */
  comp?: MusicNote[][];
  compGain?: number;
  /** Hat on these steps of each bar, instead of `hatEvery`. */
  hatSteps?: readonly number[];
  /** Lead notes are held, with a gentle vibrato. */
  sing?: boolean;
}

/** Music bus volume: music always sits under the effects and the talking. */
export const MUSIC_BUS_GAIN = 0.5;

// ------------------------------------------------------------- notation

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C4" → 60, "F#3" → 54, "Bb4" → 70. */
export function midiOf(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  const accidental = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + NOTE_INDEX[m[1]] + accidental;
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** "E5:2 G5:2 .:4" → notes; "." is a rest; bars may be split with "|". */
export function parseLine(line: string): MusicNote[] {
  return line
    .split(/\s+/)
    .filter((t) => t && t !== "|")
    .map((t) => {
      const [name, len] = t.split(":");
      const steps = Number(len);
      if (!Number.isInteger(steps) || steps < 1) throw new Error(`bad length ${t}`);
      return { midi: name === "." ? null : midiOf(name), steps };
    });
}

/**
 * A bass line from one chord root per bar: "walk" plays root and fifth in
 * quarter notes (lively), "hold" one long root per bar (calm).
 */
export function bassFromRoots(roots: string[], barSteps: number, style: "walk" | "hold"): MusicNote[] {
  const out: MusicNote[] = [];
  for (const r of roots) {
    const root = midiOf(r);
    if (style === "hold") {
      out.push({ midi: root, steps: barSteps });
    } else {
      for (let s = 0; s < barSteps; s += 2) out.push({ midi: s % 4 === 0 ? root : root + 7, steps: 2 });
    }
  }
  return out;
}

export function lineSteps(line: MusicNote[]): number {
  return line.reduce((n, x) => n + x.steps, 0);
}

/** Slower, softer copy for night: triangle lead, held bass, no hi-hat. */
function calm(track: MusicTrack, id: MusicId, roots: string[]): MusicTrack {
  return {
    ...track,
    id,
    stepSec: track.stepSec * 1.35,
    leadWave: "triangle",
    leadGain: track.leadGain * 0.85,
    bass: bassFromRoots(roots, track.barSteps, "hold"),
    hatEvery: 0,
    hatGain: 0,
  };
}

// --------------------------------------------------------------- tracks

// "Jingle Bells" chorus (Pierpont, 1857, public domain), in C.
const JINGLE_A = "E5:2 E5:2 E5:4 | E5:2 E5:2 E5:4 | E5:2 G5:2 C5:3 D5:1 | E5:8";
const JINGLE_LEAD = parseLine(
  [
    JINGLE_A,
    "F5:2 F5:2 F5:3 F5:1 | F5:2 E5:2 E5:2 E5:1 E5:1 | E5:2 D5:2 D5:2 E5:2 | D5:4 G5:4",
    JINGLE_A,
    "F5:2 F5:2 F5:2 F5:2 | F5:2 E5:2 E5:2 E5:1 E5:1 | G5:2 G5:2 F5:2 D5:2 | C5:8",
  ].join(" | "),
);
const JINGLE_ROOTS = ["C3", "C3", "C3", "C3", "F3", "C3", "D3", "G3", "C3", "C3", "C3", "C3", "F3", "C3", "G3", "C3"];

// "Silent Night" (Gruber, 1818, public domain), in C, 6/8.
const SILENT_LEAD = parseLine(
  [
    "G4:3 A4:1 G4:2 | E4:6 | G4:3 A4:1 G4:2 | E4:6",
    "D5:4 D5:2 | B4:6 | C5:4 C5:2 | G4:6",
    "A4:4 A4:2 | C5:3 B4:1 A4:2 | G4:3 A4:1 G4:2 | E4:6",
    "A4:4 A4:2 | C5:3 B4:1 A4:2 | G4:3 A4:1 G4:2 | E4:6",
    "D5:4 D5:2 | F5:3 D5:1 B4:2 | C5:6 | E5:6",
    "C5:3 G4:1 E4:2 | G4:3 F4:1 D4:2 | C4:12",
  ].join(" | "),
);
const SILENT_ROOTS = [
  "C3", "C3", "C3", "C3", "G2", "G2", "C3", "C3", "F2", "F2", "C3", "C3",
  "F2", "F2", "C3", "C3", "G2", "G2", "C3", "C3", "C3", "G2", "C3", "C3",
];

// Our own tunes, eight bars each.
const SPRING_LEAD = parseLine(
  "C5:2 E5:2 G5:2 E5:2 | F5:2 A5:2 G5:4 | E5:2 D5:2 C5:2 D5:2 | E5:4 G4:4 | " +
    "A4:2 C5:2 E5:2 D5:2 | C5:2 D5:2 E5:4 | D5:2 C5:2 A4:2 B4:2 | C5:8",
);
const SPRING_ROOTS = ["C3", "F3", "C3", "G2", "A2", "C3", "G2", "C3"];

const SUMMER_LEAD = parseLine(
  "G4:1 B4:1 D5:2 B4:1 D5:1 G5:2 | E5:2 D5:1 B4:1 D5:4 | C5:2 E5:1 C5:1 A4:2 C5:2 | B4:2 A4:2 G4:4 | " +
    "G4:1 B4:1 D5:2 E5:2 G5:2 | A5:2 G5:1 E5:1 D5:4 | E5:2 D5:2 B4:2 A4:2 | G4:6 .:2",
);
const SUMMER_ROOTS = ["G2", "E3", "A2", "D3", "G2", "D3", "C3", "G2"];

const AUTUMN_LEAD = parseLine(
  "A4:2 C5:2 E5:4 | D5:2 C5:2 B4:4 | C5:2 B4:2 A4:2 G4:2 | A4:8 | " +
    "F4:2 A4:2 C5:4 | E5:2 D5:2 C5:4 | B4:2 C5:2 D5:2 B4:2 | A4:8",
);
const AUTUMN_ROOTS = ["A2", "G2", "F2", "A2", "F2", "C3", "E3", "A2"];

const WINTER_LEAD = parseLine(
  "D5:3 F5:1 A5:4 | G5:2 F5:2 E5:4 | F5:2 E5:2 D5:2 C5:2 | D5:8 | " +
    "A4:2 D5:2 F5:4 | E5:2 D5:2 C5:4 | D5:2 E5:2 C5:2 A4:2 | D5:8",
);
const WINTER_ROOTS = ["D3", "C3", "Bb2", "D3", "D3", "A2", "A2", "D3"];

function day(id: MusicId, lead: MusicNote[], roots: string[], stepSec: number, hatGain = 0.012): MusicTrack {
  return {
    id,
    stepSec,
    barSteps: 8,
    lead,
    bass: bassFromRoots(roots, 8, "walk"),
    leadWave: "square",
    leadGain: 0.022,
    bassGain: 0.026,
    hatEvery: 2,
    hatGain,
  };
}

const CHRISTMAS_DAY: MusicTrack = { ...day("christmas-day", JINGLE_LEAD, JINGLE_ROOTS, 0.25, 0.014), hatEvery: 1 };
const WINTER_DAY = day("winter-day", WINTER_LEAD, WINTER_ROOTS, 0.31);
const SPRING_DAY = day("spring-day", SPRING_LEAD, SPRING_ROOTS, 0.25);
const SUMMER_DAY = day("summer-day", SUMMER_LEAD, SUMMER_ROOTS, 0.227);
const AUTUMN_DAY = day("autumn-day", AUTUMN_LEAD, AUTUMN_ROOTS, 0.3);

// Bug Hunt battle theme (Owner, 2026-12-19), our own, A minor, 16 bars, fast.
const BATTLE_LEAD = parseLine(
  [
    "A4:1 A4:1 E5:2 A4:1 A4:1 C5:1 D5:1 | E5:2 D5:1 C5:1 D5:2 A4:2 | G4:1 G4:1 D5:2 G4:1 G4:1 B4:1 C5:1 | D5:2 C5:1 B4:1 G#4:4 | A4:1 A4:1 E5:2 A4:1 A4:1 C5:1 E5:1 | F5:2 E5:1 D5:1 C5:2 F5:2 | E5:1 F5:1 E5:1 D5:1 C5:2 D5:2 | E5:2 B4:2 G#4:2 E5:2",
    "C6:2 A5:1 F5:1 C6:2 A5:2 | B5:2 G5:1 D5:1 B5:2 G5:2 | G5:2 E5:1 B4:1 G5:2 E5:2 | A5:3 G5:1 E5:2 C5:2 | F5:1 F5:1 A5:2 F5:1 F5:1 C6:2 | G5:1 G5:1 B5:2 G5:1 G5:1 D6:2 | E6:2 D6:1 C6:1 B5:2 G#5:2 | E5:1 F5:1 G#5:1 B5:1 E6:2 .:2",
  ].join(" | "),
);
const BATTLE_ROOTS = ["A2", "F2", "G2", "E2", "A2", "F2", "D2", "E2", "F2", "G2", "E2", "A2", "F2", "G2", "E2", "E2"];

/** Driving bass: eighth notes alternating the bar's root and the octave above. */
function octaveBass(roots: string[], barSteps: number): MusicNote[] {
  const out: MusicNote[] = [];
  for (const r of roots) {
    const root = midiOf(r);
    for (let s = 0; s < barSteps; s++) out.push({ midi: s % 2 === 0 ? root : root + 12, steps: 1 });
  }
  return out;
}

const BUG_BATTLE: MusicTrack = {
  id: "bug-battle",
  stepSec: 0.2,
  barSteps: 8,
  lead: BATTLE_LEAD,
  bass: octaveBass(BATTLE_ROOTS, 8),
  leadWave: "square",
  leadGain: 0.022,
  bassGain: 0.026,
  hatEvery: 1,
  hatGain: 0.014,
};

// Bug Hunt victory tune (Owner, 2026-12-24), our own, C major, 16 bars.
const VICTORY_LEAD = parseLine(
  [
    "G4:1 C5:1 E5:1 G5:2 E5:1 G5:2 | C6:4 .:1 G5:1 A5:1 B5:1 | C6:2 A5:1 F5:2 A5:1 C6:2 | B5:3 A5:1 G5:4 | A5:2 F5:1 A5:1 C6:2 A5:2 | B5:2 G5:1 B5:1 D6:2 B5:2 | E6:2 D6:1 C6:1 B5:2 C6:2 | D6:3 C6:1 D6:2 G5:2",
    "E6:2 C6:1 G5:1 E6:2 C6:2 | D6:2 B5:1 G5:1 D6:2 B5:2 | C6:2 A5:1 E5:1 C6:2 A5:2 | B5:3 A5:1 G5:4 | A5:1 A5:1 C6:2 A5:1 A5:1 F6:2 | G5:1 G5:1 B5:2 D6:1 D6:1 G6:2 | E6:1 D6:1 C6:2 D6:1 B5:1 G5:2 | C6:2 G5:1 E5:1 C6:2 .:2",
  ].join(" | "),
);
const VICTORY_ROOTS = ["C3", "C3", "F2", "G2", "F2", "G2", "A2", "G2", "C3", "G2", "A2", "E2", "F2", "G2", "G2", "C3"];

const BUG_VICTORY: MusicTrack = { ...day("bug-victory", VICTORY_LEAD, VICTORY_ROOTS, 0.2, 0.014), hatEvery: 1 };

// Gallery ballad (Owner, 2026-12-24), our own, G minor, 16 bars, slow. A bar
// is 12 steps: 4/4 with each beat in three, so it swings.
const GALLERY_LEAD = parseLine(
  [
    "D5:5 Bb4:1 A4:2 G4:1 D4:3 | G4:9 .:3 | C5:5 A4:1 G4:2 Eb4:1 C4:3 | F#4:9 .:1 A4:1 Bb4:1",
    "D5:3 F5:5 D5:1 Bb4:3 | A4:2 Bb4:1 D4:9 | Eb5:5 C5:1 A4:3 G4:3 | F#4:3 A4:3 C5:5 .:1",
    "Bb4:5 G4:1 Bb4:2 D5:1 G5:3 | F5:2 Eb5:1 C5:6 A4:3 | A4:5 F4:1 A4:2 C5:1 F5:3 | F5:2 D5:1 B4:6 .:3",
    "Eb5:3 D5:2 C5:1 G4:3 Eb4:3 | D5:2 C5:1 Bb4:3 G4:6 | A4:2 C5:1 Eb5:3 D5:2 C5:1 F#4:3 | G4:11 .:1",
  ].join(" | "),
);

// Walking bass: four notes a bar, 3 steps each.
const GALLERY_BASS = parseLine(
  [
    "G2 Bb2 D3 E3 | Eb3 D3 Bb2 G2 | C3 G2 C3 Eb3 | D3 C3 A2 F#2 | G2 A2 Bb2 D3 | Bb2 D3 F3 Bb2 | A2 C3 Eb3 C3 | D3 F#2 A2 D3",
    "Eb3 D3 Bb2 G2 | F2 A2 C3 Eb3 | D3 C3 A2 F2 | G2 B2 D3 B2 | C3 Eb3 G2 Bb2 | Eb3 D3 C3 Bb2 | A2 C3 D3 F#2 | G2 D3 Bb2 D3",
  ]
    .join(" | ")
    .replace(/[A-G][#b]?\d/g, "$&:3"),
);

/** Held chord notes, one name per bar played as 5 then 7 steps, "X/Y" as two halves of 6. */
function compLine(bars: string): MusicNote[] {
  return bars.split("|").flatMap((bar) => {
    const [first, second] = bar.trim().split("/");
    return parseLine(second ? `${first}:6 ${second}:6` : `${first}:5 ${first}:7`);
  });
}

const GALLERY_COMP = [
  compLine("F3 | G3 | Bb3 | F#3 | F3 | A3 | G3 | F#3 | G3 | A3 | F3 | F3 | Bb3 | G3 | G3/F#3 | E3"),
  compLine("Bb3 | D4 | Eb4 | C4 | Bb3 | D4 | C4 | C4 | D4 | Eb4 | C4 | B3 | Eb4 | D4 | C4/C4 | Bb3"),
];

const GALLERY: MusicTrack = {
  id: "gallery",
  stepSec: 0.3,
  barSteps: 12,
  lead: GALLERY_LEAD,
  bass: GALLERY_BASS,
  comp: GALLERY_COMP,
  leadWave: "square",
  leadGain: 0.017,
  bassGain: 0.026,
  compGain: 0.007,
  hatEvery: 0,
  hatGain: 0.006,
  hatSteps: [3, 5, 9, 11],
  sing: true,
};

// ----------------------------------------------------------- room tunes
// One per walk-in room (Owner, 2026-12-24), our own melodies.

/** A bass line with one rhythm for every bar: [semitones above the root, steps]. */
function rhythmBass(roots: string[], pattern: readonly (readonly [number, number])[]): MusicNote[] {
  return roots.flatMap((r) => {
    const root = midiOf(r);
    return pattern.map(([above, steps]) => ({ midi: root + above, steps }));
  });
}

// Inn: warm and homely, 6/8.
const INN_LEAD = parseLine(
  [
    "D5:3 B4:1 A4:2 | G4:3 A4:1 B4:2 | C5:3 B4:1 A4:2 | D4:6",
    "D5:3 B4:1 D5:2 | E5:2 D5:1 B4:3 | A4:2 B4:2 A4:2 | G4:6",
    "E5:3 D5:1 E5:2 | G5:3 E5:1 D5:2 | B4:3 D5:1 B4:2 | A4:6",
    "E5:2 D5:2 B4:2 | C5:3 A4:1 F#4:2 | A4:3 B4:1 F#4:2 | G4:6",
  ].join(" | "),
);
const INN_ROOTS = ["G2", "E3", "C3", "D3", "G2", "C3", "D3", "G2", "C3", "C3", "G2", "D3", "E3", "A2", "D3", "G2"];

const ROOM_INN: MusicTrack = {
  id: "room-inn",
  stepSec: 0.27,
  barSteps: 6,
  lead: INN_LEAD,
  bass: bassFromRoots(INN_ROOTS, 6, "walk"),
  leadWave: "triangle",
  leadGain: 0.024,
  bassGain: 0.022,
  hatEvery: 0,
  hatGain: 0,
};

// Guild: a heavy smithy beat, with a hammer ringing on the anvil.
const GUILD_LEAD = parseLine(
  [
    "D4:2 D4:1 F4:1 A4:2 G4:2 | F4:2 E4:1 F4:1 D4:4 | D4:2 D4:1 F4:1 A4:2 C5:2 | Bb4:2 A4:2 G4:4",
    "A4:2 A4:1 Bb4:1 C5:2 A4:2 | G4:2 F4:1 G4:1 E4:4 | F4:2 E4:2 D4:2 C#4:2 | D4:6 .:2",
    "D5:2 C5:1 A4:1 D5:2 C5:2 | Bb4:2 A4:1 Bb4:1 G4:4 | C5:2 Bb4:1 G4:1 C5:2 Bb4:2 | A4:2 G4:1 A4:1 F4:4",
    "Bb4:2 A4:2 G4:2 F4:2 | E4:2 F4:1 G4:1 A4:4 | F4:1 F4:1 E4:2 D4:1 D4:1 C#4:2 | D4:6 .:2",
  ].join(" | "),
);
const GUILD_ROOTS = ["D2", "D2", "D2", "G2", "F2", "C3", "A2", "D2", "Bb2", "G2", "C3", "F2", "G2", "C3", "A2", "D2"];
const GUILD_ANVIL = parseLine(GUILD_ROOTS.map(() => ".:2 A5:1 A5:1 .:2 A5:1 .:1").join(" | "));

const ROOM_GUILD: MusicTrack = {
  id: "room-guild",
  stepSec: 0.26,
  barSteps: 8,
  lead: GUILD_LEAD,
  bass: rhythmBass(GUILD_ROOTS, [[0, 3], [0, 1], [7, 2], [0, 2]]),
  comp: [GUILD_ANVIL],
  leadWave: "square",
  leadGain: 0.02,
  bassGain: 0.028,
  compGain: 0.007,
  hatEvery: 0,
  hatGain: 0,
};

// Shop: playful.
const SHOP_LEAD = parseLine(
  [
    "G4:1 .:1 C5:1 .:1 E5:1 D5:1 C5:2 | A4:1 .:1 D5:1 .:1 F5:1 E5:1 D5:2 | G5:1 F5:1 E5:1 D5:1 E5:2 C5:2 | D5:1 .:1 B4:1 .:1 G4:4",
    "G4:1 .:1 C5:1 .:1 E5:1 F5:1 G5:2 | A5:1 .:1 F5:1 .:1 D5:2 F5:2 | E5:1 D5:1 C5:1 B4:1 D5:2 B4:2 | C5:4 .:4",
    "A4:1 A4:1 C5:2 A4:1 A4:1 C5:2 | B4:1 B4:1 D5:2 G5:4 | A4:1 A4:1 C5:2 E5:1 D5:1 C5:2 | B4:1 C5:1 D5:1 E5:1 D5:4",
    "E5:1 .:1 G5:1 .:1 E5:2 C5:2 | F5:1 .:1 A5:1 .:1 F5:2 D5:2 | G5:1 E5:1 D5:1 B4:1 G4:2 B4:2 | C5:6 .:2",
  ].join(" | "),
);
const SHOP_ROOTS = ["C3", "D3", "C3", "G2", "C3", "F2", "G2", "C3", "A2", "G2", "F2", "G2", "C3", "D3", "G2", "C3"];

const ROOM_SHOP: MusicTrack = {
  id: "room-shop",
  stepSec: 0.21,
  barSteps: 8,
  lead: SHOP_LEAD,
  bass: bassFromRoots(SHOP_ROOTS, 8, "walk"),
  leadWave: "square",
  leadGain: 0.02,
  bassGain: 0.024,
  hatEvery: 2,
  hatGain: 0.01,
};

// Post office: a light march.
const POST_LEAD = parseLine(
  [
    "C5:3 C5:1 F5:2 C5:2 | D5:3 C5:1 A4:4 | Bb4:3 A4:1 G4:2 Bb4:2 | A4:2 C5:2 F4:4",
    "C5:3 C5:1 F5:2 G5:2 | A5:3 G5:1 F5:4 | E5:2 F5:1 E5:1 D5:2 B4:2 | C5:6 .:2",
    "D5:3 D5:1 F5:2 D5:2 | C5:3 A4:1 F4:4 | D5:2 D5:1 Eb5:1 F5:2 D5:2 | C5:2 Bb4:2 A4:4",
    "G4:3 A4:1 Bb4:2 D5:2 | C5:3 D5:1 F5:4 | G5:2 E5:2 C5:2 E5:2 | F5:6 .:2",
  ].join(" | "),
);
const POST_ROOTS = ["F2", "D3", "C3", "F2", "F2", "D3", "G2", "C3", "Bb2", "F2", "Bb2", "F2", "G2", "F2", "C3", "F2"];

const ROOM_POST: MusicTrack = {
  id: "room-post",
  stepSec: 0.23,
  barSteps: 8,
  lead: POST_LEAD,
  bass: bassFromRoots(POST_ROOTS, 8, "walk"),
  leadWave: "square",
  leadGain: 0.019,
  bassGain: 0.024,
  hatEvery: 0,
  hatGain: 0.01,
  hatSteps: [0, 2, 3, 4, 6],
};

// Library: slow, quiet and sparse.
const LIBRARY_LEAD = parseLine(
  [
    "E5:4 B4:4 | C5:6 D5:2 | B4:4 G4:4 | A4:8",
    "C5:4 E5:4 | D5:6 C5:2 | A4:2 B4:2 C5:2 B4:2 | A4:6 .:2",
  ].join(" | "),
);
const LIBRARY_ROOTS = ["E2", "A2", "E2", "A2", "F2", "G2", "E2", "A2"];

const ROOM_LIBRARY: MusicTrack = {
  id: "room-library",
  stepSec: 0.42,
  barSteps: 8,
  lead: LIBRARY_LEAD,
  bass: bassFromRoots(LIBRARY_ROOTS, 8, "hold"),
  leadWave: "triangle",
  leadGain: 0.018,
  bassGain: 0.018,
  hatEvery: 0,
  hatGain: 0,
};

// Coffee shop: an easy bossa nova.
const CAREER_LEAD = parseLine(
  [
    "E5:3 D5:3 B4:2 | G4:6 .:2 | F5:3 E5:3 C5:2 | B4:5 .:1 A4:1 B4:1",
    "D5:3 B4:3 G4:2 | C#5:5 E5:3 | F5:2 E5:1 D5:3 A4:2 | B4:6 .:2",
    "A4:3 C5:3 E5:2 | D5:3 C5:3 Ab4:2 | G4:3 B4:3 D5:2 | C#5:3 A4:3 .:2",
    "F5:3 D5:3 A4:2 | B4:3 D5:3 F5:2 | E5:6 D5:2 | C5:6 .:2",
  ].join(" | "),
);
const CAREER_ROOTS = ["C3", "C3", "D3", "G2", "E3", "A2", "D3", "G2", "F2", "F2", "E3", "A2", "D3", "G2", "C3", "C3"];

/** One chord note per bar, plucked in the bossa rhythm 3 + 3 + 2. */
function bossaLine(bars: string): MusicNote[] {
  return bars.split(" ").flatMap((note) => parseLine(`${note}:3 ${note}:3 ${note}:2`));
}

const ROOM_CAREER: MusicTrack = {
  id: "room-career",
  stepSec: 0.22,
  barSteps: 8,
  lead: CAREER_LEAD,
  bass: rhythmBass(CAREER_ROOTS, [[0, 3], [7, 1], [7, 3], [0, 1]]),
  comp: [
    bossaLine("E3 E3 F3 F3 G3 G3 F3 F3 A3 Ab3 G3 G3 F3 F3 E3 E3"),
    bossaLine("B3 B3 C4 B3 D4 C#4 C4 B3 E4 D4 D4 C#4 C4 B3 B3 G3"),
  ],
  leadWave: "triangle",
  leadGain: 0.022,
  bassGain: 0.024,
  compGain: 0.007,
  hatEvery: 0,
  hatGain: 0.006,
  hatSteps: [0, 2, 3, 4, 6, 7],
  sing: true,
};

export const MUSIC: Record<MusicId, MusicTrack> = {
  "bug-battle": BUG_BATTLE,
  "bug-victory": BUG_VICTORY,
  gallery: GALLERY,
  "room-inn": ROOM_INN,
  "room-guild": ROOM_GUILD,
  "room-shop": ROOM_SHOP,
  "room-post": ROOM_POST,
  "room-library": ROOM_LIBRARY,
  "room-career": ROOM_CAREER,
  "christmas-day": CHRISTMAS_DAY,
  "christmas-night": {
    id: "christmas-night",
    stepSec: 0.4,
    barSteps: 6,
    lead: SILENT_LEAD,
    bass: bassFromRoots(SILENT_ROOTS, 6, "hold"),
    leadWave: "triangle",
    leadGain: 0.024,
    bassGain: 0.022,
    hatEvery: 0,
    hatGain: 0,
  },
  "winter-day": WINTER_DAY,
  "winter-night": calm(WINTER_DAY, "winter-night", WINTER_ROOTS),
  "spring-day": SPRING_DAY,
  "spring-night": calm(SPRING_DAY, "spring-night", SPRING_ROOTS),
  "summer-day": SUMMER_DAY,
  "summer-night": calm(SUMMER_DAY, "summer-night", SUMMER_ROOTS),
  "autumn-day": AUTUMN_DAY,
  "autumn-night": calm(AUTUMN_DAY, "autumn-night", AUTUMN_ROOTS),
};

/**
 * Which track fits the map now. Snow (winter) means Christmas music, except
 * in January, which gets our own winter tune. Night is the calm version.
 */
export function musicFor(season: Season, time: TimeOfDay, month: number): MusicId {
  const night = time === "night";
  if (season === "winter") {
    if (month === 0) return night ? "winter-night" : "winter-day";
    return night ? "christmas-night" : "christmas-day";
  }
  return `${season}-${night ? "night" : "day"}` as MusicId;
}

/** The town's own tunes, by season and time of day; the rooms and the Bug Hunt have theirs. */
export const isTownTrack = (id: MusicId): boolean => /^(christmas|winter|spring|summer|autumn)-/.test(id);

/** Note events per step of one loop, ready for the scheduler. */
export interface MusicEvent {
  voice: "lead" | "bass" | "comp" | "hat";
  midi: number;
  steps: number;
}

export function loopEvents(track: MusicTrack): MusicEvent[][] {
  const length = lineSteps(track.lead);
  const byStep: MusicEvent[][] = Array.from({ length }, () => []);
  const place = (line: MusicNote[], voice: "lead" | "bass" | "comp") => {
    let s = 0;
    for (const n of line) {
      if (n.midi !== null && s < length) byStep[s].push({ voice, midi: n.midi, steps: n.steps });
      s += n.steps;
    }
  };
  place(track.lead, "lead");
  place(track.bass, "bass");
  for (const line of track.comp ?? []) place(line, "comp");
  const hat = (s: number) => byStep[s].push({ voice: "hat", midi: 0, steps: 1 });
  if (track.hatSteps) {
    for (let s = 0; s < length; s++) if (track.hatSteps.includes(s % track.barSteps)) hat(s);
  } else if (track.hatEvery > 0) {
    for (let s = 0; s < length; s += track.hatEvery) hat(s);
  }
  return byStep;
}
