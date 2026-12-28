/** The darkroom's sounds. The good rocks climb a scale, one step at a time. */
import type { Note } from "../../townSound.ts";

const chord = (notes: readonly number[], d: number, g: number, gap = 0): Note[] =>
  notes.map((f, i) => ({ wave: "triangle", f, d, g, at: i * gap }));

export const SFX = {
  pick: [{ wave: "square", f: 520, d: 0.03, g: 0.02 }],
  lampOn: [
    { wave: "noise", f: 2600, d: 0.03, g: 0.06 },
    { wave: "square", f: 180, d: 0.04, g: 0.02 },
  ],
  lampOff: [{ wave: "noise", f: 1500, d: 0.05, g: 0.06 }],
  tick: [{ wave: "square", f: 1250, d: 0.02, g: 0.022 }],
  slosh: [{ wave: "noise", f: 500, f2: 1300, d: 0.2, g: 0.05 }],
  ready: [
    { wave: "triangle", f: 784, d: 0.08, g: 0.045 },
    { wave: "triangle", f: 1047, d: 0.16, g: 0.045, at: 0.08 },
  ],
  creak: [
    { wave: "sawtooth", f: 190, f2: 260, d: 0.22, g: 0.022 },
    { wave: "sawtooth", f: 260, f2: 170, d: 0.2, g: 0.022, at: 0.24 },
    { wave: "triangle", f: 880, f2: 1180, d: 0.16, g: 0.04, at: 0.5 },
  ],
  shut: [
    { wave: "noise", f: 700, f2: 200, d: 0.12, g: 0.09 },
    { wave: "triangle", f: 660, d: 0.08, g: 0.04, at: 0.12 },
    { wave: "triangle", f: 990, d: 0.12, g: 0.04, at: 0.2 },
  ],
  spoiled: [{ wave: "square", f: 420, f2: 160, d: 0.3, g: 0.03 }],
  tongs: [
    { wave: "square", f: 1700, d: 0.03, g: 0.03 },
    { wave: "square", f: 2200, d: 0.04, g: 0.025, at: 0.05 },
  ],
  perfect: [...chord([523, 659, 784, 1047], 0.36, 0.04, 0.09), ...chord([523, 784, 1047], 0.4, 0.03).map((n) => ({ ...n, at: 0.42 }))],
  pass: chord([523, 659, 784], 0.26, 0.04, 0.09),
  bad: [
    { wave: "triangle", f: 330, d: 0.18, g: 0.045 },
    { wave: "triangle", f: 262, f2: 220, d: 0.32, g: 0.045, at: 0.2 },
  ],
} satisfies Record<string, readonly Note[]>;

const SCALE = [392, 440, 523, 587, 659, 784, 880, 1047];

/** The note of the `streak`-th good rock in a row. */
export function rockNote(streak: number): Note {
  return { wave: "triangle", f: SCALE[Math.min(SCALE.length - 1, Math.max(0, streak - 1))], d: 0.14, g: 0.04 };
}
