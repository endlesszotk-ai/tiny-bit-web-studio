/**
 * Lab town: front (walking down) and back (walking up) views of the town
 * cat, drawn by hand for this page. The Starter Village pack only has side
 * views, and a cat walking up or down sideways looked odd (Owner,
 * 2026-12-17: "เวลาเดินขึ้นลงไม่มีสไปร์ทแนวตั้งหรอ ... ใช้รูปแบบอนิเมชั่น
 * แบบเดียวกับ user").
 *
 * The frames use the pack cat's exact colours, so they get the same
 * recolour (grey, tuxedo) as the pack strips, and are drawn at the size the
 * side frames are shrunk to (13x10). Four frames per strip, like the side
 * strips: walking lifts the paws in turn (like the heroes' walk), standing
 * sways the tail.
 * Original pixel art, not traced from any game.
 */

/** Pack cat colours (cat_walk_right.png). */
export const CAT_PALETTE: Record<string, string> = {
  o: "#1c1222", // outline
  b: "#d0803a", // coat
  d: "#8a4a22", // stripes
  l: "#e8a052", // light coat
  c: "#fbefdc", // cream chest and paws
  g: "#8ac84a", // eyes
  p: "#e89a9a", // inner ear
  n: "#e07a80", // nose
};

export type CatStripKey = "walk_down" | "idle_down" | "walk_up" | "idle_up";

export const CAT_VIEW_STRIPS: readonly CatStripKey[] = ["walk_down", "idle_down", "walk_up", "idle_up"];

/** Frame size: the size the pack's side frames are shrunk to (CAT_FRAME). */
export const CAT_VIEW_W = 13;
export const CAT_VIEW_H = 10;

// Drawn at the final size (13x10) so the outline stays crisp; rows 0..7
// are the head and body, rows 8..9 the paws.
const FRONT = [
  "...o.....o...",
  "..opo...opo..",
  "..obbooobbo..",
  "..obgbbbgbo..",
  "..olbcncblo..",
  "...occccco...",
  "..obbcccbbo..",
  "..obdcccdbo..",
];

const BACK = [
  "...o.....o...",
  "..obo...obo..",
  "..obbooobbo..",
  "..obbdbdbbo..",
  "..obbbbbbbo..",
  "..olbbbbblo..",
  "..obdbbbdbo..",
  "..obbdddbbo..",
];

/** Paws (rows 8..9): both down, left paw lifted, right paw lifted. */
const PAWS = {
  down: ["..obccoccbo..", "..ooooooooo.."],
  leftUp: ["..oboooccbo..", "..oo..ooooo.."],
  rightUp: ["..obccooobo..", "..ooooo..oo.."],
};

const BACK_PAWS = {
  down: ["..obbbobbbo..", "..ooooooooo.."],
  leftUp: ["..obooobbbo..", "..oo..ooooo.."],
  rightUp: ["..obbbooobo..", "..ooooo..oo.."],
};

/**
 * Tail rising behind one side of the body and joining it low on that side
 * (rows 1..7), its tip straight up or bent outwards to sway. Front view: on
 * screen right; back view: on screen left.
 */
function withTail(rows: string[], side: "left" | "right", lean: 0 | 1): string[] {
  const out = rows.map((r) => r.split(""));
  const put = (x: number, y: number, ch: string, force = false) => {
    if (out[y] && x >= 0 && x < CAT_VIEW_W && (force || out[y][x] === ".")) out[y][x] = ch;
  };
  const s = side === "right" ? 1 : -1;
  const x = side === "right" ? 11 : 1;
  for (let y = 3; y <= 6; y += 1) {
    put(x, y, "b");
    put(x + s, y, "o");
  }
  put(x - s, 5, "o");
  put(x - s, 6, "b", true);
  put(x, 7, "o");
  const tx = lean ? x + s : x;
  put(tx, 2, "d");
  put(tx + s, 2, "o");
  put(tx - s, 2, "o");
  put(tx, 1, "o");
  if (lean) put(x + s, 3, "o", true);
  return out.map((r) => r.join(""));
}

function cat(body: string[], paws: string[], side: "left" | "right", lean: 0 | 1): string[] {
  return withTail([...body, ...paws], side, lean);
}

/** Four frames per strip, like the side strips (walk 10 fps, idle 4 fps). */
export const CAT_VIEW_FRAMES: Record<CatStripKey, string[][]> = {
  walk_down: [
    cat(FRONT, PAWS.down, "right", 0),
    cat(FRONT, PAWS.leftUp, "right", 1),
    cat(FRONT, PAWS.down, "right", 0),
    cat(FRONT, PAWS.rightUp, "right", 1),
  ],
  idle_down: [
    cat(FRONT, PAWS.down, "right", 0),
    cat(FRONT, PAWS.down, "right", 0),
    cat(FRONT, PAWS.down, "right", 1),
    cat(FRONT, PAWS.down, "right", 1),
  ],
  walk_up: [
    cat(BACK, BACK_PAWS.down, "left", 0),
    cat(BACK, BACK_PAWS.leftUp, "left", 1),
    cat(BACK, BACK_PAWS.down, "left", 0),
    cat(BACK, BACK_PAWS.rightUp, "left", 1),
  ],
  idle_up: [
    cat(BACK, BACK_PAWS.down, "left", 0),
    cat(BACK, BACK_PAWS.down, "left", 0),
    cat(BACK, BACK_PAWS.down, "left", 1),
    cat(BACK, BACK_PAWS.down, "left", 1),
  ],
};

/** RGBA pixels of one strip (4 frames side by side, 52x10). */
export function catViewStrip(key: CatStripKey): { data: Uint8ClampedArray; width: number; height: number } {
  const frames = CAT_VIEW_FRAMES[key];
  const W = CAT_VIEW_W;
  const width = W * frames.length;
  const height = CAT_VIEW_H;
  const data = new Uint8ClampedArray(width * height * 4);
  frames.forEach((rows, f) => {
    rows.forEach((row, y) => {
      for (let x = 0; x < W; x += 1) {
        const hex = CAT_PALETTE[row[x]];
        if (!hex) continue;
        const k = (y * width + f * W + x) * 4;
        data[k] = parseInt(hex.slice(1, 3), 16);
        data[k + 1] = parseInt(hex.slice(3, 5), 16);
        data[k + 2] = parseInt(hex.slice(5, 7), 16);
        data[k + 3] = 255;
      }
    });
  });
  return { data, width, height };
}
