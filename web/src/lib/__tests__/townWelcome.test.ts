import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { HERO_CHOICES } from "../../town/townCast.ts";
import { townPixelScale } from "../../town/townLogic.ts";
import { SIGN_SCALE, TOWN_BUILDINGS, TOWN_COLS, TOWN_GUIDE, TOWN_SIGNS, TOWN_TILE } from "../../town/townMap.ts";
import { labelUnitFor } from "../../town/townRenderer.ts";
import { parseTownSave, townSaveValue } from "../../town/townSave.ts";
import {
  afterTownLine,
  nextPickerPage,
  onEnterTown,
  pickerChoices,
  shouldStartWelcome,
  townChoices,
} from "../../town/townWelcome.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const labels = { next: "ถัดไป", skip: "ข้าม", done: "เข้าใจแล้ว", works: "ดูผลงาน", list: "อ่านแบบรายการ", close: "ปิด" };

test("Jai welcome: shows once per device, a saved visitor skips it", () => {
  assert.equal(shouldStartWelcome(false), true);
  assert.equal(shouldStartWelcome(true), false);
  // Every save the town writes carries greeted: true, so a returning visitor never sees it.
  const saved = parseTownSave(townSaveValue({ hero: "puny-mage", tile: { x: 16, y: 13 }, facing: "down", greeted: true }));
  assert.ok(saved);
  assert.equal(shouldStartWelcome(saved.greeted), false);
  // Entering the town after a save: nothing opens.
  assert.equal(onEnterTown(true, false), "none");
  assert.equal(onEnterTown(true, true), "none");
});

test("Jai welcome: pages read on with ถัดไป, the last page ends with เข้าใจแล้ว, ข้าม always there", () => {
  const count = 7;
  for (let i = 0; i < count - 1; i += 1) {
    assert.deepEqual(
      pickerChoices(i, count, labels).map((c) => c.id),
      ["next", "skip"],
    );
    assert.equal(nextPickerPage(i, count), i + 1);
  }
  assert.deepEqual(
    pickerChoices(count - 1, count, labels).map((c) => c.id),
    ["done"],
  );
  assert.equal(nextPickerPage(count - 1, count), null);
  assert.deepEqual(
    townChoices(labels).map((c) => [c.id, c.label]),
    [
      ["works", "ดูผลงาน"],
      ["list", "อ่านแบบรายการ"],
      ["close", "ปิด"],
    ],
  );
});

test("Jai welcome: dismissing it is remembered; the town then opens the town map, as before", () => {
  // Skipped (ข้าม, ✕, Esc or B) on the hero select: the town map, no second Jai box.
  assert.equal(onEnterTown(false, true), "guide");
  // Read through (or started mid-way): Jai's line with ดูผลงาน / อ่านแบบรายการ.
  assert.equal(onEnterTown(false, false), "town-line");
  assert.equal(afterTownLine("works"), "works");
  assert.equal(afterTownLine("list"), "list");
  assert.equal(afterTownLine("close"), "guide");
});

test("Jai welcome: every line lives in one constant and names only things the town has", async () => {
  const { jaiWelcome } = await import("../../data/portfolio.ts");
  assert.equal(jaiWelcome.picker.length, 7);
  for (const line of [...jaiWelcome.picker, jaiWelcome.town]) {
    assert.ok(line.trim().length > 0);
    // 150: the Owner-approved walk line (2026-12-18, 148 code units incl. Thai marks) fits 4 lines at 360 px (Playwright check).
    assert.ok(line.length <= 150, `too long for the text box: ${line}`);
  }
  const scene = read("../../components/town/TownScene.tsx");
  const all = [...jaiWelcome.picker, jaiWelcome.town].join(" ");
  // Hero names are the real ones; one still locked on a first visit is told on its card, not here.
  for (const h of HERO_CHOICES.filter((c) => !c.lockedUntilLit)) assert.ok(all.includes(h.nameTh), h.nameTh);
  // Buttons the lines name exist in the code.
  for (const label of ["เริ่มเดินเล่น", "เมนู", "ผังเมือง", "เปิดทันที", "เริ่มใหม่", "ดูพอร์ตแบบอ่านไว (HR)"]) {
    assert.ok(all.includes(label), `copy names ${label}`);
    assert.ok(scene.includes(label), `${label} exists in the town`);
  }
  assert.match(read("../../app/work/line-ordering/page.tsx"), /กลับเมือง/);
  // Building names match the town map.
  for (const name of ["โรงเตี๊ยม", "กิลด์ช่างฝีมือ", "ร้านค้า", "ไปรษณีย์"]) {
    assert.ok(all.includes(name), name);
    assert.ok(TOWN_GUIDE.some((g) => g.nameTh.includes(name)), `${name} in the town map`);
  }
  // No prices, years, clients or figures in the welcome.
  assert.doesNotMatch(all, /\d|บาท|฿|ลูกค้า|ปี/);
  // The scene reads the copy from the constant, not its own strings.
  assert.match(scene, /jaiWelcome\.picker\[page\]/);
  assert.match(scene, /text: jaiWelcome\.town/);
});

test("Jai welcome: starts on the hero select at the bottom, skip and close always there", () => {
  const scene = read("../../components/town/TownScene.tsx");
  // Starts once the loading screen is gone, on the hero select, only when not greeted.
  assert.match(
    scene,
    /if \(loading \|\| playing \|\| welcomeStartedRef\.current\) return;\s*if \(!shouldStartWelcome\(greetedRef\.current\)\) return;/,
  );
  // Inside the hero select, after the picker box (its own row, at the bottom).
  assert.match(scene, /<\/div>\s*\{dialog\?\.welcome === "picker" && dialogBox\}\s*<\/div>/);
  // ✕ on every welcome page.
  assert.match(scene, /dialog\.welcome && \(\s*<button type="button" className=\{styles\.dialogClose\} onClick=\{closeDialog\} aria-label="ปิดกล่องข้อความจ๋าย">/);
  // Closing on the hero select counts as skipping.
  assert.match(scene, /if \(d\?\.welcome === "picker"\) \{\s*welcomeSkippedRef\.current = true;/);
  // เริ่มใหม่ shows it again.
  assert.match(scene, /welcomeStartedRef\.current = false;\s*welcomeSkippedRef\.current = false;/);
  const css = read("../../components/town/TownScene.module.css");
  assert.match(css, /\.selectWithWelcome \{[^}]*grid-template-rows: 1fr auto;/);
  assert.match(css, /\.dialog\.dialogInSelect \{[^}]*position: relative;[^}]*bottom: auto;/);
  assert.match(css, /\.dialogClose \{[^}]*min-width: 44px;[^}]*min-height: 44px;/);
  assert.match(css, /\.choice \{\s*\/\*[^*]*\*\/\s*min-height: 44px;/);
});

test("Jai welcome: keyboard focus stays in the box and goes back to the picker", () => {
  const scene = read("../../components/town/TownScene.tsx");
  // The welcome buttons stay in the DOM while the text types; "ถัดไป" or
  // "เข้าใจแล้ว" then shows the whole page instead of vanishing.
  assert.match(scene, /\{\(!typing \|\| dialog\.welcome\) && \(\s*<div className=\{styles\.choices\}>/);
  assert.match(
    scene,
    /if \(typing && \(c\.id === "next" \|\| c\.id === "done"\)\) \{\s*setShownLength\(dialog\.text\.length, dialog\);\s*\} else runChoice\(c\);/,
  );
  // Each page (the first included) puts focus on its first button, or ✕.
  assert.match(scene, /const openPickerPage = useCallback\(\(page: number\) => \{\s*focusWelcomeRef\.current = true;/);
  assert.match(
    scene,
    /if \(dialog\?\.welcome !== "picker" \|\| !focusWelcomeRef\.current\) return;[\s\S]{0,200}querySelector<HTMLButtonElement>\(`\.\$\{styles\.choice\}`\) \?\? box\?\.querySelector<HTMLButtonElement>\("button"\);\s*target\?\.focus\(/,
  );
  assert.match(scene, /<div\s+ref=\{dialogBoxRef\}\s+className=\{`\$\{styles\.dialog\}/);
  // Closing it (✕, Esc, B, ข้าม), reading past the last page or เข้าใจแล้ว:
  // focus goes to the hero picker's first control, never the page body.
  assert.match(scene, /selectBoxRef\.current\?\.querySelector<HTMLButtonElement>\("button"\)\?\.focus\(\)/);
  assert.match(scene, /<div ref=\{selectBoxRef\} className=\{styles\.selectBox\}>/);
  assert.match(scene, /welcomeSkippedRef\.current = true;\s*focusPicker\(\);\s*return;/);
  assert.match(scene, /if \(next === null\) \{\s*setDialog\(null\);\s*focusPicker\(\);/);
  assert.match(scene, /\} else if \(c\.id === "done"\) \{[\s\S]{0,160}setDialog\(null\);\s*focusPicker\(\);/);
});

test("town map: each row has พาไป and เปิดทันที, both 44px to tap", () => {
  const scene = read("../../components/town/TownScene.tsx");
  assert.match(scene, /onClick=\{\(\) => openNow\(g\.buildingId\)\}\s*aria-label=\{`เปิดทันที: \$\{g\.nameTh\}`\}/);
  // Opens what the door opens, with no walk.
  assert.match(scene, /autoRef\.current = null;\s*heldRef\.current = \[\];\s*setGuideOpen\(false\);\s*arriveRef\.current\(buildingId\);/);
  const css = read("../../components/town/TownScene.module.css");
  assert.match(css, /\.guideGo \{[^}]*min-height: 44px;/);
  assert.match(css, /\.guideOpen \{[^}]*min-height: 44px;/);
});

test("signs on a phone held upright: boards never overlap each other and stay on the map", () => {
  // 18 font px of board plus its 1 px outline top and bottom.
  const BOARD_H = 20;
  // Common phones: CSS width x height, device pixel ratio.
  const phones: [number, number, number][] = [
    [320, 568, 2],
    [360, 780, 2],
    [375, 667, 2],
    [390, 844, 3],
    [412, 915, 2.625],
    [430, 932, 3],
  ];
  for (const [w, h, dpr] of phones) {
    const devW = Math.round(w * dpr);
    const devH = Math.round(h * dpr);
    const scale = townPixelScale(devW, devH, Math.min(w, h));
    const unit = labelUnitFor(dpr, scale);
    const ratio = unit / scale;
    // Font pixels at least 1 CSS px, so the 16px pixel font stays readable.
    assert.ok(unit / dpr >= 1, `${w}x${h}@${dpr}: label unit ${unit}`);
    const boxes = TOWN_SIGNS.map((sg) => {
      const b = TOWN_BUILDINGS.find((x) => x.id === sg.buildingId)!;
      const cx = b.x * TOWN_TILE + (b.w * TOWN_TILE) / 2;
      const cy = (b.y + b.h) * TOWN_TILE - sg.up;
      const bw = (sg.boardW + (sg.boardW % 2) + 2) * ratio * SIGN_SCALE;
      const half = (BOARD_H / 2) * ratio * SIGN_SCALE;
      return { sg, x0: cx - bw / 2, x1: cx + bw / 2, y0: cy - half, y1: cy + half };
    });
    for (const b of boxes) {
      assert.ok(b.x0 >= 0 && b.x1 <= TOWN_COLS * TOWN_TILE, `${b.sg.titleTh} off the map`);
    }
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        const overlap = a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
        assert.ok(!overlap, `${w}x${h}@${dpr}: ${a.sg.titleTh} overlaps ${b.sg.titleTh}`);
      }
    }
  }
});

test("hero select: อ่านแบบรายการ works from the first screen", () => {
  // Owner 2026-12-17: "ทำให้ปุ่มอ่านแบบรายการใช้ได้ตั้งแต่แรก". The hero select
  // is a full-screen layer drawn after the top bar; while it shows, the bar
  // is lifted above it so the button can be tapped, clicked and reached.
  const scene = read("../../components/town/TownScene.tsx");
  assert.match(scene, /<div className=\{`\$\{styles\.hud\} \$\{playing \? "" : styles\.hudOverSelect\}`\}>/);
  assert.match(scene, /<button type="button" className=\{styles\.homeLink\} onClick=\{onShowList\}>/);
  // The bar comes before the select in the DOM (Shift+Tab from the picker reaches it)
  // and the select no longer tells screen readers that the rest is inert.
  assert.ok(scene.indexOf("styles.homeLink") < scene.indexOf('aria-labelledby="hero-select-title"'));
  assert.match(scene, /role="dialog"\s*aria-modal="false"\s*aria-labelledby="hero-select-title"/);
  // Keys on a focused button are left to the button (Enter/Space click it).
  assert.match(scene, /\(k === "enter" \|\| k === " "\) && !onButton && artRef\.current/);
  const css = read("../../components/town/TownScene.module.css");
  assert.match(css, /\.hudOverSelect \{\s*z-index: 2;\s*\}/);
  assert.match(css, /\.homeLink \{[^}]*min-height: 44px;[^}]*pointer-events: auto;/);
  // Nothing else in the scene sets a z-index, so the bar (2) is above the select (auto).
  const zs = [...css.matchAll(/z-index:\s*(\d+)/g)].map((m) => m[1]);
  assert.deepEqual(zs, ["2"]);
  // The picker starts under the bar and scrolls on a short screen.
  assert.match(css, /\.select \{[^}]*padding-top: calc\(max\(8px, env\(safe-area-inset-top\)\) \+ 52px\);[^}]*overflow-y: auto;/);
});

test("art credit: bottom-right corner, under the text box and the touch pad", () => {
  const scene = read("../../components/town/TownScene.tsx");
  // Same full text, plus a short version for narrow screens.
  assert.match(
    scene,
    /<p className=\{styles\.credit\}>\s*<span className=\{styles\.creditFull\}>Art by TheTogi \(Starter Village\) · Puny Characters by Shade \(CC0\) · Ninja Adventure by Pixel-boy and AAA \(CC0\)<\/span>\s*<span className=\{styles\.creditShort\}>Art: TheTogi · Shade \(CC0\) · Pixel-boy & AAA \(CC0\)<\/span>\s*<\/p>/,
  );
  const css = read("../../components/town/TownScene.module.css");
  assert.match(css, /\.creditShort \{\s*display: none;\s*\}/);
  assert.match(css, /@media \(max-width: 640px\) \{\s*\.creditFull \{\s*display: none;\s*\}\s*\.creditShort \{\s*display: inline;\s*\}\s*\}/);
  const rule = /\n\.credit \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(rule, /right: max\(8px, env\(safe-area-inset-right\)\);/);
  assert.match(rule, /bottom: calc\(max\(12px, env\(safe-area-inset-bottom\)\) - 12px\);/);
  assert.match(rule, /line-height: 12px;/);
  assert.match(rule, /white-space: nowrap;/);
  assert.match(rule, /pointer-events: none;/);
  assert.doesNotMatch(rule, /padding: \d+px \d/); // no vertical padding: stays 12px tall
  // It ends 12px above the bottom edge (plus the safe area) ...
  // ... which is exactly where the pad, the text box and the welcome box begin.
  assert.match(css, /\.pad \{[^}]*bottom: max\(12px, env\(safe-area-inset-bottom\)\);/);
  assert.match(css, /\.dialog \{[^}]*bottom: max\(12px, env\(safe-area-inset-bottom\)\);/);
  assert.match(css, /\.select \{[^}]*padding: 16px;/);
  // No other rule moves it (it used to jump to the top on touch screens).
  assert.equal([...css.matchAll(/\.credit \{/g)].length, 1);
  // One line down to a 320px phone: about 31em of text plus 8px padding.
  const fontAt = (vw: number) => Math.min(10, (vw - 32) / 32);
  for (const vw of [320, 360, 390, 768, 1280]) {
    assert.ok(31 * fontAt(vw) + 8 <= vw - 16, `${vw}px: credit wider than the screen`);
  }
  assert.match(rule, /font-size: min\(10px, calc\(\(100vw - 32px\) \/ 32\)\);/);
});
