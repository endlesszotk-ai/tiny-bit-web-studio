import assert from "node:assert/strict";
import { test } from "node:test";
import { FISH } from "../../town/games/fishing/fish.ts";
import { CATS, CAT_GIFTS } from "../../town/games/fishing/keep.ts";
import {
  CAT_NAMES,
  FISH_BOOK_TEXT,
  FISH_NAMES,
  FISHING_UI,
  GIFT_NAMES,
  TIER_NAMES,
  feedLine,
  starsText,
} from "../../town/games/fishing/text.ts";

test("fishing window UI copy X18-X27 matches design doc word for word", () => {
  assert.equal(FISHING_UI.questChip(2), "ลุงแห้ว 2/3");
  assert.equal(FISHING_UI.bookChip(7), "สมุดปลา 7/12");
  assert.equal(FISHING_UI.newKind, "ชนิดใหม่!");
  assert.equal(FISHING_UI.biggest, "ตัวใหญ่สุดที่เคยได้");
  assert.equal(FISHING_UI.bucketFull, "ถังเต็มแล้ว เลือกตัวที่จะปล่อย");
  assert.equal(FISHING_UI.releaseThis, "ปล่อยตัวนี้");
  assert.equal(FISHING_UI.retry, "ลองใหม่");
  assert.equal(FISHING_UI.questReady, "ครบ 3 ตัวแล้ว ไปบอกลุงแห้วได้เลย");
  assert.equal(FISHING_UI.length(42), "ยาว 42 ซม.");
  assert.equal(FISHING_UI.title, "ตกปลา");
  assert.equal(FISHING_UI.stageLabel, "บ่อปลาในสวน ฮีโร่ถือคันเบ็ดอยู่ริมน้ำข้างลุงแห้ว");
});

test("fishing names cover all 12 species and all 4 tiers", () => {
  assert.equal(FISH.length, 12);
  assert.deepEqual(FISH_NAMES, {
    minnow: "ปลาซิว",
    barb: "ปลาตะเพียน",
    tilapia: "ปลานิล",
    perch: "ปลาหมอ",
    gourami: "ปลาสลิด",
    snakehead: "ปลาช่อน",
    featherback: "ปลากราย",
    catfish: "ปลาดุก",
    goldfish: "ปลาทอง",
    snowcarp: "ปลาคาร์ปหิมะ",
    moondragon: "ปลามังกรจันทร์",
    lanternfish: "ปลาโคม",
  });
  assert.deepEqual(TIER_NAMES, {
    1: "ทั่วไป",
    2: "ไม่บ่อย",
    3: "หายาก",
    4: "ตำนาน",
  });
  assert.equal(starsText(1), "★☆☆☆");
  assert.equal(starsText(2), "★★☆☆");
  assert.equal(starsText(3), "★★★☆");
  assert.equal(starsText(4), "★★★★");
});

test("gift names cover all 9 cat gifts and feedLine covers all 3 outcomes", () => {
  const allGifts = CATS.flatMap((cat) => CAT_GIFTS[cat]);
  assert.equal(allGifts.length, 9);
  assert.deepEqual(Object.keys(GIFT_NAMES).sort(), [...allGifts].sort());
  for (const id of allGifts) {
    assert.ok(GIFT_NAMES[id].length > 0, `empty name for ${id}`);
  }
  assert.deepEqual(CAT_NAMES, {
    ginger: "แมวส้ม",
    grey: "แมวเทา",
    tuxedo: "แมวขาวดำ",
  });
  assert.equal(FISH_BOOK_TEXT.title, "สมุดปลา");
  assert.equal(feedLine("ginger", 1, "twig"), "เมี้ยว~ แมวส้มคาบกิ่งไม้มาให้");
  assert.equal(feedLine("grey", 2, null), "เมี้ยว~ ชอบตัวนี้มาก");
  assert.equal(feedLine("tuxedo", 1, null), "เมี้ยว~");
});
