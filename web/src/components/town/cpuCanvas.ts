import { canvasOnCpu } from "@/town/townLogic";

/** Whether large canvases that redraw each frame should be CPU-backed on this screen. */
export function drawsOnCpu(): boolean {
  return canvasOnCpu(
    window.innerWidth,
    window.innerHeight,
    window.devicePixelRatio,
    window.matchMedia("(any-pointer: coarse)").matches,
  );
}
