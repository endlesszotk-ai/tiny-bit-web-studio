/** The postcard's sounds. */
import type { Note } from "../../townSound.ts";

export const SFX = {
  shutter: [
    { wave: "noise", f: 4200, d: 0.03, g: 0.09 },
    { wave: "square", f: 900, d: 0.02, g: 0.03 },
    { wave: "noise", f: 2400, d: 0.05, g: 0.08, at: 0.07 },
  ],
  wind: [{ wave: "noise", f: 1800, f2: 2600, d: 0.12, g: 0.03, at: 0.3 }],
  peak: [
    { wave: "triangle", f: 1047, d: 0.09, g: 0.045, at: 0.12 },
    { wave: "triangle", f: 1319, d: 0.09, g: 0.045, at: 0.2 },
    { wave: "triangle", f: 1568, d: 0.2, g: 0.045, at: 0.28 },
  ],
  catch: [
    { wave: "triangle", f: 784, d: 0.08, g: 0.04, at: 0.12 },
    { wave: "triangle", f: 1047, d: 0.12, g: 0.04, at: 0.2 },
  ],
  paper: [{ wave: "noise", f: 1600, f2: 3000, d: 0.09, g: 0.035 }],
  cats: [
    { wave: "square", f: 880, f2: 1240, d: 0.09, g: 0.018 },
    { wave: "square", f: 990, f2: 1400, d: 0.1, g: 0.018, at: 0.14 },
  ],
  steps: [
    { wave: "noise", f: 900, d: 0.03, g: 0.05 },
    { wave: "noise", f: 900, d: 0.03, g: 0.05, at: 0.1 },
    { wave: "noise", f: 900, d: 0.03, g: 0.05, at: 0.2 },
  ],
  flutter: [
    { wave: "triangle", f: 1175, f2: 1480, d: 0.1, g: 0.03 },
    { wave: "triangle", f: 1480, f2: 1760, d: 0.12, g: 0.03, at: 0.12 },
  ],
  gust: [{ wave: "noise", f: 400, f2: 1100, d: 0.4, g: 0.05 }],
  pose: [{ wave: "noise", f: 3200, f2: 900, d: 0.1, g: 0.07 }],
  full: [523, 659, 784, 1047, 1319].map((f, i): Note => ({ wave: "triangle", f, d: i === 4 ? 0.4 : 0.14, g: 0.05, at: 0.5 + i * 0.13 })),
  thud: [
    { wave: "square", f: 120, f2: 55, d: 0.14, g: 0.09 },
    { wave: "noise", f: 900, f2: 200, d: 0.12, g: 0.1 },
  ],
  land: [
    { wave: "triangle", f: 659, d: 0.1, g: 0.045, at: 0.16 },
    { wave: "triangle", f: 880, d: 0.1, g: 0.045, at: 0.25 },
    { wave: "triangle", f: 1319, d: 0.3, g: 0.045, at: 0.34 },
  ],
  miss: [{ wave: "triangle", f: 330, f2: 247, d: 0.2, g: 0.04, at: 0.14 }],
} satisfies Record<string, readonly Note[]>;
