"use client";

/**
 * Shared hook that paints the 1080×1920 wanted poster onto a canvas ref and
 * handles font loading and PNG saving via saveCard.
 */
import { useCallback, useEffect, useMemo, useState, type RefObject } from "react";
import { saveCard } from "./games/saveCard";
import { posterCopy as TEXT } from "@/data/lanternQuest";
import { honoraryCopy } from "@/data/stampBook";
import { SITE_HOST } from "@/lib/site";
import { heroSprite } from "@/town/festivalOutfit";
import { paintWanted, silhouette } from "@/town/lanternPoster";
import type { TownArt } from "@/town/townArt";
import { CAT_HERO_SPRITE, type PunySprite } from "@/town/townCast";

const CROP_SIZE = 24;

function cropPortrait(art: TownArt, sprite: PunySprite, shadow: boolean): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = CROP_SIZE;
  c.height = CROP_SIZE;
  const ctx = c.getContext("2d", { willReadFrequently: shadow });
  if (!ctx) return c;
  ctx.imageSmoothingEnabled = false;
  const im = art.img[`puny:${sprite.sheet}`];
  if (im) ctx.drawImage(im, 4, 0, CROP_SIZE, CROP_SIZE, 0, 0, CROP_SIZE, CROP_SIZE);
  if (shadow) {
    const imgData = ctx.getImageData(0, 0, CROP_SIZE, CROP_SIZE);
    silhouette({ data: imgData.data, width: CROP_SIZE, height: CROP_SIZE });
    ctx.putImageData(imgData, 0, 0);
  }
  return c;
}

export interface UseWantedPosterOptions {
  art: TownArt;
  heroIndex: number;
  name: string;
  nick: string;
  known: boolean;
  /** Whether the canvas is on the page now: it is painted when this turns true. */
  shown?: boolean;
}

export function useWantedPoster(
  ref: RefObject<HTMLCanvasElement | null>,
  { art, heroIndex, name, nick, known, shown = true }: UseWantedPosterOptions,
) {
  const [ready, setReady] = useState(0);
  const [picture, setPicture] = useState<Awaited<ReturnType<typeof saveCard>>>(null);

  const pics = useMemo(
    () => ({
      hero: cropPortrait(art, heroSprite(art, heroIndex, false), false),
      partner: cropPortrait(art, CAT_HERO_SPRITE, !known),
    }),
    [art, heroIndex, known],
  );

  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.url)), [picture]);

  // Drawn at once, and again when the page's own fonts are in.
  useEffect(() => {
    const ctx = shown ? ref.current?.getContext("2d") : null;
    if (!ctx) return;
    const css = getComputedStyle(document.body);
    const family = (variable: string, fallback: string) =>
      css.getPropertyValue(variable).trim() || fallback;
    const fonts = {
      body: family("--font-sans", "sans-serif"),
      heading: family("--font-thai-pixel-ui", "sans-serif"),
      pixel: family("--pixel-font", "monospace"),
    };
    const words = {
      heading: TEXT.heading,
      caseName: TEXT.caseName,
      story: TEXT.story,
      name: name.trim() || honoraryCopy.nameless,
      nick: TEXT.alias(nick),
      partnerName: known ? TEXT.catName : TEXT.unknown,
      partnerNick: known ? TEXT.alias(TEXT.catNick) : TEXT.unknownNote,
      charge: TEXT.charge,
      bounty: TEXT.bounty,
      fee: TEXT.fee,
      address: SITE_HOST,
      credit: honoraryCopy.credit,
    };
    paintWanted(ctx, pics, words, fonts);
    if (ready) return;
    let wanted = true;
    void Promise.allSettled(
      [
        `128px ${fonts.heading}`,
        `60px ${fonts.heading}`,
        `500 34px ${fonts.body}`,
        `700 42px ${fonts.body}`,
        `700 40px ${fonts.body}`,
        `500 30px ${fonts.body}`,
        `700 32px ${fonts.body}`,
        `500 24px ${fonts.body}`,
      ].map((f) => document.fonts.load(f, "กข AB")),
    ).then(() => wanted && setReady(1));
    return () => {
      wanted = false;
    };
  }, [known, name, nick, pics, ready, ref, shown]);

  const save = useCallback(async () => {
    if (ref.current) setPicture(await saveCard(ref.current, TEXT.file));
  }, [ref]);

  const resetPicture = useCallback(() => setPicture(null), []);

  return { save, picture, resetPicture };
}
