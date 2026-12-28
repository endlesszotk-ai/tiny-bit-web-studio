/** The object in the library that starts the orders game. */
import { BRASS, OUTLINE, glow, rect, type Ctx } from "../kitArt.ts";

const PAPER = "#fff3cf";
const INK = "#86704a";

/** An open order book with slips sticking out and a counter bell, in the middle of the three-tile reading table that stands on `base`. */
export function drawOrderBook(ctx: Ctx, left: number, base: number, clock: number, reduced: boolean) {
  const x = left + 10;
  const y = base - 20;
  glow(ctx, "#ffe6a0", 0.2, x + 14, y + 4, 17, 9);
  // The book, two pages.
  rect(ctx, OUTLINE, x, y, 19, 11);
  rect(ctx, "#a04a52", x + 1, y + 1, 17, 9);
  rect(ctx, PAPER, x + 2, y, 7, 9);
  rect(ctx, PAPER, x + 10, y, 7, 9);
  for (const dy of [2, 4, 6]) {
    rect(ctx, INK, x + 3, y + dy, dy === 6 ? 3 : 5, 1);
    rect(ctx, INK, x + 11, y + dy, dy === 4 ? 3 : 5, 1);
  }
  rect(ctx, "#d0503f", x + 14, y + 6, 2, 1);
  // The bell rings now and then: another order.
  const ring = !reduced && clock % 2.4 < 0.35 ? (Math.floor(clock * 20) % 2 ? 1 : -1) : 0;
  const bx = x + 22 + ring;
  rect(ctx, OUTLINE, bx + 2, y + 1, 2, 2);
  rect(ctx, OUTLINE, bx, y + 3, 6, 6);
  rect(ctx, BRASS[0], bx + 1, y + 4, 4, 4);
  rect(ctx, BRASS[1], bx + 1, y + 4, 1, 2);
  rect(ctx, OUTLINE, x + 21, y + 8, 8, 2);
}
