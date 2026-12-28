/**
 * Lab town renderer: draws the town from the sprite atlas (Starter Village
 * by TheTogi; characters from Puny Characters by Shade, CC0) plus the Thai
 * name boards, Jai's name tag and the auto-walk label in the local TA GBA
 * monothai MAX font (Owner approved it for in-game labels, 2026-12-17). The canvas context is
 * already scaled by an integer factor and translated to the camera, so all
 * coordinates here are world pixels and the art stays crisp. Labels are the
 * exception: they are drawn in their own finer pixel grid (labelSpace).
 */
import {
  TOWN_BUILDINGS,
  TOWN_COLS,
  TOWN_FISH_TANK,
  TOWN_FLOWER_CART,
  TOWN_FOUNTAIN,
  TOWN_GROUND,
  TOWN_PROPS,
  TOWN_ROWS,
  TOWN_SIGNS,
  TOWN_TILE,
  LABEL_MAX_RATIO,
  SIGN_SCALE,
  groundTileFor,
  propSpan,
  type TownBuilding,
  type TownProp,
} from "./townMap.ts";
import { DIR8_VEC, type Dir8 } from "./freeMove.ts";
import type { Season, Tint } from "./townLogic.ts";
import { figureScale, spriteFrame, type SpriteFrame, type SpriteSet } from "./townCast.ts";
import type { ArtImage, TownArt } from "./townArt.ts";
import { PLAZA_DECOR } from "./plazaDecor.ts";
import { drawPier } from "./townDecor.ts";
import { drawGlow } from "./glowSprite.ts";
import type { StampPlace } from "./stampBook.ts";
import { questMark } from "./games/kitArt.ts";
import type { KeptFish } from "./games/fishing/keep.ts";
import { TANK_SIZE, drawTank } from "./tankArt.ts";
import { CART_SIZE, drawCart } from "./cartArt.ts";
import {
  LANTERN_CORD_GROUPS,
  LANTERN_DOOR_GROUPS,
  LANTERNS,
  POND_LANTERNS,
  drawCord,
  drawLantern,
  drawPondLantern,
  lanternGlow,
} from "./lanternDecor.ts";

type Ctx = CanvasRenderingContext2D;
const T = TOWN_TILE;

export interface SpriteActor {
  /** World px of the tile the actor stands on (sub-tile while walking). */
  x: number;
  y: number;
  facing: Dir8;
  moving: boolean;
  walkClock: number;
  sprite: SpriteSet;
  /** World y the actor sorts by; its feet (y + one tile) when absent. */
  base?: number;
  /** Label drawn over the head (Jai's name, the hero's auto-walk notice). */
  tag?: string;
  /** "name" = dark plate; "notice" = amber plate (auto-walk). */
  tagStyle?: "name" | "notice";
  /** 0..1 opacity (Jai fading in beside the hero); 1 when absent. */
  alpha?: number;
  /** Puny sheet column to show instead of the walk cycle (attack poses). */
  poseCol?: number;
  /** Bug Hunt game feel: scale around the feet (squash & stretch), 1 when absent. */
  sx?: number;
  sy?: number;
  /** World px the sprite is lifted (a hop) and moved sideways (a shiver). */
  lift?: number;
  dx?: number;
  /** Bug Hunt dodge roll: turn around the sprite's middle */
  rot?: number;
  /** 0..1: the sprite washes to `flashColor` (white by default), a hit flash or a dash afterimage. */
  flash?: number;
  flashColor?: string;
}

/** A shot in flight (B attack), centred at world px x, y. */
export interface Shot {
  kind: "arrow" | "fireball" | "burst" | "blast" | "wave" | "dust";
  x: number;
  y: number;
  dir: Dir8;
  /** Dust only: 0 when the puff appears, 1 when it is gone. */
  age?: number;
}

export interface Flake {
  x: number;
  y: number;
  r: number;
  v: number;
}

export interface SceneState {
  art: TownArt;
  /** Pre-rendered static ground for the current season (prerenderGround). */
  ground: HTMLCanvasElement;
  season: Season;
  tint: Tint;
  clock: number;
  reduced: boolean;
  actors: SpriteActor[];
  /** Arrows and fireballs in flight, drawn over the scene. */
  shots?: Shot[];
  snow: Flake[];
  /** Each stamp in the book adds its thing to the plaza. */
  stamps?: readonly StampPlace[];
  /** Fish currently swimming in the show tank. */
  tank?: readonly KeptFish[];
  /** True after the lanterns are lit: permanent festival lanterns and full flower cart. */
  lit?: boolean;
  /** Bug Hunt can be started at the notice board now. */
  questOpen?: boolean;
  view: { x: number; y: number; w: number; h: number };
  /**
   * CSS font-family of the local Thai pixel font (TA GBA monothai MAX), once
   * it has loaded; null until then (no boards, plates or tags yet).
   */
  labelFont: string | null;
  /**
   * Device pixels per font pixel for labels (an integer, so text stays
   * sharp). Kept at no more than LABEL_MAX_RATIO world px per font pixel, so
   * boards, tags and plates are smaller than the art around them.
   */
  labelUnit: number;
  /** Drawn on the ground, under everyone (Bug Hunt: danger lane, scorch marks, charge ring). */
  underlay?: () => void;
  /** More things sorted by depth with the town (Bug Hunt enemies). */
  extras?: SceneDrawable[];
  /** Boxes (world px) that must stay visible: whatever stands in front of one is drawn see-through (Bug Hunt fighters). */
  reveal?: readonly { x0: number; y0: number; x1: number; y1: number; base: number }[];
  /** Drawn over everything, after the night tint, before name tags (Bug Hunt effects and labels). */
  overlay?: () => void;
}

// ------------------------------------------------------------ Thai labels
//
// TA GBA monothai MAX is drawn on a 64-unit grid with a 1024 em, so at
// 16 px one unit is one font pixel. Labels at one font pixel per world pixel
// were too big (Owner, 2026-12-17: "ลดขนาดป้ายชื่ออาคาร ใหญ่เกินไป ...
// ทำให้เล็กลงอีกเยอะแต่ต้องยังอ่านออก"), so they are drawn in a grid of
// labelUnit device px per font pixel, about 1.5 CSS px, anchored on a whole
// device pixel so the edges stay sharp.

export const LABEL_FONT_PX = 16;
/**
 * Board: one line (the name). The font's glyphs reach 12 px above the
 * baseline (stacked Thai marks) and 3 px below, so 18 px holds every name
 * inside a 1 px frame.
 */
const BOARD_H = 18;
const BOARD_BASELINE = 14;

/**
 * The canvas font family for labels, from the CSS variable next/font sets
 * (a quoted list). Adds a generic fallback so text always shows; null when
 * the variable is missing.
 */
export function labelFamily(cssValue: string): string | null {
  const v = cssValue.trim();
  if (!v) return null;
  return /\bsans-serif\s*$/.test(v) ? v : `${v}, sans-serif`;
}

/**
 * Label unit for a canvas: about 1.5 CSS px per font pixel, at least one
 * device pixel, and at most 0.75 of a world pixel.
 */
export function labelUnitFor(dpr: number, scale: number): number {
  return Math.max(1, Math.min(Math.round(1.5 * dpr), Math.floor(scale * LABEL_MAX_RATIO)));
}

/**
 * Runs `draw` with font pixels as units and the world point (wx, wy) as the
 * origin, snapped to a whole device pixel.
 */
function labelSpace(ctx: Ctx, unit: number, wx: number, wy: number, draw: () => void) {
  const t = ctx.getTransform();
  const dx = Math.round(t.a * wx + t.c * wy + t.e);
  const dy = Math.round(t.b * wx + t.d * wy + t.f);
  ctx.save();
  ctx.setTransform(unit, 0, 0, unit, dx, dy);
  draw();
  ctx.restore();
}

function setLabelFont(ctx: Ctx, family: string, unit = 1) {
  ctx.font = `${LABEL_FONT_PX * unit}px ${family}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

function textWidth(ctx: Ctx, t: string): number {
  return Math.ceil(ctx.measureText(t).width);
}

/** Integer x that centres text of width tw inside [left, left + w). */
function centred(left: number, w: number, tw: number): number {
  return left + Math.floor((w - tw) / 2);
}

/**
 * Name board, its middle at (0, 0), drawn in device pixels: `unit` device px
 * per font pixel need not be whole, so every edge is rounded to stay crisp.
 */
function drawBoard(ctx: Ctx, family: string, title: string, boardW: number, unit: number) {
  setLabelFont(ctx, family);
  const tw = textWidth(ctx, title);
  let w = Math.max(boardW, tw + 6);
  w += w % 2;
  const left = -w / 2;
  const top = -BOARD_H / 2;
  const x0 = Math.round(left * unit);
  const y0 = Math.round(top * unit);
  const x1 = Math.round((left + w) * unit);
  const y1 = Math.round((top + BOARD_H) * unit);
  const line = Math.max(1, Math.round(unit));
  ctx.fillStyle = "#2a1a10";
  ctx.fillRect(x0 - line, y0 - line, x1 - x0 + 2 * line, y1 - y0 + 2 * line);
  ctx.fillStyle = "#e3c48d";
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.fillStyle = "#4a2d1a";
  ctx.fillRect(x0 + line, y0 + line, x1 - x0 - 2 * line, y1 - y0 - 2 * line);
  ctx.fillStyle = "#fbf1d6";
  setLabelFont(ctx, family, unit);
  ctx.fillText(title, Math.round(centred(left, w, tw) * unit), Math.round((top + BOARD_BASELINE) * unit));
}

/** One-line plate over a head, bottom edge at `bottom`. */
export function drawNameTag(ctx: Ctx, family: string, cx: number, bottom: number, text: string, style: "name" | "notice" = "name"): void {
  setLabelFont(ctx, family);
  const tw = textWidth(ctx, text);
  const w = tw + 6 + ((tw + 6) % 2);
  const h = 15;
  const left = Math.round(cx - w / 2);
  const top = Math.round(bottom - h);
  ctx.fillStyle = style === "notice" ? "rgba(217, 155, 89, 0.95)" : "rgba(16, 20, 32, 0.86)";
  ctx.fillRect(left, top, w, h);
  ctx.fillStyle = style === "notice" ? "#292d32" : "#ffffff";
  ctx.fillText(text, centred(left, w, tw), top + 11);
}

function pick(art: TownArt, key: string, season: Season): ArtImage {
  if (season === "winter" && art.winter[key]) return art.winter[key];
  return art.img[key];
}

const FLOWER_KEYS = ["flowers_mixed", "flowers_red", "flowers_white_yellow"];

/** Pulls stone pixels 35% toward the real cobble average colour rgb(112, 104, 116) (Owner, 2026-12-26). */
export const COBBLE_CALM = {
  amount: 0.35,
  target: [112, 104, 116] as const,
} as const;

/**
 * Pure per-pixel stone calming for a cobble tile or a grass edge tile where
 * cobble spills over (index >= 32). Skips grass (g > r && g > b) and bright
 * snow pixels on edge tiles (min(r, g, b) > 175). Uses one colour in every season.
 */
export function calmCobblePixels(data: Uint8ClampedArray, edgeTile: boolean): void {
  const [tr, tg, tb] = COBBLE_CALM.target;
  const k = COBBLE_CALM.amount;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (g > r && g > b) continue;
    if (edgeTile && Math.min(r, g, b) > 175) continue;
    data[i] = Math.round(r + (tr - r) * k);
    data[i + 1] = Math.round(g + (tg - g) * k);
    data[i + 2] = Math.round(b + (tb - b) * k);
  }
}

/** Static ground (all non-water tiles) and flat flower patches. */
export function prerenderGround(art: TownArt, season: Season): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = TOWN_COLS * T;
  c.height = TOWN_ROWS * T;
  // Drawn once and kept: CPU-backed (willReadFrequently) so a GPU context loss on Android cannot blank it (Owner bug 2026-12-18: the ground vanished after a flicker).
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return c;
  ctx.imageSmoothingEnabled = false;
  const sheet = pick(art, "ground_tileset", season);
  for (let y = 0; y < TOWN_ROWS; y += 1) {
    for (let x = 0; x < TOWN_COLS; x += 1) {
      if (TOWN_GROUND[y][x] === "water") continue;
      const t = groundTileFor(x, y);
      ctx.drawImage(sheet, (t.index % 16) * T, Math.floor(t.index / 16) * T, T, T, x * T, y * T, T, T);
      const isCobble = t.set === "ground" && (t.index === 8 || t.index === 9 || t.index === 10);
      const isCobbleEdge = t.set === "ground" && t.index >= 32;
      if (isCobble || isCobbleEdge) {
        const img = ctx.getImageData(x * T, y * T, T, T);
        calmCobblePixels(img.data, isCobbleEdge);
        ctx.putImageData(img, x * T, y * T);
      }
    }
  }
  if (season !== "winter") {
    for (const p of TOWN_PROPS) {
      if (p.kind !== "flowers") continue;
      const im = art.img[FLOWER_KEYS[(p.x + p.y) % FLOWER_KEYS.length]];
      ctx.drawImage(im, p.x * T, p.y * T + T - im.height);
    }
  }
  return c;
}

const WATER_TILES: { x: number; y: number; index: number }[] = (() => {
  const out: { x: number; y: number; index: number }[] = [];
  for (let y = 0; y < TOWN_ROWS; y += 1) {
    for (let x = 0; x < TOWN_COLS; x += 1) {
      if (TOWN_GROUND[y][x] === "water") out.push({ x, y, index: groundTileFor(x, y).index });
    }
  }
  return out;
})();

function drawWater(ctx: Ctx, s: SceneState) {
  const sheet = pick(s.art, "water_tileset_animated", s.season);
  const frame = s.reduced ? 0 : Math.floor(s.clock * 5) % 4;
  for (const w of WATER_TILES) {
    ctx.drawImage(sheet, (w.index % 16) * T, frame * T, T, T, w.x * T, w.y * T, T, T);
  }
}

// ----------------------------------------------------------------- drawables

/** Something drawn in depth order with the town: lower `base` first. */
/** How much of a tree or wall is left in front of a fighter. */
const REVEAL_ALPHA = 0.45;

export interface SceneDrawable {
  /** World y of the base line; lower bases draw first. */
  base: number;
  /** Rough box for culling. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Part of the town, not a fighter: it may be drawn see-through in front of one (SceneState.reveal). */
  fades?: true;
  draw: () => void;
}

function buildingSprite(b: TownBuilding, s: SceneState): ArtImage {
  return s.tint.lightsOn && b.nightSprite ? s.art.img[b.nightSprite] : s.art.img[b.sprite];
}

/**
 * Mock-up building: wooden scaffolding poles, a plank and hazard tape over
 * the door (code-drawn; the packs have no construction art).
 */
function drawConstruction(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = "#5a3a22";
  ctx.fillRect(x + 1, y + 18, 2, h - 18);
  ctx.fillRect(x + w - 3, y + 18, 2, h - 18);
  ctx.fillStyle = "#8a6038";
  ctx.fillRect(x, y + 30, w, 2);
  ctx.fillStyle = "#3a2414";
  ctx.fillRect(x, y + 32, w, 1);
  const tapeY = y + h - 14;
  for (let i = 0; i < 18; i += 1) {
    ctx.fillStyle = Math.floor(i / 3) % 2 === 0 ? "#f0c43c" : "#26231f";
    ctx.fillRect(x + 15 + i, tapeY, 1, 3);
  }
}

/** "Under construction" plate in font pixels, top centre at (0, 0). */
function drawConstructionPlate(ctx: Ctx, family: string) {
  setLabelFont(ctx, family);
  const label = "กำลังก่อสร้าง";
  const tw = textWidth(ctx, label);
  const pw = tw + 4 + (tw % 2);
  const px = -pw / 2;
  const py = 0;
  ctx.fillStyle = "#26231f";
  ctx.fillRect(px, py, pw, BOARD_H);
  ctx.fillStyle = "#f0c43c";
  ctx.fillRect(px + 1, py + 1, pw - 2, BOARD_H - 2);
  ctx.fillStyle = "#26231f";
  ctx.fillText(label, centred(px, pw, tw), py + BOARD_BASELINE);
}

function treeKey(p: TownProp, season: Season): string {
  if (p.kind === "pine") return "tree_pine";
  if (season === "autumn") return "tree_round_autumn";
  if (season === "spring" && (p.x + p.y) % 2 === 0) return "tree_round_blossom";
  return "tree_oak";
}

function propImage(p: TownProp, s: SceneState): { key: string; frames?: number; fps?: number } | null {
  switch (p.kind) {
    case "oak":
    case "pine":
      return { key: treeKey(p, s.season) };
    case "lamp":
      return s.tint.lightsOn ? { key: "lamp_post", frames: 4, fps: 6 } : { key: "lamp_off", frames: 4 };
    case "bush":
      return { key: "bush_green" };
    case "bush-flowers":
      return { key: s.season === "winter" ? "bush_green" : "bush_flowers_pink" };
    case "well":
      return { key: "well" };
    case "fence":
      return { key: "fence_h" };
    case "barrel":
      return { key: "barrel" };
    case "crate":
      return { key: "crate" };
    case "bench":
      return { key: "bench" };
    case "mailbox":
      return { key: "mailbox" };
    case "notice-board":
      return { key: "notice_board" };
    case "quest-board":
      return { key: "notice_board" };
    case "flag":
      return { key: "flag_banner", frames: 6, fps: 6 };
    case "parcels":
      return { key: "crate_small" };
    case "cafe-table":
      return { key: "table_round" };
    case "chair-right":
      return { key: "chair_right" };
    case "chair-up":
      return { key: "chair_up" };
    case "stump":
      return { key: "stump" };
    case "flowers":
    case "fish-tank":
    case "flower-cart":
      return null;
  }
}


function collectDrawables(ctx: Ctx, s: SceneState): SceneDrawable[] {
  const out: SceneDrawable[] = [...(s.extras ?? [])];
  for (const b of TOWN_BUILDINGS) {
    const im = buildingSprite(b, s);
    const frames = b.frames ?? 1;
    const fw = im.width / frames;
    const f = b.fps && !s.reduced ? Math.floor(s.clock * b.fps) % frames : 0;
    const x = b.x * T + b.spriteOffsetX;
    const y = (b.y + b.h) * T - im.height;
    out.push({
      base: (b.y + b.h) * T,
      fades: true,
      x0: x,
      y0: y,
      x1: x + fw,
      y1: y + im.height,
      draw: () => {
        ctx.drawImage(im, f * fw, 0, fw, im.height, x, y, fw, im.height);
        if (b.underConstruction) {
          drawConstruction(ctx, x, y, fw, im.height);
          const family = s.labelFont;
          // Plate hung on the scaffolding, in the finer label grid.
          if (family) labelSpace(ctx, s.labelUnit, x + fw / 2, y + 12, () => drawConstructionPlate(ctx, family));
        }
      },
    });
  }
  for (const p of TOWN_PROPS) {
    const info = propImage(p, s);
    if (!info) continue;
    const im = pick(s.art, info.key, s.season);
    const frames = info.frames ?? 1;
    const fw = im.width / frames;
    const f = info.fps && !s.reduced ? Math.floor(s.clock * info.fps) % frames : 0;
    // Wide props sit centred on all their tiles.
    const cx = p.x * T + (propSpan(p.kind) * T) / 2;
    const x = Math.round(cx - fw / 2);
    const y = (p.y + 1) * T - im.height;
    out.push({
      base: (p.y + 1) * T - 1,
      fades: true,
      x0: x,
      y0: y,
      x1: x + fw,
      y1: y + im.height,
      draw: () => {
        ctx.drawImage(im, f * fw, 0, fw, im.height, x, y, fw, im.height);
        // The quest board's "!" says it can be read (Owner, 2026-12-17); the notice board's starts Bug Hunt (Owner, 2026-12-24).
        if (p.kind === "quest-board" || (p.kind === "notice-board" && s.questOpen)) questMark(ctx, cx, y, s.clock, s.reduced);
      },
    });
  }
  {
    const f = TOWN_FOUNTAIN;
    const im = s.art.img.fountain_anim;
    const fw = im.width / 6;
    const frame = s.reduced ? 0 : Math.floor(s.clock * 8) % 6;
    const x = Math.round(f.x * T + (f.w * T) / 2 - fw / 2);
    const y = (f.y + f.h) * T - im.height + 1;
    out.push({
      base: (f.y + f.h) * T,
      fades: true,
      x0: x,
      y0: y,
      x1: x + fw,
      y1: y + im.height,
      draw: () => ctx.drawImage(im, frame * fw, 0, fw, im.height, x, y, fw, im.height),
    });
  }
  {
    const tk = TOWN_FISH_TANK;
    const x = tk.x * T;
    const base = (tk.y + 1) * T - 1;
    const y = (tk.y + 1) * T - TANK_SIZE.h;
    out.push({
      base,
      fades: true,
      x0: x,
      y0: y,
      x1: x + TANK_SIZE.w,
      y1: y + TANK_SIZE.h,
      draw: () => drawTank(ctx, x, y, s.tank ?? [], s.clock, s.reduced),
    });
  }
  {
    const fc = TOWN_FLOWER_CART;
    const x = fc.x * T;
    const base = (fc.y + 1) * T - 1;
    const y = (fc.y + 1) * T - CART_SIZE.h;
    out.push({
      base,
      fades: true,
      x0: x,
      y0: y,
      x1: x + CART_SIZE.w,
      y1: y + CART_SIZE.h,
      draw: () => drawCart(ctx, x, y, Boolean(s.lit)),
    });
  }
  if (s.lit) {
    for (const g of LANTERN_CORD_GROUPS) {
      let x0 = g.cord.x0;
      let y0 = Math.min(g.cord.y0, g.cord.y1);
      let x1 = g.cord.x1 + 1;
      let y1 = Math.max(g.cord.y0, g.cord.y1) + g.cord.sag + 1;
      for (const l of g.lanterns) {
        x0 = Math.min(x0, l.x - 4);
        y0 = Math.min(y0, l.y);
        x1 = Math.max(x1, l.x + 5);
        y1 = Math.max(y1, l.y + 10);
      }
      out.push({
        base: g.base,
        fades: true,
        x0,
        y0,
        x1,
        y1,
        draw: () => {
          drawCord(ctx, g.cord);
          for (const l of g.lanterns) drawLantern(ctx, l.x, l.y, true);
        },
      });
    }
    for (const g of LANTERN_DOOR_GROUPS) {
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const l of g.lanterns) {
        x0 = Math.min(x0, l.x - 4);
        y0 = Math.min(y0, l.y);
        x1 = Math.max(x1, l.x + 5);
        y1 = Math.max(y1, l.y + 10);
      }
      out.push({
        base: g.base,
        fades: true,
        x0,
        y0,
        x1,
        y1,
        draw: () => {
          for (const l of g.lanterns) drawLantern(ctx, l.x, l.y, true);
        },
      });
    }
  }
  for (const place of s.stamps ?? []) {
    PLAZA_DECOR[place].forEach(({ art: { w, h }, x, y, base }, i) => {
      out.push({ base, x0: x, y0: y, x1: x + w, y1: y + h, draw: () => ctx.drawImage(s.art.img[`plaza:${place}:${i}`], x, y) });
    });
  }
  for (const a of s.actors) {
    const fr = spriteFrame(a.sprite, a.facing, a.moving, a.walkClock, a.poseCol);
    const im = s.art.img[fr.image];
    if (!im) continue;
    const ox = Math.round(a.dx ?? 0);
    const oy = -Math.round(a.lift ?? 0);
    const x = Math.round(a.x + fr.dx) + ox;
    const y = Math.round(a.y + fr.dy) + oy;
    const figure = figureScale(a.sprite);
    const sx = (a.sx ?? 1) * figure;
    const sy = (a.sy ?? 1) * figure;
    const scaled = Math.abs(sx - 1) > 0.01 || Math.abs(sy - 1) > 0.01;
    const rotated = Math.abs(a.rot ?? 0) > 0.001;
    // Room for the enlarged cell on every side.
    const grow = Math.ceil(((figure - 1) * Math.max(fr.sw, fr.sh)) / 2);
    out.push({
      base: a.base ?? a.y + T,
      x0: x - 8 - grow,
      y0: y - 8 - grow,
      x1: x + fr.sw + 8 + grow,
      y1: y + fr.sh + grow,
      draw: () => {
        ctx.globalAlpha = a.alpha ?? 1;
        if (rotated) {
          const cx = Math.round(a.x) + T / 2 + ox;
          const cy = Math.round(a.y) + T / 2 + oy;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(a.rot ?? 0);
          ctx.translate(-cx, -cy);
        }
        if (scaled) {
          // Figure size and squash & stretch, both around the feet, so the actor stays on the ground.
          const fx = Math.round(a.x) + T / 2 + ox;
          const fy = Math.round(a.y) + T + oy;
          ctx.save();
          ctx.translate(fx, fy);
          ctx.scale(sx, sy);
          ctx.translate(-fx, -fy);
        }
        if (a.flash && a.flash > 0) drawFlashed(ctx, im, fr, x, y, a.flash, a.flashColor ?? "#ffffff");
        else ctx.drawImage(im, fr.sx, fr.sy, fr.sw, fr.sh, x, y, fr.sw, fr.sh);
        drawMugSteam(ctx, s.art, fr, x, y, s.clock, s.reduced);
        if (scaled) ctx.restore();
        if (rotated) ctx.restore();
        ctx.globalAlpha = 1;
      },
    });
  }
  return out;
}

// ------------------------------------------------------------------ lights

function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  ctx.globalAlpha = alpha;
  drawGlow(ctx, x, y, r, color, "rgba(0,0,0,0)");
  ctx.globalAlpha = 1;
}

function drawLights(ctx: Ctx, s: SceneState) {
  ctx.globalCompositeOperation = "lighter";
  const flicker = s.reduced ? 1 : 0.9 + Math.sin(s.clock * 7) * 0.05 + Math.sin(s.clock * 13) * 0.05;
  const v = s.view;
  const inView = (x: number, y: number, r: number) =>
    x + r >= v.x && x - r <= v.x + v.w && y + r >= v.y && y - r <= v.y + v.h;
  for (const p of TOWN_PROPS) {
    if (p.kind !== "lamp") continue;
    const x = p.x * T + T / 2;
    const y = (p.y + 1) * T - 27;
    if (inView(x, y, 34)) glow(ctx, x, y, 34, "rgba(255,196,110,0.9)", 0.55 * flicker);
  }
  for (const place of s.stamps ?? []) {
    for (const { x, y, light } of PLAZA_DECOR[place]) {
      if (light && inView(x + light.x, y + light.y, 26)) {
        glow(ctx, x + light.x, y + light.y, 26, "rgba(255,196,110,0.9)", 0.5 * flicker);
      }
    }
  }
  for (const b of TOWN_BUILDINGS) {
    if (!b.nightSprite) continue;
    const im = s.art.img[b.nightSprite];
    const cx = b.x * T + b.spriteOffsetX + im.width / 2;
    const cy = (b.y + b.h) * T - im.height * 0.35;
    const r = im.width * 0.7;
    if (inView(cx, cy, r)) glow(ctx, cx, cy, r, "rgba(255,180,90,0.8)", 0.35 * flicker);
  }
  if (s.lit) {
    for (const l of LANTERNS) {
      if (inView(l.x, l.y + 5, 26)) lanternGlow(ctx, l.x, l.y + 5, 26, 0.38 * flicker);
    }
    for (const l of POND_LANTERNS) {
      if (inView(l.x, l.y + 4, 24)) lanternGlow(ctx, l.x, l.y + 4, 24, 0.4 * flicker);
    }
  }
  ctx.globalCompositeOperation = "source-over";
}

// ------------------------------------------------------------------- signs

/** Each building's name board, centred over its sprite on the roof or upper floor. */
function drawBuildingSigns(ctx: Ctx, s: SceneState, family: string) {
  for (const sg of TOWN_SIGNS) {
    const b = TOWN_BUILDINGS.find((x) => x.id === sg.buildingId);
    if (!b) continue;
    const cx = b.x * T + b.spriteOffsetX + buildingSprite(b, s).width / (b.frames ?? 1) / 2;
    const cy = (b.y + b.h) * T - sg.up;
    labelSpace(ctx, 1, cx, cy, () => drawBoard(ctx, family, sg.titleTh, sg.boardW, s.labelUnit * SIGN_SCALE));
  }
}

// -------------------------------------------------------------------- scene

export function drawTownScene(ctx: Ctx, s: SceneState): void {
  const v = s.view;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(s.ground, 0, 0);
  drawWater(ctx, s);
  drawPier(ctx);
  if (s.lit) {
    POND_LANTERNS.forEach((l, i) => {
      drawPondLantern(ctx, l.x, l.y, true, s.clock, s.reduced, i, false);
    });
  }
  // Dust from Jai's dash lies on the ground, under everyone.
  for (const shot of s.shots ?? []) if (shot.kind === "dust") drawShot(ctx, shot, s.clock, s.reduced);

  const margin = 8;
  const items = collectDrawables(ctx, s)
    .filter((d) => d.x1 >= v.x - margin && d.x0 <= v.x + v.w + margin && d.y1 >= v.y - margin && d.y0 <= v.y + v.h + margin)
    .sort((a, b) => a.base - b.base);
  s.underlay?.();
  const covers = (d: SceneDrawable) =>
    s.reveal?.some((r) => d.base > r.base && d.x0 < r.x1 && d.x1 > r.x0 && d.y0 < r.y1 && d.y1 > r.y0) ?? false;
  for (const d of items) {
    if (!d.fades || !covers(d)) {
      d.draw();
      continue;
    }
    ctx.globalAlpha = REVEAL_ALPHA;
    d.draw();
    ctx.globalAlpha = 1;
  }
  for (const shot of s.shots ?? []) if (shot.kind !== "dust") drawShot(ctx, shot, s.clock, s.reduced);

  if (s.tint.alpha > 0) {
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = s.tint.alpha;
    ctx.fillStyle = s.tint.color;
    ctx.fillRect(v.x, v.y, v.w, v.h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
  if (s.tint.lightsOn) drawLights(ctx, s);
  // After the tint so names read at night; under snow, effects and name tags.
  if (s.labelFont) drawBuildingSigns(ctx, s, s.labelFont);

  if (s.season === "winter" && s.snow.length) {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (const f of s.snow) {
      const p = snowDrawPos(f, v);
      ctx.fillRect(Math.round(p.x), Math.round(p.y), f.r, f.r);
    }
  }

  s.overlay?.();

  // Name tags stay readable at night: drawn after the tint.
  if (s.labelFont) {
    for (const a of s.actors) {
      const family = s.labelFont;
      const tag = a.tag;
      if (tag) {
        // An enlarged figure's head is higher, so its tag goes up with it.
        const top = Math.round(a.y) - (figureScale(a.sprite) > 1 ? 4 : 0);
        labelSpace(ctx, s.labelUnit, Math.round(a.x) + T / 2, top, () => drawNameTag(ctx, family, 0, 0, tag, a.tagStyle));
      }
    }
  }
}

// ------------------------------------------------------------- hit flash

let flashCanvas: HTMLCanvasElement | null = null;

/** One sprite frame washed toward `color` by `amount` (0..1), through a small offscreen canvas. */
function drawFlashed(ctx: Ctx, im: ArtImage, fr: SpriteFrame, x: number, y: number, amount: number, color: string) {
  if (typeof document === "undefined") return;
  flashCanvas ??= document.createElement("canvas");
  const c = flashCanvas;
  if (c.width < fr.sw || c.height < fr.sh) {
    c.width = Math.max(c.width, fr.sw);
    c.height = Math.max(c.height, fr.sh);
  }
  // CPU-backed: written and read back mid-frame, so the GPU never switches render targets for it.
  const o = c.getContext("2d", { willReadFrequently: true });
  if (!o) return;
  o.imageSmoothingEnabled = false;
  o.globalCompositeOperation = "source-over";
  o.globalAlpha = 1;
  o.clearRect(0, 0, c.width, c.height);
  o.drawImage(im, fr.sx, fr.sy, fr.sw, fr.sh, 0, 0, fr.sw, fr.sh);
  o.globalCompositeOperation = "source-atop";
  o.globalAlpha = Math.min(1, Math.max(0, amount));
  o.fillStyle = color;
  o.fillRect(0, 0, fr.sw, fr.sh);
  o.globalCompositeOperation = "source-over";
  o.globalAlpha = 1;
  ctx.drawImage(c, 0, 0, fr.sw, fr.sh, x, y, fr.sw, fr.sh);
}

// -------------------------------------------------------------- B attack

/**
 * Original pixel art for the B attack (no pack has these): an arrow 9 px
 * long with a grey head and white fletching, and a fireball with a
 * flickering yellow core and an orange tail, plus a small burst where the
 * fireball lands.
 */
function drawShot(ctx: Ctx, shot: Shot, clock: number, reduced: boolean) {
  const x = Math.round(shot.x);
  const y = Math.round(shot.y);
  // Unit vector along the flight and its perpendicular.
  const v = DIR8_VEC[shot.dir];
  const len = Math.hypot(v.x, v.y);
  const f = [v.x / len, v.y / len];
  const px = (along: number, across: number, w: number, color: string) => {
    ctx.fillStyle = color;
    const ax = Math.round(x + f[0] * along - f[1] * across);
    const ay = Math.round(y + f[1] * along + f[0] * across);
    ctx.fillRect(ax, ay, w, w);
  };
  if (shot.kind === "arrow") {
    for (let i = -4; i <= 2; i += 1) px(i, 0, 1, "#8f5f40");
    px(3, 0, 1, "#d8dce4");
    px(4, 0, 1, "#d8dce4");
    px(2, -1, 1, "#9aa0ac");
    px(2, 1, 1, "#9aa0ac");
    px(-4, -1, 1, "#f6f2ea");
    px(-4, 1, 1, "#f6f2ea");
    px(-3, -1, 1, "#e0d8cc");
    px(-3, 1, 1, "#e0d8cc");
    return;
  }
  if (shot.kind === "dust") {
    // A small grey-brown puff that grows a little and thins out.
    const a = Math.min(1, Math.max(0, shot.age ?? 0));
    const r = 1 + Math.round(a * 2);
    ctx.globalAlpha = 0.75 * (1 - a);
    ctx.fillStyle = "#c9b89a";
    ctx.fillRect(x - r, y - 1, r * 2, 2);
    ctx.fillRect(x - r + 1, y - 2, r * 2 - 2, 1);
    ctx.fillStyle = "#e8dcc4";
    ctx.fillRect(x - 1, y - 2, 1, 1);
    ctx.globalAlpha = 1;
    return;
  }
  const flick = reduced ? 0 : Math.floor(clock * 20) % 2;
  if (shot.kind === "blast") {
    // Bug Hunt charge, mage: a 14 px fireball burst per tile of the area.
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = flick ? "#b03a24" : "#e8642c";
    ctx.fillRect(x - 7, y - 7, 14, 14);
    ctx.fillStyle = "#f8d878";
    ctx.fillRect(x - 5, y - 5, 10, 10);
    ctx.fillStyle = "#fff4c8";
    ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.globalAlpha = 1;
    return;
  }
  if (shot.kind === "wave") {
    // Bug Hunt charge, warrior: a sword wave, a crescent across the flight line.
    for (let c = -6; c <= 6; c += 1) {
      const bend = Math.floor((c * c) / 12);
      px(-bend, c, 1, "#8fb4e8");
      px(1 - bend, c, 1, "#d8e8ff");
      px(2 - bend, c, 1, "#f6f2ea");
    }
    return;
  }
  if (shot.kind === "burst") {
    for (const [a, b] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, 2], [-2, 2], [2, -2]]) {
      ctx.fillStyle = (a + b + flick) % 2 ? "#f8d878" : "#e8642c";
      ctx.fillRect(x + a, y + b, 1, 1);
    }
    ctx.fillStyle = "#fff4c8";
    ctx.fillRect(x - 1, y - 1, 2, 2);
    return;
  }
  // Fireball: tail first, then the ball over it.
  px(-4, 0, 1, flick ? "#b03a24" : "#e8642c");
  px(-5, flick ? 1 : -1, 1, "#b03a24");
  px(-3, -1, 1, "#e8642c");
  px(-3, 1, 1, "#e8642c");
  ctx.fillStyle = "#e8642c";
  ctx.fillRect(x - 2, y - 2, 4, 4);
  ctx.fillStyle = "#f8a838";
  ctx.fillRect(x - 1, y - 2, 2, 4);
  ctx.fillRect(x - 2, y - 1, 4, 2);
  ctx.fillStyle = flick ? "#fff4c8" : "#f8d878";
  ctx.fillRect(x - 1, y - 1, 2, 2);
}

/** One actor on its own (hero picker, dialog portrait), at the given px. */
export function drawActorOnly(
  ctx: Ctx,
  art: TownArt,
  sprite: SpriteSet,
  facing: Dir8,
  moving: boolean,
  t: number,
  x: number,
  y: number,
  steamClock = 0,
  reduced = true,
): void {
  const fr = spriteFrame(sprite, facing, moving, t);
  const im = art.img[fr.image];
  if (!im) return;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(im, fr.sx, fr.sy, fr.sw, fr.sh, x + fr.dx, y + fr.dy, fr.sw, fr.sh);
  drawMugSteam(ctx, art, fr, x + fr.dx, y + fr.dy, steamClock, reduced);
}

// ------------------------------------------------------------------ steam

const STEAM_PERIOD = 1.8;
const STEAM_RISE = 6;

/**
 * Steam wisps over Jai's hot coffee (Owner, 2026-12-17: "มีควันลอยออกมาจาก
 * แก้วเล็กๆน้อยๆ"): three small puffs (1 px wide, up to 2 tall) rising about 6 px from
 * the rim with a small sideways wobble, fading as they go. Offset in world px from the rim
 * anchor, and alpha. With reduced motion the puffs hold still.
 */
export function steamPuffs(clock: number, reduced: boolean): { dx: number; dy: number; alpha: number }[] {
  const out: { dx: number; dy: number; alpha: number }[] = [];
  for (let k = 0; k < 3; k += 1) {
    const phase = reduced ? (k + 0.5) / 3 : (clock / STEAM_PERIOD + k / 3) % 1;
    const dy = -Math.round(phase * STEAM_RISE);
    const dx = (k - 1) + Math.round(Math.sin((phase * 2 + k * 0.7) * Math.PI) * 0.6);
    out.push({ dx, dy, alpha: 1 - 0.7 * phase });
  }
  return out;
}

export function drawMugSteam(ctx: Ctx, art: TownArt, fr: SpriteFrame, x: number, y: number, clock: number, reduced: boolean) {
  if (fr.image !== "puny:jai" && !fr.image.startsWith("puny:jai:")) return;
  const a = art.steam[`${fr.sx},${fr.sy}`];
  if (!a) return;
  const ax = x + a.x - fr.sx;
  const ay = y + a.y - fr.sy;
  ctx.fillStyle = "#ffffff";
  for (const p of steamPuffs(clock, reduced)) {
    ctx.globalAlpha = p.alpha;
    ctx.fillRect(ax + p.dx, ay + p.dy, 1, 1);
    if (p.dy <= -1) ctx.fillRect(ax + p.dx, ay + p.dy + 1, 1, 1);
  }
  ctx.globalAlpha = 1;
}

export function createSnow(count: number, w: number, h: number, rand: () => number): Flake[] {
  return Array.from({ length: count }, () => ({ x: rand() * w, y: rand() * h, r: rand() < 0.2 ? 2 : 1, v: 12 + rand() * 18 }));
}

/**
 * Where a flake is drawn. Flakes live in world space, tiled by the view size:
 * the camera moving does not move them, so the snow stays put over the town
 * while it falls (Owner, 2026-12-17: it used to slide along with the hero).
 */
export function snowDrawPos(f: Flake, view: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
  const wrap = (n: number, m: number) => ((n % m) + m) % m;
  return { x: view.x + wrap(f.x - view.x, view.w), y: view.y + wrap(f.y - view.y, view.h) };
}

export function stepSnow(flakes: Flake[], dt: number, w: number, h: number, clock: number): void {
  for (const f of flakes) {
    f.y += f.v * dt;
    f.x += Math.sin(clock + f.v) * 6 * dt;
    if (f.y > h) f.y -= h + 4;
    if (f.x < 0) f.x += w;
    if (f.x > w) f.x -= w;
  }
}
