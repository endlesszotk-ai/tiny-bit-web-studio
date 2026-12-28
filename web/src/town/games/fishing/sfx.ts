/**
 * Sounds of the lantern festival fishing game (docs/FESTIVAL_FISHING_DESIGN.md
 * section 5). Every note is at most 0.4s long and at most 0.1 gain.
 * No information is conveyed by sound alone.
 */
import type { Note } from "../../townSound.ts";

export const SFX = {
  /** Short descending whoosh as the line casts. */
  cast: [
    { wave: "noise", f: 2800, f2: 900, d: 0.14, g: 0.045 },
    { wave: "triangle", f: 520, f2: 260, d: 0.12, g: 0.03 },
  ],
  /** Soft plop when the bobber hits the water. */
  plop: [
    { wave: "triangle", f: 320, f2: 520, d: 0.08, g: 0.05 },
    { wave: "noise", f: 1600, f2: 800, d: 0.05, g: 0.025, at: 0.02 },
  ],
  /** Very quiet tick for a nibble dip. */
  nibble: [{ wave: "triangle", f: 420, f2: 340, d: 0.05, g: 0.02 }],
  /** Clear rising two-note alert when the bobber sinks. */
  bite: [
    { wave: "square", f: 659, d: 0.07, g: 0.05 },
    { wave: "square", f: 988, d: 0.12, g: 0.055, at: 0.08 },
  ],
  /** Short warning once when entering red tension. */
  red: [
    { wave: "square", f: 262, f2: 220, d: 0.09, g: 0.045 },
  ],
  /** Water splash during fight or hook. */
  splash: [
    { wave: "noise", f: 2400, f2: 1100, d: 0.16, g: 0.045 },
    { wave: "triangle", f: 240, f2: 180, d: 0.1, g: 0.03, at: 0.02 },
  ],
  /** Low falling sound when a fish dives. */
  dive: [
    { wave: "triangle", f: 220, f2: 110, d: 0.24, g: 0.05 },
    { wave: "noise", f: 900, f2: 400, d: 0.14, g: 0.03, at: 0.06 },
  ],
  /** Short rising whoosh and splash when a fish leaps. */
  leap: [
    { wave: "triangle", f: 300, f2: 680, d: 0.14, g: 0.045 },
    { wave: "noise", f: 2400, f2: 1000, d: 0.16, g: 0.045, at: 0.1 },
  ],
  /** Rising roll before revealing a rare or legendary catch. */
  rise: [
    { wave: "triangle", f: 262, d: 0.12, g: 0.04 },
    { wave: "triangle", f: 330, d: 0.12, g: 0.045, at: 0.1 },
    { wave: "triangle", f: 392, d: 0.12, g: 0.05, at: 0.2 },
    { wave: "triangle", f: 523, d: 0.2, g: 0.055, at: 0.3 },
  ],
  /** Caught a common/uncommon fish (tier 1-2). */
  caught: [
    { wave: "triangle", f: 523, d: 0.1, g: 0.05 },
    { wave: "triangle", f: 659, d: 0.1, g: 0.05, at: 0.09 },
    { wave: "triangle", f: 784, d: 0.22, g: 0.055, at: 0.18 },
  ],
  /** Caught a rare/legendary fish (tier 3-4): longer fanfare. */
  rare: [
    { wave: "triangle", f: 523, d: 0.09, g: 0.05 },
    { wave: "triangle", f: 659, d: 0.09, g: 0.05, at: 0.09 },
    { wave: "triangle", f: 784, d: 0.09, g: 0.055, at: 0.18 },
    { wave: "triangle", f: 1047, d: 0.3, g: 0.06, at: 0.27 },
    { wave: "square", f: 1319, d: 0.28, g: 0.035, at: 0.36 },
  ],
  /** Lost the fish (early, late, or snapped). */
  lost: [
    { wave: "square", f: 349, f2: 262, d: 0.14, g: 0.035 },
    { wave: "square", f: 247, f2: 175, d: 0.22, g: 0.035, at: 0.15 },
  ],
  /** Put a fish into the bucket. */
  keep: [
    { wave: "triangle", f: 440, f2: 660, d: 0.08, g: 0.045 },
    { wave: "triangle", f: 880, d: 0.12, g: 0.04, at: 0.08 },
  ],
  /** Released a fish back into the pond. */
  release: [
    { wave: "triangle", f: 520, f2: 390, d: 0.12, g: 0.04 },
    { wave: "noise", f: 1800, f2: 900, d: 0.08, g: 0.025, at: 0.06 },
  ],
} satisfies Record<string, Note[]>;
