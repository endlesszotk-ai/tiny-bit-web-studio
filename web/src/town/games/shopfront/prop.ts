/** The object on the shop's counter that starts the shopfront game. */
import { BRASS, CREAM, OAK, OUTLINE, PINE, RED, box, rect, type Ctx } from "../kitArt.ts";

/** A model of a little shop, two tiles wide, standing on the counter line `top`. */
export function drawModelShop(ctx: Ctx, left: number, top: number) {
  box(ctx, CREAM, left + 4, top - 16, 24, 16);
  // The board, with a heart of gold on it.
  box(ctx, OAK, left + 6, top - 24, 20, 7);
  rect(ctx, BRASS[1], left + 14, top - 22, 4, 3);
  // The awning, in stripes.
  rect(ctx, OUTLINE, left + 2, top - 17, 28, 5);
  for (let i = 0; i < 13; i += 1) rect(ctx, i % 2 ? CREAM[1] : RED[0], left + 3 + i * 2, top - 16, 2, 3);
  // Window and door.
  box(ctx, ["#83b2f0", "#d9f0ff", "#3c74c4"], left + 7, top - 11, 10, 8);
  box(ctx, PINE, left + 19, top - 11, 7, 11);
  rect(ctx, BRASS[0], left + 23, top - 6, 1, 2);
}
