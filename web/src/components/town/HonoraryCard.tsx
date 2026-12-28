"use client";

/** The explorer certificate for a full stamp book: the player types a name, and it is only ever drawn into the picture. */
import { useEffect, useRef, useState } from "react";
import styles from "./StampBook.module.css";
import { saveCard } from "./games/saveCard";
import { ModalShell } from "@/components/ModalShell";
import { honoraryCopy as TEXT } from "@/data/stampBook";
import { drawCertificatePhoto } from "@/town/festivalScene";
import { HONORARY, HONORARY_PHOTO, HONORARY_VIEW, paintHonorary } from "@/town/honoraryCard";
import { cleanName } from "@/town/stampBook";
import { STAMP_SIZE } from "@/town/stampArt";
import type { TownArt } from "@/town/townArt";
import type { Season } from "@/town/townLogic";
import { prerenderGround } from "@/town/townRenderer";

const canvasOf = (w: number, h: number): HTMLCanvasElement => Object.assign(document.createElement("canvas"), { width: w, height: h });

/** The plaza portrait with the hero and Jai facing the camera, surrounded by cats. */
function takePhoto(art: TownArt, season: Season, heroIndex: number): HTMLCanvasElement {
  const photo = canvasOf(HONORARY_PHOTO.w, HONORARY_PHOTO.h);
  const ctx = photo.getContext("2d");
  if (!ctx) return photo;
  const scale = HONORARY_PHOTO.w / HONORARY_VIEW.w;
  ctx.setTransform(scale, 0, 0, scale, -HONORARY_VIEW.x * scale, -HONORARY_VIEW.y * scale);
  drawCertificatePhoto(ctx, { art, ground: prerenderGround(art, season), season, heroIndex, view: HONORARY_VIEW, snow: [], labelFont: null, labelUnit: 1 });
  return photo;
}

export interface HonoraryCardProps {
  art: TownArt;
  season: Season;
  heroIndex: number;
  name: string;
  onName: (name: string) => void;
  onAgain: () => void;
  onClose: () => void;
}

export default function HonoraryCard({ art, season, heroIndex, name, onName, onAgain, onClose }: HonoraryCardProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [photo] = useState(() => takePhoto(art, season, heroIndex));
  const [ready, setReady] = useState(0);
  const [picture, setPicture] = useState<Awaited<ReturnType<typeof saveCard>>>(null);

  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.url)), [picture]);

  // Drawn at once, and again when the page's own fonts are in.
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const css = getComputedStyle(document.body);
    const family = (variable: string, fallback: string) => css.getPropertyValue(variable).trim() || fallback;
    const fonts = { body: family("--font-sans", "sans-serif"), heading: family("--font-thai-pixel-ui", "sans-serif"), pixel: family("--pixel-font", "monospace") };
    const date = new Date().toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });
    const words = { heading: TEXT.heading, name: name.trim() || TEXT.nameless, earned: TEXT.earned(date), town: TEXT.town, credit: TEXT.credit };
    paintHonorary(ctx, photo, words, art, fonts, () => canvasOf(STAMP_SIZE, STAMP_SIZE));
    if (ready) return;
    let wanted = true;
    void Promise.allSettled([`700 72px ${fonts.body}`, `600 26px ${fonts.body}`, `50px ${fonts.heading}`, `15px ${fonts.pixel}`].map((f) => document.fonts.load(f, "กข AB"))).then(() => wanted && setReady(1));
    return () => {
      wanted = false;
    };
  }, [art, name, photo, ready]);

  const save = async () => {
    if (ref.current) setPicture(await saveCard(ref.current, TEXT.file));
  };

  return (
    <ModalShell isOpen titleId="honorary-title" title={TEXT.title} closeLabel={TEXT.close} onClose={onClose}>
      <canvas ref={ref} width={HONORARY.w} height={HONORARY.h} className={styles.card} role="img" aria-label={TEXT.alt} />
      <label className={styles.name}>
        <span>{TEXT.name}</span>
        <input
          type="text"
          value={name}
          placeholder={TEXT.placeholder}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => {
            setPicture(null);
            onName(cleanName(e.target.value));
          }}
        />
        <small>{TEXT.private}</small>
      </label>
      <div className={styles.actions}>
        <button type="button" className="button button-primary" onClick={() => void save()}>
          {picture?.saved ? TEXT.saved : TEXT.save}
        </button>
        <button type="button" className="button button-secondary" onClick={onAgain}>
          {TEXT.again}
        </button>
      </div>
      {picture && !picture.saved && (
        <>
          <p className={styles.how}>{TEXT.hold}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- a picture made here, in memory */}
          <img className={styles.card} src={picture.url} alt={TEXT.alt} />
        </>
      )}
    </ModalShell>
  );
}
