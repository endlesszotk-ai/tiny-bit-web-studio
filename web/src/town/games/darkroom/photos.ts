/**
 * The Owner's film photos that can be printed in the darkroom: already in the
 * public gallery, nobody in them, and with a corner (`test`, in 120x80 pixels)
 * that shows black, white and detail at once, for the test prints.
 */
export const PHOTO_W = 120;
export const PHOTO_H = 80;
export const TEST_W = 30;
export const TEST_H = 44;

export interface DarkroomPhoto {
  /** Frame and picture number in web/public/gallery. */
  file: string;
  test: { x: number; y: number };
}

export const DARKROOM_PHOTOS: readonly DarkroomPhoto[] = [
  { file: "frame-3/06", test: { x: 66, y: 18 } },
  { file: "frame-8/04", test: { x: 14, y: 16 } },
  { file: "frame-5/01", test: { x: 46, y: 30 } },
  { file: "frame-6/01", test: { x: 40, y: 20 } },
  { file: "frame-8/03", test: { x: 8, y: 36 } },
  { file: "frame-8/07", test: { x: 14, y: 28 } },
];
