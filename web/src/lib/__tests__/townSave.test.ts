import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { HERO_CHOICES } from "../../town/townCast.ts";
import { TOWN_SPAWN, doorApproach, TOWN_BUILDINGS, isTownTileSolid } from "../../town/townMap.ts";
import { betterScore } from "../../town/games/registry.ts";
import {
  BEST_KEY,
  ROD_KEY,
  ROOM_INTRO_KEY,
  SLOW_KEY,
  TAUGHT_KEY,
  bestValue,
  parseBest,
  parseRod,
  parseRoomIntros,
  parseSlow,
  parseStamps,
  parseTaught,
  taughtValue,
  stampsValue,
  roomIntrosValue,
  STAMP_KEY,
  TOWN_RETURN_SCRIPT,
  TOWN_RETURN_STYLE_ID,
  TOWN_SAVE_KEY,
  TOWN_SAVE_VERSION,
  heroIndexOf,
  parseTownSave,
  townSaveValue,
} from "../../town/townSave.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const door = doorApproach(TOWN_BUILDINGS.find((b) => b.section === "works")!);

test("town save: round trip of hero, tile, facing and greeting", () => {
  const value = townSaveValue({ hero: "puny-mage", tile: door, facing: "up", greeted: true });
  assert.deepEqual(parseTownSave(value), { v: TOWN_SAVE_VERSION, hero: "puny-mage", tile: door, facing: "up", greeted: true });
  assert.equal(heroIndexOf("puny-mage"), HERO_CHOICES.findIndex((h) => h.id === "puny-mage"));
  assert.equal(heroIndexOf("gone"), 0);
});

test("town save: anything broken or old reads as a first visit", () => {
  const good = JSON.parse(townSaveValue({ hero: "puny-warrior", tile: TOWN_SPAWN, facing: "down", greeted: true }));
  const bad: unknown[] = [
    null,
    "",
    "{",
    "null",
    "42",
    "[]",
    { ...good, v: 0 },
    { ...good, v: TOWN_SAVE_VERSION + 1 },
    { ...good, hero: "dragon" },
    { ...good, hero: 1 },
    { ...good, tile: null },
    { ...good, tile: { x: 1.5, y: 3 } },
    { ...good, tile: { x: "3", y: 3 } },
    { ...good, facing: "north" },
    { ...good, greeted: "yes" },
    { v: TOWN_SAVE_VERSION },
  ];
  for (const b of bad) {
    const raw = typeof b === "string" || b === null ? b : JSON.stringify(b);
    assert.equal(parseTownSave(raw), null, String(raw));
  }
});

test("town save: a diagonal facing survives a reload (BH-R4-1 8-way hero)", () => {
  for (const facing of ["up-right", "down-right", "down-left", "up-left"] as const) {
    const s = parseTownSave(townSaveValue({ hero: "puny-warrior", tile: TOWN_SPAWN, facing, greeted: true }));
    assert.equal(s?.facing, facing);
  }
  assert.equal(parseTownSave(JSON.stringify({ v: TOWN_SAVE_VERSION, hero: "puny-warrior", tile: TOWN_SPAWN, facing: "sideways", greeted: true })), null);
  assert.match(read("../../components/town/TownScene.tsx"), /facing: freeRef\.current\.facing,\s*greeted: greetedRef\.current/);
});

test("town save: a tile the map does not allow goes back to the spawn, keeping the hero", () => {
  const solid = { x: 0, y: 0 };
  // (19,14) was open plaza on 34x26 and is now inside the 42x29 fountain (Owner, 2026-12-26).
  const oldOpen = { x: 19, y: 14 };
  assert.ok(isTownTileSolid(solid.x, solid.y));
  assert.ok(isTownTileSolid(oldOpen.x, oldOpen.y));
  for (const tile of [solid, oldOpen, { x: -5, y: 3 }, { x: 999, y: 3 }]) {
    const s = parseTownSave(townSaveValue({ hero: "puny-archer", tile, facing: "left", greeted: true }));
    assert.deepEqual(s, { v: TOWN_SAVE_VERSION, hero: "puny-archer", tile: TOWN_SPAWN, facing: "up", greeted: true });
  }
});

test("town save: the pre-paint script hides the first-visit screens only when a save exists", () => {
  const run = (stored: string | null, throwing = false) => {
    const appended: { id: string; textContent: string }[] = [];
    const sandbox = {
      localStorage: {
        getItem: (k: string) => {
          if (throwing) throw new Error("blocked");
          return k === TOWN_SAVE_KEY ? stored : null;
        },
      },
      document: {
        createElement: () => ({ id: "", textContent: "" }),
        head: { appendChild: (el: { id: string; textContent: string }) => appended.push(el) },
      },
    };
    vm.runInNewContext(TOWN_RETURN_SCRIPT, sandbox);
    return appended;
  };
  assert.equal(run(null).length, 0);
  assert.equal(run(null, true).length, 0);
  const [style] = run(townSaveValue({ hero: "puny-warrior", tile: TOWN_SPAWN, facing: "up", greeted: true }));
  assert.equal(style.id, TOWN_RETURN_STYLE_ID);
  assert.match(style.textContent, /#town-view \[data-town-first-visit\]/);
  // The layout runs it in the head, and both first-visit screens carry the marker.
  assert.match(read("../../app/layout.tsx"), /<head>[\s\S]*TOWN_RETURN_SCRIPT[\s\S]*<\/head>/);
  assert.match(read("../../components/town/TownLoading.tsx"), /data-town-first-visit/);
  assert.match(read("../../components/town/TownScene.tsx"), /styles\.select\}[^>]*data-town-first-visit/);
});

test("town save: the town restores before paint, greets once and can start over", () => {
  const scene = read("../../components/town/TownScene.tsx");
  // Restored in a layout effect: hero, tile, no loading screen, no hero select.
  assert.match(scene, /useLayoutEffect\(\(\) => \{\s*const save = readTownSave\(\);/);
  assert.match(scene, /setHero\(createFreeHero\(save\.tile, save\.facing\)\)/);
  assert.match(scene, /setPlaying\(true\);\s*setLoading\(false\);/);
  // Unusable save: the pre-paint style goes away so the first visit shows.
  assert.match(scene, /if \(!save\) \{\s*document\.getElementById\(TOWN_RETURN_STYLE_ID\)\?\.remove\(\);/);
  // The greeting (Jai's line, or the town map after a skip) only when not
  // greeted yet (townWelcome.onEnterTown), and greeted is saved at once.
  assert.match(
    scene,
    /const enter = onEnterTown\(greetedRef\.current, welcomeSkippedRef\.current\);\s*greetedRef\.current = true;[\s\S]{0,200}if \(enter === "guide"\) setGuideOpen\(true\);\s*else if \(enter === "town-line"\) openTownLine\(\);\s*saveTown\(\);/,
  );
  // Saved on each step and turn, on leaving the page and on unmount.
  assert.match(scene, /if \(tileChanged \|\| after\.facing !== beforeFree\.facing\) saveTown\(\)/);
  assert.match(scene, /addEventListener\("pagehide", saveTown\)/);
  // "เริ่มใหม่" forgets the save and shows the hero select again.
  assert.match(scene, /removeItem\(TOWN_SAVE_KEY\)/);
  // ... and the room intros, so they play again.
  assert.match(scene, /const restartTown = useCallback\(\(\) => \{\s*try \{[^}]*removeItem\(ROOM_INTRO_KEY\)/);
  // Two presses: the first only arms the button; the second wipes, the rod included.
  assert.match(scene, /if \(!restartArmed\) \{\s*setRestartArmed\(true\);/);
  assert.match(scene, /disarmRestart\(\);\s*restartTown\(\);/);
  assert.match(scene, /onClick=\{onRestartClick\}[\s\S]{0,300}เริ่มใหม่/);
  assert.match(scene, /removeItem\(ROD_KEY\)/);
  // The art stays loaded for the visit, so coming back draws at once.
  assert.match(scene, /useState<TownArt \| null>\(artCache\)/);
});

test("room intros: kept apart from the town save; anything broken reads as none", () => {
  assert.notEqual(ROOM_INTRO_KEY, TOWN_SAVE_KEY);
  for (const raw of [null, "", "{", "null", "42", '"inn"', '{"inn":true}']) {
    assert.deepEqual(parseRoomIntros(raw), [], String(raw));
  }
  assert.deepEqual(parseRoomIntros('["inn","gallery","toString",3,null,"inn","post"]'), ["inn", "post"]);
  const first = parseRoomIntros(roomIntrosValue([], "guild"));
  assert.deepEqual(first, ["guild"]);
  assert.deepEqual(parseRoomIntros(roomIntrosValue(first, "shop")), ["guild", "shop"]);
  assert.deepEqual(parseRoomIntros(roomIntrosValue(first, "guild")), ["guild"]);
});

test("stamps, best scores and the slow pace: their own keys, the gallery counts, old saves still read", () => {
  const keys = [TOWN_SAVE_KEY, ROOM_INTRO_KEY, STAMP_KEY, BEST_KEY, SLOW_KEY, TAUGHT_KEY];
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(STAMP_KEY, "tinybit-town-stamps");
  // Written by the coffee game before the other games came.
  assert.deepEqual(parseStamps('["career"]'), ["career"]);
  assert.deepEqual(parseStamps('["gallery","career","toString",3,null,"gallery"]'), ["gallery", "career"]);
  assert.deepEqual(parseStamps(stampsValue(["career"], "gallery")), ["career", "gallery"]);
  assert.deepEqual(parseStamps(stampsValue(["career"], "career")), ["career"]);
  for (const raw of [null, "", "{", "null", "42", '"career"', '{"career":true}']) {
    assert.deepEqual(parseStamps(raw), [], String(raw));
  }
  // The gallery has no room intro of this kind.
  assert.deepEqual(parseRoomIntros('["gallery","inn"]'), ["inn"]);
});

test("best scores: only known games and real numbers are read, and the better score stays", () => {
  assert.deepEqual(parseBest('{"darkroom":92,"nope":3,"band":"5","circuit":null,"toString":1}'), { darkroom: 92 });
  for (const raw of [null, "", "[", "null", "7", "[1,2]"]) assert.deepEqual(parseBest(raw), {}, String(raw));
  const first = parseBest(bestValue({}, "darkroom", 60));
  assert.deepEqual(first, { darkroom: 60 });
  assert.deepEqual(parseBest(bestValue(first, "darkroom", 40)), { darkroom: 60 });
  assert.deepEqual(parseBest(bestValue(first, "band", 4)), { darkroom: 60, band: 4 });
  assert.equal(betterScore({ lowIsBest: true }, 5, 3), 3);
  assert.equal(betterScore({ lowIsBest: true }, 3, 5), 3);
  assert.equal(betterScore({}, null, 5), 5);
  for (const [raw, slow] of [["1", true], ["0", false], [null, false], ["yes", false]] as const) {
    assert.equal(parseSlow(raw), slow, String(raw));
  }
  // "เริ่มใหม่" forgets them too.
  const scene = read("../../components/town/TownScene.tsx");
  for (const key of ["STAMP_KEY", "BEST_KEY", "SLOW_KEY", "TAUGHT_KEY"]) {
    assert.match(scene, new RegExp(`const restartTown = useCallback\\(\\(\\) => \\{\\s*try \\{[^}]*removeItem\\(${key}\\)`));
  }
});

test("parseTaught accepts fishing alongside GAME_IDS", () => {
  const parsed = parseTaught('{"darkroom":["film"],"fishing":["cast","bite"],"nope":["x"]}');
  assert.deepEqual(parsed, { darkroom: ["film"], fishing: ["cast", "bite"] });
  const updated = parseTaught(taughtValue(parsed, "fishing", ["cast", "bite", "reel"]));
  assert.deepEqual(updated, { darkroom: ["film"], fishing: ["cast", "bite", "reel"] });
  assert.deepEqual(parseTaught("{"), {});
});

test("parseRod accepts only '1'", () => {
  assert.equal(ROD_KEY, "tinybit-town-rod");
  assert.equal(parseRod("1"), true);
  for (const raw of [null, "", "0", "true", "2"]) {
    assert.equal(parseRod(raw), false, String(raw));
  }
});

test("town save: every page that leaves the town has a 44px กลับเมือง to /", () => {
  const frame = read("../../app/work/line-ordering/page.tsx");
  assert.match(frame, /<Link href="\/" className=\{styles\.back\} prefetch=\{false\}>[\s\S]{0,60}กลับเมือง/);
  const frameCss = read("../../app/work/line-ordering/LineOrderingDemo.module.css");
  assert.match(frameCss, /\.bar \{[^}]*position: sticky;[^}]*top: 0;/);
  assert.match(frameCss, /\.back \{[^}]*min-height: 44px;/);
  const bar = read("../../app/work/line-ordering/app/TownReturnBar.tsx");
  assert.match(bar, /<Link href="\/" className=\{styles\.back\} prefetch=\{false\}>[\s\S]{0,60}กลับเมือง/);
  assert.match(bar, /window\.self === window\.top/);
  assert.match(read("../../app/work/line-ordering/app/page.tsx"), /<TownReturnBar \/>/);
  assert.match(read("../../app/work/line-ordering/app/TownReturnBar.module.css"), /\.bar \.back \{[^}]*min-height: 44px;/);
});

/** Specificity (ids, classes/attributes/pseudo-classes, types) of the simple selectors used here. */
function specificity(selector: string): [number, number, number] {
  const total: [number, number, number] = [0, 0, 0];
  let rest = selector;
  // :is() and :has() count as their most specific argument; :where() counts nothing.
  rest = rest.replace(/:where\(([^()]*)\)/g, "");
  rest = rest.replace(/:(is|has)\(([^()]*)\)/g, (_m, _name, args: string) => {
    const best = args
      .split(",")
      .map((arg) => specificity(arg.trim()))
      .sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0];
    total[0] += best[0];
    total[1] += best[1];
    total[2] += best[2];
    return " ";
  });
  rest = rest.replace(/::[\w-]+/g, () => {
    total[2] += 1;
    return " ";
  });
  rest = rest.replace(/#[\w-]+/g, () => {
    total[0] += 1;
    return " ";
  });
  rest = rest.replace(/(\.[\w-]+|\[[^\]]*\]|:[\w-]+)/g, () => {
    total[1] += 1;
    return " ";
  });
  for (const part of rest.split(/[\s>+~]+/)) if (/^[a-z][\w-]*$/i.test(part)) total[2] += 1;
  return total;
}
const beats = (a: [number, number, number], b: [number, number, number]) =>
  a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

test("town save: the standalone /app กลับเมือง keeps its own weight, line height and focus ring over demo.css", () => {
  assert.deepEqual(specificity("body:has(.lod-app) :is(a, button, input, select, textarea)"), [0, 1, 2]);
  assert.deepEqual(specificity("body:has(.lod-app) :focus-visible"), [0, 2, 1]);
  assert.deepEqual(specificity(".back"), [0, 1, 0]);

  const demo = read("../../demos/line-ordering/demo.css");
  const css = read("../../app/work/line-ordering/app/TownReturnBar.module.css");
  const rule = (selector: string) => {
    const at = css.indexOf(`${selector} {`);
    assert.ok(at >= 0, `missing ${selector}`);
    return css.slice(at, css.indexOf("}", at));
  };
  const back = rule(".bar .back");
  assert.match(back, /font-weight: 600;/);
  assert.match(back, /line-height: 1\.4;/);
  assert.match(back, /text-decoration: none;/);
  assert.match(rule(".bar .back:focus-visible"), /outline: 3px solid/);
  assert.doesNotMatch(css, /(^|\n)\.back[\s:{]/, "every .back rule is scoped under .bar");

  // Every demo.css rule that reverts what the link sets must lose to the link's own rule.
  const reverting = [...demo.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter(([, , body]) => /(color|font|text-decoration|outline): revert-layer/.test(body))
    .flatMap(([, selectors]) => selectors.replace(/\/\*[\s\S]*?\*\//g, "").split(/,(?![^(]*\))/))
    .map((s) => s.trim())
    .filter((s) => /^body:has\(\.lod-app\)/.test(s) && /(:is\([^)]*\ba\b|\ba$|:focus-visible)/.test(s));
  assert.ok(reverting.length >= 2, "found the demo revert rules for links and focus");
  for (const selector of reverting) {
    const mine = /:focus-visible/.test(selector) ? ".bar .back:focus-visible" : ".bar .back";
    assert.ok(beats(specificity(mine), specificity(selector)) > 0, `${mine} must beat ${selector}`);
  }
});
