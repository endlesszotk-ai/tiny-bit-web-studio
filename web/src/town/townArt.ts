/**
 * Lab town: load the sprite files (browser only) and prepare the edited
 * copies once: Jai's sheet (dressed Character-Base), the cat in three coats
 * (side views from the pack, front and back views from townCatFrames), the
 * buildings with their own signs (townDecor), winter versions of the
 * greenery and the unlit lamp for daytime.
 *
 * Files live in public/lab/town/art/ and are only the pieces this scene
 * uses (Starter Village by TheTogi; Puny Characters by Shade, CC0).
 */
import { catHeroSheet } from "./catHeroArt.ts";
import { PLAZA_DECOR } from "./plazaDecor.ts";
import { STAMP_PLACES } from "./stampBook.ts";
import { tentSprite } from "./townCamp.ts";
import { CAT_FRAME, CAT_FRAMES, CAT_HERO_SPRITE, FILE_HEROES, PUNY_SHEETS, SMALL_SHEETS, suitSprite } from "./townCast.ts";
import { CAT_VIEW_STRIPS, catViewStrip } from "./townCatFrames.ts";
import { BUILDING_DECOR, cafeSprite, gallerySprite, guildSprite, paintBookWindows, stampArt, type Pixels } from "./townDecor.ts";
import { JAI_OUTFITS, catCoatColor, lampOffColor,makePunyJaiSheet, makePunySuitSheet, mapPixels, shrinkStrip, snowColor, type SteamAnchor } from "./townRecolor.ts";

const SV_FILES = [
  "ground_tileset",
  "water_tileset_animated",
  "inn",
  "inn_night",
  "chapel",
  "chapel_night",
  "blacksmith_forge_anim",
  "shop_bakery",
  "shop_potions",
  "house_large_blue",
  "house_large_red",
  "flag_banner",
  "table_round",
  "chair_right",
  "chair_up",
  "crate_small",
  "stump",
  "fountain_anim",
  "well",
  "tree_oak",
  "tree_round_autumn",
  "tree_round_blossom",
  "tree_pine",
  "bush_green",
  "bush_flowers_pink",
  "flowers_mixed",
  "flowers_red",
  "flowers_white_yellow",
  "barrel",
  "crate",
  "bench",
  "fence_h",
  "mailbox",
  "notice_board",
  "lamp_post",
  "cat_idle_left",
  "cat_idle_right",
  "cat_walk_left",
  "cat_walk_right",
] as const;

const CAT_STRIPS = ["idle_left", "idle_right", "walk_left", "walk_right"] as const;


/** Keys that also get a snowy copy for winter. */
const WINTER_KEYS = ["ground_tileset", "water_tileset_animated", "tree_oak", "tree_pine", "bush_green", "bush_flowers_pink"];

export type ArtImage = HTMLImageElement | HTMLCanvasElement;

export interface TownArt {
  /**
   * Original images, `puny:*` sheets (incl. `puny:jai`, `puny:jai:suit`, each
   * hero's `puny:<sheet>:suit`, `puny:Cat-Hero`, `puny:Cat-Hero:suit`,
   * `puny:Cat-Hero:lantern` and, once ensureJaiOutfit has made it,
   * `puny:jai:<room>`), `cat:<coat>:<strip>`, `lamp_off` and the dressed buildings `post_office`,
   * `library`, `cafe`, `cafe_night`, `guild`, `gallery`, `gallery_night`,
   * and `plaza:<stamp place>:<n>`.
   */
  img: Record<string, ArtImage>;
  /** Winter copies by the same key. */
  winter: Record<string, ArtImage>;
  /** Where steam rises from Jai's mug, per cell ("sx,sy") of any `puny:jai` sheet. */
  steam: Record<string, SteamAnchor>;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.decoding = "async";
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error(`could not load ${src}`));
    im.src = src;
  });
}

export function edited(src: ArtImage, edit: (data: Uint8ClampedArray, w: number, h: number) => void): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return c;
  ctx.drawImage(src, 0, 0);
  const id = ctx.getImageData(0, 0, c.width, c.height);
  edit(id.data, c.width, c.height);
  ctx.putImageData(id, 0, 0);
  return c;
}

/** A copy of a picture with its colours changed one by one. */
export const recolored = (src: ArtImage, fn: Parameters<typeof mapPixels>[1]): HTMLCanvasElement =>
  edited(src, (data, width, height) => mapPixels({ data, width, height }, fn));

function shrunkCat(src: ArtImage, recolor: ((rgb: [number, number, number]) => [number, number, number] | null) | null): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return c;
  ctx.drawImage(src, 0, 0);
  const id = ctx.getImageData(0, 0, c.width, c.height);
  if (recolor) mapPixels({ data: id.data, width: c.width, height: c.height }, recolor);
  const small = shrinkStrip({ data: id.data, width: c.width, height: c.height }, CAT_FRAMES, CAT_FRAME.w, CAT_FRAME.h);
  const out = document.createElement("canvas");
  out.width = small.width;
  out.height = small.height;
  // Drawn once and kept: CPU-backed (willReadFrequently) so a GPU context loss on Android cannot blank it (Owner bug 2026-12-18: the ground vanished after a flicker).
  const octx = out.getContext("2d", { willReadFrequently: true });
  if (octx) octx.putImageData(new ImageData(new Uint8ClampedArray(small.data), small.width, small.height), 0, 0);
  return out;
}

function canvasFrom(px: Pixels): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = px.width;
  c.height = px.height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (ctx) ctx.putImageData(new ImageData(new Uint8ClampedArray(px.data), px.width, px.height), 0, 0);
  return c;
}

/** Make Jai's sheet for a walk-in room, the first time that room is entered. */
export function ensureJaiOutfit(art: TownArt, id: string): void {
  const key = `puny:jai:${id}`;
  const outfit = JAI_OUTFITS[id];
  if (art.img[key] || !outfit) return;
  art.img[key] = edited(art.img["puny:Character-Base"], (data, width, height) => {
    makePunyJaiSheet({ data, width, height }, outfit);
  });
}

export async function loadTownArt(base = "/lab/town/art"): Promise<TownArt> {
  const jobs: [string, string][] = [];
  for (const f of SV_FILES) jobs.push([f, `${base}/sv/${f}.png`]);
  for (const s of PUNY_SHEETS) jobs.push([`puny:${s}`, `${base}/puny/${s}.png`]);
  for (const s of SMALL_SHEETS) jobs.push([`small:${s}`, `${base}/ninja/${s}.png`]);

  const loaded = await Promise.all(jobs.map(async ([k, src]) => [k, await loadImage(src)] as const));
  const img: Record<string, ArtImage> = Object.fromEntries(loaded);

  let steam: Record<string, SteamAnchor> = {};
  img["puny:jai"] = edited(img["puny:Character-Base"], (data, width, height) => {
    steam = makePunyJaiSheet({ data, width, height });
  });
  // Jai as the gallery's host, in the suit; his mug sits where it does above,
  // so `steam` serves both sheets.
  img["puny:jai:suit"] = edited(img["puny:Character-Base"], (data, width, height) => {
    makePunyJaiSheet({ data, width, height }, true);
  });
  // The heroes in black suits for the gallery; the bare base gives each head's top row.
  let bare: Pixels = { data: new Uint8ClampedArray(0), width: 0, height: 0 };
  edited(img["puny:Character-Base"], (data, width, height) => {
    bare = { data, width, height };
  });
  for (const { sprite } of FILE_HEROES) {
    img[`puny:${suitSprite(sprite).sheet}`] = edited(img[`puny:${sprite.sheet}`], (data, width, height) => makePunySuitSheet({ data, width, height }, bare));
  }
  // Tuxedo cat hero sheets drawn in code: normal, bow-tie suit, and festival scarf.
  img[`puny:${CAT_HERO_SPRITE.sheet}`] = canvasFrom(catHeroSheet("none"));
  img[`puny:${suitSprite(CAT_HERO_SPRITE).sheet}`] = canvasFrom(catHeroSheet("bow"));
  img[`puny:${CAT_HERO_SPRITE.sheet}:lantern`] = canvasFrom(catHeroSheet("scarf"));
  // Cats: recolour first (exact pack colours), then shrink each 20x16 frame
  // to CAT_FRAME so the cats are smaller than the hero.
  for (const strip of CAT_STRIPS) {
    const src = img[`cat_${strip}`];
    for (const coat of ["ginger", "grey", "tuxedo"] as const) {
      img[`cat:${coat}:${strip}`] = shrunkCat(src, coat === "ginger" ? null : catCoatColor(coat));
    }
  }
  // Front and back cat views: drawn at the final size, recoloured like the
  // side strips.
  for (const strip of CAT_VIEW_STRIPS) {
    const px = catViewStrip(strip);
    for (const coat of ["ginger", "grey", "tuxedo"] as const) {
      const copy: Pixels = { data: new Uint8ClampedArray(px.data), width: px.width, height: px.height };
      if (coat !== "ginger") mapPixels(copy, catCoatColor(coat));
      img[`cat:${coat}:${strip}`] = canvasFrom(copy);
    }
  }
  // Buildings dressed for what they are (townDecor).
  const dress = (src: string, id: string, extra?: (px: Pixels) => void) =>
    edited(img[src], (data, width, height) => {
      const px = { data, width, height };
      extra?.(px);
      for (const d of BUILDING_DECOR[id] ?? []) stampArt(px, d.art, d.x, d.y);
    });
  img.post_office = dress("house_large_red", "post");
  img.library = dress("house_large_blue", "library", (px) => paintBookWindows(px));
  img.cafe = dress("shop_bakery", "career", (px) => cafeSprite(px, false));
  img.cafe_night = dress("shop_bakery", "career", (px) => cafeSprite(px, true));
  let bakery = bare;
  edited(img.shop_bakery, (data, width, height) => {
    bakery = { data, width, height };
  });
  img.guild = dress("blacksmith_forge_anim", "guild", (px) => guildSprite(px, bakery));
  img.gallery = dress("chapel", "gallery", gallerySprite);
  img.gallery_night = dress("chapel_night", "gallery", gallerySprite);
  // Jai's tent is drawn in code (townCamp), lit inside at night.
  img.jai_tent = canvasFrom(tentSprite(false));
  img.jai_tent_night = canvasFrom(tentSprite(true));
  // What each stamp adds to the plaza (plazaDecor), by place and number.
  for (const place of STAMP_PLACES) {
    PLAZA_DECOR[place].forEach(({ art }, i) => {
      const px: Pixels = { data: new Uint8ClampedArray(art.w * art.h * 4), width: art.w, height: art.h };
      stampArt(px, art, 0, 0);
      img[`plaza:${place}:${i}`] = canvasFrom(px);
    });
  }
  img.lamp_off = edited(img.lamp_post, (data, width, height) => mapPixels({ data, width, height }, lampOffColor));

  const winter: Record<string, ArtImage> = {};
  for (const k of WINTER_KEYS) {
    winter[k] = edited(img[k], (data, width, height) => mapPixels({ data, width, height }, snowColor));
  }
  return { img, winter, steam };
}
