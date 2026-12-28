/**
 * Every mini-game in town, one per walk-in room (docs/MINIGAMES_SPEC.md). Pure.
 * A game's own files flip its `ready`; nobody edits this list to add a game.
 */
import type { InteriorId } from "../interiors.ts";
import { meta as band } from "./band/meta.ts";
import { meta as coffee } from "./coffee/meta.ts";
import { meta as darkroom } from "./darkroom/meta.ts";
import { meta as fitscreen } from "./fitscreen/meta.ts";
import { meta as orders } from "./orders/meta.ts";
import { meta as postcard } from "./postcard/meta.ts";
import { meta as shopfront } from "./shopfront/meta.ts";

export type GameId = "coffee" | "darkroom" | "postcard" | "orders" | "fitscreen" | "shopfront" | "band";
/** The place a game is played in, and the stamp it earns. */
export type GameRoom = InteriorId | "gallery";

export interface GameMeta {
  id: GameId;
  room: GameRoom;
  /** While false the room shows no object, star, prompt or button for it. */
  ready: boolean;
  title: string;
  /** The button in Jai's text box. */
  playLabel: string;
  /** The prompt over the object that starts it. */
  playHint: string;
  /** The stamp in the game's top bar, once earned. */
  stampBar: string;
  /** Said on the result that earns the stamp. */
  stampEarned: string;
  /** The best score is the smallest number, not the largest. */
  lowIsBest?: true;
}

export const GAMES: Readonly<Record<GameId, GameMeta>> = {
  coffee,
  darkroom,
  postcard,
  orders,
  fitscreen,
  shopfront,
  band,
};

export const GAME_IDS = Object.keys(GAMES) as GameId[];

/** The game behind a room's door that can be played now, if any. */
export function readyGame(room: GameRoom): GameMeta | null {
  return GAME_IDS.map((id) => GAMES[id]).find((g) => g.room === room && g.ready) ?? null;
}

/** The better of the stored best and a new score. */
export function betterScore(game: Pick<GameMeta, "lowIsBest">, best: number | null, score: number): number {
  if (best === null) return score;
  return game.lowIsBest ? Math.min(best, score) : Math.max(best, score);
}
