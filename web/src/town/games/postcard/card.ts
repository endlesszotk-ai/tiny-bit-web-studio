/**
 * The postcard itself, drawn on its own 1200x800 canvas: photo, words, stamp
 * and postmark. The picture that is saved is this canvas and nothing else.
 */
import type { TownArt } from "../../townArt.ts";
import type { GameRoom } from "../registry.ts";
import { POSTCARD_EMPTY as EMPTY } from "../../../data/games/postcard.ts";
import { rect, type Ctx } from "../kitArt.ts";
import { CARD, MARK_R, MARK_Y, PHOTO_BOX, STAMP_BOX, wrapText, type Mark } from "./logic.ts";

export interface CardWords {
  text: string;
  place: string;
  moments: readonly string[];
  stampName: string;
  credit: string;
  /** Two short lines inside the postmark. */
  date: readonly [string, string];
}

export interface CardFonts {
  body: string;
  heading: string;
  pixel: string;
}

const PAPER = "#f4ebd8";
const INK = "#292d32";
const FAINT = "#6b5d4a";

/** Each stamp's building in the town's art and the colour behind it. */
const STAMP_ART: Readonly<Record<GameRoom, { image: string; frame?: number; back: string; edge: string }>> = {
  post: { image: "post_office", back: "#cfe0ee", edge: "#33567e" },
  inn: { image: "inn", back: "#f2dcb4", edge: "#8a4a2c" },
  guild: { image: "guild", frame: 6, back: "#e8c8b4", edge: "#7c3030" },
  shop: { image: "shop_potions", back: "#d6e4c4", edge: "#4c6a3c" },
  library: { image: "library", back: "#dcd4ea", edge: "#55467c" },
  career: { image: "cafe", back: "#ead8c0", edge: "#6a4234" },
  gallery: { image: "gallery", back: "#f0e2e0", edge: "#873036" },
};

/** A building's picture, as large as fits, standing on the box's floor. */
export function drawBuilding(ctx: Ctx, art: TownArt, room: GameRoom, x: number, y: number, w: number, h: number) {
  const { image, frame = 1 } = STAMP_ART[room];
  const sprite = art.img[image];
  if (!sprite) return;
  const sw = sprite.width / frame;
  const k = Math.min(w / sw, h / sprite.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, 0, 0, sw, sprite.height, Math.round(x + (w - sw * k) / 2), Math.round(y + h - sprite.height * k), Math.round(sw * k), Math.round(sprite.height * k));
}

export const stampBack = (room: GameRoom) => STAMP_ART[room];

function drawStamp(ctx: Ctx, art: TownArt, room: GameRoom, golden: boolean, name: string, fonts: CardFonts) {
  const { x, y, w, h } = STAMP_BOX;
  const { back, edge } = STAMP_ART[room];
  rect(ctx, "rgba(60,40,20,0.22)", x + 6, y + 8, w, h);
  rect(ctx, golden ? "#e0a02c" : "#fffdf6", x, y, w, h);
  // Perforated edge: bites of the card's paper.
  ctx.fillStyle = PAPER;
  const bite = (cx: number, cy: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
  };
  for (let i = 0; i <= 13; i += 1) for (const cy of [y, y + h]) bite(x + (i * w) / 13, cy);
  for (let i = 1; i < 15; i += 1) for (const cx of [x, x + w]) bite(cx, y + (i * h) / 15);
  if (golden) {
    rect(ctx, "#f6d46a", x + 12, y + 12, w - 24, h - 24);
    rect(ctx, "#a8741c", x + 18, y + 18, w - 36, h - 36);
  } else rect(ctx, edge, x + 18, y + 18, w - 36, h - 36);
  rect(ctx, back, x + 22, y + 22, w - 44, h - 44);
  rect(ctx, edge, x + 22, y + h - 66, w - 44, 44);
  drawBuilding(ctx, art, room, x + 34, y + 32, w - 68, h - 98);
  ctx.fillStyle = "#fffdf6";
  ctx.font = `34px ${fonts.heading}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name, x + w / 2, y + h - 43);
}

/** A place that waits for its photo or stamp. */
function dotted(ctx: Ctx, x: number, y: number, w: number, h: number, words: string, fonts: CardFonts) {
  ctx.save();
  ctx.strokeStyle = "#b8a78c";
  ctx.lineWidth = 6;
  ctx.setLineDash([22, 16]);
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = FAINT;
  ctx.font = `${w > 400 ? 76 : 40}px ${fonts.heading}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(words, x + w / 2, y + h / 2);
  ctx.restore();
}

/** Joins names with dots into lines, never breaking inside a name. */
function joinWithin(names: readonly string[], max: number, width: (line: string) => number): string[] {
  return names.reduce<string[]>((lines, name) => {
    const last = lines[lines.length - 1];
    const longer = last === undefined ? name : `${last} · ${name}`;
    if (last === undefined || width(longer) > max) return [...lines, name];
    return [...lines.slice(0, -1), longer];
  }, []);
}

/** `photo` or `room` null: that place on the card is still empty, a dotted box. */
export function paintCard(ctx: Ctx, photo: CanvasImageSource | null, room: GameRoom | null, golden: boolean, gilded: boolean, words: CardWords, art: TownArt, fonts: CardFonts) {
  const { w, h } = CARD;
  rect(ctx, PAPER, 0, 0, w, h);
  // Airmail stripes round the edge.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.rect(w - 14, 14, -(w - 28), h - 28);
  ctx.clip("evenodd");
  for (let i = -12; i < 34; i += 1) {
    ctx.fillStyle = (gilded ? ["#c98a1c", "#f6d46a", "#e0a02c", "#fbe9a8"] : ["#b96f63", PAPER, "#758c69", PAPER])[((i % 4) + 4) % 4];
    ctx.beginPath();
    ctx.moveTo(i * 44, 0);
    ctx.lineTo(i * 44 + 44, 0);
    ctx.lineTo(i * 44 + 44 + 400, h);
    ctx.lineTo(i * 44 + 400, h);
    ctx.fill();
  }
  ctx.restore();
  if (gilded) {
    ctx.strokeStyle = "#a8741c";
    ctx.lineWidth = 3;
    ctx.strokeRect(15.5, 15.5, w - 31, h - 31);
  }

  const p = PHOTO_BOX;
  rect(ctx, "rgba(60,40,20,0.2)", p.x - 6, p.y - 4, p.w + 20, p.h + 20);
  rect(ctx, "#fffdf6", p.x - 10, p.y - 10, p.w + 20, p.h + 20);
  ctx.imageSmoothingEnabled = false;
  if (photo) ctx.drawImage(photo, p.x, p.y, p.w, p.h);
  else dotted(ctx, p.x + 14, p.y + 14, p.w - 28, p.h - 28, EMPTY.photo, fonts);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK;
  ctx.font = `76px ${fonts.heading}`;
  ctx.fillText(words.place, p.x, 600);
  ctx.fillStyle = FAINT;
  ctx.font = `600 27px ${fonts.body}`;
  joinWithin(words.moments, p.w, (line) => ctx.measureText(line).width)
    .slice(0, 2)
    .forEach((line, i) => ctx.fillText(line, p.x, 652 + i * 42));
  ctx.font = `500 20px ${fonts.body}`;
  ctx.fillText(words.credit, p.x, 756);

  // The dotted fold between picture and words, and lines to write on.
  for (let y = 48; y < 756; y += 18) rect(ctx, "#cbbb9b", 742, y, 3, 9);
  for (let i = 0; i < 6; i += 1) rect(ctx, "#ddcfb2", 776, 428 + i * 62, 376, 3);
  ctx.fillStyle = INK;
  ctx.font = `600 38px ${fonts.body}`;
  wrapText(words.text, 372, (line) => ctx.measureText(line).width)
    .slice(0, 6)
    .forEach((line, i) => ctx.fillText(line, 778, 414 + i * 62));

  const b = STAMP_BOX;
  if (room) drawStamp(ctx, art, room, golden, words.stampName, fonts);
  else dotted(ctx, b.x, b.y, b.w, b.h, EMPTY.stamp, fonts);
}

/** One postmark: two rings, the town's name round the edge, the date, and waves. */
export function paintMark(ctx: Ctx, mark: Mark, words: CardWords, fonts: CardFonts) {
  ctx.save();
  ctx.translate(mark.x, MARK_Y);
  ctx.rotate(-0.12);
  ctx.globalAlpha = 0.86;
  const ink = "#2f3f66";
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 6;
  for (const r of [MARK_R, MARK_R - 34]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `17px ${fonts.pixel}`;
  const ring = "TINY BIT TOWN * ";
  Array.from(ring).forEach((c, i) => {
    ctx.save();
    ctx.rotate(((i + 0.5) / ring.length) * Math.PI * 2 - Math.PI * 0.78);
    ctx.fillText(c, 0, -(MARK_R - 17));
    ctx.restore();
  });
  ctx.font = `700 27px ${fonts.body}`;
  ctx.fillText(words.date[0], 0, -14);
  ctx.fillText(words.date[1], 0, 18);
  // Waves to the left, over the paper.
  ctx.lineWidth = 5;
  for (let row = -2; row <= 2; row += 1) {
    ctx.beginPath();
    for (let x = 0; x <= 132; x += 6) {
      const wx = -MARK_R - 6 - x;
      const wy = row * 24 + Math.sin(x / 14) * 6;
      if (x === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
  }
  ctx.restore();
}
