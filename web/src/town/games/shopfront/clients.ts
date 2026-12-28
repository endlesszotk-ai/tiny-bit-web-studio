/**
 * The shopkeepers who ask for a front, what can hang on it, and why each wrong
 * thing is wrong. They are characters of the game, not clients. Pure.
 *
 * Exactly one part of a front is true only for now; `moving` names it:
 * - sky: the weather or the hour decides (everyone can see it)
 * - news: the shopkeeper says so
 * - want: what this passer-by is thinking of, over their head
 * - hands: what this passer-by carries
 */
import type { IconId } from "./icons.ts";

export type Part = "sign" | "pic" | "btn";
export const PARTS: readonly Part[] = ["sign", "pic", "btn"];

export type CardId = IconId | "breadshop" | "flowershop" | "toyshop" | "fruitshop" | "fanshop" | "catcare";
/** Shop signs that show the same drawing as a picture. */
const SIGN_ICON: Partial<Record<CardId, IconId>> = {
  breadshop: "loaf",
  flowershop: "flower",
  toyshop: "bear",
  fruitshop: "apple",
  fanshop: "lantern",
  catcare: "catface",
};
export const iconOf = (card: CardId): IconId => SIGN_ICON[card] ?? (card as IconId);

export type Sky = "day" | "sun" | "snow" | "rain" | "night";
export type Kind = "sky" | "news" | "want" | "hands";
/** How somebody leaves after a wrong thing. */
export type Mood = "off" | "love" | "run" | "slump" | "shiver" | "melt" | "drop" | "wait";

export type ClientId = "baker" | "barber" | "cook" | "toys" | "coats" | "florist" | "cats" | "fruit" | "fans";

export interface Client {
  kind: Kind;
  moving: "pic" | "btn";
  /** What the moving part can truly be, in turn. */
  truths: readonly CardId[];
  /** The sky that belongs to each truth. */
  skies?: readonly Sky[];
  /** Three cards a part; the first is the right one where the part does not move. */
  cards: Readonly<Record<Part, readonly CardId[]>>;
  moods: Partial<Record<CardId, Mood>>;
}

export const CLIENTS: Readonly<Record<ClientId, Client>> = {
  baker: {
    kind: "news",
    moving: "pic",
    truths: ["loaf", "cake"],
    cards: { sign: ["breadshop", "scissors", "flowershop"], pic: ["loaf", "cake", "catnap"], btn: ["buy", "queue", "dont"] },
    moods: { catnap: "love", loaf: "slump", cake: "slump", burnt: "run", queue: "wait" },
  },
  barber: {
    kind: "news",
    moving: "btn",
    truths: ["queue", "walkin"],
    cards: { sign: ["scissors", "mower", "shirt"], pic: ["neat", "messy", "comb"], btn: ["queue", "walkin", "dont"] },
    moods: { mower: "run", comb: "slump", walkin: "slump", queue: "wait" },
  },
  cook: {
    kind: "sky",
    moving: "pic",
    truths: ["ice", "soup"],
    skies: ["sun", "snow"],
    cards: { sign: ["food", "soap", "shoe"], pic: ["ice", "soup", "bowl"], btn: ["order", "queue", "dont"] },
    moods: { ice: "shiver", soup: "melt", bowl: "slump", queue: "slump" },
  },
  toys: {
    kind: "want",
    moving: "pic",
    truths: ["bear", "kite", "ball"],
    cards: { sign: ["toyshop", "food", "laundry"], pic: ["bear", "kite", "ball"], btn: ["buy", "queue", "dont"] },
    moods: { queue: "wait" },
  },
  coats: {
    kind: "sky",
    moving: "pic",
    truths: ["shades", "raincoat"],
    skies: ["sun", "rain"],
    cards: { sign: ["weather", "laundry", "fish"], pic: ["shades", "raincoat", "torncoat"], btn: ["buy", "queue", "dont"] },
    moods: { shades: "shiver", raincoat: "melt", torncoat: "slump", queue: "wait" },
  },
  florist: {
    kind: "hands",
    moving: "btn",
    truths: ["buy", "deliver"],
    cards: { sign: ["flowershop", "veg", "mower"], pic: ["bouquet", "wilt", "cactus"], btn: ["buy", "deliver", "dont"] },
    moods: { mower: "run", wilt: "slump", cactus: "run", buy: "drop", deliver: "wait" },
  },
  cats: {
    kind: "news",
    moving: "btn",
    truths: ["queue", "walkin"],
    cards: { sign: ["catcare", "fish", "scissors"], pic: ["catnap", "catangry", "catwet"], btn: ["queue", "walkin", "dont"] },
    moods: { catangry: "run", catwet: "slump", walkin: "slump", queue: "wait" },
  },
  fruit: {
    kind: "want",
    moving: "pic",
    truths: ["apple", "banana", "melon"],
    cards: { sign: ["fruitshop", "shoe", "soap"], pic: ["apple", "banana", "melon"], btn: ["buy", "queue", "dont"] },
    moods: { queue: "wait" },
  },
  fans: {
    kind: "sky",
    moving: "pic",
    truths: ["fan", "lantern"],
    skies: ["sun", "night"],
    cards: { sign: ["fanshop", "fish", "shirt"], pic: ["fan", "lantern", "candle"], btn: ["buy", "queue", "dont"] },
    moods: { fan: "off", lantern: "melt", candle: "slump", queue: "wait" },
  },
};

/** The very first front teaches the job: nothing changes, and burnt bread needs no thinking. */
export const FIRST_PICTURES: readonly CardId[] = ["loaf", "burnt", "catnap"];

/** The first three days in order; after them any three that differ in kind. */
export const DAYS: readonly (readonly ClientId[])[] = [
  ["baker", "toys", "cook"],
  ["barber", "coats", "florist"],
  ["cats", "fruit", "fans"],
];
