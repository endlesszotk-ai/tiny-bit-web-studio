/**
 * The shared pixel-art brush: three tones per material, dark outlines, light
 * from the top-left. The walk-in rooms and every mini-game draw with it, so
 * they look alike. Draw on whole pixels only.
 */
export type Ctx = CanvasRenderingContext2D;

export const OUTLINE = "#1c1222";
export const SHADOW = "rgba(28,18,34,0.28)";

/** Three tones of one material: [body, lit edge, shaded edge]. */
export type Tones = readonly [string, string, string];
export const OAK: Tones = ["#8f5f40", "#b9835a", "#6a4234"];
export const DARK_OAK: Tones = ["#6a4234", "#8f5f40", "#472b2c"];
export const PINE: Tones = ["#b9835a", "#d9a86c", "#8f5f40"];
export const STONE: Tones = ["#5f6278", "#868aa0", "#434258"];
export const BRICK: Tones = ["#8a4a42", "#b96f63", "#5e2f30"];
export const BRASS: Tones = ["#e0a02c", "#f6d46a", "#a8741c"];
export const CREAM: Tones = ["#f1e7d0", "#fff8ea", "#cdbd9d"];
export const RED: Tones = ["#b04a3e", "#d9786a", "#5e1f28"];
export const BURLAP: Tones = ["#b59a6a", "#d5bd8a", "#86704a"];
export const STEEL: Tones = ["#aab0c2", "#e4e8f0", "#5f6278"];

export function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** An outlined block with a lit top and left edge and a shaded bottom and right. */
export function box(ctx: Ctx, tones: Tones, x: number, y: number, w: number, h: number) {
  const [body, light, dark] = tones;
  rect(ctx, OUTLINE, x, y, w, h);
  rect(ctx, body, x + 1, y + 1, w - 2, h - 2);
  rect(ctx, light, x + 1, y + 1, w - 2, 1);
  rect(ctx, light, x + 1, y + 1, 1, h - 2);
  rect(ctx, dark, x + 1, y + h - 2, w - 2, 1);
  rect(ctx, dark, x + w - 2, y + 1, 1, h - 2);
}

/** A filled ellipse in 2 px rows, so its edge steps like pixel art. */
export function steppedEllipse(ctx: Ctx, color: string, cx: number, cy: number, rx: number, ry: number) {
  for (let dy = -ry; dy < ry; dy += 2) {
    const half = Math.round(rx * Math.sqrt(1 - ((dy + 1) / ry) ** 2));
    rect(ctx, color, cx - half, cy + dy, half * 2, 2);
  }
}

/** A soft ellipse of light at the given alpha. */
export function glow(ctx: Ctx, color: string, alpha: number, cx: number, cy: number, rx: number, ry: number) {
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * alpha;
  steppedEllipse(ctx, color, cx, cy, rx, ry);
  ctx.globalAlpha = before;
}

/** A bar of small squares from a centre, for dial pointers and leveller blades. */
export function spoke(ctx: Ctx, color: string, cx: number, cy: number, angle: number, from: number, to: number, size: (r: number) => number) {
  for (let r = from; r <= to; r += 1) {
    const s = size(r);
    rect(ctx, color, Math.round(cx + Math.cos(angle) * r - s / 2), Math.round(cy + Math.sin(angle) * r - s / 2), s, s);
  }
}

/** A small plus-shaped glint. */
export function sparkle(ctx: Ctx, color: string, x: number, y: number) {
  rect(ctx, color, x, y - 2, 1, 5);
  rect(ctx, color, x - 2, y, 5, 1);
}

/**
 * The amber "!" over the quest board and over whatever starts a mini-game
 * (Owner, 2026-12-17 and 2026-12-24), drawn in code (original art): a dark
 * plate with a pixel exclamation mark whose foot stands on `top`, bobbing one
 * pixel unless motion is reduced. `rim`: a light edge, for indoors, where the
 * plate would sink into dark shelves and wood.
 */
export function questMark(ctx: Ctx, cx: number, top: number, clock: number, reduced: boolean, rim = false) {
  const bob = reduced ? 0 : Math.floor(clock * 2) % 2;
  const x = Math.round(cx) - 3;
  const y = Math.round(top) - 11 - bob;
  if (rim) {
    rect(ctx, "#f4ebd8", x - 1, y - 1, 9, 12);
    rect(ctx, "#f4ebd8", x, y - 2, 7, 14);
  }
  rect(ctx, "#292d32", x, y, 7, 10);
  rect(ctx, "#292d32", x + 1, y - 1, 5, 12);
  rect(ctx, "#d99b59", x + 2, y + 1, 3, 5);
  rect(ctx, "#d99b59", x + 2, y + 7, 3, 2);
}
