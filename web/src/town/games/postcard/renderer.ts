/**
 * The postcard game's picture: the real town through a viewfinder, the desk
 * where the three photos dry, the card, and the postmark swinging over it.
 * Photos and the card are kept on canvases of their own.
 */
import { HERO_CHOICES, JAI_SPRITE } from "../../townCast.ts";
import { tintFor } from "../../townLogic.ts";
import { TOWN_COLS, TOWN_ROWS, TOWN_TILE } from "../../townMap.ts";
import { createSnow, drawTownScene, prerenderGround, stepSnow, type Flake, type SpriteActor } from "../../townRenderer.ts";
import type { TownArt } from "../../townArt.ts";
import { BRASS, CREAM, DARK_OAK, OAK, OUTLINE, PINE, box, rect, sparkle, steppedEllipse, type Ctx } from "../kitArt.ts";
import { clamp, ease, mulberry32 } from "../kit.ts";
import { digits } from "../pixelDigits.ts";
import { paintCard, paintMark, type CardFonts, type CardWords } from "./card.ts";
import {
  CARD,
  FIRST,
  MARK_BEST_X,
  MARK_R,
  MARK_Y,
  SLAM_SECONDS,
  STAMPS,
  STAMP_BOX,
  TELL_SECONDS,
  bestShot,
  canShoot,
  framed,
  guidedCard,
  markSwings,
  markX,
  type PostcardState,
  type Shot,
} from "./logic.ts";
import { FRAME, HOT_POINTS, WIND_SECONDS, letterAt, poseCol, spotOf, type Scene } from "./scene.ts";

const T = TOWN_TILE;
export const PHOTO = { w: FRAME.w * T, h: FRAME.h * T } as const;
/** The smallest stage; bigger ones show more of the town and the desk. */
export const CORE = { w: 184, h: 140 } as const;

interface Size {
  w: number;
  h: number;
}

/** Which part of the town the stage shows, and where the camera's frame is on it. */
export function lookAt(scene: Pick<Scene, "spot">, stage: Size) {
  const spot = spotOf(scene);
  const fx = spot.x * T;
  const fy = spot.y * T;
  const x = clamp(Math.round(fx - (stage.w - PHOTO.w) / 2), 0, TOWN_COLS * T - stage.w);
  const y = clamp(Math.round(fy - (stage.h - PHOTO.h) / 2), 0, TOWN_ROWS * T - stage.h);
  return { view: { x, y, w: stage.w, h: stage.h }, frame: { x: fx - x, y: fy - y } };
}

/** What Jai can point at. */
export type CardTarget = "frame" | "stamp";
export function targetRect(target: CardTarget, scene: Pick<Scene, "spot">, stage: Size) {
  if (target === "frame") return { ...lookAt(scene, stage).frame, ...PHOTO };
  const { x, y, w } = cardBox(stage);
  const k = w / CARD.w;
  return { x: x + STAMP_BOX.x * k, y: y + STAMP_BOX.y * k, w: STAMP_BOX.w * k, h: STAMP_BOX.h * k };
}

/** Where the whole card lies on the desk. */
function cardBox(stage: Size) {
  const w = stage.w > 300 ? 204 : 178;
  const h = Math.round((w * 2) / 3);
  return { x: Math.round((stage.w - w) / 2), y: Math.round((stage.h - h) / 2), w, h };
}

/** Where the photos lie on the desk: the chosen one large, all three below it. */
export function deskLayout(stage: Size) {
  const tall = stage.h > 180;
  const big = tall ? { w: 168, h: 112 } : { w: 138, h: 92 };
  const small = tall ? { w: 54, h: 36 } : { w: 48, h: 32 };
  const x = Math.round((stage.w - big.w) / 2);
  const y = tall ? 14 : 5;
  const gap = tall ? 7 : 10;
  const left = Math.round((stage.w - small.w * 3 - gap * 2) / 2);
  const top = y + big.h + (tall ? 26 : 9);
  return { big: { x, y, ...big }, thumbs: [0, 1, 2].map((i) => ({ x: left + i * (small.w + gap), y: top, ...small })) };
}

export interface PostcardFx {
  art: TownArt;
  heroIndex: number;
  fonts: CardFonts;
  words: CardWords;
  golden: boolean;
  /** The album is full: a golden edge. */
  gilded: boolean;
  /** Seconds since the result came up. */
  sinceResult: number;
}

function newCanvas(w: number, h: number): CanvasRenderingContext2D | null {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d", { willReadFrequently: true });
}

export interface PostcardPainter {
  draw: (ctx: Ctx, stage: Size, s: PostcardState, clock: number, reduced: boolean, fx: PostcardFx) => void;
  /** Takes the photo with this number from the scene as it is now. */
  snap: (id: number, scene: Scene, clock: number, reduced: boolean, fx: PostcardFx) => void;
  /** The finished card, for saving. */
  card: () => HTMLCanvasElement | null;
  forget: () => void;
}

export function createPainter(): PostcardPainter {
  const grounds = new Map<string, HTMLCanvasElement>();
  const photos = new Map<number, HTMLCanvasElement>();
  const snow: Flake[] = createSnow(46, 400, 208, mulberry32(7));
  let snowClock = 0;
  let card: { key: string; ctx: CanvasRenderingContext2D } | null = null;

  const townScene = (ctx: Ctx, scene: Scene, view: Size & { x: number; y: number }, clock: number, reduced: boolean, fx: PostcardFx) => {
    let ground = grounds.get(scene.season);
    if (!ground) {
      ground = prerenderGround(fx.art, scene.season);
      grounds.set(scene.season, ground);
    }
    const { hero, jai } = scene;
    const actors: SpriteActor[] = [
      {
        x: hero.x * T,
        y: hero.y * T,
        facing: hero.facing,
        moving: Math.hypot(hero.vx, hero.vy) > 0.05,
        walkClock: hero.walkClock,
        sprite: (HERO_CHOICES[fx.heroIndex] ?? HERO_CHOICES[0]).sprite,
        poseCol: poseCol(scene),
      },
      ...scene.cats.map(({ x, y, facing, moving, walkClock, coat, hop }) => ({
        x: x * T,
        y: y * T,
        facing,
        moving,
        walkClock,
        sprite: { kind: "cat", coat } as const,
        lift: hop > 0 ? Math.round(Math.sin((hop / 0.3) * Math.PI) * 6) : 0,
      })),
    ];
    if (jai.act !== null) {
      // Popping up behind the hero he bounces twice, then holds his smile.
      const bounce = jai.phase === "pose" && jai.t < 0.5 && !reduced ? Math.round(Math.abs(Math.sin(jai.t * 12)) * 4) : 0;
      actors.push({ x: jai.x * T, y: jai.y * T, facing: jai.facing, moving: jai.moving, walkClock: jai.walkClock, sprite: JAI_SPRITE, lift: bounce });
    }
    const dust =
      jai.act === "dash"
        ? [0.35, 0.8, 1.3].map((back, i) => ({
            kind: "dust" as const,
            x: (jai.x + 0.5 + (jai.facing === "left" ? back : jai.facing === "right" ? -back : 0)) * T,
            y: (jai.y + 0.95) * T,
            dir: jai.facing,
            age: 0.15 + i * 0.3,
          }))
        : [];
    ctx.save();
    ctx.translate(-view.x, -view.y);
    drawTownScene(ctx, {
      art: fx.art,
      ground,
      season: scene.season,
      tint: tintFor(scene.time),
      clock,
      reduced,
      actors,
      shots: dust,
      snow: scene.season === "winter" ? snow : [],
      view,
      labelFont: null,
      labelUnit: 1,
      overlay: () => {
        if (scene.wind !== null) drawGust(ctx, scene, scene.wind, reduced);
        if (scene.letter) drawLetter(ctx, scene, clock, reduced);
      },
    });
    ctx.restore();
  };

  /** Petals, leaves or snow racing through the frame. */
  const drawGust = (ctx: Ctx, scene: Scene, t: number, reduced: boolean) => {
    const { x, y } = spotOf(scene);
    const colors = {
      winter: ["#ffffff", "#e4f0fa"],
      spring: ["#f6b8c8", "#ffe0e8"],
      summer: ["#a8d070", "#e8f0a0"],
      autumn: ["#e08a3c", "#c8542c"],
    }[scene.season];
    const strength = clamp(Math.min(t / 0.5, (WIND_SECONDS - t) / 0.5), 0, 1);
    for (let i = 0; i < 70 * strength; i += 1) {
      const pace = 90 + (i % 7) * 16;
      const across = (((i * 53) % 230) + (reduced ? 0 : t * pace)) % 230;
      const px = Math.round(x * T - 30 + across);
      const py = Math.round(y * T + ((i * 37) % 112) + Math.sin(across * 0.05 + i) * 7);
      rect(ctx, OUTLINE, px, py + 1, 3, 1);
      rect(ctx, colors[i % 2], px, py, i % 3 ? 3 : 2, i % 3 ? 1 : 2);
      if (i % 4 === 0) rect(ctx, colors[1], px - 6, py, 4, 1);
    }
  };

  /** A letter that delivers itself. */
  const drawLetter = (ctx: Ctx, scene: Scene, clock: number, reduced: boolean) => {
    if (!scene.letter) return;
    const at = letterAt(scene.letter);
    const x = Math.round(at.x * T);
    const y = Math.round(at.y * T);
    const up = reduced ? 1 : Math.floor(clock * 9) % 2;
    rect(ctx, "rgba(28,18,34,0.28)", x + 1, y + 26, 13, 2);
    for (const side of [-1, 1]) {
      const wx = side < 0 ? x - 6 : x + 14;
      const wy = up ? y - 5 : y + 3;
      box(ctx, ["#fffdf6", "#ffffff", "#cfe0ee"], wx, wy, 7, 6);
      box(ctx, ["#fffdf6", "#ffffff", "#cfe0ee"], wx + side * 3, up ? wy - 3 : wy + 3, 5, 5);
    }
    box(ctx, CREAM, x, y, 15, 11);
    for (let i = 0; i < 6; i += 1) {
      rect(ctx, "#cdbd9d", x + 1 + i, y + 1 + i, 1, 1);
      rect(ctx, "#cdbd9d", x + 13 - i, y + 1 + i, 1, 1);
    }
    rect(ctx, "#b04a3e", x + 6, y + 5, 3, 3);
    for (let i = 1; i < 4; i += 1) sparkle(ctx, "#fff4c8", x + 7 - scene.letter.dir * (10 + i * 8), y + 5 + ((i * 5) % 7));
  };

  // ------------------------------------------------------------------ shooting

  const drawShoot = (ctx: Ctx, stage: Size, s: PostcardState, clock: number, reduced: boolean, fx: PostcardFx) => {
    const { view, frame } = lookAt(s.scene, stage);
    if (!reduced) stepSnow(snow, clamp(clock - snowClock, 0, 0.05), 400, 208, clock);
    snowClock = clock;
    townScene(ctx, s.scene, view, clock, reduced, fx);
    const { x, y } = frame;
    const right = x + PHOTO.w;
    const bottom = y + PHOTO.h;
    // Outside the frame the town is dim: who is about to walk in shows there.
    const shade = "rgba(20,12,24,0.58)";
    rect(ctx, shade, 0, 0, stage.w, y);
    rect(ctx, shade, 0, bottom, stage.w, stage.h - bottom);
    rect(ctx, shade, 0, y, x, PHOTO.h);
    rect(ctx, shade, right, y, stage.w - right, PHOTO.h);
    const { points, peak } = framed(s);
    // Gold says "now"; while the last photo is still being told, nothing does.
    const hot = canShoot(s) && (guidedCard(s) || (points >= HOT_POINTS && s.sinceShot >= TELL_SECONDS));
    const color = hot ? BRASS[1] : "#fff8ea";
    const grow = hot && !reduced && Math.floor(clock * 8) % 2 ? 1 : 0;
    for (const [cx, sx] of [[x - grow, 1], [right + grow, -1]]) {
      for (const [cy, sy] of [[y - grow, 1], [bottom + grow, -1]]) {
        rect(ctx, OUTLINE, sx > 0 ? cx - 1 : cx - 14, sy > 0 ? cy - 1 : cy - 3, 15, 4);
        rect(ctx, OUTLINE, sx > 0 ? cx - 1 : cx - 3, sy > 0 ? cy - 1 : cy - 14, 4, 15);
        rect(ctx, color, sx > 0 ? cx : cx - 13, sy > 0 ? cy : cy - 2, 13, 2);
        rect(ctx, color, sx > 0 ? cx : cx - 2, sy > 0 ? cy : cy - 13, 2, 13);
      }
    }
    if (hot && s.level >= FIRST.album) {
      // What this instant is worth, on a small brass plate.
      const label = `+${points}`;
      const w = label.length * 8 + 4 + (peak ? 10 : 0);
      box(ctx, peak ? BRASS : DARK_OAK, right - w - 6, y + 5, w, 16);
      digits(ctx, peak ? OUTLINE : BRASS[1], label, right - w / 2 - 6 - (peak ? 5 : 0), y + 8, 2);
      if (peak) sparkle(ctx, "#fff8ea", right - 14, y + 12);
    }
    drawArrival(ctx, s.scene, view, frame, clock, reduced);
    if (!reduced && s.sinceShot < 0.12) rect(ctx, `rgba(255,255,255,${0.85 - s.sinceShot * 6})`, x, y, PHOTO.w, PHOTO.h);
    drawDrying(ctx, stage, s, frame, reduced);
  };

  /** A "!" at the edge of the frame where someone is on the way in. */
  const drawArrival = (ctx: Ctx, scene: Scene, view: { x: number; y: number }, frame: { x: number; y: number }, clock: number, reduced: boolean) => {
    const coming = [
      ...(scene.jai.act !== null && scene.jai.phase === "go" ? [scene.jai] : []),
      ...(scene.letter ? [letterAt(scene.letter)] : []),
      ...scene.cats.filter((c) => c.mode === "chase" || (scene.first && c.mode === "visit")),
    ];
    for (const who of coming) {
      const sx = who.x * T - view.x + 8;
      const sy = who.y * T - view.y;
      const off = sx < frame.x ? -1 : sx > frame.x + PHOTO.w ? 1 : 0;
      if (off === 0) continue;
      const bx = off < 0 ? frame.x + 4 : frame.x + PHOTO.w - 13;
      const by = clamp(Math.round(sy) - 4, frame.y + 16, frame.y + PHOTO.h - 32) + (reduced ? 0 : Math.floor(clock * 6) % 2);
      box(ctx, BRASS, bx, by, 9, 14);
      rect(ctx, OUTLINE, bx + 4, by + 3, 2, 5);
      rect(ctx, OUTLINE, bx + 4, by + 10, 2, 2);
    }
  };

  /** Photos already taken, small beside or below the frame and never over it; the newest falls into place. */
  const drawDrying = (ctx: Ctx, stage: Size, s: PostcardState, frame: { x: number; y: number }, reduced: boolean) => {
    const side = frame.x >= 42 ? frame.x - 40 : stage.w - frame.x - PHOTO.w >= 42 ? frame.x + PHOTO.w + 7 : null;
    const below = stage.h - frame.y - PHOTO.h >= 30;
    s.shots.forEach((shot, i) => {
      const image = photos.get(shot.id);
      if (!image) return;
      const last = i === s.shots.length - 1;
      const t = last && !reduced ? ease(clamp((s.sinceShot - 0.1) / 0.35, 0, 1)) : 1;
      // No room at all: the photo is shown for a moment, then put away.
      if (side === null && !below && (!last || s.sinceShot > 0.9)) return;
      const home =
        side !== null
          ? { x: side, y: frame.y + 4 + i * 30, w: 33 }
          : { x: frame.x + 3 + i * 37, y: frame.y + PHOTO.h + (below ? 5 : -26), w: 33 };
      const w = Math.round(84 + (home.w - 84) * t);
      const h = Math.round((w * 2) / 3);
      const x = Math.round(frame.x + 42 + (home.x - frame.x - 42) * t);
      const y = Math.round(frame.y + 28 + (home.y - frame.y - 28) * t);
      rect(ctx, OUTLINE, x - 3, y - 3, w + 6, h + 6);
      rect(ctx, shot.points >= HOT_POINTS ? BRASS[1] : "#fffdf6", x - 2, y - 2, w + 4, h + 4);
      ctx.drawImage(image, x, y, w, h);
    });
  };

  // -------------------------------------------------------------------- the desk

  const desk = (ctx: Ctx, stage: Size) => {
    rect(ctx, OAK[0], 0, 0, stage.w, stage.h);
    for (let y = 0; y < stage.h; y += 18) {
      rect(ctx, OAK[2], 0, y, stage.w, 1);
      rect(ctx, "#9a6a48", 0, y + 1, stage.w, 1);
      for (let x = (y * 7) % 60; x < stage.w; x += 74) rect(ctx, OAK[2], x, y, 1, 18);
      for (let x = (y * 13) % 41; x < stage.w; x += 53) rect(ctx, "#84563a", x, y + 7 + ((x * 3) % 6), 16, 1);
    }
    if (stage.w > 300) {
      // Ink pad, a tin of pens and a pile of letters beside the work.
      const l = Math.round(stage.w / 2 - 150);
      box(ctx, ["#33567e", "#5a82ae", "#1f3550"], l, 88, 34, 24);
      box(ctx, ["#1f2c48", "#2f3f66", "#141c30"], l + 4, 92, 26, 16);
      for (const [i, c] of ["#b04a3e", "#758c69", "#d99b59"].entries()) box(ctx, [c, c, OUTLINE], l + 4 + i * 8, 20 + i * 4, 5, 26);
      box(ctx, ["#8a8194", "#c4bccc", "#5b5264"], l, 38, 32, 30);
      const r = Math.round(stage.w / 2 + 116);
      for (let i = 0; i < 4; i += 1) box(ctx, i % 2 ? CREAM : ["#fffdf6", "#ffffff", "#ddd2bf"], r + ((i * 5) % 7), 70 - i * 8, 40, 26);
      rect(ctx, "#b04a3e", r + 20, 52, 5, 5);
      box(ctx, DARK_OAK, r + 4, 106, 34, 20);
      box(ctx, PINE, r + 8, 110, 26, 5);
    }
  };

  const drawPick = (ctx: Ctx, stage: Size, s: PostcardState, clock: number, reduced: boolean) => {
    desk(ctx, stage);
    const { big, thumbs } = deskLayout(stage);
    const best = bestShot(s.shots);
    const print = (shot: Shot, at: { x: number; y: number; w: number; h: number }, border: number, chosen: boolean) => {
      const image = photos.get(shot.id);
      rect(ctx, "rgba(28,18,34,0.35)", at.x - border + 2, at.y - border + 3, at.w + border * 2, at.h + border * 2);
      if (chosen) rect(ctx, BRASS[1], at.x - border - 2, at.y - border - 2, at.w + border * 2 + 4, at.h + border * 2 + 4);
      rect(ctx, "#fffdf6", at.x - border, at.y - border, at.w + border * 2, at.h + border * 2);
      if (image) ctx.drawImage(image, at.x, at.y, at.w, at.h);
    };
    const chosen = s.shots[s.pick];
    if (chosen) print(chosen, big, 4, false);
    s.shots.forEach((shot, i) => {
      print(shot, thumbs[i], 2, i === s.pick);
      if (i === best && s.level >= FIRST.album) sparkle(ctx, reduced || Math.floor(clock * 3) % 3 ? BRASS[1] : "#fffdf6", thumbs[i].x + thumbs[i].w - 2, thumbs[i].y);
    });
  };

  // -------------------------------------------------------------------- the card

  /** The card without its postmarks, painted again only when something on it changes. */
  const plainCard = (s: PostcardState, fx: PostcardFx): HTMLCanvasElement | null => {
    card ??= ((ctx) => (ctx ? { key: "", ctx } : null))(newCanvas(CARD.w, CARD.h));
    const shot = s.shots[s.pick];
    const photo = (shot && photos.get(shot.id)) ?? null;
    if (!card) return null;
    const room = s.step === "hello" || s.step === "write" ? null : STAMPS[s.stamp];
    const { words, golden, gilded, fonts, art } = fx;
    const key = JSON.stringify([shot, room, golden, gilded, words, s.mark, fonts]);
    if (card.key !== key) {
      paintCard(card.ctx, photo, room, golden, gilded, words, art, fonts);
      if (s.mark) paintMark(card.ctx, s.mark, words, fonts);
      card.key = key;
    }
    return card.ctx.canvas;
  };

  const smooth = (ctx: Ctx, image: CanvasImageSource, x: number, y: number, w: number, h: number) => {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, x, y, w, h);
    ctx.imageSmoothingEnabled = false;
  };

  const drawCard = (ctx: Ctx, stage: Size, s: PostcardState, clock: number, reduced: boolean, fx: PostcardFx) => {
    desk(ctx, stage);
    const image = plainCard(s, fx);
    const { x, y: top, w, h } = cardBox(stage);
    const drop = s.step === "result" && !reduced ? Math.round((1 - ease(fx.sinceResult / 0.35)) * 10) : 0;
    const y = top - drop;
    rect(ctx, "rgba(28,18,34,0.35)", x + 3, y + 4 + drop, w, h);
    if (image) smooth(ctx, image, x, y, w, h);
    const mark = s.step === "result" ? s.mark : null;
    if (!mark) return;
    const at = { x: x + (mark.x / CARD.w) * w, y: y + (MARK_Y / CARD.h) * h };
    const count = mark.grade === "perfect" ? 12 : 6;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      // Never over the words below the stamp.
      if (Math.sin(a) > 0.6) continue;
      const out = reduced ? 24 : 18 + 10 * ease(fx.sinceResult / 0.6);
      if (reduced || Math.floor(clock * 4 + i) % 3 !== 0) sparkle(ctx, i % 2 ? BRASS[1] : "#fffdf6", Math.round(at.x + Math.cos(a) * out), Math.round(at.y + Math.sin(a) * out));
    }
  };

  const drawMark = (ctx: Ctx, stage: Size, s: PostcardState, clock: number, reduced: boolean, fx: PostcardFx) => {
    const down = s.slam !== null;
    // Stage pixels per card pixel, close enough to judge the edge.
    const k = 0.29;
    const jolt = down && !reduced && s.slam !== null && s.slam > 0.06 && s.slam < 0.24 ? (Math.floor(s.slam * 50) % 2 ? 2 : -2) : 0;
    ctx.save();
    ctx.translate(0, jolt);
    desk(ctx, stage);
    const image = plainCard(down && (s.slam ?? 0) < 0.06 ? { ...s, mark: null } : s, fx);
    const ox = Math.round(stage.w / 2 - 915 * k);
    const oy = Math.round(stage.h * 0.62 - MARK_Y * k);
    rect(ctx, "rgba(28,18,34,0.35)", ox + 4, oy + 5, CARD.w * k, CARD.h * k);
    if (image) smooth(ctx, image, ox, oy, CARD.w * k, CARD.h * k);
    // The stamper and the ring where it would land.
    const at = s.mark?.x ?? markX(s);
    const x = Math.round(ox + at * k);
    const y = Math.round(oy + MARK_Y * k);
    const r = Math.round(MARK_R * k);
    const t = s.slam ?? 0;
    // Where it should land: the same green as every other "now".
    if (!down && markSwings(s)) {
      const bx = Math.round(ox + MARK_BEST_X * k);
      for (let i = 0; i < 40; i += 1) {
        const a = (i / 40) * Math.PI * 2;
        for (const [color, grow] of [["#fff8ea", 2], ["#5c7a52", 0]] as const) rect(ctx, color, Math.round(bx + Math.cos(a) * r) - 1 - grow / 2, Math.round(y + Math.sin(a) * r) - 1 - grow / 2, 2 + grow, 2 + grow);
      }
    }
    const lift = !down ? 24 : t < 0.06 ? Math.round(24 * (1 - t / 0.06)) : t < 0.3 ? 0 : Math.round(24 * ease((t - 0.3) / (SLAM_SECONDS - 0.3)));
    if (lift > 0) {
      for (let i = 0; i < 28; i += 1) {
        if (i % 2 && !down) continue;
        const a = (i / 28) * Math.PI * 2;
        rect(ctx, "#b04a3e", Math.round(x + Math.cos(a) * r) - 1, Math.round(y + Math.sin(a) * r) - 1, 2, 2);
      }
      rect(ctx, "#b04a3e", x - 1, y - 4, 2, 9);
      rect(ctx, "#b04a3e", x - 4, y - 1, 9, 2);
    }
    if (!down || t < 0.3) drawStamper(ctx, x, y - lift, r, !down);
    if (down && t >= 0.06 && t < 0.3 && !reduced) {
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        const out = r + (t - 0.06) * 70;
        rect(ctx, "#e8dcc4", Math.round(x + Math.cos(a) * out), Math.round(y + Math.sin(a) * out * 0.7), 3, 3);
      }
    }
    if (down && t >= 0.3) drawStamper(ctx, x, y - lift - 8, r, true);
    ctx.restore();
  };

  /** A wooden hand stamp seen from the front; see-through while it aims. */
  const drawStamper = (ctx: Ctx, x: number, y: number, r: number, aiming: boolean) => {
    const before = ctx.globalAlpha;
    ctx.globalAlpha = aiming ? 0.72 : 1;
    steppedEllipse(ctx, OUTLINE, x, y - 12, 9, 9);
    steppedEllipse(ctx, "#b04a3e", x, y - 12, 8, 8);
    rect(ctx, "#d9786a", x - 4, y - 18, 4, 3);
    box(ctx, OAK, x - 4, y - 6, 9, 18);
    box(ctx, DARK_OAK, x - Math.round(r * 0.72), y + 11, Math.round(r * 1.44), 8);
    ctx.globalAlpha = before;
  };

  return {
    snap: (id, scene, clock, reduced, fx) => {
      const ctx = newCanvas(PHOTO.w, PHOTO.h);
      if (!ctx) return;
      const { x, y } = spotOf(scene);
      townScene(ctx, scene, { x: x * T, y: y * T, w: PHOTO.w, h: PHOTO.h }, clock, reduced, fx);
      photos.set(id, ctx.canvas);
    },
    card: () => card?.ctx.canvas ?? null,
    forget: () => photos.clear(),
    draw: (ctx, stage, s, clock, reduced, fx) => {
      if (s.step === "shoot") drawShoot(ctx, stage, s, clock, reduced, fx);
      else if (s.step === "pick") drawPick(ctx, stage, s, clock, reduced);
      else if (s.step === "mark") drawMark(ctx, stage, s, clock, reduced, fx);
      else drawCard(ctx, stage, s, clock, reduced, fx);
    },
  };
}
