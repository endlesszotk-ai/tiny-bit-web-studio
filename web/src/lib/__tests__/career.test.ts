import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { AA_TEXT, contrastRatio } from "../contrast.ts";
import {
  careerResumeImage,
  careerCompetitions,
  careerHistory,
  careerIntro,
  careerSkills,
  careerTraining,
} from "../../data/portfolio.ts";
import { TOWN_BUILDINGS, TOWN_GUIDE } from "../../town/townMap.ts";

/*
 * The coffee shop holds the Owner's coffee-career history (Owner, 2026-12-17:
 * "เนื้อหาร้านกาแฟจะมาจากเรซูเม่สายงานกาแฟของผม และเพิ่มงาน head barista ที่ผม
 * ทำอยู่ตอนนี้", "ร้านกาแฟมีเพื่อการนี้", "เพิ่มการแข่งขันตามนี้ไปด้วย",
 * "ระบุว่า head barista ที่ the decaf เป็นรูปแบบสัญญาจ้างชั่วคราว").
 */

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("career: jobs newest first, names and titles as on the resume, The Decaf on a temporary contract", () => {
  assert.deepEqual(
    careerHistory.map((j) => `${j.company} | ${j.role} | ${j.period}`),
    [
      "The Decaf | Head Barista | ธ.ค. 2026 – ปัจจุบัน",
      "Kradok Matcha | Owner & Operator | 2025 – ต.ค. 2026",
      "CoffeeCo | Branch Manager | 2024 – 2025",
      "Pacamara Coffee Roaster | Supervisor | 2023",
      "Pacamara Coffee Roaster | Bar Support | 2022",
    ],
  );
  assert.equal(careerHistory[0].employment, "สัญญาจ้างชั่วคราว");
  assert.ok(careerHistory.slice(1).every((j) => j.employment === undefined));
  for (const j of careerHistory) assert.ok(j.points.length >= 3, `${j.company} ${j.role} has its points`);
  assert.ok(careerIntro.length > 0);
});

test("career: skills, training and competitions word for word", () => {
  assert.equal(careerSkills.length, 7);
  assert.ok(careerSkills.includes("Google Sheets / Excel for Workflow Automation"));
  assert.deepEqual(careerTraining, [
    "Kokoro Beverage Beginner Barista (Certificate)",
    "Pacamara Basic Knowledge / Brewing / Barista / Latte Art",
    "Pacamara Aeropress Day Workshop",
    "DoiTung Sensory Workshop",
    "Chocoholic Chocolate Taste Workshop",
    "TigerJin 1st Open House",
  ]);
  assert.deepEqual(careerCompetitions, [
    "1st Runner Place Pacamara Aeropress Championship 2023",
    "Thailand Aeropress Competition 2023",
    "Cupster Challenge 2023",
    "CBC King of Coffee 2023",
    "Pacamara Brewer Cup 2023",
  ]);
});

test("career: no private contact details, education or samples in the copy", () => {
  const copy = JSON.stringify([careerIntro, careerHistory, careerSkills, careerTraining, careerCompetitions]);
  assert.doesNotMatch(copy, /\d{3}\s*-\s*\d{3}\s*-\s*\d{4}|@gmail|otkjay|Rajamangala|Ayutthaya|ตัวอย่าง/);
});

test("coffee shop: its door opens a window, the town map walks there, the list view has its own section", () => {
  const cafe = TOWN_BUILDINGS.find((b) => b.id === "career");
  assert.equal(cafe?.section, "career");
  assert.ok(!cafe?.underConstruction, "no scaffolding once the history is in");
  assert.ok(TOWN_GUIDE.some((g) => g.buildingId === "career"));

  const scene = read("components/town/TownScene.tsx");
  assert.doesNotMatch(scene, /"career"/, "the scene no longer treats the coffee shop apart");
  // "เปิดทันที" in ผังเมือง: the coffee shop opens a window like every building with a section.
  assert.match(scene, /const opensWindow = buildingId === QUEST_BOARD_GUIDE_ID \|\| buildingId === "jai-house" \|\| Boolean\(b\?\.section\);/);

  const home = read("components/home/PortfolioHome.tsx");
  assert.match(home, /type WindowId = TownSectionId;/);
  assert.match(home, /career: \{ kicker: "ร้านกาแฟ", title: "ประวัติงานสายกาแฟ", closeLabel: "ปิดหน้าต่างร้านกาแฟ" \}/);
  assert.match(home, /\{openWindow === "career" && <CareerPanel \/>\}/);
  assert.doesNotMatch(home, /section === "career"\) return/);
  // List view: its own section, server-rendered with the rest, using recruiter-first heading.
  const section = home.slice(home.indexOf('id="career"'), home.indexOf("</section>", home.indexOf('id="career"')));
  assert.match(section, /aria-labelledby="career-title"/);
  assert.match(section, /careerListSection\.title/);
  assert.match(section, /<CareerPanel level=\{3\} showTechCv=\{false\} resumeButtonVariant="secondary" \/>/);
  assert.ok(home.indexOf('id="career"') < home.indexOf("</main>"), "inside the main content");

  // The panel renders every list from the data file and the block headings.
  const panel = read("components/home/CareerPanel.tsx");
  assert.match(panel, /showTechCv = true/);
  assert.match(panel, /\{showTechCv && \(/);
  for (const name of ["careerHistory", "careerSkills", "careerTraining", "careerCompetitions", "careerIntro"]) {
    assert.match(panel, new RegExp(`\\{?${name}`), `renders ${name}`);
  }
  for (const h of ["ประวัติการทำงาน", "ทักษะหลัก", "อบรมและเวิร์กช็อป", "การแข่งขัน"]) assert.ok(panel.includes(h), h);
  assert.match(panel, /job\.employment && <span className=\{styles\.employment\}>\(\{job\.employment\}\)<\/span>/);
});

test("coffee shop panel: text colours pass WCAG AA on its backgrounds", () => {
  const css = read("components/home/CareerPanel.module.css");
  const theme = read("app/pixel-theme.css");
  const vars: Record<string, string> = {};
  for (const m of theme.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-f]{3,6})\b/gi)) vars[m[1]] = m[2];
  const colourOf = (selector: string, prop: string) => {
    const block = css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{([^}]*)\\}`));
    assert.ok(block, `no rule for ${selector}`);
    const m = block[1].match(new RegExp(`(?:^|[;\\s])${prop}: var\\((--[\\w-]+)\\);`));
    assert.ok(m, `${selector} ${prop} is a site token`);
    const hex = vars[m[1]];
    assert.ok(hex, `${m[1]} is defined in pixel-theme.css`);
    return hex;
  };
  // Window and list section sit on the site's light surfaces; jobs sit on --surface-subtle.
  const pageBgs = [vars["--surface"], vars["--canvas"]];
  const jobBg = colourOf(".job", "background");
  const pairs: [string, string[]][] = [
    [colourOf(".intro", "color"), pageBgs],
    [colourOf(".blockTitle", "color"), pageBgs],
    [colourOf(".company", "color"), [jobBg]],
    [colourOf(".role", "color"), [jobBg]],
    [colourOf(".employment", "color"), [jobBg]],
    [colourOf(".period", "color"), [jobBg]],
    [colourOf(".points", "color"), [jobBg, ...pageBgs]],
    [colourOf(".tags li", "color"), [colourOf(".tags li", "background")]],
  ];
  for (const [fg, bgs] of pairs) {
    for (const bg of bgs) assert.ok(contrastRatio(fg, bg) >= AA_TEXT, `${fg} on ${bg}: ${contrastRatio(fg, bg).toFixed(2)}:1`);
  }
});

test("resume image: the Owner's file is served, opened full screen and downloadable", { skip: existsSync(new URL("../../../public/resume", import.meta.url)) ? false : "private files are not in the showcase copy" }, () => {
  // Owner, 2026-12-17: "ในร้านกาแฟจะมีให้กดเปิดดูรูปเรซูเม่ฉบับเต็ม และกดดาวโหลดได้".
  const file = new URL(`../../../public${careerResumeImage.src}`, import.meta.url);
  assert.ok(existsSync(file), "image under web/public");
  assert.ok(existsSync(new URL(`../../../public${careerResumeImage.viewSrc}`, import.meta.url)), "viewer image");
  const png = readFileSync(file);
  assert.equal(png.subarray(1, 4).toString("ascii"), "PNG");
  assert.equal(png.readUInt32BE(16), careerResumeImage.width);
  assert.equal(png.readUInt32BE(20), careerResumeImage.height);
  assert.match(careerResumeImage.downloadName, /\.png$/);
  assert.ok(careerResumeImage.alt.length > 20, "alt text describes the image");

  const viewer = read("components/home/ResumeImageViewer.tsx");
  // Open: a button that shows the native modal dialog; close: ✕, Esc (cancel) and the backdrop, focus back to the button.
  assert.match(viewer, /onClick=\{\(\) => setOpen\(true\)\}/);
  assert.match(viewer, /if \(open && !dialog\.open\) dialog\.showModal\(\);/);
  assert.match(viewer, /if \(!open && dialog\.open\) dialog\.close\(\);/);
  assert.match(viewer, /onCancel=\{\(e\) => \{[\s\S]*?e\.preventDefault\(\);\s*close\(\);/);
  assert.match(viewer, /aria-label=\{careerResumeImage\.closeLabel\} onClick=\{close\} autoFocus/);
  assert.match(viewer, /if \(e\.target === e\.currentTarget\) close\(\);/);
  assert.match(viewer, /openBtnRef\.current\?\.focus\(\)/);
  // Keys stop at the dialog, so Esc does not also close the building window behind it.
  assert.match(viewer, /onKeyDown=\{\(e\) => e\.stopPropagation\(\)\}/);
  assert.match(viewer, /aria-label=\{careerResumeImage\.viewerLabel\}/);
  assert.match(viewer, /alt=\{careerResumeImage\.alt\}/);
  // Download: a plain link with the download attribute, beside the open button and in the viewer.
  assert.equal((viewer.match(/href=\{careerResumeImage\.src\} download=\{careerResumeImage\.downloadName\}/g) ?? []).length, 2);
  // Both views get it through the panel.
  assert.match(read("components/home/CareerPanel.tsx"), /<ResumeImageViewer variant=\{resumeButtonVariant\} \/>/);
});

test("resume image buttons: at least 44px to tap, text passes AA", () => {
  const css = read("components/home/ResumeImageViewer.module.css");
  assert.match(css, /\.button \{[^}]*min-height: 44px;/);
  assert.match(css, /\.barButton \{[^}]*min-width: 44px;[^}]*min-height: 44px;/);
  const theme = read("app/pixel-theme.css");
  const vars: Record<string, string> = {};
  for (const m of theme.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-f]{3,6})\b/gi)) vars[m[1]] = m[2];
  const pairs: [string, string, string][] = [
    ["--surface", "--accent", "open button"],
    ["--surface", "--accent-hover", "open button hover"],
    ["--ink", "--surface", "download secondary button"],
    ["--ink", "--amber-soft", "download secondary button hover"],
    ["--pixel-paper-cream", "--obsidian", "viewer bar button"],
    ["--pixel-paper-cream", "--obsidian-panel", "viewer bar button hover"],
  ];
  for (const [fg, bg, where] of pairs) {
    const r = contrastRatio(vars[fg], vars[bg]);
    assert.ok(r >= AA_TEXT, `${where}: ${r.toFixed(2)}:1`);
  }
});
