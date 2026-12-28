import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { projects } from "../../data/portfolio.ts";

const src = (rel: string) => new URL(`../../${rel}`, import.meta.url);
const read = (rel: string) => readFileSync(src(rel), "utf8");

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else results.push(full);
  }
  return results;
}

test("lineqoa: portfolio entry sits after kradok-pos with the approved fields", () => {
  const posIndex = projects.findIndex((p) => p.id === "kradok-pos");
  const lqIndex = projects.findIndex((p) => p.id === "lineqoa");
  assert.ok(posIndex >= 0);
  assert.equal(lqIndex, posIndex + 1);

  const lq = projects[lqIndex];
  assert.equal(lq.title, "LineQoa");
  assert.equal(lq.subtitle, "จองห้องประชุมร้านกาแฟผ่าน LINE พร้อมหลังร้านสำหรับพนักงาน");
  assert.equal(lq.statusType, "Demo / เปิดให้ลองเล่นจริง");
  assert.equal(lq.demoPath, "/work/lineqoa");
  assert.equal(lq.role, "ออกแบบระบบและกติกาการทำงาน");
  assert.equal(
    lq.demoNotice,
    "เดโม่นี้ยกหน้าจอจากโค้ดของระบบมาทำงานกับห้องและข้อมูลตัวอย่าง ไม่เชื่อม LINE หรือฐานข้อมูล ไม่มีการจองหรือรับเงินจริง",
  );
  assert.deepEqual(lq.stack, [
    "Next.js",
    "TypeScript",
    "React",
    "Tailwind CSS",
    "Supabase (PostgreSQL)",
    "LINE LIFF",
  ]);
  assert.equal(lq.realUse, undefined);
  assert.doesNotMatch(JSON.stringify(lq), /lineqoa-test/);
});

test("lineqoa: launch card is wired into ProjectDemos and frame page exists", () => {
  const stage = read("components/ProjectDemos.tsx");
  assert.match(stage, /<LineQoaDemoLaunch href="\/work\/lineqoa" \/>/);
  assert.ok(existsSync(src("app/work/lineqoa/page.tsx")));
  assert.ok(existsSync(src("app/work/lineqoa/app/page.tsx")));
});

test("lineqoa: frame page is indexable; inner app route is noindex", () => {
  assert.doesNotMatch(read("app/work/lineqoa/page.tsx"), /robots/);
  assert.match(read("app/work/lineqoa/app/page.tsx"), /robots: \{ index: false, follow: false \}/);
});

test("lineqoa: no @line/liff or @supabase/ in demo or route files; no next/link, next/navigation, or tel: href inside the demo frame", () => {
  const sdkRoots = [
    fileURLToPath(src("demos/lineqoa")),
    fileURLToPath(src("app/work/lineqoa")),
  ];
  const innerRoots = [
    fileURLToPath(src("demos/lineqoa")),
    fileURLToPath(src("app/work/lineqoa/app")),
  ];
  const checked = /\.(ts|tsx|js|jsx|mjs|css)$/;
  for (const root of sdkRoots) {
    for (const file of walkFiles(root)) {
      if (!checked.test(file)) continue;
      const text = readFileSync(file, "utf8");
      assert.doesNotMatch(text, /@line\/liff/, file);
      assert.doesNotMatch(text, /@supabase\//, file);
    }
  }
  for (const root of innerRoots) {
    for (const file of walkFiles(root)) {
      if (!checked.test(file)) continue;
      const text = readFileSync(file, "utf8");
      assert.doesNotMatch(text, /next\/link/, file);
      assert.doesNotMatch(text, /next\/navigation/, file);
      assert.doesNotMatch(text, /href\s*=\s*(?:["']tel:|\{\s*`tel:)/, file);
    }
  }
});
