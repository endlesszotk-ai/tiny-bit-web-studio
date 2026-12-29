"use client";

import { useEffect, useRef, useState } from "react";
import { TarotSheet } from "./TarotSheet";
import styles from "./TarotTentScene.module.css";
import { saveCard } from "@/components/town/games/saveCard";
import type { DrawnCard } from "@/data/tarotDeck";
import {
  SHARE_ALT_TEXT,
  SHARE_CARD_H,
  SHARE_CARD_W,
  SHARE_CREDIT_TEXT,
  SHARE_ERROR_LABEL,
  SHARE_ESSENCE_LABEL,
  SHARE_EXIT_LABEL,
  SHARE_FILE_NAME,
  SHARE_HOLD_LABEL,
  SHARE_PREPARING_LABEL,
  SHARE_SAVED_LABEL,
  SHARE_SAVE_LABEL,
  computeShareLayout,
  wrapThaiText,
} from "@/lib/tarot/tarotShareLayout";
import type { ShareBox, ShareCardRect } from "@/lib/tarot/tarotShareLayout";
import {
  TAROT_ATLAS_URL,
  TAROT_CARD_H,
  TAROT_CARD_W,
  TAROT_ORIENTATION_LABELS,
  TAROT_UI_TITLE,
} from "@/lib/tarot/tarotUi";
import type { TarotCardMeta } from "./TarotSpreadBoard";

const COLOR_BG = "#120b14";
const COLOR_CLOTH = "#5c1520";
const COLOR_RED = "#a32d33";
const COLOR_GOLD = "#e9b75a";
const COLOR_PAPER = "#f4ebd8";
const COLOR_CRYSTAL = "#8fe0dc";
const COLOR_SURFACE = "#1d1221";
const COLOR_REVERSED = "#f0a3a0";

export interface TarotShareCardProps {
  cards: readonly DrawnCard[];
  cardsMeta: ReadonlyMap<number, TarotCardMeta>;
  essenceCard: { cardId: number; nameTh: string; suitLabel: string };
  headline: string;
  closingAdvice: string;
  onReset: () => void;
  onClose: () => void;
}

function firstFontFamily(raw: string, fallback: string): string {
  const first = raw.split(",")[0]?.trim();
  return first !== undefined && first.length > 0 ? first : fallback;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function drawCardFrame(
  ctx: CanvasRenderingContext2D,
  atlas: HTMLImageElement,
  rect: ShareCardRect,
  badge: ShareBox | null,
  reversed: boolean,
  nameTh: string,
  pixelFont: string,
  bodyFont: string
): void {
  const borderColor = rect.featured ? COLOR_CRYSTAL : COLOR_GOLD;

  // Card backing & frame
  ctx.fillStyle = COLOR_SURFACE;
  ctx.fillRect(rect.frame.x, rect.frame.y, rect.frame.w, rect.frame.h);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = rect.featured ? 6 : 4;
  ctx.strokeRect(rect.frame.x, rect.frame.y, rect.frame.w, rect.frame.h);

  // Pixel art card face from atlas (nearest-neighbour)
  const { src } = rect;
  ctx.save();
  const prevSmoothing = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  if (reversed) {
    ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
    ctx.rotate(Math.PI);
    ctx.drawImage(
      atlas,
      src.x,
      src.y,
      TAROT_CARD_W,
      TAROT_CARD_H,
      -rect.w / 2,
      -rect.h / 2,
      rect.w,
      rect.h
    );
  } else {
    ctx.drawImage(
      atlas,
      src.x,
      src.y,
      TAROT_CARD_W,
      TAROT_CARD_H,
      rect.x,
      rect.y,
      rect.w,
      rect.h
    );
  }
  ctx.imageSmoothingEnabled = prevSmoothing;
  ctx.restore();

  const centerX = rect.x + rect.w / 2;

  if (badge !== null) {
    ctx.fillStyle = COLOR_RED;
    ctx.fillRect(badge.x, badge.y, badge.w, badge.h);
    ctx.font = `700 22px ${bodyFont}`;
    ctx.fillStyle = COLOR_PAPER;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(SHARE_ESSENCE_LABEL, badge.x + badge.w / 2, badge.y + badge.h / 2 + 1);
  }

  // Thai card name (pixel font)
  ctx.font = `400 ${rect.label.nameSize}px ${pixelFont}`;
  ctx.fillStyle = COLOR_GOLD;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const nameLine =
    wrapThaiText(nameTh, rect.label.maxNameW, 1, (s) => ctx.measureText(s).width)[0] ?? nameTh;
  ctx.fillText(nameLine, centerX, rect.label.nameY);

  // Orientation text (upright / reversed)
  if (rect.label.orientationY !== null && rect.label.orientationSize !== null) {
    const orientationText = reversed
      ? TAROT_ORIENTATION_LABELS.reversed
      : TAROT_ORIENTATION_LABELS.upright;
    ctx.font = `600 ${rect.label.orientationSize}px ${bodyFont}`;
    ctx.fillStyle = reversed ? COLOR_REVERSED : COLOR_CRYSTAL;
    ctx.fillText(orientationText, centerX, rect.label.orientationY);
  }
}

export function TarotShareCard({
  cards,
  cardsMeta,
  essenceCard,
  headline,
  closingAdvice,
  onReset,
  onClose,
}: TarotShareCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const savingRef = useRef(false);
  const [drawing, setDrawing] = useState(true);
  const [saving, setSaving] = useState(false);
  const [picture, setPicture] = useState<{ url: string; saved: boolean } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (picture !== null) {
        URL.revokeObjectURL(picture.url);
      }
    };
  }, [picture]);

  useEffect(() => {
    let active = true;
    setDrawing(true);
    setPicture(null);
    setPreviewOpen(false);
    setErrorText(null);

    const draw = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const css = getComputedStyle(document.body);
      const pixelFont = firstFontFamily(css.getPropertyValue("--font-thai-pixel").trim(), "sans-serif");
      const bodyFont = firstFontFamily(css.getPropertyValue("--font-plex-thai").trim(), "sans-serif");

      const layout = computeShareLayout(
        cards.map((c) => ({ position: c.position, cardId: c.cardId })),
        essenceCard.cardId
      );

      const fontsReadyPromise = document.fonts.ready;
      const results = await Promise.allSettled([
        document.fonts.load(`400 44px ${pixelFont}`, "ซุ้มพ่อหมอ"),
        document.fonts.load(`400 22px ${pixelFont}`, "กข"),
        document.fonts.load(`700 34px ${bodyFont}`, "คำทำนาย กข"),
        document.fonts.load(`600 24px ${bodyFont}`, "ตั้งตรงกลับหัว"),
        document.fonts.load(`400 28px ${bodyFont}`, "คำแนะนำ กข"),
        fontsReadyPromise,
        loadImage(TAROT_ATLAS_URL),
      ]);

      if (!active) return;

      const atlasResult = results[results.length - 1];
      if (atlasResult === undefined || atlasResult.status !== "fulfilled") {
        setErrorText(SHARE_ERROR_LABEL);
        setDrawing(false);
        return;
      }
      const atlas = atlasResult.value as HTMLImageElement;

      // Background & decorative dark-candle border
      ctx.fillStyle = COLOR_BG;
      ctx.fillRect(0, 0, SHARE_CARD_W, SHARE_CARD_H);

      ctx.strokeStyle = COLOR_CLOTH;
      ctx.lineWidth = 20;
      ctx.strokeRect(24, 24, SHARE_CARD_W - 48, SHARE_CARD_H - 48);

      ctx.strokeStyle = COLOR_GOLD;
      ctx.lineWidth = 4;
      ctx.strokeRect(42, 42, SHARE_CARD_W - 84, SHARE_CARD_H - 84);

      // Header accent bar
      ctx.fillStyle = COLOR_RED;
      ctx.fillRect(46, 46, SHARE_CARD_W - 92, 12);

      // Title (pixel font)
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.font = `400 44px ${pixelFont}`;
      ctx.fillStyle = COLOR_GOLD;
      ctx.fillText(TAROT_UI_TITLE, SHARE_CARD_W / 2, layout.title.y);

      // Date (body font, th-TH)
      const dateStr = new Date().toLocaleDateString("th-TH", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
      ctx.font = `500 26px ${bodyFont}`;
      ctx.fillStyle = COLOR_CRYSTAL;
      ctx.fillText(dateStr, SHARE_CARD_W / 2, layout.date.y);

      // Divider
      ctx.fillStyle = COLOR_GOLD;
      ctx.fillRect(layout.divider.x, layout.divider.y, layout.divider.w, layout.divider.h);

      // Cards
      const cardMap = new Map<number, DrawnCard>();
      for (const card of cards) {
        cardMap.set(card.position, card);
      }

      for (const rect of layout.cards) {
        const drawn = rect.position !== null ? cardMap.get(rect.position) : undefined;
        const meta = cardsMeta.get(rect.cardId);
        drawCardFrame(
          ctx,
          atlas,
          rect,
          null,
          drawn?.reversed ?? false,
          meta?.nameTh ?? `ไพ่ ${rect.cardId}`,
          pixelFont,
          bodyFont
        );
      }

      if (layout.essenceCard !== null) {
        drawCardFrame(
          ctx,
          atlas,
          layout.essenceCard,
          layout.essenceBadge,
          false,
          essenceCard.nameTh,
          pixelFont,
          bodyFont
        );
      }

      // Text panel (headline + closingAdvice; user question is intentionally NOT drawn)
      const { x: panelX, y: panelY, w: panelW, h: panelH } = layout.panel;
      ctx.fillStyle = COLOR_SURFACE;
      ctx.fillRect(panelX, panelY, panelW, panelH);
      ctx.strokeStyle = COLOR_GOLD;
      ctx.lineWidth = 4;
      ctx.strokeRect(panelX, panelY, panelW, panelH);

      const textPadX = 48;
      const textMaxW = panelW - textPadX * 2;

      ctx.textAlign = "center";
      ctx.textBaseline = "top";

      // Headline
      ctx.font = `700 36px ${bodyFont}`;
      ctx.fillStyle = COLOR_GOLD;
      const headlineLines = wrapThaiText(headline, textMaxW, 3, (s) => ctx.measureText(s).width);
      let cursorY = panelY + 46;
      for (const line of headlineLines) {
        ctx.fillText(line, SHARE_CARD_W / 2, cursorY);
        cursorY += 54;
      }

      // Thin divider between headline and closing advice
      cursorY += 14;
      ctx.fillStyle = COLOR_CRYSTAL;
      ctx.fillRect(SHARE_CARD_W / 2 - 120, cursorY, 240, 4);
      cursorY += 32;

      // Closing advice
      ctx.font = `400 28px ${bodyFont}`;
      ctx.fillStyle = COLOR_PAPER;
      const adviceLines = wrapThaiText(closingAdvice, textMaxW, 5, (s) => ctx.measureText(s).width);
      for (const line of adviceLines) {
        ctx.fillText(line, SHARE_CARD_W / 2, cursorY);
        cursorY += 44;
      }

      // Bottom credit
      ctx.font = `500 24px ${bodyFont}`;
      ctx.fillStyle = COLOR_CRYSTAL;
      ctx.fillText(SHARE_CREDIT_TEXT, SHARE_CARD_W / 2, layout.credit.y);

      setDrawing(false);
    };

    void draw();

    return () => {
      active = false;
    };
  }, [cards, cardsMeta, closingAdvice, essenceCard.cardId, essenceCard.nameTh, headline]);

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas || drawing || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setErrorText(null);
    try {
      const result = await saveCard(canvas, SHARE_FILE_NAME);
      if (result !== null) {
        setPicture(result);
        setPreviewOpen(!result.saved);
      }
    } catch {
      setErrorText(SHARE_ERROR_LABEL);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className={styles.shareBlock}>
      <canvas
        ref={canvasRef}
        width={SHARE_CARD_W}
        height={SHARE_CARD_H}
        className={styles.shareCanvas}
        aria-hidden="true"
      />

      {errorText !== null && (
        <p className={styles.shareStatus} role="status">
          {errorText}
        </p>
      )}

      <div className={styles.resultActions}>
        <button
          type="button"
          className={`${styles.secondaryButton} ${styles.saveButton}`}
          disabled={drawing || saving}
          onClick={() => void handleSave()}
        >
          {drawing
            ? SHARE_PREPARING_LABEL
            : picture?.saved
              ? SHARE_SAVED_LABEL
              : SHARE_SAVE_LABEL}
        </button>
        <div className={styles.shareSecondaryRow}>
          <button type="button" className={styles.secondaryButton} onClick={onReset}>
            เริ่มใหม่
          </button>
          <button type="button" className={styles.secondaryButton} onClick={onClose}>
            {SHARE_EXIT_LABEL}
          </button>
        </div>
      </div>

      <TarotSheet
        isOpen={previewOpen && picture !== null && !picture.saved}
        titleId="tarot-share-sheet-title"
        title="ภาพผลคำทำนาย"
        onClose={() => setPreviewOpen(false)}
      >
        {picture !== null && !picture.saved && (
          <div className={styles.sheetPreviewBody}>
            <p className={styles.shareStatus} role="status">
              {SHARE_HOLD_LABEL}
            </p>
            <img className={styles.shareImage} src={picture.url} alt={SHARE_ALT_TEXT} />
          </div>
        )}
      </TarotSheet>
    </div>
  );
}
