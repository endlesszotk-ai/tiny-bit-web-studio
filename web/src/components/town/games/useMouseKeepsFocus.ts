import { useEffect } from "react";

/**
 * A click on a side button leaves the keyboard on the main one: whoever turns
 * the season with the mouse still takes the photo with Space. Tab and screen
 * readers move the focus as always.
 */
export function useMouseKeepsFocus(): void {
  useEffect(() => {
    const dialog = document.querySelector("dialog[data-game]");
    const keep = (e: Event) => {
      if (e.target instanceof Element && e.target.closest("button")) e.preventDefault();
    };
    dialog?.addEventListener("mousedown", keep);
    return () => dialog?.removeEventListener("mousedown", keep);
  }, []);
}
