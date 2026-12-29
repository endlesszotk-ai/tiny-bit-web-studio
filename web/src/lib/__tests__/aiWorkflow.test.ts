import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { AA_TEXT, contrastRatio } from "../contrast.ts";
import {
  aiWorkflowClosing,
  aiWorkflowClosingList,
  aiWorkflowHeading,
  aiWorkflowIntro,
  aiWorkflowSteps,
} from "../../data/portfolio.ts";
import { HARNESS_REPO_URL } from "../../data/qaSnapshot.ts";

/*
 * The library's "วิธีทำงานกับ AI ของผม" replaces the old three-stage process
 * (Owner-approved draft, 2026-12-17, with the tag lines: "เอาแบบมีป้าย").
 * The copy is the Owner's, word for word.
 */

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("ai workflow: heading, intro and closing word for word", () => {
  assert.equal(aiWorkflowHeading, "วิธีทำงานกับ AI ของผม");
  assert.equal(
    aiWorkflowIntro,
    "ผมใช้ AI เขียนโค้ด แต่ไม่ปล่อยให้ AI ตัดสินใจเอง ผมวางระบบทำงาน (harness) ให้ทุกงานผ่านขั้นตอนเดียวกันทุกครั้ง",
  );
  assert.equal(aiWorkflowClosing, "เดโม่ POS และไลน์ออเดอร์ในกิลด์สร้างด้วยวิธีนี้ทั้งหมด");
  assert.match(aiWorkflowClosingList, /ในเว็บนี้/);
  assert.doesNotMatch(aiWorkflowClosingList, /ในกิลด์/);
});

test("ai workflow: six points with their labels, sentences and tag lines in order", () => {
  assert.deepEqual(
    aiWorkflowSteps.map((s) => `${s.label}: ${s.text} | ${s.tags}`),
    [
      "สำรวจก่อนลงมือ: อ่านโค้ดและระบบจริงก่อน แล้วแบ่งงานเป็นชิ้นเล็กที่ตรวจได้ | Codebase review · Small PRs",
      "หนึ่งงาน หนึ่งเซสชัน: จบงานแล้วบันทึกไฟล์ส่งต่อ เซสชันใหม่ทำต่อได้ทันทีโดยบริบทไม่หลุด | Context handoff",
      "คนเขียนกับคนตรวจแยกกัน: ไม่ผ่านแก้ได้หนึ่งรอบ ถ้าไม่ผ่านซ้ำ งานหยุดและกลับมาที่ผม | Independent code review",
      "ไม่เดากฎเงินและธุรกิจ: ทุกกฎต้องอ้างอิงโค้ดจริง ถ้าไม่ชัดต้องถามผม | Source-referenced rules",
      "ผมตัดสินใจสุดท้าย: ทุกข้อความบนหน้าจอผ่านตาผม และไม่มีโค้ดเข้าระบบโดยไม่มีคำอนุมัติจากผม | Human-in-the-loop · Merge approval",
      "คุณภาพที่วัดได้: มีเทสต์อัตโนมัติ สีผ่านมาตรฐาน WCAG AA และปุ่มกดได้ขนาดอย่างน้อย 44px | Automated tests · WCAG AA",
    ],
  );
});

test("ai workflow: the panel renders heading, intro, every point with its tag line and the closing", () => {
  const panels = read("components/home/SitePanels.tsx");
  const body = panels.slice(panels.indexOf("export function AiWorkflowPanel"));
  const panel = body.slice(0, body.indexOf("\n}\n"));
  assert.match(panel, /\{aiWorkflowHeading\}/);
  assert.match(panel, /\{aiWorkflowIntro\}/);
  assert.match(panel, /aiWorkflowSteps\.map\(/);
  assert.match(panel, /<strong>\{step\.label\}:<\/strong> \{step\.text\}/);
  assert.match(panel, /className="ai-workflow-tags" lang="en">\s*\{step\.tags\}/);
  assert.match(panel, /inList \? aiWorkflowClosingList : aiWorkflowClosing/);
  assert.doesNotMatch(panels, /processStages|function ProcessPanel/);
});

test("ai workflow: the library window and the list view both show it, the old process is gone", () => {
  const home = read("components/home/PortfolioHome.tsx");
  // List view: h3 under its section h2 with inList. Library window: h4 under the window's h3 title, like the other windows.
  assert.equal((home.match(/<AiWorkflowPanel level=\{3\} inList \/>/g) ?? []).length, 1);
  assert.equal((home.match(/<AiWorkflowPanel level=\{4\} \/>/g) ?? []).length, 1);
  assert.doesNotMatch(home, /ProcessPanel|ขั้นตอนงาน 3 ระยะ/);
  assert.doesNotMatch(read("data/portfolio.ts"), /processStages/);
});

test("ai workflow: tag lines are small secondary text that still passes WCAG AA", () => {
  const css = read("app/pixel-theme.css");
  const vars = Object.fromEntries(
    [...css.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-f]{3,6})\b/gi)].map((m) => [m[1], m[2]]),
  );
  const tags = css.match(/\n\.ai-workflow-tags\s*\{([^}]*)\}/);
  assert.ok(tags, "no .ai-workflow-tags rule");
  assert.match(tags[1], /color:\s*var\(--ink-secondary\)/);
  // The library window sits on --surface, the list view on --surface / --canvas.
  for (const bg of ["--surface", "--canvas"]) {
    const ratio = contrastRatio(vars["--ink-secondary"], vars[bg]);
    assert.ok(ratio >= AA_TEXT, `tags on ${bg}: ${ratio.toFixed(2)}:1`);
  }
});

test("ai workflow: headings renamed to วิธีทำงาน (Owner 2026-12-17: \"เรื่องชื่อเปลี้ยนใหม่ตามนั้นได้เลย\")", () => {
  const home = read("components/home/PortfolioHome.tsx");
  assert.match(home, /: "เทคโนโลยีและวิธีทำงาน",/);
  assert.match(home, /id="about-title">\s*แนวคิดและวิธีทำงาน\s*</);
  assert.match(home, /href="#about" onClick=\{closeMenu\}>\s*แนวคิด &amp; AI\s*</);
  assert.doesNotMatch(home, /ขั้นตอนส่งมอบงาน|แนวคิด &amp; ขั้นตอน|"เทคโนโลยีและขั้นตอนงาน"/);
  assert.match(read("town/townMap.ts"), /buildingId: "library", nameTh: "หอสมุด", purposeTh: "เทคโนโลยีและวิธีทำงาน"/);
});

test("ai workflow: links to the public agent-harness repo outside the tags list", () => {
  assert.equal(HARNESS_REPO_URL, "https://github.com/endlesszotk-ai/agent-harness");
  const panels = read("components/home/SitePanels.tsx");
  const body = panels.slice(panels.indexOf("export function AiWorkflowPanel"));
  const panel = body.slice(0, body.indexOf("\n}\n"));
  const afterList = panel.slice(panel.indexOf("</ol>") + "</ol>".length);
  assert.match(afterList, /href=\{HARNESS_REPO_URL\}/);
  assert.match(afterList, /target="_blank"/);
  assert.match(afterList, /rel="noopener noreferrer"/);
  assert.match(afterList, /className="button button-secondary"/);
  assert.match(afterList, /ดู Agent Harness บน GitHub ↗/);
});
