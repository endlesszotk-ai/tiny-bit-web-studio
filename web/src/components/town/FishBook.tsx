"use client";

/**
 * Fish book window (W-30 step 4C): shows the 12 fish species, bucket, show
 * tank, and gifts brought by the town cats. In feed mode (`feed !== null`)
 * only the bucket list is shown so the player can pick one fish for that cat.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ModalShell } from "@/components/ModalShell";
import { FISH, type FishBook, type FishId } from "@/town/games/fishing/fish";
import { FISH_ART, drawFish } from "@/town/games/fishing/fishArt";
import {
  CATS,
  TANK_MAX,
  isFriend,
  releaseFish,
  showFish,
  type FishKeep,
} from "@/town/games/fishing/keep";
import {
  CAT_NAMES,
  FISH_BOOK_TEXT,
  FISH_NAMES,
  FISHING_UI,
  GIFT_NAMES,
  TIER_NAMES,
  starsText,
} from "@/town/games/fishing/text";
import type { CatCoat } from "@/town/townCast";
import styles from "./FishBook.module.css";

const ICON_W = 24;
const ICON_H = 12;
const SILHOUETTE_COLOR = "#8c8373";

function FishIcon({ id, flat }: { id: FishId; flat?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ICON_W, ICON_H);
    ctx.imageSmoothingEnabled = false;
    const art = FISH_ART[id];
    const x = Math.floor((ICON_W - art.w) / 2);
    const y = Math.floor((ICON_H - art.h) / 2);
    drawFish(ctx, id, x, y, 1, flat);
  }, [id, flat]);
  return <canvas ref={ref} width={ICON_W} height={ICON_H} className={styles.fishCanvas} aria-hidden="true" />;
}

export interface FishBookProps {
  book: FishBook;
  keep: FishKeep;
  feed: CatCoat | null;
  onKeep: (next: FishKeep) => void;
  onFeed: (index: number) => void;
  onClose: () => void;
}

export default function FishBookWindow({ book, keep, feed, onKeep, onFeed, onClose: closeNow }: FishBookProps) {
  const [swapIndex, setSwapIndex] = useState<number | null>(null);
  const bucketHeadRef = useRef<HTMLHeadingElement | null>(null);
  const tankHeadRef = useRef<HTMLHeadingElement | null>(null);
  const swapPromptRef = useRef<HTMLParagraphElement | null>(null);
  // ModalShell takes the focus back to its close button whenever onClose changes.
  const onCloseRef = useRef(closeNow);
  onCloseRef.current = closeNow;
  const onClose = useCallback(() => onCloseRef.current(), []);
  const seenCount = Object.keys(book.best).length;
  const totalGifts = CATS.reduce((sum, cat) => sum + keep.cats[cat].gifts.length, 0);

  const focusHeading = (ref: React.RefObject<HTMLElement | null>) => {
    window.setTimeout(() => ref.current?.focus(), 0);
  };

  if (feed !== null) {
    return (
      <ModalShell
        isOpen
        titleId="fish-book-title"
        title={FISH_BOOK_TEXT.feedTitle(feed)}
        closeLabel={FISH_BOOK_TEXT.close}
        onClose={onClose}
      >
        {keep.bucket.length === 0 ? (
          <p className={styles.empty}>{FISH_BOOK_TEXT.bucketEmpty}</p>
        ) : (
          <ul className={styles.list}>
            {keep.bucket.map((f, i) => {
              const name = FISH_NAMES[f.id];
              const len = FISHING_UI.length(f.cm);
              return (
                <li key={`${f.id}-${f.cm}-${i}`} className={styles.row}>
                  <div className={styles.rowInfo}>
                    <FishIcon id={f.id} />
                    <div className={styles.rowText}>
                      <strong className={styles.rowTitle}>{name}</strong>
                      <span className={styles.rowSub}>{len}</span>
                    </div>
                  </div>
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={`${styles.button} ${styles.buttonPrimary}`}
                      aria-label={`${FISH_BOOK_TEXT.giveThis} ${name} ${len}`}
                      onClick={() => onFeed(i)}
                    >
                      {FISH_BOOK_TEXT.giveThis}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </ModalShell>
    );
  }

  const handleToTank = (index: number) => {
    if (keep.tank.length < TANK_MAX) {
      onKeep(showFish(keep, index));
      focusHeading(bucketHeadRef);
      return;
    }
    setSwapIndex(index);
    focusHeading(swapPromptRef);
  };

  const handleSwap = (releaseIndex: number) => {
    if (swapIndex === null) return;
    onKeep(showFish(keep, swapIndex, releaseIndex));
    setSwapIndex(null);
    focusHeading(bucketHeadRef);
  };

  const handleReleaseBucket = (index: number) => {
    onKeep(releaseFish(keep, "bucket", index));
    if (swapIndex === index) setSwapIndex(null);
    else if (swapIndex !== null && index < swapIndex) setSwapIndex(swapIndex - 1);
    focusHeading(bucketHeadRef);
  };

  const handleReleaseTank = (index: number) => {
    onKeep(releaseFish(keep, "tank", index));
    setSwapIndex(null); // There is room now: nothing has to be let go.
    focusHeading(tankHeadRef);
  };

  return (
    <ModalShell
      isOpen
      titleId="fish-book-title"
      kicker={`${seenCount}/${FISH.length}`}
      title={FISH_BOOK_TEXT.title}
      closeLabel={FISH_BOOK_TEXT.close}
      onClose={onClose}
    >
      <div className={styles.sections}>
        <section className={styles.section} aria-labelledby="fish-seen-heading">
          <h3 id="fish-seen-heading" className={styles.heading} tabIndex={-1}>
            {FISH_BOOK_TEXT.seen}
          </h3>
          <ul className={styles.grid}>
            {FISH.map((f) => {
              const best = book.best[f.id];
              const seen = best !== undefined;
              return (
                <li key={f.id} className={seen ? styles.card : `${styles.card} ${styles.cardUnseen}`}>
                  <FishIcon id={f.id} flat={seen ? undefined : SILHOUETTE_COLOR} />
                  <strong className={styles.cardName}>{seen ? FISH_NAMES[f.id] : FISH_BOOK_TEXT.unknown}</strong>
                  <span className={styles.meta}>
                    <span className={styles.stars} aria-hidden="true">
                      {starsText(f.tier)}
                    </span>
                    {` ${TIER_NAMES[f.tier]}`}
                  </span>
                  {seen && <span className={styles.meta}>{FISH_BOOK_TEXT.best(best)}</span>}
                </li>
              );
            })}
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="fish-bucket-heading">
          <h3 id="fish-bucket-heading" ref={bucketHeadRef} className={styles.heading} tabIndex={-1}>
            {FISH_BOOK_TEXT.bucket(keep.bucket.length)}
          </h3>
          {keep.bucket.length === 0 ? (
            <p className={styles.empty}>{FISH_BOOK_TEXT.bucketEmpty}</p>
          ) : (
            <ul className={styles.list}>
              {keep.bucket.map((f, i) => {
                const name = FISH_NAMES[f.id];
                const len = FISHING_UI.length(f.cm);
                return (
                  <li key={`${f.id}-${f.cm}-${i}`} className={styles.row}>
                    <div className={styles.rowInfo}>
                      <FishIcon id={f.id} />
                      <div className={styles.rowText}>
                        <strong className={styles.rowTitle}>{name}</strong>
                        <span className={styles.rowSub}>{len}</span>
                      </div>
                    </div>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={`${styles.button} ${styles.buttonPrimary}`}
                        aria-label={`${FISH_BOOK_TEXT.toTank} ${name} ${len}`}
                        onClick={() => handleToTank(i)}
                      >
                        {FISH_BOOK_TEXT.toTank}
                      </button>
                      <button
                        type="button"
                        className={styles.button}
                        aria-label={`${FISH_BOOK_TEXT.release} ${name} ${len}`}
                        onClick={() => handleReleaseBucket(i)}
                      >
                        {FISH_BOOK_TEXT.release}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {swapIndex !== null && (
            <div className={styles.swapBox} role="region" aria-label={FISH_BOOK_TEXT.tankFull}>
              <p ref={swapPromptRef} className={styles.swapPrompt} tabIndex={-1}>{FISH_BOOK_TEXT.tankFull}</p>
              <ul className={styles.list}>
                {keep.tank.map((f, ti) => {
                  const name = FISH_NAMES[f.id];
                  const len = FISHING_UI.length(f.cm);
                  return (
                    <li key={`swap-${f.id}-${f.cm}-${ti}`} className={styles.row}>
                      <div className={styles.rowInfo}>
                        <FishIcon id={f.id} />
                        <div className={styles.rowText}>
                          <strong className={styles.rowTitle}>{name}</strong>
                          <span className={styles.rowSub}>{len}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className={styles.button}
                        aria-label={`${FISH_BOOK_TEXT.releaseThis} ${name} ${len}`}
                        onClick={() => handleSwap(ti)}
                      >
                        {FISH_BOOK_TEXT.releaseThis}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => {
                    setSwapIndex(null);
                    focusHeading(bucketHeadRef);
                  }}
                >
                  {FISH_BOOK_TEXT.cancel}
                </button>
              </div>
            </div>
          )}
        </section>

        <section className={styles.section} aria-labelledby="fish-tank-heading">
          <h3 id="fish-tank-heading" ref={tankHeadRef} className={styles.heading} tabIndex={-1}>
            {FISH_BOOK_TEXT.tank(keep.tank.length)}
          </h3>
          {keep.tank.length === 0 ? (
            <p className={styles.empty}>{FISH_BOOK_TEXT.tankEmpty}</p>
          ) : (
            <ul className={styles.list}>
              {keep.tank.map((f, i) => {
                const name = FISH_NAMES[f.id];
                const len = FISHING_UI.length(f.cm);
                return (
                  <li key={`${f.id}-${f.cm}-${i}`} className={styles.row}>
                    <div className={styles.rowInfo}>
                      <FishIcon id={f.id} />
                      <div className={styles.rowText}>
                        <strong className={styles.rowTitle}>{name}</strong>
                        <span className={styles.rowSub}>{len}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={styles.button}
                      aria-label={`${FISH_BOOK_TEXT.release} ${name} ${len}`}
                      onClick={() => handleReleaseTank(i)}
                    >
                      {FISH_BOOK_TEXT.release}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={styles.section} aria-labelledby="fish-gifts-heading">
          <h3 id="fish-gifts-heading" className={styles.heading} tabIndex={-1}>
            {FISH_BOOK_TEXT.gifts(totalGifts)}
          </h3>
          <ul className={styles.list}>
            {CATS.map((cat) => {
              const friend = keep.cats[cat];
              return (
                <li key={cat} className={styles.row}>
                  <div className={styles.rowText}>
                    <div className={styles.catHead}>
                      <strong className={styles.rowTitle}>{CAT_NAMES[cat]}</strong>
                      {isFriend(keep, cat) && <span className={styles.friendBadge}>{FISH_BOOK_TEXT.friend}</span>}
                    </div>
                    <p className={styles.giftList}>
                      {friend.gifts.length > 0
                        ? friend.gifts.map((g) => GIFT_NAMES[g]).join(" · ")
                        : FISH_BOOK_TEXT.noGifts}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </ModalShell>
  );
}
