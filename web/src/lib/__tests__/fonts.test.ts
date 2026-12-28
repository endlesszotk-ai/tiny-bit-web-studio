import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const CSS_FILES = [
  "app/globals.css",
  "app/pixel-theme.css",
  "demos/line-ordering/demo.css",
  "components/town/TownScene.module.css",
];

test("css files load no Google Fonts and name no hosted font family", () => {
  for (const file of CSS_FILES) {
    const css = read(file);
    assert.doesNotMatch(css, /googleapis/, `${file} imports Google Fonts`);
    assert.doesNotMatch(css, /["']IBM Plex/, `${file} names IBM Plex directly`);
    assert.doesNotMatch(css, /["']Press Start/, `${file} names Press Start directly`);
    assert.doesNotMatch(css, /["']Plus Jakarta/, `${file} names Plus Jakarta directly`);
  }
});

test("layout defines the font variables and applies them to html", () => {
  const layout = read("app/layout.tsx");
  for (const variable of ["--font-plex-thai", "--font-plex-mono", "--font-press-start"]) {
    assert.ok(layout.includes(`variable: "${variable}"`), `layout defines ${variable}`);
  }
  for (const name of ["thaiPixelFont", "plexThai", "plexMono", "pressStart"]) {
    assert.ok(layout.includes(`\${${name}.variable}`), `html className uses ${name}.variable`);
  }
});
