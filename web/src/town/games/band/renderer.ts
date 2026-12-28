/**
 * The tavern and its band, drawn in code: five guests over a grid of eight
 * steps. A guest's bubble shows the instrument they listen for and how far the
 * tune is; the words are in the panel. Pure drawing.
 */
import type { Dir8 } from "../../freeMove.ts";
import { HERO_CHOICES, jaiOutfitSprite, spriteFrame, type SpriteSet } from "../../townCast.ts";
import type { TownArt } from "../../townArt.ts";
import { clamp } from "../kit.ts";
import { BRASS, CREAM, DARK_OAK, OAK, OUTLINE, PINE, RED, box, glow, rect, sparkle, steppedEllipse, type Ctx, type Tones } from "../kitArt.ts";
import type { Size, StageRect } from "../shell.ts";
import { GRID_ROWS, GUESTS, NOTES, STEPS, dances, inParty, isOn, progressOf, stepSeconds, wishOf, type BandState, type GuestId, type RowId, type Wish } from "./logic.ts";

// ------------------------------------------------------------------ layout

export const CELL = 22;
/** The strip with the step numbers, over the grid. */
export const HEAD = 9;
/** CSS px a cell may go down to in the smallest picture, so that all six notes stay in sight and in reach; 44 elsewhere. */
export const LOW_CELL = 38;

export interface BandLayout extends Size {
  scene: StageRect;
  /** Top left of the first cell. */
  grid: { x: number; y: number };
  cellW: number;
  cellH: number;
  /** Melody and rhythm take turns when the window is too low for both. */
  tabs: boolean;
  /** Room under the picture for everyone's wish at once. */
  list: boolean;
}

export type Tab = "tune" | "beat";
const ALL_ROWS: readonly number[] = GRID_ROWS.map((_, i) => i);
const ROWS = GRID_ROWS.length;
/** The melody's rows, on a tab of their own where the window is low. */
const TUNE_COUNT = NOTES;
/** Indexes into GRID_ROWS that show. */
export function rowsOf(layout: BandLayout, tab: Tab): readonly number[] {
  if (!layout.tabs) return ALL_ROWS;
  return tab === "tune" ? ALL_ROWS.slice(0, TUNE_COUNT) : ALL_ROWS.slice(TUNE_COUNT);
}

/** The rhythm's three rows fill the room of the melody's six. */
export const rowHeight = (layout: BandLayout, tab: Tab): number => (layout.cellH * (layout.tabs ? TUNE_COUNT : ROWS)) / rowsOf(layout, tab).length;

const cache = new Map<string, BandLayout>();

function keep(view: Size, dpr: number, list: boolean): BandLayout {
  const key = `${view.w},${view.h},${dpr},${list}`;
  const layout = cache.get(key) ?? compute(view, dpr, list) ?? (list ? keep(view, dpr, false) : SMALLEST);
  cache.set(key, layout);
  return layout;
}
/** The first song shows one wish at a time. */
export const layoutFor = (view: Size, dpr: number): BandLayout => keep(view, dpr, false);
/** Later ones get in each other's way, so all five are written out, where there is room. */
export const listLayoutFor = (view: Size, dpr: number): BandLayout => keep(view, dpr, true);

/** Smaller than any phone: keep the grid whole and let the shell shrink it. */
const SMALLEST: BandLayout = {
  w: 176,
  h: 24 + HEAD + TUNE_COUNT * CELL + 2,
  scene: { x: 0, y: 0, w: 176, h: 24 },
  grid: { x: 0, y: 24 + HEAD },
  cellW: CELL,
  cellH: CELL,
  tabs: true,
  list: false,
};

function compute(view: Size, dpr: number, list: boolean): BandLayout | null {
  const low = view.h <= 480 && view.w > view.h;
  const aside = !low && view.w > view.h;
  const room = low ? { w: view.w - Math.min(380, view.w / 2), h: view.h - 60 } : { w: view.w, h: view.h - (list ? 270 : 222) };
  // From the largest whole number of device pixels down.
  for (let k = Math.floor(6 * dpr); k / dpr >= 2 - 1e-9; k -= 1) {
    const css = k / dpr;
    /** The smallest picture there is: from here on it is a lower cell or fewer rows at a time. */
    const last = (k - 1) / dpr < 2 - 1e-9;
    const w = Math.floor(room.w / css);
    const h = Math.floor(room.h / css);
    if (aside) {
      const side = Math.min(250, w - STEPS * CELL - 14);
      const cellH = Math.min(CELL, Math.floor((h - HEAD - 4) / ROWS));
      if (cellH < 16 || cellH * css < (last ? LOW_CELL : 44) || side < 150) continue;
      const height = Math.min(h, HEAD + ROWS * cellH + 12);
      return {
        w: side + STEPS * CELL + 14,
        h: height,
        scene: { x: 0, y: 0, w: side, h: height },
        grid: { x: side + 7, y: HEAD + 2 },
        cellW: CELL,
        cellH,
        tabs: false,
        list,
      };
    }
    const cellW = last ? Math.min(CELL, Math.floor(w / STEPS)) : CELL;
    if (w < STEPS * cellW || cellW * css < 40) continue;
    for (const tabs of low ? [true] : last ? [false, true] : [false]) {
      const rows = tabs ? TUNE_COUNT : ROWS;
      // The tabs need a line of buttons of their own.
      const rest = h - HEAD - 2 - (tabs && !low ? 26 : 0);
      const least = !last ? 70 : tabs && (low || !list) ? 22 : 42;
      const cellH = Math.min(CELL, Math.floor((rest - least) / rows));
      if (cellH < CELL && (!last || cellH * css < LOW_CELL)) continue;
      const sceneH = Math.min(116, rest - rows * cellH);
      const width = Math.min(w, STEPS * cellW + 60);
      return {
        w: width,
        h: sceneH + HEAD + rows * cellH + 2,
        scene: { x: 0, y: 0, w: width, h: sceneH },
        grid: { x: Math.floor((width - STEPS * cellW) / 2), y: sceneH + HEAD },
        cellW,
        cellH,
        tabs,
        list,
      };
    }
  }
  return null;
}

/** Where a guest sits, the middle of the feet. */
export function seatOf(layout: BandLayout, guest: number): { x: number; y: number } {
  const { x, y, w, h } = layout.scene;
  const deep = h >= 130;
  const across = w / GUESTS.length;
  return {
    x: Math.round(x + across * (guest + 0.5)),
    y: Math.round(y + h - (deep ? (guest % 2 ? 46 : 18) : h >= 70 ? (guest % 2 ? 15 : 7) : 5)),
  };
}

export function guestSpot(layout: BandLayout, guest: number): StageRect {
  const seat = seatOf(layout, guest);
  const across = layout.scene.w / GUESTS.length;
  return { x: seat.x - across / 2, y: Math.max(0, seat.y - 40), w: across, h: 42 };
}

/** The visible row and step under a point of the stage, if any. */
export function cellAt(layout: BandLayout, tab: Tab, at: { x: number; y: number }): { row: number; step: number } | null {
  const rows = rowsOf(layout, tab);
  const step = Math.floor((at.x - layout.grid.x) / layout.cellW);
  const i = Math.floor((at.y - layout.grid.y) / rowHeight(layout, tab));
  return step >= 0 && step < STEPS && i >= 0 && i < rows.length ? { row: rows[i], step } : null;
}

// ------------------------------------------------------------------ marks

/** Little pictures, "#" the ink. */
const ICONS = {
  drum: ["..#####..", ".#.....#.", "#.......#", "##.....##", "#.#####.#", "#..#.#..#", "##.#.#.##", "..#####.."],
  shaker: ["...###...", ".##...##.", "##..#..##", "#..###..#", "#...#...#", "##.....##", ".##...##.", "...###..."],
  bass: ["....#....", "....#....", "...###...", "..#.#.#..", ".#..#..#.", ".#.###.#.", ".#.....#.", "..#####.."],
  tune: ["...#####.", "...#...#.", "...#...#.", "...#...#.", "...#...#.", ".###.###.", ".###.###.", ".##..##.."],
  heart: [".##...##.", "####.####", "#########", "#########", ".#######.", "..#####..", "...###...", "....#...."],
  all: ["##.##.##.", "##.##.##.", ".........", "##.##.##.", "##.##.##.", ".........", "#########", "#########"],
  hush: ["#...#####", "##..#...#", ".##.#...#", "..###...#", "...##...#", ".######.#", ".##.##.##", ".......##"],
} as const;
type Icon = keyof typeof ICONS;

function icon(ctx: Ctx, name: Icon, color: string, x: number, y: number) {
  ICONS[name].forEach((line, dy) => {
    for (let dx = 0; dx < line.length; dx += 1) if (line[dx] === "#") rect(ctx, color, x + dx, y + dy, 1, 1);
  });
}

const DIGITS = ["", ".#.##..#..#.###", "##...#.#.#..###", "##...#.#...###.", "#.##.####..#..#", "####..##...###.", ".###..####.#.#.", "###..#.#..#..#.", ".#.#.#.#.#.#.#."];

function digit(ctx: Ctx, n: number, color: string, x: number, y: number) {
  for (let i = 0; i < 15; i += 1) if (DIGITS[n][i] === "#") rect(ctx, color, x + (i % 3), y + Math.floor(i / 3), 1, 1);
}

const iconOf = (row: RowId): Icon => (typeof row === "number" ? "tune" : row);

/** The cat always asks for less, a note crossed out. */
const wishIcon = ({ id, rows }: Wish, guest: GuestId): Icon => (guest === "cat" ? "hush" : id === "oneAll" ? "all" : iconOf(rows[0]));

// ------------------------------------------------------------------ grid

export interface Ink {
  tile: Tones;
  dark: string;
  ghost: string;
}
export const INKS: Record<Icon, Ink> = {
  tune: { tile: ["#f0b04a", "#ffe08a", "#b87a22"], dark: "#3a2608", ghost: "#bea680" },
  shaker: { tile: ["#8fc27a", "#c4eab0", "#5c8a4c"], dark: "#16300f", ghost: "#98b48c" },
  bass: { tile: ["#7fa6e8", "#c0d8ff", "#4f77c4"], dark: "#101f42", ghost: "#98abd4" },
  drum: { tile: ["#e8826e", "#ffc0ae", "#b04a3e"], dark: "#3c0f10", ghost: "#cc9e98" },
  heart: { tile: RED, dark: OUTLINE, ghost: OUTLINE },
  all: { tile: CREAM, dark: OUTLINE, ghost: OUTLINE },
  hush: { tile: CREAM, dark: OUTLINE, ghost: OUTLINE },
};

/** The inside of an empty cell: under the playhead, on steps 1 and 5, elsewhere. */
export const CELLS = { now: "#5a4f78", strong: "#453a5c", plain: "#382e4b" } as const;

/** The notes climb in colour too, from deep amber to light. */
export const TUNE_TILES: readonly Tones[] = [
  ["#d98a4a", "#f6bd86", "#9c5a26"],
  ["#e39c48", "#fbcb84", "#a8691f"],
  ["#eeb04a", "#ffdb8c", "#b57e22"],
  ["#f3c656", "#ffe9a4", "#bd9028"],
  ["#f6dc78", "#fff6cc", "#c4a23a"],
  ["#fff1bf", "#ffffff", "#d3b866"],
];

/** On a note that is in the way of the guest whose wish is shown. */
function cross(ctx: Ctx, x: number, y: number) {
  rect(ctx, "#ffffff", x, y, 9, 9);
  rect(ctx, "#8e1f1f", x + 1, y + 1, 7, 7);
  for (let i = 0; i < 5; i += 1) {
    rect(ctx, "#ffffff", x + 2 + i, y + 2 + i, 1, 1);
    rect(ctx, "#ffffff", x + 6 - i, y + 2 + i, 1, 1);
  }
}

function drawGrid(ctx: Ctx, L: BandLayout, state: BandState, tab: Tab, fx: BandFx, clock: number, reduced: boolean) {
  const rows = rowsOf(L, tab);
  const rowH = rowHeight(L, tab);
  const { x: gx, y: gy } = L.grid;
  const now = state.beat % STEPS;
  const phase = state.into / stepSeconds(state.tempo);
  const wish = state.full ? null : wishOf(state.wishes, state.asked);
  const clashes = wish?.clashes(state.song) ?? [];
  const width = STEPS * L.cellW;
  rect(ctx, "#1c1222", gx - 3, gy - HEAD, width + 6, HEAD + rowH * rows.length + 2);
  for (let step = 0; step < STEPS; step += 1) {
    const x = gx + step * L.cellW;
    const here = state.playing && step === now;
    const named = wish?.steps.includes(step) ?? false;
    if (here) rect(ctx, "#f6d46a", x + 1, gy - HEAD, L.cellW - 2, HEAD - 1);
    digit(ctx, step + 1, here ? "#1c1222" : named ? "#ffe08a" : "#cdc3dc", x + Math.floor(L.cellW / 2) - 1, gy - HEAD + 2);
  }
  rows.forEach((index, i) => {
    const row = GRID_ROWS[index];
    const kind = iconOf(row);
    const ink = INKS[kind];
    const tones = typeof row === "number" ? TUNE_TILES[row] : ink.tile;
    const y = Math.round(gy + i * rowH);
    const wanted = wish?.rows.includes(row) ?? false;
    for (let step = 0; step < STEPS; step += 1) {
      const x = gx + step * L.cellW;
      const w = L.cellW - 2;
      const h = Math.round(rowH) - 2;
      const on = isOn(state.song, row, step);
      const here = state.playing && step === now;
      if (on) {
        const pop = clock - fx.cellAt < 0.14 && fx.cell === index * STEPS + step;
        const kick = here && !reduced ? (phase < 0.35 ? 1 : 0) : 0;
        box(ctx, here ? [tones[1], "#ffffff", tones[0]] : tones, x + 1 - (pop ? 1 : 0), y + 1 - kick - (pop ? 1 : 0), w + (pop ? 2 : 0), h + (pop ? 2 : 0));
        icon(ctx, kind, ink.dark, x + Math.floor(L.cellW / 2) - 5, y + Math.floor(h / 2) - 3 - kick);
        if (clashes.some((c) => c.row === row && c.step === step)) cross(ctx, x + L.cellW - 9, y);
      } else {
        const strong = step % 4 === 0;
        rect(ctx, here ? "#8f84b0" : wanted ? "#a89ac8" : "#75698f", x + 1, y + 1, w, h);
        rect(ctx, here ? CELLS.now : strong ? CELLS.strong : CELLS.plain, x + 2, y + 2, w - 2, h - 2);
        if (step === 0) icon(ctx, kind, ink.ghost, x + Math.floor(L.cellW / 2) - 5, y + Math.floor(h / 2) - 3);
        else rect(ctx, ink.ghost, x + Math.floor(L.cellW / 2) - 1, y + Math.floor(h / 2) + 1, 2, 2);
      }
      // The steps a wish names wait with a frame around them.
      if (wanted && !on && wish!.steps.includes(step)) {
        const lit = reduced || Math.floor(clock * 3) % 2 === 0 ? "#ffe08a" : "#c98b45";
        for (const [dx, dy, ww, hh] of [[1, 1, w, 1], [1, h, w, 1], [1, 1, 1, h], [w, 1, 1, h]]) rect(ctx, lit, x + dx, y + dy, ww, hh);
      }
    }
    if (wanted) {
      for (let k = 0; k < 3; k += 1) {
        rect(ctx, "#ffe08a", gx - 3 + k, y + Math.round(rowH / 2) - 3 + k, 1, 6 - 2 * k);
        rect(ctx, "#ffe08a", gx + width + 2 - k, y + Math.round(rowH / 2) - 3 + k, 1, 6 - 2 * k);
      }
    }
  });
  // Where the arrows stand.
  if (fx.keys && rows.includes(state.row)) {
    const x = gx + state.step * L.cellW;
    const y = Math.round(gy + rows.indexOf(state.row) * rowH);
    const h = Math.round(rowH);
    for (const [dx, dy, w, hh] of [[0, 0, L.cellW, 2], [0, h - 2, L.cellW, 2], [0, 0, 2, h], [L.cellW - 2, 0, 2, h]]) rect(ctx, "#ffffff", x + dx, y + dy, w, hh);
  }
}

// ------------------------------------------------------------------ tavern

const noise = (n: number) => {
  const s = Math.sin(n * 91.7 + 47.3) * 43758.5453;
  return s - Math.floor(s);
};
const FLAGS = ["#b04a3e", "#f6d46a", "#4f77c4", "#758c69"];
const BEAMS = ["#f6d46a", "#e8826e", "#7fa6e8", "#8fc27a"];

/** The band's four instruments on their stage; each one jumps when it is heard. */
function drawStand(ctx: Ctx, state: BandState, cx: number, base: number, reduced: boolean) {
  const step = state.beat % STEPS;
  const kick = state.playing && !reduced && state.into / stepSeconds(state.tempo) < 0.45;
  box(ctx, DARK_OAK, cx - 58, base - 6, 116, 12);
  box(ctx, PINE, cx - 58, base - 9, 116, 6);
  (["tune", "shaker", "bass", "drum"] as const).forEach((name, i) => {
    const on = name === "tune" ? state.song.tune[step] !== null : state.song[name][step];
    const x = cx - 50 + i * 27;
    const y = base - 27 - (on && kick ? 5 : 0);
    const { tile } = INKS[name];
    steppedEllipse(ctx, "rgba(28,18,34,0.35)", x + 9, base - 8, 9, 2);
    ICONS[name].forEach((line, dy) => {
      for (let dx = 0; dx < line.length; dx += 1) if (line[dx] === "#") rect(ctx, OUTLINE, x + dx * 2 - 1, y + dy * 2 - 1, 4, 4);
    });
    ICONS[name].forEach((line, dy) => {
      for (let dx = 0; dx < line.length; dx += 1) if (line[dx] === "#") rect(ctx, tile[on && kick ? 1 : 0], x + dx * 2, y + dy * 2, 2, 2);
    });
  });
}

/** Round in the belly, two iron hoops, a tap: a barrel, 18 by 20. */
function barrel(ctx: Ctx, x: number, y: number) {
  for (const [row, h, inset] of [[0, 2, 3], [2, 3, 2], [5, 3, 1], [8, 5, 0], [13, 3, 1], [16, 2, 2], [18, 2, 3]]) {
    const w = 18 - inset * 2;
    rect(ctx, OUTLINE, x + inset, y + row, w, h);
    if (row === 0 || row === 18) continue;
    rect(ctx, OAK[1], x + inset + 1, y + row, w - 2, h);
    rect(ctx, OAK[0], x + inset + 1, y + row, 3, h);
    rect(ctx, OAK[2], x + 18 - inset - 4, y + row, 3, h);
  }
  rect(ctx, OAK[0], x + 4, y + 1, 10, 1);
  for (const row of [4, 14]) rect(ctx, OUTLINE, x + 2, y + row, 14, 1);
  rect(ctx, BRASS[0], x + 8, y + 9, 2, 3);
}

/** Mugs and jugs on a long shelf, on the wall behind the band. */
function shelf(ctx: Ctx, cx: number, y: number) {
  const things: readonly Tones[] = [BRASS, ["#5c7a52", "#8fc27a", "#3a5234"], CREAM, ["#4f77c4", "#9fbcf0", "#2f4a86"], OAK, RED];
  for (let i = 0; i < 11; i += 1) {
    const tones = things[(i * 5) % things.length];
    const [w, h] = i % 3 === 0 ? [7, 12] : i % 3 === 1 ? [8, 8] : [6, 10];
    const x = cx - 54 + i * 10;
    box(ctx, tones, x, y - h, w, h);
    if (i % 3 === 1) rect(ctx, OUTLINE, x + w, y - 6, 2, 4);
    else rect(ctx, OUTLINE, x + 2, y - h - 1, w - 4, 1);
  }
  box(ctx, DARK_OAK, cx - 60, y, 120, 5);
  for (const dx of [-50, 46]) box(ctx, DARK_OAK, cx + dx, y + 4, 4, 6);
}

function drawRoom(ctx: Ctx, L: BandLayout, state: BandState, art: TownArt, night: boolean, winter: boolean, clock: number, reduced: boolean) {
  const { x, y, w, h } = L.scene;
  const floorY = y + Math.round(h * (h >= 130 ? 0.5 : 0.58));
  const up = GUESTS.filter((_, i) => dances(state.song, state.wishes, i)).length;
  const party = inParty(state);
  const phase = state.into / stepSeconds(state.tempo);
  rect(ctx, "#6b4a44", x, y, w, floorY - y);
  rect(ctx, "#7a564c", x, y, w, Math.round((floorY - y) * 0.45));
  for (let px = x + 8; px < x + w; px += 46) box(ctx, DARK_OAK, px, y, 6, floorY - y);
  box(ctx, DARK_OAK, x - 1, y - 2, w + 2, 6);
  box(ctx, DARK_OAK, x - 1, floorY - 6, w + 2, 6);
  // Windows with the street outside, and barrels between them.
  for (let px = x + 18, i = 0; px < x + w - 24; px += 92, i += 1) {
    if (floorY - y < 26) break;
    box(ctx, PINE, px, y + 9, 24, Math.min(24, floorY - y - 18));
    const ph = Math.min(20, floorY - y - 22);
    rect(ctx, night ? "#22305c" : "#9cc4e8", px + 2, y + 11, 20, ph);
    if (winter && !reduced) for (let k = 0; k < 5; k += 1) rect(ctx, "#ffffff", px + 3 + Math.floor(noise(k + i * 9) * 17), y + 11 + Math.floor((noise(k + 40) * ph + clock * 7) % ph), 1, 1);
    if (state.full && state.houses >= 4 && ph >= 12) {
      // Loud enough by now for people outside to look in.
      const f = spriteFrame(HERO_CHOICES[(i + 1) % 3].sprite, "down", false, 0);
      const image = art.img[f.image];
      const nod = state.playing && !reduced && phase < 0.4 && (state.beat + i) % 2 === 0 ? 1 : 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(px + 2, y + 11, 20, ph);
      ctx.clip();
      if (image) ctx.drawImage(image, f.sx, f.sy, f.sw, f.sh, px + 4 + f.dx, y + 11 + ph - 12 - nod + f.dy, f.sw, f.sh);
      ctx.restore();
    } else {
      rect(ctx, PINE[2], px + 11, y + 10, 2, ph + 2);
    }
  }
  // Barrels between the windows; in a tall room the band's stage has the middle, so they stand at its sides.
  const barrels = h >= 130 ? [x + 10, x + w - 28] : Array.from({ length: Math.ceil((w - 80) / 92) }, (_, i) => x + 64 + i * 92);
  if (floorY - y >= 26) {
    const bounce = party && !reduced && state.houses >= 3 && phase < 0.4 && state.beat % 2 === 0 ? 2 : 0;
    for (const px of barrels) {
      barrel(ctx, px, floorY - 24 - bounce);
    }
  }
  if (h >= 130) shelf(ctx, Math.round(x + w / 2), y + Math.round((floorY - y) * 0.52));
  for (let row = 0, py = floorY; py < y + h; row += 1, py += 7) {
    rect(ctx, row % 2 ? "#8f5f40" : "#9a6a46", x, py, w, 7);
    rect(ctx, "#b9835a", x, py, w, 1);
    for (let px = x + ((row * 19) % 40); px < x + w; px += 40) rect(ctx, "#5a3628", px, py, 1, 7);
  }
  if (h >= 130) drawStand(ctx, state, Math.round(x + w / 2), floorY + 16, reduced);
  // The room warms up with every guest on their feet.
  const lamps = Math.max(2, Math.floor(w / 60));
  for (let i = 0; i < lamps; i += 1) {
    const lx = Math.round(x + (w * (i + 0.5)) / lamps);
    const lit = up > (i * 5) / lamps || up === GUESTS.length;
    const sway = lit && !reduced ? Math.round(Math.sin(clock * 2 + i) * 1) : 0;
    rect(ctx, OUTLINE, lx, y + 3, 1, 5);
    box(ctx, BRASS, lx - 3 + sway, y + 7, 7, 7);
    rect(ctx, lit ? "#fff4c8" : "#6a4234", lx - 1 + sway, y + 9, 3, 3);
    if (lit) glow(ctx, "#ffd98a", 0.14, lx + sway, y + 14, 26, 16);
  }
  if (state.houses >= 1) {
    for (let i = 0; i * 9 < w; i += 1) {
      const dip = Math.round(Math.abs(Math.sin((i / 7) * Math.PI)) * 5);
      rect(ctx, OUTLINE, x + i * 9, y + 4 + dip, 9, 1);
      for (let k = 0; k < 4; k += 1) rect(ctx, FLAGS[i % 4], x + i * 9 + 1 + Math.floor(k / 2), y + 5 + dip + k, 7 - 2 * Math.floor(k / 2) - (k % 2), 1);
    }
  }
  if (party) {
    // Coloured light sweeps the floor; it stands still with reduced motion.
    const before = ctx.globalAlpha;
    for (let i = 0; i < 4; i += 1) {
      const mid = x + w * (0.5 + 0.42 * Math.sin((reduced ? 0 : clock * 1.6) + (i * Math.PI) / 2));
      ctx.globalAlpha = before * 0.2;
      steppedEllipse(ctx, BEAMS[(i + (reduced ? 0 : Math.floor(state.beat / 2))) % 4], Math.round(mid), y + h - 14, 24, 12);
    }
    ctx.globalAlpha = before;
  }
}

const SPRITES: Record<GuestId, SpriteSet> = {
  warrior: HERO_CHOICES[0].sprite,
  mage: HERO_CHOICES[1].sprite,
  archer: HERO_CHOICES[2].sprite,
  cat: { kind: "cat", coat: "ginger" },
  jai: jaiOutfitSprite("inn"),
};

const TURNS: readonly Dir8[] = ["down", "down-left", "down", "down-right"];
/** Jai's own sheet is dressed in the four straight directions only. */
export const JAI_TURNS: readonly Dir8[] = ["down", "left", "down", "right"];
const SPIN: readonly Dir8[] = ["down", "left", "up", "right"];

function pips(ctx: Ctx, x: number, y: number, have: number, need: number) {
  const dots = x - Math.floor((need * 4 - 1) / 2);
  for (let i = 0; i < need; i += 1) {
    rect(ctx, OUTLINE, dots + i * 4, y, 3, 3);
    if (i < have) rect(ctx, "#3f8a3a", dots + i * 4, y, 3, 3);
    else rect(ctx, "#fff8ea", dots + i * 4 + 1, y + 1, 1, 1);
  }
}

function bubble(ctx: Ctx, x: number, y: number, name: Icon, have: number, need: number, asked: boolean, brief: boolean, clock: number, reduced: boolean) {
  const w = Math.max(13, need * 4 + 3);
  const lift = asked && !reduced ? Math.floor(clock * 2.5) % 2 : 0;
  const left = x - Math.floor(w / 2);
  if (brief) {
    // No room over their heads: only how far it is.
    const at = Math.max(1, y - 6);
    rect(ctx, OUTLINE, left, at, w, 7);
    rect(ctx, asked ? "#fff4c8" : "#d8cbb2", left + 1, at + 1, w - 2, 5);
    pips(ctx, x, at + 2, have, need);
    return;
  }
  const top = y - 19 - lift;
  rect(ctx, OUTLINE, left, top + 1, w, 16);
  rect(ctx, OUTLINE, left + 1, top, w - 2, 18);
  rect(ctx, asked ? "#fff4c8" : "#d8cbb2", left + 1, top + 1, w - 2, 16);
  rect(ctx, OUTLINE, x - 1, top + 18, 3, 1);
  rect(ctx, OUTLINE, x, top + 19, 1, 1);
  icon(ctx, name, asked ? "#3a2430" : "#5b4a56", x - 4, top + 2);
  pips(ctx, x, top + 12, have, need);
}

export interface BandFx {
  /** The cell touched last (row index * STEPS + step) and when. */
  cell: number;
  cellAt: number;
  /** When each guest got up. */
  upAt: number[];
  houseAt: number;
  /** The arrows were used, so their frame shows. */
  keys: boolean;
}

export const newBandFx = (): BandFx => ({ cell: -1, cellAt: -9, upAt: GUESTS.map(() => -9), houseAt: -9, keys: false });

function drawGuest(ctx: Ctx, L: BandLayout, state: BandState, guest: number, fx: BandFx, art: TownArt, clock: number, reduced: boolean) {
  const id = GUESTS[guest];
  const { x, y } = seatOf(L, guest);
  const up = dances(state.song, state.wishes, guest);
  const { have, need } = progressOf(state.song, state.wishes, guest);
  const half = state.into / stepSeconds(state.tempo);
  const two = ((state.beat % 2) + half) / 2;
  const party = inParty(state);
  const alive = state.playing && !reduced;
  let hop = 0;
  let side = 0;
  let facing: Dir8 = "down";
  let clockIn = 0;
  if (up) {
    const jump = Math.abs(Math.sin(two * Math.PI));
    hop = alive ? Math.round(jump * (party ? 9 : 4)) : 2;
    side = alive ? [0, -3, 0, 3][Math.floor(state.beat / 2 + guest) % 4] : 0;
    facing = !alive ? "down" : (party || id === "cat" ? SPIN : id === "jai" ? JAI_TURNS : TURNS)[Math.floor(state.beat / (party ? 1 : 2) + guest) % 4];
    clockIn = alive ? ((state.beat + guest) % 4) / 8 : 0;
  } else if (have > 0 && alive) {
    // Not up yet, but the foot is going.
    hop = half < 0.4 && state.beat % 2 === 0 ? 1 : 0;
  }
  const f = spriteFrame(SPRITES[id], facing, up && alive, clockIn);
  const image = art.img[f.image];
  const cat = id === "cat";
  const tall = cat ? 10 : 18;
  steppedEllipse(ctx, "rgba(28,18,34,0.35)", x + side, y + 1, cat ? 6 : 8, 2);
  if (!up) {
    // The stool; the cat has a cushion.
    if (cat) box(ctx, RED, x - 8, y - 4, 16, 5);
    else box(ctx, OAK, x - 7, y - 6, 14, 7);
  }
  if (image) {
    const dx = x - 8 + side + f.dx;
    const dy = y - 16 - hop - (up ? 0 : cat ? 3 : 1) + f.dy;
    ctx.drawImage(image, f.sx, f.sy, f.sw, f.sh, dx, dy, f.sw, f.sh);
  }
  if (!up && !cat) {
    // A table in front, so they look seated.
    box(ctx, PINE, x - 10, y - 5, 20, 4);
    rect(ctx, OUTLINE, x - 8, y - 1, 2, 3);
    rect(ctx, OUTLINE, x + 6, y - 1, 2, 3);
    box(ctx, BRASS, x + 3, y - 10, 5, 6);
    rect(ctx, CREAM[1], x + 4, y - 10, 3, 1);
  }
  const head = y - tall - (up ? 2 : 1);
  if (!up) {
    bubble(ctx, x, head, wishIcon(wishOf(state.wishes, guest), id), have, need, state.asked === guest, L.scene.h < 40, clock, reduced);
    return;
  }
  // Notes rise from whoever dances.
  const age = reduced ? 0.35 : (clock * 0.9 + guest * 0.37) % 1;
  if (age < 0.8) icon(ctx, guest % 2 ? "tune" : "heart", guest % 2 ? "#ffe08a" : "#ff9a8a", x - 4 + Math.round(Math.sin(age * 9 + guest) * 4), Math.round(head - 8 - age * 10));
  if (!reduced && clock - fx.upAt[guest] < 0.5) {
    const t = clock - fx.upAt[guest];
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      sparkle(ctx, i % 2 ? "#fff4c8" : "#f6d46a", Math.round(x + Math.cos(a) * (6 + t * 40)), Math.round(y - 12 + Math.sin(a) * (5 + t * 26)));
    }
  }
}

export interface BandScene {
  art: TownArt;
  night: boolean;
  winter: boolean;
}

export function drawBand(ctx: Ctx, L: BandLayout, state: BandState, tab: Tab, fx: BandFx, { art, night, winter }: BandScene, clock: number, reduced: boolean) {
  rect(ctx, "#1c1222", 0, 0, L.w, L.h);
  const party = inParty(state);
  const { x, y, w, h } = L.scene;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  // The whole house jumps on the beat.
  if (party && !reduced && state.beat % 2 === 0 && state.into < 0.07) ctx.translate(0, state.houses >= 5 ? 3 : 1);
  drawRoom(ctx, L, state, art, night, winter, clock, reduced);
  const order = GUESTS.map((_, i) => i).sort((a, b) => seatOf(L, a).y - seatOf(L, b).y);
  for (const guest of order) drawGuest(ctx, L, state, guest, fx, art, clock, reduced);
  // From the second full house on, the neighbours' cats come too.
  if (state.full && state.houses >= 2) {
    (["grey", "tuxedo"] as const).forEach((coat, i) => {
      const f = spriteFrame({ kind: "cat", coat }, reduced ? "down" : SPIN[(state.beat + i * 2) % 4], !reduced && state.playing, (state.beat % 4) / 10);
      const image = art.img[f.image];
      const come = reduced ? 1 : clamp((clock - fx.houseAt) / 0.7, 0, 1);
      const cx = Math.round(x + w * (i ? 0.6 : 0.4) + (i ? 1 : -1) * (1 - come) * w * 0.7);
      const hop = reduced || !state.playing ? 0 : Math.round(Math.abs(Math.sin(((state.beat % 2) + state.into / stepSeconds(state.tempo)) * (Math.PI / 2))) * 6);
      if (image) ctx.drawImage(image, f.sx, f.sy, f.sw, f.sh, cx - 6, y + h - 11 - hop, f.sw, f.sh);
    });
  }
  if (party) {
    const age = clamp(clock - fx.houseAt, 0, 60);
    for (let i = 0; i < 46; i += 1) {
      const fall = reduced ? noise(i) : (noise(i) + age * (0.22 + noise(i + 60) * 0.2)) % 1;
      const drift = reduced ? 0 : Math.sin(age * 3 + i) * 4;
      rect(ctx, BEAMS[i % 4], Math.round(x + noise(i + 120) * w + drift), Math.round(y + fall * h), 2, i % 3 ? 2 : 3);
    }
  }
  ctx.restore();
  drawGrid(ctx, L, state, tab, fx, clock, reduced);
}
