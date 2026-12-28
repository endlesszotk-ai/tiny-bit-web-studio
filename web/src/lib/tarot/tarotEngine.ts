import {
  MINOR_NUMEROLOGY,
  TAROT_BY_ID,
  TAROT_DECK,
  TAROT_ELEMENTS,
  TAROT_RAINBOW,
  TAROT_SPREADS,
  TAROT_TOPICS,
  TEN_OF_WANDS_ID,
} from "../../data/tarotDeck.ts";
import type {
  DrawnCard,
  TarotCard,
  TarotElement,
  TarotRainbowColor,
  TarotSpread,
  TarotTopic,
  TarotYesNo,
} from "../../data/tarotDeck.ts";

export const REVERSED_CHANCE_PERCENT = 30;

export const TEN_OF_WANDS_MESSAGE =
  "ช่วงนี้คุณกำลังแบกเรื่องหนักเกินกำลัง ยังไม่ใช่จังหวะฝืนเค้นคำตอบ ควรพักสัก 1–2 วันแล้วค่อยกลับมาเปิดไพ่ใหม่";

const UINT32_RANGE = 0x1_0000_0000;

const ELEMENT_ORDER: readonly TarotElement[] = ["fire", "water", "air", "earth"];

const RAINBOW_ORDER: readonly TarotRainbowColor[] = [
  "red",
  "yellow",
  "blue",
  "green",
  "grey",
  "purple",
  "black",
  "white",
  "orange",
];

const YES_NO_YES = "ใช่แน่นอน";
const YES_NO_FIGHT_SUFFIX = " แต่ต้องลงแรงสู้เพื่อรางวัลนี้";
const YES_NO_LIKELY_YES = "มีแนวโน้มเป็นบวก (ใช่) แต่ต้องใช้เวลาสักหน่อย";
const YES_NO_NO = "คำตอบมีแนวโน้มเป็นลบ (ไม่ใช่ในตอนนี้)";
const YES_NO_UNCLEAR = "คำตอบยังไม่ชัดเจนในตอนนี้";

const MAX_HEADLINE_LENGTH = 60;

export type RandomInt = (maxExclusive: number) => number;

export type TarotFallbackReason =
  | "one_card_instant"
  | "rate_limit"
  | "timeout"
  | "unavailable";

export interface TarotCardReading {
  position: number;
  insight: string;
}

export interface TarotApiResponse {
  source: "gemini" | "local";
  fallbackReason?: TarotFallbackReason;
  rejectedQuestion?: boolean;
  tenOfWandsWarning?: boolean;
  yesNoVerdict?: string;
  headline: string;
  cardReadings: TarotCardReading[];
  synthesis: string;
  essenceNote: string;
  closingAdvice: string;
}

export interface DrawSpreadInput {
  spread: TarotSpread;
  deck: readonly number[];
  allowReversed: boolean;
  randomInt?: RandomInt;
  chosenPile?: 0 | 1 | 2;
  pickedIndexes?: readonly number[];
}

export interface EssenceResult {
  cardId: number;
  essenceMethod: "major" | "minor_fallback";
}

export interface ReflectionPair {
  majorCardId: number;
  minorCardId: number;
}

export interface NumerologyLinkGroup {
  root: number;
  cardIds: number[];
}

export interface RepeatedNumberEntry {
  number: number;
  count: number;
  titleTh: string;
  meaningTh: string;
}

export interface CourtCardEntry {
  position: number;
  cardId: number;
  asPerson: string;
  asSituation: string;
}

export interface SpreadStructure {
  elementWeights: Record<TarotElement, number>;
  dominantElement: TarotElement | null;
  missingElements: TarotElement[];
  majorCount: number;
  majorRatio: number;
  isMajorLifeTurningPoint: boolean;
  repeatedNumbers: RepeatedNumberEntry[];
  courtCards: CourtCardEntry[];
  celticOutcomeIsCourtCard: boolean;
  dominantColors: TarotRainbowColor[];
}

export type YesNoOutcome = "yes" | "likely_yes" | "no" | "unclear";

export interface YesNoResult {
  outcome: YesNoOutcome;
  verdictTh: string;
  votes: TarotYesNo[];
  needsFight: boolean;
}

export interface BuildLocalReadingInput {
  topic: TarotTopic;
  spread: TarotSpread;
  allowReversed: boolean;
  cards: readonly DrawnCard[];
  fallbackReason?: TarotFallbackReason;
}

function assertMaxExclusive(maxExclusive: number): void {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > UINT32_RANGE) {
    throw new RangeError(
      `maxExclusive must be an integer in 1..${UINT32_RANGE}, received ${maxExclusive}`
    );
  }
}

export function cryptoRandomInt(maxExclusive: number): number {
  assertMaxExclusive(maxExclusive);
  if (maxExclusive === 1) return 0;

  const limit = UINT32_RANGE - (UINT32_RANGE % maxExclusive);
  const buffer = new Uint32Array(1);
  while (true) {
    globalThis.crypto.getRandomValues(buffer);
    const value = buffer[0];
    if (value < limit) {
      return value % maxExclusive;
    }
  }
}

export function createSeededRandomInt(seed: number): RandomInt {
  let state = seed >>> 0;
  return (maxExclusive: number): number => {
    assertMaxExclusive(maxExclusive);
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const uint32 = (t ^ (t >>> 14)) >>> 0;
    return Math.floor((uint32 / UINT32_RANGE) * maxExclusive);
  };
}

export function shuffleDeck(randomInt: RandomInt = cryptoRandomInt): number[] {
  const deck = TAROT_DECK.map((card) => card.id);
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const current = deck[i];
    deck[i] = deck[j];
    deck[j] = current;
  }
  return deck;
}

export function cutThreePiles(deck: readonly number[], chosenPile: 0 | 1 | 2): number[] {
  if (chosenPile !== 0 && chosenPile !== 1 && chosenPile !== 2) {
    throw new RangeError(`chosenPile must be 0, 1, or 2, received ${String(chosenPile)}`);
  }
  const pileSize = Math.floor(deck.length / 3);
  const pile0 = deck.slice(0, pileSize);
  const pile1 = deck.slice(pileSize, pileSize * 2);
  const pile2 = deck.slice(pileSize * 2);

  if (chosenPile === 0) {
    return [...pile0, ...pile1, ...pile2];
  }
  if (chosenPile === 1) {
    return [...pile1, ...pile0, ...pile2];
  }
  return [...pile2, ...pile0, ...pile1];
}

function isKnownSpread(spread: string): spread is TarotSpread {
  return (
    spread === "one" ||
    spread === "three" ||
    spread === "month_ahead" ||
    spread === "celtic" ||
    spread === "yes_no"
  );
}

function requireCard(cardId: number): TarotCard {
  const card = TAROT_BY_ID.get(cardId);
  if (card === undefined) {
    throw new RangeError(`Unknown tarot cardId: ${cardId}`);
  }
  return card;
}

function sumDigits(value: number): number {
  let n = value;
  let total = 0;
  while (n > 0) {
    total += n % 10;
    n = Math.floor(n / 10);
  }
  return total;
}

function digitalRoot(value: number): number {
  let n = value;
  while (n > 9) {
    n = sumDigits(n);
  }
  return n;
}

export function drawSpread(input: DrawSpreadInput): DrawnCard[] {
  const { spread, deck, allowReversed, randomInt = cryptoRandomInt, chosenPile, pickedIndexes } =
    input;
  const spreadDef = TAROT_SPREADS[spread];
  const count = spreadDef.cardCount;

  if (deck.length < count) {
    throw new RangeError(`Deck length ${deck.length} is shorter than required ${count} cards`);
  }

  let selectedIds: number[];

  if (pickedIndexes !== undefined) {
    if (pickedIndexes.length !== count) {
      throw new RangeError(
        `pickedIndexes must contain exactly ${count} items for spread "${spread}", received ${pickedIndexes.length}`
      );
    }
    const seen = new Set<number>();
    selectedIds = [];
    for (const index of pickedIndexes) {
      if (!Number.isInteger(index) || index < 0 || index >= deck.length) {
        throw new RangeError(`Invalid pickedIndex ${String(index)} for deck length ${deck.length}`);
      }
      if (seen.has(index)) {
        throw new RangeError(`Duplicate pickedIndex ${index}`);
      }
      seen.add(index);
      selectedIds.push(deck[index]);
    }
  } else if (spreadDef.ritual === "cut_three_piles") {
    if (chosenPile === undefined || (chosenPile !== 0 && chosenPile !== 1 && chosenPile !== 2)) {
      throw new RangeError(`chosenPile is required (0, 1, or 2) for spread "${spread}"`);
    }
    const cut = cutThreePiles(deck, chosenPile);
    selectedIds = cut.slice(0, count);
  } else {
    selectedIds = deck.slice(0, count);
  }

  return selectedIds.map((cardId, index) => ({
    position: index + 1,
    cardId,
    reversed: allowReversed && randomInt(100) < REVERSED_CHANCE_PERCENT,
  }));
}

export function isValidDraw(spread: TarotSpread, cards: readonly DrawnCard[]): boolean {
  if (!isKnownSpread(spread)) return false;
  const expectedCount = TAROT_SPREADS[spread].cardCount;
  if (cards.length !== expectedCount) return false;

  const seenPositions = new Set<number>();
  const seenCardIds = new Set<number>();

  for (const card of cards) {
    if (
      !Number.isInteger(card.position) ||
      card.position < 1 ||
      card.position > expectedCount ||
      seenPositions.has(card.position)
    ) {
      return false;
    }
    if (
      !Number.isInteger(card.cardId) ||
      !TAROT_BY_ID.has(card.cardId) ||
      seenCardIds.has(card.cardId)
    ) {
      return false;
    }
    if (typeof card.reversed !== "boolean") {
      return false;
    }
    seenPositions.add(card.position);
    seenCardIds.add(card.cardId);
  }

  return true;
}

export function computeEssenceCard(cards: readonly DrawnCard[]): EssenceResult {
  if (cards.length === 0) {
    throw new RangeError("Cannot compute essence card from an empty array");
  }

  const resolved = cards.map((drawn) => requireCard(drawn.cardId));
  const majors = resolved.filter((card) => card.arcana === "major");

  if (majors.length > 0) {
    let sum = 0;
    for (const major of majors) {
      sum += major.number;
    }
    if (sum === 0) {
      const fool = TAROT_DECK.find((card) => card.arcana === "major" && card.number === 0);
      if (fool === undefined) {
        throw new RangeError("Missing The Fool (0) in deck");
      }
      return { cardId: fool.id, essenceMethod: "major" };
    }
    while (sum > 21) {
      sum = sumDigits(sum);
    }
    const essence = TAROT_DECK.find((card) => card.arcana === "major" && card.number === sum);
    if (essence === undefined) {
      throw new RangeError(`Missing Major Arcana card for essence number ${sum}`);
    }
    return { cardId: essence.id, essenceMethod: "major" };
  }

  let minorSum = 0;
  for (const minor of resolved) {
    minorSum += minor.number;
  }
  const essenceNumber = digitalRoot(minorSum);
  const essence = TAROT_DECK.find(
    (card) => card.arcana === "major" && card.number === essenceNumber
  );
  if (essence === undefined) {
    throw new RangeError(`Missing Major Arcana card for minor essence number ${essenceNumber}`);
  }
  return { cardId: essence.id, essenceMethod: "minor_fallback" };
}

export function findReflections(cards: readonly DrawnCard[]): ReflectionPair[] {
  const ordered = cards
    .map((drawn) => ({ position: drawn.position, card: requireCard(drawn.cardId) }))
    .sort((a, b) => a.position - b.position);

  const majors = ordered.filter((entry) => entry.card.arcana === "major");
  const minors = ordered.filter((entry) => entry.card.arcana === "minor");
  const pairs: ReflectionPair[] = [];

  for (const major of majors) {
    const reflections = major.card.reflections;
    if (reflections === undefined || reflections.length === 0) continue;
    for (const minor of minors) {
      if (reflections.includes(minor.card.code)) {
        pairs.push({ majorCardId: major.card.id, minorCardId: minor.card.id });
      }
    }
  }

  return pairs;
}

export function findNumerologyLinks(cards: readonly DrawnCard[]): NumerologyLinkGroup[] {
  const resolved = cards.map((drawn) => requireCard(drawn.cardId));
  const majors = resolved.filter((card) => card.arcana === "major");
  const majorByNumber = new Map<number, TarotCard>();
  for (const major of majors) {
    majorByNumber.set(major.number, major);
  }

  const adjacency = new Map<number, Set<number>>();
  for (const major of majors) {
    if (major.numerologyLinks === undefined || major.numerologyLinks.length === 0) continue;
    for (const targetNumber of major.numerologyLinks) {
      if (!majorByNumber.has(targetNumber) || targetNumber === major.number) continue;
      let fromSet = adjacency.get(major.number);
      if (fromSet === undefined) {
        fromSet = new Set<number>();
        adjacency.set(major.number, fromSet);
      }
      fromSet.add(targetNumber);

      let toSet = adjacency.get(targetNumber);
      if (toSet === undefined) {
        toSet = new Set<number>();
        adjacency.set(targetNumber, toSet);
      }
      toSet.add(major.number);
    }
  }

  const visited = new Set<number>();
  const groups: NumerologyLinkGroup[] = [];

  for (const startNumber of adjacency.keys()) {
    if (visited.has(startNumber)) continue;
    const stack = [startNumber];
    const componentNumbers: number[] = [];
    visited.add(startNumber);

    while (stack.length > 0) {
      const current = stack.pop();
      if (current === undefined) break;
      componentNumbers.push(current);
      const neighbors = adjacency.get(current);
      if (neighbors === undefined) continue;
      for (const next of neighbors) {
        if (!visited.has(next)) {
          visited.add(next);
          stack.push(next);
        }
      }
    }

    if (componentNumbers.length < 2) continue;

    const cardIds = componentNumbers
      .map((num) => majorByNumber.get(num)?.id)
      .filter((id): id is number => id !== undefined)
      .sort((a, b) => a - b);

    if (cardIds.length < 2) continue;

    const root = digitalRoot(componentNumbers[0]);
    groups.push({ root, cardIds });
  }

  return groups.sort((a, b) => a.root - b.root);
}

function getTurningPointThreshold(spread: TarotSpread): number | null {
  switch (spread) {
    case "celtic":
      return 4;
    case "month_ahead":
      return 3;
    case "three":
    case "yes_no":
      return 2;
    case "one":
      return null;
  }
}

function getRepeatedNumberThreshold(spread: TarotSpread): number | null {
  switch (spread) {
    case "one":
      return null;
    case "three":
    case "yes_no":
      return 2;
    case "month_ahead":
    case "celtic":
      return 3;
  }
}

export function analyzeSpreadStructure(
  spread: TarotSpread,
  cards: readonly DrawnCard[]
): SpreadStructure {
  const ordered = cards
    .map((drawn) => ({ position: drawn.position, card: requireCard(drawn.cardId) }))
    .sort((a, b) => a.position - b.position);

  const elementWeights: Record<TarotElement, number> = {
    fire: 0,
    water: 0,
    air: 0,
    earth: 0,
  };

  let majorCount = 0;
  const minorNumberCounts = new Map<number, number>();
  const courtCards: CourtCardEntry[] = [];
  let celticOutcomeIsCourtCard = false;
  const colorCounts = new Map<TarotRainbowColor, number>();

  for (const { position, card } of ordered) {
    elementWeights[card.element] += 1;
    if (card.subElement !== undefined) {
      elementWeights[card.subElement] += 0.5;
    }

    if (card.arcana === "major") {
      majorCount += 1;
    } else if (card.number >= 1 && card.number <= 10) {
      minorNumberCounts.set(card.number, (minorNumberCounts.get(card.number) ?? 0) + 1);
    }

    if (card.courtRank !== undefined && card.courtPerspective !== undefined) {
      courtCards.push({
        position,
        cardId: card.id,
        asPerson: card.courtPerspective.asPerson,
        asSituation: card.courtPerspective.asSituation,
      });
      if (spread === "celtic" && position === 10) {
        celticOutcomeIsCourtCard = true;
      }
    }

    const uniqueCardColors = new Set<TarotRainbowColor>(card.dominantColors);
    for (const color of uniqueCardColors) {
      colorCounts.set(color, (colorCounts.get(color) ?? 0) + 1);
    }
  }

  let dominantElement: TarotElement | null = null;
  if (ordered.length > 0) {
    let bestWeight = -1;
    let isTie = false;
    for (const element of ELEMENT_ORDER) {
      const weight = elementWeights[element];
      if (weight > bestWeight) {
        bestWeight = weight;
        dominantElement = element;
        isTie = false;
      } else if (weight === bestWeight) {
        isTie = true;
      }
    }
    if (isTie) {
      dominantElement = null;
    }
  }

  const missingElements = ELEMENT_ORDER.filter((element) => elementWeights[element] === 0);
  const majorRatio = ordered.length > 0 ? majorCount / ordered.length : 0;
  const turningThreshold = getTurningPointThreshold(spread);
  const isMajorLifeTurningPoint = turningThreshold !== null && majorCount >= turningThreshold;

  const repeatThreshold = getRepeatedNumberThreshold(spread);
  const repeatedNumbers: RepeatedNumberEntry[] = [];
  if (repeatThreshold !== null) {
    const sortedNumbers = [...minorNumberCounts.keys()].sort((a, b) => a - b);
    for (const num of sortedNumbers) {
      const count = minorNumberCounts.get(num) ?? 0;
      if (count >= repeatThreshold) {
        const meta = MINOR_NUMEROLOGY[num];
        repeatedNumbers.push({
          number: num,
          count,
          titleTh: meta.titleTh,
          meaningTh: meta.meaningTh,
        });
      }
    }
  }

  let dominantColors: TarotRainbowColor[];
  if (spread === "one") {
    dominantColors = ordered.length > 0 ? ordered[0].card.dominantColors.slice(0, 2) : [];
  } else {
    const ranked = RAINBOW_ORDER.map((color, index) => ({
      color,
      index,
      count: colorCounts.get(color) ?? 0,
    }))
      .filter((entry) => entry.count > 0)
      .sort((a, b) => b.count - a.count || a.index - b.index);

    dominantColors = [];
    if (ranked.length > 0) {
      dominantColors.push(ranked[0].color);
    }
    if (ranked.length > 1 && ranked[1].count >= 2) {
      dominantColors.push(ranked[1].color);
    }
  }

  return {
    elementWeights,
    dominantElement,
    missingElements,
    majorCount,
    majorRatio,
    isMajorLifeTurningPoint,
    repeatedNumbers,
    courtCards,
    celticOutcomeIsCourtCard,
    dominantColors,
  };
}

export function hasTenOfWandsWarning(cards: readonly DrawnCard[]): boolean {
  for (const drawn of cards) {
    requireCard(drawn.cardId);
  }
  return cards.some((drawn) => drawn.cardId === TEN_OF_WANDS_ID);
}

export function evaluateYesNo(cards: readonly DrawnCard[], allowReversed: boolean): YesNoResult {
  if (cards.length !== 3) {
    throw new RangeError(`evaluateYesNo requires exactly 3 cards, received ${cards.length}`);
  }

  const ordered = [...cards].sort((a, b) => a.position - b.position);
  const votes: TarotYesNo[] = ordered.map((drawn) => {
    const card = requireCard(drawn.cardId);
    return allowReversed && drawn.reversed ? "no" : card.yesNo;
  });

  let yesCount = 0;
  let noCount = 0;
  let unknownCount = 0;
  let hasFight = false;

  for (const vote of votes) {
    if (vote === "yes") {
      yesCount += 1;
    } else if (vote === "yes_fight") {
      yesCount += 1;
      hasFight = true;
    } else if (vote === "no") {
      noCount += 1;
    } else if (vote === "unknown") {
      unknownCount += 1;
    }
  }

  if (yesCount === 3) {
    return {
      outcome: "yes",
      verdictTh: hasFight ? `${YES_NO_YES}${YES_NO_FIGHT_SUFFIX}` : YES_NO_YES,
      votes,
      needsFight: hasFight,
    };
  }

  if (yesCount === 2) {
    return {
      outcome: "likely_yes",
      verdictTh: YES_NO_LIKELY_YES,
      votes,
      needsFight: false,
    };
  }

  if (noCount >= 2) {
    return {
      outcome: "no",
      verdictTh: YES_NO_NO,
      votes,
      needsFight: false,
    };
  }

  if (unknownCount >= 1) {
    return {
      outcome: "unclear",
      verdictTh: YES_NO_UNCLEAR,
      votes,
      needsFight: false,
    };
  }

  if (noCount === 1 && yesCount === 0) {
    return {
      outcome: "no",
      verdictTh: YES_NO_NO,
      votes,
      needsFight: false,
    };
  }

  return {
    outcome: "unclear",
    verdictTh: YES_NO_UNCLEAR,
    votes,
    needsFight: false,
  };
}

function buildHeadline(
  lastCard: TarotCard,
  lastReversed: boolean,
  yesNoResult: YesNoResult | undefined
): string {
  if (yesNoResult !== undefined) {
    return yesNoResult.verdictTh;
  }

  const keywords = lastReversed ? lastCard.keywordsRev : lastCard.keywordsUp;
  const twoKeywords = `${lastCard.nameTh}: ${keywords[0]} และ${keywords[1]}`;
  if (twoKeywords.length <= MAX_HEADLINE_LENGTH) {
    return twoKeywords;
  }

  const oneKeyword = `${lastCard.nameTh}: ${keywords[0]}`;
  if (oneKeyword.length <= MAX_HEADLINE_LENGTH) {
    return oneKeyword;
  }

  return lastCard.nameTh;
}

export function buildLocalReading(input: BuildLocalReadingInput): TarotApiResponse {
  const { topic, spread, allowReversed, cards, fallbackReason } = input;
  if (!isValidDraw(spread, cards)) {
    throw new RangeError(`Invalid draw for spread "${spread}"`);
  }

  const topicDef = TAROT_TOPICS.find((item) => item.id === topic);
  if (topicDef === undefined) {
    throw new RangeError(`Unknown tarot topic "${String(topic)}"`);
  }

  const sortedCards = [...cards]
    .sort((a, b) => a.position - b.position)
    .map((drawn) => ({
      position: drawn.position,
      cardId: drawn.cardId,
      reversed: allowReversed ? drawn.reversed : false,
    }));

  const spreadDef = TAROT_SPREADS[spread];
  const topicKey = topic === "today" || topic === "month" ? "life" : topic;

  const structure = analyzeSpreadStructure(spread, sortedCards);
  const essence = computeEssenceCard(sortedCards);
  const essenceCard = requireCard(essence.cardId);
  const reflections = findReflections(sortedCards);
  const numerologyLinks = findNumerologyLinks(sortedCards);
  const tenOfWandsWarning = hasTenOfWandsWarning(sortedCards);
  const yesNoResult = spread === "yes_no" ? evaluateYesNo(sortedCards, allowReversed) : undefined;

  const cardReadings: TarotCardReading[] = sortedCards.map((drawn) => {
    const card = requireCard(drawn.cardId);
    const posDef = spreadDef.positions.find((pos) => pos.position === drawn.position);
    const labelTh = posDef !== undefined ? posDef.labelTh : String(drawn.position);
    const orientationLabel = drawn.reversed ? "กลับหัว" : "ตั้งตรง";
    const orientationText = drawn.reversed ? card.reversed : card.upright;
    const fourthPart = drawn.reversed
      ? `ช่วงนี้ให้ระวังเรื่อง${card.keywordsRev[0]}และ${card.keywordsRev[1]}`
      : card.topics[topicKey];

    return {
      position: drawn.position,
      insight: [
        `ตำแหน่ง "${labelTh}" ได้ไพ่ ${card.nameTh} (${orientationLabel})`,
        `มองที่${card.symbols[0]}บนหน้าไพ่`,
        orientationText,
        fourthPart,
      ].join(" "),
    };
  });

  const lastDrawn = sortedCards[sortedCards.length - 1];
  const lastCard = requireCard(lastDrawn.cardId);
  const headline = buildHeadline(lastCard, lastDrawn.reversed, yesNoResult);

  const synthesisParts: string[] = [];

  if (yesNoResult !== undefined) {
    synthesisParts.push(`จากไพ่สามใบ ${yesNoResult.verdictTh}`);
  }

  if (structure.isMajorLifeTurningPoint) {
    synthesisParts.push("ไพ่ชุดใหญ่ออกมามาก บอกว่านี่คือช่วงเปลี่ยนผ่านสำคัญของชีวิต");
  }

  if (structure.dominantElement !== null) {
    const elementInfo = TAROT_ELEMENTS[structure.dominantElement];
    synthesisParts.push(`${elementInfo.nameTh}เด่นที่สุด เน้นเรื่อง${elementInfo.focusTh}`);
  } else {
    synthesisParts.push("พลังของธาตุหลักกระจายตัวใกล้เคียงกัน ไม่มีธาตุใดนำชัดเจน");
  }

  if (spread !== "one" && structure.missingElements.length > 0) {
    const missingNames = structure.missingElements.map((el) => TAROT_ELEMENTS[el].nameTh).join(" ");
    const firstMissingFocus = TAROT_ELEMENTS[structure.missingElements[0]].focusTh;
    synthesisParts.push(`ธาตุที่ขาดคือ${missingNames} ลองเติมเรื่อง${firstMissingFocus}`);
  }

  for (const pair of reflections) {
    const majorCard = requireCard(pair.majorCardId);
    const minorCard = requireCard(pair.minorCardId);
    synthesisParts.push(`${majorCard.nameTh} กับ ${minorCard.nameTh} เป็นไพ่ที่สะท้อนและเสริมพลังกัน`);
  }

  for (const group of numerologyLinks) {
    const groupNames = group.cardIds.map((id) => requireCard(id).nameTh).join(" + ");
    synthesisParts.push(`${groupNames} เชื่อมกันด้วยสายเลข ${group.root}`);
  }

  for (const repeated of structure.repeatedNumbers) {
    synthesisParts.push(
      `เลข${repeated.titleTh}ออกซ้ำ ${repeated.count} ใบ ย้ำเรื่อง${repeated.meaningTh}`
    );
  }

  if (structure.dominantColors.length > 0) {
    const colorNames = structure.dominantColors
      .map((color) => TAROT_RAINBOW[color].nameTh)
      .join("และ");
    const firstColorMeaning = TAROT_RAINBOW[structure.dominantColors[0]].meaningTh;
    synthesisParts.push(`สีที่เด่นบนหน้าไพ่คือ${colorNames} สื่อถึง${firstColorMeaning}`);
  }

  if (structure.celticOutcomeIsCourtCard) {
    synthesisParts.push(
      "ใบที่ 10 เป็นไพ่บุคคล ผลลัพธ์จึงขึ้นกับการตัดสินใจของตัวคุณเองหรือคนคนนั้นโดยตรง"
    );
  }

  if (tenOfWandsWarning) {
    synthesisParts.push(TEN_OF_WANDS_MESSAGE);
  }

  const essenceNote = `ไพ่แก่นแท้ของรอบนี้คือ ${essenceCard.nameTh} สื่อถึง${essenceCard.keywordsUp[0]}และ${essenceCard.keywordsUp[1]} แก่นนี้ชวนให้มองเรื่อง${topicDef.labelTh}ผ่านมุมของ${essenceCard.keywordsUp[2]}`;

  const closingAdvice = tenOfWandsWarning
    ? "พักสัก 1–2 วันก่อน แล้วค่อยกลับมาเปิดไพ่ใหม่เมื่อใจเบาลง"
    : lastCard.wisdom;

  const resolvedReason: TarotFallbackReason =
    fallbackReason ?? (spread === "one" ? "one_card_instant" : "unavailable");

  const response: TarotApiResponse = {
    source: "local",
    fallbackReason: resolvedReason,
    tenOfWandsWarning,
    headline,
    cardReadings,
    synthesis: synthesisParts.join(" "),
    essenceNote,
    closingAdvice,
  };

  if (yesNoResult !== undefined) {
    response.yesNoVerdict = yesNoResult.verdictTh;
  }

  return response;
}
