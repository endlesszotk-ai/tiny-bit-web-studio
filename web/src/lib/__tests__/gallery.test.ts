import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { galleryAlbums, galleryHost } from "../../data/gallery.ts";
import {
  DOOR_OPEN_SECONDS,
  DOOR_WALK_SECONDS,
  GALLERY_COLS,
  GALLERY_DESK,
  GALLERY_FRAMES,
  GALLERY_HOST,
  GALLERY_PROPS,
  GALLERY_ROWS,
  GALLERY_SPAWN,
  IRIS_SECONDS,
  doorEntry,
  doorExit,
  findGalleryTarget,
  frameStandTile,
  irisRadius,
  isAtExit,
  isGalleryTileSolid,
  reachableInGallery,
} from "../../town/galleryMap.ts";

test("gallery map is 15 by 18 with 8 frames on walls", () => {
  assert.equal(GALLERY_COLS, 15);
  assert.equal(GALLERY_ROWS, 18);
  assert.equal(GALLERY_FRAMES.length, 8);
  GALLERY_FRAMES.forEach((f, i) => {
    assert.equal(f.index, i);
    assert.ok(isGalleryTileSolid(f.x, f.y), `frame ${i} left tile`);
    assert.ok(isGalleryTileSolid(f.x + 1, f.y), `frame ${i} right tile`);
  });
});

test("frames 1-4 hang on the partitions by the door, 5-8 on the north wall", () => {
  assert.deepEqual(
    GALLERY_FRAMES.map((f) => f.y),
    [9, 9, 9, 9, 1, 1, 1, 1],
  );
});

test("spawn is open and reaches every view spot, aisle, the exit and the desk", () => {
  assert.equal(isGalleryTileSolid(GALLERY_SPAWN.x, GALLERY_SPAWN.y), false);
  const reach = reachableInGallery(GALLERY_SPAWN);
  for (const f of GALLERY_FRAMES) {
    for (const t of frameStandTile(f)) assert.ok(reach.has(`${t.x},${t.y}`), `frame ${f.index} at ${t.x},${t.y}`);
  }
  for (const x of [1, 7, 13]) {
    for (const y of [8, 9, 10]) assert.ok(reach.has(`${x},${y}`), `aisle ${x},${y}`);
  }
  assert.ok(reach.has("7,17"));
  assert.ok(reach.has("8,14"));
});

test("props, desk, host and out of bounds are solid", () => {
  for (const p of GALLERY_PROPS) {
    for (let i = 0; i < p.w; i++) assert.ok(isGalleryTileSolid(p.x + i, p.y), `${p.kind} ${p.x + i},${p.y}`);
  }
  for (let i = 0; i < GALLERY_DESK.w; i++) assert.ok(isGalleryTileSolid(GALLERY_DESK.x + i, GALLERY_DESK.y));
  assert.ok(isGalleryTileSolid(GALLERY_HOST.x, GALLERY_HOST.y));
  assert.ok(isGalleryTileSolid(-1, 5));
  assert.ok(isGalleryTileSolid(7, GALLERY_ROWS));
});

test("a solid flower vase stands in each corner, and the only other props are benches", () => {
  const corners = [
    [1, 4],
    [13, 4],
    [1, 16],
    [13, 16],
  ];
  for (const [x, y] of corners) {
    assert.equal(GALLERY_PROPS.find((p) => p.x === x && p.y === y)?.kind, "vase", `corner ${x},${y}`);
    assert.ok(isGalleryTileSolid(x, y), `corner ${x},${y} solid`);
  }
  assert.equal(GALLERY_PROPS.filter((p) => p.kind !== "bench").length, corners.length);
});

test("findGalleryTarget sees frames only when facing up", () => {
  for (const f of GALLERY_FRAMES) {
    for (const t of frameStandTile(f)) {
      assert.deepEqual(findGalleryTarget({ ...t, facing: "up" }), { kind: "frame", index: f.index });
      assert.equal(findGalleryTarget({ ...t, facing: "down" }), null);
    }
  }
});

test("findGalleryTarget sees the host from beside it", () => {
  assert.deepEqual(findGalleryTarget({ x: 8, y: 13, facing: "right" }), { kind: "host" });
});

test("isAtExit only in the doorway", () => {
  assert.equal(isAtExit(GALLERY_SPAWN), false);
  assert.equal(isAtExit({ x: 7, y: 16.7 }), true);
});

test("irisRadius runs between full and zero, one way", () => {
  assert.equal(irisRadius(0, true, 200), 200);
  assert.equal(irisRadius(IRIS_SECONDS, true, 200), 0);
  assert.equal(irisRadius(0, false, 200), 0);
  assert.equal(irisRadius(IRIS_SECONDS, false, 200), 200);
  assert.equal(irisRadius(IRIS_SECONDS * 3, false, 200), 200);
  for (let i = 1; i <= 40; i++) {
    const t = (i / 40) * IRIS_SECONDS;
    const before = ((i - 1) / 40) * IRIS_SECONDS;
    assert.ok(irisRadius(t, true, 200) <= irisRadius(before, true, 200));
    assert.ok(irisRadius(t, false, 200) >= irisRadius(before, false, 200));
  }
});

test("doorEntry opens, walks in, then closes the iris", () => {
  assert.deepEqual(doorEntry(0), { open: 0, walk: 0, alpha: 1, iris: null, done: false });
  const end = doorEntry(DOOR_OPEN_SECONDS + DOOR_WALK_SECONDS + IRIS_SECONDS + 0.01);
  assert.equal(end.open, 1);
  assert.equal(end.walk, 1);
  assert.equal(end.alpha, 0);
  assert.equal(end.done, true);
});

test("doorExit opens the iris, walks out, then shuts the door", () => {
  assert.deepEqual(doorExit(0), { open: 1, walk: 1, alpha: 0, iris: 0, done: false });
  const end = doorExit(IRIS_SECONDS * 0.6 + DOOR_WALK_SECONDS + DOOR_OPEN_SECONDS + 0.01);
  assert.deepEqual(end, { open: 0, walk: 0, alpha: 1, iris: null, done: true });
});

test("one album per frame, with unique ids", () => {
  assert.equal(galleryAlbums.length, GALLERY_FRAMES.length);
  assert.equal(new Set(galleryAlbums.map((a) => a.id)).size, galleryAlbums.length);
});

test("Jai Analog Shooter hosts the gallery with the Owner-approved lines", () => {
  assert.equal(galleryHost.name, "จ๋าย Analog Shooter");
  assert.deepEqual(galleryHost.pages, [
    "สวัสดีครับ จ๋ายคนเดิม เพิ่มเติมคือสูท ส่วนกาแฟ... ขอถือไว้ก่อนนะครับ",
    "ทุกภาพผมถ่ายเองด้วยกล้องฟิล์ม กดแล้วลบไม่ได้ เลยต้องตั้งใจทุกใบครับ",
    "เดินไปหน้ากรอบรูปแล้วกด A ได้เลย กรอบหนึ่งมีหลายภาพ ส่วนผมขอจิบกาแฟรอตรงนี้ครับ",
  ]);
});

test("every gallery photo has alt text, a /gallery/ file and a size", () => {
  for (const photo of galleryAlbums.flatMap((a) => a.photos)) {
    assert.ok(photo.alt.trim(), photo.src);
    assert.ok(photo.src.startsWith("/gallery/"), photo.src);
    assert.ok(photo.width > 0 && photo.height > 0, photo.src);
  }
});

test("every gallery file exists and carries no EXIF or XMP (camera, date, GPS)", { skip: existsSync(new URL("../../../public/gallery", import.meta.url)) ? false : "private files are not in the showcase copy" }, () => {
  for (const album of galleryAlbums) {
    for (const src of [album.thumb ?? "", ...album.photos.map((p) => p.src)]) {
      const file = readFileSync(new URL(`../../../public${src}`, import.meta.url));
      assert.equal(file.toString("latin1", 8, 12), "WEBP", src);
      // The extended header's flag byte: 0x08 is EXIF, 0x04 is XMP.
      if (file.toString("latin1", 12, 16) === "VP8X") assert.equal(file[20] & 0x0c, 0, src);
    }
  }
});

const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the town's gallery door comes before the section branch and freezes the town", () => {
  const scene = source("components/town/TownScene.tsx");
  const door = scene.indexOf(
    "if ((b.id === GALLERY_BUILDING_ID || b.id === TAROT_ROOM_ID || isInteriorId(b.id)) && onEnterBuildingRef.current && artRef.current)",
  );
  assert.ok(door > 0);
  assert.ok(door < scene.indexOf("if (b.section && onOpenSectionRef.current)"));
  // The hero and the controls wait while the door animation runs; a restart drops it.
  assert.match(scene, /const heroHalt = [^;]*Boolean\(doorRef\.current\)/);
  assert.match(scene, /if \(doorRef\.current\) return;/);
  assert.match(scene, /doorRef\.current = null;\s*\/\/ Restart/);
  // The page is told once, and the way out is only played on a return to the town.
  assert.match(scene, /else if \(!door\.handed\) \{[\s\S]{0,200}door\.handed = true;\s*enterBuilding\(currentArt, door\.building\);/);
  assert.match(scene, /if \(!wasIndoorsRef\.current \|\| !active\) return;/);
});

test("frame covers wait for the decode and a blank one is drawn again (iPhone Safari)", () => {
  const scene = source("components/town/GalleryScene.tsx");
  assert.match(scene, /await image\.decode\(\)/);
  assert.match(scene, /getImageData\(11, 8, 1, 1\)\.data\[3\] > 0 \? c : null/);
  assert.doesNotMatch(scene, /image\.onload/);
});

test("the gallery has its own tune and the list view has none", () => {
  const scene = source("components/town/TownScene.tsx");
  assert.match(scene, /if \(inside === GALLERY_BUILDING_ID\) \{\s*townAudio\.setMusic\("gallery"\);\s*return;/);
  const home = source("components/home/PortfolioHome.tsx");
  assert.match(home, /active=\{view === "game" && !inside\}/);
  assert.match(home, /inside=\{view === "game" \? \(inside\?\.buildingId \?\? null\) : null\}/);
});

test("the list view has a gallery section only when there are photos", () => {
  const home = source("components/home/PortfolioHome.tsx");
  assert.match(home, /\{hasGalleryPhotos && \(\s*<section className="studio-hub-section" id="gallery"/);
});

test("gallery buttons are at least 44px tall", () => {
  for (const name of ["PhotoViewer", "RoomScene"]) {
    const css = readFileSync(new URL(`../../components/town/${name}.module.css`, import.meta.url), "utf8");
    const blocks = [...css.matchAll(/^\.(\w*[bB]utton)\s*\{([^}]*)\}/gm)];
    assert.ok(blocks.length > 0, `${name} declares a button class`);
    for (const [, className, body] of blocks) {
      const height = /min-height:\s*(\d+)px/.exec(body);
      assert.ok(height && Number(height[1]) >= 44, `${name} .${className}`);
    }
  }
});
