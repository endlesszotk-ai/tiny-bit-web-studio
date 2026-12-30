import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  kradokPosProofCaption,
  kradokPosProofImages,
  lineOrderingProofCaption,
  lineOrderingProofImages,
  lineOrderingProofNote,
} from "../../data/proof.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("lineOrderingProofCaption matches the approved Thai caption exactly", () => {
  assert.equal(
    lineOrderingProofCaption,
    "ภาพจากระบบที่ใช้งานจริง (ปิดบังข้อมูลส่วนบุคคลแล้ว)",
  );
});

test("kradokPosProofCaption matches the approved Thai caption exactly", () => {
  assert.equal(
    kradokPosProofCaption,
    "ภาพจากระบบช่วงทดลองใช้งาน (ปิดบังข้อมูลส่วนบุคคลแล้ว)",
  );
});

test("every configured proof image uses /images/proof/ and exists under web/public", (t) => {
  // The public showcase copy ships without the proof screenshots.
  if (!existsSync(new URL("../../../public/images/proof", import.meta.url))) {
    t.skip("web/public/images/proof not present");
    return;
  }
  for (const image of [...lineOrderingProofImages, ...kradokPosProofImages]) {
    assert.ok(
      image.src.startsWith("/images/proof/"),
      `proof image src must start with /images/proof/: ${image.src}`,
    );
    const fileUrl = new URL(`../../../public${image.src}`, import.meta.url);
    assert.ok(existsSync(fileUrl), `missing proof image file: web/public${image.src}`);
  }
});

test("ProofGallery returns null when images array is empty", () => {
  const source = read("components/ProofGallery.tsx");
  assert.match(source, /if\s*\(\s*images\.length\s*===\s*0\s*\)\s*\{\s*return\s+null;\s*\}/);
});

test("lineOrderingProofNote matches approved copy and is passed only by LINE Direct Ordering", () => {
  assert.equal(
    lineOrderingProofNote,
    "ภาพหน้าจอจากระบบจริงของร้าน Kradok Matcha (ปิดบังข้อมูลลูกค้าและ QR แล้ว) — แยกจากแท็บเดโมบนเว็บพอร์ตที่ใช้ข้อมูลตัวอย่างในเบราว์เซอร์",
  );
  const gallerySrc = read("components/ProofGallery.tsx");
  assert.match(gallerySrc, /note\?: string;/);
  assert.match(gallerySrc, /\{note && \(\s*<p className=\{styles\.note\}>/);
  const modalSrc = read("components/ProjectDetailModal.tsx");
  assert.equal((modalSrc.match(/note=\{lineOrderingProofNote\}/g) ?? []).length, 1);
});
