/** The espresso game's own sounds; the rest are the town's (townSound.ts). */
import type { Note } from "../townSound.ts";

/** One tick for every 5 g in the cup, rising towards the stop. */
export function pourTick(grams: number): Note[] {
  return [{ wave: "triangle", f: 420 + grams * 14, d: 0.05, g: 0.035 }];
}
