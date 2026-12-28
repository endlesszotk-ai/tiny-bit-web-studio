/**
 * The 8-second certificate handover ceremony for a full stamp book (Owner, 2026-12-26).
 * Everything is a function of the seconds since it began. The certificate photo
 * is a separate posed portrait (`drawCertificatePhoto`), not a frame of this handover.
 * Pure: no DOM access at import.
 */
import { plazaPoint } from "./townAnchors.ts";
import { TOWN_TILE as T } from "./townMap.ts";

export const CEREMONY_SECONDS = 8;
/** When the certificate moves from Jai to the hero. */
export const HAND_OVER = { from: 3.4, to: 4.2 } as const;

export const HERO_SPOT = plazaPoint(0.2, 4);
export const JAI_SPOT = plazaPoint(2.2, 4);

// At hand level beside each of them, clear of their faces.
const CARD_FROM = { x: JAI_SPOT.x * T - 7, y: JAI_SPOT.y * T + 6 } as const;
const CARD_TO = { x: HERO_SPOT.x * T + 14, y: HERO_SPOT.y * T + 6 } as const;

const SPARKLE_DURATION = 1.6;
const SPARKLE_COUNT = 16;
const CALM_SPARKLE_COUNT = 8;
const SPARKLE_COLORS: readonly [string, string] = ["#f6d46a", "#fff4c8"];

export interface Spark {
  x: number;
  y: number;
  color: string;
  size: number;
  alpha: number;
}

/** World px top-left of the small pixel card above hand level. */
export function cardAt(t: number, reduced: boolean): { x: number; y: number } | null {
  if (reduced) return { x: CARD_TO.x, y: CARD_TO.y };
  if (t < 0) return null;
  if (t <= HAND_OVER.from) return { x: CARD_FROM.x, y: CARD_FROM.y };
  if (t >= HAND_OVER.to) return { x: CARD_TO.x, y: CARD_TO.y };
  const u = (t - HAND_OVER.from) / (HAND_OVER.to - HAND_OVER.from);
  return {
    x: CARD_FROM.x + (CARD_TO.x - CARD_FROM.x) * u,
    y: CARD_FROM.y + (CARD_TO.y - CARD_FROM.y) * u,
  };
}

/** Gold and cream sparkles around the card at the hero. Deterministic from `t`, no screen flash. */
export function sparklesAt(t: number, reduced: boolean): Spark[] {
  const cx = CARD_TO.x + 4.5;
  const cy = CARD_TO.y + 3.5;
  if (reduced) {
    const out: Spark[] = [];
    for (let i = 0; i < CALM_SPARKLE_COUNT; i += 1) {
      const a = (i / CALM_SPARKLE_COUNT) * Math.PI * 2;
      out.push({
        x: Math.round(cx + Math.cos(a) * 10),
        y: Math.round(cy + Math.sin(a) * 9),
        color: SPARKLE_COLORS[i % 2],
        size: i % 2 === 0 ? 2 : 1,
        alpha: 0.9,
      });
    }
    return out;
  }
  const age = t - HAND_OVER.to;
  if (age < 0 || age >= SPARKLE_DURATION) return [];
  const life = age / SPARKLE_DURATION;
  const spread = 1 - (1 - life) ** 2;
  const alpha = Math.max(0, Math.min(1, 1 - life));
  const out: Spark[] = [];
  for (let i = 0; i < SPARKLE_COUNT; i += 1) {
    const a = (i / SPARKLE_COUNT) * Math.PI * 2 + (i % 2) * 0.2;
    const dist = 5 + spread * (i % 2 === 0 ? 18 : 11);
    out.push({
      x: Math.round(cx + Math.cos(a) * dist),
      y: Math.round(cy + Math.sin(a) * dist),
      color: SPARKLE_COLORS[i % 2],
      size: life < 0.5 && i % 3 === 0 ? 2 : 1,
      alpha,
    });
  }
  return out;
}

/** True once when time crosses `HAND_OVER.to`, for the fanfare cue. */
export const handedOver = (from: number, to: number): boolean => from < HAND_OVER.to && to >= HAND_OVER.to;
