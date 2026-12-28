/**
 * Festival indigo-and-gold outfit recolour for the three Puny heroes (W-30
 * step 6A). Pure pixel helper; no DOM access at import time.
 */
import { edited, type TownArt } from "./townArt.ts";
import { HERO_CHOICES, type PunySprite } from "./townCast.ts";
import type { Pixels } from "./townDecor.ts";

const CELL = 32;
const COLS = 24;
const ROWS = 8;

type Rgb = readonly [number, number, number];

function rgb(hex: string): Rgb {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function keyOf(r: number, g: number, b: number): number {
  return (r << 16) | (g << 8) | b;
}

function hexKey(hex: string): number {
  const [r, g, b] = rgb(hex);
  return keyOf(r, g, b);
}

const N0 = rgb("#7f92d6");
const N1 = rgb("#5468b0");
const N2 = rgb("#3a4a8a");
const N3 = rgb("#26305f");

const G0 = rgb("#ffe9a8");
const G1 = rgb("#f0b44a");
const G2 = rgb("#b8742c");
const G3 = rgb("#7a4a22");

interface SheetPalette {
  readonly cloth: ReadonlyMap<number, Rgb>;
  readonly trim: ReadonlyMap<number, Rgb>;
}

function buildMap(entries: readonly (readonly [string, Rgb])[]): ReadonlyMap<number, Rgb> {
  return new Map(entries.map(([hex, color]) => [hexKey(hex), color]));
}

const SHEET_PALETTES: Readonly<Record<string, SheetPalette>> = {
  "Warrior-Blue": {
    cloth: buildMap([
      ["#bebbb5", N0],
      ["#a29e96", N0],
      ["#7d7b76", N1],
      ["#4d4c4b", N2],
      ["#363636", N3],
      ["#1e1e1e", N3],
    ]),
    trim: buildMap([
      ["#00b49d", G0],
      ["#007966", G1],
      ["#004b3f", G2],
      ["#002e27", G3],
    ]),
  },
  "Mage-Red": {
    cloth: buildMap([
      ["#ff2d2d", N0],
      ["#b60000", N1],
      ["#770000", N2],
      ["#46000a", N3],
    ]),
    trim: buildMap([
      ["#bfb7a6", G0],
      ["#866114", G1],
      ["#6e6c68", G2],
      ["#433416", G3],
    ]),
  },
  "Archer-Green": {
    cloth: buildMap([
      ["#8b9e0f", N0],
      ["#627105", N1],
      ["#455000", N2],
      ["#303600", N3],
    ]),
    trim: buildMap([
      ["#d4cfc4", G0],
      ["#a8a59d", G1],
      ["#686662", G2],
      ["#433416", G3],
      ["#bfb7a6", G0],
      ["#866114", G1],
      ["#6e6c68", G2],
    ]),
  },
};

function findHeadTop(base: Pixels, ox: number, oy: number): number {
  for (let ry = 0; ry < CELL; ry += 1) {
    const y = oy + ry;
    if (y >= base.height) break;
    let opaque = 0;
    for (let rx = 8; rx <= 23; rx += 1) {
      const x = ox + rx;
      if (x >= base.width) break;
      if (base.data[(y * base.width + x) * 4 + 3] > 0) opaque += 1;
    }
    if (opaque >= 4) return ry;
  }
  return -1;
}

/** Recolours a hero Puny sheet in place to the indigo-and-gold festival outfit. */
export function paintLanternSheet(p: Pixels, base: Pixels, sheet: string): void {
  const palette = SHEET_PALETTES[sheet];
  if (!palette) return;
  const { cloth, trim } = palette;
  const data = p.data;

  for (let cy = 0; cy < ROWS; cy += 1) {
    const oy = cy * CELL;
    if (oy >= p.height) break;
    for (let cx = 0; cx < COLS; cx += 1) {
      const ox = cx * CELL;
      if (ox >= p.width) break;
      const top = findHeadTop(base, ox, oy);
      const sashRow = top >= 0 && top + 11 < CELL ? top + 11 : -1;

      for (let ry = 0; ry < CELL; ry += 1) {
        const y = oy + ry;
        if (y >= p.height) break;
        const isSash = ry === sashRow;
        for (let rx = 0; rx < CELL; rx += 1) {
          const x = ox + rx;
          if (x >= p.width) break;
          const idx = (y * p.width + x) * 4;
          if (data[idx + 3] === 0) continue;
          const k = keyOf(data[idx], data[idx + 1], data[idx + 2]);
          const clothColor = cloth.get(k);
          if (clothColor) {
            const next = isSash ? G1 : clothColor;
            data[idx] = next[0];
            data[idx + 1] = next[1];
            data[idx + 2] = next[2];
            continue;
          }
          const trimColor = trim.get(k);
          if (trimColor) {
            data[idx] = trimColor[0];
            data[idx + 1] = trimColor[1];
            data[idx + 2] = trimColor[2];
          }
        }
      }
    }
  }
}

/** Returns the hero's normal sprite, or lazily builds and caches its festival sheet. */
export function heroSprite(art: TownArt, heroIndex: number, outfit: boolean): PunySprite {
  const base = (HERO_CHOICES[heroIndex] ?? HERO_CHOICES[0]).sprite;
  if (!outfit) return base;
  const sheet = `${base.sheet}:lantern`;
  const key = `puny:${sheet}`;
  if (!art.img[key]) {
    const src = art.img[`puny:${base.sheet}`];
    const baseImg = art.img["puny:Character-Base"];
    if (!src || !baseImg) return base;
    let bare: Pixels = { data: new Uint8ClampedArray(0), width: 0, height: 0 };
    edited(baseImg, (data, width, height) => {
      bare = { data, width, height };
    });
    art.img[key] = edited(src, (data, width, height) => {
      paintLanternSheet({ data, width, height }, bare, base.sheet);
    });
  }
  return { kind: "puny", sheet };
}
