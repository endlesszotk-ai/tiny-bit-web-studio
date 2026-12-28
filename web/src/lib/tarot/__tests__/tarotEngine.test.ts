import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TAROT_BY_CODE,
  TAROT_BY_ID,
  TAROT_DECK,
  TAROT_SPREADS,
  TAROT_TOPICS,
  TEN_OF_WANDS_ID,
} from "../../../data/tarotDeck.ts";
import type { DrawnCard, TarotCard, TarotSpread, TarotTopic, TarotYesNo } from "../../../data/tarotDeck.ts";
import {
  REVERSED_CHANCE_PERCENT,
  TEN_OF_WANDS_MESSAGE,
  analyzeSpreadStructure,
  buildLocalReading,
  computeEssenceCard,
  createSeededRandomInt,
  cryptoRandomInt,
  cutThreePiles,
  drawSpread,
  evaluateYesNo,
  findNumerologyLinks,
  findReflections,
  hasTenOfWandsWarning,
  isValidDraw,
  shuffleDeck,
} from "../tarotEngine.ts";

function drawn(position: number, cardId: number, reversed = false): DrawnCard {
  return { position, cardId, reversed };
}

function getCardsByYesNo(value: TarotYesNo, count: number): TarotCard[] {
  const matches = TAROT_DECK.filter((card) => card.yesNo === value);
  assert.ok(matches.length >= count, `Need at least ${count} cards with yesNo=${value}`);
  return matches.slice(0, count);
}

function getMajorByNumber(number: number): TarotCard {
  const card = TAROT_DECK.find((entry) => entry.arcana === "major" && entry.number === number);
  assert.ok(card !== undefined, `Missing major card ${number}`);
  return card;
}

function getCardByCode(code: string): TarotCard {
  const card = TAROT_BY_CODE.get(code);
  assert.ok(card !== undefined, `Missing card code ${code}`);
  return card;
}

describe("deck integrity", () => {
  it("has 78 unique ids and 78 unique codes", () => {
    assert.equal(TAROT_DECK.length, 78);
    assert.equal(TAROT_BY_ID.size, 78);
    assert.equal(TAROT_BY_CODE.size, 78);
    const ids = new Set(TAROT_DECK.map((card) => card.id));
    const codes = new Set(TAROT_DECK.map((card) => card.code));
    assert.equal(ids.size, 78);
    assert.equal(codes.size, 78);
  });
});

describe("randomness and shuffle", () => {
  it("cryptoRandomInt returns integers in range and rejects invalid maxExclusive", () => {
    for (let i = 0; i < 40; i += 1) {
      const value = cryptoRandomInt(78);
      assert.ok(Number.isInteger(value));
      assert.ok(value >= 0 && value < 78);
    }
    assert.equal(cryptoRandomInt(1), 0);

    for (const bad of [0, -1, 1.5, Number.NaN, 0x1_0000_0001]) {
      assert.throws(() => cryptoRandomInt(bad), RangeError);
    }
  });

  it("shuffleDeck returns a permutation of 78 cards and is deterministic with seed", () => {
    const first = shuffleDeck(createSeededRandomInt(42));
    const second = shuffleDeck(createSeededRandomInt(42));
    assert.deepEqual(first, second);

    for (const seed of [0, 1, 7, 99, 123456]) {
      const deck = shuffleDeck(createSeededRandomInt(seed));
      assert.equal(deck.length, 78);
      const sorted = [...deck].sort((a, b) => a - b);
      assert.deepEqual(
        sorted,
        Array.from({ length: 78 }, (_, index) => index)
      );
    }
  });
});

describe("cutThreePiles", () => {
  it("cuts 78 cards into 3 equal piles in exact order without mutating input", () => {
    const deck = Array.from({ length: 78 }, (_, index) => index);
    const snapshot = [...deck];

    const cut0 = cutThreePiles(deck, 0);
    assert.deepEqual(cut0, deck);

    const cut1 = cutThreePiles(deck, 1);
    assert.deepEqual(cut1, [
      ...deck.slice(26, 52),
      ...deck.slice(0, 26),
      ...deck.slice(52, 78),
    ]);

    const cut2 = cutThreePiles(deck, 2);
    assert.deepEqual(cut2, [
      ...deck.slice(52, 78),
      ...deck.slice(0, 26),
      ...deck.slice(26, 52),
    ]);

    assert.deepEqual(deck, snapshot);
  });

  it("puts remainder into the last pile", () => {
    const deck = [0, 1, 2, 3, 4, 5, 6, 7];
    // floor(8/3) = 2 -> [0,1], [2,3], [4,5,6,7]
    assert.deepEqual(cutThreePiles(deck, 2), [4, 5, 6, 7, 0, 1, 2, 3]);
    assert.deepEqual(cutThreePiles(deck, 1), [2, 3, 0, 1, 4, 5, 6, 7]);
  });
});

describe("drawSpread and isValidDraw", () => {
  it("draws all 5 spreads with expected counts and positions", () => {
    const deck = shuffleDeck(createSeededRandomInt(101));
    const spreads: readonly TarotSpread[] = ["one", "three", "yes_no", "month_ahead", "celtic"];

    for (const spread of spreads) {
      const def = TAROT_SPREADS[spread];
      const cards = drawSpread({
        spread,
        deck,
        allowReversed: true,
        randomInt: createSeededRandomInt(202),
        chosenPile: def.ritual === "cut_three_piles" ? 1 : undefined,
      });
      assert.equal(cards.length, def.cardCount);
      assert.deepEqual(
        cards.map((card) => card.position),
        Array.from({ length: def.cardCount }, (_, index) => index + 1)
      );
      assert.equal(isValidDraw(spread, cards), true);
    }
  });

  it("uses fan pickedIndexes in exact pick order", () => {
    const deck = Array.from({ length: 78 }, (_, index) => index);
    const cards = drawSpread({
      spread: "three",
      deck,
      allowReversed: false,
      pickedIndexes: [77, 5, 22],
    });
    assert.deepEqual(cards, [drawn(1, 77, false), drawn(2, 5, false), drawn(3, 22, false)]);
  });

  it("uses pickedIndexes for month_ahead (8) and celtic (10) spreads", () => {
    const deck = shuffleDeck(createSeededRandomInt(314));
    const monthPicked = [70, 3, 19, 44, 0, 77, 12, 55];
    const monthCards = drawSpread({
      spread: "month_ahead",
      deck,
      allowReversed: false,
      pickedIndexes: monthPicked,
    });
    assert.equal(monthCards.length, 8);
    assert.deepEqual(
      monthCards.map((c) => c.cardId),
      monthPicked.map((idx) => deck[idx])
    );
    assert.equal(isValidDraw("month_ahead", monthCards), true);

    const celticPicked = [77, 0, 15, 31, 42, 6, 23, 50, 61, 9];
    const celticCards = drawSpread({
      spread: "celtic",
      deck,
      allowReversed: false,
      pickedIndexes: celticPicked,
    });
    assert.equal(celticCards.length, 10);
    assert.deepEqual(
      celticCards.map((c) => c.cardId),
      celticPicked.map((idx) => deck[idx])
    );
    assert.equal(isValidDraw("celtic", celticCards), true);

    assert.throws(
      () =>
        drawSpread({
          spread: "month_ahead",
          deck,
          allowReversed: false,
          pickedIndexes: [1, 2, 3],
        }),
      RangeError
    );
    assert.throws(
      () =>
        drawSpread({
          spread: "celtic",
          deck,
          allowReversed: false,
          pickedIndexes: [0, 0, 2, 3, 4, 5, 6, 7, 8, 9],
        }),
      RangeError
    );
    assert.throws(
      () =>
        drawSpread({
          spread: "celtic",
          deck,
          allowReversed: false,
          pickedIndexes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 78],
        }),
      RangeError
    );
  });

  it("never rolls randomInt and never reverses when allowReversed is false", () => {
    let called = false;
    const deck = Array.from({ length: 78 }, (_, index) => index);
    const cards = drawSpread({
      spread: "celtic",
      deck,
      allowReversed: false,
      chosenPile: 2,
      randomInt: () => {
        called = true;
        return 0;
      },
    });
    assert.equal(called, false);
    assert.equal(
      cards.every((card) => !card.reversed),
      true
    );
  });

  it("reverses roughly 30 percent of cards over many seeded draws", () => {
    const deck = Array.from({ length: 78 }, (_, index) => index);
    const rng = createSeededRandomInt(999);
    let reversedCount = 0;
    const trials = 400;
    const totalCards = trials * 10;

    for (let i = 0; i < trials; i += 1) {
      const cards = drawSpread({
        spread: "celtic",
        deck,
        allowReversed: true,
        chosenPile: 0,
        randomInt: rng,
      });
      for (const card of cards) {
        if (card.reversed) reversedCount += 1;
      }
    }

    const percent = (reversedCount / totalCards) * 100;
    assert.ok(
      percent > REVERSED_CHANCE_PERCENT - 4 && percent < REVERSED_CHANCE_PERCENT + 4,
      `Expected ~${REVERSED_CHANCE_PERCENT}%, got ${percent.toFixed(2)}%`
    );
  });

  it("throws RangeError for invalid draw inputs", () => {
    const deck = Array.from({ length: 78 }, (_, index) => index);
    assert.throws(
      () => drawSpread({ spread: "celtic", deck, allowReversed: false }),
      RangeError
    );
    assert.throws(
      () => drawSpread({ spread: "month_ahead", deck, allowReversed: false }),
      RangeError
    );
    assert.throws(
      () =>
        drawSpread({
          spread: "three",
          deck,
          allowReversed: false,
          pickedIndexes: [1, 2],
        }),
      RangeError
    );
    assert.throws(
      () =>
        drawSpread({
          spread: "three",
          deck,
          allowReversed: false,
          pickedIndexes: [1, 1, 2],
        }),
      RangeError
    );
    assert.throws(
      () =>
        drawSpread({
          spread: "three",
          deck,
          allowReversed: false,
          pickedIndexes: [1.5, 2, 3],
        }),
      RangeError
    );
    assert.throws(
      () =>
        drawSpread({
          spread: "three",
          deck,
          allowReversed: false,
          pickedIndexes: [-1, 2, 3],
        }),
      RangeError
    );
    assert.throws(
      () =>
        drawSpread({
          spread: "three",
          deck,
          allowReversed: false,
          pickedIndexes: [0, 2, 78],
        }),
      RangeError
    );
    assert.throws(
      () =>
        drawSpread({
          spread: "three",
          deck: [0, 1],
          allowReversed: false,
        }),
      RangeError
    );
  });

  it("validates draw shapes with isValidDraw regardless of array order", () => {
    assert.equal(isValidDraw("three", [drawn(3, 21), drawn(1, 0), drawn(2, 10)]), true);
    assert.equal(isValidDraw("three", [drawn(1, 0), drawn(2, 1)]), false);
    assert.equal(isValidDraw("three", [drawn(1, 0), drawn(1, 1), drawn(3, 2)]), false);
    assert.equal(isValidDraw("three", [drawn(1, 0), drawn(2, 0), drawn(3, 2)]), false);
    assert.equal(isValidDraw("three", [drawn(1, 0), drawn(2, 99), drawn(3, 2)]), false);
    assert.equal(isValidDraw("three", [drawn(1, 0), drawn(2, 1.5), drawn(3, 2)]), false);
    assert.equal(isValidDraw("one", [drawn(2, 0)]), false);
  });
});

describe("computeEssenceCard", () => {
  it("reduces majors above 21 by summing digits (2 + 21 + 14 = 37 -> 10)", () => {
    const result = computeEssenceCard([drawn(1, 2), drawn(2, 21), drawn(3, 14)]);
    assert.deepEqual(result, { cardId: 10, essenceMethod: "major" });
  });

  it("keeps sum 21 as 21 and reduces 22 to 4", () => {
    assert.deepEqual(computeEssenceCard([drawn(1, 21)]), { cardId: 21, essenceMethod: "major" });
    assert.deepEqual(computeEssenceCard([drawn(1, 10), drawn(2, 12)]), {
      cardId: 4,
      essenceMethod: "major",
    });
  });

  it("handles The Fool alone, with minors, and with another major", () => {
    const minorAceWands = getCardByCode("wands_01_ace");
    assert.deepEqual(computeEssenceCard([drawn(1, 0)]), { cardId: 0, essenceMethod: "major" });
    assert.deepEqual(computeEssenceCard([drawn(1, 0), drawn(2, minorAceWands.id)]), {
      cardId: 0,
      essenceMethod: "major",
    });
    assert.deepEqual(computeEssenceCard([drawn(1, 0), drawn(2, 5)]), {
      cardId: 5,
      essenceMethod: "major",
    });
  });

  it("uses minor fallback including courts and direct 1..9 sums", () => {
    const pageWands = getCardByCode("wands_11_page");
    const knightWands = getCardByCode("wands_12_knight");
    const queenWands = getCardByCode("wands_13_queen");
    // 11 + 12 + 13 = 36 -> 9
    assert.deepEqual(
      computeEssenceCard([drawn(1, pageWands.id), drawn(2, knightWands.id), drawn(3, queenWands.id)]),
      { cardId: 9, essenceMethod: "minor_fallback" }
    );

    const aceWands = getCardByCode("wands_01_ace");
    const twoWands = getCardByCode("wands_02_two");
    const threeWands = getCardByCode("wands_03_three");
    // 1 + 2 + 3 = 6
    assert.deepEqual(
      computeEssenceCard([drawn(1, aceWands.id), drawn(2, twoWands.id), drawn(3, threeWands.id)]),
      { cardId: 6, essenceMethod: "minor_fallback" }
    );
  });

  it("throws RangeError on empty array or unknown cardId", () => {
    assert.throws(() => computeEssenceCard([]), RangeError);
    assert.throws(() => computeEssenceCard([drawn(1, 999)]), RangeError);
  });
});

describe("findReflections", () => {
  it("finds reflections ordered by major position then minor position", () => {
    const emperor = getMajorByNumber(4);
    const fourPentacles = getCardByCode("pentacles_04_four");
    const kingWands = getCardByCode("wands_14_king");
    const twoWands = getCardByCode("wands_02_two");

    const pairs = findReflections([
      drawn(1, kingWands.id),
      drawn(2, emperor.id),
      drawn(3, fourPentacles.id),
      drawn(4, twoWands.id),
    ]);

    assert.deepEqual(pairs, [
      { majorCardId: emperor.id, minorCardId: kingWands.id },
      { majorCardId: emperor.id, minorCardId: fourPentacles.id },
    ]);
  });

  it("returns empty array when no reflections match", () => {
    const emperor = getMajorByNumber(4);
    const twoWands = getCardByCode("wands_02_two");
    assert.deepEqual(findReflections([drawn(1, emperor.id), drawn(2, twoWands.id)]), []);
  });
});

describe("findNumerologyLinks", () => {
  it("groups 1+10+19, 2 linked cards, and multiple groups sorted by root", () => {
    const magician = getMajorByNumber(1);
    const wheel = getMajorByNumber(10);
    const sun = getMajorByNumber(19);
    const emperor = getMajorByNumber(4);
    const death = getMajorByNumber(13);
    const fool = getMajorByNumber(0);

    assert.deepEqual(
      findNumerologyLinks([drawn(1, sun.id), drawn(2, magician.id), drawn(3, wheel.id)]),
      [{ root: 1, cardIds: [magician.id, wheel.id, sun.id] }]
    );

    assert.deepEqual(
      findNumerologyLinks([
        drawn(1, death.id),
        drawn(2, wheel.id),
        drawn(3, emperor.id),
        drawn(4, magician.id),
        drawn(5, fool.id),
      ]),
      [
        { root: 1, cardIds: [magician.id, wheel.id] },
        { root: 4, cardIds: [emperor.id, death.id] },
      ]
    );
  });

  it("returns empty array for unlinked majors or The Fool", () => {
    assert.deepEqual(findNumerologyLinks([drawn(1, 0), drawn(2, 1), drawn(3, 4)]), []);
  });
});

describe("analyzeSpreadStructure", () => {
  it("computes court subElement weights, ties, and missing elements", () => {
    const pageWands = getCardByCode("wands_11_page"); // fire +1, earth +0.5
    const structure = analyzeSpreadStructure("one", [drawn(1, pageWands.id)]);
    assert.deepEqual(structure.elementWeights, { fire: 1, water: 0, air: 0, earth: 0.5 });
    assert.equal(structure.dominantElement, "fire");
    assert.deepEqual(structure.missingElements, ["water", "air"]);
    assert.equal(structure.courtCards.length, 1);
    assert.equal(structure.courtCards[0].position, 1);
    assert.equal(structure.courtCards[0].cardId, pageWands.id);
    assert.ok(structure.courtCards[0].asPerson.length > 0);
    assert.ok(structure.courtCards[0].asSituation.length > 0);

    const emperor = getMajorByNumber(4); // fire
    const hierophant = getMajorByNumber(5); // earth
    const tie = analyzeSpreadStructure("three", [drawn(1, emperor.id), drawn(2, hierophant.id)]);
    assert.equal(tie.dominantElement, null);
    assert.deepEqual(tie.missingElements, ["water", "air"]);
  });

  it("checks turning point thresholds for every spread", () => {
    const minor = getCardByCode("wands_02_two");
    const minors = TAROT_DECK.filter((card) => card.arcana === "minor").slice(0, 10);

    const makeCards = (majorCount: number, total: number): DrawnCard[] => {
      const result: DrawnCard[] = [];
      for (let i = 0; i < total; i += 1) {
        const cardId = i < majorCount ? i : minors[i - majorCount].id;
        result.push(drawn(i + 1, cardId));
      }
      return result;
    };

    assert.equal(analyzeSpreadStructure("one", [drawn(1, 0)]).isMajorLifeTurningPoint, false);
    assert.equal(analyzeSpreadStructure("three", makeCards(1, 3)).isMajorLifeTurningPoint, false);
    assert.equal(analyzeSpreadStructure("three", makeCards(2, 3)).isMajorLifeTurningPoint, true);
    assert.equal(analyzeSpreadStructure("yes_no", makeCards(1, 3)).isMajorLifeTurningPoint, false);
    assert.equal(analyzeSpreadStructure("yes_no", makeCards(2, 3)).isMajorLifeTurningPoint, true);
    assert.equal(
      analyzeSpreadStructure("month_ahead", makeCards(2, 8)).isMajorLifeTurningPoint,
      false
    );
    assert.equal(
      analyzeSpreadStructure("month_ahead", makeCards(3, 8)).isMajorLifeTurningPoint,
      true
    );
    assert.equal(analyzeSpreadStructure("celtic", makeCards(3, 10)).isMajorLifeTurningPoint, false);
    assert.equal(analyzeSpreadStructure("celtic", makeCards(4, 10)).isMajorLifeTurningPoint, true);
    assert.equal(analyzeSpreadStructure("one", [drawn(1, minor.id)]).majorCount, 0);
  });

  it("detects repeated minor numbers at thresholds and ignores courts", () => {
    const wands2 = getCardByCode("wands_02_two");
    const cups2 = getCardByCode("cups_02_two");
    const swords2 = getCardByCode("swords_02_two");
    const wands11 = getCardByCode("wands_11_page");
    const cups11 = getCardByCode("cups_11_page");
    const swords11 = getCardByCode("swords_11_page");

    const one = analyzeSpreadStructure("one", [drawn(1, wands2.id)]);
    assert.deepEqual(one.repeatedNumbers, []);

    const three = analyzeSpreadStructure("three", [
      drawn(1, wands2.id),
      drawn(2, cups2.id),
      drawn(3, wands11.id),
    ]);
    assert.equal(three.repeatedNumbers.length, 1);
    assert.equal(three.repeatedNumbers[0].number, 2);
    assert.equal(three.repeatedNumbers[0].count, 2);

    const courtsOnly = analyzeSpreadStructure("three", [
      drawn(1, wands11.id),
      drawn(2, cups11.id),
      drawn(3, swords11.id),
    ]);
    assert.deepEqual(courtsOnly.repeatedNumbers, []);

    const monthBelow = analyzeSpreadStructure("month_ahead", [
      drawn(1, wands2.id),
      drawn(2, cups2.id),
      drawn(3, wands11.id),
    ]);
    assert.deepEqual(monthBelow.repeatedNumbers, []);

    const celticAt = analyzeSpreadStructure("celtic", [
      drawn(1, wands2.id),
      drawn(2, cups2.id),
      drawn(3, swords2.id),
    ]);
    assert.equal(celticAt.repeatedNumbers.length, 1);
    assert.equal(celticAt.repeatedNumbers[0].count, 3);
  });

  it("flags celticOutcomeIsCourtCard only for celtic position 10", () => {
    const pageWands = getCardByCode("wands_11_page");
    const fool = getMajorByNumber(0);
    const base = Array.from({ length: 9 }, (_, index) => drawn(index + 1, index + 1));

    assert.equal(
      analyzeSpreadStructure("celtic", [...base, drawn(10, pageWands.id)]).celticOutcomeIsCourtCard,
      true
    );
    assert.equal(
      analyzeSpreadStructure("celtic", [...base, drawn(10, fool.id)]).celticOutcomeIsCourtCard,
      false
    );
    assert.equal(
      analyzeSpreadStructure("three", [drawn(1, 1), drawn(2, 2), drawn(3, pageWands.id)])
        .celticOutcomeIsCourtCard,
      false
    );
  });

  it("resolves dominantColors for one-card and multi-card spreads", () => {
    const fool = getMajorByNumber(0); // yellow, white, blue
    assert.deepEqual(
      analyzeSpreadStructure("one", [drawn(1, fool.id)]).dominantColors,
      fool.dominantColors.slice(0, 2)
    );

    const magician = getMajorByNumber(1); // yellow, red, white
    const multi = analyzeSpreadStructure("three", [drawn(1, fool.id), drawn(2, magician.id)]);
    // yellow (2), white (2), red (1), blue (1) -> RAINBOW order: yellow before white
    assert.deepEqual(multi.dominantColors, ["yellow", "white"]);

    const singleCardMulti = analyzeSpreadStructure("three", [drawn(1, fool.id)]);
    // Only 1 card -> second colour requires >= 2 cards
    assert.deepEqual(singleCardMulti.dominantColors, ["yellow"]);
  });
});

describe("evaluateYesNo", () => {
  it("handles all 6 decision branches, reversed rules, and wrong counts", () => {
    const yesCards = getCardsByYesNo("yes", 3);
    const yesFight = getCardsByYesNo("yes_fight", 1)[0];
    const noCards = getCardsByYesNo("no", 3);
    const neutralCards = getCardsByYesNo("neutral", 3);
    const unknownCards = getCardsByYesNo("unknown", 1);

    const cases: Array<{
      label: string;
      cards: DrawnCard[];
      allowReversed: boolean;
      outcome: "yes" | "likely_yes" | "no" | "unclear";
      verdictTh: string;
      needsFight: boolean;
    }> = [
      {
        label: "3 yes without fight",
        cards: [drawn(1, yesCards[0].id), drawn(2, yesCards[1].id), drawn(3, yesCards[2].id)],
        allowReversed: true,
        outcome: "yes",
        verdictTh: "ใช่แน่นอน",
        needsFight: false,
      },
      {
        label: "3 yes with yes_fight",
        cards: [drawn(1, yesCards[0].id), drawn(2, yesFight.id), drawn(3, yesCards[1].id)],
        allowReversed: true,
        outcome: "yes",
        verdictTh: "ใช่แน่นอน แต่ต้องลงแรงสู้เพื่อรางวัลนี้",
        needsFight: true,
      },
      {
        label: "2 yes + 1 no",
        cards: [drawn(1, yesCards[0].id), drawn(2, yesCards[1].id), drawn(3, noCards[0].id)],
        allowReversed: true,
        outcome: "likely_yes",
        verdictTh: "มีแนวโน้มเป็นบวก (ใช่) แต่ต้องใช้เวลาสักหน่อย",
        needsFight: false,
      },
      {
        label: "2 yes + 1 unknown",
        cards: [drawn(1, yesCards[0].id), drawn(2, yesCards[1].id), drawn(3, unknownCards[0].id)],
        allowReversed: true,
        outcome: "likely_yes",
        verdictTh: "มีแนวโน้มเป็นบวก (ใช่) แต่ต้องใช้เวลาสักหน่อย",
        needsFight: false,
      },
      {
        label: "2 no + 1 yes",
        cards: [drawn(1, noCards[0].id), drawn(2, noCards[1].id), drawn(3, yesCards[0].id)],
        allowReversed: true,
        outcome: "no",
        verdictTh: "คำตอบมีแนวโน้มเป็นลบ (ไม่ใช่ในตอนนี้)",
        needsFight: false,
      },
      {
        label: "2 no + 1 unknown",
        cards: [drawn(1, noCards[0].id), drawn(2, noCards[1].id), drawn(3, unknownCards[0].id)],
        allowReversed: true,
        outcome: "no",
        verdictTh: "คำตอบมีแนวโน้มเป็นลบ (ไม่ใช่ในตอนนี้)",
        needsFight: false,
      },
      {
        label: "1 unknown + 1 yes + 1 no",
        cards: [drawn(1, unknownCards[0].id), drawn(2, yesCards[0].id), drawn(3, noCards[0].id)],
        allowReversed: true,
        outcome: "unclear",
        verdictTh: "คำตอบยังไม่ชัดเจนในตอนนี้",
        needsFight: false,
      },
      {
        label: "1 no + 2 neutral",
        cards: [drawn(1, noCards[0].id), drawn(2, neutralCards[0].id), drawn(3, neutralCards[1].id)],
        allowReversed: true,
        outcome: "no",
        verdictTh: "คำตอบมีแนวโน้มเป็นลบ (ไม่ใช่ในตอนนี้)",
        needsFight: false,
      },
      {
        label: "1 yes + 1 no + 1 neutral",
        cards: [drawn(1, yesCards[0].id), drawn(2, noCards[0].id), drawn(3, neutralCards[0].id)],
        allowReversed: true,
        outcome: "unclear",
        verdictTh: "คำตอบยังไม่ชัดเจนในตอนนี้",
        needsFight: false,
      },
      {
        label: "3 neutral",
        cards: [
          drawn(1, neutralCards[0].id),
          drawn(2, neutralCards[1].id),
          drawn(3, neutralCards[2].id),
        ],
        allowReversed: true,
        outcome: "unclear",
        verdictTh: "คำตอบยังไม่ชัดเจนในตอนนี้",
        needsFight: false,
      },
      {
        label: "reversed unknown and yes_fight vote no when allowReversed is true",
        cards: [
          drawn(1, unknownCards[0].id, true),
          drawn(2, yesFight.id, true),
          drawn(3, yesCards[0].id, false),
        ],
        allowReversed: true,
        outcome: "no",
        verdictTh: "คำตอบมีแนวโน้มเป็นลบ (ไม่ใช่ในตอนนี้)",
        needsFight: false,
      },
      {
        label: "reversed ignored when allowReversed is false",
        cards: [
          drawn(1, yesCards[0].id, true),
          drawn(2, yesFight.id, true),
          drawn(3, yesCards[1].id, true),
        ],
        allowReversed: false,
        outcome: "yes",
        verdictTh: "ใช่แน่นอน แต่ต้องลงแรงสู้เพื่อรางวัลนี้",
        needsFight: true,
      },
    ];

    for (const testCase of cases) {
      const result = evaluateYesNo(testCase.cards, testCase.allowReversed);
      assert.equal(result.outcome, testCase.outcome, testCase.label);
      assert.equal(result.verdictTh, testCase.verdictTh, testCase.label);
      assert.equal(result.needsFight, testCase.needsFight, testCase.label);
      assert.equal(result.votes.length, 3, testCase.label);
    }

    assert.throws(() => evaluateYesNo([drawn(1, 0), drawn(2, 1)], true), RangeError);
  });
});

describe("Ten of Wands warning", () => {
  it("flags upright and reversed Ten of Wands and includes message in local reading", () => {
    assert.equal(hasTenOfWandsWarning([drawn(1, TEN_OF_WANDS_ID, false)]), true);
    assert.equal(hasTenOfWandsWarning([drawn(1, TEN_OF_WANDS_ID, true)]), true);
    assert.equal(hasTenOfWandsWarning([drawn(1, 0)]), false);

    const withWarning = buildLocalReading({
      topic: "work",
      spread: "one",
      allowReversed: false,
      cards: [drawn(1, TEN_OF_WANDS_ID, false)],
    });
    assert.equal(withWarning.tenOfWandsWarning, true);
    assert.ok(withWarning.synthesis.includes(TEN_OF_WANDS_MESSAGE));
    assert.equal(
      withWarning.closingAdvice,
      "พักสัก 1–2 วันก่อน แล้วค่อยกลับมาเปิดไพ่ใหม่เมื่อใจเบาลง"
    );

    const withoutWarning = buildLocalReading({
      topic: "work",
      spread: "one",
      allowReversed: false,
      cards: [drawn(1, 0, false)],
    });
    assert.equal(withoutWarning.tenOfWandsWarning, false);
    assert.ok(!withoutWarning.synthesis.includes(TEN_OF_WANDS_MESSAGE));
  });
});

describe("buildLocalReading", () => {
  it("produces clean output for all 5 spreads x 5 topics", () => {
    const deck = shuffleDeck(createSeededRandomInt(555));
    const spreads: readonly TarotSpread[] = ["one", "three", "yes_no", "month_ahead", "celtic"];
    const topics: readonly TarotTopic[] = TAROT_TOPICS.map((topic) => topic.id);

    for (const spread of spreads) {
      const def = TAROT_SPREADS[spread];
      const cards = drawSpread({
        spread,
        deck,
        allowReversed: true,
        randomInt: createSeededRandomInt(777),
        chosenPile: def.ritual === "cut_three_piles" ? 0 : undefined,
      });

      for (const topic of topics) {
        const reading = buildLocalReading({ topic, spread, allowReversed: true, cards });
        assert.equal(reading.source, "local");
        assert.equal(
          reading.fallbackReason,
          spread === "one" ? "one_card_instant" : "unavailable"
        );
        assert.equal("rejectedQuestion" in reading, false);
        assert.equal("yesNoVerdict" in reading, spread === "yes_no");
        assert.ok(reading.headline.length > 0 && reading.headline.length <= 60);
        assert.ok(reading.synthesis.length > 0);
        assert.ok(reading.essenceNote.length > 0);
        assert.ok(reading.closingAdvice.length > 0);
        assert.equal(reading.cardReadings.length, def.cardCount);

        const serialized = JSON.stringify(reading);
        assert.ok(!serialized.includes("undefined"), `Found undefined in ${spread}/${topic}`);
        assert.ok(!serialized.includes("null"), `Found null in ${spread}/${topic}`);
        assert.ok(!serialized.includes("NaN"), `Found NaN in ${spread}/${topic}`);
        assert.ok(!/rider/i.test(serialized), `Found Rider in ${spread}/${topic}`);
        assert.ok(!serialized.includes("ไรเดอร์"), `Found ไรเดอร์ in ${spread}/${topic}`);
      }
    }
  });

  it("weaves every textbook rule that applies into the synthesis", () => {
    const minors = [
      "pentacles_04_four",
      "wands_02_two",
      "cups_02_two",
      "swords_02_two",
      "cups_06_six",
      "wands_11_page",
    ];
    const ids = [1, 10, 19, 4, ...minors.map((code) => getCardByCode(code).id)];
    const cards = ids.map((id, index) => drawn(index + 1, id));
    const reading = buildLocalReading({ topic: "work", spread: "celtic", allowReversed: true, cards });
    assert.match(reading.synthesis, /ช่วงเปลี่ยนผ่านสำคัญของชีวิต/);
    assert.match(reading.synthesis, /เป็นไพ่ที่สะท้อนและเสริมพลังกัน/);
    assert.match(reading.synthesis, /เชื่อมกันด้วยสายเลข 1/);
    assert.match(reading.synthesis, /เลขสอง \(2\)ออกซ้ำ 3 ใบ/);
    assert.match(reading.synthesis, /ใบที่ 10 เป็นไพ่บุคคล/);
  });

  it("keeps headline <= 60 characters for all 78 cards in both orientations", () => {
    for (const card of TAROT_DECK) {
      for (const reversed of [false, true]) {
        const reading = buildLocalReading({
          topic: "today",
          spread: "one",
          allowReversed: true,
          cards: [drawn(1, card.id, reversed)],
        });
        assert.ok(
          reading.headline.length > 0 && reading.headline.length <= 60,
          `Headline too long for ${card.code} reversed=${String(reversed)}: ${reading.headline.length}`
        );
      }
    }
  });

  it("treats cards as upright when allowReversed is false and throws on invalid draw", () => {
    const reading = buildLocalReading({
      topic: "today",
      spread: "one",
      allowReversed: false,
      cards: [drawn(1, 0, true)],
    });
    assert.ok(reading.cardReadings[0].insight.includes("(ตั้งตรง)"));

    assert.throws(
      () =>
        buildLocalReading({
          topic: "today",
          spread: "three",
          allowReversed: false,
          cards: [drawn(1, 0)],
        }),
      RangeError
    );
  });
});
