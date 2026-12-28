/**
 * Pixel art for the 12 lantern festival fish (docs/FESTIVAL_FISHING_DESIGN.md
 * section 2). Every fish faces left, at most 22x10 pixels. Shared by the
 * fishing window, the fish book, and the show tank. No DOM at import time.
 */
import { pixelArt, type PixelArt } from "../../townDecor.ts";
import { rect, type Ctx } from "../kitArt.ts";
import type { FishId } from "./fish.ts";

export const FISH_COLORS: Readonly<Record<string, string>> = {
  k: "#1c1222",
  w: "#ffffff",
  s: "#c9d3de",
  S: "#8d9bb0",
  b: "#5c6b86",
  r: "#d9604a",
  R: "#9c3230",
  y: "#f6d46a",
  o: "#f0913a",
  O: "#c05a24",
  g: "#8fa85a",
  G: "#5a7440",
  d: "#5b4a3a",
  D: "#3a2e2c",
  t: "#b59a6a",
  T: "#86704a",
  c: "#f1e7d0",
  i: "#bfe0f2",
  I: "#7fb2d8",
  v: "#8f7fd0",
  V: "#564a94",
  p: "#e8b8d8",
};

export const FISH_ART: Readonly<Record<FishId, PixelArt>> = {
  minnow: pixelArt([
    "..kkkkk..k",
    ".kSSSSSkkk",
    "kwkbbbbbS.",
    "kwwwwwwkkk",
    ".kkkkkk..k",
  ]),
  barb: pixelArt([
    "......kkk.....",
    ".....krrk.....",
    "...kkSSSkk..kk",
    "..kSSsSsSSkkrk",
    ".kkssSsSsSsrk.",
    "kswwswswswsrk.",
    ".kwwwwwwwkkrrk",
    "..kkrkkrkk.kkk",
    "...kkk.kk.....",
  ]),
  tilapia: pixelArt([
    "....kkkkkk.....",
    "...kSbSbSbk.kk.",
    "..kSSbSbSbkkbk.",
    ".kSSbSSbSSbSSk.",
    "kwkSbSSbSSbSbk.",
    "kssSbssbssbSSk.",
    ".kwwssssssskkbk",
    "..kkwwwwkkk.kk.",
    "....kkkk.......",
  ]),
  perch: pixelArt([
    "...kkkkkkk...",
    "..kGDGDGDGkk.",
    ".kGGGGGGGGkGk",
    "kwkGGDGGGDGGk",
    "kggGgggGgGDGk",
    ".kttggggggkGk",
    "..kkkttkkkkk.",
    "....kkkk.....",
  ]),
  gourami: pixelArt([
    "....kkkkkk...",
    "...kSGSGSGk.k",
    "..kSGSSGSSkkk",
    ".kwkSGSSGSSSk",
    "ksssSSbbbbbSk",
    ".ksssGssGsSSk",
    "..kssGssGskkk",
    "..kykkkkkk..k",
    ".ky..........",
  ]),
  snakehead: pixelArt([
    "......kkkkkkkk...",
    "..kkkkGGGGGGGGkk.",
    ".kDDDDDDDDDDDDkGk",
    "kDwkdDDdDDdDDdDDk",
    "kddtdtddtddtddDGk",
    ".kctctcttcttckkk.",
    "..kkkkkkkkkkk....",
  ]),
  featherback: pixelArt([
    "......kkkk........",
    "....kkSSSSkkk.....",
    "..kkSSSkSSSSSkkk..",
    ".kwkSsssssssSSSSkk",
    "kssssskskskskssSSk",
    ".kksssssssssssbkk.",
    "...kbbbbbbbbbbk...",
    "....kkkkkkkkkk....",
  ]),
  catfish: pixelArt([
    "......kkk.........",
    "..kkkkDDkkkkk...k.",
    "kkDDDDDDDDDDDkkkDk",
    ".kwkDDDDDDDDDDDDDk",
    "kkdddddddddddDDDDk",
    "..kttttttdddkkkkDk",
    ".k.kkkkkkkkkk...k.",
    "k.k...............",
  ]),
  goldfish: pixelArt([
    "....kkkk.......",
    "...koOoOk..kkk.",
    "..koooooOkkook.",
    ".kooyoooooooOk.",
    "kokoyyoyoooOk..",
    "kyyoooyoyoooOk.",
    ".kyyyyyooookook",
    "..kkyyykkkkkook",
    "...kokk....kkk.",
    "....k..........",
  ]),
  snowcarp: pixelArt([
    ".......kkk........",
    "......kiik........",
    "...kkkwwwwkkk...kk",
    "..kwwrrwwwwrrkkkik",
    ".kwkrrrwwwrrwwwik.",
    "kiwwwrwwwwwrwwik..",
    ".kiwwwwwwwwwwkkik.",
    "k.kkiiiiiiikk..kik",
    "....kkikkkk.....k.",
    ".....kk...........",
  ]),
  moondragon: pixelArt([
    ".....y....kkk.........",
    "..y.ky...kvvvkk....kk.",
    "..ykykkkkVVvVVVkk.kyk.",
    "..kVVVVVVVvVVvVVVkyvk.",
    ".kVVyVvVVvVVvVVvVVVk..",
    "kVvkVVvvVVvvVVvvVVVkk.",
    "kvvvvvyvvyvvyvvVkkyvvk",
    ".kkkyyyyyyyyykkk..kyvk",
    "y..kkkvkkkkkk......kk.",
    ".y...kk...............",
  ]),
  lanternfish: pixelArt([
    "..yyy.............",
    ".ywwwy...kkkk.....",
    ".ywwwy.kkRRRRkk...",
    "..yyy.kRrRRrRRRk.k",
    "...k.kRrrRrrRrRRkk",
    "..kkkwkrrooroorRRk",
    ".krrrrroyyoyyorRRk",
    "..kkoooyyoyyoorRkk",
    "....kkoooooorkkk.k",
    "......kkkkkkk.....",
  ]),
};

const cache = new Map<string, HTMLCanvasElement>();

function fishCanvas(id: FishId, flat?: string): HTMLCanvasElement | null {
  const key = flat ? `${id}:${flat}` : id;
  const ready = cache.get(key);
  if (ready) return ready;
  const art = FISH_ART[id];
  const canvas = document.createElement("canvas");
  canvas.width = art.w;
  canvas.height = art.h;
  const own = canvas.getContext("2d", { willReadFrequently: true });
  if (!own) return null;
  for (let j = 0; j < art.h; j += 1) {
    const row = art.rows[j];
    for (let i = 0; i < art.w; i += 1) {
      const ch = row[i];
      if (ch === ".") continue;
      rect(own, flat ?? FISH_COLORS[ch], i, j, 1, 1);
    }
  }
  cache.set(key, canvas);
  return canvas;
}

/**
 * Draws `id` with its top-left corner at (x, y) scaled by `scale`.
 * If `flat` is given, the fish silhouette is filled with that single colour.
 */
export function drawFish(ctx: Ctx, id: FishId, x: number, y: number, scale = 1, flat?: string): void {
  const art = FISH_ART[id];
  const px = Math.round(x);
  const py = Math.round(y);
  const s = Math.max(1, Math.round(scale));
  const canvas = fishCanvas(id, flat);
  if (canvas) {
    ctx.drawImage(canvas, px, py, art.w * s, art.h * s);
    return;
  }
  for (let j = 0; j < art.h; j += 1) {
    const row = art.rows[j];
    for (let i = 0; i < art.w; i += 1) {
      const ch = row[i];
      if (ch === ".") continue;
      rect(ctx, flat ?? FISH_COLORS[ch], px + i * s, py + j * s, s, s);
    }
  }
}
