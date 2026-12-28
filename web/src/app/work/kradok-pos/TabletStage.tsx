"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import styles from "./KradokPosDemo.module.css";
import { fitTablet, type TabletFit } from "./tabletFit";

/**
 * Shows `src` in a landscape tablet frame, scaled down to fit the stage for a mouse user (never up,
 * never below MIN_FRAME_SCALE) and only at full size on a touch screen (`fitTablet`). When the
 * stage is too small for that, the frame is dropped and the screen fills the stage at its real size. The phone layout (small or short windows) is CSS only and works the
 * same way.
 */
export function TabletStage({ src, title }: { src: string; title: string }) {
  const stageRef = useRef<HTMLDivElement>(null);
  // Fill until measured, so a small window never flashes a tiny tablet.
  const [fit, setFit] = useState<TabletFit>({ mode: "fill" });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    // Touch screens (e.g. an iPad) only get the frame at full size; a mouse may get it scaled.
    const coarse = window.matchMedia("(pointer: coarse)");
    const measure = () => {
      const { width, height } = stage.getBoundingClientRect();
      const next = fitTablet(width, height, coarse.matches);
      setFit((prev) =>
        prev.mode === next.mode && (next.mode === "fill" || (prev.mode === "frame" && prev.scale === next.scale))
          ? prev
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    coarse.addEventListener("change", measure);
    return () => {
      observer.disconnect();
      coarse.removeEventListener("change", measure);
    };
  }, []);

  return (
    // role, not <main>: the theme's `main` rule would paint its own page background here.
    <div
      role="main"
      ref={stageRef}
      className={styles.stage}
      data-fit={fit.mode}
      style={fit.mode === "frame" ? ({ "--kpos-scale": String(fit.scale) } as CSSProperties) : undefined}
    >
      <div className={styles.tablet}>
        <div className={styles.bezel}>
          <iframe className={styles.screen} src={src} title={title} />
        </div>
      </div>
    </div>
  );
}
