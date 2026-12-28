"use client";

import { useSyncExternalStore } from "react";

const MINUTE_MS = 60_000;
const CHECK_MS = 5_000;

function subscribe(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, CHECK_MS);
  // Timers sleep while the page is hidden, so it is also read when the page is shown again.
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/** The minute it is now, kept up to date while it is on screen. Null on the server, which does not know when the page is read. */
export function useMinute(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS,
    () => null,
  );
}
