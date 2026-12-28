import assert from "node:assert/strict";
import { test } from "node:test";
import { EVENT_ART, EVENT_PALETTE } from "../../town/eventArt.ts";
import { FOLK, newFolk, stepFolk } from "../../town/folk.ts";
import { TOWN_CATS } from "../../town/townCast.ts";
import {
  BIRD_SECONDS,
  CHAT_SPOTS,
  CHAT_TALK_SECONDS,
  CHAT_WALK_SECONDS,
  EVENT_KINDS,
  birdAt,
  chatBubbles,
  eventFromSearch,
  newEvents,
  stepEvents,
  type EventKind,
  type EventWorld,
  type EventsState,
} from "../../town/townEvents.ts";
import { createWalker, findPath, makeBlocked, occupiedTiles, walkerPosition } from "../../town/townLogic.ts";
import { JAI_START, TOWN_BUILDINGS, TOWN_SPAWN, doorApproach, isTownTileSolid, type TilePoint } from "../../town/townMap.ts";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeWorld(overrides: Partial<EventWorld> = {}): EventWorld {
  const hero = overrides.hero ?? { x: 14, y: 14 };
  const folk = overrides.folk ?? newFolk();
  const cats =
    overrides.cats ??
    TOWN_CATS.map((c, i) => createWalker(c.start, i % 2 ? "left" : "right"));
  return {
    quiet: true,
    hero,
    people: overrides.people ?? [hero, JAI_START],
    view: overrides.view ?? { x: 40, y: 40, w: 320, h: 240 },
    cats,
    follower: null,
    folk,
    ...overrides,
  };
}

function key(p: TilePoint): string {
  return `${p.x},${p.y}`;
}

test("timing: initial wait and gaps are 40-80s, 60+ events never repeat consecutively and all 3 kinds occur", () => {
  const rand = mulberry32(2026);
  let state: EventsState = newEvents(rand);
  assert.ok(state.wait >= 40 && state.wait <= 80, `initial wait ${state.wait}`);

  let world = makeWorld({ hero: { x: 12, y: 14 } });
  const seen = new Set<EventKind>();
  const sequence: EventKind[] = [];
  let prevKind: EventKind | null = null;
  let count = 0;
  let steps = 0;

  while (count < 65 && steps < 200_000) {
    steps += 1;
    const before = state.now;
    const res = stepEvents(state, 0.1, world, rand);
    state = res.state;
    world = {
      ...world,
      folk: res.folk,
      cats: res.cat
        ? world.cats.map((c, i) => (i === res.cat!.index ? res.cat!.walker : c))
        : world.cats,
    };

    if (!before && state.now) {
      count += 1;
      const k = state.now.kind;
      assert.notEqual(k, prevKind, `repeated event ${k} at #${count}`);
      prevKind = k;
      seen.add(k);
      sequence.push(k);
    }
    if (before && !state.now) {
      assert.ok(state.wait >= 40 && state.wait <= 80, `gap wait ${state.wait}`);
    }
  }

  assert.ok(count >= 60, `only saw ${count} events`);
  for (const k of EVENT_KINDS) {
    assert.equal(seen.has(k), true, `missing event kind ${k} in ${sequence.join(",")}`);
  }
});

test("quiet=false: wait does not decrease and active events of all 3 kinds end in one frame", () => {
  const rand = mulberry32(77);
  const idle = newEvents(rand);
  const resIdle = stepEvents(idle, 10, makeWorld({ quiet: false }), rand);
  assert.equal(resIdle.state.wait, idle.wait);
  assert.equal(resIdle.state.now, null);

  for (const kind of EVENT_KINDS) {
    let s = newEvents(rand, kind);
    const cats =
      kind === "butterfly"
        ? TOWN_CATS.map((c, i) => createWalker(i === 0 ? { x: 15, y: 16 } : c.start))
        : TOWN_CATS.map((c) => createWalker(c.start));
    const w = makeWorld({ hero: { x: 14, y: 16 }, cats });
    for (let attempt = 0; attempt < 30 && s.now?.kind !== kind; attempt += 1) {
      s = stepEvents(s, attempt === 0 ? 2.1 : 5.1, w, rand).state;
    }
    assert.equal(s.now?.kind, kind, `failed to start ${kind}`);

    const ended = stepEvents(s, 1 / 60, { ...w, quiet: false }, rand);
    assert.equal(ended.state.now, null, `${kind} did not end immediately`);
    assert.equal(ended.state.last, kind);
    assert.ok(ended.state.wait >= 40 && ended.state.wait <= 80);
    assert.deepEqual(ended.heldFolk, []);
    assert.equal(ended.cat, null);
  }
});

test("birds: entire flock is outside view at start and end for both directions and narrow/wide screens", () => {
  const views = [
    { x: 10, y: 20, w: 180, h: 320 },
    { x: 10, y: 20, w: 700, h: 400 },
  ];
  for (const view of views) {
    for (const right of [true, false]) {
      const rand = () => (right ? 0.1 : 0.9);
      let s = newEvents(rand, "birds");
      const w = makeWorld({ view });
      s = stepEvents(s, 2.1, w, rand).state;
      assert.equal(s.now?.kind, "birds");
      const ev = s.now!;
      assert.equal(ev.right, right);

      for (const t of [0, BIRD_SECONDS]) {
        const at = { ...ev, t };
        for (let i = 0; i < ev.count; i += 1) {
          const p = birdAt(at, i);
          const outsideLeft = p.x + 10 < view.x;
          const outsideRight = p.x > view.x + view.w;
          assert.equal(
            outsideLeft || outsideRight,
            true,
            `bird ${i} inside view at t=${t} right=${right} w=${view.w}: x=${p.x}`,
          );
        }
      }
    }
  }
});

test("chat: reaches talk for 6s from day and night zones, cancels when blocked, and resumes wandering", () => {
  for (const startNight of [false, true]) {
    const rand = mulberry32(startNight ? 901 : 303);
    let folk = newFolk();
    if (startNight) {
      for (let i = 0; i < 4000; i += 1) {
        folk = stepFolk(folk, 0.05, "night", [], rand, null);
      }
    }
    const hero = { x: 14, y: 16 };
    let w = makeWorld({ hero, people: [hero, { x: 21, y: 19 }], folk });
    let s = newEvents(rand, "chat");
    let sawTalk = false;
    let talkTime = 0;

    for (let i = 0; i < 2000; i += 1) {
      const res = stepEvents(s, 1 / 60, w, rand);
      s = res.state;
      w = { ...w, folk: res.folk };
      if (s.now?.kind === "chat" && s.now.phase === "talk") {
        sawTalk = true;
        talkTime = s.now.t;
        const b = chatBubbles(s.now);
        if (talkTime < 2) assert.deepEqual(b, { note: false, saeng: true });
        else if (talkTime < 4) assert.deepEqual(b, { note: true, saeng: false });
        else assert.deepEqual(b, { note: true, saeng: true });
      }
      if (sawTalk && !s.now) break;
    }

    assert.equal(sawTalk, true, `chat never reached talk (night=${startNight})`);
    assert.ok(talkTime >= CHAT_TALK_SECONDS - 0.05, `talk lasted only ${talkTime}s`);
    assert.equal(s.now, null);

    // After chat ends, stepFolk returns them to their normal zone
    let afterFolk = w.folk;
    const mode = startNight ? "night" : "day";
    for (let i = 0; i < 4000; i += 1) {
      afterFolk = stepFolk(afterFolk, 0.05, mode, [], rand, null);
    }
    for (let i = 0; i < FOLK.length; i += 1) {
      const z = FOLK[i][mode];
      const t = afterFolk[i].walker.tile;
      assert.equal(t.x >= z.x0 && t.x <= z.x1 && t.y >= z.y0 && t.y <= z.y1, true);
    }
  }

  // A hero who steps onto Note's spot after the start cancels it at CHAT_WALK_SECONDS
  const rand = mulberry32(55);
  const blockedHero = CHAT_SPOTS.note;
  let wBlocked = makeWorld({ hero: { x: 14, y: 16 }, people: [{ x: 14, y: 16 }, { x: 21, y: 19 }] });
  let sBlocked = stepEvents(newEvents(rand, "chat"), 2.1, wBlocked, rand).state;
  assert.equal(sBlocked.now?.kind, "chat");
  wBlocked = { ...wBlocked, hero: blockedHero, people: [blockedHero, { x: 21, y: 19 }] };
  let waited = 0;
  while (sBlocked.now && waited < CHAT_WALK_SECONDS + 1) {
    const res = stepEvents(sBlocked, 1 / 60, wBlocked, rand);
    sBlocked = res.state;
    wBlocked = { ...wBlocked, folk: res.folk };
    waited += 1 / 60;
    assert.ok(sBlocked.now?.kind !== "chat" || sBlocked.now.phase === "walk");
  }
  assert.ok(Math.abs(waited - CHAT_WALK_SECONDS) < 0.1, `cancelled after ${waited}s`);
  assert.equal(sBlocked.now, null);
});

test("butterfly: skips follower, stays under 8s, avoids collisions, and ends when blocked", () => {
  const rand = mulberry32(4242);
  const cats = TOWN_CATS.map((c, i) =>
    createWalker(i === 0 ? { x: 12, y: 14 } : i === 1 ? { x: 14, y: 14 } : c.start),
  );
  const hero = { x: 12, y: 15 };
  let w = makeWorld({ hero, people: [hero, JAI_START], cats, follower: 0 });
  let s = newEvents(rand, "butterfly");

  let elapsed = 0;
  let chasedIndex = -1;
  let started = false;
  for (let i = 0; i < 1800; i += 1) {
    const dt = 1 / 60;
    const res = stepEvents(s, dt, w, rand);
    s = res.state;
    if (res.cat) {
      chasedIndex = res.cat.index;
      assert.notEqual(res.cat.index, 0, "must not pick follower");
      assert.equal(isTownTileSolid(res.cat.walker.tile.x, res.cat.walker.tile.y), false);
      const otherTiles = new Set<string>([
        ...w.people.map(key),
        ...w.folk.flatMap((f) => occupiedTiles(f.walker)).map(key),
        ...w.cats.filter((_, j) => j !== res.cat!.index).flatMap((c) => occupiedTiles(c)).map(key),
      ]);
      for (const t of occupiedTiles(res.cat.walker)) {
        assert.equal(otherTiles.has(key(t)), false, `cat collided at ${key(t)}`);
      }
      w = { ...w, cats: w.cats.map((c, j) => (j === res.cat!.index ? res.cat!.walker : c)) };
    }
    if (s.now?.kind === "butterfly") {
      started = true;
      elapsed += dt;
    } else if (started) {
      break;
    }
  }
  assert.equal(started, true);
  assert.notEqual(chasedIndex, -1);
  assert.ok(elapsed <= 8.05, `butterfly event lasted ${elapsed}s`);
  assert.equal(s.now, null);

  // Blocking the cat mid-chase ends the event
  const rand2 = mulberry32(99);
  let w2 = makeWorld({ hero: { x: 12, y: 15 }, people: [{ x: 12, y: 15 }, JAI_START], cats, follower: 0 });
  let s2 = newEvents(rand2, "butterfly");
  let active = false;
  let duration = 0;
  for (let i = 0; i < 1800; i += 1) {
    const dt = 1 / 60;
    let worldNow = w2;
    if (active && s2.now?.kind === "butterfly") {
      const cat = w2.cats[s2.now.catIndex];
      const wall = [
        { x: cat.tile.x + 1, y: cat.tile.y },
        { x: cat.tile.x - 1, y: cat.tile.y },
        { x: cat.tile.x, y: cat.tile.y + 1 },
        { x: cat.tile.x, y: cat.tile.y - 1 },
      ];
      worldNow = { ...w2, people: [...w2.people, ...wall] };
    }
    const res = stepEvents(s2, dt, worldNow, rand2);
    s2 = res.state;
    if (res.cat) {
      w2 = { ...w2, cats: w2.cats.map((c, j) => (j === res.cat!.index ? res.cat!.walker : c)) };
    }
    if (s2.now?.kind === "butterfly") {
      active = true;
      duration += dt;
    } else if (active) {
      break;
    }
  }
  assert.equal(active, true);
  assert.equal(s2.now, null);
  assert.ok(duration < 4, `blocked butterfly took ${duration}s`);
});

test("no teleporting: cat and folk move at most 0.2 tiles per 1/60s frame including interruption", () => {
  const rand = mulberry32(12345);
  for (const kind of ["chat", "butterfly"] as const) {
    const cats = TOWN_CATS.map((c, i) => createWalker(i === 1 ? { x: 14, y: 14 } : c.start));
    let w = makeWorld({ hero: { x: 12, y: 15 }, cats, follower: 0 });
    let s = newEvents(rand, kind);
    let activeFrames = 0;

    for (let i = 0; i < 600; i += 1) {
      const prevFolk = w.folk.map((f) => walkerPosition(f.walker));
      const prevCats = w.cats.map((c) => walkerPosition(c));
      const interrupt = activeFrames === 25;
      const res = stepEvents(s, 1 / 60, { ...w, quiet: !interrupt }, rand);
      s = res.state;
      w = {
        ...w,
        folk: res.folk,
        cats: res.cat ? w.cats.map((c, j) => (j === res.cat!.index ? res.cat!.walker : c)) : w.cats,
      };

      for (let j = 0; j < w.folk.length; j += 1) {
        const cur = walkerPosition(w.folk[j].walker);
        assert.ok(Math.hypot(cur.x - prevFolk[j].x, cur.y - prevFolk[j].y) <= 0.2);
      }
      for (let j = 0; j < w.cats.length; j += 1) {
        const cur = walkerPosition(w.cats[j]);
        assert.ok(Math.hypot(cur.x - prevCats[j].x, cur.y - prevCats[j].y) <= 0.2);
      }
      if (s.now) activeFrames += 1;
      if (interrupt) break;
    }
  }
});

test("CHAT_SPOTS leave every building doorApproach reachable from TOWN_SPAWN", () => {
  const blocked = makeBlocked([CHAT_SPOTS.note, CHAT_SPOTS.saeng]);
  for (const b of TOWN_BUILDINGS) {
    assert.ok(findPath(TOWN_SPAWN, doorApproach(b), blocked), `${b.id} unreachable with chat spots blocked`);
  }
});

test("eventArt: every row has equal width and uses only defined palette codes", () => {
  for (const [name, art] of Object.entries(EVENT_ART)) {
    assert.equal(art.rows.length, art.h, `${name} height mismatch`);
    for (const row of art.rows) {
      assert.equal(row.length, art.w, `${name} row width mismatch`);
      for (const ch of row) {
        if (ch === ".") continue;
        assert.ok(ch in EVENT_PALETTE, `${name} uses unknown color code '${ch}'`);
      }
    }
  }
});

test("eventFromSearch accepts only valid event kinds", () => {
  assert.equal(eventFromSearch("?event=birds"), "birds");
  assert.equal(eventFromSearch("?event=chat"), "chat");
  assert.equal(eventFromSearch("?event=butterfly"), "butterfly");
  assert.equal(eventFromSearch("?event=other"), null);
  assert.equal(eventFromSearch(""), null);
  assert.equal(eventFromSearch("?foo=bar"), null);
});
