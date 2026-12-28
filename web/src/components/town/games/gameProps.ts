import type { ReactNode } from "react";
import type { GameMeta, GameRoom } from "@/town/games/registry";
import type { TownArt } from "@/town/townArt";
import type { Season } from "@/town/townLogic";

/** What GameHost hands to every mini-game. */
export interface GameProps {
  meta: GameMeta;
  /** This game's stamp is already earned. */
  stamped: boolean;
  /** Every stamp earned in town, this game's included. */
  stamps: readonly GameRoom[];
  best: number | null;
  /** All of the game's dice; repeatable with `?gseed=123`. */
  rand: () => number;
  /** The slow pace, one choice shared by all games and remembered. */
  slow: boolean;
  onSlow: (slow: boolean) => void;
  /** The steps of the guided play this visitor has had (`useGuide`). */
  taught: readonly string[];
  onTaught: (steps: readonly string[]) => void;
  onStamp: () => void;
  /** Any finished score; the better one is kept. */
  onBest: (score: number) => void;
  onClose: () => void;
  /** Jai's picture in this room's clothes. */
  portrait: ReactNode;
  art: TownArt;
  heroIndex: number;
  season: Season;
  night: boolean;
}
