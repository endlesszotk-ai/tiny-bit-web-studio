/** The tavern band's instruments and what the dancing guests add; all our own. */
import { midiToHz } from "../../townMusic.ts";
import type { Note } from "../../townSound.ts";
import { BARS, GUESTS, STEPS, dancers, inParty, stepSeconds, type BandState, type GuestId, type RowId, type Song } from "./logic.ts";

/** C D E G A C, from the C over middle C to the next: any two of them sound well together. */
export const TUNE_MIDI: readonly number[] = [72, 74, 76, 79, 81, 84];
/** The bass follows the bar round C, A minor, F and G; no root under 110 Hz, so a phone can play it. */
export const ROOTS: readonly number[] = [48, 45, 53, 55];
/** The chord over each root, for the guests' own parts. */
export const CHORDS: readonly (readonly number[])[] = [
  [60, 64, 67],
  [57, 60, 64],
  [60, 65, 69],
  [59, 62, 67],
];

export const SFX = {
  drum: [
    { wave: "triangle", f: 170, f2: 60, d: 0.16, g: 0.1 },
    { wave: "noise", f: 900, d: 0.03, g: 0.05 },
  ],
  shaker: [
    { wave: "noise", f: 6500, d: 0.05, g: 0.045, highpass: true },
    { wave: "square", f: 2637, d: 0.04, g: 0.008 },
  ],
  bass: [{ wave: "triangle", f: 130.81, d: 0.24, g: 0.09 }],
  tune: [
    { wave: "square", f: 523.25, d: 0.18, g: 0.04 },
    { wave: "triangle", f: 523.25, d: 0.26, g: 0.05 },
  ],
  clap: [
    { wave: "noise", f: 1900, d: 0.02, g: 0.05, highpass: true },
    { wave: "noise", f: 1900, d: 0.07, g: 0.06, highpass: true, at: 0.018 },
  ],
  meow: [
    { wave: "triangle", f: 620, f2: 900, d: 0.1, g: 0.05 },
    { wave: "triangle", f: 900, f2: 560, d: 0.16, g: 0.05, at: 0.1 },
  ],
  up: [
    { wave: "triangle", f: 659.25, d: 0.1, g: 0.07 },
    { wave: "triangle", f: 1046.5, d: 0.18, g: 0.07, at: 0.08 },
  ],
  off: [{ wave: "triangle", f: 260, f2: 200, d: 0.05, g: 0.04 }],
  house: [
    { wave: "square", f: 523.25, d: 0.1, g: 0.045 },
    { wave: "square", f: 659.25, d: 0.1, g: 0.045, at: 0.09 },
    { wave: "square", f: 783.99, d: 0.1, g: 0.045, at: 0.18 },
    { wave: "square", f: 1046.5, d: 0.36, g: 0.05, at: 0.27 },
    { wave: "triangle", f: 523.25, d: 0.38, g: 0.07, at: 0.27 },
  ],
} satisfies Record<string, readonly Note[]>;

const pitch = (notes: readonly Note[], hz: number): Note[] => notes.map((n) => ({ ...n, f: hz }));
const soft = (midi: number, d: number, g: number): Note => ({ wave: "triangle", f: midiToHz(midi), d, g });

const barOf = (beat: number): number => Math.floor(beat / STEPS) % BARS;

/** Root for the first half of a bar, then its fifth, then the octave. */
export function bassMidi(beat: number): number {
  const step = beat % STEPS;
  return ROOTS[barOf(beat)] + (step < 4 ? 0 : step < 6 ? 7 : 12);
}

/** One cell heard on its own, as the finger puts it down. */
export function cellNotes(row: RowId, beat: number): readonly Note[] {
  if (typeof row === "number") return pitch(SFX.tune, midiToHz(TUNE_MIDI[row]));
  return row === "bass" ? pitch(SFX.bass, midiToHz(bassMidi(beat))) : SFX[row];
}

export const VOICES = ["drum", "shaker", "bass", "tune"] as const;
export type Voice = (typeof VOICES)[number];

/** What one instrument of the player's own grid plays on this beat. */
export function voiceNotes(song: Song, voice: Voice, beat: number): readonly Note[] {
  const step = beat % STEPS;
  if (voice !== "tune") return song[voice][step] ? cellNotes(voice, beat) : [];
  const note = song.tune[step];
  return note === null ? [] : cellNotes(note as RowId, beat);
}

/** The part a guest adds while dancing. */
export function guestNotes(guest: GuestId, beat: number): readonly Note[] {
  const step = beat % STEPS;
  const bar = barOf(beat);
  switch (guest) {
    case "warrior":
      return step % 4 === 2 ? SFX.clap : [];
    case "archer":
      return step % 2 === 1 ? [{ wave: "noise", f: 8000, d: 0.03, g: 0.02, highpass: true }] : [];
    case "mage":
      return step % 2 === 0 ? [soft(CHORDS[bar][(step / 2) % 3] + 12, 0.2, 0.025)] : [];
    case "jai":
      return step % 4 === 0 ? CHORDS[bar].map((midi) => soft(midi, 0.38, 0.018)) : [];
    case "cat":
      return step === STEPS - 1 && bar === BARS - 1 ? SFX.meow : [];
  }
}

/** The second voice of a full house, a step of the scale above the melody. */
export function secondVoice(song: Song, beat: number): readonly Note[] {
  const note = song.tune[beat % STEPS];
  return note === null ? [] : [soft(TUNE_MIDI[(note + 2) % 5] + (note > 2 ? 12 : 0), 0.24, 0.04)];
}

const PART_ORDER: readonly GuestId[] = ["warrior", "archer", "mage", "jai", "cat"];

/** Everything heard on a beat: the grid, a part from each guest who dances, and a second voice at a full house. */
export function beatNotes(state: BandState, beat: number): Note[] {
  const { song, wishes } = state;
  const step = beat % STEPS;
  const up = dancers(song, wishes);
  const notes: Note[] = VOICES.flatMap((voice) => voiceNotes(song, voice, beat));
  for (const guest of PART_ORDER) if (up[GUESTS.indexOf(guest)]) notes.push(...guestNotes(guest, beat));
  // One guest to go: a roll that wants to be let out.
  if (!state.full && up.filter(Boolean).length === up.length - 1) {
    const roll = { wave: "noise", f: 1400, d: 0.04, highpass: true } as const;
    notes.push({ ...roll, g: 0.012 + 0.004 * step }, { ...roll, g: 0.014 + 0.004 * step, at: stepSeconds(state.tempo) / 2 });
  }
  if (inParty({ ...state, beat })) notes.push(...secondVoice(song, beat));
  return notes;
}
