/** The shop's mini-game: every wrong card has its reason, the street plays fair, and the lesson comes when it is needed. */
import test from "node:test";
import assert from "node:assert/strict";
import { CARD_NAMES, CLIENT_TEXT, SHOPFRONT_TEXT, wrongText } from "../../data/games/shopfront.ts";
import { lessonAfter, type Lesson } from "../../town/games/guide.ts";
import { mulberry32 } from "../../town/games/kit.ts";
import { CLIENTS, DAYS, FIRST_PICTURES, PARTS, iconOf, type ClientId, type Part } from "../../town/games/shopfront/clients.ts";
import { ICONS, iconPixels } from "../../town/games/shopfront/icons.ts";
import { LESSON } from "../../town/games/shopfront/lesson.ts";
import {
  choosePart,
  crowdSize,
  goOn,
  hang,
  hangCursor,
  isDressed,
  isStale,
  need,
  newGame,
  nextToSee,
  open,
  rightCard,
  step,
  tick,
  worstPart,
  type ShopState,
} from "../../town/games/shopfront/logic.ts";
import { RANGES, layoutOf, targetRect } from "../../town/games/shopfront/renderer.ts";
import { roomyStage } from "../../town/games/roomyStage.ts";

const DT = 1 / 30;
const IDS = Object.keys(CLIENTS) as ClientId[];
const BARE = { sign: null, pic: null, btn: null };
const put = (s: ShopState, part: Part, card: string) => {
  const at = choosePart(s, part);
  return hang(at, at.cards[part].indexOf(card as never));
};
/** Dresses the shop for the one who waits; `wrong` hangs another card on that part. */
function dress(s: ShopState, wrong?: Part): ShopState {
  for (const part of PARTS) {
    const right = rightCard(s, s.walkers.at(-1)!, part);
    s = put(s, part, part === wrong ? (s.cards[part].find((c) => c !== right && !CLIENTS[s.client].truths.includes(c)) ?? s.cards[part].find((c) => c !== right)!) : right);
  }
  return s;
}
/** Plays an open shop to its end; `see` seconds pass before a stale part is changed, Infinity: never. */
function run(s: ShopState, see: number, watch?: (s: ShopState) => void): ShopState {
  let since = 0;
  for (let t = 0; t < 200 && s.phase === "open"; t += DT) {
    s = tick(s, DT);
    watch?.(s);
    // News, weather and a lost board show at once; what somebody wants, when they are in the picture.
    const personal = ["want", "hands"].includes(CLIENTS[s.client].kind);
    const bad = PARTS.find((p) => isStale(s, p) && (s.up[p] === null || !personal || (nextToSee(s, p)?.x ?? -999) > -95));
    since = bad ? since + DT : 0;
    if (bad && since > see) s = put(s, bad, rightCard(s, nextToSee(s, bad) ?? s.crowd[0], bad));
  }
  return s;
}
/** A game with every shop of the first `days` days, played with the given delay. */
function* shops(seed: number, days: number, see = 0.8) {
  const rand = mulberry32(seed);
  let s = newGame(rand, false);
  while (s.day <= days) {
    yield s;
    const played = run(open(dress(s)), see);
    assert.equal(played.phase, "cheer", `seed ${seed}: ${s.day} ${s.client} ${played.cameIn}/${crowdSize(played)} ${JSON.stringify(played.lostTo)}`);
    s = goOn(played, rand);
    if (s.phase === "result") s = goOn(s, rand);
  }
}

test("every card has a drawing and a name, and every wrong card something of its own to be said", () => {
  for (const id of IDS) {
    const { cards, truths, moving, skies, kind } = CLIENTS[id];
    for (const part of PARTS) {
      assert.equal(new Set(cards[part]).size, 3, `${id} ${part}`);
      for (const card of cards[part]) {
        assert.ok(ICONS[iconOf(card)] && CARD_NAMES[card], card);
        const neverWrong = part !== moving && card === cards[part][0];
        if (neverWrong) continue;
        const said = wrongText(id, part, card, truths[0]);
        assert.ok(said.length > 4, `${id} ${card}`);
        // Where each passer-by wants another thing, that is the reason.
        if (kind !== "want" || part !== moving) assert.doesNotMatch(said, /^อยากได้/, `${id} ${card}`);
      }
    }
    for (const truth of truths) assert.ok(cards[moving].includes(truth), `${id} ${truth}`);
    assert.equal(skies?.length ?? truths.length, truths.length);
    assert.equal(CLIENT_TEXT[id].news !== undefined, kind === "sky" || kind === "news", id);
    assert.deepEqual(CLIENT_TEXT[id].ask.flatMap(([, part]) => part ?? []), ["sign", "pic", "btn"], id);
  }
  for (const id of Object.keys(ICONS) as (keyof typeof ICONS)[]) assert.ok(iconPixels(id).filter(Boolean).length > 40, id);
});

test("the words name no money, no real shop, and promise nothing", () => {
  const all = JSON.stringify([CARD_NAMES, CLIENT_TEXT, SHOPFRONT_TEXT]);
  assert.doesNotMatch(all, /บาท|฿|ราคา|\d+\s*%|รับประกัน|ยอดขาย/);
});

test("the first shop teaches: it waits for ever, nothing changes, and a wrong card brings the whole front down", () => {
  let s = newGame(mulberry32(1), false);
  assert.equal(s.client, "baker");
  assert.deepEqual([...s.cards.pic].sort(), [...FIRST_PICTURES].sort());
  for (let i = 0; i < 3000; i += 1) s = tick(s, DT);
  assert.equal(s.phase, "dress");
  assert.equal(s.walkers.length, 1);
  assert.equal(open(s), s, "not before all three hang");
  for (const wrong of PARTS) {
    let shop = run(open(dress(newGame(mulberry32(2), false), wrong)), 0.8);
    assert.deepEqual([shop.phase, shop.lastMiss?.part, worstPart(shop), shop.walkers.length], ["quiet", wrong, wrong, 1]);
    shop = goOn(shop, mulberry32(3));
    assert.deepEqual([shop.phase, shop.client, shop.part, shop.up], ["dress", "baker", "sign", BARE]);
    shop = run(open(dress(shop)), 0.8);
    assert.deepEqual([shop.phase, shop.cameIn], ["cheer", need(shop)]);
  }
});

test("dressed wrong is chosen again from the sign on every day; overtaken by a change is not", () => {
  for (const s of shops(9, 3)) {
    for (const wrong of PARTS) {
      const shop = run(open(dress(s, wrong)), Infinity);
      assert.deepEqual([shop.phase, shop.redo, shop.lastMiss?.part], ["quiet", true, wrong], `${s.day} ${s.client} ${wrong}`);
      const again = goOn(shop, mulberry32(1));
      assert.deepEqual([again.phase, again.day, again.shop, again.client, again.up, again.total, again.redo], ["dress", s.day, s.shop, s.client, BARE, s.total, false]);
    }
    if (s.day === 1 && s.shop === 0) continue;
    assert.equal(run(open(dress(s)), Infinity).redo, false, `${s.day} ${s.client}: left as it was`);
  }
});

test("a hand that sees and changes wins every shop of three days; one that never changes scrapes by at best", () => {
  for (let seed = 1; seed <= 25; seed += 1) {
    for (const s of shops(seed, 3)) {
      const played = run(open(dress(s)), 0.8);
      assert.equal(played.phase, "cheer", `seed ${seed} ${s.client}`);
      if (s.day === 1 && s.shop === 0) continue;
      const asleep = run(open(dress(s)), Infinity);
      assert.ok(asleep.cameIn <= need(asleep), `seed ${seed} ${s.client} ${asleep.cameIn}`);
      assert.ok(asleep.cameIn < played.cameIn, `seed ${seed} ${s.client}`);
    }
  }
});

test("after a change the old card is let pass long enough to read and tap, then no more", () => {
  for (const s of shops(4, 3)) {
    if (CLIENTS[s.client].kind !== "sky" && CLIENTS[s.client].kind !== "news") continue;
    let changedAt = -1;
    run(open(dress(s)), Infinity, (now) => {
      if (Number.isFinite(now.changedTruthAt)) changedAt = now.changedTruthAt;
      const w = now.walkers.find((p) => p.why && p.t === 0);
      if (w && changedAt >= 0 && w.why!.part === CLIENTS[s.client].moving) assert.ok(now.clock - changedAt >= 2, s.client);
    });
  }
});

/** Nobody touches it, whatever changes. */
const asleep = (s: ShopState) => run(open(dress(s)), Infinity);

test("while the front comes down no card is pointed at, so the big button has none to hang", () => {
  let s = open(dress(newGame(mulberry32(2), false, 2), "sign"));
  s = step(s, "right");
  assert.notEqual(s.cursor, null);
  while (!s.redo) s = tick(s, DT);
  assert.deepEqual([s.phase, s.cursor, step(s, "right").cursor, hangCursor(s, true) === s], ["open", null, null, true]);
});

test("a quiet shop comes down whole and starts again on the first day; later it ends the run", () => {
  const rand = mulberry32(3);
  let s = goOn(run(open(dress(newGame(rand, false))), 0.8), rand);
  assert.equal(s.shop, 1);
  const total = s.total;
  s = goOn(asleep(s), rand);
  assert.deepEqual([s.phase, s.shop, s.total, s.up], ["dress", 1, total, BARE]);
  // The same day again, with the same shopkeepers, from its first shop.
  for (const day of [2, 3, 5]) {
    const second = { ...goOn({ ...newGame(rand, false, day), phase: "cheer" }, rand), total: 9 };
    assert.equal(second.shop, 1);
    const late = goOn({ ...second, phase: "quiet" }, rand);
    assert.deepEqual([late.phase, late.verdict], ["result", "over"]);
    const again = goOn(late, rand);
    assert.deepEqual([again.phase, again.day, again.shop, again.today, again.total, again.fronts, again.up], ["dress", day, 0, second.today, 0, [], BARE]);
  }
});

test("from the second day the one at the sign loses patience with a closed shop", () => {
  let s = newGame(mulberry32(5), false, 2);
  for (let i = 0; i < 30 * 40; i += 1) s = tick(s, DT);
  assert.ok(s.lostTo.closed >= 2);
  assert.equal(s.lastMiss?.part, "closed");
  assert.equal(open(dress(s)).phase, "open");
});

test("the wind takes the sign, its cards come by themselves, and hanging it goes back to the moving part", () => {
  let seen = 0;
  for (const s of shops(6, 3)) {
    if (s.day !== 3) continue;
    let blown: ShopState | null = null;
    run(open(dress(s)), 0.8, (now) => {
      if (now.up.sign === null) blown ??= now;
    });
    assert.ok(blown, s.client);
    const b: ShopState = blown;
    assert.equal(b.part, "sign");
    let later = b;
    for (let i = 0; i < 15; i += 1) later = tick(later, DT);
    assert.equal(put(later, "sign", CLIENTS[s.client].cards.sign[0]).part, CLIENTS[s.client].moving);
    seen += 1;
  }
  assert.equal(seen, 3);
});

test("keys: arrows go round the cards and parts, one key hangs, and an open shop changes at once", () => {
  let s = newGame(mulberry32(7), false);
  assert.equal(hangCursor(s), s);
  s = step(step(step(s, "right"), "right"), "left");
  assert.equal(s.cursor, 0);
  s = hangCursor(s);
  assert.deepEqual([s.up.sign, s.part, s.cursor], [s.cards.sign[0], "pic", null]);
  s = step(s, "up");
  assert.equal(s.part, "sign");
  // In the first shop there is nothing to take while people walk in.
  const first = open(dress(newGame(mulberry32(7), false)));
  assert.equal(step(first, "right"), first);
  s = open(dress(newGame(mulberry32(7), false, 2)));
  for (let i = 0; i < 20; i += 1) s = tick(s, DT);
  // On the open shop too the arrows only point; Enter hangs.
  const next = step(s, "right");
  assert.deepEqual(next.up, s.up);
  assert.equal(next.changes, 0);
  const hung = hangCursor(next);
  assert.notEqual(hung.up.btn, s.up.btn);
  assert.equal(hung.cursor, null);
});

test("the days bring other shopkeepers, later ones never two of a kind, and the same seed the same day", () => {
  assert.equal(new Set(DAYS.flat()).size, 9);
  for (let seed = 0; seed < 60; seed += 1) {
    const s = newGame(mulberry32(seed), false, 4);
    assert.equal(new Set(s.today.map((id) => CLIENTS[id].kind)).size, 3);
    assert.deepEqual(newGame(mulberry32(seed), false, 4), s);
    assert.ok(crowdSize(s) > need(s));
  }
});

test("lesson: the opening goes part by part, and each kind of change is taught once, when it is there", () => {
  let lesson: Lesson<ShopState> = { seen: [], now: null };
  const at: Record<string, string> = {};
  const check = (s: ShopState) => {
    lesson = lessonAfter(LESSON, lesson, s);
    if (lesson.now && !(lesson.now.id in at)) at[lesson.now.id] = `${s.day} ${s.client} ${s.phase}`;
  };
  for (const s of shops(8, 3)) {
    check(s);
    let d = s;
    for (const part of PARTS) check((d = put(d, part, rightCard(d, d.walkers.at(-1)!, part))));
    assert.ok(isDressed(d));
    check((d = open(d)));
    check(run(d, 0.8, check));
  }
  assert.deepEqual(at, {
    sign: "1 baker dress",
    pic: "1 baker dress",
    btn: "1 baker dress",
    open: "1 baker dress",
    watch: "1 baker open",
    want: "1 toys dress",
    wantNext: "1 toys open",
    sky: "1 cook open",
    early: "2 barber dress",
    news: "2 barber open",
    hands: "2 florist dress",
    wind: "3 cats open",
  });
});

test("lesson: Jai points at the one who will look next, not at somebody who gave up waiting (review of PR #88)", () => {
  for (const [client, id, part] of [["florist", "hands", "btn"], ["toys", "want", "pic"]] as const) {
    let s = shops(8, 3).find((x) => x.client === client)!;
    for (const p of PARTS.slice(0, PARTS.indexOf(part))) s = put(s, p, rightCard(s, s.walkers[0], p));
    // The first one has left; the day of the toys has nobody who gives up, so it is said here.
    s = { ...s, part, walkers: s.walkers.map((w) => ({ ...w, fate: "away" as const, why: { part: "closed" as const, card: null, mood: "slump" as const } })), nextIn: 0 };
    let lesson: Lesson<ShopState> = { seen: LESSON.filter((x) => x.id !== id).map((x) => x.id), now: null };
    assert.equal(lessonAfter(LESSON, lesson, s).now, null, `${id}: nobody to look at yet`);
    for (let t = 0; t < 5 && !lesson.now; t += DT) lesson = lessonAfter(LESSON, lesson, (s = tick(s, DT)));
    assert.equal(lesson.now?.id, id);
    assert.deepEqual(LESSON.find((x) => x.id === id)!.at!(s), { walker: nextToSee(s, part)!.id });
    assert.equal(nextToSee(s, part)!.id, 1);
    assert.ok(s.walkers[0].x >= nextToSee(s, part)!.x + 30, `${id}: the two stand on one spot`);
  }
});

test("lesson: 'the shop is empty' is said only when it is (review of PR #88)", () => {
  let s = open(dress(newGame(mulberry32(7), false, 2)));
  assert.equal(s.client, "barber");
  s = { ...s, up: { ...s.up, btn: "walkin" }, changedTruthAt: s.clock };
  const lesson: Lesson<ShopState> = { seen: LESSON.filter((x) => x.id !== "news").map((x) => x.id), now: null };
  assert.equal(lessonAfter(LESSON, lesson, { ...s, now: 0 }).now, null);
  assert.equal(lessonAfter(LESSON, lesson, { ...s, now: 1, up: { ...s.up, btn: "queue" } }).now?.id, "news");
});

/** Plays with the lesson as the window does: while Jai holds the clock, no time passes for the rules. */
function learn(seed: number, days: number, hand: "tap" | "keys") {
  const rand = mulberry32(seed);
  let lesson: Lesson<ShopState> = { seen: [], now: null };
  const held = () => lesson.now !== null && !LESSON.find((x) => x.id === lesson.now!.id)!.runs;
  const to = (next: ShopState) => {
    lesson = lessonAfter(LESSON, lesson, next);
    return next;
  };
  /** One thing a player does towards the right card; never more than one press at a time. */
  const act = (s: ShopState, part: Part): ShopState => {
    if (s.part !== part) return to(hand === "tap" ? choosePart(s, part) : step(s, PARTS.indexOf(part) < PARTS.indexOf(s.part) ? "up" : "down"));
    const at = s.cards[part].indexOf(rightCard(s, nextToSee(s, part) ?? s.walkers.at(-1)!, part));
    if (hand === "tap") return to(hang(s, at, held()));
    return to(s.cursor === at ? hangCursor(s, held()) : step(s, "right"));
  };
  let s = to(newGame(rand, false));
  for (let i = 0; i < days * 3; i += 1) {
    while (!isDressed(s)) s = act(s, s.part);
    s = to(open(s));
    let presses = 0;
    let wait = 0;
    for (let t = 0; t < 200 && s.phase === "open"; t += DT) {
      const before = s;
      s = to(tick(s, held() ? 0 : DT));
      if (!held()) presses = 0;
      const bad = PARTS.find((p) => isStale(s, p) && (s.up[p] === null || (nextToSee(s, p)?.x ?? -999) > -95));
      wait = bad ? wait + DT : 0;
      // A held clock waits for the player; else they need a moment to see it.
      if (bad && (held() || wait > 0.5)) {
        s = act(s, bad);
        if (held()) assert.ok((presses += 1) <= 6, `seed ${seed}, day ${s.day}, ${s.client}: "${lesson.now!.id}" does not let go`);
      } else assert.ok(s !== before || !held(), "nothing to do and no time");
    }
    assert.equal(s.phase, "cheer", `seed ${seed}, day ${s.day}, ${s.client}, ${hand}`);
    s = to(goOn(s, rand));
    if (s.phase === "result") s = to(goOn(s, rand));
  }
  return lesson.seen;
}

test("lesson: while Jai holds the clock the right card can always be hung, by tap and by keys (day 3, the first wind)", () => {
  for (const hand of ["tap", "keys"] as const) {
    for (let seed = 0; seed < 60; seed += 1) {
      assert.deepEqual(LESSON.filter((x) => !learn(seed, 4, hand).includes(x.id)).map((x) => x.id), [], `${hand} ${seed}`);
    }
  }
});

test("layout: shop, people and cards are on the picture at every size, cards at least 44 px", () => {
  for (const [w, h, dpr] of [[374, 460, 2], [344, 400, 3], [304, 220, 2], [456, 330, 2], [1008, 420, 1], [1264, 450, 1]]) {
    const stage = roomyStage({ w, h }, dpr, RANGES);
    const l = layoutOf(stage);
    const s = newGame(mulberry32(1), false);
    for (const r of [...PARTS.map((p) => l.parts[p]), l.card(0), l.card(1), l.card(2), targetRect(l, s, { walker: 0 }), targetRect(l, s, "cards")]) {
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= l.w && r.y + r.h <= l.h, `${w}x${h}`);
    }
    assert.ok(l.card(1).x >= l.card(0).x + l.card(0).w);
    assert.ok(l.card(0).w * stage.css >= 44 && l.card(0).h * stage.css >= 44, `${w}x${h}`);
  }
});
