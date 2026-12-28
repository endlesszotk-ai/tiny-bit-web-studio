/**
 * Furniture of the walk-in rooms, drawn in code (a few pieces are pack
 * sprites). Every prop stands on the base of its tile row and rises above it;
 * coordinates are world pixels. Shadows fall under, light comes from top-left.
 */
import { drawBandstand } from "./games/band/prop.ts";
import { drawOrderBook } from "./games/orders/prop.ts";
import { drawWebAnvil } from "./games/fitscreen/prop.ts";
import {
  BRASS,
  BRICK,
  BURLAP,
  CREAM,
  DARK_OAK,
  OAK,
  OUTLINE,
  PINE,
  RED,
  SHADOW,
  STEEL,
  STONE,
  box,
  glow,
  rect,
  steppedEllipse,
  type Ctx,
  type Tones,
} from "./games/kitArt.ts";
import { drawModelShop } from "./games/shopfront/prop.ts";
import { TOWN_TILE } from "./townMap.ts";
import type { Interior, InteriorProp, WalkInId } from "./interiors.ts";
import type { TownArt } from "./townArt.ts";

const T = TOWN_TILE;

function shadow(ctx: Ctx, x: number, base: number, w: number) {
  rect(ctx, SHADOW, x, base - 2, w, 3);
}

// ------------------------------------------------------------ pixel sprites

export const PIXEL_PALETTE: Readonly<Record<string, string>> = {
  o: OUTLINE,
  k: "#472b2c",
  w: "#6a4234",
  m: "#8f5f40",
  l: "#b9835a",
  t: "#d9a86c",
  S: "#434258",
  s: "#5f6278",
  a: "#868aa0",
  g: "#e0a02c",
  y: "#f6d46a",
  G: "#a8741c",
  c: "#f1e7d0",
  C: "#cdbd9d",
  r: "#b04a3e",
  R: "#5e1f28",
  b: "#3f5f9f",
  B: "#8fb8e8",
  e: "#566b4d",
  E: "#758c69",
  h: "#ffffff",
  f: "#f08a3c",
  p: "#63376e",
  P: "#43244c",
};

export const PIXEL_SPRITES = {
  mug: ["ooooo..", "occcooo", "oyyyo.o", "ogggo.o", "ogggooo", "ooooo.."],
  candle: [".y.", "yfy", ".o.", "cCc", "cCc", "cCc", "GGG"],
  deck: ["ooooooo", "oPgggPo", "oPpypPo", "oPgggPo", "ooooooo"],
  cards: ["oooo.oooo.oooo", "ocyo.ocpo.ocgo", "oCyo.oCCo.oCyo", "ocCo.oCyo.oCCo", "oooo.oooo.oooo"],
  tap: [".rr..", ".ro..", ".oo..", "oyygg", "ogo.g", "ogo..", "ogo..", "oGo..", "ooooo"],
  plans: ["oooooooooo.", "oBbBbBbBboc", "oooooooooo.", ".occccccco.", ".ooooooooo."],
  hammer: ["oooo......", "oaso......", "oaSommmmmo", "oaSowwwwwo", "oooo......"],
  quill: [".....hh", "....hCh", "...hCh.", "..hCh..", ".oCo...", "oSSSo..", "oSbSo..", "ooooo.."],
  scale: [
    ".....yy.....",
    "gggggggggggg",
    "g...gGg....g",
    "g....g.....g",
    "yyy..g...yyy",
    "GGG..g...GGG",
    ".....g......",
    "...ggggg....",
    "..GGGGGGG...",
  ],
  coins: ["..yyy...", "..GGG...", "..yyy...", "yyGGGyy.", "GGyyyGG.", "yyGGGyy."],
  potion: [".ll.", ".oo.", ".cc.", "orro", "ohro", "orro", "oooo"],
  bell: ["...oo...", "..oyyo..", ".oyggGo.", ".oyggGo.", "oyggggGo", "oooooooo"],
  stamp: ["..ww......", "..ww......", ".ommo.....", ".oooo.RRRR", "......oooo"],
  letters: ["oooooooooo", "ocCccccCco", "occCrrCcco", "oooooooooo", "oCcccccCoo", "oooooooooo"],
  books: [".oooooooo.", ".orrrrrgo.", "oooooooooo", "obbbbbbbgo", "oooooooooo", "oeeeeeeego", "oooooooooo"],
  ledger: ["ooooooooooooo", "occccCoCccCco", "ocCCccocCCCco", "occccCocccCco", "owwwwwowwwwwo", "ooooooooooooo"],
  cup: ["hhhhoo", "hCChoh", "hCChoo", ".CC...", "aaaaa."],
  trophy: [
    "..y.yy.y..",
    "..yyyyyy..",
    "yyygGGgyyy",
    ".ygG..Ggy.",
    "yyygGGgyyy",
    "..yyyyyy..",
    "..g.gg.g..",
    "....gg....",
    "...gggg...",
    "..GGGGGG..",
  ],
  gear: ["..a.a..", ".aaaaa.", "aasSsaa", ".aS.Sa.", "aasSsaa", ".aaaaa.", "..a.a.."],
  helmet: [
    "....rr....",
    "...rrr....",
    "..oooooo..",
    ".ohaaaaso.",
    "ohaaaaaaso",
    "oaooooooso",
    "oaasoSaaso",
    ".oaaoSsso.",
    "..oo..oo..",
  ],
  breastplate: [
    "oo........oo",
    "ohoo....ooso",
    "ohaaoooooaso",
    "ooaahaaaasoo",
    ".oahaaaaaso.",
    ".oaaaggaaso.",
    ".oaaaaaasso.",
    "..oaaaasso..",
    "..ogggggGo..",
    "..oooooooo..",
  ],
  croissant: ["..ttt..", ".tllllt", "tlm.mlt", "m.....m"],
  lantern: ["..GG..", ".gggg.", "oyyyyo", "oyhfyo", "oyffyo", ".GGGG."],
  shield: ["oooooooo", "obbyybbo", "obbyybbo", "oyyyyyyo", ".obyybo.", "..obbo..", "...oo..."],
  flameA: [
    ".....y......",
    "....yy......",
    "..f.yfy..f..",
    "..fyffyf.f..",
    ".ffyfyyfyff.",
    ".fyyyhhyyff.",
    "rfyhhhhyyfr.",
    "rffyhhyyffrr",
  ],
  flameB: [
    ".......y....",
    "......yy....",
    "..f..yfy....",
    ".ff.yffy.f..",
    ".fyffyyfyf..",
    ".ffyyhyyyff.",
    "rfyyhhhhyfr.",
    "rrfyhhhyffrr",
  ],
  flameC: [
    "............",
    "....y..y....",
    "...yfy.fy...",
    "..fyfyyff.f.",
    ".ffyyfyyfff.",
    ".fyyhhyhyff.",
    "rfyhhhhhyfr.",
    "rffyyhhyyfrr",
  ],
} as const satisfies Record<string, readonly string[]>;

type SpriteName = keyof typeof PIXEL_SPRITES;

/** Draw a string sprite with its bottom-left corner at (x, bottom). */
export function drawSprite(ctx: Ctx, name: SpriteName, x: number, bottom: number) {
  const rows: readonly string[] = PIXEL_SPRITES[name];
  const top = bottom - rows.length;
  rows.forEach((row, y) => {
    for (let i = 0; i < row.length; i++) {
      const color = PIXEL_PALETTE[row[i]];
      if (color) rect(ctx, color, x + i, top + y, 1, 1);
    }
  });
}

function drawImage(ctx: Ctx, art: TownArt, key: string, x: number, y: number) {
  const im = art.img[key];
  if (im) ctx.drawImage(im, x, y);
}

// ------------------------------------------------------------------- props

/** Courses of masonry with staggered joints over an already filled block. */
function masonry(ctx: Ctx, tones: Tones, x: number, y: number, w: number, h: number) {
  const [, light, dark] = tones;
  for (let row = 0; row * 6 < h; row++) {
    const top = y + row * 6;
    if (row > 0) rect(ctx, dark, x, top, w, 1);
    for (let px = x + (row % 2 === 0 ? 8 : 3); px < x + w - 1; px += 10) {
      rect(ctx, dark, px, top + 1, 1, Math.min(5, y + h - top - 1));
      rect(ctx, light, px + 1, top + 1, 3, 1);
    }
  }
}

function hearth(ctx: Ctx, left: number, base: number, clock: number, reduced: boolean) {
  const cx = left + 24;
  shadow(ctx, left + 1, base, 46);
  box(ctx, STONE, left + 8, base - 44, 32, 12);
  masonry(ctx, STONE, left + 9, base - 43, 30, 10);
  box(ctx, STONE, left + 3, base - 33, 42, 32);
  masonry(ctx, STONE, left + 4, base - 32, 40, 30);
  box(ctx, DARK_OAK, left, base - 35, 48, 5);
  drawSprite(ctx, "candle", left + 6, base - 34);
  drawSprite(ctx, "mug", left + 34, base - 34);
  // Arched opening.
  rect(ctx, OUTLINE, cx - 8, base - 25, 16, 2);
  rect(ctx, OUTLINE, cx - 11, base - 23, 22, 3);
  rect(ctx, OUTLINE, cx - 13, base - 20, 26, 17);
  rect(ctx, "#3a1a1c", cx - 11, base - 12, 22, 9);
  const frames = ["flameA", "flameB", "flameC"] as const;
  drawSprite(ctx, frames[reduced ? 0 : Math.floor(clock * 8) % 3], cx - 6, base - 7);
  box(ctx, DARK_OAK, cx - 10, base - 8, 20, 4);
  rect(ctx, "#d9a86c", cx - 9, base - 7, 2, 2);
  rect(ctx, "#d9a86c", cx + 7, base - 7, 2, 2);
  box(ctx, STONE, left + 1, base - 4, 46, 4);
  glow(ctx, "#f08a3c", 0.14, cx, base + 2, 22, 6);
}

function forge(ctx: Ctx, left: number, base: number, clock: number, reduced: boolean) {
  shadow(ctx, left + 1, base, 46);
  box(ctx, BRICK, left + 10, base - 46, 18, 16);
  masonry(ctx, BRICK, left + 11, base - 45, 16, 14);
  // Iron hood widening downwards.
  for (let i = 0; i < 4; i++) box(ctx, STONE, left + 8 - i * 2, base - 33 + i * 2, 22 + i * 4, 4);
  rect(ctx, OUTLINE, left + 5, base - 25, 28, 6);
  box(ctx, BRICK, left + 1, base - 17, 36, 17);
  masonry(ctx, BRICK, left + 2, base - 16, 34, 15);
  box(ctx, STONE, left + 1, base - 20, 36, 5);
  const pulse = reduced ? 0 : Math.floor(clock * 4);
  const coals = ["#f08a3c", "#f6d46a", "#b04a3e"];
  for (let i = 0; i < 9; i++) {
    rect(ctx, coals[(i + pulse) % 3], left + 6 + i * 3, base - 21 - (i % 2), 3, 2);
  }
  glow(ctx, "#f08a3c", reduced ? 0.16 : 0.12 + 0.04 * (pulse % 3), left + 19, base - 22, 17, 8);
  // Iron bar resting in the coals, its tip glowing.
  rect(ctx, OUTLINE, left + 22, base - 24, 16, 3);
  rect(ctx, "#868aa0", left + 23, base - 23, 14, 1);
  rect(ctx, "#f08a3c", left + 18, base - 23, 5, 2);
  rect(ctx, "#fff4c8", left + 19, base - 23, 3, 1);
  // Bellows: boards, pleated leather and a nozzle into the hearth.
  box(ctx, OAK, left + 39, base - 18, 9, 4);
  box(ctx, DARK_OAK, left + 40, base - 14, 7, 7);
  rect(ctx, OUTLINE, left + 41, base - 12, 5, 1);
  rect(ctx, OUTLINE, left + 41, base - 10, 5, 1);
  box(ctx, OAK, left + 39, base - 8, 9, 4);
  rect(ctx, "#a8741c", left + 36, base - 12, 4, 2);
  rect(ctx, "#472b2c", left + 42, base - 4, 3, 4);
}

/** The carcass and two or three planks of a shelf unit against the wall. */
function shelfUnit(ctx: Ctx, left: number, base: number, w: number, h: number, planks: readonly number[]) {
  shadow(ctx, left, base, w);
  box(ctx, DARK_OAK, left + 1, base - h, w - 2, h);
  rect(ctx, "#3a2228", left + 3, base - h + 3, w - 6, h - 6);
  box(ctx, OAK, left, base - h - 2, w, 4);
  for (const up of planks) box(ctx, OAK, left + 2, base - up, w - 4, 3);
}

function bottle(ctx: Ctx, x: number, bottom: number, color: string) {
  rect(ctx, OUTLINE, x, bottom - 7, 4, 7);
  rect(ctx, OUTLINE, x + 1, bottom - 11, 2, 4);
  rect(ctx, color, x + 1, bottom - 6, 2, 5);
  rect(ctx, color, x + 1, bottom - 9, 1, 3);
  rect(ctx, "#f1e7d0", x + 1, bottom - 4, 2, 2);
  rect(ctx, "#ffffff", x + 1, bottom - 6, 1, 1);
  rect(ctx, "#d9a86c", x + 1, bottom - 11, 2, 1);
}

const BOTTLE_COLORS = ["#566b4d", "#b04a3e", "#3f5f9f", "#a8741c", "#6b4a8a"];

function bottles(ctx: Ctx, left: number, base: number, w: number) {
  shelfUnit(ctx, left, base, w, 40, [27, 13]);
  for (const [row, up] of [27, 13].entries()) {
    for (let i = 0, x = left + 5; x + 7 < left + w - 3; i++, x += 7) {
      if ((i + row * 2) % 4 === 3) drawSprite(ctx, "mug", x, base - up);
      else bottle(ctx, x + 1, base - up, BOTTLE_COLORS[(i * 3 + row) % BOTTLE_COLORS.length]);
    }
  }
  for (let x = left + 4; x + 13 < left + w; x += 14) box(ctx, OAK, x, base - 9, 13, 8);
}

function cafeShelf(ctx: Ctx, left: number, base: number, w: number) {
  shelfUnit(ctx, left, base, w, 40, [28, 14, 2]);
  for (let x = left + 5; x + 6 < left + w - 3; x += 9) drawSprite(ctx, "cup", x, base - 28);
  for (let i = 0, x = left + 5; x + 10 < left + w - 3; i++, x += 12) {
    const bag = i % 2 === 0 ? BURLAP : RED;
    box(ctx, bag, x, base - 25, 10, 11);
    rect(ctx, bag[2], x + 2, base - 23, 6, 1);
    // Coffee bean mark.
    rect(ctx, "#f1e7d0", x + 3, base - 21, 4, 5);
    rect(ctx, "#472b2c", x + 4, base - 20, 2, 3);
    rect(ctx, "#f1e7d0", x + 4, base - 19, 1, 1);
  }
  for (let i = 0, x = left + 5; x + 8 < left + w - 3; i++, x += 10) {
    box(ctx, CREAM, x, base - 11, 8, 9);
    rect(ctx, i % 3 === 0 ? "#b96f63" : i % 3 === 1 ? "#758c69" : "#6a4234", x + 1, base - 8, 6, 4);
    rect(ctx, "#a8741c", x + 1, base - 12, 6, 2);
  }
}

const FLASKS = ["#c2453c", "#4f77c4", "#5f9a58", "#8a5ab0", "#e0a02c"];

function potions(ctx: Ctx, left: number, base: number, w: number) {
  shelfUnit(ctx, left, base, w, 42, [28, 16, 4]);
  for (const [row, up] of [28, 16, 4].entries()) {
    for (let i = 0, x = left + 5; x + 6 < left + w - 3; i++, x += 8) {
      const b = base - up;
      const color = FLASKS[(i + row * 2) % FLASKS.length];
      rect(ctx, OUTLINE, x, b - 6, 6, 6);
      rect(ctx, OUTLINE, x + 1, b - 9, 4, 3);
      rect(ctx, color, x + 1, b - 5, 4, 4);
      rect(ctx, "#dff1f7", x + 2, b - 8, 2, 3);
      rect(ctx, "#ffffff", x + 1, b - 4, 1, 2);
      rect(ctx, "#d9a86c", x + 2, b - 10, 2, 2);
    }
  }
}

function pigeonholes(ctx: Ctx, left: number, base: number, w: number) {
  shadow(ctx, left, base, w);
  box(ctx, OAK, left, base - 42, w, 42);
  const cols = Math.floor((w - 3) / 11);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < cols; col++) {
      const x = left + 2 + col * 11;
      const y = base - 39 + row * 11;
      rect(ctx, OUTLINE, x, y, 10, 10);
      rect(ctx, "#3a2228", x + 1, y + 1, 8, 8);
      const kind = (col * 5 + row * 3) % 7;
      if (kind === 0) continue;
      const lift = kind % 3;
      rect(ctx, "#f1e7d0", x + 2, y + 4 + lift, 7, 5 - lift);
      rect(ctx, "#cdbd9d", x + 2, y + 4 + lift, 7, 1);
      if (kind % 2 === 0) rect(ctx, "#b04a3e", x + 4, y + 5 + lift, 2, 2);
    }
  }
  for (let x = left + 3; x + 14 < left + w; x += 16) {
    box(ctx, DARK_OAK, x, base - 7, 14, 6);
    rect(ctx, "#e0a02c", x + 6, base - 5, 2, 2);
  }
}

const SPINES = ["#b04a3e", "#3f5f9f", "#566b4d", "#8a5ab0", "#a8741c", "#5e1f28", "#758c69"];

function bookcase(ctx: Ctx, left: number, base: number, p: InteriorProp) {
  const w = p.w * T;
  const h = p.y === 3 ? 40 : 34;
  const rowH = Math.floor((h - 4) / 3);
  shadow(ctx, left, base, w);
  box(ctx, DARK_OAK, left, base - h, w, h);
  box(ctx, OAK, left, base - h - 2, w, 4);
  for (let row = 0; row < 3; row++) {
    const floor = base - 2 - (2 - row) * rowH;
    rect(ctx, "#2c1a20", left + 2, floor - rowH + 1, w - 4, rowH - 1);
    let x = left + 3;
    for (let i = 0; x + 4 <= left + w - 3; i++) {
      const hs = hash(i + p.x * 7, row + p.y);
      const color = SPINES[hs % SPINES.length];
      const tall = rowH - 2 - (hs % 3);
      if (i === 4 + row * 2 && x + 8 <= left + w - 3) {
        // One book leaning on its neighbour.
        for (let dy = 0; dy < tall; dy++) rect(ctx, color, x + Math.floor((dy * 4) / tall), floor - tall + dy, 3, 1);
        x += 8;
        continue;
      }
      const bw = 2 + ((hs >>> 4) % 2);
      rect(ctx, color, x, floor - tall, bw, tall);
      rect(ctx, "#f6d46a", x, floor - tall + 2, bw, 1);
      rect(ctx, "rgba(255,255,255,0.25)", x, floor - tall, 1, tall);
      x += bw + 1;
    }
    rect(ctx, "#b9835a", left + 1, floor, w - 2, 1);
    rect(ctx, "#472b2c", left + 1, floor + 1, w - 2, 1);
  }
  rect(ctx, "#e0a02c", left + 2, base - h + 1, w - 4, 1);
  if (p.w !== 5) return;
  const lx = left + w - 17;
  for (const x of [lx, lx + 9]) {
    rect(ctx, OUTLINE, x, base - h + 4, 3, h - 4);
    rect(ctx, "#d9a86c", x + 1, base - h + 5, 1, h - 6);
  }
  for (let y = base - h + 9; y < base - 2; y += 6) rect(ctx, "#d9a86c", lx + 3, y, 6, 1);
}

function hash(a: number, b: number): number {
  return (Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663)) >>> 0;
}

function fruit(ctx: Ctx, left: number, base: number, apples: boolean) {
  const [body, light, dark] = apples ? ["#c2453c", "#f09080", "#7a2830"] : ["#e88a2c", "#f6c46a", "#a8601c"];
  shadow(ctx, left + 1, base, 14);
  for (const [dx, up] of [[2, 11], [6, 11], [10, 11], [4, 14], [8, 14], [6, 17]]) {
    rect(ctx, OUTLINE, left + dx - 1, base - up - 1, 6, 5);
    rect(ctx, body, left + dx, base - up, 4, 4);
    rect(ctx, light, left + dx, base - up, 2, 1);
    rect(ctx, dark, left + dx + 1, base - up + 3, 3, 1);
    if (apples) rect(ctx, "#566b4d", left + dx + 2, base - up - 2, 1, 2);
  }
  box(ctx, PINE, left + 1, base - 9, 14, 9);
  rect(ctx, "#6a4234", left + 2, base - 5, 12, 1);
  rect(ctx, "#6a4234", left + 4, base - 8, 1, 7);
  rect(ctx, "#6a4234", left + 11, base - 8, 1, 7);
}

function parcel(ctx: Ctx, x: number, y: number, w: number, h: number) {
  box(ctx, BURLAP, x, y, w, h);
  rect(ctx, "#f1e7d0", x + Math.floor(w / 2), y + 1, 1, h - 2);
  rect(ctx, "#f1e7d0", x + 1, y + Math.floor(h / 2), w - 2, 1);
  rect(ctx, "#b04a3e", x + w - 6, y + 2, 4, 3);
  rect(ctx, "#f6d46a", x + w - 5, y + 3, 2, 1);
}

function parcels(ctx: Ctx, left: number, base: number, tall: boolean) {
  shadow(ctx, left + 1, base, 30);
  parcel(ctx, left + 1, base - 14, 17, 14);
  parcel(ctx, left + 18, base - 11, 13, 11);
  parcel(ctx, left + 5, base - 24, 14, 11);
  if (tall) parcel(ctx, left + 8, base - 32, 11, 9);
}

function cart(ctx: Ctx, left: number, base: number) {
  shadow(ctx, left + 2, base, 28);
  box(ctx, BURLAP, left + 5, base - 24, 10, 12);
  rect(ctx, "#86704a", left + 8, base - 25, 4, 2);
  box(ctx, BURLAP, left + 13, base - 21, 10, 10);
  box(ctx, CREAM, left + 21, base - 19, 8, 7);
  rect(ctx, "#b04a3e", left + 24, base - 17, 2, 2);
  box(ctx, OAK, left + 2, base - 15, 28, 10);
  for (let x = left + 9; x < left + 28; x += 7) rect(ctx, "#6a4234", x, base - 14, 1, 8);
  rect(ctx, "#472b2c", left, base - 16, 3, 2);
  for (const cx of [left + 9, left + 23]) {
    steppedEllipse(ctx, OUTLINE, cx, base - 6, 6, 6);
    steppedEllipse(ctx, "#8f5f40", cx, base - 6, 4, 4);
    rect(ctx, "#472b2c", cx - 4, base - 6, 8, 1);
    rect(ctx, "#472b2c", cx, base - 10, 1, 8);
    rect(ctx, "#e0a02c", cx - 1, base - 7, 2, 2);
  }
}

function postbox(ctx: Ctx, left: number, base: number) {
  shadow(ctx, left + 1, base, 14);
  box(ctx, STONE, left + 2, base - 5, 12, 5);
  box(ctx, RED, left + 3, base - 25, 10, 21);
  box(ctx, RED, left + 2, base - 28, 12, 5);
  rect(ctx, OUTLINE, left + 5, base - 30, 6, 2);
  rect(ctx, "#d9786a", left + 6, base - 29, 4, 1);
  rect(ctx, OUTLINE, left + 5, base - 20, 6, 2);
  rect(ctx, "#f1e7d0", left + 5, base - 16, 6, 4);
  rect(ctx, "#e0a02c", left + 4, base - 9, 8, 2);
  rect(ctx, "#f6d46a", left + 4, base - 9, 3, 1);
}

function sacks(ctx: Ctx, left: number, base: number) {
  shadow(ctx, left, base, 16);
  for (const [x, up, w, h] of [[6, 22, 9, 16], [1, 15, 11, 15]]) {
    box(ctx, BURLAP, left + x, base - up, w, h);
    rect(ctx, "#86704a", left + x + 2, base - up - 2, w - 4, 3);
    rect(ctx, "#d5bd8a", left + x + 3, base - up - 3, w - 6, 1);
    rect(ctx, "#472b2c", left + x + 3, base - up + 6, 4, 5);
    rect(ctx, "#d5bd8a", left + x + 5, base - up + 7, 1, 3);
  }
  for (const [x, up] of [[11, 3], [13, 2], [12, 5], [14, 4]]) {
    rect(ctx, "#472b2c", left + x, base - up, 2, 2);
    rect(ctx, "#8f5f40", left + x, base - up, 1, 1);
  }
}

function plant(ctx: Ctx, left: number, base: number) {
  shadow(ctx, left + 1, base, 14);
  box(ctx, BRICK, left + 4, base - 9, 8, 9);
  box(ctx, BRICK, left + 3, base - 11, 10, 4);
  for (const [dx, up, rx] of [[5, 15, 5], [11, 16, 5], [8, 21, 6]]) {
    steppedEllipse(ctx, OUTLINE, left + dx, base - up, rx, 6);
    steppedEllipse(ctx, "#566b4d", left + dx, base - up, rx - 1, 4);
    rect(ctx, "#758c69", left + dx - 2, base - up - 3, 3, 2);
    rect(ctx, "#9bb083", left + dx - 2, base - up - 3, 1, 1);
  }
  rect(ctx, "#758c69", left + 7, base - 26, 2, 2);
}

function chest(ctx: Ctx, left: number, base: number) {
  shadow(ctx, left, base, 16);
  box(ctx, OAK, left + 2, base - 16, 12, 4);
  box(ctx, OAK, left + 1, base - 14, 14, 6);
  box(ctx, DARK_OAK, left + 1, base - 9, 14, 9);
  for (const x of [left + 3, left + 11]) {
    rect(ctx, "#e0a02c", x, base - 15, 2, 14);
    rect(ctx, "#f6d46a", x, base - 15, 1, 5);
  }
  rect(ctx, OUTLINE, left + 6, base - 11, 4, 5);
  rect(ctx, "#f6d46a", left + 7, base - 10, 2, 3);
}

/** Legs and a top surface seen from above, `h` px high. */
function table(ctx: Ctx, tones: Tones, left: number, base: number, w: number, h: number) {
  shadow(ctx, left + 1, base, w - 2);
  for (const x of [left + 2, left + w - 6]) box(ctx, DARK_OAK, x, base - h + 6, 4, h - 6);
  box(ctx, DARK_OAK, left + 3, base - h + 7, w - 6, 4);
  box(ctx, tones, left, base - h, w, 8);
  for (let x = left + 9; x < left + w - 4; x += 11) rect(ctx, tones[2], x, base - h + 3, 6, 1);
}

function wares(ctx: Ctx, left: number, base: number) {
  table(ctx, PINE, left + 1, base, 30, 16);
  rect(ctx, "#6b4a8a", left + 3, base - 16, 10, 7);
  rect(ctx, "#9a74bd", left + 3, base - 16, 10, 2);
  rect(ctx, "#f6d46a", left + 3, base - 11, 10, 1);
  drawSprite(ctx, "shield", left + 12, base - 13);
  box(ctx, CREAM, left + 9, base - 13, 11, 4);
  rect(ctx, "#b04a3e", left + 14, base - 13, 1, 4);
  drawSprite(ctx, "lantern", left + 22, base - 13);
}

function workbench(ctx: Ctx, left: number, base: number) {
  table(ctx, OAK, left + 1, base, 46, 20);
  box(ctx, DARK_OAK, left + 8, base - 9, 32, 4);
  drawSprite(ctx, "hammer", left + 4, base - 15);
  drawSprite(ctx, "gear", left + 16, base - 14);
  drawSprite(ctx, "gear", left + 21, base - 18);
  // The developer's slate: an open, blue-lit screen.
  glow(ctx, "#8fb8e8", 0.2, left + 36, base - 24, 12, 10);
  box(ctx, STONE, left + 29, base - 31, 15, 13);
  rect(ctx, "#24365e", left + 31, base - 29, 11, 9);
  rect(ctx, "#8fb8e8", left + 32, base - 28, 5, 1);
  rect(ctx, "#9bd08a", left + 34, base - 26, 6, 1);
  rect(ctx, "#f6d46a", left + 34, base - 24, 4, 1);
  rect(ctx, "#8fb8e8", left + 32, base - 22, 3, 1);
  box(ctx, STEEL, left + 27, base - 19, 19, 4);
}

function anvil(ctx: Ctx, left: number, base: number, clock: number, reduced: boolean) {
  shadow(ctx, left + 1, base, 14);
  box(ctx, DARK_OAK, left + 3, base - 9, 10, 9);
  box(ctx, PINE, left + 3, base - 10, 10, 3);
  rect(ctx, "#472b2c", left + 6, base - 6, 1, 5);
  box(ctx, STONE, left + 4, base - 12, 8, 4);
  box(ctx, STONE, left + 6, base - 15, 5, 4);
  box(ctx, STEEL, left + 3, base - 19, 12, 5);
  box(ctx, STEEL, left, base - 18, 5, 3);
  if (reduced || Math.floor(clock * 3) % 2 === 0) {
    rect(ctx, "#f6d46a", left + 9, base - 22, 1, 3);
    rect(ctx, "#f6d46a", left + 8, base - 21, 3, 1);
    rect(ctx, "#fff4c8", left + 9, base - 21, 1, 1);
  }
}

function quench(ctx: Ctx, art: TownArt, left: number, base: number) {
  shadow(ctx, left + 1, base, 14);
  drawImage(ctx, art, "barrel", left + 1, base - 18);
  rect(ctx, OUTLINE, left + 2, base - 18, 12, 6);
  rect(ctx, "#3f5f9f", left + 3, base - 17, 10, 4);
  rect(ctx, "#8fb8e8", left + 4, base - 16, 4, 1);
  rect(ctx, "#8fb8e8", left + 9, base - 14, 3, 1);
}

function armor(ctx: Ctx, left: number, base: number) {
  shadow(ctx, left + 1, base, 14);
  box(ctx, DARK_OAK, left + 3, base - 4, 10, 4);
  box(ctx, OAK, left + 6, base - 25, 4, 22);
  drawSprite(ctx, "breastplate", left + 2, base - 13);
  drawSprite(ctx, "helmet", left + 3, base - 23);
}

function display(ctx: Ctx, left: number, base: number) {
  shadow(ctx, left + 3, base, 26);
  box(ctx, STONE, left + 5, base - 13, 22, 13);
  box(ctx, DARK_OAK, left + 8, base - 10, 16, 7);
  rect(ctx, "#e0a02c", left + 13, base - 8, 6, 3);
  box(ctx, RED, left + 3, base - 18, 26, 6);
  rect(ctx, "#f6d46a", left + 4, base - 13, 24, 1);
  glow(ctx, "#f6d46a", 0.22, left + 16, base - 23, 12, 10);
  drawSprite(ctx, "trophy", left + 11, base - 16);
}

function reading(ctx: Ctx, left: number, base: number) {
  table(ctx, OAK, left + 1, base, 46, 18);
  drawSprite(ctx, "ledger", left + 17, base - 12);
  drawSprite(ctx, "books", left + 33, base - 13);
  // Brass lamp with a green shade.
  glow(ctx, "#f6d46a", 0.16, left + 9, base - 18, 9, 8);
  rect(ctx, "#a8741c", left + 6, base - 14, 7, 2);
  rect(ctx, "#e0a02c", left + 9, base - 22, 1, 8);
  box(ctx, ["#566b4d", "#758c69", "#2f4a34"], left + 4, base - 26, 11, 6);
  rect(ctx, "#fff4c8", left + 6, base - 20, 7, 1);
}

function writing(ctx: Ctx, left: number, base: number) {
  shadow(ctx, left + 2, base, 28);
  for (const x of [left + 4, left + 24]) box(ctx, DARK_OAK, x, base - 12, 4, 12);
  box(ctx, DARK_OAK, left + 3, base - 14, 26, 6);
  // Slanted top, stepping up to the back.
  for (let i = 0; i < 4; i++) box(ctx, OAK, left + 2 + i, base - 17 - i * 2, 28 - i * 2, 4);
  rect(ctx, "#f1e7d0", left + 8, base - 22, 10, 8);
  for (const up of [20, 18, 16]) rect(ctx, "#8a8070", left + 9, base - up, 7, 1);
  drawSprite(ctx, "quill", left + 21, base - 16);
}

function globe(ctx: Ctx, left: number, base: number) {
  shadow(ctx, left + 2, base, 12);
  box(ctx, BRASS, left + 4, base - 4, 8, 4);
  rect(ctx, "#e0a02c", left + 7, base - 10, 2, 7);
  rect(ctx, "#a8741c", left + 2, base - 11, 12, 2);
  steppedEllipse(ctx, OUTLINE, left + 8, base - 18, 8, 8);
  steppedEllipse(ctx, "#3f5f9f", left + 8, base - 18, 6, 6);
  rect(ctx, "#758c69", left + 4, base - 22, 4, 3);
  rect(ctx, "#758c69", left + 6, base - 19, 2, 3);
  rect(ctx, "#758c69", left + 10, base - 18, 3, 4);
  rect(ctx, "#8fb8e8", left + 4, base - 23, 2, 1);
  rect(ctx, "#f6d46a", left + 1, base - 19, 1, 8);
}

function lamp(ctx: Ctx, left: number, base: number) {
  shadow(ctx, left + 2, base, 12);
  box(ctx, BRASS, left + 4, base - 3, 8, 3);
  rect(ctx, "#a8741c", left + 7, base - 30, 2, 27);
  rect(ctx, "#f6d46a", left + 7, base - 30, 1, 27);
  glow(ctx, "#f6d46a", 0.2, left + 8, base - 32, 10, 12);
  box(ctx, CREAM, left + 4, base - 39, 8, 4);
  box(ctx, CREAM, left + 2, base - 36, 12, 7);
  rect(ctx, "#e0a02c", left + 3, base - 31, 10, 1);
  rect(ctx, "#fff4c8", left + 5, base - 29, 6, 1);
}

/** A single wax candle sitting on base line `bottom`, matching room.js. */
function tarotCandle(ctx: Ctx, x: number, bottom: number, h: number, idx: number, clock: number, reduced: boolean) {
  const flicker = reduced ? 0 : Math.sin(clock * 7 + idx * 2.1) > 0.3 ? 1 : 0;
  const y = bottom - h - 4;
  rect(ctx, "#efe0bd", x - 1, y + 4, 3, h);
  rect(ctx, "#fff4d6", x - 1, y + 4, 1, h);
  rect(ctx, "#c98a2b", x - 2, y + 4 + h, 5, 1);
  rect(ctx, "#3d2219", x, y + 3, 1, 1);
  rect(ctx, "#ff9a3c", x - 1, y, 3, 3);
  rect(ctx, "#ffe9a0", x, y - 1 - flicker, 1, 4 + flicker);
}

function candles(ctx: Ctx, left: number, base: number, w: number, clock: number, reduced: boolean) {
  if (w >= 2 * T) {
    // Two-step maroon altar with gold trim and three candles (from room.js).
    const top = base - 22;
    rect(ctx, "#5c1d24", left, top, 32, 14);
    rect(ctx, "#c98a2b", left, top, 32, 2);
    rect(ctx, "#8f3138", left + 3, top + 6, 26, 1);
    rect(ctx, "#43161b", left - 2, top + 14, 36, 8);
    rect(ctx, "#c98a2b", left - 2, top + 14, 36, 1);
    const leftSide = left < 100;
    const sticks = leftSide
      ? ([[6, 10, 0], [15, 16, 1], [24, 8, 2]] as const)
      : ([[8, 8, 3], [17, 16, 4], [26, 10, 5]] as const);
    for (const [dx, h, idx] of sticks) {
      tarotCandle(ctx, left + dx, top, h, idx, clock, reduced);
    }
    return;
  }
  // Single tall floor candle in a gold holder.
  shadow(ctx, left + 5, base, 6);
  tarotCandle(ctx, left + 8, base, 12, left < 100 ? 8 : 9, clock, reduced);
  // Wax spilled at the foot of the holder.
  rect(ctx, "#efe0bd", left + 5, base - 1, 2, 1);
  rect(ctx, "#efe0bd", left + 10, base - 1, 2, 1);
}

function incense(ctx: Ctx, left: number, base: number, clock: number, reduced: boolean) {
  // Bronze incense pot with three sticks and drifting smoke (from room.js).
  const potX = left + 3;
  const potY = base - 6;
  shadow(ctx, potX - 1, base, 12);
  rect(ctx, "#7a5a2c", potX, potY, 10, 6);
  rect(ctx, "#c98a2b", potX - 1, potY, 12, 1);
  for (const dx of [2, 5, 8]) {
    rect(ctx, "#6e3d28", potX + dx, potY - 8, 1, 8);
    rect(ctx, "#ff8a4a", potX + dx, potY - 9, 1, 1);
  }
  const cx = potX + 5;
  const topY = potY - 11;
  if (!reduced) {
    for (let i = 0; i < 11; i += 1) {
      rect(ctx, "#8d8798", cx + Math.round(Math.sin(clock * 1.3 + i * 0.6) * (1 + i * 0.25)), topY - i * 3, 1, 2);
    }
  } else {
    for (let i = 0; i < 8; i += 1) {
      rect(ctx, "#8d8798", cx + (i % 2), topY - i * 3, 1, 2);
    }
  }
}

function crystal(ctx: Ctx, left: number, base: number, clock: number, reduced: boolean) {
  // The crystal ball sits on Jai's table (room.js), so it is drawn above its tile's base.
  const bx = left + 8;
  const by = base - 20;
  for (let y = -7; y <= 7; y += 1) {
    const w = Math.round(Math.sqrt(56 - y * y));
    if (w > 0) rect(ctx, y < -3 ? "#9fe6e4" : y < 2 ? "#5cb8bf" : "#357f92", bx - w, by + y, w * 2, 1);
  }
  rect(ctx, "#f4ffff", bx - 4, by - 4, 2, 3);
  rect(ctx, "#d8fffb", bx + 1, by + (reduced ? 0 : Math.round(Math.sin(clock) * 2)), 3, 1);
  rect(ctx, "#8fe0dc", bx - 3, by + 2, 4, 1);
  rect(ctx, "#e0a02c", bx - 6, by + 7, 12, 2);
  rect(ctx, "#8a5a22", bx - 7, by + 9, 14, 2);
}

function stool(ctx: Ctx, left: number, base: number) {
  shadow(ctx, left + 2, base, 12);
  box(ctx, DARK_OAK, left + 3, base - 8, 3, 8);
  box(ctx, DARK_OAK, left + 10, base - 8, 3, 8);
  rect(ctx, "#6a4234", left + 6, base - 4, 4, 1);
  box(ctx, OAK, left + 2, base - 12, 12, 5);
  rect(ctx, "#d9a86c", left + 4, base - 11, 6, 1);
}

/** The order book on the library's reading table that starts its mini-game. */
export function drawTableOrders(ctx: Ctx, room: Interior, clock: number, reduced: boolean): void {
  if (room.id !== "library" || !room.game) return;
  drawOrderBook(ctx, room.game.x * T, (room.game.y + 1) * T, clock, reduced);
}

export function drawInteriorProp(ctx: Ctx, art: TownArt, prop: InteriorProp, clock: number, reduced: boolean): void {
  const left = prop.x * T;
  const base = (prop.y + 1) * T;
  const w = prop.w * T;
  switch (prop.kind) {
    case "anvil":
      return anvil(ctx, left, base, clock, reduced);
    case "armor":
      return armor(ctx, left, base);
    case "bandstand":
      shadow(ctx, left, base, w);
      return drawBandstand(ctx, left, base);
    case "barrel":
      shadow(ctx, left + 1, base, 14);
      return drawImage(ctx, art, "barrel", left + 1, base - 18);
    case "bench":
      shadow(ctx, left + 2, base, w - 4);
      return drawImage(ctx, art, "bench", left + Math.floor((w - 30) / 2), base - 16);
    case "bookcase":
      return bookcase(ctx, left, base, prop);
    case "bottles":
      return bottles(ctx, left, base, w);
    case "candles":
      return candles(ctx, left, base, w, clock, reduced);
    case "cart":
      return cart(ctx, left, base);
    case "chair": {
      shadow(ctx, left + 2, base, 12);
      if (!prop.mirror) return drawImage(ctx, art, "chair_right", left, base - 24);
      ctx.save();
      ctx.translate(left + T, base - 24);
      ctx.scale(-1, 1);
      drawImage(ctx, art, "chair_right", 0, 0);
      ctx.restore();
      return;
    }
    case "chest":
      return chest(ctx, left, base);
    case "crate":
      shadow(ctx, left, base, 16);
      return drawImage(ctx, art, "crate", left, base - 18);
    case "crystal":
      return crystal(ctx, left, base, clock, reduced);
    case "display":
      return display(ctx, left, base);
    case "forge":
      return forge(ctx, left, base, clock, reduced);
    case "fruit":
      return fruit(ctx, left, base, prop.x % 2 === 1);
    case "globe":
      return globe(ctx, left, base);
    case "hearth":
      return hearth(ctx, left, base, clock, reduced);
    case "incense":
      return incense(ctx, left, base, clock, reduced);
    case "lamp":
      return lamp(ctx, left, base);
    case "parcels":
      return parcels(ctx, left, base, prop.y === 3);
    case "pigeonholes":
      return pigeonholes(ctx, left, base, w);
    case "plant":
      return plant(ctx, left, base);
    case "postbox":
      return postbox(ctx, left, base);
    case "potions":
      return potions(ctx, left, base, w);
    case "quench":
      return quench(ctx, art, left, base);
    case "reading":
      return reading(ctx, left, base);
    case "sacks":
      return sacks(ctx, left, base);
    case "shelf":
      return cafeShelf(ctx, left, base, w);
    case "stool":
      return stool(ctx, left, base);
    case "table":
      shadow(ctx, left + 2, base, w - 4);
      return drawImage(ctx, art, "table_round", left + Math.floor((w - 32) / 2), base - 26);
    case "wares":
      return wares(ctx, left, base);
    case "webanvil":
      shadow(ctx, left + 2, base, w - 4);
      return drawWebAnvil(ctx, left, base);
    case "workbench":
      return workbench(ctx, left, base);
    case "writing":
      return writing(ctx, left, base);
    default: {
      const missing: never = prop.kind;
      return missing;
    }
  }
}

// ----------------------------------------------------------------- counters

/** Height of a counter; things on it stand on the line COUNTER_TOP above its base. */
const COUNTER_H = 18;
const COUNTER_TOP = 14;

/** Where the espresso machine stands, px from the career counter's left end. */
const ESPRESSO_X = 12;

/** [sprite, px from the counter's left end]; the host's tile gets low things only. */
const COUNTER_ITEMS: Readonly<Record<WalkInId, readonly (readonly [SpriteName, number])[]>> = {
  inn: [["mug", 4], ["tap", 45], ["mug", 54]],
  guild: [["plans", 3], ["hammer", 31], ["quill", 41]],
  shop: [["coins", 4], ["scale", 37], ["potion", 54]],
  post: [["bell", 6], ["stamp", 19], ["letters", 52], ["scale", 65]],
  library: [["books", 3], ["ledger", 30], ["candle", 44]],
  career: [["cup", 65]],
  "jai-house": [],
};

/** A steel espresso machine with two group heads, a bean grinder and a pastry case. */
function cafeGear(ctx: Ctx, left: number, top: number) {
  const m = left + ESPRESSO_X;
  box(ctx, STEEL, m, top - 15, 23, 15);
  rect(ctx, "#b04a3e", m + 2, top - 13, 19, 3);
  rect(ctx, "#f6d46a", m + 4, top - 12, 1, 1);
  rect(ctx, "#f6d46a", m + 18, top - 12, 1, 1);
  for (const x of [m + 4, m + 14]) {
    rect(ctx, OUTLINE, x, top - 9, 5, 3);
    rect(ctx, "#472b2c", x + 4, top - 7, 3, 1);
    rect(ctx, "#ffffff", x + 1, top - 4, 3, 3);
  }
  box(ctx, STONE, left + 39, top - 7, 8, 7);
  box(ctx, ["#8f5f40", "#dff1f7", "#472b2c"], left + 40, top - 13, 6, 6);
  rect(ctx, OUTLINE, left + 40, top - 14, 6, 1);
  const c = left + 76;
  box(ctx, BRASS, c, top - 3, 30, 3);
  box(ctx, ["#cfe6ee", "#ffffff", "#8fb0bc"], c + 1, top - 13, 28, 11);
  for (const x of [c + 3, c + 11, c + 19]) drawSprite(ctx, "croissant", x, top - 3);
  rect(ctx, "#ffffff", c + 3, top - 11, 1, 6);
}

/** Two thin wisps above the espresso machine of the coffee shop's counter. */
export function drawEspressoSteam(ctx: Ctx, room: Interior, clock: number, reduced: boolean): void {
  const left = room.counter.x * T + ESPRESSO_X;
  const top = (room.counter.y + 1) * T - COUNTER_TOP - 15;
  const before = ctx.globalAlpha;
  for (const [i, dx] of [5, 16].entries()) {
    const step = reduced ? 1 : Math.floor(clock * 4 + i * 2) % 4;
    ctx.globalAlpha = before * (0.8 - step * 0.15);
    rect(ctx, "#ffffff", left + dx + (step % 2), top - 3 - step, 1, 2);
  }
  ctx.globalAlpha = before;
}

export function drawCounter(ctx: Ctx, room: Interior, clock = 0, reduced = true): void {
  const left = room.counter.x * T;
  const w = room.counter.w * T;
  const base = (room.counter.y + 1) * T;
  const y = base - COUNTER_H;
  const top = base - COUNTER_TOP;

  if (room.id === "jai-house") {
    // Red cloth table with gold hem, vertical fold shadows and stepped gold scallops (from room.js).
    rect(ctx, "#a32d33", left, top, w, 8);
    rect(ctx, "#d2574f", left, top, w, 1);
    rect(ctx, "#7a1f26", left, top + 8, w, base - (top + 8));
    rect(ctx, "#e0a02c", left, top + 7, w, 1);
    for (let x = left; x < left + w; x += 8) {
      rect(ctx, "#5c1520", x, top + 8, 1, base - (top + 8) - 1);
      rect(ctx, "#e0a02c", x + 2, base - 2, 5, 2);
      rect(ctx, "#f6d46a", x + 4, base, 1, 2);
    }
    rect(ctx, "#1b1013", left, base + 1, w, 2);
    // Three fanned navy tarot cards on the left half of the table.
    for (let i = 0; i < 3; i += 1) {
      rect(ctx, "#1d3354", left + 14 + i * 5, top - 1 + (i % 2), 4, 6);
      rect(ctx, "#f5ce73", left + 15 + i * 5, top + (i % 2), 2, 1);
    }
    // Two table candles matching TAROT_CANDLES[6] and [7].
    tarotCandle(ctx, left + 8, top, 6, 6, clock, reduced);
    tarotCandle(ctx, left + 72, top, 5, 7, clock, reduced);
    return;
  }

  const stoneTop = room.id === "career";
  const front = room.id === "inn" || room.id === "library" ? DARK_OAK : OAK;

  shadow(ctx, left, base, w);
  box(ctx, front, left, y, w, COUNTER_H);
  box(ctx, stoneTop ? CREAM : PINE, left, y, w, 7);
  for (let x = left + 7; x < left + w - 6; x += 13) rect(ctx, stoneTop ? "#cdbd9d" : "#8f5f40", x, y + 3, 5, 1);
  rect(ctx, OUTLINE, left + 1, y + 7, w - 2, 1);
  for (let i = 0; i < room.counter.w; i++) {
    const x = left + i * T + 2;
    rect(ctx, front[2], x, y + 9, 12, 7);
    rect(ctx, front[0], x + 1, y + 10, 10, 5);
    rect(ctx, front[1], x + 1, y + 14, 10, 1);
    if (room.id === "library" || room.id === "guild") rect(ctx, "#e0a02c", x + 5, y + 11, 2, 2);
  }
  if (room.id === "inn") {
    // Brass foot rail.
    rect(ctx, "#e0a02c", left + 1, base - 3, w - 2, 1);
    rect(ctx, "#a8741c", left + 1, base - 2, w - 2, 1);
  }
  if (room.id === "career") cafeGear(ctx, left, top);
  // The shop's game puts a model shop where the scale and the potion stand.
  const modelX = room.id === "shop" && room.game ? room.game.x * T : null;
  for (const [name, dx] of COUNTER_ITEMS[room.id]) {
    if (modelX === null || left + dx < modelX) drawSprite(ctx, name, left + dx, top);
  }
  if (modelX !== null) drawModelShop(ctx, modelX, top);
}
