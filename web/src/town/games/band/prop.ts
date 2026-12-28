/** The object in the inn that starts the band game. */
import { BRASS, CREAM, DARK_OAK, OAK, OUTLINE, PINE, RED, box, rect, steppedEllipse, type Ctx } from "../kitArt.ts";

/** A drum and a lute on a low stage, two tiles wide, standing on `base`. */
export function drawBandstand(ctx: Ctx, left: number, base: number) {
  box(ctx, DARK_OAK, left, base - 7, 32, 7);
  box(ctx, PINE, left, base - 10, 32, 5);
  for (let x = left + 7; x < left + 30; x += 8) rect(ctx, "#8f5f40", x, base - 9, 1, 3);
  // Drum: a red shell between brass hoops under a cream skin.
  box(ctx, RED, left + 2, base - 21, 14, 13);
  rect(ctx, BRASS[0], left + 3, base - 11, 12, 1);
  for (const x of [5, 9, 13]) rect(ctx, BRASS[1], left + x, base - 17, 1, 6);
  steppedEllipse(ctx, OUTLINE, left + 9, base - 21, 8, 4);
  steppedEllipse(ctx, CREAM[0], left + 9, base - 21, 6, 2);
  // Lute, leaning on its stand.
  box(ctx, DARK_OAK, left + 23, base - 31, 4, 14);
  rect(ctx, BRASS[1], left + 22, base - 30, 1, 2);
  rect(ctx, BRASS[1], left + 27, base - 28, 1, 2);
  steppedEllipse(ctx, OUTLINE, left + 25, base - 15, 6, 8);
  steppedEllipse(ctx, OAK[1], left + 25, base - 15, 5, 6);
  steppedEllipse(ctx, OUTLINE, left + 25, base - 16, 2, 2);
  rect(ctx, CREAM[1], left + 25, base - 29, 1, 19);
}
