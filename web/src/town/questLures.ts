/**
 * In-scene lures shown before each lantern quest is accepted:
 * a runaway flower darting behind the flower cart, paw prints (in catThief.ts),
 * and a bobbing float on the pond. Pure: no DOM or storage.
 */
import { questStatus, type QuestSave } from "./lanternQuest.ts";
import { TOWN_FLOWER_CART } from "./townMap.ts";

export interface ActiveLures {
  readonly flower: boolean;
  readonly paws: boolean;
  readonly bobber: boolean;
}

export interface FlowerLurePose {
  readonly x: number;
  readonly y: number;
  readonly hopping: boolean;
}

export function activeLures(q: QuestSave): ActiveLures {
  if (q.lit) return { flower: false, paws: false, bobber: false };
  return {
    flower: questStatus(q, "flowers") === "new",
    paws: questStatus(q, "invites") === "new",
    bobber: questStatus(q, "fish") === "new",
  };
}

const FLOWER_LOOP_S = 7;
const FLOWER_HIDE_END_S = 4;
const FLOWER_OUT_END_S = 5;
const FLOWER_STOP_END_S = 5.8;
const FLOWER_BACK_END_S = 6.8;

/** Tile y slightly above TOWN_FLOWER_CART's base so the flower sorts behind it. */
const FLOWER_LURE_Y = TOWN_FLOWER_CART.y - 0.15;
const FLOWER_START_X = TOWN_FLOWER_CART.x + TOWN_FLOWER_CART.w - 0.7;
const FLOWER_END_X = TOWN_FLOWER_CART.x + TOWN_FLOWER_CART.w + 1.8;
const FLOWER_REDUCED_X = TOWN_FLOWER_CART.x + TOWN_FLOWER_CART.w - 0.35;

/**
 * Position of the darting flower lure at `clock` seconds, or null while
 * hidden behind the flower cart. Reduced motion shows one fixed pose.
 */
export function flowerLureAt(clock: number, reduced: boolean): FlowerLurePose | null {
  if (reduced) {
    return { x: FLOWER_REDUCED_X, y: FLOWER_LURE_Y, hopping: false };
  }
  const t = ((clock % FLOWER_LOOP_S) + FLOWER_LOOP_S) % FLOWER_LOOP_S;
  if (t < FLOWER_HIDE_END_S || t >= FLOWER_BACK_END_S) return null;
  if (t < FLOWER_OUT_END_S) {
    const k = (t - FLOWER_HIDE_END_S) / (FLOWER_OUT_END_S - FLOWER_HIDE_END_S);
    return { x: FLOWER_START_X + (FLOWER_END_X - FLOWER_START_X) * k, y: FLOWER_LURE_Y, hopping: true };
  }
  if (t < FLOWER_STOP_END_S) {
    return { x: FLOWER_END_X, y: FLOWER_LURE_Y, hopping: false };
  }
  const k = (t - FLOWER_STOP_END_S) / (FLOWER_BACK_END_S - FLOWER_STOP_END_S);
  return { x: FLOWER_END_X + (FLOWER_START_X - FLOWER_END_X) * k, y: FLOWER_LURE_Y, hopping: true };
}
