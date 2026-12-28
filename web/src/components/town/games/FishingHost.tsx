"use client";

/**
 * Opens the lantern festival fishing window from Uncle Bueng in town:
 * loads FishingGame, persists fish book, bucket, slow mode, and lesson state
 * on this device (falling back to module memory when storage is off).
 * Does not touch stamps, stats, GAMES, or GAME_IDS.
 */
import { useCallback, useState, type ReactNode } from "react";
import {
  landFish,
  type Catch,
  type FishBook,
  type FishTrip,
} from "@/town/games/fishing/fish";
import { keepFish, type FishKeep, type KeptFish } from "@/town/games/fishing/keep";
import { mulberry32, parseGameSeed } from "@/town/games/kit";
import type { TownArt } from "@/town/townArt";
import { SLOW_KEY, TAUGHT_KEY, parseSlow, parseTaught, taughtValue } from "@/town/townSave";
import { readFishBook, readKeep, saveFishBook, saveKeep } from "../fishStore";
import { read, write } from "./GameHost";
import FishingGame from "./FishingGame";

// Module-level fallbacks used when localStorage is unavailable or throws.
let slowHere: boolean | null = null;
let taughtHere: readonly string[] | null = null;

function initialRand(): () => number {
  const seed = parseGameSeed(window.location.search);
  return seed === null ? () => Math.random() : mulberry32(seed);
}

export interface FishingHostProps {
  art: TownArt;
  heroIndex: number;
  portrait: ReactNode;
  trip: FishTrip;
  quest: { n: number } | null;
  onLand: () => void;
  onBook?: () => void;
  onClose: () => void;
}

/** Mounted only while the fishing window is open; `trip` stays fixed for one opening. */
export default function FishingHost({ art, heroIndex, portrait, trip, quest, onLand, onBook, onClose }: FishingHostProps) {
  const [rand] = useState(initialRand);
  const [book, setBook] = useState<FishBook>(readFishBook);
  const [keep, setKeep] = useState<FishKeep>(readKeep);
  const [slow, setSlow] = useState<boolean>(() => {
    const raw = read(SLOW_KEY);
    return raw !== null ? parseSlow(raw) : (slowHere ?? false);
  });
  const [taught] = useState<readonly string[]>(() => {
    const raw = read(TAUGHT_KEY);
    return parseTaught(raw).fishing ?? taughtHere ?? [];
  });

  const handleSlow = useCallback((next: boolean) => {
    if (!write(SLOW_KEY, next ? "1" : "0")) slowHere = next;
    setSlow(next);
  }, []);

  const handleTaught = useCallback((steps: readonly string[]) => {
    if (!write(TAUGHT_KEY, taughtValue(parseTaught(read(TAUGHT_KEY)), "fishing", steps))) {
      taughtHere = steps;
    }
  }, []);

  const handleLand = useCallback(
    (caught: Catch): FishBook => {
      const next = landFish(readFishBook(), caught);
      saveFishBook(next);
      setBook(next);
      onLand();
      return next;
    },
    [onLand],
  );

  const handleKeep = useCallback((fish: KeptFish, releaseIndex?: number) => {
    const next = keepFish(readKeep(), fish, releaseIndex);
    saveKeep(next);
    setKeep(next);
  }, []);

  return (
    <FishingGame
      art={art}
      heroIndex={heroIndex}
      portrait={portrait}
      trip={trip}
      quest={quest}
      book={book}
      keep={keep}
      rand={rand}
      slow={slow}
      onSlow={handleSlow}
      taught={taught}
      onTaught={handleTaught}
      onLand={handleLand}
      onKeep={handleKeep}
      onBook={onBook}
      onClose={onClose}
    />
  );
}
