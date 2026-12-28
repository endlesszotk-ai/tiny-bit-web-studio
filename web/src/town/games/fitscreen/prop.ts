/** The object in the guild that starts the fit-to-screen game. */
import { BRASS, CREAM, DARK_OAK, OUTLINE, PINE, STEEL, STONE, box, rect, type Ctx } from "../kitArt.ts";

/** A wide anvil with a small glowing web page on it, two tiles wide, standing on `base`. */
export function drawWebAnvil(ctx: Ctx, left: number, base: number) {
  box(ctx, DARK_OAK, left + 8, base - 8, 16, 8);
  rect(ctx, PINE[0], left + 9, base - 7, 14, 1);
  box(ctx, STONE, left + 10, base - 12, 12, 5);
  box(ctx, STEEL, left + 4, base - 17, 25, 6);
  box(ctx, STEEL, left + 1, base - 16, 5, 3);
  // The page: a bar with three dots, a picture and two lines of text.
  box(ctx, CREAM, left + 7, base - 30, 19, 14);
  rect(ctx, BRASS[0], left + 8, base - 29, 17, 3);
  for (const x of [9, 11, 13]) rect(ctx, OUTLINE, left + x, base - 28, 1, 1);
  rect(ctx, "#4f77c4", left + 9, base - 25, 6, 6);
  rect(ctx, "#8a8070", left + 17, base - 24, 7, 1);
  rect(ctx, "#8a8070", left + 17, base - 22, 5, 1);
  rect(ctx, "#b04a3e", left + 17, base - 20, 4, 2);
}
