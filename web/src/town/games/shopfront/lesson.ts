/**
 * Jai's guided play in the shop (docs/MINIGAMES_TEACHING.md): the three parts of
 * a front one by one, then one sentence for each new kind of change, the first
 * time it comes. The street stands still meanwhile.
 */
import { SHOPFRONT_GUIDE as SAY } from "../../../data/games/shopfront.ts";
import type { GuideStep } from "../guide.ts";
import type { Part } from "./clients.ts";
import { cardsOut, clientOf, isDressed, isStale, nextToSee, type ShopState } from "./logic.ts";

export type ShopTarget = "cards" | Part | { walker: number };

/** Far enough into the narrowest picture to be pointed at. */
const IN_SIGHT = -78;

const live = (s: ShopState) => s.phase === "open";
const kind = (s: ShopState) => clientOf(s).kind;
/** The first change of its kind has come and the front still says the old. */
const changed = (s: ShopState) => live(s) && Number.isFinite(s.changedTruthAt) && isStale(s, clientOf(s).moving);
const fixed = (s: ShopState) => !live(s) || !isStale(s, clientOf(s).moving);
/** The part to touch, or its cards once they lie on the table. */
const partOrCards = (part: Part) => (s: ShopState): ShopTarget => (s.part === part ? "cards" : part);

/** The next one to look at this part, once in the picture: the first one may have given up waiting. */
const inSight = (s: ShopState, part: Part) => {
  const w = nextToSee(s, part);
  return w && w.x > IN_SIGHT ? w : null;
};
/** Before the opening: they stand clear of the one who gave up, or nobody could tell whose hands to look at. */
const alone = (s: ShopState, part: Part) => {
  const w = inSight(s, part);
  return w !== null && !s.walkers.some((o) => o.fate === "away" && o.x < w.x + 30);
};
const atNext =(part: Part) => (s: ShopState): ShopTarget => ({ walker: nextToSee(s, part)?.id ?? 0 });

/** A player may go back to a part that hangs already. */
const sayPart = (s: ShopState) => SAY[s.part];

export const LESSON: readonly GuideStep<ShopState, ShopTarget>[] = [
  { id: "sign", can: cardsOut, say: SAY.sign, keys: SAY.signKeys, at: () => "cards", done: (s) => s.up.sign !== null },
  { id: "pic", can: cardsOut, say: sayPart, at: () => "cards", done: (s) => s.up.pic !== null },
  { id: "btn", can: cardsOut, say: sayPart, at: () => "cards", done: isDressed },
  { id: "open", can: isDressed, say: SAY.open, at: () => "main", done: (s) => s.phase !== "dress" },
  { id: "watch", say: SAY.watch, runs: true, done: (s) => s.walkers[0].fate !== "coming" },
  { id: "news", can: cardsOut, when: (s) => s.client === "barber" && s.now === 1 && changed(s), say: SAY.news, keys: SAY.signKeys, at: partOrCards("btn"), done: fixed },
  { id: "sky", can: cardsOut, when: (s) => s.client === "cook" && s.now === 1 && changed(s), say: SAY.sky, keys: SAY.signKeys, at: partOrCards("pic"), done: fixed },
  { id: "early", can: cardsOut, when: (s) => s.day > 1 && s.phase === "dress" && s.up.sign === null, say: SAY.early, at: () => ({ walker: 0 }), done: (s) => s.up.sign !== null },
  { id: "want", can: cardsOut, when: (s) => kind(s) === "want" && s.phase === "dress" && s.part === "pic" && s.up.pic === null && alone(s, "pic"), say: SAY.want, at: atNext("pic"), done: (s) => s.up.pic !== null || s.phase !== "dress" },
  {
    id: "wantNext",
    can: cardsOut,
    when: (s) => kind(s) === "want" && live(s) && isStale(s, "pic") && (inSight(s, "pic")?.id ?? 0) > 0,
    say: SAY.wantNext,
    keys: SAY.signKeys,
    at: atNext("pic"),
    done: (s) => !live(s) || !isStale(s, "pic"),
  },
  { id: "hands", can: cardsOut, when: (s) => kind(s) === "hands" && s.phase === "dress" && s.part === "btn" && s.up.btn === null && alone(s, "btn"), say: SAY.hands, at: atNext("btn"), done: (s) => s.up.btn !== null || s.phase !== "dress" },
  { id: "wind", can: cardsOut, when: (s) => live(s) && s.up.sign === null, say: SAY.wind, keys: SAY.signKeys, at: partOrCards("sign"), done: (s) => s.up.sign !== null || !live(s) },
];
