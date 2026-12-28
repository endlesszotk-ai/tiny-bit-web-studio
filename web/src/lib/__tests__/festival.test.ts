import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { bookCopy, festivalCopy, giftCopy, honoraryCopy } from "../../data/stampBook.ts";
import { THAI_RUN, splitThai } from "../thai/breakThai.ts";
import { CEREMONY_SECONDS, HAND_OVER, HERO_SPOT, JAI_SPOT, cardAt, handedOver, sparklesAt } from "../../town/festival.ts";
import { CERT_CATS, CERT_HERO, CERT_JAI } from "../../town/festivalScene.ts";
import { HONORARY_PHOTO, HONORARY_VIEW, fitSize } from "../../town/honoraryCard.ts";
import { PLAZA_DECOR } from "../../town/plazaDecor.ts";
import { STAMP_PLACES } from "../../town/stampBook.ts";
import { TOWN_FOUNTAIN, TOWN_TILE, isTownTileSolid } from "../../town/townMap.ts";

test("ceremony: 5-8s duration, two short lines finishing early, spots free and framed", () => {
  assert.ok(CEREMONY_SECONDS >= 5 && CEREMONY_SECONDS <= 8);
  assert.equal(festivalCopy.lines.length, 2);
  assert.equal(festivalCopy.lines[0][0], 0);
  assert.ok(CEREMONY_SECONDS - festivalCopy.lines[1][0] >= 2.5);
  for (const [, text] of festivalCopy.lines) {
    let words = 0;
    for (const m of text.matchAll(THAI_RUN)) {
      const parts = splitThai(m[0]);
      assert.ok(parts, `unknown Thai word in: ${m[0]}`);
      words += parts.length;
    }
    assert.ok(words <= 12, `too many words (${words}): ${text}`);
  }
  for (const p of [HERO_SPOT, JAI_SPOT]) {
    assert.ok(!isTownTileSolid(Math.round(p.x), Math.round(p.y)), `solid ceremony spot ${p.x},${p.y}`);
  }
  for (const p of [CERT_HERO, CERT_JAI, ...CERT_CATS]) {
    assert.ok(!isTownTileSolid(Math.round(p.x), Math.round(p.y)), `solid spot ${p.x},${p.y}`);
    const wx = p.x * TOWN_TILE;
    const wy = p.y * TOWN_TILE;
    assert.ok(wx >= HONORARY_VIEW.x && wx + TOWN_TILE <= HONORARY_VIEW.x + HONORARY_VIEW.w, `x out of frame ${p.x}`);
    assert.ok(wy >= HONORARY_VIEW.y && wy + TOWN_TILE <= HONORARY_VIEW.y + HONORARY_VIEW.h, `y out of frame ${p.y}`);
  }
  assert.ok(CERT_CATS.length >= 6);
  const centerX = (CERT_HERO.x + CERT_JAI.x) / 2;
  assert.ok(CERT_CATS.some((c) => c.x < centerX), "no cat on the left");
  assert.ok(CERT_CATS.some((c) => c.x > centerX), "no cat on the right");
  assert.equal(HONORARY_PHOTO.w / HONORARY_VIEW.w, 7);
  assert.ok(Math.abs(HONORARY_PHOTO.h / HONORARY_VIEW.h - 7) < 1e-9);
});

test("copy: explorer certificate replaces old card wording", () => {
  const texts = [
    giftCopy.festival,
    bookCopy.full,
    bookCopy.festival,
    bookCopy.card,
    festivalCopy.label,
    festivalCopy.leave,
    ...festivalCopy.lines.map(([, text]) => text),
    ...Object.values(honoraryCopy).map((v) => (typeof v === "function" ? v("26 ธ.ค. 2569") : v)),
  ];
  for (const text of texts) {
    for (const old of ["บัตร", "โปสการ์ด", "กิตติมศักดิ์"]) {
      assert.ok(!text.includes(old), `old word "${old}" in: ${text}`);
    }
  }
  assert.equal(honoraryCopy.title, "ใบเซอร์สุดยอดนักสำรวจ");
});

test("ceremony: card handover, sparkles bounds, reduced motion stillness, and one-shot cue", () => {
  const before = cardAt(0, false);
  const mid = cardAt((HAND_OVER.from + HAND_OVER.to) / 2, false);
  const after = cardAt(HAND_OVER.to, false);
  assert.ok(before && mid && after);
  assert.ok(before.x > after.x);
  assert.ok(mid.x < before.x && mid.x > after.x);
  assert.deepEqual(cardAt(0, true), after);
  assert.deepEqual(cardAt(CEREMONY_SECONDS, true), after);

  assert.deepEqual(sparklesAt(HAND_OVER.to - 0.1, false), []);
  assert.deepEqual(sparklesAt(HAND_OVER.to + 1.6, false), []);
  assert.ok(HAND_OVER.to + 1.6 <= CEREMONY_SECONDS);
  const burst = sparklesAt(HAND_OVER.to + 0.4, false);
  assert.ok(burst.length >= 1 && burst.length <= 24);
  for (const s of burst) assert.ok(s.alpha >= 0 && s.alpha <= 1);

  const calmA = sparklesAt(1, true);
  const calmB = sparklesAt(5, true);
  assert.equal(calmA.length, 8);
  assert.deepEqual(calmA, calmB);

  let cues = 0;
  const step = 1 / 60;
  for (let t = 0; t < CEREMONY_SECONDS; t += step) {
    if (handedOver(t, t + step)) cues += 1;
  }
  assert.equal(cues, 1);
});

test("TownScene: festival opens card on end or skip; lantern opens the reward once, then checks done", () => {
  const src = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  const fest = src.match(/feast === "festival"[\s\S]*?<\/LazyBoundary>/);
  const lant = src.match(/feast === "lantern"[\s\S]*?<\/LazyBoundary>/);
  assert.ok(fest && fest[0].includes('onEnd={() => setFeast("card")}'));
  assert.match(
    lant?.[0] ?? "",
    /if \(!lanternQuestRef\.current\.revealed\) startFeast\("reveal"\);\s*else if \(done\) startFeast\("poster"\);\s*else closeFeast\(\);/,
  );
});

test("plaza decor: one thing or a pair per stamp, all on solid ground", () => {
  const F = TOWN_FOUNTAIN;
  for (const p of STAMP_PLACES) {
    assert.ok(PLAZA_DECOR[p].length >= 1, p);
    for (const { art, x, y } of PLAZA_DECOR[p]) {
      const foot = { x: Math.floor((x + art.w / 2) / 16), y: Math.floor((y + art.h - 1) / 16) };
      const byFountain = foot.x >= F.x - 1 && foot.x <= F.x + F.w && foot.y >= F.y - 1 && foot.y < F.y + F.h;
      assert.ok(isTownTileSolid(foot.x, foot.y) || byFountain, `${p} ${foot.x},${foot.y}`);
    }
  }
});

test("honorary card: a long name gets smaller, a short one stays large", () => {
  assert.equal(fitSize(72, 640, () => 300), 72);
  assert.equal(fitSize(72, 640, () => 1280), 36);
});
