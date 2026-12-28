/**
 * Puny Characters (Shade, CC0) as people in a mini-game: a sheet already loaded
 * by the town, in other colours. Copies are made once, on first use.
 */
import type { Dir } from "../townLogic.ts";
import type { ArtImage, TownArt } from "../townArt.ts";
import { PUNY_ROW } from "../townCast.ts";
import { recolor } from "../townRecolor.ts";
import type { Ctx } from "./kitArt.ts";

export interface Look {
  sheet: "Warrior-Blue" | "Mage-Red" | "Archer-Green" | "Character-Base";
  /** Exact colours of the sheet, swapped. */
  colors: Readonly<Record<string, string>>;
}

/** A coat in five tones, bright to dark, for the hats and robes of two sheets. */
type Coat = readonly [bright: string, body: string, shade: string, deep: string];
export const mage = ([a, b, c, d]: Coat): Look => ({
  sheet: "Mage-Red",
  colors: { "#ff2d2d": a, "#b60000": b, "#770000": c, "#46000a": d },
});
export const archer = ([a, b, c, d]: Coat): Look => ({
  sheet: "Archer-Green",
  colors: { "#8b9e0f": a, "#627105": b, "#455000": c, "#303600": d },
});
export const warrior = ([a, b, c, d]: Coat): Look => ({
  sheet: "Warrior-Blue",
  colors: { "#00b49d": a, "#007966": b, "#004b3f": c, "#002e27": d },
});

const made = new WeakMap<Look, ArtImage>();

function sheetOf(art: TownArt, look: Look): ArtImage {
  const ready = made.get(look);
  if (ready) return ready;
  const src = art.img[`puny:${look.sheet}`];
  // Only the walking columns are used.
  const w = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = src.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return src;
  ctx.drawImage(src, 0, 0, w, src.height, 0, 0, w, src.height);
  const data = ctx.getImageData(0, 0, w, src.height);
  recolor({ data: data.data, width: w, height: src.height }, look.colors);
  ctx.putImageData(data, 0, 0);
  made.set(look, canvas);
  return canvas;
}

function draw(ctx: Ctx, image: ArtImage, x: number, foot: number, facing: Dir, step: number, scale: number) {
  const side = 32 * scale;
  ctx.drawImage(image, (Math.floor(step) % 4) * 32, PUNY_ROW[facing] * 32, 32, 32, Math.round(x) - side / 2, Math.round(foot) - 24 * scale, side, side);
}

/**
 * Draws the figure with its feet at (x, foot); about 14 px wide and 17 tall,
 * times `scale`. `step` is a walking column 0..3.
 */
export function drawFigure(ctx: Ctx, art: TownArt, look: Look, x: number, foot: number, facing: Dir = "down", step = 0, scale = 1) {
  draw(ctx, sheetOf(art, look), x, foot, facing, step, scale);
}

/** A figure from a sheet the town has already painted, such as a hero or Jai. */
export function drawSheetFigure(ctx: Ctx, art: TownArt, sheet: string, x: number, foot: number, facing: Dir = "down", step = 0, scale = 1) {
  const image = art.img[`puny:${sheet}`] ?? art.img["puny:Character-Base"];
  draw(ctx, image, x, foot, facing, step, scale);
}
