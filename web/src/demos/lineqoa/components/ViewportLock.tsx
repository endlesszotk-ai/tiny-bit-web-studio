"use client";

import { useEffect } from "react";

/**
 * Cancels the pinch gesture. Double-tap zoom is off through `touch-action` in globals.css and must not be
 * cancelled here: that also swallows two quick taps on buttons and two quick scroll flicks.
 */
export function lockZoom(target: EventTarget): () => void {
  const stop = (e: Event) => e.preventDefault();
  const stopPinch = (e: Event) => {
    if ((e as TouchEvent).touches.length > 1) e.preventDefault();
  };
  const opts = { passive: false } as const;
  target.addEventListener("gesturestart", stop);
  target.addEventListener("gesturechange", stop);
  target.addEventListener("touchmove", stopPinch, opts);
  return () => {
    target.removeEventListener("gesturestart", stop);
    target.removeEventListener("gesturechange", stop);
    target.removeEventListener("touchmove", stopPinch);
  };
}

/**
 * Owner requirement: the page can never be zoomed. iOS Safari ignores `user-scalable=no`, so the
 * pinch gesture is cancelled here as well. Normal scrolling is untouched.
 */
export function ViewportLock() {
  useEffect(() => lockZoom(document), []);
  return null;
}
