import { useEffect, useSyncExternalStore } from "react";
import { townAudio } from "@/town/townSound";
import { THEME_KEY, parseTheme, themeValue, type TownTheme } from "@/town/townTheme";

/** The visitor's song for this visit, also when nothing can be stored; undefined until first read. */
let current: TownTheme | null | undefined;
const heard = new Set<() => void>();

function read(): TownTheme | null {
  if (current === undefined) {
    try {
      current = parseTheme(window.localStorage.getItem(THEME_KEY));
    } catch {
      current = null;
    }
  }
  return current;
}

function save(next: TownTheme) {
  current = next;
  townAudio.setTownTheme(next);
  try {
    window.localStorage.setItem(THEME_KEY, themeValue(next));
  } catch {
    // Storage is off: the town plays it for this visit.
  }
  heard.forEach((tell) => tell());
}

const subscribe = (tell: () => void) => {
  heard.add(tell);
  return () => void heard.delete(tell);
};

/** The song a visitor made in the inn, as the town's theme (town/townTheme.ts), and how to change it. */
export function useTownTheme(): readonly [TownTheme | null, (next: TownTheme) => void] {
  const theme = useSyncExternalStore(subscribe, read, () => null);
  useEffect(() => townAudio.setTownTheme(read()), []);
  return [theme, save];
}
