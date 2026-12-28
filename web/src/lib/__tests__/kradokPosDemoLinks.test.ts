import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { projects } from "../../data/portfolio.ts";

/*
 * Kradok POS demo step 5: the site links the full-screen demo (/work/kradok-pos) the same way as
 * the LINE demo, and the old hand-made KradokPosFlowDemo is gone (Owner 2026-12-17, "จัดการเริ่มได้").
 */

const src = (path: string) => new URL(`../../${path}`, import.meta.url);
const read = (path: string) => readFileSync(src(path), "utf8");

test("kradok pos: the card links the full-screen demo, like the LINE card", () => {
  const pos = projects.find((p) => p.id === "kradok-pos");
  const line = projects.find((p) => p.id === "line-ordering");
  assert.equal(pos?.demoPath, "/work/kradok-pos");
  assert.equal(line?.demoPath, "/work/line-ordering");
  assert.ok(existsSync(src("app/work/kradok-pos/page.tsx")));
});

test("kradok pos: the demo notice names no screen the demo lacks", () => {
  const notice = projects.find((p) => p.id === "kradok-pos")?.demoNotice ?? "";
  assert.match(notice, /ยกโค้ดมาจากระบบจริง/);
  assert.match(notice, /ไม่มีการขายหรือรับเงินจริง/);
  // Delivery and the back office are named only as left out of the demo.
  assert.match(notice, /ส่วนเดลิเวอรีและหลังร้านไม่อยู่ในเดโม่/);
  assert.doesNotMatch(notice, /ออเดอร์ออนไลน์/);
});

test("kradok pos: the project window opens the launch card, the old hand-made demo is gone", () => {
  const stage = read("components/ProjectDemos.tsx");
  assert.match(stage, /<KradokPosDemoLaunch href="\/work\/kradok-pos" \/>/);
  assert.doesNotMatch(stage, /KradokPosFlowDemo/);
  assert.equal(existsSync(src("components/KradokPosFlowDemo.tsx")), false);
  assert.equal(existsSync(src("lib/demoPos.ts")), false);
});

test("kradok pos: the frame page is indexable now that it is linked; the inner app page stays noindex", () => {
  assert.doesNotMatch(read("app/work/kradok-pos/page.tsx"), /robots/);
  assert.match(read("app/work/kradok-pos/app/page.tsx"), /robots: \{ index: false, follow: false \}/);
});

test("kradok pos: the X-RAY tab describes the demo from the real code, not the old hand-made one", () => {
  const pos = projects.find((p) => p.id === "kradok-pos");
  const xray = JSON.stringify([pos?.claudeWorkflow, pos?.architectureHighlights]);
  assert.doesNotMatch(xray, /Simulation & validation|bar-queue simulation|Local component state|กดเปลี่ยนได้ในเดโม/);
  assert.match(xray, /03 · Demo from the real code/);
  assert.match(xray, /DEMO CHANGE/);
  // The demo server's rules are covered by these tests.
  assert.ok(existsSync(src("lib/__tests__/kradokPosDemoServer.test.ts")));
  assert.ok(existsSync(src("lib/__tests__/kradokPosDemoShifts.test.ts")));
});
