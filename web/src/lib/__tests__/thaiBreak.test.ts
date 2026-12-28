import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { textInPackageComponents, thaiStrings, unknownRuns } from "../../../scripts/thai-words.mjs";
import { splitThai, thaiHtml } from "../thai/breakThai.ts";
import { jsx, jsxs } from "../thai/jsx-runtime.ts";
import { THAI_WORDS } from "../thai/words.ts";

const src = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const plain = (html: string) => html.replace(/<[^>]+>/g, "");

test("every Thai string of the site is covered by the word list", () => {
  const strings = thaiStrings();
  assert.ok(strings.length > 2000, "the scan found the site's copy");
  const missing = unknownRuns(strings).map(({ run, file }) => `${file}: ${run}`);
  assert.deepEqual(missing, [], "add the missing words to src/lib/thai/words.ts (node scripts/thai-words.mjs)");
});

test("the word list holds whole words, each once", () => {
  const words = THAI_WORDS.split(/\s+/);
  assert.equal(new Set(words).size, words.length);
  for (const word of words) {
    assert.match(word, /^[\u0E01-\u0E3A\u0E40-\u0E4E]+$/);
    // A piece that starts with a vowel or mark that hangs on the letter before it is not a word.
    assert.doesNotMatch(word, /^[\u0E30-\u0E3A\u0E45\u0E47-\u0E4E]/, word);
    // Nor is one that ends in a vowel which needs a letter after it.
    assert.doesNotMatch(word, /[\u0E40-\u0E44]$/, word);
  }
});

test("loan words stay whole, also between Thai words", () => {
  assert.deepEqual(splitThai("ขอบเขตบริการและแพ็กเกจเริ่มต้น"), ["ขอบเขต", "บริการ", "และ", "แพ็กเกจ", "เริ่มต้น"]);
  for (const word of ["แพ็กเกจ", "เว็บไซต์", "ออเดอร์", "ช็อต", "โปสการ์ด", "เพอร์เฟ็ค", "โปรเจกต์", "กิลด์", "มัทฉะ", "จ๋าย", "ทิวลิป"]) {
    assert.ok(splitThai(`และ${word}ที่`)?.includes(word), word);
  }
});

test("text that no list can know is left to the browser, and unfinished words are kept whole", () => {
  assert.equal(splitThai("ฒฒฒ"), null);
  assert.equal(thaiHtml("ฒฒฒ"), "ฒฒฒ");
  assert.equal(splitThai("และแพ็กเก"), null);
  assert.deepEqual(splitThai("และแพ็กเก", true), ["และ", "แพ็กเก"]);
});

test("the marks add no character, and escape what HTML would read", () => {
  for (const { text } of thaiStrings()) {
    const back = plain(thaiHtml(text)).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    assert.equal(back, text);
  }
  assert.equal(thaiHtml(`<b onclick="x">และ & ที่</b>`), `&lt;b onclick="x"&gt;<t-w>และ</t-w> &amp; <t-w>ที่</t-w>&lt;/b&gt;`);
});

test("ๆ never starts a line", () => {
  assert.equal(thaiHtml("เล็กๆ"), "<t-w>เล็กๆ</t-w>");
  assert.equal(thaiHtml("อื่น ๆ"), "<t-w>อื่น ๆ</t-w>");
});

test("JSX marks the text of HTML elements and fragments only", () => {
  const html = (node: ReactNode) => renderToStaticMarkup(node);
  assert.equal(html(jsx("p", { children: "และที่" })), `<p><t-h role="text"><t-w>และ</t-w><t-b></t-b><t-w>ที่</t-w></t-h></p>`);
  assert.equal(html(jsx("p", { children: "English" })), "<p>English</p>");
  assert.equal(html(jsx("option", { children: "และที่" })), "<option>และที่</option>");
  assert.equal(html(jsx("p", { title: "และที่", children: "a" })), `<p title="และที่">a</p>`);
  // A component gets its children as they were written.
  const seen: unknown[] = [];
  const Child = ({ children }: { children?: ReactNode }) => {
    seen.push(children);
    return createElement("i", null, "x");
  };
  html(jsx(Child, { children: "และที่" }));
  assert.deepEqual(seen, ["และที่"]);
});

test("Thai text in a component from a package stands in a fragment", () => {
  assert.deepEqual(textInPackageComponents(), [], "write <Link><>ไทย</></Link>");
});

test("neighbouring texts become one, and the other children keep their place", () => {
  const mark = createElement("b", null, "!");
  const element = jsxs("p", { children: ["มี ", 3, " แก้ว", mark, "และ"] }) as ReactElement<{ children: ReactNode[] }>;
  const children = element.props.children;
  assert.equal(children.length, 5);
  assert.equal(children[3], mark);
  assert.deepEqual([children[1], children[2]], [null, null]);
  assert.ok(isValidElement(children[0]));
  assert.equal(
    renderToStaticMarkup(element),
    `<p><t-h role="text"><t-w>มี</t-w> 3 <t-w>แก้ว</t-w></t-h><b>!</b><t-h role="text"><t-w>และ</t-w></t-h></p>`,
  );
});

test("the whole site goes through it, and the styles are there", () => {
  assert.match(readFileSync(new URL("../../../tsconfig.json", import.meta.url), "utf8"), /"jsxImportSource": "@\/lib\/thai"/);
  const css = src("app/globals.css");
  assert.match(css, /t-w \{\s*white-space: nowrap;/);
  assert.match(css, /t-b::before \{\s*content: "\\200B";/);
});
