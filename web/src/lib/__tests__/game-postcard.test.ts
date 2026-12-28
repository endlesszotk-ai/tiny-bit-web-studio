/** The postcard's rules: moments, film, words, postmark and album. */
import test from "node:test";
import assert from "node:assert/strict";
import { POSTCARD_GUIDE, POSTCARD_LINES, POSTCARD_MARKS, POSTCARD_RANKS, POSTCARD_SPOTS, POSTCARD_STAMPS, POSTCARD_TAGS } from "../../data/games/postcard.ts";
import { mulberry32 } from "../../town/games/kit.ts";
import { lessonAfter, lessonNext, stepNow, type Lesson } from "../../town/games/guide.ts";
import { GAMES, betterScore } from "../../town/games/registry.ts";
import {
  CARD_FILE,
  CUE_SECONDS,
  FILM,
  FIRST,
  LAST_LOOK,
  MARK_BEST_X,
  MARK_GOOD,
  MARK_MAX_X,
  MARK_MIN_X,
  MARK_PERFECT,
  MARK_R,
  READ_SECONDS,
  STAMPS,
  STAMP_BOX,
  SWING,
  TEXT_LIMIT,
  WIND_ON,
  addToAlbum,
  albumTags,
  canShoot,
  catReady,
  changeSpot,
  choosePhoto,
  chooseStamp,
  cleanText,
  countTags,
  cueDone,
  framed,
  gradeMark,
  graphemes,
  hasTag,
  isFull,
  markX,
  newPostcard,
  press,
  readAlbum,
  tick,
  total,
  wrapText,
  type PostcardState,
} from "../../town/games/postcard/logic.ts";
import { LESSON, levelOf } from "../../town/games/postcard/lesson.ts";
import { FRAME, MOMENTS, SPOTS, TAGS, catchNow, newScene, stepScene, strikePose, walkTo, type Scene } from "../../town/games/postcard/scene.ts";
import { isTownTileSolid } from "../../town/townMap.ts";

const STAND = { x: 0, y: 0 };
const look = (spot = 0) => ({ spot, time: "day", season: "winter", heroClass: "warrior" }) as const;

/** `level` 4 has everything in it. */
function game(seed = 5, album = 0, level = 4) {
  const rand = mulberry32(seed);
  return { rand, s: newPostcard(look(), album, rand, false, level) };
}

function run(s: PostcardState, seconds: number, rand: () => number): PostcardState {
  let next = s;
  for (let i = 0; i < Math.round(seconds * 60); i += 1) next = tick(next, 1 / 60, STAND, rand);
  return next;
}

/** Straight to the postmark. */
function toMark(seed = 5, level = 4) {
  const { rand, s } = game(seed, 0, level);
  let next = s;
  for (let i = 0; i < FILM; i += 1) next = run(press(next, rand), WIND_ON + 0.05, rand);
  next = run(next, 2.5, rand);
  assert.equal(next.step, "pick");
  for (const step of ["write", "stamp", "mark"]) {
    next = press(next, rand);
    assert.equal(next.step, step);
  }
  return { rand, s: next };
}

/** Slams when the ring is nearest to `x`. */
function slamAt(s: PostcardState, x: number, rand: () => number): PostcardState {
  let next = s;
  for (let i = 0; i < 1200 && Math.abs(markX(next) - x) > 4; i += 1) next = tick(next, 1 / 120, STAND, rand);
  return run(press(next, rand), 0.6, rand);
}

test("scene: every moment turns up at every corner, never the same twice running, nobody walks through walls", () => {
  for (const [spot] of SPOTS.entries()) {
    const rand = mulberry32(11 + spot);
    let s: Scene = newScene({ ...look(spot), wanted: null }, rand);
    const ground: string[] = [];
    const air: string[] = [];
    let before = s;
    for (let i = 0; i < 60 * 120; i += 1) {
      s = stepScene(s, 1 / 60, STAND, rand);
      if (s.moment !== null && before.moment === null) ground.push(s.moment);
      if (s.letter !== null && before.letter === null) air.push("letter");
      if (s.wind !== null && before.wind === null) air.push("wind");
      assert.ok(s.moment === null || (s.letter === null && s.wind === null), "one thing at a time");
      for (const who of [...s.cats, ...(s.jai.act ? [s.jai] : [])]) {
        assert.ok(!isTownTileSolid(Math.round(who.x), Math.round(who.y)), `${SPOTS[spot].id} ${who.x},${who.y}`);
      }
      before = s;
    }
    assert.deepEqual(new Set([...ground, ...air]), new Set(MOMENTS), SPOTS[spot].id);
    for (const list of [ground, air]) list.forEach((m, i) => assert.notEqual(m, list[i + 1], `${SPOTS[spot].id} ${i}`));
    assert.ok(ground.length + air.length > 10, "something is always about to happen");
  }
});

test("scene: the wanted moment is the first of its kind", () => {
  for (const wanted of MOMENTS) {
    const rand = mulberry32(2);
    let s = newScene({ ...look(), wanted }, rand);
    for (let i = 0; i < 60 * 12 && s.wanted; i += 1) s = stepScene(s, 1 / 60, STAND, rand);
    assert.equal(s.wanted, null, wanted);
  }
});

test("scene: standing still brings a cat, walking into one sends it off, the hero stays in the picture", () => {
  const rand = mulberry32(4);
  let s = newScene({ ...look(), wanted: "sneak" }, rand);
  let sat = false;
  for (let i = 0; i < 60 * 20; i += 1) {
    s = stepScene(s, 1 / 60, STAND, rand);
    sat ||= catchNow(s).tags.includes("beside");
  }
  assert.ok(sat);
  const cat = { ...s.cats[0], x: s.hero.x + 0.8, y: s.hero.y, mode: "idle" as const, path: [] };
  const walking = stepScene({ ...s, cats: [cat, s.cats[1]] }, 1 / 60, { x: 1, y: 0 }, rand);
  assert.equal(walking.cats[0].mode, "flee");
  let far = s;
  for (let i = 0; i < 600; i += 1) far = stepScene(far, 1 / 60, { x: -1, y: 1 }, rand);
  const { x, y } = SPOTS[far.spot];
  assert.ok(far.hero.x >= x - 0.5 && far.hero.y + 1 <= y + 7.5);
  let tapped = walkTo(s, { x: x + 5, y: y + 5 });
  assert.ok(tapped.heroPath.length > 0);
  for (let i = 0; i < 300; i += 1) tapped = stepScene(tapped, 1 / 60, STAND, rand);
  assert.equal(tapped.heroPath.length, 0, "gets there");
});

test("photo: tags follow from who stands where", () => {
  const rand = mulberry32(8);
  const base = newScene({ ...look(), wanted: null }, rand);
  const [a, b] = base.cats;
  const away = { x: -9, y: -9, path: [] };
  const { hero } = SPOTS[0];
  const alone = { ...base, cats: [{ ...a, ...away }, { ...b, ...away }] };
  assert.deepEqual(catchNow(alone).tags, ["empty"]);
  assert.deepEqual(catchNow({ ...alone, time: "night" }).tags, ["night", "empty"]);
  assert.deepEqual(catchNow({ ...alone, cats: [{ ...a, ...hero, x: hero.x + 1, mode: "sit" }, alone.cats[1]] }).tags, ["cat", "beside"]);
  const chase = { ...alone, cats: [{ ...a, ...hero, mode: "chase" as const }, { ...b, x: hero.x + 1.5, y: hero.y, mode: "chase" as const }] };
  assert.deepEqual(catchNow(chase).tags, ["cats", "chase"]);
  assert.ok(catchNow(chase).peak);
  const sneaking = { ...alone, jai: { ...base.jai, x: hero.x + 1, y: hero.y - 1, act: "sneak" as const, phase: "pose" as const, t: 0.8 } };
  assert.deepEqual(catchNow(sneaking).tags, ["sneak"]);
  assert.deepEqual(catchNow({ ...sneaking, jai: { ...sneaking.jai, phase: "go" } }).tags, [], "not before he turns round");
  assert.ok(catchNow(strikePose(alone)).tags.includes("pose"));
  assert.equal(catchNow(sneaking, ["sneak"]).points, 0, "the same moment twice is worth nothing");
});

test("film: three frames, a moment to wind on, no clock that ends it, then the desk with the best photo in front", () => {
  const { rand, s } = game();
  let next = press(s, rand);
  assert.equal(next.shots.length, 1);
  assert.equal(press(next, rand), next, "still winding");
  next = run(next, WIND_ON + 0.05, rand);
  assert.ok(canShoot(next));
  next = run(press(next, rand), 120, rand);
  assert.equal(next.step, "shoot", "no hurry");
  next = press(next, rand);
  assert.ok(!canShoot(run(next, 1, rand)), "no fourth frame");
  next = run(next, LAST_LOOK + 0.05, rand);
  assert.equal(next.step, "pick");
  assert.equal(next.shots[next.pick].points, Math.max(...next.shots.map((p) => p.points)));
  assert.equal(press(next, rand), next, "a hurried last press does not choose");
  assert.equal(press(run(next, 0.5, rand), rand).step, "write");
  assert.equal(choosePhoto(next, 9).pick, 2);
  assert.equal(changeSpot(next, rand), next, "the camera is packed");
});

test("the kind to look for: only with the album, and a caught one makes room for the next", () => {
  for (const level of [1, 2]) assert.equal(game(5, 0, level).s.wanted, null);
  const { rand, s } = game(5, 0, FIRST.album);
  assert.ok(s.wanted);
  let next = { ...s, wanted: "wind" as const, scene: { ...s.scene, wind: 2 } };
  assert.ok(framed(next).tags.includes("wind"));
  next = press(next, rand) as typeof next;
  assert.ok(next.wanted && (next.wanted as string) !== "wind" && next.scene.wanted === next.wanted);
  assert.ok(framed({ ...next, wanted: "chase" }).points < framed({ ...next, shots: [] }).points, "the same moment twice is worth nothing");
});

test("postmark: no card can fail; every mark touches the stamp and has kind words", () => {
  assert.equal(gradeMark(MARK_BEST_X), "perfect");
  assert.equal(gradeMark(MARK_BEST_X + MARK_PERFECT + 1), "good");
  assert.equal(gradeMark(MARK_BEST_X - MARK_GOOD), "good");
  assert.equal(gradeMark(MARK_MAX_X), "off");
  assert.ok(MARK_MIN_X + MARK_R >= STAMP_BOX.x && MARK_MAX_X - MARK_R <= STAMP_BOX.x + STAMP_BOX.w);
  assert.ok((MARK_GOOD * 2 * (SWING / 2)) / (MARK_MAX_X - MARK_MIN_X) > 0.7, "time to see it and press");
  const { rand, s } = toMark();
  for (const x of [MARK_BEST_X, MARK_MIN_X + 6, MARK_MAX_X - 6]) {
    const done = slamAt(s, x, rand);
    assert.equal(done.step, "result");
    assert.ok(done.mark && POSTCARD_MARKS[done.mark.grade]);
  }
  const still = toMark(5, FIRST.swing - 1);
  assert.equal(markX(run(still.s, 7.3, still.rand)), MARK_BEST_X, "until `swing` it waits in the right place");
});

test("album: bits only add up, the best round is kept, and it survives the shared 'better score' rule", () => {
  const { s } = toMark();
  const first = addToAlbum(null, s.shots);
  const album = readAlbum(first);
  assert.equal(album.points, total(s.shots));
  for (const tag of s.shots.flatMap((p) => p.tags)) assert.ok(hasTag(album.bits, tag));
  const poor = [{ ...s.shots[0], tags: ["night" as const], points: 1 }];
  const later = addToAlbum(first, poor);
  assert.equal(readAlbum(later).points, album.points);
  assert.equal(countTags(readAlbum(later).bits), countTags(album.bits | (1 << TAGS.indexOf("night"))));
  assert.equal(betterScore(GAMES.postcard, first, later), later);
  assert.equal(TAGS.length, 12);
  // Another round looks for something the album does not have.
  const full = (1 << TAGS.length) - 1;
  const onlyWind = full & ~(1 << TAGS.indexOf("wind"));
  for (let seed = 0; seed < 5; seed += 1) assert.equal(game(seed, onlyWind).s.wanted, "wind");
});

test("words: sixty letters as a reader counts them, emoji whole, empty allowed", () => {
  assert.equal(graphemes("ที่นี่").length, 2);
  assert.equal(graphemes(cleanText("ก".repeat(200))).length, TEXT_LIMIT);
  assert.equal(cleanText("👩‍👩‍👧".repeat(80)), "👩‍👩‍👧".repeat(TEXT_LIMIT));
  assert.equal(cleanText("ก\n\nข"), "ก ข");
  assert.equal(cleanText(""), "");
  assert.deepEqual(wrapText("", 10, (l) => l.length), []);
});

test("words: Thai breaks between words, never before a vowel or tone mark", () => {
  const width = (line: string) => graphemes(line).length;
  const samples = [...POSTCARD_LINES, "น้ำท่วมทุ่งผักบุ้งโหรงเหรง ๆ จำได้ไหมว่าเคยไปเที่ยวด้วยกันที่นี่", "ก".repeat(45), "Hello from a small pixel town!"];
  for (const text of samples) {
    for (const max of [6, 9, 14]) {
      const lines = wrapText(text, max, width);
      assert.equal(lines.join("").replace(/\s/g, ""), text.replace(/\s/g, ""), "no letter lost");
      for (const line of lines) {
        assert.doesNotMatch(line, /^[\p{M}ะาำๅๆ]/u, line);
        assert.ok(width(line) <= max + 2, `${line} in ${max}`);
      }
    }
  }
});

test("words: the drawn card breaks by the site's word list, loan words stay whole (T-6)", () => {
  const width = (line: string) => graphemes(line).length;
  const lines = wrapText("แพ็กเกจพิกเซลจากโรงเตี๊ยมเวิร์กช็อป", 7, width);
  assert.deepEqual(lines, ["แพ็กเกจ", "พิกเซล", "จาก", "โรงเตี๊ยม", "เวิร์กช็อป"]);
});

test("everything has its words, and the saved file its name", () => {
  for (const tag of TAGS) assert.ok(POSTCARD_TAGS[tag].name && POSTCARD_TAGS[tag].how, tag);
  for (const { id } of SPOTS) assert.ok(POSTCARD_SPOTS[id].card, id);
  assert.equal(STAMPS.length, 7);
  for (const id of STAMPS) assert.ok(POSTCARD_STAMPS[id], id);
  assert.match(CARD_FILE, /^[a-z-]+\.png$/);
  const { s } = toMark();
  assert.equal(chooseStamp({ ...s, step: "stamp", stamp: 0 }, -1).stamp, 6);
});

test("album: a photo of two cats is also a photo of a cat, so no hint asks for it again", () => {
  const { s } = toMark();
  const shot = { ...s.shots[0], tags: ["cats" as const, "beside" as const] };
  assert.deepEqual(albumTags([shot]), ["cat", "cats", "beside"]);
  assert.ok(hasTag(readAlbum(addToAlbum(null, [shot])).bits, "cat"));
  assert.ok(!isFull(readAlbum(addToAlbum(null, [shot])).bits));
  assert.ok(isFull(readAlbum(addToAlbum(null, [{ ...shot, tags: TAGS }])).bits));
});

/** A person's round: sees gold worth at least `bar`, presses 0.7 s later. */
function round(seed: number, bar = 40) {
  const rand = mulberry32(seed);
  let s: PostcardState = newPostcard(look(seed % SPOTS.length), 0, rand, false, 4);
  let due = Infinity;
  let gold = 0;
  for (let t = 0; s.step === "shoot" && t < 240; t += 0.05) {
    s = tick(s, 0.05, STAND, rand);
    if (due === Infinity && canShoot(s) && framed(s).points >= (t > 100 ? 40 : bar)) due = t + 0.7;
    if (t < due) continue;
    s = press(s, rand);
    if (s.shots[s.shots.length - 1].points >= 40) gold += 1;
    due = Infinity;
  }
  return { points: total(s.shots), shots: s.shots.length, gold };
}

test("pace: whoever presses 0.7 s after the frame turns gold has the moment, nearly always, and good rounds reach good ranks", () => {
  const rounds = Array.from({ length: 60 }, (_, i) => round(i));
  assert.ok(rounds.every((r) => r.shots === FILM), "three photos within two minutes, standing still");
  const share = rounds.reduce((sum, r) => sum + r.gold, 0) / (60 * FILM);
  assert.ok(share > 0.85, `${share}`);
  const patient = Array.from({ length: 60 }, (_, i) => round(i, 90));
  const from = (list: typeof rounds, i: number) => list.filter((r) => r.points >= POSTCARD_RANKS[i].from).length / list.length;
  // Over 200 rounds about 4 % reach the second rank, with or without the flower cart on the map.
  assert.ok(from(rounds, 1) < 0.1 && from(rounds, 2) > 0.8, "taking the first gold is a good round");
  assert.ok(from(patient, 1) > 0.8 && from(patient, 0) > 0.1 && from(patient, 0) < 0.5, "waiting for two things at once a better one");
});

test("the first photo: the cat waits until the line is read, comes to sit in the picture at every corner, and stays", () => {
  for (const [spot] of SPOTS.entries()) {
    const rand = mulberry32(3 + spot);
    let s = press(newPostcard(look(spot), 0, rand), rand);
    const before = s.scene.cats[0];
    s = run(s, READ_SECONDS - 0.1, rand);
    assert.deepEqual(s.scene.cats[0], before);
    assert.equal(press(s, rand), s, "no photo without the cat");
    s = run(s, 8, rand);
    assert.ok(catReady(s) && canShoot(s), SPOTS[spot].id);
    assert.deepEqual(framed(s).tags, ["cat", "beside"]);
    s = run(s, 90, rand);
    assert.ok(catReady(s), "for ever");
    s = press(s, rand);
    assert.equal(s.shots.length, 0, "first Jai jumps in");
    s = run(s, CUE_SECONDS + 0.05, rand);
    assert.ok(cueDone(s));
    const { jai } = s.scene;
    assert.ok(jai.x > SPOTS[spot].x && jai.x + 1 < SPOTS[spot].x + FRAME.w);
    s = press(s, rand);
    assert.ok(s.shots[0].tags.includes("sneak") && s.shots[0].tags.includes("beside"), s.shots[0].tags.join());
    assert.equal(run(s, LAST_LOOK + 0.1, rand).step, "write", "one photo, nothing to choose");
  }
});

test("lesson: the first card waits at every step and cannot fail; then one new thing to a card, with the clock stopped", () => {
  const { rand, s } = game(5, 0, 0);
  let state = s;
  let lesson: Lesson<PostcardState> = lessonAfter(LESSON, { seen: [], now: null }, state);
  const to = (next: PostcardState) => {
    state = next;
    lesson = lessonAfter(LESSON, lesson, state);
  };
  const wait = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i += 1) {
      const step = stepNow(LESSON, lesson);
      if (cueDone(state)) to(press(state, rand));
      to(tick(state, step && !step.runs ? 0 : 1 / 60, STAND, rand));
    }
  };
  const met: (string | undefined)[] = [];
  for (const [seconds, id] of [[30, "hello"], [2, "frame"], [30, "shoot"], [30, "write"], [30, "stamp"], [30, "mark"]] as const) {
    if (id !== "frame" && id !== "hello") wait(12);
    met.push(stepNow(LESSON, lesson)?.id);
    assert.equal(stepNow(LESSON, lesson)?.id, id);
    wait(seconds);
    if (id !== "frame") to(press(state, rand));
  }
  assert.equal(stepNow(LESSON, lesson), null);
  assert.deepEqual([state.mark?.grade, levelOf(lesson.seen)], ["perfect", FIRST.film]);
  assert.equal(levelOf(["hello", "frame"]), 0, "a lesson left halfway starts over");
  const later = LESSON.filter((step) => step.when);
  for (const [name, level] of Object.entries(FIRST)) {
    const at = game(5, 0, level).s;
    const now = later.filter((step) => step.when!(at) || step.when!({ ...at, step: "mark" }));
    assert.deepEqual(now.map((step) => step.id), [name]);
    assert.ok(now[0].next && !now[0].runs, "waits for the player's own 'ready'");
    lesson = lessonNext(LESSON, lessonAfter(LESSON, { ...lesson, now: null }, name === "swing" ? { ...at, step: "mark" } : at), at);
    assert.equal(levelOf(lesson.seen), level, "a visitor who comes back goes on from there");
  }
  for (const say of Object.values(POSTCARD_GUIDE)) assert.ok(say.length <= 70, say);
});
