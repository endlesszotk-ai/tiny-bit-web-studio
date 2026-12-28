import { useEffect, useState } from "react";
import { fitScale, type Size } from "@/town/games/shell";

/**
 * A stage that fills its window: the middle of the picture (`core`) as large as
 * it fits, and as much of the surroundings around it as there is room for, up
 * to `max`. The box is GameShell's; it is measured, since the panel's height
 * changes with every step.
 */
export function useCoreStage(core: Size, max: Size): Size {
  const [stage, setStage] = useState(core);
  useEffect(() => {
    const box = document.querySelector("dialog[data-game] canvas")?.parentElement?.parentElement;
    if (!box) return;
    const measure = () => {
      const dpr = window.devicePixelRatio || 1;
      const css = fitScale({ w: box.clientWidth, h: box.clientHeight }, core, dpr) / dpr;
      const side = (room: number, least: number, most: number) =>
        Math.max(least, Math.min(most, least + 2 * Math.floor((room / css - least) / 2)));
      const next = { w: side(box.clientWidth, core.w, max.w), h: side(box.clientHeight, core.h, max.h) };
      setStage((old) => (old.w === next.w && old.h === next.h ? old : next));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    measure();
    return () => observer.disconnect();
  }, [core, max]);
  return stage;
}
