/** Small numbers in pixels, for a picture that needs one; the words are always in the page too. */
import { rect, type Ctx } from "./kitArt.ts";

/** 3x5 pixels each; "?" is for a clock that has gone dark. */
const DIGITS: Readonly<Record<string, string>> = {
  "0": "111101101101111",
  "1": "010110010010111",
  "2": "111001111100111",
  "3": "111001111001111",
  "4": "101101111001001",
  "5": "111100111001111",
  "6": "111100111101111",
  "7": "111001010010010",
  "8": "111101111101111",
  "9": "111101111001111",
  "?": "111001011000010",
  "+": "000010111010000",
};

/** Whole numbers in pixel digits, centred on `cx`. */
export function digits(ctx: Ctx, color: string, text: string, cx: number, y: number, size: number) {
  let x = Math.round(cx - ((text.length * 4 - 1) * size) / 2);
  for (const c of text) {
    const bits = DIGITS[c] ?? "";
    for (let i = 0; i < bits.length; i += 1) if (bits[i] === "1") rect(ctx, color, x + (i % 3) * size, y + Math.floor(i / 3) * size, size, size);
    x += 4 * size;
  }
}
