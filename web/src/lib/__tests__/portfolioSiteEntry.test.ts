import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { projects, siteSystemMap } from "../../data/portfolio.ts";

/*
 * This site's works entry (Owner-approved draft, 2026-12-17, "ได้เลย"): about the system, not the
 * front-end design; a system map replaces the old font-roles box, and the X-RAY tab explains how
 * the demos were cloned from the real code. The copy is the Owner's, word for word.
 */

const src = (path: string) => new URL(`../../${path}`, import.meta.url);
const read = (path: string) => readFileSync(src(path), "utf8");
const site = projects.find((p) => p.id === "portfolio-site");

test("portfolio site: stays the last entry, a Demo under the เว็บไซต์ filter", () => {
  assert.ok(site);
  assert.equal(projects.at(-1)?.id, "portfolio-site");
  assert.equal(site.statusType, "Demo / เว็บพอร์ตนี้");
  assert.equal(site.filterGroup, "website");
  assert.equal(site.category, "Web App Architecture");
  assert.equal(site.title, "Tiny Bit Web Studio (เว็บนี้)");
  // Versions and Tailwind from package.json (Owner plan, 2026-12-27).
  assert.deepEqual(site.stack, ["Next.js 15", "React 19", "TypeScript", "Tailwind CSS 4", "Canvas 2D", "Web Audio API", "Node test runner", "Vercel"]);
});

test("portfolio site: system map has the five approved boxes in order", () => {
  assert.equal(siteSystemMap.title, "ผังระบบของเว็บนี้");
  assert.equal(siteSystemMap.badge, "เว็บที่คุณกำลังใช้อยู่");
  assert.deepEqual(
    siteSystemMap.boxes.map((b) => `${b.label}: ${b.text} | ${b.tags}`),
    [
      "เนื้อหาชุดเดียว: ผลงาน บริการ ราคาอ้างอิง และข้อความหลักอยู่ที่เดียว | Single content source",
      "เมือง → ประตู → หน้าต่าง: เดินไปที่ประตูอาคาร แล้วเปิดเนื้อหาส่วนนั้น | Canvas engine · Pure logic",
      "หน้ารายการ: เนื้อหาเดียวกันโดยไม่ต้องเล่นเกม อ่านได้แม้ปิด JavaScript | Server-rendered · No-JS fallback",
      "เดโม่จากโค้ดจริง: หน้าจอจากระบบจริงคุยกับ demo server ในเบราว์เซอร์ | Real code · In-browser mock API",
      "ตรวจก่อนขึ้นเว็บ: เทสต์อัตโนมัติ คนตรวจแยกจากคนเขียน และผมอนุมัติทุกครั้ง | Automated tests · Merge approval",
    ],
  );
});

test("portfolio site: X-RAY has the four approved steps and the cloning section's seven points", () => {
  assert.deepEqual(
    site?.claudeWorkflow.map((s) => s.phase),
    ["01 · Content first", "02 · Town engine", "03 · Demos from the real code", "04 · Verification & release"],
  );
  const cloning = site?.demoCloning;
  assert.ok(cloning);
  assert.equal(cloning.heading, "วิธียกโค้ดจริงมาทำเดโม่");
  assert.equal(cloning.kicker, "HOW THE DEMOS WERE CLONED");
  assert.deepEqual(
    cloning.points.map((p) => `${p.label} | ${p.tags}`),
    [
      "ต้นทางชัดเจน | Pinned source commit",
      "คัดลอกตามจริง | Verbatim copy · Isolated folders",
      "เปลี่ยนแค่ปลายทางของ API | In-browser mock API · Same response shapes",
      "กฎเดียวกับของจริง | Server & SQL rules ported · Memory only",
      "ทุกจุดที่ต่างมีป้าย | DEMO CHANGE · SOURCE.md",
      "สิ่งที่ตั้งใจไม่ยกมา | No real data · No real money",
      "เทสต์ยืนยัน | Ported tests · Rule tests",
    ],
  );
  // Only the clone's own entry has the section.
  assert.equal(projects.filter((p) => p.demoCloning).length, 1);
});

test("portfolio site: the commit is shown, the source repo's name and the old design claims are not", () => {
  const visible = JSON.stringify([site, siteSystemMap]);
  assert.match(visible, /commit 3aad793/);
  assert.doesNotMatch(visible, /Line-direct-order|endlesszotk/i);
  assert.doesNotMatch(visible, /อุปกรณ์จริง|บทบาทฟอนต์ไทย|Thai typography|ระบบดีไซน์/);
  // No test-count badge: the suite stays unverified, so the window shows no number.
  assert.equal(site?.qaMetrics.testSuite.status, "not-verified");
});

test("portfolio site: the window shows the map and the cloning section; the old font box is gone", () => {
  const stage = read("components/ProjectDemos.tsx");
  assert.match(stage, /projectId === "portfolio-site" && <PortfolioSystemMap \/>/);
  assert.equal(existsSync(src("components/PortfolioSiteDemo.tsx")), false);
  assert.equal(existsSync(src("components/Demos.module.css")), false);
  const map = read("components/PortfolioSystemMap.tsx");
  assert.match(map, /siteSystemMap\.boxes\.map\(/);
  assert.match(map, /<strong>\{box\.label\}:<\/strong> \{box\.text\}/);
  const modal = read("components/ProjectDetailModal.tsx");
  assert.match(modal, /project\.demoCloning\.points\.map\(/);
  assert.match(modal, /<strong>\{point\.label\}:<\/strong> \{point\.text\}/);
  // The section sits under the step list, before the architecture decisions.
  assert.ok(modal.indexOf("project.demoCloning &&") > modal.indexOf("workflow-timeline"));
  assert.ok(modal.indexOf("project.demoCloning &&") < modal.indexOf("Architecture decisions"));
});
