import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { AA_LARGE, contrastRatio } from "../contrast.ts";
import { REPO_URL, lighthouseBand, qaSnapshotCards } from "../../data/qaSnapshot.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("qaSnapshot has the four expected cards in order", () => {
  assert.equal(qaSnapshotCards.length, 4);
  assert.deepEqual(
    qaSnapshotCards.map((card) => card.id),
    ["performance", "qa", "security", "workflow"],
  );
});

test("every metric has a non-empty value and label", () => {
  for (const card of qaSnapshotCards) {
    assert.ok(card.metrics.length > 0, `${card.id} has metrics`);
    for (const metric of card.metrics) {
      assert.ok(metric.value.trim().length > 0, `${card.id} metric value is non-empty`);
      assert.ok(metric.label.trim().length > 0, `${card.id} metric label is non-empty`);
    }
  }
});

test("REPO_URL is the public showcase repo URL", () => {
  assert.equal(REPO_URL, "https://github.com/endlesszotk-ai/tiny-bit-web-studio");
  const url = new URL(REPO_URL);
  assert.equal(url.protocol, "https:");
  assert.equal(url.hostname, "github.com");
});

test("lighthouseBand boundaries", () => {
  assert.equal(lighthouseBand(49), "poor");
  assert.equal(lighthouseBand(50), "medium");
  assert.equal(lighthouseBand(89), "medium");
  assert.equal(lighthouseBand(90), "good");
});

test("qa breakdown counts sum matches headline metric value", () => {
  const qa = qaSnapshotCards.find((card) => card.id === "qa");
  assert.ok(qa, "qa card exists");
  assert.ok(qa.breakdown && qa.breakdown.length > 0, "qa card has breakdown");
  const firstNumber = qa.metrics[0].value.split("/")[0].replaceAll(",", "").trim();
  const expected = Number.parseInt(firstNumber, 10);
  assert.ok(Number.isFinite(expected) && expected > 0, "parsed headline metric count");
  const sum = qa.breakdown.reduce((acc, item) => acc + item.count, 0);
  assert.equal(sum, expected);
});

test("qa breakdown counts are in the Owner-approved order", () => {
  const qa = qaSnapshotCards.find((card) => card.id === "qa");
  assert.ok(qa?.breakdown, "qa card has breakdown");
  assert.deepEqual(
    qa.breakdown.map((item) => item.count),
    [188, 117, 78, 27, 333, 343],
  );
});

test("list view has #engineering-qa nav link and matching anchor id", () => {
  const home = read("components/home/PortfolioHome.tsx");
  assert.match(home, /href="#engineering-qa"/);
  assert.match(home, /id="engineering-qa"/);
});

test("list view places #about before #services and #engineering-qa nav link before #services", () => {
  const home = read("components/home/PortfolioHome.tsx");
  const workIdx = home.indexOf('id="work"');
  const aboutIdx = home.indexOf('id="about"');
  const servicesIdx = home.indexOf('id="services"');
  assert.ok(workIdx !== -1, 'id="work" found');
  assert.ok(aboutIdx !== -1, 'id="about" found');
  assert.ok(servicesIdx !== -1, 'id="services" found');
  assert.ok(workIdx < aboutIdx && aboutIdx < servicesIdx, "section order is #work < #about < #services");

  const eqNavIdx = home.indexOf('href="#engineering-qa"');
  const servicesNavIdx = home.indexOf('href="#services"');
  assert.ok(eqNavIdx !== -1, 'href="#engineering-qa" found');
  assert.ok(servicesNavIdx !== -1, 'href="#services" found');
  assert.ok(eqNavIdx < servicesNavIdx, 'href="#engineering-qa" appears before first href="#services"');
});

test("performance band markers meet 3:1 contrast against table backgrounds", () => {
  const theme = read("app/pixel-theme.css");
  const vars: Record<string, string> = {};
  for (const m of theme.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-f]{3,6})\b/gi)) vars[m[1]] = m[2];
  const css = read("components/home/QaSnapshot.module.css");
  for (const [cls, token] of [
    [".bandGood", "--emerald"],
    [".bandMedium", "--amber"],
    [".bandPoor", "--terracotta"],
  ] as const) {
    assert.match(css, new RegExp(`${cls.replace(".", "\\.")} \\{[^}]*background: var\\(${token}\\);`));
    for (const bg of ["--surface", "--canvas"]) {
      const ratio = contrastRatio(vars[token], vars[bg]);
      assert.ok(ratio >= AA_LARGE, `${cls} (${token}) on ${bg}: ${ratio.toFixed(2)}:1`);
    }
  }
});
