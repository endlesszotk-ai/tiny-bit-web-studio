import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { roomyStage, type RoomyStage, type StageRange } from "../../../town/games/roomyStage";

/**
 * A stage that fills the window's picture area at any size. Put `anchor` on
 * any element of the game's panel; from there the hook finds the box that
 * GameShell fits the canvas to.
 */
export function useRoomyStage(ranges: readonly StageRange[]): { stage: RoomyStage; anchor: (el: HTMLElement | null) => void } {
  const [stage, setStage] = useState<RoomyStage>(() => ({ w: ranges[0].minW, h: ranges[0].minH, range: 0, css: 1 }));
  const rangesRef = useRef(ranges);
  const measure = useRef<() => void>(() => {});
  const observer = useRef<ResizeObserver | null>(null);
  const anchor = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    const box = el?.closest("dialog")?.querySelector("canvas")?.parentElement?.parentElement;
    if (!box) return;
    measure.current = () => {
      if (box.clientWidth === 0 || box.clientHeight === 0) return;
      const next = roomyStage({ w: box.clientWidth, h: box.clientHeight }, window.devicePixelRatio || 1, rangesRef.current);
      setStage((now) => (now.w === next.w && now.h === next.h && now.range === next.range && now.css === next.css ? now : next));
    };
    observer.current = new ResizeObserver(() => measure.current());
    observer.current.observe(box);
    measure.current();
  }, []);
  // A game may ask for another picture in another step.
  useLayoutEffect(() => {
    rangesRef.current = ranges;
    measure.current();
  }, [ranges]);
  return { stage, anchor };
}
