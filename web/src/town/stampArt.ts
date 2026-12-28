/** A page stamp of the book: the place's own picture inside an inked ring, or a pale one while it is missing. */
import { drawBuilding, stampBack } from "./games/postcard/card.ts";
import type { StampPlace } from "./stampBook.ts";
import type { TownArt } from "./townArt.ts";

/** Canvas px; shown at half that. */
export const STAMP_SIZE = 128;

const BUG = { back: "#f3e2b0", edge: "#a8741c" } as const;

export function paintBookStamp(ctx: CanvasRenderingContext2D, art: TownArt, place: StampPlace, have: boolean): void {
  const S = STAMP_SIZE;
  const mid = S / 2;
  const { back, edge } = place === "bughunt" ? BUG : stampBack(place);
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  if (place === "bughunt") {
    const bug = art.img["plaza:bughunt:0"];
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bug, mid - bug.width * 3, mid - bug.height * 3, bug.width * 6, bug.height * 6);
  } else drawBuilding(ctx, art, place, 22, 20, S - 44, S - 44);
  if (!have) {
    // Pale, as if not printed yet, but still that building.
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "rgba(226,217,198,0.68)";
    ctx.fillRect(0, 0, S, S);
  }
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = have ? back : "rgba(0,0,0,0)";
  ctx.beginPath();
  ctx.arc(mid, mid, mid - 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
  ctx.strokeStyle = have ? edge : "#a89c84";
  ctx.lineWidth = have ? 6 : 3;
  if (!have) ctx.setLineDash([9, 8]);
  ctx.beginPath();
  ctx.arc(mid, mid, mid - 5, 0, Math.PI * 2);
  ctx.stroke();
  if (have) {
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mid, mid, mid - 13, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
