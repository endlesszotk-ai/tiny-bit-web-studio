"use client";

/** The stamp book's window (town/stampBook.ts): what 3, 5 and 8 stamps give, and the eight stamps. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./StampBook.module.css";
import { ModalShell } from "@/components/ModalShell";
import { playsByTouch } from "./playsByTouch";
import { bookCopy, giftCopy, placeCopy, seasonCopy, timeCopy } from "@/data/stampBook";
import { GIFTS, SEASONS, STAMP_PLACES, TIMES, type BookSave, type GiftId, type StampPlace } from "@/town/stampBook";
import { paintBookStamp, STAMP_SIZE } from "@/town/stampArt";
import type { TownArt } from "@/town/townArt";
import { promptFor } from "@/town/townDialog";
import { townAudio } from "@/town/townSound";

/** Between two stamps pressed one after the other, ms; the first waits for the window to open. */
const PRESS_GAP = 650;
const PRESS_FIRST = 450;

function Stamp({ art, place, have }: { art: TownArt; place: StampPlace; have: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx) paintBookStamp(ctx, art, place, have);
  }, [art, place, have]);
  return <canvas ref={ref} width={STAMP_SIZE} height={STAMP_SIZE} className={styles.picture} role="img" aria-label={have ? bookCopy.have : bookCopy.missing} />;
}

function Choice<T extends string>(props: { label: string; options: readonly T[]; names: Readonly<Record<T, string>>; value: T | null; onPick: (value: T | null) => void }) {
  const { label, options, names, value, onPick } = props;
  return (
    <label className={styles.choice}>
      <span>{label}</span>
      <select value={value ?? ""} onChange={(e) => onPick(options.find((o) => o === e.target.value) ?? null)}>
        <option value="">{bookCopy.real}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {names[o]}
          </option>
        ))}
      </select>
    </label>
  );
}

export interface StampBookProps {
  art: TownArt;
  earned: readonly StampPlace[];
  /** Earned, and pressed now for the first time. */
  fresh: readonly StampPlace[];
  book: BookSave;
  reducedMotion: boolean;
  onChange: (next: Partial<BookSave>) => void;
  /** Walks the hero to a place whose stamp is missing. */
  onGo: (place: StampPlace) => void;
  onFestival: () => void;
  onCard: () => void;
  onClose: () => void;
}

/** Mounted only while the book is open. */
export default function StampBook({ art, earned, fresh, book, reducedMotion, onChange, onGo, onFestival, onCard, onClose }: StampBookProps) {
  const [pressed, setPressed] = useState(reducedMotion ? fresh.length : 0);

  useEffect(() => {
    if (pressed >= fresh.length) return;
    const timer = window.setTimeout(
      () => {
        setPressed(pressed + 1);
        townAudio.play("tampDown");
      },
      pressed === 0 ? PRESS_FIRST : PRESS_GAP,
    );
    return () => window.clearTimeout(timer);
  }, [fresh, pressed]);

  const earnedAll = earned.length === STAMP_PLACES.length;
  // Loaded while the book is read, so neither opens on an empty screen; a failure is met again, and handled, when it is opened.
  useEffect(() => {
    if (!earnedAll) return;
    import("./FestivalScene").catch(() => undefined);
    import("./HonoraryCard").catch(() => undefined);
  }, [earnedAll]);

  const waiting = fresh.slice(pressed);
  const count = earned.length - waiting.length;
  const full = count === STAMP_PLACES.length;
  const names = (what: "name" | "decor") => fresh.map((p) => placeCopy[p][what]).join(" ");

  const gift: Readonly<Record<GiftId, ReactNode>> = {
    cat: (
      <>
        <span>{book.catHome ? bookCopy.catAway : bookCopy.catNear}</span>
        <button type="button" className="button button-secondary" onClick={() => onChange({ catHome: !book.catHome })}>
          {book.catHome ? bookCopy.catCall : bookCopy.catHome}
        </button>
      </>
    ),
    weather: (
      <>
        <Choice label={bookCopy.season} options={SEASONS} names={seasonCopy} value={book.season} onPick={(season) => onChange({ season })} />
        <Choice label={bookCopy.time} options={TIMES} names={timeCopy} value={book.time} onPick={(time) => onChange({ time })} />
      </>
    ),
    festival: (
      <>
        <button type="button" className="button button-primary" onClick={onFestival}>
          {bookCopy.festival}
        </button>
        <button type="button" className="button button-secondary" onClick={onCard}>
          {bookCopy.card}
        </button>
      </>
    ),
  };

  return (
    <ModalShell isOpen titleId="stamp-book-title" kicker={bookCopy.count(count, STAMP_PLACES.length)} title={bookCopy.title} closeLabel={bookCopy.close} onClose={onClose}>
      <div className={fresh.length > 0 || full ? styles.news : styles.how} aria-live="polite">
        {/* The new stamps are pressed here, under the title: no scrolling, so the window says at once what it is. */}
        {fresh.length > 0 && (
          <div className={styles.fresh}>
            {fresh.map((p) => (
              <span key={p} data-fresh={!waiting.includes(p)} aria-hidden="true">
                <Stamp art={art} place={p} have={!waiting.includes(p)} />
              </span>
            ))}
            <p>
              <strong>{bookCopy.fresh(names("name"))}</strong> {bookCopy.added(names("decor"))}
            </p>
          </div>
        )}
        <p>{full ? bookCopy.full : bookCopy.how}</p>
        {count === 0 && <p>{bookCopy.fun}</p>}
      </div>

      <h4 className={styles.heading}>{bookCopy.gifts}</h4>
      <ol className={styles.gifts}>
        {/* A full book leads with what it opens. */}
        {(full ? [...GIFTS].reverse() : GIFTS).map(({ id, need }) => (
          <li key={id} data-open={count >= need}>
            <strong>{bookCopy.need(need)}</strong>
            <span>{giftCopy[id]}</span>
            {count >= need ? <div className={styles.actions}>{gift[id]}</div> : count > 0 && <em>{bookCopy.left(need - count)}</em>}
          </li>
        ))}
      </ol>

      <h4 className={styles.heading}>{bookCopy.stamps}</h4>
      {!full && (
        <p className={styles.how}>
          {bookCopy.look[0]} <span className={styles.mark}>!</span> {promptFor(bookCopy.look[1], playsByTouch())}
        </p>
      )}
      <ul className={styles.stamps}>
        {STAMP_PLACES.map((p) => {
          const have = earned.includes(p) && !waiting.includes(p);
          return (
            <li key={p} data-have={have} data-fresh={have && fresh.includes(p)}>
              <Stamp art={art} place={p} have={have} />
              <span>
                <strong>{placeCopy[p].name}</strong>
                {have ? (
                  <span className={styles.decor}>
                    {bookCopy.decor} <span>{placeCopy[p].decor}</span>
                  </span>
                ) : (
                  <button type="button" className={styles.go} onClick={() => onGo(p)} aria-label={`${bookCopy.go} ${placeCopy[p].name}`}>
                    {bookCopy.go}
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <p className={styles.note}>{bookCopy.note}</p>
    </ModalShell>
  );
}
