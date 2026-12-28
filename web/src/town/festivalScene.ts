/** One moment of the certificate handover ceremony, plus the posed portrait for the explorer certificate. */
import { HERO_SPOT, JAI_SPOT, cardAt, sparklesAt } from "./festival.ts";
import { STAMP_PLACES } from "./stampBook.ts";
import { plazaPoint } from "./townAnchors.ts";
import { HERO_CHOICES, JAI_SPRITE, type CatCoat } from "./townCast.ts";
import { tintFor } from "./townLogic.ts";
import { TOWN_TILE as T } from "./townMap.ts";
import { drawTownScene, type SceneState, type SpriteActor } from "./townRenderer.ts";

export interface CeremonyFrame extends Pick<SceneState, "art" | "ground" | "season" | "reduced" | "view" | "labelFont" | "labelUnit" | "snow"> {
  heroIndex: number;
  t: number;
}

export const CERT_HERO = plazaPoint(0.3, 3.4);
export const CERT_JAI = plazaPoint(1.7, 3.4);
export const CERT_CATS: readonly { x: number; y: number; coat: CatCoat }[] = [
  { ...plazaPoint(-2.3, 3.4), coat: "grey" },
  { ...plazaPoint(-0.9, 3.0), coat: "tuxedo" },
  { ...plazaPoint(-1.3, 4.3), coat: "ginger" },
  { ...plazaPoint(0.2, 4.5), coat: "grey" },
  { ...plazaPoint(1.8, 4.5), coat: "tuxedo" },
  { ...plazaPoint(3.3, 4.3), coat: "grey" },
  { ...plazaPoint(2.9, 3.0), coat: "ginger" },
  { ...plazaPoint(4.3, 3.4), coat: "tuxedo" },
];

export function drawCertificatePhoto(ctx: CanvasRenderingContext2D, f: Omit<CeremonyFrame, "t" | "reduced">): void {
  const actors: SpriteActor[] = [
    { x: CERT_HERO.x * T, y: CERT_HERO.y * T, facing: "down", moving: false, walkClock: 0, sprite: HERO_CHOICES[f.heroIndex].sprite },
    { x: CERT_JAI.x * T, y: CERT_JAI.y * T, facing: "down", moving: false, walkClock: 0, sprite: JAI_SPRITE },
    ...CERT_CATS.map((cat) => ({
      x: cat.x * T,
      y: cat.y * T,
      facing: "down" as const,
      moving: false,
      walkClock: 0,
      sprite: { kind: "cat" as const, coat: cat.coat },
    })),
  ];
  drawTownScene(ctx, {
    ...f,
    tint: tintFor("day"),
    clock: 0,
    reduced: true,
    actors,
    stamps: STAMP_PLACES,
  });
}

export function drawCeremony(ctx: CanvasRenderingContext2D, f: CeremonyFrame): void {
  const { t, reduced } = f;
  const actors: SpriteActor[] = [
    { x: HERO_SPOT.x * T, y: HERO_SPOT.y * T, facing: "right", moving: false, walkClock: 0, sprite: HERO_CHOICES[f.heroIndex].sprite },
    { x: JAI_SPOT.x * T, y: JAI_SPOT.y * T, facing: "left", moving: false, walkClock: 0, sprite: JAI_SPRITE },
  ];
  drawTownScene(ctx, {
    ...f,
    tint: tintFor("day"),
    clock: t,
    actors,
    stamps: STAMP_PLACES,
    overlay: () => {
      const card = cardAt(t, reduced);
      if (card) {
        const x = Math.round(card.x);
        const y = Math.round(card.y);
        ctx.fillStyle = "#d9a441";
        ctx.fillRect(x, y, 9, 7);
        ctx.fillStyle = "#f4ebd8";
        ctx.fillRect(x + 1, y + 1, 7, 5);
        ctx.fillStyle = "#8a5a1c";
        ctx.fillRect(x + 2, y + 2, 5, 1);
        ctx.fillRect(x + 2, y + 4, 3, 1);
      }
      for (const s of sparklesAt(t, reduced)) {
        ctx.globalAlpha = Math.max(0, Math.min(1, s.alpha));
        ctx.fillStyle = s.color;
        ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
      }
      ctx.globalAlpha = 1;
    },
  });
}
