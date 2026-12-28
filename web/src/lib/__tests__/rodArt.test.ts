import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ROD_COLORS, ROD_ITEM, drawRodItem, type RodCtx } from "../../town/rodArt.ts";

test("drawRodItem paints inside 48x48 using pole, grip and reel colours", () => {
  const fills: { color: string; x: number; y: number; w: number; h: number }[] = [];
  const fakeCtx: RodCtx = {
    fillStyle: "",
    fillRect(x: number, y: number, w: number, h: number) {
      fills.push({ color: String(fakeCtx.fillStyle), x, y, w, h });
    },
  };

  drawRodItem(fakeCtx);
  assert.ok(fills.length > 0, "expected drawRodItem to draw pixels");
  for (const f of fills) {
    assert.ok(
      f.x >= 0 && f.y >= 0 && f.x + f.w <= ROD_ITEM.w && f.y + f.h <= ROD_ITEM.h,
      `pixel out of 48x48 bounds: ${JSON.stringify(f)}`,
    );
  }
  const used = new Set(fills.map((f) => f.color));
  assert.equal(used.has(ROD_COLORS.pole), true, "uses pole colour");
  assert.equal(used.has(ROD_COLORS.grip), true, "uses grip colour");
  assert.equal(used.has(ROD_COLORS.reel), true, "uses reel colour");
});

test("fishing renderer imports drawRod from rodArt", () => {
  const src = readFileSync(new URL("../../town/games/fishing/renderer.ts", import.meta.url), "utf8");
  assert.match(src, /import\s*\{[^}]*\bdrawRod\b[^}]*\}\s*from\s*"\.\.\/\.\.\/rodArt\.ts"/);
  assert.match(src, /\bdrawRod\(/);
});

test("TownScene calls startFishing only from goFishing and the cast choice", () => {
  const src = readFileSync(new URL("../../components/town/TownScene.tsx", import.meta.url), "utf8");
  const matches = [...src.matchAll(/\bstartFishing\(/g)];
  assert.equal(matches.length, 2, `expected 2 calls to startFishing(, found ${matches.length}`);

  const goFishingBlock = src.slice(src.indexOf("const goFishing = useCallback"), src.indexOf("const openInteraction"));
  assert.match(goFishingBlock, /\bstartFishing\(/);

  const castBlock = src.slice(src.indexOf('} else if (d?.ask === "cast") {'), src.indexOf('} else if (d?.ask === "fish") {'));
  assert.match(castBlock, /\bstartFishing\(/);
});
