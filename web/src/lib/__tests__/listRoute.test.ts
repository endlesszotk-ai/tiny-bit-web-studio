import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const readSrc = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const readWeb = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

test("next.config rewrites ?view=list and ?view=resume beforeFiles and redirects /list", () => {
  const config = readWeb("next.config.ts");
  assert.match(config, /output:\s*"standalone"/);
  assert.match(config, /async rewrites\(\)/);
  assert.match(config, /beforeFiles:\s*\[/);
  assert.match(
    config,
    /source:\s*"\/",\s*has:\s*\[\{\s*type:\s*"query",\s*key:\s*"view",\s*value:\s*"list"\s*\}\],\s*destination:\s*"\/list"/,
  );
  assert.match(
    config,
    /source:\s*"\/",\s*has:\s*\[\{\s*type:\s*"query",\s*key:\s*"view",\s*value:\s*"resume"\s*\}\],\s*destination:\s*"\/list"/,
  );
  assert.match(config, /source:\s*"\/lab\/town",\s*destination:\s*"\/",\s*permanent:\s*false/);
  assert.match(config, /source:\s*"\/list",\s*destination:\s*"\/\?view=list",\s*permanent:\s*false/);
});

test("app/list/page.tsx renders PortfolioHome with initialView='list' and canonical '/'", () => {
  const page = readSrc("app/list/page.tsx");
  assert.match(page, /<PortfolioHome\s+initialView="list"\s*\/>/);
  assert.match(page, /alternates:\s*\{\s*canonical:\s*"\/"\s*\}/);
  assert.doesNotMatch(page, /searchParams/);
});

test("PortfolioHome loads TownScene via dynamic() without ssr:false and keeps BuildingEntry as type import", () => {
  const home = readSrc("components/home/PortfolioHome.tsx");
  assert.match(home, /import type \{ BuildingEntry \} from "@\/components\/town\/TownScene";/);
  assert.doesNotMatch(home, /import TownScene[\s,{]/);
  const dynMatch = home.match(/const TownScene = dynamic\(\(\) => import\("@\/components\/town\/TownScene"\),\s*\{[\s\S]*?\}\);/);
  assert.ok(dynMatch, "TownScene is loaded via next/dynamic");
  assert.doesNotMatch(dynMatch[0], /ssr:\s*false/);
  assert.match(dynMatch[0], /loading:\s*\(\)\s*=>\s*<div\b/);
});

test("PortfolioHome gates TownScene behind townWanted inside LazyBoundary with onFail={showList}", () => {
  const home = readSrc("components/home/PortfolioHome.tsx");
  assert.match(home, /initialView = "game"/);
  assert.match(home, /useState<View>\(initialView\)/);
  assert.match(home, /useState\(initialView === "game"\)/);
  assert.match(home, /if \(next === "game"\) setTownWanted\(true\);/);
  assert.match(home, /\{townWanted && \(\s*<LazyBoundary onFail=\{showList\}>\s*<TownScene\b/);
});

test("GalleryPanel cover image has loading='lazy', decoding='async', width and height", () => {
  const gallery = readSrc("components/home/GalleryPanel.tsx");
  const imgMatch = gallery.match(/<NextImage[\s\S]*?\/>/);
  assert.ok(imgMatch, "GalleryPanel renders NextImage");
  assert.match(imgMatch[0], /width=\{cover\.width\}/);
  assert.match(imgMatch[0], /height=\{cover\.height\}/);
  assert.match(imgMatch[0], /loading="lazy"/);
  assert.match(imgMatch[0], /decoding="async"/);
});

test("QaSnapshot.module.css pairs metrics from 220px and compacts them under 360px", () => {
  const css = readSrc("components/home/QaSnapshot.module.css");
  assert.match(css, /@container \(min-width: 220px\)\s*\{[\s\S]*?\.metricsPaired\s*\{[\s\S]*?repeat\(2, minmax\(0, 1fr\)\)/);
  const narrowMatch = css.match(/@container \(max-width: 360px\)\s*\{[\s\S]*?\n\}/);
  assert.ok(narrowMatch, "@container (max-width: 360px) block exists");
  assert.match(narrowMatch[0], /\.metricValue\s*\{\s*font-size:\s*16px;/);
  assert.match(narrowMatch[0], /\.metricLabel\s*\{\s*font-size:\s*12px;/);
});
