/**
 * The shop's mini-game: dress a shopfront (sign, picture, button) so that the
 * people walking by come in, and keep it true while the shop is open. Every
 * function returns a new state; all dice come from `rand`. Pure.
 */
import { clamp } from "../kit.ts";
import { CLIENTS, DAYS, FIRST_PICTURES, PARTS, type CardId, type Client, type ClientId, type Mood, type Part, type Sky } from "./clients.ts";

// ------------------------------------------------------------------ numbers to turn

/** Stage px from the middle of the shop. The first one waits at the sign until the shop opens. */
export const SPAWN_X = -112;
export const STOPS = [-70, -33, 10, 45] as const;
export const GONE_X = 118;
const WALK = 44;
const LEAVE = 34;
const RUN = 90;
/** Seconds somebody looks at the sign, the picture, the button. */
const LOOK = [0.3, 0.8, 0.55] as const;
/** They stand and say why before they leave. */
export const SULK = 1.1;
/** Longer when the whole front comes down for it: time to see which card and to read why. */
const REDO_AFTER = 2.6;
export const sulkOf = (s: Pick<ShopState, "redo">) => (s.redo ? REDO_AFTER : SULK);
/** The very first one stays at the sign while Jai says what to watch. */
const FIRST_LOOK = 2;
export const ENTER = 0.5;
/** After a change the old card is still let pass this long: time to read and to tap. */
const graceOf = (day: number) => (day < 4 ? 2 : 1.5);
/** Cards that came to the table by themselves cannot be taken at once. */
const CARD_GUARD = 0.35;
/** A change made this shortly before somebody looked is a save worth a word. */
export const SAVE_WINDOW = 0.5;
const SLOW = 0.65;
const END_PAUSE = 0.6;

export const SHOPS_A_DAY = 3;
/** Right depends on the passer-by, not on the hour. */
const isPersonal = (client: Client) => client.kind === "want" || client.kind === "hands";
const paceOf = (day: number) => Math.min(2.4, 1 + 0.12 * (day - 1) + 0.05 * Math.max(0, day - 4));
/** Between two people. A run without a miss brings them faster, so the street fits the hand: a miss gives air. */
const gapOf = ({ day, shop, streak, client }: Pick<ShopState, "day" | "shop" | "streak" | "client">) => {
  if (day === 1 && shop === 0) return 1;
  const calm = day === 1 ? 3.2 + 0.3 * shop : Math.max(1.3, 3.6 - 0.4 * (day - 2));
  // Where nearly everybody asks for another card there is more to do.
  return (isPersonal(CLIENTS[client]) ? 1.25 : 1) * calm * (1 - 0.05 * Math.min(streak, day < 4 ? 5 : 9));
};
/** The news comes this long before the next one sets out; a lost board is seen first, so it needs longer. */
const leadOf = (day: number, what: Event["what"]) => (day === 1 ? 1.3 : Math.max(0.2, 1 - 0.2 * (day - 1))) + (what === "wind" ? 1 : 0);
/** From the second day the one at the sign does not wait for ever. */
export const patienceOf = (day: number, first: boolean) => (day === 1 ? Infinity : Math.max(first ? 8 : 4, (first ? 16 : 7) - (day - 2)));
const crowdOf = (day: number, shop: number) => (day === 1 ? [3, 6, 7][shop] : day < 5 ? 7 : 8);
export const needOf = (day: number, shop: number) => (day === 1 && shop === 0 ? 3 : Math.ceil(crowdOf(day, shop) * 0.6));

// ------------------------------------------------------------------ state

export type Phase = "dress" | "open" | "cheer" | "quiet" | "result";
export type Reason = Part | "closed";

export interface Walker {
  id: number;
  look: number;
  /** The truth this one goes by, for `want` and `hands`; also shown for the others. */
  want: CardId;
  x: number;
  /** The stop they head for or stand at: sign, picture, button, door. */
  leg: number;
  /** Seconds at the stop, or since their fate. */
  t: number;
  fate: "coming" | "in" | "away" | "gone";
  why?: { part: Reason; card: CardId | null; mood: Mood };
}

type Front = Readonly<Record<Part, CardId | null>>;
interface Event {
  /** Before this walker sets out. */
  at: number;
  what: "change" | "wind";
}

export interface ShopState {
  phase: Phase;
  day: number;
  shop: number;
  client: ClientId;
  /** The clients of this day, and the fronts made for them. */
  today: readonly ClientId[];
  fronts: readonly { client: ClientId; up: Front; sky: Sky; count: number }[];
  cards: Readonly<Record<Part, readonly CardId[]>>;
  up: Front;
  /** The part whose cards lie on the table. */
  part: Part;
  /** The card the arrow keys point at. */
  cursor: number | null;
  /** Which of the client's truths holds. */
  now: number;
  /** When the last change came, and when the wind took the sign. */
  changedTruthAt: number;
  blownAt: number;
  /** When the table turned to another part by itself. */
  turnedAt: number;
  events: readonly Event[];
  crowd: readonly { look: number; want: CardId }[];
  walkers: readonly Walker[];
  nextIn: number;
  /** How long the one at the sign has waited for the shop to open. */
  waited: number;
  clock: number;
  changedAt: Readonly<Record<Part, number>>;
  /** Every change on the open shop, for the lesson. */
  changes: number;
  cameIn: number;
  lostTo: Readonly<Record<Reason, number>>;
  /** In a row, through the whole day. */
  streak: number;
  saves: number;
  /** A card was wrong from the start: the whole front comes down and is chosen again. */
  redo: boolean;
  /** The last thing said by somebody who left. */
  lastMiss: { id: number; part: Reason; card: CardId | null; want: CardId } | null;
  endIn: number;
  total: number;
  verdict: "day" | "over" | null;
  slow: boolean;
}

export const clientOf = (s: Pick<ShopState, "client">): Client => CLIENTS[s.client];
export const truthOf = (s: ShopState): CardId => clientOf(s).truths[s.now];
export const skyOf = (s: ShopState): Sky => clientOf(s).skies?.[s.now] ?? "day";
export const isTeachingShop = (s: Pick<ShopState, "day" | "shop">) => s.day === 1 && s.shop === 0;
export const crowdSize = (s: ShopState) => s.crowd.length;
export const need = (s: ShopState) => needOf(s.day, s.shop);

function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const pick = <T>(list: readonly T[], rand: () => number): T => list[Math.floor(rand() * list.length)];

/** Three clients who each change in another way. */
function clientsOf(day: number, rand: () => number): readonly ClientId[] {
  const fixed = DAYS[day - 1];
  if (fixed) return fixed;
  const out: ClientId[] = [];
  for (const id of shuffled(Object.keys(CLIENTS) as ClientId[], rand)) {
    if (!out.some((o) => CLIENTS[o].kind === CLIENTS[id].kind)) out.push(id);
  }
  return out.slice(0, SHOPS_A_DAY);
}

function eventsOf(client: Client, day: number, shop: number, crowd: number, rand: () => number): Event[] {
  if (day === 1 && shop === 0) return [];
  const moves = !isPersonal(client);
  // Placed so that a front left as it was wins too few.
  // Far enough apart that each is missed by whoever does not act.
  const at = crowd === 8 ? [1, 4, 6] : day === 3 ? [1, 5] : [1, 3, 5];
  const events: Event[] = moves ? at.map((n) => ({ at: n, what: "change" })) : [];
  if (day < 3) return events;
  // The wind: one of the changes where the shop has some, else in the middle.
  if (moves) return events.map((e, i) => (i === events.length - 1 ? { ...e, what: "wind" } : e));
  return [{ at: 2 + Math.floor(rand() * 3), what: "wind" }];
}

const BARE: Front = { sign: null, pic: null, btn: null };

function openShop(base: Pick<ShopState, "day" | "shop" | "today" | "fronts" | "streak" | "total" | "slow">, rand: () => number): ShopState {
  const id = base.today[base.shop];
  const client = CLIENTS[id];
  const { day, shop } = base;
  const teaching = isTeachingShop(base);
  const size = crowdOf(day, shop);
  const personal = isPersonal(client);
  let last: CardId | null = null;
  const crowd = Array.from({ length: size }, (_, i) => {
    const others = client.truths.filter((c) => c !== last);
    // The second always wants something else, so the first change comes at once.
    const want: CardId = !personal ? client.truths[0] : i === 1 || rand() < 0.75 ? pick(others, rand) : pick(client.truths, rand);
    last = want;
    return { look: Math.floor(rand() * 97), want };
  });
  return {
    ...base,
    phase: "dress",
    client: id,
    cards: {
      sign: shuffled(client.cards.sign, rand),
      pic: shuffled(teaching ? FIRST_PICTURES : client.cards.pic, rand),
      btn: shuffled(client.cards.btn, rand),
    },
    up: BARE,
    part: "sign",
    cursor: null,
    now: client.kind === "sky" && day > 1 ? Math.floor(rand() * 2) : 0,
    changedTruthAt: -Infinity,
    blownAt: -Infinity,
    turnedAt: -Infinity,
    events: eventsOf(client, day, shop, size, rand),
    crowd,
    // The first one stands there already: they are who the front is for.
    walkers: [{ id: 0, ...crowd[0], x: STOPS[0], leg: 0, t: 0, fate: "coming" }],
    nextIn: Infinity,
    waited: 0,
    clock: 0,
    changedAt: { sign: -Infinity, pic: -Infinity, btn: -Infinity },
    changes: 0,
    cameIn: 0,
    lostTo: { sign: 0, pic: 0, btn: 0, closed: 0 },
    saves: 0,
    redo: false,
    lastMiss: null,
    endIn: END_PAUSE,
    verdict: null,
  };
}

export function newGame(rand: () => number, slow: boolean, day = 1): ShopState {
  return openShop({ day, shop: 0, today: clientsOf(day, rand), fronts: [], streak: 0, total: 0, slow }, rand);
}

// ------------------------------------------------------------------ what is right

/** The card that is right for this passer-by. */
export function rightCard(s: ShopState, w: Pick<Walker, "want">, part: Part): CardId {
  const client = clientOf(s);
  if (part !== client.moving) return client.cards[part][0];
  return isPersonal(client) ? w.want : truthOf(s);
}

export function isRight(s: ShopState, w: Pick<Walker, "want">, part: Part, card: CardId | null = s.up[part]): boolean {
  const client = clientOf(s);
  if (part === "sign" && card === null) return s.clock - s.blownAt < graceOf(s.day);
  if (card === rightCard(s, w, part)) return true;
  const old = part === client.moving && !isPersonal(client) && s.clock - s.changedTruthAt < graceOf(s.day);
  return old && card !== null && client.truths.includes(card);
}

/** Those still to be won, the nearest to the door first. */
const coming = (s: ShopState) => s.walkers.filter((w) => w.fate === "coming").sort((a, b) => b.x - a.x);
/** Who will look at this part next, if anyone is on the way. */
export const nextToSee = (s: ShopState, part: Part): Walker | null =>
  coming(s).find((w) => w.leg <= PARTS.indexOf(part)) ?? null;

/** Is this part wrong for the next one who will look at it? */
export function isStale(s: ShopState, part: Part): boolean {
  const w = nextToSee(s, part);
  // Nobody in sight who would mind.
  if (part === clientOf(s).moving && isPersonal(clientOf(s)) && !w) return false;
  // Strictly by what is true now, or the one still allowed the old picture would hide the change.
  const strict = { want: w?.want ?? s.crowd[0].want };
  return s.up[part] !== rightCard(s, strict, part);
}

// ------------------------------------------------------------------ the player

/** In the first shop there is nothing to change, so the cards stay away. */
export const cardsOut = (s: ShopState) => s.phase === "dress" || (s.phase === "open" && !isTeachingShop(s) && !s.redo);
export const isDressed = (s: ShopState) => PARTS.every((p) => s.up[p] !== null);

/**
 * Hang a card on the part whose cards lie on the table. Just after the table turned
 * by itself a tap still means the cards before; not so while Jai's lesson holds the
 * clock (`held`): that guard could never pass then, and the lesson has its own.
 */
export function hang(s: ShopState, index: number, held = false): ShopState {
  const card = s.cards[s.part][index];
  if (!card || !cardsOut(s)) return s;
  const up = { ...s.up, [s.part]: card };
  if (s.phase === "dress") {
    const next = PARTS.find((p) => up[p] === null);
    return { ...s, up, part: next ?? s.part, cursor: null };
  }
  if (card === s.up[s.part]) return s.cursor === null ? s : { ...s, cursor: null };
  if (!held && s.clock - s.turnedAt < CARD_GUARD) return s;
  // One of the two still parts put right: on with the part that keeps changing.
  const part = clientOf(s).moving;
  return { ...s, up, part, cursor: null, changes: s.changes + 1, changedAt: { ...s.changedAt, [s.part]: s.clock } };
}

export function choosePart(s: ShopState, part: Part): ShopState {
  if (!cardsOut(s) || part === s.part) return s;
  return { ...s, part, cursor: null };
}

/** Arrow keys: up and down go through the parts, left and right point at a card; only `hangCursor` hangs it. */
export function step(s: ShopState, dir: "up" | "down" | "left" | "right"): ShopState {
  if (!cardsOut(s)) return s;
  if (dir === "up" || dir === "down") {
    return choosePart(s, PARTS[clamp(PARTS.indexOf(s.part) + (dir === "up" ? -1 : 1), 0, PARTS.length - 1)]);
  }
  const by = dir === "left" ? -1 : 1;
  const cards = s.cards[s.part];
  const from = s.cursor ?? cards.indexOf(s.up[s.part] as CardId);
  const to = from < 0 ? (by > 0 ? 0 : cards.length - 1) : (from + by + cards.length) % cards.length;
  return { ...s, cursor: to };
}

/** The key that hangs the card under the cursor. */
export const hangCursor = (s: ShopState, held = false): ShopState => (s.cursor === null ? s : hang(s, s.cursor, held));

export function open(s: ShopState): ShopState {
  if (s.phase !== "dress" || !isDressed(s)) return s;
  // Whoever left before the opening is not waited for.
  const none = !s.walkers.some((w) => w.fate === "coming");
  return { ...s, phase: "open", part: clientOf(s).moving, cursor: null, nextIn: isTeachingShop(s) ? Infinity : none ? 0 : gapOf(s) };
}

const eventNow = (s: ShopState) => s.events.find((e) => e.at === spawned(s));
export const spawned = (s: ShopState) => s.walkers.length;

// ------------------------------------------------------------------ time

/**
 * Was the front dressed wrong, not only overtaken by what changed since? Then
 * mending one card is not enough (Owner 2026-12-25: "ทุกเกมถ้าพลาดให้แก้ไขตั้งแต่ต้น ไม่ใช่แก้เฉพาะจุดที่พลาด").
 */
function dressedWrong(s: ShopState, w: Walker, part: Part): boolean {
  const card = s.up[part];
  if (card === null) return false;
  if (part !== clientOf(s).moving) return true;
  if (s.changes > 0) return false;
  if (!clientOf(s).truths.includes(card)) return true;
  const first = !s.walkers.some((o) => o.id < w.id && o.fate !== "coming" && o.why?.part !== "closed");
  return first && !Number.isFinite(s.changedTruthAt);
}

function leave(s: ShopState, w: Walker, part: Reason): { s: ShopState; w: Walker } {
  // The front is coming down for somebody already: the others only look.
  if (s.redo) return { s, w };
  const card = part === "closed" ? null : s.up[part];
  const mood = part === "closed" ? "slump" : (card && clientOf(s).moods[card]) || "off";
  const redo = part !== "closed" && dressedWrong(s, w, part);
  // The cards for what was wrong come to the table by themselves; while the front comes down none can be hung.
  const turn = redo ? { cursor: null } : part !== "closed" && part !== s.part && isStale(s, part) ? { part, cursor: null, turnedAt: s.clock } : {};
  return {
    s: { ...s, ...turn, redo, streak: 0, lostTo: { ...s.lostTo, [part]: s.lostTo[part] + 1 }, lastMiss: { id: w.id, part, card, want: w.want } },
    w: { ...w, fate: "away", t: 0, why: { part, card, mood } },
  };
}

const speedOf = (mood: Mood | undefined) => (mood === "run" || mood === "shiver" ? RUN : LEAVE);

function moveWalker(state: ShopState, walker: Walker, dt: number, pace: number): { s: ShopState; w: Walker } {
  let s = state;
  let w = walker;
  if (w.fate === "gone") return { s, w };
  if (w.fate === "in") return { s, w: { ...w, t: w.t + dt } };
  if (w.fate === "away") {
    const t = w.t + dt;
    const x = t < sulkOf(s) ? w.x : w.x + speedOf(w.why?.mood) * dt;
    return { s, w: { ...w, t, x, fate: x > GONE_X ? "gone" : "away" } };
  }
  const stop = STOPS[w.leg];
  if (w.x < stop) return { s, w: { ...w, x: Math.min(stop, w.x + WALK * pace * dt), t: 0 } };
  // The door was not there to be pressed yet: they wait at the sign.
  if (s.phase === "dress") {
    const waited = s.waited + dt;
    s = { ...s, waited };
    if (waited < patienceOf(s.day, w.id === 0)) return { s, w };
    return leave({ ...s, waited: 0, nextIn: 0 }, w, "closed");
  }
  if (w.leg === PARTS.length) {
    return { s: { ...s, cameIn: s.cameIn + 1, streak: s.streak + 1 }, w: { ...w, fate: "in", t: 0 } };
  }
  const t = w.t + dt * pace;
  if (t < (isTeachingShop(s) && w.id + w.leg === 0 ? FIRST_LOOK : LOOK[w.leg])) return { s, w: { ...w, t } };
  const part = PARTS[w.leg];
  if (!isRight(s, w, part)) return leave(s, w, part);
  if (s.clock - s.changedAt[part] <= SAVE_WINDOW) s = { ...s, saves: s.saves + 1, changedAt: { ...s.changedAt, [part]: -Infinity } };
  w = { ...w, leg: w.leg + 1, t: 0 };
  return { s, w };
}

function happen(s: ShopState, event: Event): ShopState {
  const events = s.events.filter((e) => e !== event);
  if (event.what === "wind") return { ...s, events, part: "sign", cursor: null, up: { ...s.up, sign: null }, blownAt: s.clock, turnedAt: s.part === "sign" ? s.turnedAt : s.clock };
  return { ...s, events, now: (s.now + 1) % clientOf(s).truths.length, changedTruthAt: s.clock };
}

export function tick(state: ShopState, seconds: number): ShopState {
  if ((state.phase !== "dress" && state.phase !== "open") || seconds <= 0) return state;
  const dt = seconds * (state.slow ? SLOW : 1);
  const pace = paceOf(state.day);
  let s: ShopState = { ...state, clock: state.clock + dt };
  const walkers: Walker[] = [];
  for (const before of s.walkers) {
    const { s: after, w } = moveWalker(s, before, dt, pace);
    s = after;
    walkers.push(w);
  }
  s = { ...s, walkers };
  if (s.redo) return walkers.some((w) => w.fate === "away" && w.why?.part !== "closed" && w.t >= sulkOf(s)) ? { ...s, phase: "quiet" } : s;

  if (spawned(s) < s.crowd.length) {
    // In the first shop the next one comes once the last is in.
    const settled = !walkers.some((w) => w.fate === "coming");
    if (isTeachingShop(s) && s.nextIn === Infinity && settled) s = { ...s, nextIn: 0.4 };
    s = { ...s, nextIn: s.nextIn - dt };
    const event = s.phase === "open" ? eventNow(s) : undefined;
    if (event && s.nextIn <= leadOf(s.day, event.what)) s = { ...happen(s, event), nextIn: leadOf(s.day, event.what) };
    if (s.nextIn <= 0) {
      const id = spawned(s);
      const cameBefore = isTeachingShop(s) && s.cameIn === 0;
      s = {
        ...s,
        walkers: [...s.walkers, { id, ...s.crowd[id], x: SPAWN_X, leg: 0, t: 0, fate: "coming" }],
        nextIn: s.phase === "dress" || cameBefore ? Infinity : gapOf(s),
          };
    }
  } else if (!s.walkers.some((w) => w.fate === "coming" || (w.fate === "away" && w.t < SULK))) {
    const endIn = s.endIn - dt;
    if (endIn > 0) return { ...s, endIn };
    return { ...s, endIn: 0, phase: s.cameIn >= need(s) ? "cheer" : "quiet" };
  }
  return s;
}

/** The part that sent most people away, for the one hint. */
export function worstPart(s: ShopState): Reason {
  if (s.redo && s.lastMiss) return s.lastMiss.part;
  return (["sign", "pic", "btn", "closed"] as const).reduce((a, b) => (s.lostTo[b] > s.lostTo[a] ? b : a));
}

export const startsAgain = (s: Pick<ShopState, "day" | "redo">) => s.day === 1 || s.redo;

/** On from a finished shop: the next shop, the same one from the start, or the day's result. */
export function goOn(s: ShopState, rand: () => number): ShopState {
  if (s.phase === "cheer") {
    const total = s.total + s.cameIn;
    const fronts = [...s.fronts, { client: s.client, up: s.up, sky: skyOf(s), count: s.cameIn }];
    if (s.shop + 1 < SHOPS_A_DAY) return openShop({ ...s, shop: s.shop + 1, fronts, total }, rand);
    return { ...s, phase: "result", verdict: "day", fronts, total };
  }
  if (s.phase === "quiet") {
    // Everything comes down and the shop starts again (Owner 2026-12-25: "ควรเริ่มต้นทำทั้งหมดใหม่"); from the second day too few people end the run.
    if (startsAgain(s)) return openShop({ ...s, streak: 0 }, rand);
    return { ...s, phase: "result", verdict: "over", total: s.total + s.cameIn };
  }
  if (s.phase === "result") {
    const { slow, total, streak } = s;
    // The same day with the same shopkeepers, from its first shop on.
    if (s.verdict === "over") return openShop({ day: s.day, shop: 0, today: s.today, fronts: [], streak: 0, total: 0, slow }, rand);
    const day = s.day + 1;
    return openShop({ day, shop: 0, today: clientsOf(day, rand), fronts: [], streak, total, slow }, rand);
  }
  return s;
}
