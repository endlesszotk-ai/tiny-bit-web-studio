/**
 * Pure choreography for the 45-second lantern lighting scene (W-30 step 5B).
 * Everything is a function of time `t` in seconds. No DOM access at import.
 */
import { folkSprite } from "./folk.ts";
import { drawFish } from "./games/fishing/fishArt.ts";
import { LANTERNS, POND_LANTERNS, drawCords, drawLantern, drawPondLantern, lanternGlow } from "./lanternDecor.ts";
import { HERO_CHOICES, JAI_SPRITE, type SpriteSet } from "./townCast.ts";
import type { Dir } from "./townLogic.ts";
import { plazaPoint, pondPoint } from "./townAnchors.ts";
import { TOWN_TILE as T } from "./townMap.ts";
import { drawTownScene, type SceneState, type SpriteActor } from "./townRenderer.ts";

export const LANTERN_SECONDS = 45;

/** Plaza & pond camera targets derived from TOWN_FOUNTAIN and TOWN_POND (Owner, 2026-12-26). */
const PLAZA_CAM = { x: plazaPoint(1.5, 2.125).x * T, y: plazaPoint(1.5, 2.125).y * T } as const;
const POND_CAM = { x: Math.round(pondPoint(4, 2.125).x * T), y: Math.round(pondPoint(4, 2.125).y * T) } as const;
const HERO_SPOT = plazaPoint(1, 4);
const FIRST_START = { x: plazaPoint(1.5, 2.625).x * T, y: plazaPoint(1.5, 2.625).y * T } as const;
const FIRST_END = LANTERNS[0];
const WATER_Y = Math.round(pondPoint(0, 2.8125).y * T);

export function smooth(u: number): number {
  const c = Math.max(0, Math.min(1, u));
  return c * c * (3 - 2 * c);
}

/** Camera center in world px. */
export function lanternCamera(t: number, reduced: boolean): { x: number; y: number } {
  if (reduced) {
    return t >= 28 && t < 36 ? { x: POND_CAM.x, y: POND_CAM.y } : { x: PLAZA_CAM.x, y: PLAZA_CAM.y };
  }
  if (t <= 26.5) return { x: PLAZA_CAM.x, y: PLAZA_CAM.y };
  if (t < 29) {
    const u = smooth((t - 26.5) / 2.5);
    return { x: PLAZA_CAM.x + (POND_CAM.x - PLAZA_CAM.x) * u, y: PLAZA_CAM.y + (POND_CAM.y - PLAZA_CAM.y) * u };
  }
  if (t <= 35) return { x: POND_CAM.x, y: POND_CAM.y };
  if (t < 37.5) {
    const u = smooth((t - 35) / 2.5);
    return { x: POND_CAM.x + (PLAZA_CAM.x - POND_CAM.x) * u, y: POND_CAM.y + (PLAZA_CAM.y - POND_CAM.y) * u };
  }
  return { x: PLAZA_CAM.x, y: PLAZA_CAM.y };
}

/** Time (s) when hanging lantern `i` lights up. */
export function lanternLitAt(i: number, reduced: boolean): number {
  if (i === 0) return 6.5;
  const n = LANTERNS.length;
  if (reduced) return 10 + Math.floor((i / n) * 4) * 4;
  return 10 + ((i - 1) / (n - 2)) * 14;
}

/** Time (s) when pond lantern `i` lights up. */
export function pondLitAt(i: number, reduced: boolean): number {
  return reduced ? 24 : 24 + i * 0.8;
}

/** Sky tint and lights flag for time `t`. */
export function lanternTint(t: number, reduced: boolean): { color: string; alpha: number; lightsOn: boolean } {
  const dark = reduced ? 1 : smooth(t / 5.5);
  const back = reduced ? (t >= 24 ? 1 : 0) : smooth((t - 10) / 14);
  return {
    color: "#1e2558",
    alpha: 0.42 + 0.36 * dark - 0.16 * back,
    lightsOn: t >= 24,
  };
}

export interface CastMember {
  readonly x: number;
  readonly y: number;
  readonly facing: Dir;
  readonly sprite: SpriteSet;
}

/** Townspeople (in FOLK order), Jai and the three cats standing in the plaza (Owner, 2026-12-26). */
export const LANTERN_CAST: readonly CastMember[] = [
  { ...plazaPoint(-0.3, 4.3), facing: "up", sprite: folkSprite(0) },
  { ...plazaPoint(-2.3, 2.3), facing: "right", sprite: folkSprite(1) },
  { ...plazaPoint(4.8, 4), facing: "left", sprite: folkSprite(2) },
  { ...plazaPoint(-1.7, 3.6), facing: "right", sprite: folkSprite(3) },
  { ...plazaPoint(5.2, 2.3), facing: "left", sprite: folkSprite(4) },
  { ...plazaPoint(2.2, 4.3), facing: "up", sprite: JAI_SPRITE },
  { ...plazaPoint(0.5, 5.4), facing: "up", sprite: { kind: "cat", coat: "ginger" } },
  { ...plazaPoint(2.9, 5.3), facing: "up", sprite: { kind: "cat", coat: "tuxedo" } },
  { ...plazaPoint(-1.3, 5.1), facing: "up", sprite: { kind: "cat", coat: "grey" } },
];

export interface LanternFishState {
  readonly x: number;
  readonly y: number;
  readonly level: number;
  readonly jump: number;
}

/** Position and visibility of the lanternfish in the pond at time `t`. */
export function lanternFish(t: number, reduced: boolean): LanternFishState | null {
  if (reduced) {
    return t >= 28 && t < 36 ? { x: POND_CAM.x, y: WATER_Y - 12, level: 1, jump: 0 } : null;
  }
  const level = smooth((t - 29.4) / 1.2) * (1 - smooth((t - 34.4) / 1));
  if (level <= 0) return null;
  const jump = t >= 31.8 && t <= 33 ? Math.sin(Math.PI * ((t - 31.8) / 1.2)) * 14 : 0;
  const x = POND_CAM.x + 4 - Math.round((t - 29.4) * 1.5);
  const bob = jump === 0 ? Math.sin(t * 2) : 0;
  const y = Math.round(WATER_Y - 2 - 10 * level - jump + bob);
  return { x, y, level, jump };
}

/** One-shot sound cue crossed between `before` and `t`. */
export function lanternCue(before: number, t: number): "first" | "splash" | null {
  if (before < 6.5 && t >= 6.5) return "first";
  if ((before < 31.8 && t >= 31.8) || (before < 33 && t >= 33)) return "splash";
  return null;
}

export interface LanternFrame
  extends Pick<SceneState, "art" | "ground" | "season" | "view" | "snow" | "reduced" | "stamps" | "tank"> {
  heroIndex: number;
  t: number;
  cast?: readonly CastMember[];
  hero?: CastMember;
}

export function drawLanternNight(ctx: CanvasRenderingContext2D, f: LanternFrame): void {
  const { t, reduced, view } = f;
  const cast = f.cast ?? LANTERN_CAST;
  const hero = f.hero ?? {
    x: HERO_SPOT.x,
    y: HERO_SPOT.y,
    facing: "up" as const,
    sprite: HERO_CHOICES[f.heroIndex].sprite,
  };
  const actors: SpriteActor[] = cast.map((m) => ({
    x: m.x * T,
    y: m.y * T,
    facing: m.facing,
    moving: false,
    walkClock: !reduced && m.sprite.kind === "cat" ? t : 0,
    sprite: m.sprite,
  }));
  actors.push({
    x: hero.x * T,
    y: hero.y * T,
    facing: hero.facing,
    moving: false,
    walkClock: 0,
    sprite: hero.sprite,
  });

  const glow = (x: number, y: number, r: number, alpha: number) => {
    if (x + r < view.x || x - r > view.x + view.w || y + r < view.y || y - r > view.y + view.h) return;
    lanternGlow(ctx, x, y, r, alpha);
  };

  drawTownScene(ctx, {
    art: f.art,
    ground: f.ground,
    season: f.season,
    view,
    snow: f.snow,
    reduced,
    stamps: f.stamps,
    tank: f.tank,
    labelFont: null,
    labelUnit: 1,
    tint: lanternTint(t, reduced),
    clock: t,
    actors,
    overlay: () => {
      // 1. Cords
      drawCords(ctx);

      // 2. Hanging lanterns 1..n-1
      for (let i = 1; i < LANTERNS.length; i += 1) {
        const l = LANTERNS[i];
        const at = lanternLitAt(i, reduced);
        const lit = t >= at;
        if (lit) {
          const pop = reduced ? 0 : Math.max(0, 1 - (t - at) / 0.5);
          glow(l.x, l.y + 5, 26 + 10 * pop, 0.32 + 0.3 * pop);
        }
        drawLantern(ctx, l.x, l.y, lit);
      }

      // 3. First lantern: rises from above the hero's head to center of top cord
      const firstLit = t >= 6.5;
      const u = reduced ? 1 : smooth((t - 7.5) / 2.2);
      const fx = Math.round(FIRST_START.x + (FIRST_END.x - FIRST_START.x) * u);
      const fy = Math.round(FIRST_START.y + (FIRST_END.y - FIRST_START.y) * u);
      if (firstLit) glow(fx, fy + 5, 34 + 16 * u, 0.6);
      drawLantern(ctx, fx, fy, firstLit);

      // 4. Plaza wash glow
      if (t >= 6.5) glow(plazaPoint(1.5, 3).x * T, plazaPoint(1.5, 3).y * T, 110, 0.06 + 0.26 * smooth((t - 6.5) / 16));

      // 5. Pond lanterns
      POND_LANTERNS.forEach((l, i) => {
        drawPondLantern(ctx, l.x, l.y, t >= pondLitAt(i, reduced), t, reduced, i);
      });

      // 6. Lanternfish in the pond
      const fish = lanternFish(t, reduced);
      if (fish) {
        glow(fish.x - 6, fish.y + 4, 30, 0.45 * fish.level);
        ctx.save();
        if (fish.jump <= 2) {
          ctx.beginPath();
          ctx.rect(fish.x - 20, fish.y - 20, 40, WATER_Y - (fish.y - 20));
          ctx.clip();
        }
        drawFish(ctx, "lanternfish", fish.x - 9, fish.y, 1);
        ctx.restore();
        const prevAlpha = ctx.globalAlpha;
        ctx.globalAlpha = fish.jump > 2 ? 0.5 : 0.8;
        ctx.fillStyle = "#ffe0a8";
        ctx.fillRect(fish.x - 13, WATER_Y, 6, 1);
        ctx.fillRect(fish.x - 4, WATER_Y, 8, 1);
        ctx.fillRect(fish.x + 7, WATER_Y, 6, 1);
        ctx.globalAlpha = prevAlpha;
      }
    },
  });
}
