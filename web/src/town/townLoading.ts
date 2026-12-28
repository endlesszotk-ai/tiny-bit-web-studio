/**
 * Lab town loading screen timing (pure, so node --test can check it). The
 * screen lasts about three seconds and waits longer only while the art is
 * really still loading.
 */

/** The Owner's own example lines, in their order. */
export const LOADING_LINES: readonly string[] = [
  "กำลังโหลดทรัพยากร",
  "กำลังโหลดสิ่งก่อสร้าง",
  "กำลังเติมกาแฟ",
  "กำลังเติมแมว",
  "กำลังเติมกาแฟแก้วที่สอง",
];

/** Owner, 2026-12-17: "ฉากโหลดเข้าเว็บเพิ่มเป็น 3 วิ". */
export const LOADING_MS = 3000;

/** Progress 0–1: time-based, held just short of full until the art is in. */
export function loadingProgress(elapsedMs: number, artReady: boolean): number {
  const t = Math.min(1, Math.max(0, elapsedMs / LOADING_MS));
  return artReady ? t : Math.min(t, 0.95);
}

export function loadingLineIndex(elapsedMs: number): number {
  const per = LOADING_MS / LOADING_LINES.length;
  return Math.min(LOADING_LINES.length - 1, Math.max(0, Math.floor(elapsedMs / per)));
}
