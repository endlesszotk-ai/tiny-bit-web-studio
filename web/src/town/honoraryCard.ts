/** The honorary townsperson's card, 1200x800: the ceremony at the fountain, the name, the date and the eight stamps. */
import type { CardFonts } from "./games/postcard/card.ts";
import { paintBookStamp, STAMP_SIZE } from "./stampArt.ts";
import { STAMP_PLACES } from "./stampBook.ts";
import { plazaPoint } from "./townAnchors.ts";
import type { TownArt } from "./townArt.ts";
import { TOWN_TILE as T } from "./townMap.ts";

export const HONORARY = { w: 1200, h: 800 } as const;
/** The photo on the certificate, and the town it shows (world px): 7 card px to 1 world px (Owner, 2026-12-26). */
export const HONORARY_PHOTO = { x: 40, y: 40, w: 1120, h: 460 } as const;
export const HONORARY_VIEW = { x: plazaPoint(-3.5, 1.5).x * T, y: plazaPoint(-3.5, 1.5).y * T, w: 160, h: 460 / 7 } as const;

export interface HonoraryWords {
  heading: string;
  name: string;
  earned: string;
  town: string;
  credit: string;
}

/** The largest size, up to `size`, at which `text` fits into `max` px. */
export function fitSize(size: number, max: number, width: (size: number) => number): number {
  const w = width(size);
  return w <= max ? size : Math.max(18, Math.floor((size * max) / w));
}

export function paintHonorary(ctx: CanvasRenderingContext2D, photo: CanvasImageSource, words: HonoraryWords, art: TownArt, fonts: CardFonts, stamp: () => HTMLCanvasElement): void {
  const { w, h } = HONORARY;
  ctx.fillStyle = "#f4ebd8";
  ctx.fillRect(0, 0, w, h);
  // Two gold frames, the outer one broad.
  for (const [inset, width, color] of [[8, 14, "#d9a441"], [22, 3, "#8a5a1c"]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.strokeRect(inset + width / 2, inset + width / 2, w - 2 * inset - width, h - 2 * inset - width);
  }
  const p = HONORARY_PHOTO;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(photo, p.x, p.y, p.w, p.h);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const max = 640;
  ctx.fillStyle = "#8a4a2c";
  ctx.font = `50px ${fonts.heading}`;
  ctx.fillText(words.heading, 56, 572);
  ctx.fillStyle = "#292d32";
  const font = (size: number) => `700 ${size}px ${fonts.body}`;
  ctx.font = font(
    fitSize(72, max, (size) => {
      ctx.font = font(size);
      return ctx.measureText(words.name).width;
    }),
  );
  ctx.fillText(words.name, 56, 660);
  ctx.fillStyle = "#cbbb9b";
  ctx.fillRect(56, 684, max, 3);
  ctx.fillStyle = "#5a4d3b";
  ctx.font = `600 26px ${fonts.body}`;
  ctx.fillText(words.earned, 56, 724);
  ctx.font = `500 18px ${fonts.body}`;
  ctx.fillText(words.credit, 56, 758);

  ctx.imageSmoothingEnabled = true;
  STAMP_PLACES.forEach((place, i) => {
    const c = stamp();
    const g = c.getContext("2d");
    if (!g) return;
    paintBookStamp(g, art, place, true);
    ctx.save();
    ctx.translate(782 + (i % 4) * 106, 574 + Math.floor(i / 4) * 106);
    ctx.rotate((((i * 5) % 7) - 3) * 0.045);
    ctx.drawImage(c, 0, 0, STAMP_SIZE, STAMP_SIZE, -48, -48, 96, 96);
    ctx.restore();
  });
  ctx.fillStyle = "#8a4a2c";
  ctx.textAlign = "center";
  ctx.font = `15px ${fonts.pixel}`;
  ctx.fillText(words.town, 941, 758);
}
