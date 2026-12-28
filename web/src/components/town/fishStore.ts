/**
 * Single client-side store for the fishing book and bucket/tank/cat keep state.
 * Falls back to module memory when localStorage cannot be written, and keeps
 * that in-memory value ahead of stale localStorage data until a write succeeds.
 * Does not import from games/GameHost so the home page never pulls game code in.
 */
import {
  FISH_KEY,
  NEW_FISH_BOOK,
  fishBookValue,
  parseFishBook,
  type FishBook,
} from "@/town/games/fishing/fish";
import {
  KEEP_KEY,
  NEW_KEEP,
  keepValue,
  parseKeep,
  type FishKeep,
} from "@/town/games/fishing/keep";

let bookHere: FishBook | null = null;
let keepHere: FishKeep | null = null;

function readKey(key: string): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string): boolean {
  try {
    if (typeof window === "undefined") return false;
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function readFishBook(): FishBook {
  if (bookHere !== null) return bookHere;
  const raw = readKey(FISH_KEY);
  return raw !== null ? parseFishBook(raw) : NEW_FISH_BOOK;
}

export function saveFishBook(book: FishBook): void {
  if (writeKey(FISH_KEY, fishBookValue(book))) bookHere = null;
  else bookHere = book;
}

export function readKeep(): FishKeep {
  if (keepHere !== null) return keepHere;
  const raw = readKey(KEEP_KEY);
  return raw !== null ? parseKeep(raw) : NEW_KEEP;
}

export function saveKeep(keep: FishKeep): void {
  if (writeKey(KEEP_KEY, keepValue(keep))) keepHere = null;
  else keepHere = keep;
}

export function resetFishStore(): void {
  bookHere = null;
  keepHere = null;
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(FISH_KEY);
    window.localStorage.removeItem(KEEP_KEY);
  } catch {
    // Nothing stored.
  }
}
