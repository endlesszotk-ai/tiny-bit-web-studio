/**
 * Jai's guided first catch in the lantern festival fishing game.
 * Follows the same GuideStep pattern as band/lesson.ts and darkroom/lesson.ts.
 * Pure: no React, DOM, storage, Date, or Math.random.
 */
import { FISHING_GUIDE as SAY } from "../../../data/games/fishing.ts";
import type { GuideStep } from "../guide.ts";
import type { FishingState } from "./logic.ts";

export type FishingTarget = "bobber" | "bar";

const at = (phase: FishingState["phase"]) => (s: FishingState): boolean => s.phase === phase;

export const LESSON: readonly GuideStep<FishingState, FishingTarget>[] = [
  {
    id: "cast",
    runs: true,
    say: SAY.cast,
    at: () => "main",
    done: (s) => s.phase !== "aim",
  },
  {
    id: "bite",
    when: at("bite"),
    opening: true,
    can: at("bite"),
    say: SAY.bite,
    at: () => "main",
    done: (s) => s.phase !== "bite",
  },
  {
    id: "reel",
    when: at("reel"),
    opening: true,
    runs: true,
    say: SAY.reel,
    at: () => "main",
    done: (s) => s.phase === "caught" || s.phase === "lost",
  },
];
