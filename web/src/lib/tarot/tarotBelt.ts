export const BELT_CARD_COUNT = 78;
export const BELT_CARD_W = 96;
export const BELT_CARD_H = 160;
export const BELT_GAP = 10;
export const BELT_PITCH = BELT_CARD_W + BELT_GAP;
export const BELT_LOOP_W = BELT_CARD_COUNT * BELT_PITCH;
export const BELT_SPEED_PX_PER_SEC = 62;
export const BELT_DRAG_THRESHOLD_PX = 9;
export const BELT_FLY_MS = 420;
export const BELT_FINISH_DELAY_MS = 650;
export const BELT_SHUFFLE_MS = 1900;
export const BELT_SHUFFLE_REDUCED_MS = 700;
export const BELT_REVEAL_FLIP_MS = 620;
export const BELT_REVEAL_TEXT_DELAY_MS = 430;

export interface BeltMetrics {
  cardW: number;
  pitch: number;
  loopW: number;
}

export function getBeltMetrics(cardW: number): BeltMetrics {
  const safeW = Number.isFinite(cardW) && cardW > 0 ? cardW : BELT_CARD_W;
  const pitch = safeW + BELT_GAP;
  return {
    cardW: safeW,
    pitch,
    loopW: BELT_CARD_COUNT * pitch,
  };
}

export interface BeltCardLayout {
  x: number;
  y: number;
  rotDeg: number;
  visible: boolean;
}

export function normalizeBeltOffset(offset: number, loopW = BELT_LOOP_W): number {
  let wrapped = offset % loopW;
  if (wrapped < 0) {
    wrapped += loopW;
  }
  return wrapped;
}

export function getBeltCardLayout(
  index: number,
  offset: number,
  viewportWidth: number,
  loopW = BELT_LOOP_W,
  pitch = BELT_PITCH,
  cardW = BELT_CARD_W
): BeltCardLayout {
  const vw = Math.max(viewportWidth, 1);
  const center = vw / 2;

  let x = (index * pitch + offset) % loopW;
  if (x < 0) x += loopW;
  if (x > loopW - pitch * 2) x -= loopW;

  const visible = !(x < -pitch - 20 || x > vw + 20);
  const cardCenter = x + cardW / 2;
  const t = Math.max(-1, Math.min(1, (cardCenter - center) / center));

  return {
    x,
    y: t * t * 14,
    rotDeg: t * 3,
    visible,
  };
}

export function isBeltTap(movedPx: number): boolean {
  return movedPx < BELT_DRAG_THRESHOLD_PX;
}

export function getCenteredBeltOffset(
  index: number,
  viewportWidth: number,
  loopW = BELT_LOOP_W,
  pitch = BELT_PITCH,
  cardW = BELT_CARD_W
): number {
  return normalizeBeltOffset(viewportWidth / 2 - cardW / 2 - index * pitch, loopW);
}

export function getBeltIndexAtCenter(
  offset: number,
  viewportWidth: number,
  total = BELT_CARD_COUNT,
  pitch = BELT_PITCH,
  cardW = BELT_CARD_W
): number {
  const raw = Math.round((viewportWidth / 2 - cardW / 2 - offset) / pitch);
  return ((raw % total) + total) % total;
}

export function getNextUntakenIndex(
  currentIndex: number,
  dir: 1 | -1,
  taken: ReadonlySet<number>,
  total = BELT_CARD_COUNT
): number | null {
  for (let step = 1; step <= total; step += 1) {
    const next = (currentIndex + dir * step + total) % total;
    if (!taken.has(next)) {
      return next;
    }
  }
  return null;
}

export function getInitialCursorIndex(
  offset: number,
  viewportWidth: number,
  taken: ReadonlySet<number>,
  total = BELT_CARD_COUNT,
  pitch = BELT_PITCH,
  cardW = BELT_CARD_W
): number | null {
  const centered = getBeltIndexAtCenter(offset, viewportWidth, total, pitch, cardW);
  if (!taken.has(centered)) {
    return centered;
  }
  return getNextUntakenIndex(centered, 1, taken, total);
}

export function fillRemainingIndexes(
  picked: readonly number[],
  targetCount: number,
  total = BELT_CARD_COUNT,
  randomInt: (maxExclusive: number) => number = (max) => Math.floor(Math.random() * max)
): number[] {
  const need = targetCount - picked.length;
  if (need <= 0) {
    return [...picked];
  }

  const taken = new Set(picked);
  const available: number[] = [];
  for (let i = 0; i < total; i += 1) {
    if (!taken.has(i)) {
      available.push(i);
    }
  }

  for (let i = available.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const tmp = available[i];
    available[i] = available[j];
    available[j] = tmp;
  }

  return [...picked, ...available.slice(0, need)];
}
