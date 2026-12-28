/** Sounds of the orders game; short and quiet like the rest of the town. */
import type { Note } from "../../townSound.ts";

const bell = (f: number, at = 0): Note[] => [
  { wave: "triangle", f, d: 0.3, g: 0.05, at },
  { wave: "triangle", f: f * 2.01, d: 0.18, g: 0.018, at },
];

export const SFX = {
  /** A customer speaks and the pen runs. */
  receive: [
    { wave: "square", f: 330, f2: 420, d: 0.06, g: 0.025 },
    { wave: "noise", f: 3200, d: 0.04, g: 0.03, at: 0.1 },
    { wave: "noise", f: 2600, d: 0.05, g: 0.03, at: 0.18 },
    { wave: "noise", f: 3400, d: 0.04, g: 0.03, at: 0.27 },
  ],
  fix: [
    { wave: "noise", f: 2400, d: 0.05, g: 0.05 },
    { wave: "triangle", f: 660, f2: 880, d: 0.1, g: 0.045, at: 0.05 },
  ],
  fine: [{ wave: "square", f: 220, f2: 196, d: 0.07, g: 0.022 }],
  /** The slip into the kitchen, and fat in the pan. */
  send: [
    { wave: "square", f: 700, f2: 300, d: 0.09, g: 0.022 },
    { wave: "noise", f: 5200, f2: 3800, d: 0.36, g: 0.03, at: 0.16 },
  ],
  serve: bell(1319),
  back: [
    { wave: "square", f: 311, d: 0.1, g: 0.028 },
    { wave: "square", f: 233, d: 0.18, g: 0.028, at: 0.12 },
  ],
  gone: [{ wave: "square", f: 392, f2: 196, d: 0.24, g: 0.026 }],
  ask: [
    { wave: "square", f: 784, d: 0.05, g: 0.024 },
    { wave: "square", f: 988, d: 0.07, g: 0.024, at: 0.07 },
  ],
  over: [
    { wave: "square", f: 349, d: 0.12, g: 0.028 },
    { wave: "square", f: 330, d: 0.12, g: 0.028, at: 0.13 },
    { wave: "square", f: 311, d: 0.3, g: 0.028, at: 0.26 },
  ],
  /** The lever, then the lamps one after another. */
  lever: [
    { wave: "noise", f: 500, d: 0.09, g: 0.09 },
    { wave: "triangle", f: 110, f2: 70, d: 0.18, g: 0.08 },
    { wave: "triangle", f: 523, d: 0.16, g: 0.045, at: 0.5 },
    { wave: "triangle", f: 659, d: 0.16, g: 0.045, at: 0.8 },
    { wave: "triangle", f: 784, d: 0.16, g: 0.045, at: 1.1 },
    { wave: "triangle", f: 1047, d: 0.34, g: 0.05, at: 1.4 },
  ],
  win: [
    { wave: "square", f: 523, d: 0.09, g: 0.03 },
    { wave: "square", f: 659, d: 0.09, g: 0.03, at: 0.09 },
    { wave: "square", f: 784, d: 0.09, g: 0.03, at: 0.18 },
    { wave: "square", f: 1047, d: 0.3, g: 0.032, at: 0.27 },
    { wave: "triangle", f: 523, d: 0.32, g: 0.05, at: 0.27 },
  ],
  lose: [
    { wave: "square", f: 440, f2: 330, d: 0.16, g: 0.028 },
    { wave: "square", f: 330, f2: 196, d: 0.3, g: 0.028, at: 0.17 },
  ],
} satisfies Record<string, Note[]>;

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

/** Mending without a slip climbs a scale. */
export function streakNote(streak: number): Note[] {
  return [
    { wave: "noise", f: 2400, d: 0.04, g: 0.04 },
    { wave: "triangle", f: 523 * 2 ** (SCALE[Math.min(Math.max(streak, 1) - 1, SCALE.length - 1)] / 12), d: 0.16, g: 0.048, at: 0.03 },
  ];
}

/** The system's own small bells, so quiet that thirty of them are a pleasant rain. */
export const systemBell = (n: number): Note[] => [{ wave: "triangle", f: [1319, 1568, 1760, 2093][n % 4], d: 0.12, g: 0.016 }];
