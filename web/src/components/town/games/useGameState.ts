import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A game's state lives in a ref that the frame loop and the buttons read and
 * replace; React renders again only when `domKey`, the part of the state that
 * shows in the DOM, changes. `onChange` hears every step: sounds, stamps.
 */
export function useGameState<S>(init: () => S, domKey: (state: S) => string, onChange?: (before: S, after: S) => void) {
  const [view, setView] = useState(init);
  const stateRef = useRef(view);
  const latest = useRef({ domKey, onChange });
  useEffect(() => {
    latest.current = { domKey, onChange };
  });
  const commit = useCallback((next: S) => {
    const before = stateRef.current;
    if (next === before) return;
    stateRef.current = next;
    latest.current.onChange?.(before, next);
    if (latest.current.domKey(next) !== latest.current.domKey(before)) setView(next);
  }, []);
  return { view, stateRef, commit };
}
