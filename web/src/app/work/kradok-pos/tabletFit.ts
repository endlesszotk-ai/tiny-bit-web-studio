/** The tablet's screen in CSS pixels: landscape, wide enough for the POS's large-screen layout. */
export const SCREEN_W = 1180;
export const SCREEN_H = 820;
/** Frame around the screen on each side. */
export const BEZEL = 16;
/** Space kept around the tablet inside the stage. */
export const GAP = 24;
/**
 * Smallest scale at which the tablet frame is still shown to a mouse user (`pointer: fine`). At
 * 0.85 the POS's 52px buttons stay at 44px or more, while its smaller 44px and 48px buttons shrink
 * to about 37px and 41px, which a mouse still hits easily (Owner, 2026-12-17, option 1). Below it,
 * the screen fills the stage at its real size instead.
 */
export const MIN_FRAME_SCALE = 0.85;

export type TabletFit = { mode: "frame"; scale: number } | { mode: "fill" };

/**
 * How the demo fits a stage of `width` × `height` CSS pixels. With a mouse (`coarsePointer`
 * false) the tablet frame is scaled down to fit (never up) while the scale stays at or above
 * MIN_FRAME_SCALE. On a touch screen (`coarsePointer` true, e.g. an iPad) the frame is shown only
 * when it fits at full size, so every button keeps its real size. Otherwise the screen fills the
 * stage at its real size without the frame.
 */
export function fitTablet(width: number, height: number, coarsePointer: boolean): TabletFit {
  const scale = Math.min(
    1,
    (width - GAP * 2) / (SCREEN_W + BEZEL * 2),
    (height - GAP * 2) / (SCREEN_H + BEZEL * 2),
  );
  const minScale = coarsePointer ? 1 : MIN_FRAME_SCALE;
  return scale >= minScale ? { mode: "frame", scale } : { mode: "fill" };
}
