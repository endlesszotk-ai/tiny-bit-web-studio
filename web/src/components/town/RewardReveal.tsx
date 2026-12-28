"use client";

/**
 * Four-step reward reveal after lighting the festival lanterns (W-31 1B):
 * 1) festival outfit with hand lantern, 2) wanted poster with shadowed partner,
 * 3) scratched "do not press" button, 4) playable tuxedo cat hero reveal.
 */
import { useEffect, useRef, useState } from "react";
import { isTopModal, trapTabKey } from "@/lib/focusTrap";
import styles from "./RewardReveal.module.css";
import { drawsOnCpu } from "./cpuCanvas";
import { useWantedPoster } from "./useWantedPoster";
import { posterCopy, revealCopy } from "@/data/lanternQuest";
import { honoraryCopy } from "@/data/stampBook";
import { heroSprite } from "@/town/festivalOutfit";
import { drawHandLantern, handLanternAt } from "@/town/handLantern";
import { lanternGlow } from "@/town/lanternDecor";
import { LANTERN_POSTER } from "@/town/lanternPoster";
import type { TownArt } from "@/town/townArt";
import { CAT_HERO_SPRITE } from "@/town/townCast";
import { drawActorOnly } from "@/town/townRenderer";
import { townAudio } from "@/town/townSound";

type Step = 0 | 1 | 2 | 3;

export interface RewardRevealProps {
  art: TownArt;
  heroIndex: number;
  name: string;
  nick: string;
  reducedMotion: boolean;
  onOutfit: () => void;
  onPlayCat: () => void;
  onDone: () => void;
}

export default function RewardReveal({
  art,
  heroIndex,
  name,
  nick,
  reducedMotion,
  onOutfit,
  onPlayCat,
  onDone,
}: RewardRevealProps) {
  const [step, setStep] = useState<Step>(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const primaryRef = useRef<HTMLButtonElement | null>(null);
  const posterRef = useRef<HTMLCanvasElement | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const { save, picture } = useWantedPoster(posterRef, {
    art,
    heroIndex,
    name,
    nick,
    known: false,
    shown: step === 1,
  });

  // Focus the active step's main button whenever the step changes.
  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
    if (step === 3) townAudio.play("meow");
  }, [step]);

  // Keyboard trap inside the dialog, Escape to skip/close, ignore repeated Enter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const root = rootRef.current;
      if (!root || !isTopModal(root)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onDoneRef.current();
        return;
      }
      if (e.key === "Enter" && e.repeat) {
        e.preventDefault();
        return;
      }
      if (e.key === "Tab") {
        trapTabKey(e, root);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const copy =
    step === 0
      ? revealCopy.outfit
      : step === 1
        ? revealCopy.wanted
        : step === 2
          ? revealCopy.claw
          : revealCopy.cat;

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className={styles.root}
      role="dialog"
      aria-modal="true"
      aria-label={revealCopy.label}
    >
      <button type="button" className={styles.leave} onClick={onDone}>
        {revealCopy.skip}
      </button>

      <div className={styles.stage}>
        <div className={styles.header} role="status">
          <h2 className={styles.title}>{copy.title}</h2>
          <p className={styles.line}>{copy.line}</p>
        </div>

        {step === 0 && (
          <>
            <OutfitPreview art={art} heroIndex={heroIndex} reducedMotion={reducedMotion} />
            <div className={styles.actions}>
              <button
                ref={primaryRef}
                type="button"
                className={styles.primaryBtn}
                onClick={() => {
                  onOutfit();
                  setStep(1);
                }}
              >
                {revealCopy.outfit.yes}
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setStep(1)}
              >
                {revealCopy.next}
              </button>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div className={styles.posterWrap}>
              <canvas
                ref={posterRef}
                width={LANTERN_POSTER.w}
                height={LANTERN_POSTER.h}
                className={`${styles.posterCanvas} ${reducedMotion ? styles.posterStill : ""}`}
                role="img"
                aria-label={posterCopy.alt}
              />
            </div>
            <div className={styles.actions}>
              <button
                ref={primaryRef}
                type="button"
                className={styles.primaryBtn}
                onClick={() => void save()}
              >
                {picture?.saved ? honoraryCopy.saved : revealCopy.wanted.yes}
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setStep(2)}
              >
                {revealCopy.next}
              </button>
            </div>
            {picture && !picture.saved && (
              <div className={styles.fallback}>
                <p className={styles.holdText}>{honoraryCopy.hold}</p>
                {/* eslint-disable-next-line @next/next/no-img-element -- a picture made here, in memory */}
                <img className={styles.holdImg} src={picture.url} alt={posterCopy.alt} />
              </div>
            )}
          </>
        )}

        {step === 2 && (
          <div className={styles.clawWrap}>
            <button
              ref={primaryRef}
              type="button"
              className={styles.clawBtn}
              onClick={() => {
                townAudio.play("scratch");
                setStep(3);
              }}
            >
              <svg
                className={styles.clawMarks}
                viewBox="0 0 280 110"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M42 12 L106 98 M66 8 L130 94 M92 14 L156 100"
                  stroke="#2a1610"
                  strokeWidth="8"
                  strokeLinecap="round"
                  opacity="0.72"
                />
                <path
                  d="M46 12 L110 98 M70 8 L134 94 M96 14 L160 100"
                  stroke="#f0b44a"
                  strokeWidth="2"
                  strokeLinecap="round"
                  opacity="0.65"
                />
              </svg>
              <span className={styles.clawLabel}>{revealCopy.claw.yes}</span>
            </button>
            <p className={styles.hint}>{revealCopy.claw.hint}</p>
          </div>
        )}

        {step === 3 && (
          <>
            <CatHeroPreview art={art} reducedMotion={reducedMotion} />
            <div className={styles.actions}>
              <button
                ref={primaryRef}
                type="button"
                className={styles.primaryBtn}
                onClick={onPlayCat}
              >
                {revealCopy.cat.yes}
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={onDone}
              >
                {revealCopy.cat.no}
              </button>
            </div>
          </>
        )}

        <div className={styles.dots} aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`${styles.dot} ${step === i ? styles.dotActive : ""}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Integer-scaled preview of the current hero wearing the festival outfit and holding the glowing lantern. */
function OutfitPreview({
  art,
  heroIndex,
  reducedMotion,
}: {
  art: TownArt;
  heroIndex: number;
  reducedMotion: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d", { willReadFrequently: drawsOnCpu() });
    if (!c || !ctx) return;
    let raf = 0;
    const start = performance.now();
    const sprite = heroSprite(art, heroIndex, true);
    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const bob = reducedMotion ? 0 : Math.floor(t * 2) % 2;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(4, 0, 0, 4, 0, 0);
      const pos = handLanternAt(10, 10, "down", bob);
      lanternGlow(ctx, pos.x + 3, pos.y + 3, 12, 0.55);
      drawActorOnly(ctx, art, sprite, "down", !reducedMotion, t, 10, 10, 0, reducedMotion);
      drawHandLantern(ctx, pos.x, pos.y);
      if (!reducedMotion) raf = requestAnimationFrame(draw);
    };
    draw(start);
    return () => cancelAnimationFrame(raf);
  }, [art, heroIndex, reducedMotion]);

  return (
    <canvas
      ref={ref}
      width={144}
      height={144}
      className={styles.spriteCanvas}
      aria-hidden="true"
    />
  );
}

/** Integer-scaled Cat-Hero shaking the treat bag (cols 16-19; col 0 when reducedMotion). */
function CatHeroPreview({ art, reducedMotion }: { art: TownArt; reducedMotion: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d", { willReadFrequently: drawsOnCpu() });
    if (!c || !ctx) return;
    const im = art.img[`puny:${CAT_HERO_SPRITE.sheet}`];
    if (!im) return;
    let raf = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const col = reducedMotion ? 0 : 16 + (Math.floor(t * 8) % 4);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(4, 0, 0, 4, 0, 0);
      lanternGlow(ctx, 18, 18, 18, 0.5);
      ctx.drawImage(im, col * 32, 0, 32, 32, 2, 2, 32, 32);
      if (!reducedMotion) raf = requestAnimationFrame(draw);
    };
    draw(start);
    return () => cancelAnimationFrame(raf);
  }, [art, reducedMotion]);

  return (
    <canvas
      ref={ref}
      width={144}
      height={144}
      className={styles.spriteCanvas}
      aria-hidden="true"
    />
  );
}
