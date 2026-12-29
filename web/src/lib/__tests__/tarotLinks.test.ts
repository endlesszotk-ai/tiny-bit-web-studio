import assert from "node:assert/strict";
import test from "node:test";
import {
  TAROT_PORTFOLIO_HREF,
  TAROT_PORTFOLIO_LABEL,
  TAROT_QA_HREF,
  TAROT_QA_LABEL,
} from "../tarot/tarotLinks.ts";

test("tarot links expose the Owner-approved portfolio and QA labels and hrefs", () => {
  assert.equal(TAROT_PORTFOLIO_LABEL, "ดูพอร์ตผลงาน & QA ↗");
  assert.equal(TAROT_PORTFOLIO_HREF, "/?view=list#work");
  assert.equal(TAROT_QA_LABEL, "เบื้องหลังระบบ AI & QA ↗");
  assert.equal(TAROT_QA_HREF, "/?view=list#engineering-qa");
});
