/** Sounds of the shopfront game: wood, a doorbell and feet; short and quiet. */
import type { Note } from "../../townSound.ts";

/** The doorbell climbs a step with everyone who comes in without a break. */
const BELL = [784, 880, 988, 1047, 1175, 1319, 1397, 1568] as const;
export const bell = (streak: number): Note[] => {
  const f = BELL[Math.min(Math.max(streak, 1), BELL.length) - 1];
  return [
    { wave: "square", f, d: 0.06, g: 0.024 },
    { wave: "square", f: f * 1.5, d: 0.14, g: 0.022, at: 0.07 },
  ];
};

export const SFX = {
  /** A card knocked into its place. */
  hang: [
    { wave: "triangle", f: 240, f2: 150, d: 0.07, g: 0.09 },
    { wave: "noise", f: 1500, d: 0.03, g: 0.05 },
  ],
  part: [{ wave: "triangle", f: 520, f2: 640, d: 0.04, g: 0.04 }],
  open: [
    { wave: "square", f: 523, d: 0.07, g: 0.026 },
    { wave: "square", f: 659, d: 0.07, g: 0.026, at: 0.08 },
    { wave: "square", f: 784, d: 0.16, g: 0.028, at: 0.16 },
  ],
  /** Somebody saw the right thing. */
  yes: [{ wave: "triangle", f: 660, f2: 780, d: 0.05, g: 0.035 }],
  no: [
    { wave: "triangle", f: 330, f2: 262, d: 0.14, g: 0.055 },
    { wave: "triangle", f: 262, f2: 196, d: 0.18, g: 0.055, at: 0.15 },
  ],
  news: [
    { wave: "square", f: 659, d: 0.06, g: 0.028 },
    { wave: "square", f: 988, d: 0.12, g: 0.028, at: 0.08 },
  ],
  wind: [
    { wave: "noise", f: 500, d: 0.35, g: 0.06 },
    { wave: "triangle", f: 200, f2: 110, d: 0.1, g: 0.08, at: 0.22 },
  ],
  save: [
    { wave: "square", f: 1047, d: 0.05, g: 0.028 },
    { wave: "square", f: 1319, d: 0.05, g: 0.028, at: 0.05 },
    { wave: "square", f: 1568, d: 0.12, g: 0.028, at: 0.1 },
  ],
  cheer: [
    { wave: "square", f: 523, d: 0.08, g: 0.03 },
    { wave: "square", f: 659, d: 0.08, g: 0.03, at: 0.08 },
    { wave: "square", f: 784, d: 0.08, g: 0.03, at: 0.16 },
    { wave: "square", f: 1047, d: 0.28, g: 0.032, at: 0.24 },
    { wave: "triangle", f: 262, d: 0.3, g: 0.05, at: 0.24 },
  ],
  quiet: [
    { wave: "triangle", f: 440, f2: 415, d: 0.14, g: 0.05 },
    { wave: "triangle", f: 370, f2: 294, d: 0.24, g: 0.05, at: 0.16 },
  ],
} satisfies Record<string, Note[]>;
