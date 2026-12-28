"use client";

import { useEffect, useRef } from "react";

export interface PixelStepWipeProps {
  /** Change or increment triggerKey to play a brief stepped pixel wipe */
  triggerKey: number;
  columns?: number;
  rows?: number;
}

/**
 * Lightweight 8-bit pixel-tile wipe transition using Web Animations API.
 * Fixes Gemini sample issues:
 * - Clamps grid dimensions safely (1..12 columns, 1..8 rows)
 * - Cancels obsolete animations on rapid re-triggers and unmount
 * - Uses transform consistently (no conflicting CSS scale vs transform)
 * - No-ops cleanly under prefers-reduced-motion
 */
export function PixelStepWipe({
  triggerKey,
  columns = 8,
  rows = 6,
}: PixelStepWipeProps) {
  const safeCols = Math.min(12, Math.max(1, Math.floor(columns)));
  const safeRows = Math.min(8, Math.max(1, Math.floor(rows)));

  const containerRef = useRef<HTMLDivElement | null>(null);
  const animationsRef = useRef<Animation[]>([]);
  const lastTriggerRef = useRef<number>(triggerKey);

  useEffect(() => {
    if (triggerKey === lastTriggerRef.current || triggerKey <= 0) {
      lastTriggerRef.current = triggerKey;
      return;
    }
    lastTriggerRef.current = triggerKey;

    const container = containerRef.current;
    if (!container || typeof container.animate !== "function") return;

    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    // Cancel any previous in-flight animations before starting a new wipe
    for (const anim of animationsRef.current) {
      anim.cancel();
    }
    animationsRef.current = [];

    const cells = Array.from(container.children) as HTMLElement[];
    const started: Animation[] = [];

    cells.forEach((cell, idx) => {
      if (typeof cell.animate !== "function") return;
      const col = idx % safeCols;
      const row = Math.floor(idx / safeCols);
      const diagonalDelay = (col + row) * 10;

      const anim = cell.animate(
        [
          { opacity: 0, transform: "scale(0)" },
          { opacity: 0.22, transform: "scale(1.02)", offset: 0.45 },
          { opacity: 0.22, transform: "scale(1.02)", offset: 0.55 },
          { opacity: 0, transform: "scale(0)" },
        ],
        {
          duration: 210,
          delay: diagonalDelay,
          easing: "steps(2, end)",
          fill: "none",
        }
      );
      started.push(anim);
    });

    animationsRef.current = started;

    return () => {
      for (const anim of started) {
        anim.cancel();
      }
    };
  }, [triggerKey, safeCols, safeRows]);

  const totalCells = safeCols * safeRows;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pixel-step-wipe"
      style={{
        gridTemplateColumns: `repeat(${safeCols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${safeRows}, minmax(0, 1fr))`,
      }}
    >
      {Array.from({ length: totalCells }).map((_, idx) => (
        <div key={idx} className="pixel-step-wipe-cell" />
      ))}
    </div>
  );
}
