/** The guild game's own sounds: hammer, wall, pop-up, cat. */
import type { Note } from "../../townSound.ts";
import type { FitEvent } from "./logic.ts";

/** C D E G A: one step up for each block that fits, so a full screen climbs a scale. */
const FIT_SCALE = [523.25, 587.33, 659.25, 783.99, 880];

export const SFX = {
  clang: [
    { wave: "noise", f: 4200, d: 0.04, g: 0.07, highpass: true },
    { wave: "square", f: 330, f2: 262, d: 0.07, g: 0.05 },
    { wave: "triangle", f: 1320, d: 0.12, g: 0.03 },
  ],
  fit: [
    { wave: "triangle", f: FIT_SCALE[0], d: 0.16, g: 0.08, at: 0.03 },
    { wave: "square", f: FIT_SCALE[0] * 2, d: 0.08, g: 0.025, at: 0.03 },
  ],
  small: [{ wave: "square", f: 300, f2: 150, d: 0.14, g: 0.05 }],
  spring: [{ wave: "triangle", f: 180, f2: 720, d: 0.2, g: 0.08 }],
  pop: [{ wave: "square", f: 700, f2: 950, d: 0.05, g: 0.05 }],
  popOff: [
    { wave: "square", f: 500, f2: 1500, d: 0.18, g: 0.05 },
    { wave: "noise", f: 3000, d: 0.08, g: 0.05 },
  ],
  popIn: [
    { wave: "square", f: 880, d: 0.06, g: 0.05 },
    { wave: "square", f: 660, d: 0.09, g: 0.05, at: 0.07 },
  ],
  cat: [
    { wave: "triangle", f: 620, f2: 880, d: 0.1, g: 0.07 },
    { wave: "triangle", f: 880, f2: 520, d: 0.18, g: 0.07, at: 0.1 },
  ],
  turn: [
    { wave: "sawtooth", f: 220, f2: 660, d: 0.22, g: 0.04 },
    { wave: "triangle", f: 440, f2: 1320, d: 0.22, g: 0.05 },
  ],
  step: [{ wave: "noise", f: 260, d: 0.07, g: 0.06 }],
  slam: [
    { wave: "noise", f: 500, d: 0.2, g: 0.1 },
    { wave: "triangle", f: 110, f2: 55, d: 0.24, g: 0.1 },
  ],
  chord: [
    { wave: "triangle", f: 523.25, d: 0.38, g: 0.05, at: 0.06 },
    { wave: "triangle", f: 659.25, d: 0.36, g: 0.05, at: 0.1 },
    { wave: "triangle", f: 783.99, d: 0.34, g: 0.05, at: 0.14 },
    { wave: "triangle", f: 1046.5, d: 0.36, g: 0.05, at: 0.18 },
  ],
  crush: [
    { wave: "noise", f: 1800, d: 0.18, g: 0.09 },
    { wave: "square", f: 240, f2: 80, d: 0.26, g: 0.06 },
  ],
  win: [
    { wave: "square", f: 523.25, d: 0.1, g: 0.05 },
    { wave: "square", f: 659.25, d: 0.1, g: 0.05, at: 0.1 },
    { wave: "square", f: 783.99, d: 0.1, g: 0.05, at: 0.2 },
    { wave: "square", f: 1046.5, d: 0.34, g: 0.06, at: 0.3 },
    { wave: "triangle", f: 523.25, d: 0.38, g: 0.07, at: 0.3 },
  ],
  lose: [
    { wave: "triangle", f: 392, f2: 370, d: 0.16, g: 0.07 },
    { wave: "triangle", f: 330, f2: 311, d: 0.16, g: 0.07, at: 0.17 },
    { wave: "triangle", f: 262, f2: 131, d: 0.38, g: 0.07, at: 0.34 },
  ],
} satisfies Record<string, readonly Note[]>;

const pitched = (notes: readonly Note[], by: number): Note[] =>
  notes.map((n) => ({ ...n, f: n.wave === "noise" ? n.f : n.f * by, f2: n.f2 && n.f2 * by }));

/** What one event sounds like. */
export function soundOf(event: FitEvent): readonly Note[] {
  switch (event.kind) {
    case "hit": {
      const clang = pitched(SFX.clang, 1 + event.row * 0.09);
      if (event.to > event.from) return [...clang, ...SFX.spring];
      if (event.fit === "small") return [...clang, ...SFX.small];
      if (event.fit === "exact") return [...clang, ...pitched(SFX.fit, FIT_SCALE[Math.max(0, event.fits - 1)] / FIT_SCALE[0])];
      return clang;
    }
    case "popHit":
      return SFX.pop;
    case "popOff":
      return SFX.popOff;
    case "popIn":
      return SFX.popIn;
    case "cat":
      return SFX.cat;
    case "flip":
      return SFX.turn;
    case "screen":
      return event.turn ? SFX.turn : SFX.step;
    case "land":
      return event.lost || event.fits.includes("over") ? [...SFX.slam, ...SFX.crush] : event.clean ? [...SFX.slam, ...SFX.chord] : SFX.slam;
    case "end":
      return event.won ? SFX.win : SFX.lose;
    default:
      return [];
  }
}
