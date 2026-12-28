import { THAI_RUN, splitThai } from "../thai/breakThai.ts";
import { TAROT_CARD_H, TAROT_CARD_W, getAtlasCell } from "./tarotUi.ts";
import type { AtlasCell } from "./tarotUi.ts";

export const SHARE_CARD_W = 1080;
export const SHARE_CARD_H = 1920;

export const SHARE_ESSENCE_LABEL = "ไพ่แก่นแท้";
export const SHARE_CREDIT_TEXT = "Tiny Bit Web Studio · เมืองพิกเซล";
export const SHARE_SAVE_LABEL = "บันทึกการ์ดคำทำนาย";
export const SHARE_SAVED_LABEL = "บันทึกแล้ว";
export const SHARE_HOLD_LABEL = "กดค้างที่รูปเพื่อบันทึก";
export const SHARE_ERROR_LABEL = "บันทึกการ์ดไม่สำเร็จ ลองอีกครั้ง";
export const SHARE_EXIT_LABEL = "ออกจากเต็นท์";
export const SHARE_ALT_TEXT = "การ์ดคำทำนายไพ่ทาโรต์";
export const SHARE_FILE_NAME = "tinybit-tarot.png";
export const SHARE_PREPARING_LABEL = "กำลังเตรียมการ์ด...";

export interface ShareCardInput {
  position: number;
  cardId: number;
}

export interface ShareBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ShareLabelLayout {
  rect: ShareBox;
  nameY: number;
  nameSize: number;
  orientationY: number | null;
  orientationSize: number | null;
  maxNameW: number;
}

export interface ShareCardRect {
  position: number | null;
  cardId: number;
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
  src: AtlasCell;
  featured: boolean;
  frame: ShareBox;
  label: ShareLabelLayout;
}

export interface ShareLayout {
  width: number;
  height: number;
  title: ShareBox;
  date: ShareBox;
  divider: ShareBox;
  cards: ShareCardRect[];
  essenceCard: ShareCardRect | null;
  essenceBadge: ShareBox | null;
  panel: ShareBox;
  credit: ShareBox;
}

export const SHARE_FRAME_PAD = 6;
export const SHARE_BADGE_W = 180;
export const SHARE_BADGE_H = 38;
export const SHARE_BADGE_GAP = 18;
export const SHARE_LABEL_OFFSET_Y = 12;

export const SHARE_TITLE_BAND: ShareBox = { x: 84, y: 86, w: SHARE_CARD_W - 168, h: 52 };
export const SHARE_DATE_BAND: ShareBox = { x: 84, y: 152, w: SHARE_CARD_W - 168, h: 34 };
export const SHARE_DIVIDER_BAND: ShareBox = { x: 140, y: 198, w: SHARE_CARD_W - 280, h: 3 };
export const SHARE_PANEL_RECT: ShareBox = {
  x: 84,
  y: 1280,
  w: SHARE_CARD_W - 84 * 2,
  h: 490,
};
export const SHARE_CREDIT_BAND: ShareBox = { x: 84, y: 1814, w: SHARE_CARD_W - 168, h: 32 };

function makeRect(
  position: number | null,
  cardId: number,
  x: number,
  y: number,
  scale: number,
  featured: boolean,
  isSmallGrid: boolean,
  maxNameW: number
): ShareCardRect {
  const w = TAROT_CARD_W * scale;
  const h = TAROT_CARD_H * scale;
  const frame: ShareBox = {
    x: x - SHARE_FRAME_PAD,
    y: y - SHARE_FRAME_PAD,
    w: w + SHARE_FRAME_PAD * 2,
    h: h + SHARE_FRAME_PAD * 2,
  };

  const nameSize = isSmallGrid ? 16 : featured ? 24 : 26;
  const nameLineH = isSmallGrid ? 22 : featured ? 32 : 34;
  const nameY = y + h + SHARE_LABEL_OFFSET_Y;
  const orientationSize = featured ? null : isSmallGrid ? 18 : 22;
  const orientationGap = isSmallGrid ? 8 : 8;
  const orientationLineH = isSmallGrid ? 24 : 28;
  const orientationY = orientationSize !== null ? nameY + nameLineH : null;
  const labelH =
    orientationSize !== null ? nameLineH + orientationGap + orientationLineH - 4 : nameLineH;
  const labelX = x + (w - maxNameW) / 2;

  return {
    position,
    cardId,
    x,
    y,
    w,
    h,
    scale,
    src: getAtlasCell(cardId),
    featured,
    frame,
    label: {
      rect: {
        x: labelX,
        y: nameY,
        w: maxNameW,
        h: labelH,
      },
      nameY,
      nameSize,
      orientationY: orientationY !== null ? orientationY + orientationGap - 4 : null,
      orientationSize,
      maxNameW,
    },
  };
}

/**
 * Computes integer-scaled card rectangles and non-overlapping vertical bands
 * inside a 1080x1920 share canvas.
 * Supports 1, 3, 8, and 10 card spreads; 8 and 10 add a larger featured essence card.
 */
export function computeShareLayout(
  drawnCards: readonly ShareCardInput[],
  essenceCardId: number
): ShareLayout {
  const count = drawnCards.length;
  if (count !== 1 && count !== 3 && count !== 8 && count !== 10) {
    throw new RangeError(`Unsupported share card count: ${count}`);
  }

  const ordered = [...drawnCards].sort((a, b) => a.position - b.position);
  const cards: ShareCardRect[] = [];
  let essenceCard: ShareCardRect | null = null;
  let essenceBadge: ShareBox | null = null;

  if (count === 1) {
    const scale = 7;
    const w = TAROT_CARD_W * scale;
    const x = Math.round((SHARE_CARD_W - w) / 2);
    const y = 380;
    cards.push(makeRect(ordered[0].position, ordered[0].cardId, x, y, scale, false, false, w + 40));
  } else if (count === 3) {
    const scale = 5;
    const w = TAROT_CARD_W * scale;
    const gapX = 60;
    const totalW = 3 * w + 2 * gapX;
    const startX = Math.round((SHARE_CARD_W - totalW) / 2);
    const y = 440;
    for (let i = 0; i < 3; i += 1) {
      cards.push(
        makeRect(
          ordered[i].position,
          ordered[i].cardId,
          startX + i * (w + gapX),
          y,
          scale,
          false,
          false,
          w + 40
        )
      );
    }
  } else {
    const cols = count === 8 ? 4 : 5;
    const scale = 2;
    const w = TAROT_CARD_W * scale;
    const h = TAROT_CARD_H * scale;
    const gapX = count === 8 ? 110 : 84;
    const gapY = 96;
    const maxNameW = w + gapX - 16;
    const totalW = cols * w + (cols - 1) * gapX;
    const startX = Math.round((SHARE_CARD_W - totalW) / 2);
    const startY = 228;

    for (let i = 0; i < count; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      cards.push(
        makeRect(
          ordered[i].position,
          ordered[i].cardId,
          startX + col * (w + gapX),
          startY + row * (h + gapY),
          scale,
          false,
          true,
          maxNameW
        )
      );
    }

    const essenceScale = 5;
    const essenceW = TAROT_CARD_W * essenceScale;
    const essenceX = Math.round((SHARE_CARD_W - essenceW) / 2);
    const essenceY = 800;
    essenceCard = makeRect(
      null,
      essenceCardId,
      essenceX,
      essenceY,
      essenceScale,
      true,
      false,
      essenceW + 120
    );
    essenceBadge = {
      x: Math.round(essenceX + (essenceW - SHARE_BADGE_W) / 2),
      y: essenceY - SHARE_BADGE_GAP - SHARE_BADGE_H,
      w: SHARE_BADGE_W,
      h: SHARE_BADGE_H,
    };
  }

  return {
    width: SHARE_CARD_W,
    height: SHARE_CARD_H,
    title: SHARE_TITLE_BAND,
    date: SHARE_DATE_BAND,
    divider: SHARE_DIVIDER_BAND,
    cards,
    essenceCard,
    essenceBadge,
    panel: SHARE_PANEL_RECT,
    credit: SHARE_CREDIT_BAND,
  };
}

const graphemeSegmenter =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("th", { granularity: "grapheme" })
    : null;

function splitGraphemes(text: string): string[] {
  if (graphemeSegmenter !== null) {
    return Array.from(graphemeSegmenter.segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

function tokenizeForWrap(text: string): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length === 0) return [];

  const tokens: string[] = [];
  const spaceParts = normalized.split(" ");
  for (let p = 0; p < spaceParts.length; p += 1) {
    if (p > 0) tokens.push(" ");
    const part = spaceParts[p];
    let lastIndex = 0;
    for (const match of part.matchAll(THAI_RUN)) {
      const index = match.index ?? 0;
      if (index > lastIndex) {
        tokens.push(part.slice(lastIndex, index));
      }
      const run = match[0];
      const words = splitThai(run);
      if (words !== null) {
        for (const word of words) {
          tokens.push(word);
        }
      } else {
        tokens.push(run);
      }
      lastIndex = index + run.length;
    }
    if (lastIndex < part.length) {
      tokens.push(part.slice(lastIndex));
    }
  }

  return tokens;
}

function expandOversizedTokens(
  tokens: string[],
  maxWidth: number,
  measure: (sample: string) => number
): string[] {
  const expanded: string[] = [];
  for (const token of tokens) {
    if (token === " " || measure(token) <= maxWidth) {
      expanded.push(token);
      continue;
    }
    for (const grapheme of splitGraphemes(token)) {
      expanded.push(grapheme);
    }
  }
  return expanded;
}

/**
 * Wraps Thai and mixed text at splitThai word boundaries (falling back to
 * grapheme clusters when a single token exceeds maxWidth), capping at
 * maxLines and appending an ellipsis when truncated.
 */
export function wrapThaiText(
  text: string,
  maxWidth: number,
  maxLines: number,
  measure: (sample: string) => number
): string[] {
  if (maxLines <= 0) return [];
  const rawTokens = tokenizeForWrap(text);
  if (rawTokens.length === 0) return [];
  const tokens = expandOversizedTokens(rawTokens, maxWidth, measure);

  const lines: string[] = [];
  let current = "";
  let truncated = false;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (current.length === 0 && token === " ") {
      continue;
    }
    const candidate = current + token;
    if (current.length === 0 || measure(candidate) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (lines.length === maxLines - 1) {
      truncated = true;
      break;
    }

    lines.push(current.trimEnd());
    current = token === " " ? "" : token;
  }

  if (truncated) {
    const ellipsis = "…";
    let last = current.trimEnd();
    while (last.length > 0 && measure(last + ellipsis) > maxWidth) {
      const lastTokens = tokenizeForWrap(last);
      if (lastTokens.length <= 1) {
        const graphemes = splitGraphemes(last);
        if (graphemes.length <= 1) {
          last = "";
          break;
        }
        graphemes.pop();
        last = graphemes.join("").trimEnd();
        continue;
      }
      lastTokens.pop();
      last = lastTokens.join("").trimEnd();
    }
    lines.push(last + ellipsis);
  } else if (current.trim().length > 0) {
    lines.push(current.trimEnd());
  }

  return lines;
}
