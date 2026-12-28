import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { NAME_TAG_TILES, nameTagShown } from "../../town/townLogic.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("nameTagShown: shows within 3 tiles exactly, hides beyond 3, handles diagonals", () => {
  assert.equal(NAME_TAG_TILES, 3);
  const hero = { x: 10, y: 10 };
  assert.equal(nameTagShown(hero, { x: 10, y: 10 }), true);
  assert.equal(nameTagShown(hero, { x: 13, y: 10 }), true);
  assert.equal(nameTagShown(hero, { x: 10, y: 7 }), true);
  assert.equal(nameTagShown(hero, { x: 13.01, y: 10 }), false);
  // Diagonal: (2, 2) => hypot ≈ 2.828 <= 3; (2, 3) => hypot ≈ 3.606 > 3.
  assert.equal(nameTagShown(hero, { x: 12, y: 12 }), true);
  assert.equal(nameTagShown(hero, { x: 12, y: 13 }), false);
  assert.equal(nameTagShown(hero, { x: 13, y: 11 }), false);
});

test("HUD: bookButton and questBookButton are removed and both books sit inside #town-menu", () => {
  const scene = read("../../components/town/TownScene.tsx");
  const css = read("../../components/town/TownScene.module.css");
  assert.doesNotMatch(scene, /bookButton|questBookButton/);
  assert.doesNotMatch(css, /\.bookButton|\.questBookButton/);
  const menuStart = scene.indexOf('id="town-menu"');
  const menuEnd = scene.indexOf("toggleMusic", menuStart);
  assert.ok(menuStart >= 0 && menuEnd > menuStart);
  const topItems = scene.slice(menuStart, menuEnd);
  assert.match(topItems, /bookCopy\.button/);
  assert.match(topItems, /showBook\(\)/);
  assert.match(topItems, /lanternQuest\.accepted\.length > 0/);
  assert.match(topItems, /questCopy\.ui\.x5/);
});

test("prompt bar: rendered with aria-hidden and hidden by default, never as hero tag", () => {
  const scene = read("../../components/town/TownScene.tsx");
  assert.match(scene, /<p ref=\{promptBarRef\} className=\{styles\.promptBar\} aria-hidden="true" hidden \/>/);
  assert.doesNotMatch(scene, /promptLift|tagLift/);
  const css = read("../../components/town/TownScene.module.css");
  assert.match(css, /\.promptBar\[hidden\] \{\s*display: none;\s*\}/);
});
