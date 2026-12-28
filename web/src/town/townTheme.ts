/**
 * A visitor's own song from the inn as the town's theme (Owner, 2026-12-25: "อยากให้เลือก
 * เพลงที่สร้างเอาไปบรรเลงเป็นเพลงตีมเมืองแทนได้"). Kept on this device only. The notes are
 * the player's, untouched; so that eight steps can be heard for minutes, instruments and the
 * guests' parts leave and come back over eight rounds. Pure: no React, no storage, no audio.
 */
import { BARS, STEPS, TEMPOS, stepSeconds, type GuestId, type Song } from "./games/band/logic.ts";
import { VOICES, guestNotes, secondVoice, voiceNotes, type Voice } from "./games/band/sfx.ts";
import type { Note } from "./townSound.ts";

export const THEME_KEY = "tinybit-town-song";

export interface TownTheme {
  song: Song;
  /** Index into TEMPOS. */
  tempo: number;
  /** Off: the town plays its own music, and the song waits here. */
  on: boolean;
}

/** Whether a song has anything to play. */
export const hasSound = (song: Song): boolean => song.tune.some((n) => n !== null) || [song.drum, song.shaker, song.bass].some((row) => row.includes(true));

const hits = (row: readonly boolean[]): string => row.map((on) => (on ? "x" : ".")).join("");

export function themeValue({ song, tempo, on }: TownTheme): string {
  const { drum, shaker, bass, tune } = song;
  return JSON.stringify({ v: 1, on, tempo, drum: hits(drum), shaker: hits(shaker), bass: hits(bass), tune: tune.map((n) => n ?? ".").join("") });
}

/** The stored song, notes counted from the lowest, so a song of five rows reads as it was; anything broken reads as none. Never throws. */
export function parseTheme(raw: string | null): TownTheme | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Record<string, unknown> | null;
    if (typeof data !== "object" || data === null || data.v !== 1) return null;
    const row = (name: string): boolean[] => {
      const text = data[name];
      if (typeof text !== "string" || !/^[x.]{8}$/.test(text)) throw new Error(name);
      return [...text].map((c) => c === "x");
    };
    const { tune, tempo, on } = data;
    if (typeof tune !== "string" || !/^[0-5.]{8}$/.test(tune)) return null;
    if (typeof tempo !== "number" || !Object.hasOwn(TEMPOS, tempo) || typeof on !== "boolean") return null;
    const song: Song = { drum: row("drum"), shaker: row("shaker"), bass: row("bass"), tune: [...tune].map((c) => (c === "." ? null : Number(c))) };
    return hasSound(song) ? { song, tempo, on } : null;
  } catch {
    return null;
  }
}

export const sameSong = (a: TownTheme | null, song: Song, tempo: number): boolean =>
  a !== null && themeValue({ ...a, on: true }) === themeValue({ song, tempo, on: true });

/** Who plays in each round of four bars. The whole takes about a minute. */
const ROUNDS: readonly { voices: readonly Voice[]; guests: readonly GuestId[]; second?: true }[] = [
  { voices: VOICES, guests: ["jai"] },
  { voices: VOICES, guests: ["mage", "warrior"] },
  { voices: ["drum", "shaker", "bass"], guests: ["jai", "mage"] },
  { voices: ["bass", "tune"], guests: ["jai"] },
  { voices: VOICES, guests: ["warrior", "archer"] },
  { voices: ["shaker", "tune"], guests: ["mage", "jai"] },
  { voices: ["drum", "bass"], guests: ["jai", "archer", "warrior"] },
  { voices: VOICES, guests: ["mage", "jai", "warrior"], second: true },
];

export interface ThemeLoop {
  stepSec: number;
  steps: readonly (readonly Note[])[];
}

/** One turn of all eight rounds, step by step. */
export function themeLoop({ song, tempo }: TownTheme): ThemeLoop {
  const steps = ROUNDS.flatMap(({ voices, guests, second }, round) => {
    // With only a drum on the grid, a round without drums would have none of the player's song.
    const own = voices.some((v) => song[v].some((x) => x !== null && x !== false)) ? voices : VOICES;
    return Array.from({ length: BARS * STEPS }, (_, i) => {
      const beat = round * BARS * STEPS + i;
      return [
        ...own.flatMap((v) => voiceNotes(song, v, beat)),
        ...guests.flatMap((g) => guestNotes(g, beat)),
        ...(second ? secondVoice(song, beat) : []),
      ];
    });
  });
  return { stepSec: stepSeconds(tempo), steps };
}

// --------------------------------------------------------------- loudness

const FLOOR = 0.0001;

/** Energy of one note as the ear counts it (roughly K-weighted), as measured on the rendered sound of each kind. */
function energy({ wave, f, d, g, sing, highpass }: Note): number {
  const shape = wave === "square" ? 1 : wave === "noise" ? (highpass ? 1.15 : 0.05) : 1 / 3;
  const fade = sing ? 0.6 : 1 / (2 * Math.log(g / FLOOR));
  // Little is heard of what lies under 100 Hz; from 1.5 kHz up it counts for more.
  const ear = wave === "noise" ? 1 : (f / Math.hypot(f, 60)) ** 4 * (1 + 1.5 * Math.min(1, (f / 2000) ** 2));
  return g * g * d * shape * fade * ear;
}

/** Mean power of a loop; its square root is what a gain has to match. */
export const loopPower = ({ stepSec, steps }: ThemeLoop): number =>
  steps.reduce((sum, notes) => sum + notes.reduce((n, note) => n + energy(note), 0), 0) / (steps.length * stepSec);

/** A song of drums and chords measures a little over the sum above; fitted to rendered sound (within 1 dB, 2026-12-25). */
const FIT = 0.86;

/** The gain that makes one loop as loud as the other. */
export const matchGain = (loop: ThemeLoop, as: ThemeLoop): number => Math.min(1.5, FIT * Math.sqrt(loopPower(as) / loopPower(loop)));
