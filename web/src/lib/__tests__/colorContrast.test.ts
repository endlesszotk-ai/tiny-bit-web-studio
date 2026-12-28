import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { AA_LARGE, AA_TEXT, blend, contrastRatio, parseHex, type Rgb } from "../contrast.ts";

/*
 * Colour pairs that carry text on the site, the town and the LINE demo, read
 * from the CSS files themselves so a later colour change cannot slip under
 * WCAG AA unnoticed. Disabled controls are left out on purpose.
 */

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const DEMO_CSS = read("demos/line-ordering/demo.css");
const PIXEL_THEME = read("app/pixel-theme.css");
const TOWN_CSS = read("components/town/TownScene.module.css");
const LOADING_CSS = read("components/town/TownLoading.module.css");
const QUESTBAR_CSS = read("components/town/QuestBar.module.css");

/** Custom properties declared anywhere in a CSS file (last one wins). */
function cssVars(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-f]{3,6})\b/gi)) out[m[1]] = m[2];
  return out;
}

/** The first declaration of `prop` inside the block of `selector` (exact match). */
function decl(css: string, selector: string, prop: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const block = css.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(block, `no rule for ${selector}`);
  const m = block[1].match(new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*([^;]+);`));
  assert.ok(m, `no ${prop} in ${selector}`);
  return m[1].trim();
}

function rgba(value: string): { rgb: Rgb; alpha: number } {
  const m = value.match(/rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)/);
  assert.ok(m, `not rgba(): ${value}`);
  return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], alpha: Number(m[4]) };
}

function expectAtLeast(name: string, fg: string | Rgb, bg: string | Rgb, min: number) {
  const ratio = contrastRatio(fg, bg);
  assert.ok(ratio >= min, `${name}: ${ratio.toFixed(2)}:1 is below ${min}:1`);
}

test("contrast maths matches known WCAG values", () => {
  assert.equal(contrastRatio("#000", "#fff").toFixed(2), "21.00");
  assert.equal(contrastRatio("#ffffff", "#ffffff"), 1);
  assert.equal(contrastRatio("#777777", "#ffffff").toFixed(2), "4.48");
});

test("LINE demo: buttons and links keep the Tailwind text colour, not the site's inherit rule", () => {
  // globals.css sets `a`, `button` colour and font outside any layer, which beats
  // Tailwind's layered utilities; the demo hands them back with revert-layer.
  assert.match(read("app/globals.css"), /button,\s*input,\s*select,\s*textarea\s*\{\s*color:\s*inherit;/);
  const rule = DEMO_CSS.match(/body:has\(\.lod-app\) :is\(a, button, input, select, textarea\)\s*\{([^}]*)\}/);
  assert.ok(rule, "demo.css must revert the site's a/button/input colour rule");
  assert.match(rule[1], /color:\s*revert-layer/);
  assert.match(rule[1], /font:\s*revert-layer/);
});

test("LINE demo: the real app's text colours pass AA on their backgrounds", () => {
  const v = cssVars(DEMO_CSS);
  const c = (name: string) => v[`--lod-${name}`] ?? (name === "white" ? "#ffffff" : assert.fail(`--lod-${name} missing`));
  const pairs: [string, string, string][] = [
    // Primary buttons and selected chips: white on the dark green, also when pressed/hovered.
    ["white", "accent", "primary button"],
    ["white", "accent-hover", "primary button hover"],
    ["white", "danger", "cancel order button"],
    ["white", "foreground", "toast"],
    ["accent", "linen", "+ add button"],
    ["accent", "accent-soft", "selected address"],
    ["foreground", "background", "page text"],
    ["foreground", "surface", "card text"],
    ["text-body", "surface", "chip text"],
    ["text-muted", "background", "muted text"],
    ["text-muted", "surface-muted", "muted text on linen"],
    ["text-subtle", "surface", "subtle text"],
    ["text-subtle", "surface-muted", "subtle text on linen"],
    ["placeholder", "surface", "field placeholder"],
    ["sage-strong", "surface", "open-now badge"],
    ["danger-strong", "danger-soft", "error box"],
    ["danger", "surface", "error text"],
    ["warning", "warning-soft", "warning box"],
    ["info", "info-soft", "info box"],
  ];
  for (const [fg, bg, where] of pairs) expectAtLeast(`demo ${where} (${fg} on ${bg})`, c(fg), c(bg), AA_TEXT);
});

test("site: accent and amber text pass AA on every light surface", () => {
  const v = cssVars(PIXEL_THEME);
  const surfaces = ["--canvas", "--surface", "--surface-subtle", "--surface-muted", "--amber-soft", "--accent-soft"];
  for (const fg of ["--accent", "--accent-hover", "--amber", "--ink", "--ink-secondary", "--muted"]) {
    for (const bg of surfaces) expectAtLeast(`site ${fg} on ${bg}`, v[fg], v[bg], AA_TEXT);
  }
  expectAtLeast("site primary button", v["--surface"], v["--accent"], AA_TEXT);
  expectAtLeast("site primary button hover", v["--surface"], v["--accent-hover"], AA_TEXT);
  // "กลับเมือง" button on hover.
  assert.equal(decl(PIXEL_THEME, ".nav-cta-town:hover", "background"), "var(--amber-bright)");
  expectAtLeast("nav town button hover", v["--ink"], v["--amber-bright"], AA_TEXT);
});

test("town: buttons, menu and HUD text pass AA", () => {
  const cream = parseHex("#f4ebd8");
  expectAtLeast("start button", cream, decl(TOWN_CSS, ".startButton", "background"), AA_TEXT);
  expectAtLeast("guide go button", cream, decl(TOWN_CSS, ".guideGo", "background"), AA_TEXT);
  expectAtLeast("guide contact button", cream, decl(TOWN_CSS, ".guideContact", "background"), AA_TEXT);
  expectAtLeast("menu item", cream, decl(TOWN_CSS, ".menuItem", "background"), AA_TEXT);
  expectAtLeast("dialog text", cream, decl(TOWN_CSS, ".dialog", "background"), AA_TEXT);
  expectAtLeast("dialog speaker", decl(TOWN_CSS, ".speaker", "color"), decl(TOWN_CSS, ".dialog", "background"), AA_TEXT);
  // Jai's welcome and the town map's เปิดทันที (2026-12-17): outline buttons on the dark boxes.
  const dialogBg = decl(TOWN_CSS, ".dialog", "background");
  expectAtLeast("welcome page number", decl(TOWN_CSS, ".pageNo", "color"), dialogBg, AA_TEXT);
  expectAtLeast("welcome close", decl(TOWN_CSS, ".dialogClose", "color"), dialogBg, AA_TEXT);
  expectAtLeast("guide open-now", decl(TOWN_CSS, ".guideOpen", "color"), decl(TOWN_CSS, ".guide", "background"), AA_TEXT);

  const menuBg = parseHex(decl(TOWN_CSS, ".menuItem", "background"));
  const off = rgba(decl(TOWN_CSS, ".onOff", "color"));
  expectAtLeast("menu on/off (not lit)", blend(off.rgb, off.alpha, menuBg), menuBg, AA_TEXT);
  expectAtLeast("menu on/off (lit)", decl(TOWN_CSS, ".onOffLit", "color"), menuBg, AA_TEXT);

  // The HUD plate sits over the moving map: check it over white snow, the worst case.
  const hud = rgba(decl(TOWN_CSS, ".hud > *", "background"));
  const plate = blend(hud.rgb, hud.alpha, [255, 255, 255]);
  expectAtLeast("HUD badge over snow", decl(TOWN_CSS, ".badge", "color"), plate, AA_TEXT);
  expectAtLeast("HUD home link over snow", cream, plate, AA_TEXT);
  // Art credit in the bottom-right corner (2026-12-17): its own plate over the
  // map, checked over white snow and over black night, the two extremes.
  const credit = rgba(decl(TOWN_CSS, ".credit", "background"));
  const creditText = decl(TOWN_CSS, ".credit", "color");
  for (const map of [[255, 255, 255], [0, 0, 0]] as Rgb[]) {
    expectAtLeast(`art credit over ${map.join(",")}`, creditText, blend(credit.rgb, credit.alpha, map), AA_TEXT);
  }
  // Focus ring on the dark boxes (non-text: 3:1).
  expectAtLeast("focus ring", "#d99b59", decl(TOWN_CSS, ".dialog", "background"), AA_LARGE);

  // Loading screen: name and the "Portfolio" label on the dark screen.
  expectAtLeast("loading title", decl(LOADING_CSS, ".title", "color"), decl(LOADING_CSS, ".root", "background"), AA_TEXT);
  expectAtLeast("loading Portfolio label", decl(LOADING_CSS, ".studio", "color"), decl(LOADING_CSS, ".root", "background"), AA_TEXT);
});

// BH-R2-1 (2026-12-18): quest bar pairs (spec §13.13).
test("quest bar: name, hearts, buttons, notice and defeat card pass AA over the map", () => {
  // The plates are translucent over the moving map: check over white snow and
  // black night, the two extremes (same as the art credit above).
  for (const map of [[255, 255, 255], [0, 0, 0]] as Rgb[]) {
    const plateOf = (selector: string) => {
      const p = rgba(decl(QUESTBAR_CSS, selector, "background"));
      return blend(p.rgb, p.alpha, map);
    };
    const where = `over ${map.join(",")}`;
    const bar = plateOf(".bar");
    expectAtLeast(`quest name ${where}`, decl(QUESTBAR_CSS, ".name", "color"), bar, AA_TEXT);
    expectAtLeast(`quest hearts ${where}`, decl(QUESTBAR_CSS, ".hearts", "color"), bar, AA_LARGE);
    // Sound and exit buttons are transparent: they sit on the bar plate.
    assert.equal(decl(QUESTBAR_CSS, ".exit", "background"), "transparent");
    expectAtLeast(`quest bar buttons ${where}`, decl(QUESTBAR_CSS, ".exit", "color"), bar, AA_TEXT);
    expectAtLeast(`quest notice ${where}`, decl(QUESTBAR_CSS, ".notice", "color"), plateOf(".notice"), AA_TEXT);
    const defeat = plateOf(".defeat");
    expectAtLeast(`defeat title ${where}`, decl(QUESTBAR_CSS, ".defeatTitle", "color"), defeat, AA_TEXT);
    expectAtLeast(`defeat text ${where}`, decl(QUESTBAR_CSS, ".defeat", "color"), defeat, AA_TEXT);
    expectAtLeast(`defeat buttons ${where}`, decl(QUESTBAR_CSS, ".exit", "color"), defeat, AA_TEXT);
  }
});
