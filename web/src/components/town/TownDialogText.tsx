"use client";

import { useSyncExternalStore } from "react";

/** Tiny external store for dialog typewriter progress (one per TownScene instance). */
export interface ShownStore {
  get: () => number;
  set: (n: number) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createShownStore(initial = 0): ShownStore {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (n: number) => {
      if (n === value) return;
      value = n;
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

interface TownDialogTextProps {
  text: string;
  store: ShownStore;
  className?: string;
  caretClassName?: string;
  onClick?: () => void;
}

/**
 * Renders only the typed portion of dialog text and its caret by subscribing
 * to the typewriter store, so TownScene does not re-render per character.
 */
export function TownDialogText({ text, store, className, caretClassName, onClick }: TownDialogTextProps) {
  const shown = useSyncExternalStore(store.subscribe, store.get, store.get);
  const visibleText = text.slice(0, shown);
  const typing = shown < text.length;
  return (
    <p className={className} aria-live="polite" onClick={onClick}>
      {visibleText}
      {typing && <span className={caretClassName}>▌</span>}
    </p>
  );
}
