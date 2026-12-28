"use client";

/**
 * Opens a mini-game over its room: loads it, hands it the art and dice, and
 * keeps its stamp, best score and the shared slow pace on this device.
 */
import dynamic from "next/dynamic";
import { useCallback, useState, type ComponentType, type ReactNode } from "react";
import type { GameProps } from "./gameProps";
import { mulberry32, parseGameSeed } from "@/town/games/kit";
import type { GameId, GameMeta } from "@/town/games/registry";
import type { TownArt } from "@/town/townArt";
import { BOOK_KEY, earnedPlaces, parseBook, townWeather } from "@/town/stampBook";
import { BUG_HUNT_KEY } from "@/town/bugHunt/questRun";
import { parseTownDebug, tintFor } from "@/town/townLogic";
import { BEST_KEY, bestValue, parseBest, parseSlow, parseStamps, parseTaught, type Taught, SLOW_KEY, STAMP_KEY, stampsValue, TAUGHT_KEY, taughtValue } from "@/town/townSave";
import styles from "./GameShell.module.css";

function GameLoading() {
  return (
    <div className={styles.loading} role="status">
      กำลังโหลดเกม…
    </div>
  );
}

// Each game loads only once it is started.
const VIEWS: Readonly<Record<GameId, ComponentType<GameProps>>> = {
  coffee: dynamic(() => import("./CoffeeGame"), { ssr: false, loading: GameLoading }),
  darkroom: dynamic(() => import("./DarkroomGame"), { ssr: false, loading: GameLoading }),
  postcard: dynamic(() => import("./PostcardGame"), { ssr: false, loading: GameLoading }),
  orders: dynamic(() => import("./OrdersGame"), { ssr: false, loading: GameLoading }),
  fitscreen: dynamic(() => import("./FitscreenGame"), { ssr: false, loading: GameLoading }),
  shopfront: dynamic(() => import("./ShopfrontGame"), { ssr: false, loading: GameLoading }),
  band: dynamic(() => import("./BandGame"), { ssr: false, loading: GameLoading }),
};

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** False when storage is off: nothing is remembered for next time. */
export function write(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** With storage off, what was taught is known until the page is left, so no game teaches twice in one visit. */
let taughtHere: Taught = {};

/** Dice and town weather, fixed for one visit to the game. */
function startOf() {
  const { search } = window.location;
  const seed = parseGameSeed(search);
  const count = earnedPlaces(read(STAMP_KEY), read(BUG_HUNT_KEY)).length;
  const { season, time } = townWeather(parseTownDebug(search), parseBook(read(BOOK_KEY)), count, new Date());
  return {
    rand: seed === null ? () => Math.random() : mulberry32(seed),
    season,
    night: tintFor(time).lightsOn,
  };
}

export interface GameHostProps {
  game: GameMeta;
  art: TownArt;
  heroIndex: number;
  portrait: ReactNode;
  onClose: () => void;
}

/** Mounted only while the game is open. */
export default function GameHost({ game, ...props }: GameHostProps) {
  const [start] = useState(startOf);
  const [stamps, setStamps] = useState(() => parseStamps(read(STAMP_KEY)));
  const [best, setBest] = useState(() => parseBest(read(BEST_KEY))[game.id] ?? null);
  const [slow, setSlow] = useState(() => parseSlow(read(SLOW_KEY)));

  const onStamp = useCallback(() => {
    const value = stampsValue(parseStamps(read(STAMP_KEY)), game.room);
    write(STAMP_KEY, value);
    setStamps(parseStamps(value));
    window.dispatchEvent(new Event("tinybit:stamp-change"));
  }, [game]);

  const onBest = useCallback(
    (score: number) => {
      const value = bestValue(parseBest(read(BEST_KEY)), game.id, score);
      write(BEST_KEY, value);
      setBest(parseBest(value)[game.id] ?? null);
    },
    [game],
  );

  const onSlow = useCallback((next: boolean) => {
    write(SLOW_KEY, next ? "1" : "0");
    setSlow(next);
  }, []);

  const [taught] = useState(() => parseTaught(read(TAUGHT_KEY))[game.id] ?? taughtHere[game.id] ?? []);
  const onTaught = useCallback(
    (steps: readonly string[]) => {
      if (!write(TAUGHT_KEY, taughtValue(parseTaught(read(TAUGHT_KEY)), game.id, steps))) taughtHere = { ...taughtHere, [game.id]: steps };
    },
    [game],
  );

  const View = VIEWS[game.id];
  return (
    <View
      {...props}
      {...start}
      meta={game}
      stamps={stamps}
      stamped={stamps.includes(game.room)}
      best={best}
      slow={slow}
      onSlow={onSlow}
      taught={taught}
      onTaught={onTaught}
      onStamp={onStamp}
      onBest={onBest}
    />
  );
}
