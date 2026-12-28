// Cat hero combat kit (W-31 1A): 3-beat scratch combo, treat-bag stampede, 9 lives.
// Pure: no React, no DOM.
import { ATTACKS } from "../townAttack.ts";
import type { CatCoat } from "../townCast.ts";
import type { Hearts } from "./combat.ts";

export type Beat = 0 | 1 | 2;
export const COMBO_WINDOW = 0.9;
export const BEAT_DAMAGE: readonly [number, number, number] = [1, 1, 2];
export const BEAT_COOLDOWN: readonly [number, number, number] = [0.3, 0.3, 0.6];
export const SHAKE_SECONDS = 0.45;

export function nextBeat(prev: Beat | null, since: number): Beat {
  if (prev === null || since > COMBO_WINDOW) return 0;
  return prev === 2 ? 0 : ((prev + 1) as Beat);
}

/** Sheet column for the cat hero: beats walk 4 cells each (4-15); shake loops 16-19. */
export function catPoseCol(t: number, act: Beat | "shake"): number {
  if (act === "shake") {
    const clamped = Math.max(0, Math.min(SHAKE_SECONDS, t));
    return 16 + (Math.floor(clamped / 0.1) % 4);
  }
  const i = Math.min(3, Math.max(0, Math.floor((t / ATTACKS.cat.pose) * 4)));
  return 4 + act * 4 + i;
}

export const STAMPEDE_HIT_AT = 0.35;
export const STAMPEDE_SPEED = 14;
export const STAMPEDE_SECONDS = 0.75;

export const STAMPEDE: readonly { lane: -1 | 0 | 1; lag: number; coat: CatCoat }[] = [
  { lane: 0, lag: 0, coat: "ginger" },
  { lane: -1, lag: 0.25, coat: "grey" },
  { lane: 1, lag: 0.35, coat: "tuxedo" },
  { lane: 0, lag: 0.7, coat: "tuxedo" },
  { lane: -1, lag: 1.0, coat: "ginger" },
  { lane: 1, lag: 1.25, coat: "grey" },
  { lane: 0, lag: 1.6, coat: "grey" },
];

export interface StampedeCat {
  lane: -1 | 0 | 1;
  along: number;
  coat: CatCoat;
  alpha: number;
}

/** Positions and opacity of the stampede cats; `reaches` is ordered by lane (-1, 0, 1). */
export function stampedeAt(t: number, reaches: readonly number[], reduced: boolean): StampedeCat[] {
  if (t < 0 || t >= STAMPEDE_SECONDS) return [];
  const out: StampedeCat[] = [];
  if (reduced) {
    const alpha = 1 - t / STAMPEDE_SECONDS;
    for (const lane of [-1, 0, 1] as const) {
      const reach = reaches[lane + 1] ?? 0;
      if (reach <= 0) continue;
      const group = STAMPEDE.filter((c) => c.lane === lane);
      group.forEach((c, idx) => {
        const along = reach <= 1 || group.length <= 1 ? 1 : 1 + ((reach - 1) * idx) / (group.length - 1);
        out.push({ lane, along, coat: c.coat, alpha });
      });
    }
    return out;
  }
  for (const c of STAMPEDE) {
    const reach = reaches[c.lane + 1] ?? 0;
    if (reach <= 0) continue;
    const along = -2 + STAMPEDE_SPEED * t - c.lag;
    if (along < -1.5 || along > reach + 0.5) continue;
    const fadeIn = Math.min(1, (along - -1.5) / 0.5);
    const fadeOut = Math.min(1, (reach + 0.5 - along) / 0.5);
    out.push({ lane: c.lane, along, coat: c.coat, alpha: Math.max(0, Math.min(fadeIn, fadeOut)) });
  }
  return out;
}

export const NINE_SAFE = 1.5;
export const NINE_PUSH_RADIUS = 3;
export const NINE_PUSH_TILES = 2;
export const NINE_TEXT = "เก้าชีวิต! +1 ♥";

/** Revives the cat hero once per fight with 1 heart and NINE_SAFE s of safety. */
export function nineLives(h: Hearts, now: number, used: boolean): Hearts | null {
  if (used || h.left > 0) return null;
  return { left: 1, safeUntil: now + NINE_SAFE };
}
