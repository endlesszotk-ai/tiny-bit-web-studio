/**
 * Pixel-art drawings for runaway quest flowers, the shadowed cat thief,
 * peek silhouettes and paw trails (W-31 phase 3, set 2).
 * Pure canvas helpers: integer coordinates, no React or storage.
 */
import { catHeroCell, type CatHeroView } from "./catHeroArt.ts";
import { boltPosition, type PawStep, type ThiefState } from "./catThief.ts";
import type { Dir8 } from "./freeMove.ts";
import type { FlowerSpot } from "./lanternQuest.ts";
import { isShaking, type Runaways } from "./runaway.ts";
import { FAKER_PATCH, FISHING_ANCHORS, PAW_ANCHORS, PEEK_ANCHOR } from "./townAnchors.ts";
import { flowerLureAt } from "./questLures.ts";
import { TOWN_TILE } from "./townMap.ts";
import type { SceneDrawable } from "./townRenderer.ts";

type Ctx = CanvasRenderingContext2D;

const T = TOWN_TILE;
const OUTLINE = "#292d32";
const POLLEN = "#fff3c4";
const SILHOUETTE = "#17191c";
const EYE_GLOW = "#c8f08a";
const PAW_COLOR = "#33261c";
const PAW_EDGE = "#f4ebd8";
const SWEAT = "#9fd8ff";

const PETAL_COLORS: Readonly<Record<FlowerSpot, string>> = {
  west: "#d9705f",
  east: "#e7b84f",
  south: "#c48bd0",
};

const CRATE_POS = { x: 2, y: 16 } as const;

let silhouetteCache: Readonly<Record<CatHeroView, HTMLCanvasElement>> | null = null;

function buildSilhouetteCanvas(view: CatHeroView): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 32;
  const o = c.getContext("2d", { willReadFrequently: true });
  if (!o) return c;
  const grid = catHeroCell(view, 0);
  for (let y = 0; y < grid.length; y += 1) {
    const row = grid[y];
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x];
      if (ch === ".") continue;
      o.fillStyle = ch === "g" ? EYE_GLOW : SILHOUETTE;
      o.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

function getSilhouette(view: CatHeroView): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  if (!silhouetteCache) {
    silhouetteCache = {
      down: buildSilhouetteCanvas("down"),
      up: buildSilhouetteCanvas("up"),
      left: buildSilhouetteCanvas("left"),
      right: buildSilhouetteCanvas("right"),
    };
  }
  return silhouetteCache[view];
}

function viewFromDir8(d: Dir8): CatHeroView {
  if (d === "up" || d === "up-left" || d === "up-right") return "up";
  if (d === "left" || d === "down-left") return "left";
  if (d === "right" || d === "down-right") return "right";
  return "down";
}

/** Draw a small 13 px pixel flower centred on tile (tx, ty). */
function drawFlowerSprite(
  ctx: Ctx,
  tx: number,
  ty: number,
  petal: string,
  opts: { legs: boolean; eyes: boolean; hopPx: number; shakePx: number; pant: boolean },
): void {
  const x = Math.round(tx * T) + 3 + opts.shakePx;
  const y = Math.round(ty * T) + 1 - opts.hopPx;

  // Outline of petals (cross/round 9x8 bloom)
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(x + 2, y, 5, 1);
  ctx.fillRect(x + 1, y + 1, 7, 1);
  ctx.fillRect(x, y + 2, 9, 4);
  ctx.fillRect(x + 1, y + 6, 7, 1);
  ctx.fillRect(x + 2, y + 7, 5, 1);

  // Petals
  ctx.fillStyle = petal;
  ctx.fillRect(x + 3, y + 1, 3, 6);
  ctx.fillRect(x + 1, y + 2, 7, 4);
  ctx.fillRect(x + 2, y + 1, 5, 6);

  // Pollen center
  ctx.fillStyle = POLLEN;
  ctx.fillRect(x + 3, y + 3, 3, 2);

  if (opts.eyes) {
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(x + 3, y + 3, 1, 1);
    ctx.fillRect(x + 5, y + 3, 1, 1);
  }

  // Stem & leaves
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(x + 3, y + 8, 3, 3);
  ctx.fillStyle = "#5b8f4c";
  ctx.fillRect(x + 4, y + 8, 1, 3);
  ctx.fillRect(x + 2, y + 9, 2, 1);
  ctx.fillRect(x + 5, y + 9, 2, 1);

  // Legs (omitted when frozen or for the 5 look-alike patch flowers)
  if (opts.legs) {
    ctx.fillStyle = OUTLINE;
    ctx.fillRect(x + 2, y + 11, 2, 2);
    ctx.fillRect(x + 5, y + 11, 2, 2);
  }

  if (opts.pant) {
    ctx.fillStyle = SWEAT;
    ctx.fillRect(x + 9, y + 2, 1, 2);
    ctx.fillRect(x + 10, y + 3, 1, 1);
  }
}

function drawGlowingEyes(ctx: Ctx, cx: number, cy: number, blinkOn: boolean): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  // A dark hollow in the leaves: the green eyes do not show on a green bush without it.
  ctx.fillStyle = SILHOUETTE;
  ctx.fillRect(x - 5, y - 1, 10, 4);
  ctx.fillRect(x - 4, y - 2, 8, 6);
  if (!blinkOn) return;
  ctx.fillStyle = EYE_GLOW;
  ctx.fillRect(x - 3, y, 2, 2);
  ctx.fillRect(x + 1, y, 2, 2);
}

function drawPeek(ctx: Ctx, level: 0 | 1 | 2 | 3, clock: number, reduced: boolean): void {
  const cx = PEEK_ANCHOR.x * T + 8;
  const cy = PEEK_ANCHOR.y * T + 8;
  const blinkOn = reduced || Math.floor(clock * 0.7) % 4 !== 0 || (clock * 0.7) % 1 > 0.12;

  if (level >= 3) {
    const img = getSilhouette("down");
    if (img) {
      ctx.drawImage(img, 8, 4, 16, 13, Math.round(cx - 8), Math.round(cy - 9), 16, 13);
    }
    return;
  }

  if (level >= 1) {
    // Ears peeking above the bush
    ctx.fillStyle = SILHOUETTE;
    ctx.fillRect(cx - 5, cy - 4, 3, 3);
    ctx.fillRect(cx - 4, cy - 5, 1, 1);
    ctx.fillRect(cx + 2, cy - 4, 3, 3);
    ctx.fillRect(cx + 3, cy - 5, 1, 1);
  }

  if (level >= 2) {
    // Wagging tail at the side of the bush
    const wag = reduced ? 0 : Math.round(Math.sin(clock * 4));
    ctx.fillStyle = SILHOUETTE;
    ctx.fillRect(cx + 6, cy + 1, 2, 1);
    ctx.fillRect(cx + 7, cy + wag, 2, 2);
  }

  drawGlowingEyes(ctx, cx, cy, blinkOn);
}

function drawCrateTail(ctx: Ctx, clock: number, reduced: boolean): void {
  const wag = reduced ? 0 : Math.round(Math.sin(clock * 5));
  const x = CRATE_POS.x * T + 14;
  const y = CRATE_POS.y * T + 9;
  ctx.fillStyle = SILHOUETTE;
  ctx.fillRect(x, y, 2, 2);
  ctx.fillRect(x + 2, y - 1 + wag, 2, 2);
  ctx.fillRect(x + 3, y - 3 + wag, 2, 2);
}

function drawShadowCat(
  ctx: Ctx,
  tx: number,
  ty: number,
  view: CatHeroView,
  opts: { alpha?: number; hopPx?: number; pant?: boolean } = {},
): void {
  const img = getSilhouette(view);
  if (!img) return;
  const x = Math.round(tx * T) - 8;
  const y = Math.round(ty * T) - 10 - (opts.hopPx ?? 0);
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = opts.alpha ?? 1;
  ctx.drawImage(img, x, y);
  if (opts.pant) {
    ctx.fillStyle = SWEAT;
    ctx.fillRect(x + 24, y + 8, 1, 2);
    ctx.fillRect(x + 25, y + 9, 1, 1);
  }
  ctx.globalAlpha = prev;
}

/** One 6x6 paw print: a pad and three toes. */
function drawPawShape(ctx: Ctx, px: number, py: number): void {
  ctx.fillRect(px - 1, py, 4, 3);
  ctx.fillRect(px - 2, py - 2, 1, 2);
  ctx.fillRect(px, py - 3, 2, 2);
  ctx.fillRect(px + 3, py - 2, 1, 2);
}

/** Ground paw trail rendered in the underlay layer. */
export function drawPaws(ctx: Ctx, trail: readonly PawStep[]): void {
  if (trail.length === 0) return;
  ctx.save();
  for (let i = 0; i < trail.length; i += 1) {
    const step = trail[i];
    const side = i % 2 === 0 ? -2 : 2;
    const ox = step.dir === "up" || step.dir === "down" ? side : 0;
    const oy = step.dir === "left" || step.dir === "right" ? side : 0;
    const px = Math.round(step.x * T) + 7 + ox;
    const py = Math.round(step.y * T) + 8 + oy;
    // A pale edge round the dark print keeps it readable on cobble and at night.
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = PAW_EDGE;
    for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0]]) drawPawShape(ctx, px + dx, py + dy);
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = PAW_COLOR;
    drawPawShape(ctx, px, py);
  }
  ctx.restore();
}

function drawBobberLure(ctx: Ctx, clock: number, reduced: boolean): void {
  const loop = reduced ? 0 : ((clock % 3) + 3) % 3;
  const active = !reduced && loop >= 2;
  const shakeX = active ? (Math.floor(clock * 20) % 2 === 0 ? -1 : 1) : 0;
  const dipY = active ? Math.round(Math.abs(Math.sin((loop - 2) * Math.PI * 3)) * 2) : 0;
  const cx = Math.round(FISHING_ANCHORS.bobber.x * T + 8);
  const cy = Math.round(FISHING_ANCHORS.bobber.y * T + 8);

  // Pale ripple ring around the float on the water.
  const rippleR = active ? 5 + (Math.floor(clock * 6) % 2) : 5;
  ctx.save();
  ctx.globalAlpha = active ? 0.85 : 0.6;
  ctx.fillStyle = "#e8f6ff";
  ctx.fillRect(cx - rippleR + 1, cy + 1, rippleR * 2 - 2, 1);
  ctx.fillRect(cx - rippleR + 1, cy + 4, rippleR * 2 - 2, 1);
  ctx.fillRect(cx - rippleR, cy + 2, 1, 2);
  ctx.fillRect(cx + rippleR - 1, cy + 2, 1, 2);
  ctx.restore();

  // Small red and white pixel float with a dark outline.
  const x = cx - 2 + shakeX;
  const y = cy - 4 + dipY;
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(x, y, 5, 1);
  ctx.fillRect(x - 1, y + 1, 7, 4);
  ctx.fillRect(x, y + 5, 5, 1);
  ctx.fillStyle = "#d94f3d";
  ctx.fillRect(x, y + 1, 5, 2);
  ctx.fillStyle = "#fff6e8";
  ctx.fillRect(x, y + 3, 5, 2);
  ctx.fillStyle = "#d94f3d";
  ctx.fillRect(x + 2, y - 2, 1, 2);
}

export interface QuestExtrasInput {
  readonly runaways: Runaways;
  readonly activeFlowers: readonly FlowerSpot[];
  readonly thief: ThiefState;
  readonly peek: 0 | 1 | 2 | 3 | null;
  readonly lures: { readonly flower: boolean; readonly bobber: boolean };
  readonly clock: number;
  readonly reduced: boolean;
}

/** Y-sorted drawables for runaway flowers, cat thief, peeking shadow and quest lures. */
export function questExtras(ctx: Ctx, input: QuestExtrasInput): SceneDrawable[] {
  const out: SceneDrawable[] = [];
  const { runaways, activeFlowers, thief, peek, lures, clock, reduced } = input;

  if (lures.flower) {
    const pose = flowerLureAt(clock, reduced);
    if (pose) {
      const hopPx = !reduced && pose.hopping ? Math.round(Math.abs(Math.sin(clock * 14)) * 2) : 0;
      out.push({
        base: (pose.y + 1) * T,
        x0: pose.x * T,
        y0: pose.y * T - 2,
        x1: (pose.x + 1) * T,
        y1: (pose.y + 1) * T,
        draw: () =>
          drawFlowerSprite(ctx, pose.x, pose.y, PETAL_COLORS.west, {
            legs: true,
            eyes: true,
            hopPx,
            shakePx: 0,
            pant: false,
          }),
      });
    }
  }

  if (lures.bobber) {
    const at = FISHING_ANCHORS.bobber;
    out.push({
      base: (at.y + 1) * T,
      x0: at.x * T - 2,
      y0: at.y * T - 2,
      x1: (at.x + 1) * T + 2,
      y1: (at.y + 1) * T + 2,
      draw: () => drawBobberLure(ctx, clock, reduced),
    });
  }

  if (activeFlowers.includes("west")) {
    const s = runaways.west;
    const hopPx = !reduced && s.mode === "flee" ? Math.round(Math.abs(Math.sin(s.hop * 14)) * 2) : 0;
    out.push({
      base: (s.y + 1) * T,
      x0: s.x * T,
      y0: s.y * T - 2,
      x1: (s.x + 1) * T,
      y1: (s.y + 1) * T,
      draw: () =>
        drawFlowerSprite(ctx, s.x, s.y, PETAL_COLORS.west, {
          legs: true,
          eyes: true,
          hopPx,
          shakePx: 0,
          pant: s.mode === "pant",
        }),
    });
  }

  if (activeFlowers.includes("east")) {
    const shaking = isShaking(runaways);
    const shakePx = shaking ? (Math.floor(clock * 20) % 2 === 0 ? -1 : 1) : 0;
    for (let i = 0; i < FAKER_PATCH.length; i += 1) {
      const p = FAKER_PATCH[i];
      const isReal = i === runaways.east.real;
      out.push({
        base: (p.y + 1) * T,
        x0: p.x * T - 2,
        y0: p.y * T,
        x1: (p.x + 1) * T + 2,
        y1: (p.y + 1) * T,
        draw: () =>
          drawFlowerSprite(ctx, p.x, p.y, PETAL_COLORS.east, {
            legs: false,
            eyes: false,
            hopPx: 0,
            shakePx: isReal ? shakePx : 0,
            pant: false,
          }),
      });
    }
  }

  if (activeFlowers.includes("south")) {
    const s = runaways.south;
    const moving = s.mode === "follow" || s.mode === "retreat";
    const hopPx = !reduced && moving ? Math.round(Math.abs(Math.sin(s.hop * 14)) * 2) : 0;
    out.push({
      base: (s.y + 1) * T,
      x0: s.x * T,
      y0: s.y * T - 2,
      x1: (s.x + 1) * T,
      y1: (s.y + 1) * T,
      draw: () =>
        drawFlowerSprite(ctx, s.x, s.y, PETAL_COLORS.south, {
          legs: s.mode !== "freeze",
          eyes: true,
          hopPx,
          shakePx: 0,
          pant: false,
        }),
    });
  }

  if (peek !== null) {
    out.push({
      // Drawn in front of the bush prop at PEEK_ANCHOR.
      base: (PEEK_ANCHOR.y + 1) * T + 0.5,
      x0: PEEK_ANCHOR.x * T,
      y0: PEEK_ANCHOR.y * T - 2,
      x1: (PEEK_ANCHOR.x + 1) * T,
      y1: (PEEK_ANCHOR.y + 1) * T,
      draw: () => drawPeek(ctx, peek, clock, reduced),
    });
  }

  if (thief.kind === "hide") {
    if (thief.spot === "bush") {
      const at = PAW_ANCHORS.bush;
      const blinkOn = reduced || Math.floor(clock * 0.8) % 4 !== 0 || (clock * 0.8) % 1 > 0.12;
      out.push({
        base: (at.y + 1) * T + 0.5,
        x0: at.x * T,
        y0: at.y * T,
        x1: (at.x + 1) * T,
        y1: (at.y + 1) * T,
        draw: () => drawGlowingEyes(ctx, at.x * T + 8, at.y * T + 8, blinkOn),
      });
    } else if (thief.spot === "crate") {
      out.push({
        base: (CRATE_POS.y + 1) * T + 0.5,
        x0: CRATE_POS.x * T,
        y0: CRATE_POS.y * T,
        x1: (CRATE_POS.x + 2) * T,
        y1: (CRATE_POS.y + 1) * T,
        draw: () => drawCrateTail(ctx, clock, reduced),
      });
    } else {
      const at = PAW_ANCHORS.bag;
      out.push({
        base: (at.y + 1) * T,
        x0: at.x * T - 8,
        y0: at.y * T - 10,
        x1: at.x * T + 24,
        y1: (at.y + 1) * T,
        draw: () => drawShadowCat(ctx, at.x, at.y, "down"),
      });
    }
  } else if (thief.kind === "bolt") {
    const pos = boltPosition(thief);
    out.push({
      base: (pos.y + 1) * T,
      x0: pos.x * T - 8,
      y0: pos.y * T - 10,
      x1: pos.x * T + 24,
      y1: (pos.y + 1) * T,
      draw: () => drawShadowCat(ctx, pos.x, pos.y, viewFromDir8(pos.dir), { alpha: pos.alpha }),
    });
  } else if (thief.kind === "chase") {
    const hopPx = !reduced && thief.mode === "run" ? Math.round(Math.abs(Math.sin(thief.hop * 16)) * 2) : 0;
    const view = thief.dir ? viewFromDir8(thief.dir) : "down";
    out.push({
      base: (thief.y + 1) * T,
      x0: thief.x * T - 8,
      y0: thief.y * T - 12,
      x1: thief.x * T + 24,
      y1: (thief.y + 1) * T,
      draw: () => drawShadowCat(ctx, thief.x, thief.y, view, { hopPx, pant: thief.mode === "pant" }),
    });
  }

  return out;
}
