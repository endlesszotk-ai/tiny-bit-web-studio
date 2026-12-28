/**
 * The cat hero: a hooded tuxedo cat on two legs with a treat bag (Owner, 2026-12-26: "ฮู้ดเขียว", a black and white tuxedo).
 * Our own drawing, 768x256 (24x8 cells of 32x32, laid out like the Puny sheets).
 * Columns: 0-3 walk, 4-7 / 8-11 / 12-15 the three scratches, 16-19 shaking the treat bag.
 * Pure pixel data and builders: no DOM access.
 */
import type { Pixels } from "./townDecor.ts";

/** none: green hood; bow: the gallery's black suit; scarf: the festival's indigo and gold. */
export type CatNeck = "none" | "bow" | "scarf";
export type CatHeroView = "down" | "up" | "right" | "left";

type Grid = string[][];

const CELL = 32;
const COLS = 24;
const ROWS = 8;
export const CAT_USED_COLS = 20;

const BASE: Readonly<Record<string, string>> = {
  o: "#1c1222",
  w: "#fbefdc",
  k: "#454052",
  g: "#9ee04e",
  e: "#1a1020",
  p: "#e89a9a",
  n: "#e07a80",
  c: "#ffffff",
  h: "#ffd9e0",
  y: "#f0b44a",
  P: "#3f7058",
  Q: "#264a3a",
  R: "#64987a",
  t: "#7a4a26",
  b: "#cf9c5c",
  B: "#94683a",
  L: "#ecca92",
  r: "#c8443c",
};

export const CAT_HERO_PALETTES: Readonly<Record<CatNeck, Readonly<Record<string, string>>>> = {
  none: BASE,
  bow: { ...BASE, P: "#3a3a46", Q: "#24242e", R: "#5c5c6c", t: "#1c1c23", r: "#fbefdc" },
  scarf: { ...BASE, P: "#4c62b4", Q: "#2c3a7c", R: "#8297de", t: "#b8742c", r: "#f0b44a" },
};

const FRONT_HEAD: readonly string[] = [
  "..oo........oo..",
  ".okko......okko.",
  ".okpkooooookpko.",
  ".okkPRRRRPPPkko.",
  "..oPRRPPPPPPPo..",
  ".oPPPooooooPPPo.",
  ".oPPokkwwkkoPPo.",
  ".oPokkkwwkkkoPo.",
  ".oPokgewwegkoPo.",
  ".oPokgewwegkoPo.",
  ".oQokwwnnwwkoQo.",
  "..oQowwwwwwoQo..",
  "...oQQrrrrQQo...",
];

const BACK_HEAD: readonly string[] = [
  "..oo........oo..",
  ".okko......okko.",
  ".okkkooooookkko.",
  ".okkPRRRRPPPkko.",
  "..oPRRPPPPPPPo..",
  ".oPRPPPPPPPPPPo.",
  ".oPPPPPPPPPPPPo.",
  ".oPPPPPPPPPPPPo.",
  ".oPPPPPPPPPPPPo.",
  ".oPPPPPPPPPPQPo.",
  ".oQPPPPPPPPQQQo.",
  "..oQQPPPPPQQQo..",
  "...oQQrrrrQQo...",
];

const SIDE_HEAD: readonly string[] = [
  ".....oo...oo....",
  "....okko.okko...",
  "....okpkookpko..",
  "...oPkkRRPPkko..",
  "..oPRRPPPPPPPo..",
  "..oPRPPPoooooo..",
  "..oPPPPokkkkkko.",
  "..oPPPokkkkkkko.",
  "..oPPPokkkkgeko.",
  "..oPPPokkkkgewwo",
  "..oQPPokkwwwwwno",
  "...oQPPokwwwwoo.",
  "....oQQrrrooo...",
];

const FRONT_BODY: readonly string[] = [
  "..oPPPrrPPPPo...",
  "..oPPPPPPPPPo...",
  "...ottttyttto...",
  "...oPPPPPPPo....",
];

const SIDE_BODY: readonly string[] = [
  "....oPPrPPo.....",
  "....oPPPPPPo....",
  "....ottttyto....",
  "....oPPPPPPo....",
];

const SACK: readonly string[] = [
  ".ooo..",
  "obLbo.",
  "obbbbo",
  "obbbBo",
  "oBbBBo",
  ".oooo.",
];

const BACK_SACK: readonly string[] = [
  "...tt...",
  ".oottoo.",
  "obLLbbbo",
  "obLbbbbo",
  "obbbbbBo",
  "obbbbBBo",
  ".oBBBBo.",
  "..oooo..",
];

const PAW: readonly string[] = [
  "ooo",
  "owo",
  "owo",
  "ooo",
];

const FRONT_FEET: readonly (readonly string[])[] = [
  ["...owwo.owwo....", "...oooo.oooo...."],
  ["...owwo.oooo....", "...oooo........."],
  ["...owwo.owwo....", "...oooo.oooo...."],
  ["...oooo.owwo....", "........oooo...."],
];

const SIDE_FEET: readonly (readonly string[])[] = [
  ["....owwoowwo....", "....oooooooo...."],
  ["...owwo..owwo...", "...ooo....ooo..."],
  [".....owwowo.....", ".....oooooo....."],
  ["...owwo..owwo...", "...ooo....ooo..."],
];

const FRONT_HEM: readonly string[] = ["...oPPPPPPPo...."];
const SIDE_HEM: readonly string[] = ["....oPPPPPPo...."];
const LONG_PAW: readonly string[] = ["ooo", "owo", "owo", "owo", "ooo"];
const RAISED_PAW: readonly string[] = ["ooo", "owo", "owo", "owo"];
const PAW_UP: readonly string[] = ["ooo", "owo", "owo"];

/** Row order matching PUNY_ROW8; diagonals reuse the side views. */
const SHEET_ROWS: readonly CatHeroView[] = ["down", "right", "right", "right", "up", "left", "left", "left"];

function put(g: Grid, x: number, y: number, ch: string): void {
  if (ch !== "." && x >= 0 && y >= 0 && x < CELL && y < CELL) g[y][x] = ch;
}

function stamp(g: Grid, rows: readonly string[], x: number, y: number): void {
  rows.forEach((row, j) => [...row].forEach((ch, i) => put(g, x + i, y + j, ch)));
}

/** `n` slanted claw marks around (cx, cy); dir 1 falls to the right, -1 to the left. */
function claws(g: Grid, cx: number, cy: number, dir: 1 | -1, n: number, len: number): void {
  for (let k = 0; k < n; k += 1) {
    const off = k - (n - 1) / 2;
    const l = len - Math.abs(off) * 2;
    for (let i = 0; i < l; i += 1) {
      const x = Math.round(cx + off * 4 + dir * (i - (l - 1) / 2) * 0.75);
      const y = Math.round(cy + i - (l - 1) / 2);
      const mid = i > 0 && i < l - 1;
      put(g, x, y, "c");
      if (mid) put(g, x + 1, y, "c");
      if (mid && i > 1) put(g, x - dir + (dir < 0 ? 1 : 0), y, "h");
    }
  }
}

interface Pose {
  kind: "walk" | "hit" | "shake";
  /** walk: 0-3; hit: the beat 0-2; shake: 0-1. */
  f: number;
  /** hit only: the marks show in the middle two of the four cells. */
  marks: boolean;
}

function poseOf(col: number): Pose {
  if (col < 4) return { kind: "walk", f: col, marks: false };
  if (col < 16) return { kind: "hit", f: Math.floor(col / 4) - 1, marks: col % 4 === 1 || col % 4 === 2 };
  return { kind: "shake", f: col % 2, marks: false };
}

function drawDown(g: Grid, { kind, f, marks }: Pose): void {
  const bob = kind === "walk" && f % 2 === 1 ? -1 : 0;
  const y = 4 + bob + (kind === "hit" ? [1, 1, 2][f] : 0);
  stamp(g, [".oo.", "okko", "okkko", ".okko", "..ooo"], 5, y + 12);
  if (kind !== "shake") stamp(g, SACK, 19, y + 12);
  if (bob) stamp(g, FRONT_HEM, 8, 20);
  stamp(g, FRONT_BODY, 8, y + 13);
  stamp(g, FRONT_FEET[kind === "walk" ? f : 0], 8, 21);
  if (kind === "hit" && f === 2) stamp(g, FRONT_HEM, 8, 21);
  if (kind === "walk") {
    stamp(g, PAW, 8, y + 13);
    stamp(g, PAW, 19, y + 13);
  }
  stamp(g, FRONT_HEAD, 8, y);
  if (kind === "hit" && f === 0) {
    stamp(g, PAW, 8, y + 13);
    stamp(g, LONG_PAW, 18, y + 14);
    if (marks) claws(g, 20, 26, -1, 3, 7);
  }
  if (kind === "hit" && f === 1) {
    stamp(g, PAW, 19, y + 13);
    stamp(g, LONG_PAW, 10, y + 14);
    if (marks) claws(g, 13, 26, 1, 3, 7);
  }
  if (kind === "hit" && f === 2) {
    stamp(g, PAW, 10, y + 14);
    stamp(g, PAW, 18, y + 14);
    if (marks) {
      claws(g, 12, 26, 1, 2, 9);
      claws(g, 20, 26, -1, 2, 9);
    }
  }
  if (kind === "shake") {
    const s = f ? 1 : -1;
    stamp(g, PAW, 8, y + 13);
    stamp(g, RAISED_PAW, 20, y + 7);
    stamp(g, SACK, 19 + s, y + 1);
    for (const [dx, dy] of [[26, -1], [18, -2], [27, 5], [23, -3]] as const) put(g, dx + s, y + dy, "y");
  }
}

function drawUp(g: Grid, { kind, f, marks }: Pose): void {
  const bob = kind === "walk" && f % 2 === 1 ? -1 : 0;
  const y = 4 + bob + (kind === "hit" ? -1 : 0);
  if (kind === "hit" && marks) {
    if (f === 0) claws(g, 20, 4, 1, 3, 7);
    if (f === 1) claws(g, 12, 4, -1, 3, 7);
    if (f === 2) {
      claws(g, 11, 4, -1, 2, 8);
      claws(g, 21, 4, 1, 2, 8);
    }
  }
  if (bob || kind === "hit") stamp(g, FRONT_HEM, 8, 20);
  stamp(g, FRONT_BODY.map((r) => r.replaceAll("r", "P")), 8, y + 13);
  stamp(g, FRONT_FEET[kind === "walk" ? f : 0], 8, 21);
  if (kind !== "hit") {
    stamp(g, PAW, 8, y + 13);
    if (kind === "walk") stamp(g, PAW, 19, y + 13);
  }
  stamp(g, BACK_HEAD, 8, y);
  if (kind === "hit" && f !== 1) stamp(g, PAW_UP, 20, y + 2);
  if (kind === "hit" && f !== 0) stamp(g, PAW_UP, 9, y + 2);
  if (kind === "shake") {
    const s = f ? 1 : -1;
    stamp(g, RAISED_PAW, 20, y + 7);
    stamp(g, SACK, 19 + s, y + 1);
  } else stamp(g, BACK_SACK, 12, y + 10);
  stamp(g, [".ooo", "okko", "okkk", "okko", ".ooo"], 5 + (bob ? 1 : 0), y + 12);
}

function drawRight(g: Grid, { kind, f, marks }: Pose): void {
  const bob = kind === "walk" && f % 2 === 1 ? -1 : 0;
  const y = 4 + bob;
  const x = 7 + (kind === "hit" ? [1, 2, 3][f] : 0);
  stamp(g, ["oo...", "okko.", ".okko", "..okk", "...oo"], x - 2, y + 14);
  if (bob) stamp(g, SIDE_HEM, x, 20);
  stamp(g, SIDE_BODY, x, y + 13);
  stamp(g, SIDE_FEET[kind === "walk" ? f : kind === "hit" ? 1 : 0], x, 21);
  if (kind !== "shake") stamp(g, SACK, x, y + 11);
  stamp(g, SIDE_HEAD, x, y);
  if (kind === "walk") stamp(g, ["ooo", "owo", "ooo"], x + 7 + [0, 1, 0, -1][f], y + 14);
  if (kind === "hit") {
    stamp(g, ["oooo", "wwwo", "oooo"], x + 9, y + [12, 14, 13][f]);
    if (marks && f === 0) claws(g, 27, 14, -1, 2, 9);
    if (marks && f === 1) claws(g, 28, 16, 1, 2, 9);
    if (marks && f === 2) {
      claws(g, 27, 14, -1, 2, 13);
      claws(g, 28, 14, 1, 2, 13);
    }
  }
  if (kind === "shake") {
    stamp(g, RAISED_PAW, x + 13, y + 8);
    stamp(g, SACK, x + 12 + f, y + 2);
    for (const [dx, dy] of [[12, 0], [18, 1], [15, -1]] as const) put(g, x + dx + f, y + dy, "y");
  }
}

/** One 32x32 cell of palette letters ("." is empty) for the view and sheet column (0-19). */
export function catHeroCell(view: CatHeroView, col: number): string[][] {
  if (view === "left") return catHeroCell("right", col).map((row) => [...row].reverse());
  const g: Grid = Array.from({ length: CELL }, () => Array<string>(CELL).fill("."));
  const pose = poseOf(col);
  if (view === "down") drawDown(g, pose);
  else if (view === "up") drawUp(g, pose);
  else drawRight(g, pose);
  return g;
}

/** The full 768x256 RGBA sheet in one of the three outfits. */
export function catHeroSheet(neck: CatNeck): Pixels {
  const width = COLS * CELL;
  const height = ROWS * CELL;
  const data = new Uint8ClampedArray(width * height * 4);
  const palette = CAT_HERO_PALETTES[neck];
  SHEET_ROWS.forEach((view, rowIndex) => {
    for (let col = 0; col < CAT_USED_COLS; col += 1) {
      catHeroCell(view, col).forEach((row, y) =>
        row.forEach((ch, x) => {
          const hex = palette[ch];
          if (!hex) return;
          const at = ((rowIndex * CELL + y) * width + col * CELL + x) * 4;
          data[at] = parseInt(hex.slice(1, 3), 16);
          data[at + 1] = parseInt(hex.slice(3, 5), 16);
          data[at + 2] = parseInt(hex.slice(5, 7), 16);
          data[at + 3] = 255;
        }),
      );
    }
  });
  return { data, width, height };
}
