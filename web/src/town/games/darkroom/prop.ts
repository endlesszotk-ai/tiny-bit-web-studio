/** The door in the gallery that leads to the darkroom game. */
import { BRASS, DARK_OAK, OUTLINE, RED, STONE, box, glow, rect, type Ctx } from "../kitArt.ts";

/** A narrow door with a red lamp over it, one tile wide, on the wall that ends at `base`. */
export function drawDarkroomDoor(ctx: Ctx, left: number, base: number, clock: number, reduced: boolean) {
  const lit = reduced || Math.floor(clock * 0.8) % 4 !== 3;
  rect(ctx, OUTLINE, left, base - 36, 16, 36);
  rect(ctx, STONE[2], left + 1, base - 35, 14, 35);
  box(ctx, DARK_OAK, left + 2, base - 33, 12, 33);
  box(ctx, DARK_OAK, left + 4, base - 30, 8, 11);
  box(ctx, DARK_OAK, left + 4, base - 16, 8, 12);
  rect(ctx, BRASS[1], left + 11, base - 17, 2, 2);
  // Red light under the door.
  rect(ctx, lit ? "#e0483c" : RED[2], left + 3, base - 1, 10, 1);
  // The lamp that says someone is printing.
  glow(ctx, "#e0483c", lit ? 0.28 : 0.12, left + 8, base - 40, 9, 8);
  box(ctx, STONE, left + 5, base - 39, 6, 3);
  box(ctx, lit ? ["#e0483c", "#ffb0a0", "#8c2a28"] : RED, left + 5, base - 43, 6, 5);
}
