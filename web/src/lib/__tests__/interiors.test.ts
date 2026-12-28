import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { interiorCopy } from "../../data/interiors.ts";
import { TAROT_ROOM_COPY } from "../../data/tarotRoom.ts";
import {
  INTERIORS,
  INTERIOR_COLS,
  INTERIOR_ENTRY,
  INTERIOR_EXIT,
  INTERIOR_ROWS,
  TAROT_ROOM,
  TAROT_ROOM_ID,
  findInteriorTarget,
  interiorsWithGames,
  isAtInteriorExit,
  isInteriorId,
  isInteriorSolid,
  reachableInInterior,
} from "../../town/interiors.ts";
import { roomChoices, roomTalkText } from "../../town/roomTalk.ts";
import { readyGame } from "../../town/games/registry.ts";
import { TOWN_BUILDINGS } from "../../town/townMap.ts";
import { JAI_OUTFITS, PUNY_CELL, PUNY_FACING_ROW, makePunyJaiSheet } from "../../town/townRecolor.ts";

const rooms = Object.values(INTERIORS);
const DIRS = ["up", "right", "down", "left"] as const;

test("interiors: one room, copy and outfit for every section building", () => {
  const sections = TOWN_BUILDINGS.filter((b) => b.section !== null);
  assert.deepEqual(Object.keys(INTERIORS).sort(), sections.map((b) => b.id).sort());
  for (const b of sections) {
    assert.ok(isInteriorId(b.id), b.id);
    assert.equal(INTERIORS[b.id].id, b.id);
    const copy = interiorCopy[b.id];
    assert.equal(copy.section, b.section, b.id);
    assert.equal(copy.title, b.nameTh, b.id);
    assert.equal(copy.talk.intro.length, 2, b.id);
    assert.ok((copy.talk.lines?.length ?? 0) >= 3, b.id);
    assert.ok(copy.talk.openLabel, b.id);
    assert.ok(JAI_OUTFITS[b.id], b.id);
  }
  assert.ok(!isInteriorId("jai-house") && !isInteriorId("gallery") && !isInteriorId("toString"));
});

test("interiors: furniture stays on the floor and nothing overlaps", () => {
  for (const room of rooms) {
    const taken = new Set<string>();
    for (const r of [{ ...room.host, w: 1 }, room.counter, ...room.props]) {
      for (let x = r.x; x < r.x + r.w; x += 1) {
        assert.ok(x >= 1 && x <= INTERIOR_COLS - 2 && r.y >= 3 && r.y <= INTERIOR_ROWS - 2, `${room.id} ${x},${r.y} on the floor`);
        assert.ok(!taken.has(`${x},${r.y}`), `${room.id} ${x},${r.y} overlaps`);
        taken.add(`${x},${r.y}`);
        assert.ok(isInteriorSolid(room, x, r.y), `${room.id} ${x},${r.y} solid`);
      }
    }
  }
});

test("interiors: the way in is clear, and Jai and the exit are reachable", () => {
  for (const room of rooms) {
    for (let y = room.counter.y + 1; y <= 10; y += 1) assert.ok(!isInteriorSolid(room, INTERIOR_EXIT.x, y), `${room.id} row ${y}`);
    const seen = reachableInInterior(room, INTERIOR_ENTRY);
    assert.ok(seen.has(`${INTERIOR_EXIT.x},${INTERIOR_EXIT.y}`), `${room.id} exit`);
    const talkable = [...seen].some((key) => {
      const [x, y] = key.split(",").map(Number);
      return DIRS.some((facing) => findInteriorTarget(room, { x, y, facing }) !== null);
    });
    assert.ok(talkable, `${room.id} host`);
  }
});

test("interiors: walking straight up from the entry ends at the counter, facing Jai", () => {
  for (const room of rooms) {
    const { x } = INTERIOR_ENTRY;
    let y = INTERIOR_ENTRY.y;
    while (!isInteriorSolid(room, x, y - 1)) y -= 1;
    assert.equal(y, room.counter.y + 1, room.id);
    assert.deepEqual(findInteriorTarget(room, { x, y, facing: "up" }), { kind: "host" }, room.id);
  }
});

test("interiors: walls, counter targeting and the exit", () => {
  for (const room of rooms) {
    assert.ok(isInteriorSolid(room, 0, 5) && isInteriorSolid(room, 12, 5) && isInteriorSolid(room, 5, 2), room.id);
    assert.ok(isInteriorSolid(room, 5, 11) && !isInteriorSolid(room, INTERIOR_EXIT.x, INTERIOR_EXIT.y), room.id);
    const below = { x: room.counter.x, y: room.counter.y + 1 };
    assert.deepEqual(findInteriorTarget(room, { ...below, facing: "up" }), { kind: "host" }, room.id);
    assert.equal(findInteriorTarget(room, { ...below, facing: "down" }), null, room.id);
  }
  assert.ok(isAtInteriorExit({ x: 6, y: 10.6 }));
  assert.ok(!isAtInteriorExit({ x: 6, y: 10 }));
  assert.ok(!isAtInteriorExit({ x: 4, y: 10.6 }));
});

const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("interiors: the coffee machine and grinder start the mini-game, the rest of the counter is Jai", () => {
  const room = INTERIORS.career;
  const faced = (x: number, y: number) => findInteriorTarget(room, { x, y: y + 1, facing: "up" });
  for (const x of [3, 4]) assert.deepEqual(faced(x, room.counter.y), { kind: "game" }, `tile ${x}`);
  for (const x of [2, 5, 6, 7, 8]) assert.deepEqual(faced(x, room.counter.y), { kind: "host" }, `tile ${x}`);
  assert.deepEqual(faced(room.host.x, room.host.y), { kind: "host" });
  const seen = reachableInInterior(room, INTERIOR_ENTRY);
  for (const x of [3, 4]) assert.ok(seen.has(`${x},${room.counter.y + 1}`), `tile ${x} in reach`);
});

test("interiors: a room shows its mini-game only once the registry says it is ready", () => {
  for (const room of rooms) {
    if (!isInteriorId(room.id)) throw new Error(`unexpected interior id: ${room.id}`);
    const game = readyGame(room.id);
    assert.equal(room.game !== undefined, game !== null, room.id);
    assert.equal(interiorCopy[room.id].talk.playLabel, game?.playLabel, room.id);
  }
  const none = interiorsWithGames(() => false);
  for (const room of Object.values(none)) {
    assert.equal(room.game, undefined, room.id);
    assert.ok(!room.props.some((p) => p.kind === "webanvil" || p.kind === "bandstand"), room.id);
  }
});

test("interiors: with every game ready each start spot can be reached and faced, and blocks nothing", () => {
  for (const room of Object.values(interiorsWithGames(() => true))) {
    const spot = room.game;
    assert.ok(spot, room.id);
    const seen = reachableInInterior(room, INTERIOR_ENTRY);
    let faced = false;
    let host = false;
    const looks = new Set<string>();
    for (const key of seen) {
      const [x, y] = key.split(",").map(Number);
      for (const facing of DIRS) {
        const target = findInteriorTarget(room, { x, y, facing });
        if (target?.kind === "game") faced = true;
        if (target?.kind === "host") host = true;
        if (target?.kind === "item") looks.add(target.id);
      }
    }
    assert.ok(faced, `${room.id}: the game can be faced`);
    assert.ok(host, `${room.id}: Jai can still be reached`);
    assert.equal(looks.size, 2, `${room.id}: both things to look at stay in reach`);
    assert.ok(seen.has(`${INTERIOR_EXIT.x},${INTERIOR_EXIT.y}`), `${room.id}: the way out stays open`);
  }
});

test("interiors: two things to look at per room, each with its words and in reach", () => {
  for (const room of rooms) {
    if (!isInteriorId(room.id)) throw new Error(`unexpected interior id: ${room.id}`);
    const looks = room.props.filter((p) => p.look);
    const kinds = looks.map((p) => p.kind).sort();
    assert.equal(new Set(kinds).size, 2, room.id);
    assert.equal(looks.length, 2, room.id);
    const items = interiorCopy[room.id].talk.items ?? {};
    assert.deepEqual(Object.keys(items).sort(), kinds, room.id);
    for (const item of Object.values(items)) assert.ok(item.name && item.text, room.id);

    const found = new Set<string>();
    for (const key of reachableInInterior(room, INTERIOR_ENTRY)) {
      const [x, y] = key.split(",").map(Number);
      for (const facing of DIRS) {
        const target = findInteriorTarget(room, { x, y, facing });
        if (target?.kind === "item") found.add(target.id);
      }
    }
    assert.deepEqual([...found].sort(), kinds, room.id);
  }
});

test('interiors: only what starts the mini-game carries the "!" (Owner 2026-12-24)', () => {
  const renderer = source("town/interiorRenderer.ts");
  assert.match(renderer, /function drawGameMark\([^)]*\) \{\s*if \(!room\.game\) return;/);
  assert.match(renderer, /drawGameMark\(ctx, room, f\.clock, f\.reduced\);/);
  assert.doesNotMatch(renderer, /p\.look|readItems/);
});

test("interiors: Jai comes before a thing to look at on the same tile", () => {
  const room = INTERIORS.inn;
  const crowded = { ...room, props: [{ kind: "globe", ...room.counter, look: true } as const] };
  const below = { x: room.counter.x, y: room.counter.y + 1, facing: "up" } as const;
  assert.deepEqual(findInteriorTarget(crowded, below), { kind: "host" });
});

test("interiors: every section building and the tarot tent door lead inside; jai-house is not an InteriorId", () => {
  for (const b of TOWN_BUILDINGS.filter((x) => x.section !== null)) assert.ok(isInteriorId(b.id), b.id);
  assert.ok(!isInteriorId("jai-house"));
  assert.ok(!isInteriorId(TAROT_ROOM_ID));
  const scene = source("components/town/TownScene.tsx");
  const door = scene.indexOf(
    "if ((b.id === GALLERY_BUILDING_ID || b.id === TAROT_ROOM_ID || isInteriorId(b.id)) && onEnterBuildingRef.current && artRef.current)",
  );
  assert.ok(door > 0);
  assert.ok(door < scene.indexOf("if (b.section && onOpenSectionRef.current)"));
  assert.match(scene, /doorRef\.current = \{ kind: "in", building: b,/);
});

test("interiors: the room scene is a static import and opens the window on arrival and from Jai", () => {
  const home = source("components/home/PortfolioHome.tsx");
  assert.match(home, /^import InteriorScene from "@\/components\/town\/InteriorScene";/m);
  assert.doesNotMatch(home, /import\("@\/components\/town\/InteriorScene"\)/);
  assert.match(source("components/town/InteriorScene.tsx"), /onArrive=\{openWindow\} onOpen=\{openWindow\}/);
});

test("interiors: the town map's open-now warps into the room (Owner 2026-12-24)", () => {
  const scene = source("components/town/TownScene.tsx");
  const start = scene.indexOf("const openNow = useCallback(");
  const openNow = scene.slice(start, scene.indexOf("[focusGame],", start));
  assert.ok(start > 0 && openNow.includes("arriveRef.current(buildingId);"));
  assert.doesNotMatch(openNow, /onOpenSectionRef/);
  assert.equal(scene.match(/setMusic\("gallery"\)/g)?.length, 1);
  assert.match(scene, /if \(inside === GALLERY_BUILDING_ID\) \{\s*townAudio\.setMusic\("gallery"\);/);
});

// Character-Base, facing down, cell (0,0), rows 10–22 (as in town.test.ts).
const BASE_DOWN = [
  ".............aaaaaa.............",
  "............abccccba............",
  "...........adceccccda...........",
  "...........abfccccfba...........",
  "...........abffffffba...........",
  "...........adgaccagda...........",
  "............agaccaga............",
  "...........afdffffdfa...........",
  "..........afffhhhhfffa..........",
  ".........affabffffbaffa.........",
  ".........afbabbbbbbabfa.........",
  "..........aaadbbbbdaaa..........",
  "............addaadda............",
];
const BASE_COLOURS: Record<string, number[]> = {
  a: [0x04, 0x04, 0x04],
  b: [0xd9, 0x7f, 0x40],
  c: [0xf7, 0xd0, 0x99],
  d: [0xaa, 0x5a, 0x33],
  e: [0xfa, 0xe7, 0xb5],
  f: [0xf6, 0xa9, 0x54],
  g: [0xe8, 0xe8, 0xe8],
  h: [0x84, 0x48, 0x2a],
};

test("Jai's room outfits: new clothes; glasses, face and hands as on the plain sheet", () => {
  const width = 768;
  const base = new Uint8Array(width * 256 * 4);
  BASE_DOWN.forEach((row, r) => {
    [...row].forEach((ch, x) => {
      const c = BASE_COLOURS[ch];
      if (c) base.set([...c, 255], ((10 + r) * width + x) * 4);
    });
  });
  const at = (data: Uint8Array, x: number, y: number) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];
  const plain = base.slice();
  const plainSteam = makePunyJaiSheet({ data: plain, width, height: 256 });
  for (const [id, outfit] of Object.entries(JAI_OUTFITS)) {
    const dressed = base.slice();
    const steam = makePunyJaiSheet({ data: dressed, width, height: 256 }, outfit);
    assert.notDeepEqual(dressed, plain, id);
    // The sleeve at (11,18) is bare shirt in every outfit.
    if (id !== "career") assert.notDeepEqual(at(dressed, 11, 18), at(plain, 11, 18), `${id} shirt`);
    // Rows 4..6 of the head: face, eyes and glasses (the tarot hood covers the outermost cheek pixels).
    const xFrom = id === TAROT_ROOM_ID ? 13 : 10;
    const xTo = id === TAROT_ROOM_ID ? 18 : 21;
    for (let y = 14; y <= 16; y += 1) {
      for (let x = xFrom; x <= xTo; x += 1) assert.deepEqual(at(dressed, x, y), at(plain, x, y), `${id} face ${x},${y}`);
    }
    for (const x of [10, 21]) assert.deepEqual(at(dressed, x, 20), at(plain, x, 20), `${id} hand`);
    assert.deepEqual(steam, plainSteam, id);
    const again = base.slice();
    makePunyJaiSheet({ data: again, width, height: 256 }, outfit);
    assert.deepEqual(again, dressed, `${id} deterministic`);
  }
});

test("tarot room: layout, collision, reachability and targets", () => {
  assert.equal(TAROT_ROOM.id, TAROT_ROOM_ID);
  assert.equal(isInteriorId(TAROT_ROOM_ID), false);
  assert.equal(TAROT_ROOM.game, undefined);

  const taken = new Set<string>();
  // The crystal ball is the one prop that stands on the table.
  const onTable = TAROT_ROOM.props.filter((p) => p.onCounter);
  for (const r of [{ ...TAROT_ROOM.host, w: 1 }, TAROT_ROOM.counter, ...TAROT_ROOM.props.filter((p) => !onTable.includes(p))]) {
    for (let x = r.x; x < r.x + r.w; x += 1) {
      assert.ok(x >= 1 && x <= INTERIOR_COLS - 2 && r.y >= 3 && r.y <= INTERIOR_ROWS - 2, `${x},${r.y} inside walls`);
      assert.ok(!taken.has(`${x},${r.y}`), `${x},${r.y} overlaps`);
      taken.add(`${x},${r.y}`);
      assert.ok(isInteriorSolid(TAROT_ROOM, x, r.y), `${x},${r.y} solid`);
    }
  }

  // Columns 5 to 7 stay clear from row 6 to the exit.
  for (let x = 5; x <= 7; x += 1) {
    for (let y = 6; y <= 10; y += 1) {
      assert.ok(!isInteriorSolid(TAROT_ROOM, x, y), `clear ${x},${y}`);
    }
  }

  const seen = reachableInInterior(TAROT_ROOM, INTERIOR_ENTRY);
  assert.ok(seen.has(`${INTERIOR_EXIT.x},${INTERIOR_EXIT.y}`), "exit reachable");

  for (const p of onTable) {
    assert.ok(p.y === TAROT_ROOM.counter.y && p.x >= TAROT_ROOM.counter.x && p.x < TAROT_ROOM.counter.x + TAROT_ROOM.counter.w);
  }

  // Every tile in front of the counter is reachable and targets host, or the crystal ball on it.
  for (let x = TAROT_ROOM.counter.x; x < TAROT_ROOM.counter.x + TAROT_ROOM.counter.w; x += 1) {
    const front = { x, y: TAROT_ROOM.counter.y + 1 };
    assert.ok(seen.has(`${front.x},${front.y}`), `counter front ${front.x},${front.y}`);
    const expected = onTable.some((p) => p.x === x) ? { kind: "item", id: "crystal" } : { kind: "host" };
    assert.deepEqual(findInteriorTarget(TAROT_ROOM, { ...front, facing: "up" }), expected);
  }
  for (const key of seen) {
    const [x, y] = key.split(",").map(Number);
    for (const facing of DIRS) {
      assert.notEqual(findInteriorTarget(TAROT_ROOM, { x, y, facing })?.kind, "game");
    }
  }

  // Every look prop has item text and at least one reachable front tile.
  const looks = TAROT_ROOM.props.filter((p) => p.look);
  assert.deepEqual(looks.map((p) => p.kind).sort(), ["crystal", "incense"]);
  for (const banned of ["bookcase", "chest", "plant"] as const) {
    assert.ok(!TAROT_ROOM.props.some((p) => p.kind === banned), `no ${banned} in tarot room`);
  }
  const items = TAROT_ROOM_COPY.talk.items ?? {};
  assert.deepEqual(Object.keys(items).sort(), looks.map((p) => p.kind).sort());
  for (const p of looks) {
    assert.ok(items[p.kind]?.name && items[p.kind]?.text, p.kind);
    const inFront = Array.from({ length: p.w }, (_, i) => `${p.x + i},${p.y + 1}`);
    assert.ok(inFront.some((k) => seen.has(k)), `${p.kind} front reachable`);
  }
});

test("roomTalk: hello greeting choices and unchanged rooms without hello", () => {
  const helloTalk = { kind: "hello" } as const;
  assert.equal(roomTalkText(TAROT_ROOM_COPY.talk, helloTalk), TAROT_ROOM_COPY.talk.hello);
  assert.equal(TAROT_ROOM_COPY.title, "ซุ้มพ่อหมอ");
  assert.equal(TAROT_ROOM_COPY.talk.name, "พ่อหมอจ๋าย");
  assert.deepEqual(
    roomChoices(TAROT_ROOM_COPY.talk, helloTalk).map((c) => c.label),
    ["ปิด", "เปิดไพ่", "คุยต่อ"],
  );
  // A room without hello behaves as before.
  const inn = interiorCopy.inn.talk;
  assert.equal(inn.hello, undefined);
  assert.deepEqual(
    roomChoices(inn, { kind: "line", index: 0 }).map((c) => c.id),
    ["open", ...(inn.playLabel ? ["play"] : []), "more", "close"],
  );
});

test("Jai's tarot outfit: red head cloth with gold band, visible brown hair, gold beads and red sash", () => {
  const width = 768;
  const base = new Uint8Array(width * 256 * 4);
  const stamp = (y0: number) => {
    BASE_DOWN.forEach((row, r) => {
      [...row].forEach((ch, x) => {
        const c = BASE_COLOURS[ch];
        if (c) base.set([...c, 255], ((y0 + 10 + r) * width + x) * 4);
      });
    });
  };
  const downY0 = PUNY_FACING_ROW.down * PUNY_CELL;
  const upY0 = PUNY_FACING_ROW.up * PUNY_CELL;
  stamp(downY0);
  stamp(upY0);

  const tarot = JAI_OUTFITS["jai-house"];
  assert.ok(tarot.headCloth);
  const dressed = base.slice();
  const plain = base.slice();
  makePunyJaiSheet({ data: dressed, width, height: 256 }, tarot);
  makePunyJaiSheet({ data: plain, width, height: 256 });

  const rgbAt = (data: Uint8Array, x: number, y: number) => [
    data[(y * width + x) * 4],
    data[(y * width + x) * 4 + 1],
    data[(y * width + x) * 4 + 2],
  ];

  // Down view: red cloth on r=1, gold band on r=2, brown hair still visible on r=3.
  assert.deepEqual(rgbAt(dressed, 13, downY0 + 11), [...tarot.headCloth.main]);
  assert.deepEqual(rgbAt(dressed, 15, downY0 + 12), [...tarot.headCloth.band]);
  assert.deepEqual(rgbAt(dressed, 15, downY0 + 13), rgbAt(plain, 15, downY0 + 13), "brown hair visible on r=3");
  // Cream shirt, gold beads, and red sash at waist row.
  assert.deepEqual(rgbAt(dressed, 12, downY0 + 18), [...tarot.shirt[1]]);
  assert.deepEqual(rgbAt(dressed, 15, downY0 + 18), [...tarot.shirt[2]]);
  assert.deepEqual(rgbAt(dressed, 13, downY0 + 18), [...tarot.headCloth.gold]);
  assert.deepEqual(rgbAt(dressed, 13, downY0 + 20), [...tarot.headCloth.sash]);
  // Up view: back knot on r=2.
  assert.deepEqual(rgbAt(dressed, 15, upY0 + 12), [...tarot.headCloth.dark]);

  // Confirm no other outfit declares a headCloth.
  for (const [id, outfit] of Object.entries(JAI_OUTFITS)) {
    if (id !== TAROT_ROOM_ID) assert.equal(outfit.headCloth, undefined, id);
  }
});
