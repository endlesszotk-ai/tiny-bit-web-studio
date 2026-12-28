import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { CAT_USED_COLS, catHeroCell, catHeroSheet, type CatHeroView, type CatNeck } from "../../town/catHeroArt.ts";
import { CAT_HERO_SPRITE, PUNY_SHEETS } from "../../town/townCast.ts";

const CELL = 32;
const ROWS = 8;

const EXPECTED_SHA256: Record<CatNeck, string> = {
  none: "562099afcc5bc0b417da93d3dc84c9159500dd8a1d7890b34a38f1f9de5b1b18",
  bow: "763a64923d9ccc326b1bd054b06a476e346473d6bd12d7bdf28b31ef7ca24417",
  scarf: "b8db492aa73f786eca98dbf3a68961cb82232fee4ddd1cce3cb97cf9d768d9cc",
};

const NECKS: readonly CatNeck[] = ["none", "bow", "scarf"];
const VIEWS: readonly CatHeroView[] = ["down", "up", "right", "left"];

function sha256(data: Uint8ClampedArray): string {
  return createHash("sha256").update(data).digest("hex");
}

function cellSignature(cell: string[][]): string {
  return cell.map((row) => row.join("")).join("\n");
}

test("catHeroSheet: dimensions and sha256 match reference for all three outfits", () => {
  for (const neck of NECKS) {
    const sheet = catHeroSheet(neck);
    assert.equal(sheet.width, 768);
    assert.equal(sheet.height, 256);
    assert.equal(sheet.data.length, 768 * 256 * 4);
    assert.equal(sha256(sheet.data), EXPECTED_SHA256[neck], `sha256 mismatch for ${neck}`);
  }
});

test("catHeroSheet: columns 20-23 are completely transparent", () => {
  for (const neck of NECKS) {
    const sheet = catHeroSheet(neck);
    for (let y = 0; y < sheet.height; y += 1) {
      for (let x = CAT_USED_COLS * CELL; x < sheet.width; x += 1) {
        const alpha = sheet.data[(y * sheet.width + x) * 4 + 3];
        assert.equal(alpha, 0, `expected transparent pixel at (${x},${y}) for ${neck}`);
      }
    }
  }
});

test("catHeroSheet: every walk frame in every direction has feet on row 22", () => {
  for (const neck of NECKS) {
    const sheet = catHeroSheet(neck);
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        let bottomRow = -1;
        for (let ry = 0; ry < CELL; ry += 1) {
          const y = row * CELL + ry;
          for (let rx = 0; rx < CELL; rx += 1) {
            const x = col * CELL + rx;
            if (sheet.data[(y * sheet.width + x) * 4 + 3] > 0) {
              bottomRow = ry;
            }
          }
        }
        assert.equal(bottomRow, 22, `expected bottom opaque row 22 at row=${row} col=${col} neck=${neck}`);
      }
    }
  }
});

test("catHeroCell: left view is the horizontal mirror of right view across all 20 columns", () => {
  for (let col = 0; col < CAT_USED_COLS; col += 1) {
    const right = catHeroCell("right", col);
    const left = catHeroCell("left", col);
    const mirrored = right.map((row) => [...row].reverse());
    assert.deepEqual(left, mirrored, `left != mirrored right at col=${col}`);
  }
});

test("catHeroSheet: all three outfit sheets differ", () => {
  const none = sha256(catHeroSheet("none").data);
  const bow = sha256(catHeroSheet("bow").data);
  const scarf = sha256(catHeroSheet("scarf").data);
  assert.notEqual(none, bow, "none and bow should differ");
  assert.notEqual(none, scarf, "none and scarf should differ");
  assert.notEqual(bow, scarf, "bow and scarf should differ");
});

test("catHeroCell: the three scratch beats (cols 5, 9, 13) differ in every direction", () => {
  for (const view of VIEWS) {
    const b0 = cellSignature(catHeroCell(view, 5));
    const b1 = cellSignature(catHeroCell(view, 9));
    const b2 = cellSignature(catHeroCell(view, 13));
    assert.notEqual(b0, b1, `beat 0 and 1 should differ for ${view}`);
    assert.notEqual(b0, b2, `beat 0 and 2 should differ for ${view}`);
    assert.notEqual(b1, b2, `beat 1 and 2 should differ for ${view}`);
  }
});

test("PUNY_SHEETS does not include Cat-Hero", () => {
  assert.equal(CAT_HERO_SPRITE.kind, "puny");
  assert.equal(CAT_HERO_SPRITE.sheet, "Cat-Hero");
  assert.equal(PUNY_SHEETS.includes("Cat-Hero"), false);
});
