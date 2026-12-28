import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { projects, techCv } from "../../data/portfolio.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("tech CV: the file is served and linked from the four places", { skip: existsSync(new URL("../../../public/resume", import.meta.url)) ? false : "private files are not in the showcase copy" }, () => {
  const pdf = readFileSync(new URL(`../../../public${techCv.src}`, import.meta.url));
  assert.equal(pdf.subarray(0, 4).toString("ascii"), "%PDF");
  for (const file of ["components/home/PortfolioHome.tsx", "components/home/SitePanels.tsx", "components/home/CareerPanel.tsx"]) {
    assert.match(read(file), /href=\{techCv\.src\}/, file);
  }
});

test("every project card has its problem, solution and architecture", () => {
  for (const project of projects) {
    for (const text of Object.values(project.brief)) assert.ok(text.length > 0, project.id);
  }
});
