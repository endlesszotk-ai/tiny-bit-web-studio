import assert from "node:assert/strict";
import test from "node:test";
import { buildQuestBrief, resolveFastworkCta } from "../cta.ts";

test("resolveFastworkCta disables missing, invalid, or generic homepage fallback URLs", () => {
  assert.equal(resolveFastworkCta(undefined).enabled, false);
  assert.equal(resolveFastworkCta("").enabled, false);
  assert.equal(resolveFastworkCta("https://fastwork.co/").enabled, false);
  assert.equal(resolveFastworkCta("https://www.fastwork.co").enabled, false);
  assert.equal(resolveFastworkCta("javascript:alert(1)").enabled, false);

  const valid = resolveFastworkCta("https://fastwork.co/user/jaiwebstudio");
  assert.equal(valid.enabled, true);
  assert.equal(valid.href, "https://fastwork.co/user/jaiwebstudio");
});

test("buildQuestBrief includes selected scope, add-ons, and the quoted estimate label", () => {
  const brief = buildQuestBrief({
    scope: "Side Quest · One-page Website",
    addOns: ["ระบบสมาชิก / Login"],
    estimate: "ต้องประเมินเพิ่มเติม",
  });
  assert.match(brief, /Side Quest/);
  assert.match(brief, /ระบบสมาชิก/);
  assert.match(brief, /ต้องประเมินเพิ่มเติม/);
});

test("LINE Direct Ordering names its real use at the Owner's own shop (Owner 2026-12-17), nothing more", async () => {
  const { projects } = await import("../../data/portfolio.ts");
  const line = projects.find((p) => p.id === "line-ordering");
  assert.equal(line?.realUse, "ใช้งานจริงที่ร้านมัทฉะของผมเอง Kradok Matcha รับออเดอร์จากลูกค้าจริงแทนการใช้แอปเดลิเวอรี่");
  assert.ok(!line?.whatWasBuilt.some((item) => item.includes("ไม่ระบุชื่อร้าน")));
  // No usage numbers in the claim.
  assert.doesNotMatch(line?.realUse ?? "", /\d/);
});

test("Kradok POS names its real use at the Owner's own shop (Owner 2026-12-17), nothing more", async () => {
  const { projects } = await import("../../data/portfolio.ts");
  const pos = projects.find((p) => p.id === "kradok-pos");
  assert.equal(pos?.realUse, "ใช้งานจริงที่ร้านมัทฉะของผมเอง Kradok Matcha");
  assert.ok(!pos?.whatWasBuilt.some((item) => item.includes("ไม่ระบุชื่อร้าน")));
  assert.doesNotMatch(pos?.realUse ?? "", /\d/);
});
