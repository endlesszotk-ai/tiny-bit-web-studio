import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  LANTERN_POSTER,
  POSTER_SAFE,
  paintWanted,
  silhouette,
  type PosterCtx,
  type WantedWords,
} from "../../town/lanternPoster.ts";

function fakePosterCtx() {
  const calls: { text: string; font: string; x: number; y: number }[] = [];
  let currentFont = "";
  const parseSize = (font: string) => {
    const m = font.match(/(\d+(?:\.\d+)?)px/);
    return m ? Number(m[1]) : 16;
  };
  const ctx: PosterCtx = {
    imageSmoothingEnabled: true,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 0,
    textAlign: "left",
    textBaseline: "alphabetic",
    get font() {
      return currentFont;
    },
    set font(v: string) {
      currentFont = v;
    },
    drawImage() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {},
    createRadialGradient() {
      return { addColorStop() {} };
    },
    measureText(text: string) {
      return { width: text.length * parseSize(currentFont) * 0.6 };
    },
    fillText(text: string, x: number, y: number) {
      calls.push({ text, font: currentFont, x, y });
    },
  };
  return { ctx, calls, parseSize };
}

test("paintWanted draws all 12 strings inside safe zone and shrinks long names to fit 390px", () => {
  const { ctx, calls, parseSize } = fakePosterCtx();
  const longName = "นักเดินทางผู้จุดโคมสว่าง";
  const words: WantedWords = {
    heading: "ประกาศจับ",
    caseName: "คดีคืนโคม",
    story: "หายตัวไปพร้อมความมืดทั้งเมือง",
    name: longName,
    nick: "ฉายา จอมย่องคืนโคมที่ยาวมากๆเลย",
    partnerName: "แมวฮู้ดเขียวชื่อยาวมากๆเหมือนกัน",
    partnerNick: "ฉายา เก้าชีวิต",
    charge: "ข้อหา ทำเมืองสว่างจนไม่มีใครยอมนอน",
    bounty: "รางวัลนำจับ ปลา 3 ตัว",
    fee: "(จ๋ายขอหักค่ากาแฟ)",
    address: "example.com",
    credit: "Tiny Bit Web Studio",
  };
  const pic = {} as CanvasImageSource;
  paintWanted(ctx, { hero: pic, partner: pic }, words, {
    body: "BodyFont",
    heading: "HeadingFont",
    pixel: "PixelFont",
  });

  const expected = [
    words.heading,
    words.caseName,
    words.story,
    words.name,
    words.nick,
    words.partnerName,
    words.partnerNick,
    words.charge,
    words.bounty,
    words.fee,
    words.address,
    words.credit,
  ];
  assert.deepEqual(
    calls.map((c) => c.text),
    expected,
  );

  const safeBottom = LANTERN_POSTER.h - POSTER_SAFE.bottom;
  for (const call of calls) {
    assert.ok(
      call.y >= POSTER_SAFE.top && call.y <= safeBottom,
      `text "${call.text}" baseline ${call.y} outside safe zone ${POSTER_SAFE.top}..${safeBottom}`,
    );
  }

  const heroNameCall = calls[3];
  const heroNameSize = parseSize(heroNameCall.font);
  assert.ok(heroNameSize < 42, `expected long hero name to shrink below 42px, got ${heroNameSize}`);
  const heroNameWidth = longName.length * heroNameSize * 0.6;
  assert.ok(heroNameWidth <= 390, `long hero name width ${heroNameWidth} exceeded 390`);
  assert.equal(ctx.imageSmoothingEnabled, false);
});

test("silhouette turns opaque pixels dark, keeps #9ee04e eyes and transparent pixels", () => {
  const data = new Uint8ClampedArray([
    // transparent
    0x11, 0x22, 0x33, 0,
    // opaque non-eye
    0xff, 0xaa, 0x55, 255,
    // opaque green eye #9ee04e
    0x9e, 0xe0, 0x4e, 255,
  ]);
  silhouette({ data, width: 3, height: 1 });
  assert.deepEqual([...data], [
    0x11, 0x22, 0x33, 0,
    0x2a, 0x20, 0x2c, 255,
    0x9e, 0xe0, 0x4e, 255,
  ]);
});

test("robots.ts, sitemap.ts, and layout.tsx use SITE_URL with no hardcoded vercel.app", () => {
  for (const rel of ["src/app/robots.ts", "src/app/sitemap.ts", "src/app/layout.tsx"]) {
    const src = readFileSync(resolve(process.cwd(), rel), "utf8");
    assert.ok(!src.includes("vercel.app"), `${rel} still contains vercel.app`);
    assert.ok(src.includes("SITE_URL"), `${rel} does not reference SITE_URL`);
  }
});
