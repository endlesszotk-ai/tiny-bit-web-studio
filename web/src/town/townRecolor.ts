/**
 * Lab town: pure pixel edits on RGBA buffers, done once at load time.
 *
 * - Jai: the Puny Characters "Character-Base" sheet (Shade, CC0) dressed to
 *   the Owner's description: dark brown wavy hair with a two-block cut,
 *   medium glasses, black tee, jeans, red sneakers and a white hot-coffee
 *   mug with a handle in the right hand (Owner, 2026-12-17: no camera, no
 *   laptop; the iced cup was swapped for a steaming mug). Painted per region, frame by frame.
 * - Winter: greens turned to snow on ground tiles, trees and bushes.
 * - Daytime lamps: the lit glass turned to plain glass.
 *
 * No DOM here, so node --test can check it.
 */
import type { WalkInId } from "./interiors.ts";

export interface Pixels {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
}

export type Facing = "down" | "up" | "left" | "right";

type RGB = [number, number, number];

function hex(c: string): RGB {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function key(r: number, g: number, b: number): string {
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function get(p: Pixels, x: number, y: number): { rgb: RGB; a: number; k: string } | null {
  if (x < 0 || y < 0 || x >= p.width || y >= p.height) return null;
  const i = (y * p.width + x) * 4;
  const rgb: RGB = [p.data[i], p.data[i + 1], p.data[i + 2]];
  return { rgb, a: p.data[i + 3], k: key(rgb[0], rgb[1], rgb[2]) };
}

function put(p: Pixels, x: number, y: number, c: RGB, a = 255): void {
  if (x < 0 || y < 0 || x >= p.width || y >= p.height) return;
  const i = (y * p.width + x) * 4;
  p.data[i] = c[0];
  p.data[i + 1] = c[1];
  p.data[i + 2] = c[2];
  p.data[i + 3] = a;
}

/** Replace exact colours (opaque pixels only). Returns how many changed. */
export function recolor(p: Pixels, map: Readonly<Record<string, string>>): number {
  const parsed = new Map(Object.entries(map).map(([k, v]) => [k, hex(v)]));
  let n = 0;
  for (let i = 0; i < p.data.length; i += 4) {
    if (p.data[i + 3] === 0) continue;
    const to = parsed.get(key(p.data[i], p.data[i + 1], p.data[i + 2]));
    if (!to) continue;
    p.data[i] = to[0];
    p.data[i + 1] = to[1];
    p.data[i + 2] = to[2];
    n += 1;
  }
  return n;
}

/** Apply a per-pixel function to every opaque pixel. */
export function mapPixels(p: Pixels, fn: (rgb: RGB) => RGB | null): void {
  for (let i = 0; i < p.data.length; i += 4) {
    if (p.data[i + 3] === 0) continue;
    const out = fn([p.data[i], p.data[i + 1], p.data[i + 2]]);
    if (!out) continue;
    p.data[i] = out[0];
    p.data[i + 1] = out[1];
    p.data[i + 2] = out[2];
  }
}

/**
 * Shrink a strip of `frames` equal frames to frames of outW x outH, one
 * world pixel each. Each output pixel averages a 4x4 sample of its source
 * area (colour weighted by alpha); alpha is then cut to fully on or off so the
 * edges stay crisp. Used for the cats, whose 20x16 pack frames are taller
 * than a Puny hero (Owner, 2026-12-17: cats smaller than the player).
 */
export function shrinkStrip(src: Pixels, frames: number, outW: number, outH: number): Pixels {
  const inW = src.width / frames;
  const inH = src.height;
  const width = outW * frames;
  const data = new Uint8ClampedArray(width * outH * 4);
  const S = 4;
  for (let f = 0; f < frames; f += 1) {
    for (let y = 0; y < outH; y += 1) {
      for (let x = 0; x < outW; x += 1) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let j = 0; j < S; j += 1) {
          for (let i = 0; i < S; i += 1) {
            const sx = Math.min(inW - 1, Math.floor(((x + (i + 0.5) / S) * inW) / outW)) + f * inW;
            const sy = Math.min(inH - 1, Math.floor(((y + (j + 0.5) / S) * inH) / outH));
            const k = (sy * src.width + sx) * 4;
            const al = src.data[k + 3];
            r += src.data[k] * al;
            g += src.data[k + 1] * al;
            b += src.data[k + 2] * al;
            a += al;
          }
        }
        const o = (y * width + f * outW + x) * 4;
        if (a / (S * S) < 110) continue;
        data[o] = Math.round(r / a);
        data[o + 1] = Math.round(g / a);
        data[o + 2] = Math.round(b / a);
        data[o + 3] = 255;
      }
    }
  }
  return { data, width, height: outH };
}

const SNOW: RGB[] = [hex("#8da3bb"), hex("#b9c8d8"), hex("#dfe7f0"), hex("#f6f9fc")];

/** Greenish pixel → snow shade by brightness; anything else unchanged. */
export function snowColor([r, g, b]: RGB): RGB | null {
  if (!(g > r + 8 && g >= b)) return null;
  const lum = r * 0.3 + g * 0.59 + b * 0.11;
  const idx = lum < 70 ? 0 : lum < 110 ? 1 : lum < 150 ? 2 : 3;
  return SNOW[idx];
}

/** Lit lamp glass (warm yellow) → unlit glass for daytime. */
export function lampOffColor([r, g, b]: RGB): RGB | null {
  if (r > 190 && g > 140 && b < 160) return r > 240 && g > 220 ? hex("#c7d3d9") : hex("#9fb0b8");
  return null;
}

// ------------------------------------------------------------------ Jai

/** Puny sheet layout: 32x32 cells; rows 0/2/4/6 face down/right/up/left. */
export const PUNY_CELL = 32;
export const PUNY_FACING_ROW: Readonly<Record<Facing, number>> = { down: 0, right: 2, up: 4, left: 6 };
/** Walk cycle columns used by the scene. */
export const PUNY_WALK_COLS = 4;

/** Character-Base colours (exact, read off the sheet on 2026-12-17). */
const BASE = {
  outline: "#040404",
  skin: "#d97f40",
  light: "#f7d099",
  dark: "#aa5a33",
  highlight: "#fae7b5",
  mid: "#f6a954",
  eye: "#e8e8e8",
  shadow: "#84482a",
} as const;

const C = {
  outline: hex("#040404"),
  hairLight: hex("#5b3a26"),
  hair: hex("#43291a"),
  hairDark: hex("#2c1a10"),
  undercut: hex("#4f382b"),
  shirtLight: hex("#3a3a44"),
  shirt: hex("#2b2b33"),
  shirtDark: hex("#1d1d24"),
  jeans: hex("#4a6fa5"),
  jeansDark: hex("#34507e"),
  shoe: hex("#e0453a"),
  shoeDark: hex("#a62c25"),
  lens: hex("#bcd6e0"),
  frame: hex("#15151b"),
  mug: hex("#f8f6f0"),
  mugShade: hex("#c9ccd2"),
  mugRim: hex("#ffffff"),
} as const;

const LIGHT_KEYS = new Set<string>([BASE.light, BASE.highlight]);
const DARK_KEYS = new Set<string>([BASE.dark, BASE.shadow]);

function shade(k: string, light: RGB, mid: RGB, dark: RGB): RGB {
  if (LIGHT_KEYS.has(k)) return light;
  if (DARK_KEYS.has(k)) return dark;
  return mid;
}

interface Cell {
  x0: number;
  y0: number;
  /** First opaque row (top of the head), cell-relative. */
  top: number;
}

function isBody(p: Pixels, x: number, y: number): boolean {
  const px = get(p, x, y);
  return !!px && px.a > 0 && px.k !== BASE.outline;
}

function cellTop(p: Pixels, x0: number, y0: number): number {
  for (let y = 0; y < PUNY_CELL; y += 1) {
    for (let x = 0; x < PUNY_CELL; x += 1) {
      const px = get(p, x0 + x, y0 + y);
      if (px && px.a > 0) return y;
    }
  }
  return -1;
}

/** Cell-relative x of every body (non-outline) pixel on a row. */
function bodyXs(p: Pixels, c: Cell, r: number): number[] {
  const xs: number[] = [];
  for (let x = 0; x < PUNY_CELL; x += 1) if (isBody(p, c.x0 + x, c.y0 + c.top + r)) xs.push(x);
  return xs;
}

/** Lowest body pixel in its column (feet). */
function isColumnBottom(p: Pixels, x: number, y: number, cellBottom: number): boolean {
  for (let yy = y + 1; yy < cellBottom; yy += 1) if (isBody(p, x, yy)) return false;
  return true;
}

type Plot = (x: number, y: number, c: RGB) => void;

/** Draw item pixels (cell-relative to row `top`) and outline them. */
function drawItem(p: Pixels, c: Cell, pixels: [number, number, RGB][]): void {
  const taken = new Set<string>();
  for (const [x, r, col] of pixels) {
    put(p, c.x0 + x, c.y0 + c.top + r, col);
    taken.add(`${x},${r}`);
  }
  for (const [x, r] of pixels) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const nr = r + dy;
      if (taken.has(`${nx},${nr}`) || nx < 0 || nx >= PUNY_CELL) continue;
      const px = get(p, c.x0 + nx, c.y0 + c.top + nr);
      if (px && px.a === 0) put(p, c.x0 + nx, c.y0 + c.top + nr, C.outline);
    }
  }
}

/** Where the steam rises from: just above the mug's rim, in sheet px. */
export interface SteamAnchor {
  x: number;
  y: number;
}

/** Mug body width and height (the handle adds two columns on one side). */
export const MUG_W = 5;
export const MUG_H = 6;

/**
 * White hot-coffee mug with a handle, upright (Owner, 2026-12-17: "แก้วกาแฟร้อน
 * มีหูจับสีขาว ไม่ต้องเห็นน้ำในแก้ว แต่มีควันลอยออกมา"). No liquid shows;
 * the renderer adds the rising steam. Body 5x6 with its left edge at x and
 * rim at row r; the handle is a 2-column loop on `handle` side, the side of
 * the hand that holds it (its hole is left clear so drawItem's outline
 * fills it). drawItem adds the dark outline.
 */
export function mugPixels(x: number, r: number, handle: "left" | "right"): [number, number, RGB][] {
  const out: [number, number, RGB][] = [];
  for (let dy = 0; dy < MUG_H; dy += 1) {
    for (let dx = 0; dx < MUG_W; dx += 1) {
      let col = C.mug;
      if (dy === 0) col = C.mugRim;
      else if (dy === MUG_H - 1 || dx === MUG_W - 1) col = C.mugShade;
      out.push([x + dx, r + dy, col]);
    }
  }
  // Handle loop beside rows 1..4: outer column full, inner column top and
  // bottom only (the gap is the hole).
  const outer = handle === "left" ? x - 2 : x + MUG_W + 1;
  const inner = handle === "left" ? x - 1 : x + MUG_W;
  for (let dy = 1; dy <= 4; dy += 1) out.push([outer, r + dy, C.mug]);
  out.push([inner, r + 1, C.mug], [inner, r + 4, C.mug]);
  return out;
}

function paintCell(p: Pixels, c: Cell, facing: Facing, dress: boolean | JaiOutfit): SteamAnchor | null {
  const outfit = typeof dress === "boolean" ? null : dress;
  const [shirtLight, shirt, shirtDark] = outfit?.shirt ?? [C.shirtLight, C.shirt, C.shirtDark];
  const side = facing === "left" || facing === "right";
  const bottom = c.y0 + PUNY_CELL;
  const plot: Plot = (x, r, col) => put(p, c.x0 + x, c.y0 + c.top + r, col);
  // Snapshot of the base colours so painted pixels never feed later rules.
  const base = (x: number, r: number) => get(p, c.x0 + x, c.y0 + c.top + r);
  const rows: { x: number; r: number; k: string }[] = [];
  for (let r = 0; r < PUNY_CELL - c.top; r += 1) {
    for (const x of bodyXs(p, c, r)) rows.push({ x, r, k: base(x, r)!.k });
  }
  const at = new Map(rows.map((q) => [`${q.x},${q.r}`, q.k]));
  const rowXs = (r: number) => rows.filter((q) => q.r === r).map((q) => q.x);
  const shirtFrom = side ? 8 : 7;
  const shirtTo = side ? 9 : 10;
  const legsFrom = shirtTo + 1;

  for (const { x, r, k } of rows) {
    const xs = rowXs(r);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    // ---- hair (wavy: keeps the base's light/dark texture)
    let hair = r >= 1 && r <= 2;
    if (r === 3) hair = facing === "down" ? x === minX || x === maxX || x === minX + 1 || x === 16 : true;
    if (facing === "up" && r === 4) hair = true;
    if (side && r === 4) hair = facing === "right" ? x < 16 : x > 15;
    if (hair) {
      plot(x, r, shade(k, C.hairLight, C.hair, C.hairDark));
      continue;
    }
    // ---- two-block: short darker sides / nape
    const undercut =
      (facing === "down" && r === 4 && (x === minX || x === maxX)) ||
      (facing === "up" && r === 5) ||
      (side && (r === 5 || r === 6) && (facing === "right" ? x <= minX + 1 : x >= maxX - 1) && k !== BASE.eye);
    if (undercut) {
      plot(x, r, C.undercut);
      continue;
    }
    // ---- glasses
    if (k === BASE.eye) {
      plot(x, r, C.lens);
      continue;
    }
    // ---- shirt (short sleeves) and arms
    if (r >= shirtFrom && r <= shirtTo) {
      if (facing === "down" && r === 7 && (x === 15 || x === 16)) continue; // neck
      const arm = side ? false : r >= 9 && Math.abs(x - 15.5) > 3;
      if (arm) continue;
      plot(x, r, shade(k, shirtLight, shirt, shirtDark));
      continue;
    }
    // ---- legs and sneakers (hands in side view stay skin)
    if (r >= legsFrom) {
      if (side && r <= 11 && (k === BASE.mid || k === BASE.light)) continue;
      const feet = r >= (side ? 11 : 12) && isColumnBottom(p, c.x0 + x, c.y0 + c.top + r, bottom);
      if (feet) plot(x, r, DARK_KEYS.has(k) ? C.shoeDark : C.shoe);
      else plot(x, r, DARK_KEYS.has(k) ? C.jeansDark : C.jeans);
    }
  }

  // ---- glasses frames (top rim over each lens; temple in side view)
  for (const { x, r, k } of rows) {
    if (k !== BASE.eye) continue;
    if (at.get(`${x},${r - 1}`) !== BASE.eye) plot(x, r - 1, C.frame);
    if (!side) {
      const pupil = facing === "down" ? (x < 16 ? x + 1 : x - 1) : x;
      if (pupil !== x && at.get(`${pupil},${r - 1}`) !== undefined && at.get(`${pupil},${r - 1}`) !== BASE.eye) plot(pupil, r - 1, C.frame);
    } else if (at.get(`${x},${r - 1}`) !== BASE.eye) {
      const back = facing === "right" ? x - 1 : x + 1;
      if (at.get(`${back},${r}`) !== undefined) plot(back, r, C.frame);
    }
  }

  // The suit recolours every non-skin pixel, so it goes on before the mug.
  if (dress === true) paintSuitCell(p, c, SUIT_FRONTS[PUNY_FACING_ROW[facing]]);
  if (outfit) paintOutfitCell(p, c, facing, outfit, rows);

  // ---- hot coffee mug in the right hand (screen left when facing down,
  // screen right when facing up; hidden behind the body facing left). The
  // hand holds it by the handle, so the handle sits on the hand's side
  // (Owner, 2026-12-17: "หูแก้วต้องอยู่ฝั่งที่มือถือแก้ว"); the handle's
  // lower half is level with the hand.
  let mug: { x: number; r: number; handle: "left" | "right" } | null = null;
  if (facing === "down") {
    mug = { x: 3, r: 6, handle: "right" };
  } else if (facing === "up") {
    mug = { x: 24, r: 6, handle: "left" };
  } else if (facing === "right") {
    const handRow = rows.filter((q) => q.r === 10 && (q.k === BASE.mid || q.k === BASE.light)).map((q) => q.x);
    if (handRow.length) mug = { x: Math.max(...handRow) + 3, r: 6, handle: "left" };
  }
  if (!mug) return null;
  drawItem(p, c, mugPixels(mug.x, mug.r, mug.handle));
  return { x: c.x0 + mug.x + Math.floor(MUG_W / 2), y: c.y0 + c.top + mug.r - 2 };
}

/**
 * Paint Jai onto a copy of the Puny "Character-Base" sheet, in place.
 * Only the rows the scene uses (four facings) and their walk columns.
 * Returns where the mug's steam rises in each painted cell, keyed by the
 * cell's top-left sheet px ("sx,sy").
 *
 * `suited` dresses him in the gallery's black suit, still holding the mug
 * (Owner, 2026-12-24: "พนักงานต้อนรับเปลี่ยนเป็น จ๋าย Analog Shooter เป็นจ๋ายใส่สูท
 * แต่ก็ยังถือแก้วกาแฟอยู่"). A `JaiOutfit` instead dresses him for a room.
 */
export function makePunyJaiSheet(p: Pixels, dress: boolean | JaiOutfit = false): Record<string, SteamAnchor> {
  const steam: Record<string, SteamAnchor> = {};
  for (const facing of Object.keys(PUNY_FACING_ROW) as Facing[]) {
    const row = PUNY_FACING_ROW[facing];
    for (let col = 0; col < PUNY_WALK_COLS; col += 1) {
      const x0 = col * PUNY_CELL;
      const y0 = row * PUNY_CELL;
      if (x0 + PUNY_CELL > p.width || y0 + PUNY_CELL > p.height) continue;
      const top = cellTop(p, x0, y0);
      if (top < 0) continue;
      const a = paintCell(p, { x0, y0, top }, facing, dress);
      if (a) steam[`${x0},${y0}`] = a;
    }
  }
  return steam;
}

// ------------------------------------------------------------ room outfits

/** What Jai wears over his jeans and sneakers in a walk-in room. */
export interface JaiOutfit {
  shirt: readonly [light: RGB, mid: RGB, dark: RGB];
  apron?: readonly [main: RGB, dark: RGB];
  /** Diagonal bag strap. */
  strap?: RGB;
  /** Head band. */
  band?: RGB;
  cap?: { main: RGB; dark: RGB; brim: RGB; badge: RGB };
  /** Fortune teller's red head cloth with gold band, back knot, gold beads and red sash. */
  headCloth?: { main: RGB; dark: RGB; band: RGB; gold: RGB; sash: RGB };
}

/** By room id (townRecolor only needs the type of interiors.ts). */
export const JAI_OUTFITS: Readonly<Record<string, JaiOutfit>> = {
  inn: { shirt: [hex("#f1e7d0"), hex("#dccbaa"), hex("#b39d78")], apron: [hex("#5f7a55"), hex("#45593e")] },
  guild: { shirt: [hex("#b96f63"), hex("#94504a"), hex("#6c3a38")], apron: [hex("#8a5a34"), hex("#5f3b22")], band: hex("#d9b45a") },
  shop: {
    shirt: [hex("#9a62b8"), hex("#74458f"), hex("#533068")],
    apron: [hex("#e0a02c"), hex("#a8741c")],
    cap: { main: hex("#74458f"), dark: hex("#533068"), brim: hex("#e0a02c"), badge: hex("#fff4c8") },
  },
  post: {
    shirt: [hex("#5484cc"), hex("#3b64a8"), hex("#2a4878")],
    strap: hex("#8a5a34"),
    cap: { main: hex("#3b64a8"), dark: hex("#2a4878"), brim: hex("#1d2f50"), badge: hex("#f6d46a") },
  },
  library: { shirt: [hex("#a04a52"), hex("#7d3440"), hex("#5a242e")] },
  career: { shirt: [C.shirtLight, C.shirt, C.shirtDark], apron: [hex("#c07a45"), hex("#8a5230")] },
  "jai-house": {
    shirt: [hex("#f7f2e4"), hex("#efe6d2"), hex("#cfc3a8")],
    headCloth: {
      main: hex("#b8322c"),
      dark: hex("#7d1f22"),
      band: hex("#e0a02c"),
      gold: hex("#f6d46a"),
      sash: hex("#b8322c"),
    },
  },
} satisfies Record<WalkInId, JaiOutfit>;

/** `rows` are the base sheet's body pixels of this cell, so the outline and empty px are never dressed. */
function paintOutfitCell(p: Pixels, c: Cell, facing: Facing, o: JaiOutfit, rows: readonly { x: number; r: number; k: string }[]): void {
  const side = facing === "left" || facing === "right";
  const bottom = c.y0 + PUNY_CELL;
  const plot: Plot = (x, r, col) => put(p, c.x0 + x, c.y0 + c.top + r, col);
  const inFront = (x: number) => (facing === "right" ? x >= 16 : x <= 15);
  const onTorso = (x: number) => Math.abs(x - 15.5) <= 2.5;

  for (const { x, r, k } of rows) {
    if (o.apron) {
      const [main, dark] = o.apron;
      // The shoes (lowest pixel of a leg) and, side on, the hands stay bare.
      const feet = r >= (side ? 11 : 12) && isColumnBottom(p, c.x0 + x, c.y0 + c.top + r, bottom);
      const hand = side && r >= 10 && (k === BASE.mid || k === BASE.light);
      if (facing === "up") {
        if (r === 10 && onTorso(x)) plot(x, r, dark);
      } else if (r >= 8 && r <= 11 && !feet && !hand) {
        if (side && inFront(x)) plot(x, r, main);
        else if (!side && onTorso(x)) plot(x, r, Math.abs(x - 15.5) === 2.5 ? dark : main);
      }
      if (facing === "down" && r === 7 && (x === 14 || x === 17)) plot(x, r, main);
    }
    // One px per row, shoulder to hip; mirrored seen from behind.
    if (o.strap && !side && r >= 7 && r <= 10 && x === (facing === "down" ? 24 - r : r + 7)) plot(x, r, o.strap);
    if (o.band && r === 2) plot(x, r, o.band);
  }

  if (o.headCloth) {
    const { main, dark, band, gold, sash } = o.headCloth;
    // Red head cloth on rows 1..2 with a gold band along row 2; brown hair at row 3 stays visible.
    const r1 = rows.filter((q) => q.r === 1).map((q) => q.x);
    if (r1.length) {
      const right = Math.max(...r1);
      for (const x of r1) plot(x, 1, x === right ? dark : main);
      if (facing === "down" && r1.includes(15)) plot(15, 1, gold);
      if (c.top > 0) {
        drawItem(
          p,
          c,
          r1.map((x): [number, number, RGB] => [x, 0, main]),
        );
      }
    }
    const r2 = rows.filter((q) => q.r === 2).map((q) => q.x);
    if (r2.length) {
      for (const x of r2) plot(x, 2, band);
      if (facing === "up") {
        // Knot resting at the back of the head.
        const mid = r2.filter((x) => x === 15 || x === 16);
        for (const x of mid) plot(x, 2, dark);
      }
    }
    // Knot sticking out behind the cloth (down: right side; side: behind the head).
    const knotBase = r2.length ? r2 : r1;
    if (knotBase.length && facing !== "up") {
      const minX = Math.min(...knotBase);
      const maxX = Math.max(...knotBase);
      const knotPixels: [number, number, RGB][] =
        facing === "right"
          ? [
              [minX - 1, 1, main],
              [minX - 2, 1, dark],
              [minX - 1, 2, dark],
            ]
          : [
              [maxX + 1, 1, main],
              [maxX + 2, 1, dark],
              [maxX + 1, 2, dark],
            ];
      drawItem(p, c, knotPixels);
    }
    // Gold beads necklace across the cream shirt.
    const shirtRow = (r: number) => new Set(rows.filter((q) => q.r === r).map((q) => q.x));
    const s8 = shirtRow(8);
    const s9 = shirtRow(9);
    const s10 = shirtRow(10);
    if (facing === "down") {
      for (const x of [13, 18]) if (s8.has(x)) plot(x, 8, gold);
      for (const x of [14, 17]) if (s9.has(x)) plot(x, 9, gold);
      for (const x of [15, 16]) if (s10.has(x)) plot(x, 10, gold);
    } else if (facing === "up") {
      for (const x of [14, 15, 16, 17]) if (s8.has(x)) plot(x, 8, gold);
    } else if (s8.size) {
      const frontX = facing === "right" ? Math.max(...s8) - 1 : Math.min(...s8) + 1;
      plot(frontX, 8, gold);
    }
    // Red sash across the waist.
    if (side) {
      for (const q of rows) {
        if (q.r === 9) plot(q.x, 9, sash);
      }
    } else {
      for (const x of s10) {
        if (Math.abs(x - 15.5) <= 2.5) plot(x, 10, sash);
      }
    }
  }

  if (!o.cap) return;
  const { main, dark, brim, badge } = o.cap;
  for (const r of [1, 2]) {
    const xs = rows.filter((q) => q.r === r).map((q) => q.x);
    const right = Math.max(...xs);
    for (const x of xs) plot(x, r, r === 2 || x === right ? dark : main);
  }
  if (facing === "down") plot(15, 2, badge);
  // One row taller: the head's top outline becomes cap, outlined again above.
  if (c.top > 0) {
    drawItem(p, c, rows.filter((q) => q.r === 1).map((q): [number, number, RGB] => [q.x, 0, main]));
  }
  if (facing === "up") return;
  const front = rows.filter((q) => q.r === 3 && (!side || inFront(q.x))).map((q) => q.x);
  if (side && front.length) front.push(facing === "right" ? Math.max(...front) + 1 : Math.min(...front) - 1);
  drawItem(p, c, front.map((x): [number, number, RGB] => [x, 3, brim]));
}

// ------------------------------------------------------------ gallery suit

const SUIT = {
  light: hex("#40404c"),
  mid: hex("#2b2b34"),
  dark: hex("#1c1c23"),
  shoe: hex("#15151a"),
  shirt: hex("#ffffff"),
  tie: hex("#0c0c10"),
} as const;

const SKIN_KEYS = new Set<string>([BASE.skin, BASE.light, BASE.dark, BASE.highlight, BASE.mid, BASE.shadow]);

/** Shirt front and bow tie as [x, r] per sheet row facing the viewer or sideways. */
interface SuitFront {
  shirt: [number, number][];
  tie: [number, number][];
}

const mirrored = ({ shirt, tie }: SuitFront): SuitFront => ({
  shirt: shirt.map(([x, r]) => [31 - x, r]),
  tie: tie.map(([x, r]) => [31 - x, r]),
});

const FRONT_DOWN: SuitFront = { shirt: [[14, 9], [17, 9], [15, 10], [16, 10]], tie: [[15, 9], [16, 9]] };
const FRONT_DOWN_RIGHT: SuitFront = { shirt: [[15, 9], [18, 9], [16, 10], [17, 10]], tie: [[16, 9], [17, 9]] };
const FRONT_RIGHT: SuitFront = { shirt: [[17, 9], [18, 10]], tie: [[18, 9]] };

/** By sheet row (0 down, clockwise on screen to 7 down-left); back views have none. */
const SUIT_FRONTS: readonly (SuitFront | null)[] = [
  FRONT_DOWN,
  FRONT_DOWN_RIGHT,
  FRONT_RIGHT,
  null,
  null,
  null,
  mirrored(FRONT_RIGHT),
  mirrored(FRONT_DOWN_RIGHT),
];

function paintSuitCell(p: Pixels, c: Cell, front: SuitFront | null): void {
  const bottom = c.y0 + PUNY_CELL;
  // Top to bottom, so the look at the row below reads untouched pixels.
  for (let r = 7; c.top + r < PUNY_CELL; r += 1) {
    const y = c.y0 + c.top + r;
    for (let x = 0; x < PUNY_CELL; x += 1) {
      const px = get(p, c.x0 + x, y);
      if (!px || px.a === 0 || px.k === BASE.outline || px.k === BASE.eye) continue;
      const skin = SKIN_KEYS.has(px.k);
      if (skin) {
        if (r === 7 || (r === 8 && Math.abs(x - 15.5) <= 3)) continue; // face and chin
        const below = y + 1 < bottom ? get(p, c.x0 + x, y + 1) : null;
        if (!below || below.a === 0 || !SKIN_KEYS.has(below.k)) continue; // hand
      }
      const shoe = !skin && r >= 11 && isColumnBottom(p, c.x0 + x, y, bottom);
      const cloth = r === 8 ? SUIT.light : r >= 10 ? SUIT.dark : SUIT.mid;
      put(p, c.x0 + x, y, shoe ? SUIT.shoe : cloth);
    }
  }
  if (!front) return;
  for (const [pixels, colour] of [[front.shirt, SUIT.shirt], [front.tie, SUIT.tie]] as const) {
    for (const [x, r] of pixels) {
      const px = get(p, c.x0 + x, c.y0 + c.top + r);
      if (px && px.a > 0 && px.k !== BASE.outline && !SKIN_KEYS.has(px.k)) put(p, c.x0 + x, c.y0 + c.top + r, colour);
    }
  }
}

/**
 * Black suit for the hero inside the photo gallery (Owner, 2026-12-24:
 * "เมื่อเดินเข้าแกลลอรี่ชุดฮีโร่จะเปลี่ยนเป็นชุดสูทสีดำ"), painted in place on a
 * copy of a hero sheet: all eight rows and their walk columns. Headgear, face
 * and hands stay the hero's own. The head's top row is read off `base`, the
 * bareheaded Character-Base sheet, which the hero sheets align with.
 */
export function makePunySuitSheet(p: Pixels, base: Pixels): void {
  SUIT_FRONTS.forEach((front, row) => {
    const y0 = row * PUNY_CELL;
    for (let col = 0; col < PUNY_WALK_COLS; col += 1) {
      const x0 = col * PUNY_CELL;
      if (x0 + PUNY_CELL > p.width || y0 + PUNY_CELL > p.height) continue;
      const top = cellTop(base, x0, y0);
      if (top < 0) continue;
      paintSuitCell(p, { x0, y0, top }, front);
    }
  });
}

// ------------------------------------------------------------------ cats

/**
 * Starter Village's ginger cat recoloured into two more coats. Keys are the
 * cat strip's own colours (read off the 16x16 PNGs on 2026-12-17); outline,
 * belly, nose and eyes stay.
 */
const CAT_COATS: Record<"grey" | "tuxedo", Record<string, string>> = {
  grey: {
    "#d0803a": "#8c8c96",
    "#8a4a22": "#55555f",
    "#e8a052": "#b0b0ba",
    "#9a5a28": "#64646e",
    "#5a3018": "#3c3c44",
    "#f6c47c": "#cfcfd6",
  },
  tuxedo: {
    "#d0803a": "#3a3440",
    "#8a4a22": "#241f2a",
    "#e8a052": "#56505e",
    "#9a5a28": "#2c2632",
    "#5a3018": "#1a1620",
    "#f6c47c": "#6a6472",
  },
};

export function catCoatColor(coat: "grey" | "tuxedo"): (c: RGB) => RGB | null {
  const map = CAT_COATS[coat];
  return ([r, g, b]) => {
    const to = map[key(r, g, b)];
    return to ? hex(to) : null;
  };
}
