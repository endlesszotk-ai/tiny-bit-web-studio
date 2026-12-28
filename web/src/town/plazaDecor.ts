/**
 * What the plaza gains with each stamp (stampBook.ts): one small thing from the
 * stamp's place. Everything stands on the fountain or a bench, which are solid
 * already, so no path, sign or fight changes. Original pixel art in the pack's
 * palette. Pure data and pixel helpers.
 */
import type { StampPlace } from "./stampBook.ts";
import { pixelArt, type PixelArt } from "./townDecor.ts";
import { TOWN_FOUNTAIN, TOWN_TILE } from "./townMap.ts";

const T = TOWN_TILE;

const DRUM_LUTE = pixelArt([
  "............oo..",
  "...........oFFo.",
  "............oFo.",
  "............oFo.",
  "..ooooooo...oFo.",
  ".occccccco..oFo.",
  "oRoooooooRo.oFo.",
  "orYrrYrrYro.offo",
  "orrYrYrYrrooffyo",
  "orYrrYrrYroffkfo",
  "oRoooooooRoffyfo",
  ".ooooooooo.offo.",
  "............oo..",
]);

const BOOKS = pixelArt([
  "...oooooo...",
  "..owwoowwo..",
  ".owswwwwswo.",
  ".owwswwswwo.",
  ".oooooooooo.",
  "obbbbbbbbbbo",
  "obYbbbbbbYbo",
  "oooooooooooo",
  ".orrrrrrrrro",
  ".oryrrrrryro",
  ".ooooooooooo",
]);

const COFFEE = pixelArt([
  "...c..c.....",
  "....c..c....",
  "...c..c.....",
  "............",
  ".ooooooo....",
  "okkkkkkkoo..",
  "owwwwwwwowo.",
  "owwrwwwwo.o.",
  "owwwwwwwoo..",
  ".owwwwwo....",
  "ooooooooooo.",
  "occcccccccco",
  ".oooooooooo.",
]);

/** A letter in its beak, looking down the plaza. */
const PIGEON = pixelArt([
  "..ooo.......",
  ".owwwo......",
  "oywowwo.....",
  ".owwwwwooo..",
  "oooowwwwswo.",
  "owrwowwsswwo",
  "oooowwwwsso.",
  "...oowwwoo..",
  "....oyoyo...",
]);

const FLOWER_POT = pixelArt([
  "..ooo.ooo..",
  ".orrrorrro.",
  "oorYroYroro",
  "ovvrroovvvo",
  "ovYvggvvYvo",
  ".ovvgGgvvo.",
  "..oogGgoo..",
  ".ooooooooo.",
  ".offffffFo.",
  "..offfFFo..",
  "..offfFFo..",
  "...ooooo...",
]);

const LANTERN = pixelArt([
  "...oo...",
  "..o..o..",
  ".oooooo.",
  "ommmmmmo",
  ".oYYYYo.",
  ".oYwwYo.",
  ".oYwwYo.",
  ".oyYYyo.",
  ".oyyyyo.",
  "ommmmmmo",
  "oooooooo",
]);

/** Film photos on a cord across the front of the basin. */
const PHOTOS = pixelArt([
  "cc....................cc",
  "..cc................cc..",
  ".oooooo.cccccccc.oooooo.",
  ".owwwwo..oooooo..owwwwo.",
  ".owaawo..owwwwo..owrywo.",
  ".owagwo..owyywo..owrrwo.",
  ".owwwwo..owkkwo..owwwwo.",
  ".oooooo..owwwwo..oooooo.",
  ".........oooooo.........",
]);

const GOLD_BUG = pixelArt([
  "..o.....o..",
  "...o...o...",
  "...ooooo...",
  "o.oyyyyyo.o",
  ".ooYYoyyoo.",
  "..oYyoyyo..",
  "ooYYyoyyyoo",
  "..oYyoyyo..",
  ".oooyoyooo.",
  "o..ooooo..o",
  "..ommmmmo..",
  "..ooooooo..",
]);

interface PlazaPiece {
  art: PixelArt;
  /** Top-left, world px. */
  x: number;
  y: number;
  /** World y it sorts by. */
  base: number;
  /** Glows with the lamps: its light's centre, from the top-left. */
  light?: { x: number; y: number };
}

const FX = TOWN_FOUNTAIN.x * T + (TOWN_FOUNTAIN.w * T) / 2 - 27;
const FY = (TOWN_FOUNTAIN.y + TOWN_FOUNTAIN.h) * T - 49;
const FOUNTAIN_BASE = (TOWN_FOUNTAIN.y + TOWN_FOUNTAIN.h) * T;
/** On the fountain, `x`, `y` in its sprite's px; `order` keeps the front ones in front. */
const onFountain = (art: PixelArt, x: number, y: number, order: number, light?: PlazaPiece["light"]): PlazaPiece => ({ art, x: FX + x, y: FY + y, base: FOUNTAIN_BASE + order / 10, light });
/** On a bench: `tile` is the seat column, `row` its row, its foot on the seat's boards (Owner, 2026-12-26). */
const onBench = (art: PixelArt, tile: number, row: number, dx: number): PlazaPiece => ({ art, x: tile * T + dx, y: (row + 1) * T - 8 - art.h, base: (row + 1) * T });

export const PLAZA_DECOR: Readonly<Record<StampPlace, readonly PlazaPiece[]>> = {
  inn: [onBench(DRUM_LUTE, 13, 17, 0)],
  library: [onBench(BOOKS, 14, 17, 2)],
  career: [onBench(COFFEE, 25, 17, 2)],
  bughunt: [onFountain(GOLD_BUG, 22, -7, 1)],
  post: [onFountain(PIGEON, 29, 4, 2)],
  shop: [onFountain(FLOWER_POT, -1, 20, 3), onFountain(FLOWER_POT, 44, 20, 3)],
  gallery: [onFountain(PHOTOS, 12, 34, 4)],
  guild: [onFountain(LANTERN, 4, 34, 5, { x: 4, y: 6 }), onFountain(LANTERN, 36, 34, 5, { x: 4, y: 6 })],
};
