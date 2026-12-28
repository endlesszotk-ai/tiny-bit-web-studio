/**
 * Makes a slip picture ready to send. Vercel refuses a request body over 4.5 MB before our code
 * runs, and a phone photo can be larger, so a big picture is made smaller on the phone. One that
 * already fits is sent as it is. The server still checks the size and the real bytes.
 */

import { PROOF_EXTENSION } from "../payment-settings/image.ts";

/** Leaves room under Vercel's 4.5 MB for the multipart envelope. */
export const MAX_UPLOAD_BYTES = 4_000_000;
/** Larger files are not opened: a phone may run out of memory. */
const MAX_SOURCE_BYTES = 40_000_000;
/** Enough to read the small print of a slip; about half of a 12-megapixel photo. */
const MAX_PIXELS = 6_000_000;
const JPEG_QUALITY = 0.85;
/** Each further try keeps about half the pixels, so the last one is far below the limit. */
const RETRY_SCALES = [1, 0.7, 0.5, 0.35];

export type SlipProblem = "REQUEST_TOO_LARGE" | "UNSUPPORTED_MEDIA_TYPE" | "SLIP_UNREADABLE";
export type PreparedSlip = { ok: true; file: File } | { ok: false; problem: SlipProblem };

type Size = { width: number; height: number };
type Picture = Size & { toJpeg(size: Size): Promise<Blob | null> };

/**
 * `send` = as it is; `shrink` = draw it again as a smaller JPEG, which also turns HEIC into JPEG on
 * phones that can open it. Some Android pickers give no type: the server judges those by their bytes.
 */
export function slipPlan(file: { size: number; type: string }): "send" | "shrink" | SlipProblem {
  if (file.type !== "" && !file.type.startsWith("image/")) return "UNSUPPORTED_MEDIA_TYPE";
  if (file.size > MAX_SOURCE_BYTES) return "REQUEST_TOO_LARGE";
  const accepted = file.type === "" || Object.hasOwn(PROOF_EXTENSION, file.type);
  return accepted && file.size <= MAX_UPLOAD_BYTES ? "send" : "shrink";
}

/** Limits the number of pixels, not the longest side, so a tall screenshot keeps readable text. */
export function fitPixels({ width, height }: Size, maxPixels: number): Size {
  const scale = Math.min(1, Math.sqrt(maxPixels / (width * height)));
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}

/** `open` draws with the browser; tests replace it. */
export async function prepareSlip(file: File, open: (file: File) => Promise<Picture> = openPicture): Promise<PreparedSlip> {
  const plan = slipPlan(file);
  if (plan === "send") return { ok: true, file };
  if (plan !== "shrink") return { ok: false, problem: plan };
  try {
    const picture = await open(file);
    const first = fitPixels(picture, MAX_PIXELS);
    for (const scale of RETRY_SCALES) {
      const jpeg = await picture.toJpeg({
        width: Math.max(1, Math.floor(first.width * scale)),
        height: Math.max(1, Math.floor(first.height * scale)),
      });
      if (jpeg && jpeg.size <= MAX_UPLOAD_BYTES) {
        return { ok: true, file: new File([jpeg], "slip.jpg", { type: "image/jpeg" }) };
      }
    }
  } catch {
    // Reported below: the file is damaged, or this phone cannot open its format.
  }
  return { ok: false, problem: "SLIP_UNREADABLE" };
}

/** An <img> applies the photo's rotation, so the drawn copy stands upright. */
async function openPicture(file: File): Promise<Picture> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("The picture could not be opened."));
      image.src = url;
    });
    await image.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
  return {
    width: image.naturalWidth,
    height: image.naturalHeight,
    toJpeg: ({ width, height }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) return Promise.resolve(null);
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, width, height);
      return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
    },
  };
}
