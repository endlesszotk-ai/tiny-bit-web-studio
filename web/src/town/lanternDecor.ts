/**
 * Lantern cords, hanging lanterns and floating pond lanterns for the lantern
 * festival night (W-30 step 5B, reused by 6A). Pure: no DOM access at import.
 */
import { EVENT_ART } from "./eventArt.ts";
import { drawGlow } from "./glowSprite.ts";
import { pondPoint } from "./townAnchors.ts";
import { TOWN_BUILDINGS, TOWN_TILE, doorCentres } from "./townMap.ts";

export interface LanternCord {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly sag: number;
  readonly count: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Plaza lantern cords for the expanded 42x29 plaza (Owner, 2026-12-26). */
export const LANTERN_CORDS: readonly LanternCord[] = [
  { x0: 216, y0: 180, x1: 424, y1: 180, sag: 12, count: 7 },
  { x0: 216, y0: 340, x1: 320, y1: 354, sag: 10, count: 3 },
  { x0: 320, y0: 354, x1: 424, y1: 340, sag: 10, count: 3 },
];

export function cordY(cord: LanternCord, u: number): number {
  return cord.y0 + (cord.y1 - cord.y0) * u + 4 * cord.sag * u * (1 - u);
}

/** First lantern hangs at the middle of the top cord (computed from LANTERN_CORDS). */
const FIRST_LANTERN: Point = {
  x: Math.round((LANTERN_CORDS[0].x0 + LANTERN_CORDS[0].x1) / 2),
  y: Math.round(cordY(LANTERN_CORDS[0], 0.5)),
};

export interface LanternCordGroup {
  readonly cord: LanternCord;
  readonly base: number;
  readonly lanterns: readonly Point[];
}

export interface LanternDoorGroup {
  readonly buildingId: string;
  readonly base: number;
  readonly lanterns: readonly Point[];
}

/** Cords paired with their hanging lanterns and depth-sort base line. */
export const LANTERN_CORD_GROUPS: readonly LanternCordGroup[] = LANTERN_CORDS.map((cord, i) => {
  const lanterns: Point[] = [];
  for (let k = 0; k < cord.count; k += 1) {
    const u = (k + 0.5) / cord.count;
    lanterns.push({
      x: Math.round(cord.x0 + (cord.x1 - cord.x0) * u),
      y: Math.round(cordY(cord, u)),
    });
  }
  return { cord, base: (i === 0 ? cord.y0 : Math.min(cord.y0, cord.y1)) + 27, lanterns };
});

/** Building door lanterns paired by building with their depth-sort base line. */
export const LANTERN_DOOR_GROUPS: readonly LanternDoorGroup[] = TOWN_BUILDINGS.filter(
  (b) => b.id !== "jai-house",
).map((b) => {
  const cx = Math.round(doorCentres(b).door);
  const y = (b.y + b.h) * 16 - 27;
  return {
    buildingId: b.id,
    base: (b.y + b.h) * 16 + 0.5,
    lanterns: [
      { x: cx - 13, y },
      { x: cx + 13, y },
    ],
  };
});

/** Hanging lanterns, nearest the first one first: 13 on the plaza cords + 14 beside building doors (27 total). */
export const LANTERNS: readonly Point[] = [...LANTERN_CORD_GROUPS, ...LANTERN_DOOR_GROUPS]
  .flatMap((g) => g.lanterns)
  .sort(
    (a, b) =>
      Math.hypot(a.x - FIRST_LANTERN.x, a.y - FIRST_LANTERN.y) -
      Math.hypot(b.x - FIRST_LANTERN.x, b.y - FIRST_LANTERN.y),
  );

/** Floating pond lanterns in world px, spread across TOWN_POND >= 1 tile from edge (Owner, 2026-12-26). */
export const POND_LANTERNS: readonly Point[] = [
  { x: Math.round(pondPoint(2, 1.5).x * TOWN_TILE), y: Math.round(pondPoint(2, 1.5).y * TOWN_TILE) },
  { x: Math.round(pondPoint(5.5, 2).x * TOWN_TILE), y: Math.round(pondPoint(5.5, 2).y * TOWN_TILE) },
  { x: Math.round(pondPoint(3.5, 3.5).x * TOWN_TILE), y: Math.round(pondPoint(3.5, 3.5).y * TOWN_TILE) },
];

const LIT_COLORS: Readonly<Record<string, string>> = {
  k: "#292d32",
  a: "#e8a23c",
  h: "#fff4c8",
  r: "#d8644a",
  o: "#d99b59",
};

const UNLIT_COLORS: Readonly<Record<string, string>> = {
  k: "#23262e",
  a: "#5a4a4e",
  h: "#6b5c62",
  r: "#4d3440",
  o: "#4a3a34",
};

const cache: { lit: HTMLCanvasElement | null; unlit: HTMLCanvasElement | null } = {
  lit: null,
  unlit: null,
};

function lanternCanvas(lit: boolean): HTMLCanvasElement | null {
  const key = lit ? "lit" : "unlit";
  if (cache[key]) return cache[key];
  if (typeof document === "undefined") return null;
  const art = EVENT_ART.lan;
  const canvas = document.createElement("canvas");
  canvas.width = art.w;
  canvas.height = art.h;
  const own = canvas.getContext("2d", { willReadFrequently: true });
  if (!own) return null;
  const palette = lit ? LIT_COLORS : UNLIT_COLORS;
  for (let j = 0; j < art.h; j += 1) {
    const row = art.rows[j];
    for (let i = 0; i < art.w; i += 1) {
      const ch = row[i];
      if (ch === ".") continue;
      own.fillStyle = palette[ch] ?? palette.k;
      own.fillRect(i, j, 1, 1);
    }
  }
  cache[key] = canvas;
  return canvas;
}

/** Draws a 9x10 lantern centred horizontally at x, top edge at y. */
export function drawLantern(ctx: CanvasRenderingContext2D, x: number, y: number, lit: boolean): void {
  const px = Math.round(x) - 4;
  const py = Math.round(y);
  const sprite = lanternCanvas(lit);
  if (sprite) {
    ctx.drawImage(sprite, px, py);
    return;
  }
  const art = EVENT_ART.lan;
  const palette = lit ? LIT_COLORS : UNLIT_COLORS;
  for (let j = 0; j < art.h; j += 1) {
    const row = art.rows[j];
    for (let i = 0; i < art.w; i += 1) {
      const ch = row[i];
      if (ch === ".") continue;
      ctx.fillStyle = palette[ch] ?? palette.k;
      ctx.fillRect(px + i, py + j, 1, 1);
    }
  }
}

/** Draws one plaza lantern cord, 1 px thick, pixel by pixel. */
export function drawCord(ctx: CanvasRenderingContext2D, cord: LanternCord): void {
  ctx.fillStyle = "#4a3a34";
  const span = cord.x1 - cord.x0;
  for (let x = cord.x0; x <= cord.x1; x += 1) {
    const u = span === 0 ? 0 : (x - cord.x0) / span;
    ctx.fillRect(x, Math.round(cordY(cord, u)), 1, 1);
  }
}

/** Draws the three plaza lantern cords, 1 px thick, pixel by pixel. */
export function drawCords(ctx: CanvasRenderingContext2D): void {
  for (const cord of LANTERN_CORDS) drawCord(ctx, cord);
}

/** Additive warm radial glow; restores previous alpha and composite mode. */
export function lanternGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  alpha: number,
): void {
  const prevAlpha = ctx.globalAlpha;
  const prevOp = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = alpha;
  drawGlow(ctx, x, y, r, "rgba(255,176,86,0.9)", "rgba(255,140,60,0)");
  ctx.globalAlpha = prevAlpha;
  ctx.globalCompositeOperation = prevOp;
}

/** Draws a floating pond lantern with raft, optional glow and water reflection. */
export function drawPondLantern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  lit: boolean,
  clock: number,
  reduced: boolean,
  i: number,
  glow = lit,
): void {
  const bob = reduced ? 0 : Math.round(Math.sin(clock * 1.6 + i * 2));
  const sway = reduced ? 0 : Math.round(Math.sin(clock * 0.5 + i) * 2);
  const lx = Math.round(x + sway);
  const ly = Math.round(y + bob);
  const by = Math.round(y);
  if (lit && glow) {
    lanternGlow(ctx, lx, ly + 4, 24, 0.4);
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#ffce7a";
    ctx.fillRect(lx - 2, by + 13, 5, 1);
    ctx.fillRect(lx - 1, by + 15, 3, 1);
    ctx.globalAlpha = prevAlpha;
  }
  ctx.fillStyle = "#4a3a34";
  ctx.fillRect(lx - 5, ly + 9, 11, 2);
  drawLantern(ctx, lx, ly - 1, lit);
}
