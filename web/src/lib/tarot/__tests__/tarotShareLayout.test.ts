import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SHARE_CARD_H,
  SHARE_CARD_W,
  computeShareLayout,
  wrapThaiText,
} from "../tarotShareLayout.ts";
import type { ShareBox } from "../tarotShareLayout.ts";
import { TAROT_CARD_H, TAROT_CARD_W, getAtlasCell } from "../tarotUi.ts";

function makeCards(count: number) {
  return Array.from({ length: count }, (_, idx) => ({
    position: idx + 1,
    cardId: idx,
  }));
}

function rectsOverlap(a: ShareBox, b: ShareBox): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

describe("computeShareLayout", () => {
  for (const count of [1, 3, 8, 10] as const) {
    it(`builds valid non-overlapping integer-scaled layout and bands for ${count} card(s)`, () => {
      const essenceId = 21;
      const layout = computeShareLayout(makeCards(count), essenceId);

      assert.equal(layout.width, SHARE_CARD_W);
      assert.equal(layout.height, SHARE_CARD_H);
      assert.equal(layout.cards.length, count);

      if (count === 8 || count === 10) {
        assert.ok(layout.essenceCard !== null, "featured essence card expected");
        assert.ok(layout.essenceBadge !== null, "essence badge expected");
        assert.equal(layout.essenceCard.featured, true);
        assert.equal(layout.essenceCard.cardId, essenceId);
        assert.ok(layout.essenceCard.scale > layout.cards[0].scale);
        assert.ok(
          layout.essenceCard.label.rect.y + layout.essenceCard.label.rect.h <= layout.panel.y,
          `essence card label must end above panel for count=${count}`
        );
      } else {
        assert.equal(layout.essenceCard, null);
        assert.equal(layout.essenceBadge, null);
      }

      const allCards = layout.essenceCard ? [...layout.cards, layout.essenceCard] : layout.cards;
      const namedBoxes: Array<{ name: string; box: ShareBox }> = [
        { name: "title", box: layout.title },
        { name: "date", box: layout.date },
        { name: "divider", box: layout.divider },
        { name: "panel", box: layout.panel },
        { name: "credit", box: layout.credit },
      ];
      if (layout.essenceBadge !== null) {
        namedBoxes.push({ name: "essenceBadge", box: layout.essenceBadge });
      }

      for (let idx = 0; idx < allCards.length; idx += 1) {
        const rect = allCards[idx];
        assert.ok(Number.isInteger(rect.scale) && rect.scale >= 1);
        assert.equal(rect.w, TAROT_CARD_W * rect.scale);
        assert.equal(rect.h, TAROT_CARD_H * rect.scale);
        assert.ok(rect.x >= 0 && rect.x + rect.w <= SHARE_CARD_W);
        assert.ok(rect.y >= 0 && rect.y + rect.h <= SHARE_CARD_H);
        assert.deepEqual(rect.src, getAtlasCell(rect.cardId));

        const tag = rect.featured ? "essence" : `card-${idx}`;
        namedBoxes.push({ name: `${tag}-frame`, box: rect.frame });
        namedBoxes.push({ name: `${tag}-label`, box: rect.label.rect });
      }

      for (const { name, box } of namedBoxes) {
        assert.ok(
          box.x >= 0 && box.x + box.w <= SHARE_CARD_W && box.y >= 0 && box.y + box.h <= SHARE_CARD_H,
          `${name} out of bounds for count=${count}`
        );
      }

      for (let i = 0; i < namedBoxes.length; i += 1) {
        for (let j = i + 1; j < namedBoxes.length; j += 1) {
          assert.equal(
            rectsOverlap(namedBoxes[i].box, namedBoxes[j].box),
            false,
            `${namedBoxes[i].name} overlaps ${namedBoxes[j].name} for count=${count}`
          );
        }
      }
    });
  }

  it("rejects unsupported card counts", () => {
    assert.throws(() => computeShareLayout(makeCards(2), 0), RangeError);
    assert.throws(() => computeShareLayout(makeCards(5), 0), RangeError);
  });
});

describe("wrapThaiText", () => {
  const charMeasure = (s: string) => s.length;
  const graphemeMeasure = (s: string) => {
    const seg = new Intl.Segmenter("th", { granularity: "grapheme" });
    return Array.from(seg.segment(s)).length;
  };

  it("wraps at Thai word boundaries without breaking inside a known word", () => {
    const lines = wrapThaiText("คำทำนายของวันนี้ดีมาก", 12, 5, charMeasure);
    assert.ok(lines.length >= 2);
    for (const line of lines) {
      assert.ok(line.length <= 12);
    }
    assert.equal(lines.join(""), "คำทำนายของวันนี้ดีมาก");
  });

  it("splits an overlong single Thai token by grapheme without splitting marks", () => {
    const token = "ก่้ำข่ี้คื่้นก่้ำข่ี้คื่้น";
    const lines = wrapThaiText(token, 3, 2, graphemeMeasure);
    assert.equal(lines.length, 2);
    for (const line of lines) {
      assert.ok(graphemeMeasure(line) <= 3);
      assert.equal(/^[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/u.test(line), false);
    }
    assert.ok(lines[1].endsWith("…"));
  });

  it("truncates with ellipsis when exceeding maxLines", () => {
    const lines = wrapThaiText("วันนี้ควรตั้งสติและค่อยๆลงมือทำทีละขั้น", 10, 2, charMeasure);
    assert.equal(lines.length, 2);
    assert.ok(lines[1].endsWith("…"));
    assert.ok(lines[1].length <= 10);
  });

  it("handles empty and whitespace-only input", () => {
    assert.deepEqual(wrapThaiText("", 20, 3, charMeasure), []);
    assert.deepEqual(wrapThaiText("   ", 20, 3, charMeasure), []);
  });
});
