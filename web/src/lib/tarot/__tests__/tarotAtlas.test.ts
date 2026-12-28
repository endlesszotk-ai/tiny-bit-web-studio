import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { TAROT_DECK } from "../../../data/tarotDeck.ts";

interface AtlasCard {
  index: number;
  id: string;
  suit: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TarotAtlas {
  atlasWidth: number;
  atlasHeight: number;
  columns: number;
  rows: number;
  cardWidth: number;
  cardHeight: number;
  totalCards: number;
  cards: AtlasCard[];
  cardBack: AtlasCard;
}

const ATLAS_JSON_URL = new URL("../../../../public/lab/town/art/tarot/tarot_atlas.json", import.meta.url);
const ATLAS_PNG_URL = new URL("../../../../public/lab/town/art/tarot/tarot_atlas.png", import.meta.url);

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNumber(record: Record<string, unknown>, key: string, label: string): number {
  const value = record[key];
  assert.ok(typeof value === "number", `${label}.${key} must be a number`);
  return value;
}

function readString(record: Record<string, unknown>, key: string, label: string): string {
  const value = record[key];
  assert.ok(typeof value === "string", `${label}.${key} must be a string`);
  return value;
}

function readAtlasCard(value: unknown, label: string): AtlasCard {
  assert.ok(isRecord(value), `${label} must be an object`);
  return {
    index: readNumber(value, "index", label),
    id: readString(value, "id", label),
    suit: readString(value, "suit", label),
    x: readNumber(value, "x", label),
    y: readNumber(value, "y", label),
    w: readNumber(value, "w", label),
    h: readNumber(value, "h", label),
  };
}

function loadAtlas(): TarotAtlas {
  const raw: unknown = JSON.parse(readFileSync(ATLAS_JSON_URL, "utf8"));
  assert.ok(isRecord(raw), "atlas JSON must be an object");
  assert.ok(Array.isArray(raw.cards), "cards must be an array");

  return {
    atlasWidth: readNumber(raw, "atlasWidth", "atlas"),
    atlasHeight: readNumber(raw, "atlasHeight", "atlas"),
    columns: readNumber(raw, "columns", "atlas"),
    rows: readNumber(raw, "rows", "atlas"),
    cardWidth: readNumber(raw, "cardWidth", "atlas"),
    cardHeight: readNumber(raw, "cardHeight", "atlas"),
    totalCards: readNumber(raw, "totalCards", "atlas"),
    cards: raw.cards.map((entry, idx) => readAtlasCard(entry, `cards[${idx}]`)),
    cardBack: readAtlasCard(raw.cardBack, "cardBack"),
  };
}

describe("tarot atlas integrity", () => {
  it("matches all 78 cards in TAROT_DECK 1:1 with unique ids", () => {
    const atlas = loadAtlas();
    assert.equal(atlas.cards.length, 78);
    assert.equal(atlas.totalCards, 78);

    const seenIds = new Set<string>();
    for (let i = 0; i < 78; i += 1) {
      const cell = atlas.cards[i];
      const deckCard = TAROT_DECK[i];
      assert.equal(cell.index, i);
      assert.equal(deckCard.id, i);
      assert.equal(cell.id, deckCard.code);
      assert.equal(cell.suit, deckCard.suit);
      assert.ok(!seenIds.has(cell.id), `duplicate card id: ${cell.id}`);
      seenIds.add(cell.id);
    }
  });

  it("places all 79 cells (including card_back at 78) on non-overlapping grid bounds", () => {
    const atlas = loadAtlas();
    assert.equal(atlas.cardBack.index, 78);
    assert.equal(atlas.cardBack.id, "card_back");

    const allCells = [...atlas.cards, atlas.cardBack];
    assert.equal(allCells.length, 79);

    for (const cell of allCells) {
      const expectedX = (cell.index % atlas.columns) * atlas.cardWidth;
      const expectedY = Math.floor(cell.index / atlas.columns) * atlas.cardHeight;
      assert.equal(cell.x, expectedX, `unexpected x for ${cell.id}`);
      assert.equal(cell.y, expectedY, `unexpected y for ${cell.id}`);
      assert.equal(cell.w, atlas.cardWidth, `unexpected w for ${cell.id}`);
      assert.equal(cell.h, atlas.cardHeight, `unexpected h for ${cell.id}`);
      assert.ok(cell.x >= 0 && cell.y >= 0);
      assert.ok(cell.x + cell.w <= atlas.atlasWidth, `${cell.id} overflows width`);
      assert.ok(cell.y + cell.h <= atlas.atlasHeight, `${cell.id} overflows height`);
    }

    for (let i = 0; i < allCells.length; i += 1) {
      for (let j = i + 1; j < allCells.length; j += 1) {
        const a = allCells[i];
        const b = allCells[j];
        const overlaps =
          a.x < b.x + b.w &&
          a.x + a.w > b.x &&
          a.y < b.y + b.h &&
          a.y + a.h > b.y;
        assert.ok(!overlaps, `cells ${a.id} and ${b.id} overlap`);
      }
    }
  });

  it("has a valid PNG signature and IHDR dimensions matching atlas JSON", () => {
    const atlas = loadAtlas();
    const png = readFileSync(ATLAS_PNG_URL);

    assert.ok(png.length >= 24, "PNG file is too small for signature + IHDR");
    assert.deepEqual(png.subarray(0, 8), PNG_SIGNATURE);
    assert.equal(png.subarray(12, 16).toString("ascii"), "IHDR");

    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    assert.equal(width, atlas.atlasWidth);
    assert.equal(height, atlas.atlasHeight);
  });
});
