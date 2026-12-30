import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { projects } from "../../data/portfolio.ts";
import { qaSnapshotCards } from "../../data/qaSnapshot.ts";
import {
  careerListSection,
  cvChoiceCopy,
  freelanceZoneCopy,
  proofStripItems,
} from "../../data/recruiter.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("list view section order is recruiter-first", () => {
  const home = read("components/home/PortfolioHome.tsx");
  const mainStart = home.indexOf('<main id="main-content">');
  const mainEnd = home.indexOf("</main>", mainStart);
  assert.ok(mainStart !== -1 && mainEnd !== -1);
  const main = home.slice(mainStart, mainEnd);

  const positions = [
    main.indexOf("<ProofStrip />"),
    main.indexOf('id="work"'),
    main.indexOf('id="about"'),
    main.indexOf('id="career"'),
    main.indexOf('id="gallery"'),
    main.indexOf('id="services"'),
    main.indexOf("<GuildQuestBoard"),
  ];
  for (const pos of positions) assert.ok(pos !== -1, `missing marker in main: ${positions}`);
  for (let i = 1; i < positions.length; i += 1) {
    assert.ok(positions[i - 1] < positions[i], `order mismatch at index ${i}`);
  }
  assert.ok(home.indexOf('id="contact"') > mainEnd, "footer#contact comes after main");
});

test("list view header nav anchors follow recruiter-first order", () => {
  const home = read("components/home/PortfolioHome.tsx");
  const navStart = home.indexOf('className="nav-link-group"');
  const navEnd = home.indexOf("</div>", navStart);
  const nav = home.slice(navStart, navEnd);

  const anchors = [
    'href="#work"',
    'href="#engineering-qa"',
    'href="#about"',
    'href="#career"',
  ];
  let prev = -1;
  for (const anchor of anchors) {
    const idx = nav.indexOf(anchor);
    assert.ok(idx !== -1, `missing ${anchor} in nav`);
    assert.ok(idx > prev, `${anchor} out of order`);
    prev = idx;
  }
  assert.equal(nav.includes('href="#services"'), false, "#services removed from nav");
});

test("inside #about, recruiter blocks appear in the planned order", () => {
  const home = read("components/home/PortfolioHome.tsx");
  const aboutStart = home.indexOf('id="about"');
  const aboutEnd = home.indexOf("</section>", aboutStart);
  const about = home.slice(aboutStart, aboutEnd);

  const markers = [
    'id="engineering-qa"',
    "<MobileCliWorkflow />",
    "<AboutPanel level={3} />",
    "<TechStackPanel />",
    "<AiWorkflowPanel level={3} inList />",
    "<NextTechnicalFocus />",
    'id="resume"',
    "<CvChoice />",
  ];
  let prev = -1;
  for (const marker of markers) {
    const idx = about.indexOf(marker);
    assert.ok(idx !== -1, `missing ${marker} in #about`);
    assert.ok(idx > prev, `${marker} out of order in #about`);
    prev = idx;
  }
});

test("proof strip has 4 items and derives automated tests value from qaSnapshotCards", () => {
  assert.equal(proofStripItems.length, 4);
  const qaCard = qaSnapshotCards.find((card) => card.id === "qa");
  assert.ok(qaCard, "qa card exists");
  assert.equal(proofStripItems[0].value, qaCard.metrics[0].value);
  assert.equal(proofStripItems[0].label, "Automated Tests (node:test)");
  assert.equal(proofStripItems[1].value, "100 / 100 / 100");
  assert.equal(proofStripItems[2].value, "Production");
  assert.equal(proofStripItems[3].value, "Multi-Model");
});

test("services and quest board sit inside a closed native details element in list view", () => {
  const home = read("components/home/PortfolioHome.tsx");
  const detailsMatch = home.match(/<details\b[^>]*>([\s\S]*?)<\/details>/);
  assert.ok(detailsMatch, "expected a <details> wrapper for services and GuildQuestBoard");
  const openTag = detailsMatch[0].slice(0, detailsMatch[0].indexOf(">") + 1);
  assert.doesNotMatch(openTag, /\bopen\b/, "<details> must be closed by default");
  assert.match(detailsMatch[1], /id="services"/);
  assert.match(detailsMatch[1], /<GuildQuestBoard onStartBrief=\{startBrief\} \/>/);
  assert.equal(
    freelanceZoneCopy.summaryClosed,
    "บริการรับพัฒนาอิสระ & บอร์ดประเมินขอบเขตงาน (Tiny Bit Web Studio — คลิกเพื่อเปิดดู)",
  );
  assert.equal(freelanceZoneCopy.summaryOpen, "ปิดส่วนบริการรับพัฒนาอิสระ");
});

test("CvChoice places Tech & AI Product CV primary before Coffee & F&B Resume secondary", () => {
  const cv = read("components/home/CvChoice.tsx");
  const techIdx = cv.indexOf("techCv.src");
  const coffeeIdx = cv.indexOf("careerResumeImage.src");
  assert.ok(techIdx !== -1 && coffeeIdx !== -1);
  assert.ok(techIdx < coffeeIdx, "Tech CV appears before Coffee resume");
  assert.equal(cvChoiceCopy.primaryLabel, "Tech & AI Product CV (PDF)");
  assert.equal(cvChoiceCopy.secondaryLabel, "Coffee & F&B Resume (PNG)");
  assert.equal(cvChoiceCopy.secondaryNote, "(Optional: Domain Operations Background)");
});

test("career section copy and portfolio-site demoNotice are updated without changing town copy", () => {
  assert.equal(careerListSection.kicker, "Experience & Operations Background");
  assert.equal(careerListSection.title, "ประสบการณ์การทำงานและมุมมองธุรกิจ");
  const portfolioSite = projects.find((project) => project.id === "portfolio-site");
  assert.ok(portfolioSite);
  assert.match(portfolioSite.demoNotice, /ในเว็บนี้/);
  assert.doesNotMatch(portfolioSite.demoNotice, /ในกิลด์/);
});
