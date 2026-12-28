// Bug Hunt enemies drawn by code (BH-3, overhaul round 1 2026-12-18): no new
// art files, only the site's palette. Enemies are sorted by depth with the
// town (they walk behind houses and trees), their labels, health bars and
// hit words draw over the night tint so they stay readable.
import { TOWN_TILE } from "../townMap.ts";
import type { SceneDrawable } from "../townRenderer.ts";
import {
  phaseLines,
  BOSS_REAIM_SECONDS,
  BURST_PIXELS,
  BURST_SECONDS,
  POPUP_SECONDS,
  SPAWN_IN_SECONDS,
  bossTuning,
  chargeLane,
  spawning,
  type Boss,
  type Enemy,
  type QuestWorld,
} from "./enemies.ts";
import { AMBER, CREAM, GREEN, INK, RED, SAND, TERRACOTTA, bossDeathPose, shiftFlashOn, squash, type FxState } from "./fx.ts";

type Ctx = CanvasRenderingContext2D;
const T = TOWN_TILE;

/** The red telegraph flashes at most 2.5 times a second (spec: never above 3); steady with reduced motion. */
export const TELEGRAPH_FLASHES_PER_SECOND = 2.5;

/** A hit enemy shows its hurt pose (squinting, flashing) this long (seconds). */
export const HURT_POSE_SECONDS = 0.25;

export function label(ctx: Ctx, text: string, x: number, y: number, size: number, font: string | null, color: string, bold = false) {
  ctx.font = `${size}px ${font ?? "monospace"}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = INK;
  // Owner 2026-12-19: the monster names are red and stand out; bold draws a full 1 px ink outline.
  const outline = bold
    ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]
    : [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const reach = bold ? 1 : 0.5;
  for (const [dx, dy] of outline) ctx.fillText(text, x + dx * reach, y + dy * reach);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Scale around a point (the feet), run `draw`, restore. */
function scaled(ctx: Ctx, fx: number, fy: number, sx: number, sy: number, draw: () => void) {
  if (Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return draw();
  ctx.save();
  ctx.translate(fx, fy);
  ctx.scale(sx, sy);
  ctx.translate(-fx, -fy);
  draw();
  ctx.restore();
}

const bodyColor = (e: Enemy) => (e.kind === "404" ? TERRACOTTA : e.kind === "leak" ? AMBER : GREEN);
const shellHi = (e: Enemy) => (e.kind === "404" ? "#d98f84" : e.kind === "leak" ? "#f0c48e" : "#a3b897");

/** Squash of an enemy now: rising out of the ground, or the hit wobble. */
function enemySquash(e: Enemy, now: number, reduced: boolean): { sx: number; sy: number } {
  if (spawning(e, now)) return squash("spawn", now - e.bornAt, reduced);
  return squash("hit", now - e.hurtAt, reduced);
}

/** Red that reads on the dark plate (5:1 and more); the plain RED does not at this size. */
const TAG_RED = "#ff8f80";

/** An enemy's name on a dark plate, so it reads on stone, snow and grass alike. */
function nameTag(ctx: Ctx, text: string, x: number, y: number, size: number, font: string | null) {
  ctx.font = `${size}px ${font ?? "monospace"}`;
  const w = Math.ceil(ctx.measureText(text).width) + 4;
  ctx.fillStyle = INK;
  ctx.fillRect(Math.round(x - w / 2), Math.round(y - size / 2) - 1, w, size + 2);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = TAG_RED;
  ctx.fillText(text, x, y);
}

function drawBug(ctx: Ctx, e: Enemy, now: number, clock: number, hero: { x: number; y: number }, reduced: boolean) {
  const px = Math.round(e.x * T);
  const py = Math.round(e.y * T);
  const hurt = now - e.hurtAt < HURT_POSE_SECONDS;
  const flash = now < e.flashUntil;
  const step = reduced ? 0 : Math.floor(e.stride * 5) % 2;
  const bob = reduced ? 0 : step;
  // Shadow stays on the ground.
  ctx.fillStyle = "rgba(41,45,50,0.35)";
  ctx.fillRect(px + 3, py + 13, 10, 2);
  ctx.fillRect(px + 4, py + 12, 8, 1);
  const { sx, sy } = enemySquash(e, now, reduced);
  scaled(ctx, px + 8, py + 14, sx, sy, () => {
    const y = py - bob;
    // A pale rim, so the small dark bug stands out from dark stones.
    ctx.fillStyle = CREAM;
    ctx.fillRect(px + 2, y + 2, 12, 12);
    ctx.fillRect(px + 1, y + 4, 14, 8);
    ctx.fillRect(px + 3, y + 1, 10, 6);
    // Legs: three a side, stepping in turn.
    ctx.fillStyle = INK;
    for (let i = 0; i < 3; i += 1) {
      const up = (i + step) % 2;
      ctx.fillRect(px + 1, y + 6 + i * 2 + up, 2, 1);
      ctx.fillRect(px + 13, y + 6 + i * 2 + (1 - up), 2, 1);
    }
    // Shell: outline, body, a split down the back, a shine.
    ctx.fillRect(px + 3, y + 3, 10, 10);
    ctx.fillRect(px + 2, y + 5, 12, 6);
    ctx.fillStyle = flash ? CREAM : bodyColor(e);
    ctx.fillRect(px + 4, y + 4, 8, 8);
    ctx.fillRect(px + 3, y + 6, 10, 4);
    ctx.fillStyle = flash ? CREAM : shellHi(e);
    ctx.fillRect(px + 4, y + 5, 2, 2);
    ctx.fillStyle = INK;
    ctx.fillRect(px + 8, y + 8, 1, 4);
    // Head with eyes that look at the hero.
    ctx.fillRect(px + 4, y + 2, 8, 4);
    const lx = Math.max(-1, Math.min(1, Math.round(hero.x - e.x)));
    const ly = Math.max(0, Math.min(1, Math.round(hero.y - e.y)));
    if (hurt) {
      // > < squint while hurt.
      ctx.fillStyle = CREAM;
      ctx.fillRect(px + 5, y + 3, 1, 1);
      ctx.fillRect(px + 6, y + 4, 1, 1);
      ctx.fillRect(px + 10, y + 3, 1, 1);
      ctx.fillRect(px + 9, y + 4, 1, 1);
    } else {
      ctx.fillStyle = CREAM;
      ctx.fillRect(px + 5, y + 3, 2, 2);
      ctx.fillRect(px + 9, y + 3, 2, 2);
      ctx.fillStyle = RED;
      ctx.fillRect(px + 5 + (lx > 0 ? 1 : 0), y + 3 + ly, 1, 1);
      ctx.fillRect(px + 9 + (lx > 0 ? 1 : 0), y + 3 + ly, 1, 1);
    }
    // Antennae that twitch.
    ctx.fillStyle = INK;
    const tw = reduced ? 0 : Math.floor(clock * 4 + e.id) % 2;
    ctx.fillRect(px + 4 - tw, y, 1, 2);
    ctx.fillRect(px + 11 + tw, y, 1, 2);
    if (e.kind === "leak" && !reduced) {
      // A drip falls from the memory leak.
      const d = (clock * 1.5 + e.id * 0.37) % 1;
      ctx.fillStyle = AMBER;
      ctx.fillRect(px + 7, y + 13 + Math.round(d * 4), 1, 1);
    }
  });
}

/** The boss body is 24 x 22 px; its top-left corner is 4 px left of and 6 px above the boss's tile corner. */
const BOSS_W = 24;
const BOSS_H = 22;
/** Tile-centre offset of the point the scene stores for the dying boss (see drawBossRemains). */
const BOSS_CENTRE = T / 2;

/** Health bar: 26 px of fill inside a 28 x 4 frame; it is also the scale of the phase ticks. */
export const BOSS_BAR_WIDTH = 26;

/** Pixels from the bar's fill start to the phase line at `hp` of `maxHp`. */
export function bossBarTickX(hp: number, maxHp: number): number {
  return Math.round((BOSS_BAR_WIDTH * hp) / maxHp);
}

/** How long the wind-up (telegraph, or the re-aim of phase 3) lasts: it sets the lane and squash growth. */
function windUpSeconds(b: Boss): number {
  return b.mode === "reaim" ? BOSS_REAIM_SECONDS : bossTuning(b).telegraphSeconds;
}

const isWindUp = (b: Boss) => b.mode === "telegraph" || b.mode === "reaim";

function drawBossShadow(ctx: Ctx, px: number, py: number) {
  ctx.fillStyle = "rgba(41,45,50,0.4)";
  ctx.fillRect(px + 2, py + BOSS_H, BOSS_W - 4, 3);
  ctx.fillRect(px + 4, py + BOSS_H - 1, BOSS_W - 8, 1);
}

interface BossLook {
  s: { sx: number; sy: number };
  shiver: number;
  fill: string;
  highlight: string;
  eye: string;
  stunned: boolean;
  /** Which way the pupils glance: -1, 0 or 1. */
  lx: number;
  /** Mouth open wide (wind-up and charge). */
  open: boolean;
  glitch: boolean;
}

/** The body pixel art, shared by the living boss and its remains. */
function drawBossBody(ctx: Ctx, px: number, py: number, look: BossLook) {
  const w = BOSS_W;
  const h = BOSS_H;
  const { stunned, lx } = look;
  scaled(ctx, px + w / 2, py + h, look.s.sx, look.s.sy, () => {
    const x = px + look.shiver;
    // Horns
    ctx.fillStyle = INK;
    ctx.fillRect(x + 2, py - 3, 3, 4);
    ctx.fillRect(x + w - 5, py - 3, 3, 4);
    ctx.fillStyle = SAND;
    ctx.fillRect(x + 3, py - 2, 1, 2);
    ctx.fillRect(x + w - 4, py - 2, 1, 2);
    // Body
    ctx.fillStyle = INK;
    ctx.fillRect(x, py + 1, w, h - 1);
    ctx.fillRect(x + 1, py, w - 2, h);
    ctx.fillStyle = look.fill;
    ctx.fillRect(x + 2, py + 2, w - 4, h - 4);
    ctx.fillStyle = look.highlight;
    ctx.fillRect(x + 3, py + 3, w - 10, 2);
    // Glitch slice: a strip of the body jumps sideways now and then.
    if (look.glitch) {
      ctx.fillStyle = INK;
      ctx.fillRect(x + 2 + 3, py + 11, w - 4, 2);
      ctx.fillStyle = AMBER;
      ctx.fillRect(x + 2 + 3, py + 12, 4, 1);
    }
    // Eyes: X while stunned, glaring otherwise.
    ctx.fillStyle = INK;
    if (stunned) {
      for (const ex of [5, 15]) {
        ctx.fillRect(x + ex, py + 7, 4, 1);
        ctx.fillRect(x + ex + 1, py + 6, 2, 3);
      }
    } else {
      ctx.fillRect(x + 4, py + 5, 6, 5);
      ctx.fillRect(x + 14, py + 5, 6, 5);
      ctx.fillStyle = look.eye;
      ctx.fillRect(x + 6 + lx, py + 6, 2, 3);
      ctx.fillRect(x + 16 + lx, py + 6, 2, 3);
      // Angry brows.
      ctx.fillStyle = INK;
      ctx.fillRect(x + 4, py + 4, 3, 1);
      ctx.fillRect(x + 17, py + 4, 3, 1);
    }
    // Jagged "crash" teeth (open wide while charging).
    ctx.fillStyle = INK;
    ctx.fillRect(x + 4, py + 13, w - 8, 3 + (look.open ? 2 : 0));
    ctx.fillStyle = CREAM;
    for (let i = 0; i < 5; i += 1) ctx.fillRect(x + 5 + i * 3, py + 13 + (i % 2), 2, 2);
  });
}

function drawBoss(ctx: Ctx, b: Boss, now: number, clock: number, hero: { x: number; y: number }, reduced: boolean) {
  const px = Math.round(b.x * T) - 4;
  const py = Math.round(b.y * T) - 6;
  const w = BOSS_W;
  const h = BOSS_H;
  const t = now - b.since;
  const hitFlash = now < b.flashUntil;
  const shiftFlash = b.mode === "shift" && shiftFlashOn(t, reduced);
  const flash = hitFlash || shiftFlash;
  const windUp = isWindUp(b);
  const warn = windUp && (reduced || Math.floor(now * TELEGRAPH_FLASHES_PER_SECOND * 2) % 2 === 0);
  const stunned = b.mode === "stun";
  drawBossShadow(ctx, px, py);
  let s = { sx: 1, sy: 1 };
  let shiver = 0;
  if (spawning(b, now)) s = squash("spawn", now - b.bornAt, reduced);
  else if (windUp) {
    s = squash("telegraph", t / windUpSeconds(b), reduced);
    shiver = reduced ? 0 : Math.floor(now * 30) % 2 ? 1 : -1;
  } else if (b.mode === "charge") s = Math.abs(b.dx) >= Math.abs(b.dy) ? { sx: 1.18, sy: 0.86 } : { sx: 0.88, sy: 1.14 };
  else if (b.mode === "shift") s = { sx: 1, sy: 1 };
  else if (now - b.crashAt < 0.25) s = squash("land", now - b.crashAt, reduced);
  else if (now - b.hurtAt < 0.2) s = squash("hit", now - b.hurtAt, reduced);
  else if (!reduced) {
    // Breathing.
    const k = Math.sin(clock * 3) * 0.04;
    s = { sx: 1 - k / 2, sy: 1 + k };
  }
  if (b.mode === "charge" && !reduced) {
    // Speed streaks behind the charge.
    ctx.fillStyle = "rgba(216,72,63,0.45)";
    for (let i = 1; i <= 3; i += 1) ctx.fillRect(Math.round(px - b.dx * i * 6), Math.round(py + 6 - b.dy * i * 6), w, h - 10);
  }
  drawBossBody(ctx, px, py, {
    s,
    shiver,
    fill: flash ? CREAM : warn || b.mode === "charge" ? RED : stunned ? SAND : TERRACOTTA,
    highlight: flash ? CREAM : "rgba(244,235,216,0.25)",
    eye: warn || b.mode === "charge" ? AMBER : CREAM,
    stunned,
    lx: Math.max(-1, Math.min(1, Math.round(hero.x - b.x))),
    open: b.mode === "charge" || windUp,
    glitch: !reduced && !flash && b.mode !== "shift" && Math.floor(clock * 2.5 + b.id) % 5 === 0,
  });
  if (stunned && !reduced) {
    ctx.fillStyle = AMBER;
    const a = clock * 4;
    for (let i = 0; i < 3; i += 1) {
      const sx = px + w / 2 + Math.cos(a + (i * Math.PI * 2) / 3) * 11;
      const sy = py - 6 + Math.sin(a + (i * Math.PI * 2) / 3) * 2;
      ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
      ctx.fillRect(Math.round(sx) - 1, Math.round(sy) + 0, 1, 1);
    }
  }
}

/**
 * The boss's remains during its death sequence: the standing body facing
 * `d.face`, trembling by the pose's dx and fading out. No labels, bar, stars
 * or "!". `now` is the scene clock, the same one as `d.at`.
 *
 * Coordinate contract: `d.x`, `d.y` are the boss's tile centre in world px,
 * i.e. `boss.x * TOWN_TILE + TOWN_TILE / 2` and `boss.y * TOWN_TILE + TOWN_TILE / 2`,
 * read from the boss right before it dies (the same point the underlay uses for
 * the lane and the death blasts use for their offsets).
 */
export function drawBossRemains(ctx: Ctx, d: NonNullable<FxState["bossDeath"]>, now: number, reduced: boolean): void {
  const pose = bossDeathPose(now - d.at, reduced);
  if (pose.alpha <= 0) return;
  const px = Math.round(d.x - BOSS_CENTRE) - 4 + pose.dx;
  const py = Math.round(d.y - BOSS_CENTRE) - 6;
  ctx.save();
  ctx.globalAlpha = pose.alpha;
  drawBossShadow(ctx, px, py);
  drawBossBody(ctx, px, py, {
    s: { sx: 1, sy: 1 },
    shiver: 0,
    fill: TERRACOTTA,
    highlight: "rgba(244,235,216,0.25)",
    eye: CREAM,
    stunned: false,
    lx: d.face,
    open: false,
    glitch: false,
  });
  ctx.restore();
}

/** World y of the remains' bottom edge for depth sorting: the same as `base` of the living boss in `enemyDrawables`. */
export function bossRemainsBase(d: NonNullable<FxState["bossDeath"]>): number {
  return d.y - BOSS_CENTRE + T;
}

/** Enemies as depth-sorted drawables (the base is the feet's world y). */
export function enemyDrawables(
  ctx: Ctx,
  w: QuestWorld,
  now: number,
  clock: number,
  hero: { x: number; y: number },
  reduced: boolean,
): SceneDrawable[] {
  const out: SceneDrawable[] = [];
  for (const e of w.bugs) {
    out.push({
      base: e.y * T + T - 1,
      x0: e.x * T - 4,
      y0: e.y * T - 4,
      x1: e.x * T + T + 4,
      y1: e.y * T + T + 2,
      draw: () => drawBug(ctx, e, now, clock, hero, reduced),
    });
  }
  const b = w.boss;
  if (b) {
    out.push({
      base: b.y * T + T,
      x0: b.x * T - 16,
      y0: b.y * T - 16,
      x1: b.x * T + T + 16,
      y1: b.y * T + T + 4,
      draw: () => drawBoss(ctx, b, now, clock, hero, reduced),
    });
  }
  return out;
}

/**
 * Under everyone: the boss's danger lane while it winds up (flashing with
 * the telegraph, at most 2.5 times a second; steady with reduced motion),
 * and a glitch ring where an enemy is rising out of the ground.
 */
export function drawQuestUnderlay(ctx: Ctx, w: QuestWorld, now: number, hero: { x: number; y: number }, reduced: boolean): void {
  const b = w.boss;
  if (b && isWindUp(b) && w.phase === "wave2") {
    const lane = chargeLane(b, hero);
    const on = reduced || Math.floor(now * TELEGRAPH_FLASHES_PER_SECOND * 2) % 2 === 0;
    const k = Math.min(1, (now - b.since) / windUpSeconds(b));
    const cx = b.x * T + T / 2;
    const cy = b.y * T + T / 2 + 2;
    ctx.save();
    ctx.globalAlpha = on ? 0.42 : 0.22;
    ctx.fillStyle = RED;
    // The lane fills from the boss outward as the wind-up runs.
    const len = lane.len * T * (reduced ? 1 : 0.35 + 0.65 * k);
    for (let d = 0; d < len; d += 2) {
      const x = cx + lane.dx * d;
      const y = cy + lane.dy * d;
      ctx.fillRect(Math.round(x - 7), Math.round(y - 5), 14, 10);
    }
    ctx.globalAlpha = on ? 0.9 : 0.5;
    ctx.fillStyle = CREAM;
    // Chevrons pointing where it will run.
    for (let d = 12; d < len - 4; d += 16) {
      const x = Math.round(cx + lane.dx * d);
      const y = Math.round(cy + lane.dy * d);
      ctx.fillRect(x - 1, y - 1, 3, 3);
    }
    ctx.restore();
  }
  for (const e of [...w.bugs, ...(b ? [b] : [])]) {
    if (!spawning(e, now)) continue;
    const t = (now - e.bornAt) / SPAWN_IN_SECONDS;
    const cx = Math.round(e.x * T + T / 2);
    const cy = Math.round(e.y * T + T - 2);
    const r = Math.round((e.kind === "boss" ? 14 : 8) * (reduced ? 1 : 0.4 + 0.6 * t));
    ctx.fillStyle = INK;
    ctx.fillRect(cx - r, cy - 1, r * 2, 3);
    ctx.fillStyle = e.kind === "boss" ? RED : AMBER;
    // The crack's zigzag crawls while it opens; with reduced motion it holds still.
    const crawl = reduced ? 0 : Math.floor(t * 8);
    for (let i = -r; i < r; i += 3) ctx.fillRect(cx + i, cy + ((i + crawl) % 2 ? -1 : 1), 2, 1);
  }
}

/**
 * Over the night tint: the enemies' name labels, the boss's health bar and
 * "!" while it winds up, the win burst and the floating hit words.
 */
export function drawQuestOverlay(ctx: Ctx, w: QuestWorld, now: number, reduced: boolean, font: string | null): void {
  ctx.save();
  for (const e of w.bugs) {
    const px = Math.round(e.x * T);
    const py = Math.round(e.y * T);
    const text = e.kind === "404" ? "404" : e.kind === "leak" ? "MEM" : "undef";
    nameTag(ctx, text, px + 8, py - 6, 8, font);
    if (e.kind === "leak" && e.hp < e.maxHp) {
      ctx.fillStyle = INK;
      ctx.fillRect(px + 3, py + 15, 10, 2);
      ctx.fillStyle = AMBER;
      ctx.fillRect(px + 3, py + 15, Math.max(1, Math.round((10 * e.hp) / e.maxHp)), 2);
    }
  }
  const b = w.boss;
  if (b) {
    const px = Math.round(b.x * T) - 4;
    const py = Math.round(b.y * T) - 6;
    nameTag(ctx, "ERROR", px + 12, py - 14, 8, font);
    // Health bar: its width says how much is left (never colour alone).
    ctx.fillStyle = INK;
    ctx.fillRect(px - 2, py - 8, 28, 4);
    ctx.fillStyle = b.mode === "shift" && !reduced && shiftFlashOn(now - b.since, reduced) ? CREAM : RED;
    ctx.fillRect(px - 1, py - 7, Math.max(0, bossBarTickX(b.hp, b.maxHp)), 2);
    // Two thin ticks mark where the next phase begins.
    ctx.fillStyle = INK;
    for (const line of phaseLines(b.maxHp)) ctx.fillRect(px - 1 + bossBarTickX(line, b.maxHp), py - 7, 1, 2);
    if (isWindUp(b)) {
      // A "!" over its head while it winds up (steady; the body does the flashing).
      ctx.fillStyle = INK;
      ctx.fillRect(px + 10, py - 24, 5, 9);
      ctx.fillStyle = AMBER;
      ctx.fillRect(px + 11, py - 23, 3, 4);
      ctx.fillRect(px + 11, py - 18, 3, 2);
    }
  }
  const bu = w.burst;
  if (bu && now - bu.born < BURST_SECONDS) {
    // Pixel burst: squares fly outward and fall; with reduced motion a few stay still, then vanish.
    const age = (now - bu.born) / BURST_SECONDS;
    const n = reduced ? BURST_PIXELS.reduced : BURST_PIXELS.full;
    const cx = Math.round(bu.x * T) + 8;
    const cy = Math.round(bu.y * T) + 6;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const r = reduced ? 10 : 4 + age * (18 + (i % 3) * 10);
      const fall = reduced ? 0 : age * age * 14;
      ctx.fillStyle = [AMBER, CREAM, TERRACOTTA, GREEN][i % 4];
      const size = i % 2 === 0 ? 3 : 2;
      ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r + fall), size, size);
    }
  }
  for (const p of w.popups) {
    const age = (now - p.born) / (p.seconds ?? POPUP_SECONDS);
    ctx.globalAlpha = age > 0.66 ? Math.max(0, (1 - age) / 0.34) : 1;
    if (p.gold) {
      const rise = reduced ? 0 : Math.round(Math.min(1, age * 1.4) * 14);
      const size = reduced ? 9 : age < 0.12 ? 12 - (age / 0.12) * 3 : 9;
      label(ctx, p.text, Math.round(p.x * T) + 8, Math.round(p.y * T) - 16 - rise, Math.round(size), font, "#F2C14E", true);
    } else {
      const rise = reduced ? 6 : Math.round(Math.min(1, age * 1.6) * 12);
      // Pops in large, settles, fades in its last third.
      const size = reduced ? 6 : age < 0.12 ? 9 - (age / 0.12) * 3 : 6;
      label(ctx, p.text, Math.round(p.x * T) + 8, Math.round(p.y * T) - 8 - rise, Math.round(size), font, AMBER);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/**
 * Small arrows at the screen edge toward enemies that are off screen, so a
 * whole-town fight never hides a bug. Shapes only (no text); steady.
 */
export function drawEdgeArrows(ctx: Ctx, w: QuestWorld, view: { x: number; y: number; w: number; h: number }): void {
  const list: Enemy[] = w.boss ? [...w.bugs, w.boss] : [...w.bugs];
  const m = 7;
  for (const e of list) {
    const ex = e.x * T + T / 2;
    const ey = e.y * T + T / 2;
    if (ex >= view.x && ex <= view.x + view.w && ey >= view.y && ey <= view.y + view.h) continue;
    const cx = view.x + view.w / 2;
    const cy = view.y + view.h / 2;
    const dx = ex - cx;
    const dy = ey - cy;
    const k = Math.min((view.w / 2 - m) / Math.max(1e-6, Math.abs(dx)), (view.h / 2 - m) / Math.max(1e-6, Math.abs(dy)));
    const ax = Math.round(cx + dx * k);
    const ay = Math.round(cy + dy * k);
    const a = Math.atan2(dy, dx);
    const tip = (r: number, da: number) => [ax + Math.cos(a + da) * r, ay + Math.sin(a + da) * r] as const;
    const boss = e.kind === "boss";
    ctx.fillStyle = INK;
    ctx.beginPath();
    const p0 = tip(6, 0);
    const p1 = tip(5, 2.4);
    const p2 = tip(5, -2.4);
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = boss ? RED : AMBER;
    ctx.beginPath();
    const q0 = tip(4, 0);
    const q1 = tip(3, 2.4);
    const q2 = tip(3, -2.4);
    ctx.moveTo(q0[0], q0[1]);
    ctx.lineTo(q1[0], q1[1]);
    ctx.lineTo(q2[0], q2[1]);
    ctx.closePath();
    ctx.fill();
  }
}
