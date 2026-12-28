"use client";

/** The 1080×1920 wanted poster for the lantern-night case: name stays on this device only. */
import { useRef } from "react";
import styles from "./StampBook.module.css";
import { useWantedPoster } from "./useWantedPoster";
import { ModalShell } from "@/components/ModalShell";
import { lanternCopy, posterCopy as TEXT } from "@/data/lanternQuest";
import { honoraryCopy } from "@/data/stampBook";
import { LANTERN_POSTER } from "@/town/lanternPoster";
import { cleanName } from "@/town/stampBook";
import type { TownArt } from "@/town/townArt";

export interface LanternPosterProps {
  art: TownArt;
  heroIndex: number;
  name: string;
  nick: string;
  known: boolean;
  onName: (name: string) => void;
  onAgain: () => void;
  onClose: () => void;
}

export default function LanternPoster({
  art,
  heroIndex,
  name,
  nick,
  known,
  onName,
  onAgain,
  onClose,
}: LanternPosterProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const { save, picture, resetPicture } = useWantedPoster(ref, { art, heroIndex, name, nick, known });

  return (
    <ModalShell isOpen titleId="lantern-poster-title" title={TEXT.title} closeLabel={TEXT.close} onClose={onClose}>
      <canvas
        ref={ref}
        width={LANTERN_POSTER.w}
        height={LANTERN_POSTER.h}
        className={styles.card}
        style={{ width: "auto", maxWidth: "100%", maxHeight: "56vh", margin: "0 auto" }}
        role="img"
        aria-label={TEXT.alt}
      />
      <label className={styles.name}>
        <span>{TEXT.name}</span>
        <input
          type="text"
          value={name}
          placeholder={honoraryCopy.placeholder}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => {
            resetPicture();
            onName(cleanName(e.target.value));
          }}
        />
        <small>{honoraryCopy.private}</small>
      </label>
      <div className={styles.actions}>
        <button type="button" className="button button-primary" onClick={() => void save()}>
          {picture?.saved ? honoraryCopy.saved : honoraryCopy.save}
        </button>
        <button type="button" className="button button-secondary" onClick={onAgain}>
          {lanternCopy.again}
        </button>
      </div>
      {picture && !picture.saved && (
        <>
          <p className={styles.how}>{honoraryCopy.hold}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- a picture made here, in memory */}
          <img className={styles.card} src={picture.url} alt={TEXT.alt} />
        </>
      )}
    </ModalShell>
  );
}
