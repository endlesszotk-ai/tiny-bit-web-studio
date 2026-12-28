/**
 * Lab town: what makes each building look like what its name says (Owner,
 * 2026-12-17: "ทำให้อาคารแต่ละอันมีลักษณะที่ตรงกับชื่อ ... ตอนนี้หน้าตามัน
 * เหมือนกันไปหมด").
 *
 * The Starter Village pack (TheTogi) gives the big pieces: an open
 * blacksmith's workshop for the craftsmen's guild (with a door added, guildSprite), a shop front for the
 * coffee shop, a quest board beside the shop, a flag for the post office, café
 * tables and chairs. This file adds the small pieces the pack does not
 * have, drawn by hand for this page in the pack's palette: icon signs over
 * the doors (envelope, open book, coffee cup), the library's windows full of
 * books, the café's striped awning and its brown roof. Original pixel art,
 * not traced from any game. Pure data and pixel helpers, so `node --test`
 * can check them.
 */

export type Rgba = [number, number, number, number];

/** Palette shared by the hand-drawn pieces (Starter Village colours). */
export const DECOR_PALETTE: Record<string, string> = {
  o: "#1c1222", // outline
  w: "#f0f0f6", // white
  c: "#eadfc8", // cream
  p: "#e2c48a", // parchment (sign face)
  f: "#8f5f40", // light wood
  F: "#6a4234", // wood
  D: "#472b2c", // dark wood
  r: "#b04a3e", // red
  R: "#873036", // dark red
  b: "#34509a", // blue
  B: "#263068", // dark blue
  g: "#488c44", // green
  G: "#2e5e30", // dark green
  y: "#e0a02c", // amber
  Y: "#f6d46a", // light amber
  v: "#b884e0", // violet
  s: "#9c8c90", // grey (text lines, steam)
  k: "#5a3a22", // coffee brown
  K: "#3a2014", // dark coffee
  m: "#868aa0", // metal
  a: "#5a8ad0", // lens glass
  A: "#3e5a74", // slate roof
  l: "#5e7e98", // slate roof, lit
  n: "#2a3e54", // slate roof, shaded
};

export function hexRgba(hex: string): Rgba {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 255];
}

export interface PixelArt {
  w: number;
  h: number;
  rows: readonly string[];
}

export function pixelArt(rows: readonly string[]): PixelArt {
  const w = rows[0].length;
  for (const r of rows) if (r.length !== w) throw new Error(`decor row width ${r.length} != ${w}: ${r}`);
  return { w, h: rows.length, rows };
}

// ------------------------------------------------------------------- icons
// Each icon is 10x7; "." shows the face behind it.

export type SignIcon = "envelope" | "book" | "cup";

const ICONS: Record<SignIcon, readonly string[]> = {
  envelope: [
    "..........",
    "oooooooooo",
    "oowwwwwwoo",
    "owowwwwowo",
    "owworrowwo",
    "owwwwwwwwo",
    "oooooooooo",
  ],
  book: [
    ".ooo..ooo.",
    "owwwoowwwo",
    "owsswwsswo",
    "owsswwsswo",
    "owwwwwwwwo",
    "orrrrrrrro",
    ".oooooooo.",
  ],
  cup: [
    "..c.c.....",
    "...c.c....",
    ".oooooo...",
    ".owwwwooo.",
    ".owwwwo.o.",
    "..owwooo..",
    ".oooooooo.",
  ],
};

export function iconArt(icon: SignIcon): PixelArt {
  return pixelArt(ICONS[icon]);
}

/**
 * A sign over a door: a wooden board with a parchment face and the icon,
 * hung from the eave by two short chains. 16x13.
 */
export function signArt(icon: SignIcon): PixelArt {
  return pixelArt([
    "...o........o...",
    "...o........o...",
    "oooooooooooooooo",
    "oFffffffffffffFo",
    ...ICONS[icon].map((line) => `oFp${line.replace(/\./g, "p")}pFo`.slice(0, 16)),
    "oFFFFFFFFFFFFFFo",
    "oooooooooooooooo",
  ]);
}

// ----------------------------------------------------------------- awning

/**
 * Striped café awning over the shop window, 16 wide: green and cream, so it
 * stands out against the brown wall and the quest board's wood.
 */
export const CAFE_AWNING: PixelArt = pixelArt([
  "oooooooooooooooo",
  "oggccggccggccggo",
  "oggccggccggccggo",
  "oggccggccggccggo",
  "oGGppGGppGGppGGo",
  ".oo.oo.oo.oo.oo.",
]);

// ------------------------------------------------------- building pieces

export interface DecorPiece {
  art: PixelArt;
  /** Top-left in the building sprite's own pixels. */
  x: number;
  y: number;
}

/**
 * Pieces drawn on top of each building's sprite, by building id. Positions
 * were read off the sprites: the large houses' door is px 36-50 with the
 * eave at px 38, so each sign hangs just above the door. The coffee shop's
 * cup is painted on its wall plaque (cafeSprite), and its awning shades the
 * window (px 39-46).
 */
export const BUILDING_DECOR: Record<string, readonly DecorPiece[]> = {
  post: [{ art: signArt("envelope"), x: 35, y: 27 }],
  library: [{ art: signArt("book"), x: 35, y: 27 }],
  career: [{ art: CAFE_AWNING, x: 35, y: 34 }],
};

// ----------------------------------------------------------- pixel edits

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Draw a piece's pixels into a sprite's pixels (transparent cells skipped). */
export function stampArt(px: Pixels, a: PixelArt, x0: number, y0: number): void {
  for (let y = 0; y < a.h; y += 1) {
    for (let x = 0; x < a.w; x += 1) {
      const hex = DECOR_PALETTE[a.rows[y][x]];
      if (!hex) continue;
      const tx = x0 + x;
      const ty = y0 + y;
      if (tx < 0 || ty < 0 || tx >= px.width || ty >= px.height) continue;
      px.data.set(hexRgba(hex), (ty * px.width + tx) * 4);
    }
  }
}

/** The library's three windows (glass and glazing bars), sprite px. */
export const LIBRARY_WINDOWS: readonly { x: number; y: number; w: number; h: number }[] = [
  { x: 7, y: 41, w: 8, h: 7 },
  { x: 23, y: 41, w: 8, h: 7 },
  { x: 55, y: 41, w: 8, h: 7 },
];

const SPINES = ["#b04a3e", "#34509a", "#e0a02c", "#488c44", "#eadfc8", "#b884e0", "#8f5f40", "#873036"];

/**
 * Fill the library's windows with shelves of books: two rows of coloured
 * spines (some shorter) on a dark back, split by a wooden shelf where the
 * glazing bar was.
 */
export function paintBookWindows(px: Pixels, windows = LIBRARY_WINDOWS): void {
  const back = hexRgba("#2b1b24");
  const shelf = hexRgba("#6a4234");
  windows.forEach((win, wi) => {
    const mid = win.y + Math.floor(win.h / 2);
    for (let y = win.y; y < win.y + win.h; y += 1) {
      for (let x = win.x; x < win.x + win.w; x += 1) {
        const i = (y * px.width + x) * 4;
        if (y === mid) {
          px.data.set(shelf, i);
          continue;
        }
        const top = y < mid ? win.y : mid + 1;
        const n = x - win.x + wi * 3 + (y < mid ? 0 : 4);
        // Every third book is one pixel shorter.
        const short = n % 3 === 1 && y === top;
        px.data.set(short ? back : hexRgba(SPINES[n % SPINES.length]), i);
      }
    }
  });
}

/**
 * Coffee shop roof: the bakery's orange tiles turned roasted-coffee brown.
 * Exact pack colours only; everything else is kept.
 */
const CAFE_ROOF: Record<string, string> = {
  c8843a: "8a5a3a",
  e8b05a: "b07a4e",
  "9a5a2a": "5e3a26",
};

/** Bakery windows lit at night (the pack's own night colours). */
const LIT_WINDOWS: Record<string, string> = {
  "263068": "f0a848",
  "34509a": "f8d878",
  f0f0f6: "fffbe0",
};

function remap(px: Pixels, map: Record<string, string>): void {
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const k = ((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]).toString(16).padStart(6, "0");
    const to = map[k];
    if (to) d.set(hexRgba(`#${to}`).slice(0, 3), i);
  }
}

export function cafeRoof(px: Pixels): void {
  remap(px, CAFE_ROOF);
}

export function litWindows(px: Pixels): void {
  remap(px, LIT_WINDOWS);
}

/** The bakery's wall plaque face (sprite px), where the cup is painted. */
export const BAKERY_PLAQUE = { x: 6, y: 40, w: 10, h: 7 } as const;

/**
 * The coffee shop: the pack's bakery with a brown roof and a coffee cup on
 * its wall plaque in place of the loaf; lit windows for night.
 */
export function cafeSprite(px: Pixels, night: boolean): void {
  cafeRoof(px);
  const face = hexRgba("#9c7450");
  const P = BAKERY_PLAQUE;
  for (let y = P.y; y < P.y + P.h; y += 1) for (let x = P.x; x < P.x + P.w; x += 1) px.data.set(face, (y * px.width + x) * 4);
  stampArt(px, iconArt("cup"), P.x, P.y);
  if (night) litWindows(px);
}

// ----------------------------------------------------------------- gallery

/** The chapel's spire tip without its cross (sprite px 33..38, rows 6..9). */
const SPIRE_TIP = pixelArt([
  "..oo..",
  ".oAno.",
  "oAAnno",
  "oAlAno",
]);

/** An old film camera, front view, for the niche where the bell hung. */
const FILM_CAMERA = pixelArt([
  "..mmm....yy.",
  "oooooooooooo",
  "cyccmmmmcccc",
  "cccmwaaamccc",
  "kkkmaaabmkkk",
  "kkkmaabbmkkk",
  "kkkkmmmmkkkk",
  "kkkkkkkkkkkk",
  "oooooooooooo",
]);

/**
 * The photo gallery: the chapel sprite (day or night) with the cross taken off
 * the spire and a camera in place of the bell. The door, windows and roof stay.
 */
export function gallerySprite(px: Pixels): void {
  for (let y = 0; y <= 9; y += 1) for (let x = 30; x <= 42; x += 1) px.data.fill(0, (y * px.width + x) * 4, (y * px.width + x + 1) * 4);
  stampArt(px, SPIRE_TIP, 33, 6);
  // Empty the niche below its beam (row 34), then stand the camera in it.
  const niche = hexRgba("#1a1018");
  for (let y = 35; y <= 44; y += 1) for (let x = 30; x <= 41; x += 1) px.data.set(niche, (y * px.width + x) * 4);
  stampArt(px, FILM_CAMERA, 30, 35);
}

// ------------------------------------------------------------------- guild

/** One frame of the pack's open blacksmith's workshop. */
export const GUILD_FRAME_W = 64;
/** The guild's front door, sprite px: the same size as the pack's small houses' doors. */
export const GUILD_DOOR = { x: 18, y: 35, w: 12, h: 15 } as const;
/** The same door on the pack's bakery front. */
const BAKERY_DOOR = { x: 20, y: 37 } as const;

/**
 * The craftsmen's guild (Owner, 2026-12-24: "กิลด์ยังไม่มีประตู เห็นแต่เตาไฟด้านหน้า"):
 * the pack's open workshop with a door where the hero goes in. The forge, which
 * stood there, moves to the right end of the back wall and the anvil and two
 * tools to the left. Works on every frame of the strip; `bakery` gives the door.
 */
export function guildSprite(px: Pixels, bakery: Pixels): void {
  const src: Pixels = { data: new Uint8ClampedArray(px.data), width: px.width, height: px.height };
  const copy = (from: Pixels, sx: number, sy: number, x: number, y: number) => {
    const i = (sy * from.width + sx) * 4;
    px.data.set(from.data.subarray(i, i + 4), (y * px.width + x) * 4);
  };
  for (let f = 0; f < px.width; f += GUILD_FRAME_W) {
    const block = (sx: number, sy: number, w: number, h: number, x: number) => {
      for (let r = sy; r < sy + h; r += 1) for (let c = 0; c < w; c += 1) copy(src, f + sx + c, r, f + x + c, r);
    };
    // The posts lose the old fire's light, then clean stone (8 px courses) covers the whole wall.
    for (let y = 37; y <= 46; y += 1) for (let x = 1; x <= 4; x += 1) copy(src, f + x, 30, f + x, y);
    for (let y = 22; y <= 49; y += 1) for (let x = 5; x <= 58; x += 1) copy(src, f + 32 + (x % 8), 22 + ((y - 22) % 8), f + x, y);
    // Two tools over the anvil, left of the door.
    block(40, 25, 8, 10, 6);
    block(48, 38, 10, 12, 5);
    // The forge under its hood, its light mirrored to the left side.
    block(8, 22, 16, 11, 39);
    block(5, 32, 22, 18, 36);
    for (let y = 37; y <= 48; y += 1) for (let c = 0; c < 5; c += 1) copy(src, f + 27 + c, y, f + 35 - c, y);
    // The outline under the forge glowed; the door and a stone step to it.
    for (let x = 12; x <= 22; x += 1) copy(src, f + 5, 50, f + x, 50);
    const D = GUILD_DOOR;
    for (let y = 0; y < D.h; y += 1) for (let x = 0; x < D.w; x += 1) copy(bakery, BAKERY_DOOR.x + x, BAKERY_DOOR.y + y, f + D.x + x, D.y + y);
    // Its stone frame is lighter than on the plaster houses, or it is lost in this wall.
    const frame = hexRgba("#868aa0");
    for (let x = 0; x < D.w; x += 1) px.data.set(frame, (D.y * px.width + f + D.x + x) * 4);
    for (let y = 0; y < D.h; y += 1) for (const x of [0, D.w - 1]) px.data.set(frame, ((D.y + y) * px.width + f + D.x + x) * 4);
    for (let x = D.x - 1; x <= D.x + D.w; x += 1) {
      px.data.set(hexRgba("#868aa0"), (50 * px.width + f + x) * 4);
      px.data.set(hexRgba("#434258"), (51 * px.width + f + x) * 4);
    }
  }
}

// --------------------------------------------------------------------- pier

/**
 * Small wooden pier reaching west into the pond (TOWN_PIER: x 9..12, y 23..24).
 * Deck covers world px x 144..192, y 368..384, with the shore end overlapping
 * the grass by 3 px and two posts reaching 4 px into the water.
 */
export function drawPier(ctx: CanvasRenderingContext2D): void {
  const x0 = 144;
  const y0 = 368;
  const w = 48;
  const h = 16;
  const overlap = 3;
  const totalW = w + overlap;

  // Darker water shadow directly under the deck.
  ctx.fillStyle = "rgba(28, 18, 34, 0.32)";
  ctx.fillRect(x0, y0 + h, w, 3);

  // Two wooden posts at the end and middle reaching 4 px into the water.
  for (const px of [x0 + 1, x0 + 23]) {
    ctx.fillStyle = DECOR_PALETTE.o;
    ctx.fillRect(px, y0 + h - 2, 4, 6);
    ctx.fillStyle = DECOR_PALETTE.D;
    ctx.fillRect(px + 1, y0 + h - 2, 2, 5);
    ctx.fillStyle = DECOR_PALETTE.F;
    ctx.fillRect(px + 1, y0 + h - 2, 1, 4);
  }

  // Plank base and vertical boards across the walk direction (about 4 px wide).
  ctx.fillStyle = DECOR_PALETTE.F;
  ctx.fillRect(x0, y0, totalW, h);
  for (let i = 0; i < totalW; i += 4) {
    const bx = x0 + i;
    const bw = Math.min(3, x0 + totalW - bx);
    const tone = (i / 4) % 3;
    ctx.fillStyle = tone === 0 ? DECOR_PALETTE.f : tone === 1 ? DECOR_PALETTE.F : "#7a4e37";
    ctx.fillRect(bx, y0 + 1, bw, h - 3);
    // Dark gap between boards.
    if (bx + 3 < x0 + totalW) {
      ctx.fillStyle = DECOR_PALETTE.D;
      ctx.fillRect(bx + 3, y0 + 1, 1, h - 3);
    }
    // Nail dots near upper and lower edges.
    if (bw >= 2) {
      ctx.fillStyle = DECOR_PALETTE.D;
      ctx.fillRect(bx + 1, y0 + 3, 1, 1);
      ctx.fillRect(bx + 1, y0 + h - 5, 1, 1);
    }
  }

  // 1 px light upper edge.
  ctx.fillStyle = DECOR_PALETTE.f;
  ctx.fillRect(x0, y0, totalW, 1);

  // Dark front edge, 2 px high.
  ctx.fillStyle = DECOR_PALETTE.D;
  ctx.fillRect(x0, y0 + h - 2, totalW, 1);
  ctx.fillStyle = DECOR_PALETTE.o;
  ctx.fillRect(x0, y0 + h - 1, totalW, 1);
}
