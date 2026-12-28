import test from "node:test";
import assert from "node:assert/strict";
import type { TownArt } from "../../town/townArt.ts";
import { GALLERY_GAME } from "../../town/galleryMap.ts";
import { drawDarkroomDoor } from "../../town/games/darkroom/prop.ts";
import { INTERIORS, TAROT_ROOM, interiorsWithGames, type InteriorProp } from "../../town/interiors.ts";
import { PIXEL_PALETTE, PIXEL_SPRITES, drawCounter, drawInteriorProp, drawTableOrders } from "../../town/interiorProps.ts";

const T = 16;
/** Pack sprite sizes, px. */
const SIZES = {
  barrel: [14, 18],
  bench: [30, 16],
  chair_right: [16, 24],
  crate: [16, 18],
  table_round: [32, 26],
} as const;

/** Only the size of an image is read by the fake context. */
function fakeImage(width: number, height: number) {
  const size: Partial<HTMLImageElement> = { width, height };
  return size as HTMLImageElement;
}

const art: TownArt = {
  img: Object.fromEntries(Object.entries(SIZES).map(([key, [width, height]]) => [key, fakeImage(width, height)])),
  winter: {},
  steam: {},
};

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  image: boolean;
}

/** Records every rect and image in world px, following translate and scale. */
function recorder() {
  const boxes: Box[] = [];
  let t = { sx: 1, sy: 1, dx: 0, dy: 0 };
  const stack: (typeof t)[] = [];
  const record = (x: number, y: number, w: number, h: number, image: boolean) => {
    const xs = [t.dx + t.sx * x, t.dx + t.sx * (x + w)];
    const ys = [t.dy + t.sy * y, t.dy + t.sy * (y + h)];
    boxes.push({ x: Math.min(...xs), y: Math.min(...ys), w: Math.abs(xs[1] - xs[0]), h: Math.abs(ys[1] - ys[0]), image });
  };
  const fake: Partial<CanvasRenderingContext2D> = {
    fillStyle: "",
    globalAlpha: 1,
    fillRect: (x: number, y: number, w: number, h: number) => record(x, y, w, h, false),
    drawImage: (im: CanvasImageSource, x: number, y: number) => {
      const { width, height } = im as HTMLImageElement;
      record(x, y, width, height, true);
    },
    save: () => void stack.push({ ...t }),
    restore: () => void (t = stack.pop() ?? t),
    translate: (x: number, y: number) => void (t = { ...t, dx: t.dx + t.sx * x, dy: t.dy + t.sy * y }),
    scale: (x: number, y: number) => void (t = { ...t, sx: t.sx * x, sy: t.sy * y }),
  };
  return { ctx: fake as CanvasRenderingContext2D, boxes };
}

function check(boxes: readonly Box[], r: { x: number; y: number; w: number }, label: string) {
  assert.ok(boxes.length >= 8 || boxes.some((b) => b.image), `${label} draws too little`);
  const base = (r.y + 1) * T;
  for (const b of boxes) {
    const at = `${label}: ${JSON.stringify(b)}`;
    assert.ok([b.x, b.y, b.w, b.h].every(Number.isInteger), `${at} is not on whole pixels`);
    assert.ok(b.x >= r.x * T - 4 && b.x + b.w <= (r.x + r.w) * T + 4, `${at} is too wide`);
    assert.ok(b.y >= base - 48 && b.y + b.h <= base + 8, `${at} is out of its height`);
  }
}

// Every room with its mini-game in place, so objects of games still to come are checked too.
const ROOMS = [...Object.values(interiorsWithGames(() => true)), TAROT_ROOM];
const allProps: InteriorProp[] = ROOMS.flatMap((room) => [...room.props]);

test("interior art: every prop draws on whole pixels inside its tiles", () => {
  for (const prop of allProps) {
    for (const [clock, reduced] of [[0, true], [0.2, false], [0.4, false]] as const) {
      const { ctx, boxes } = recorder();
      drawInteriorProp(ctx, art, prop, clock, reduced);
      check(boxes, prop, `${prop.kind} at ${prop.x},${prop.y}`);
    }
  }
});

test("interior art: every counter stays within its tiles", () => {
  for (const room of [...ROOMS, ...Object.values(INTERIORS)]) {
    const { ctx, boxes } = recorder();
    drawCounter(ctx, room);
    check(boxes, room.counter, `${room.id} counter`);
  }
});

test("interior art: the library's order book and the darkroom's door stay on their tiles", () => {
  for (const [clock, reduced] of [[0, true], [0.2, false], [0.9, false], [4, false]] as const) {
    const sheet = recorder();
    const library = ROOMS.find((r) => r.id === "library");
    assert.ok(library?.game);
    drawTableOrders(sheet.ctx, library, clock, reduced);
    check(sheet.boxes, library.game, "order book");
    const door = recorder();
    drawDarkroomDoor(door.ctx, GALLERY_GAME.x * T, (GALLERY_GAME.y + 1) * T, clock, reduced);
    check(door.boxes, { ...GALLERY_GAME, w: 1 }, "darkroom door");
  }
  const closed = recorder();
  drawTableOrders(closed.ctx, interiorsWithGames(() => false).library, 0, true);
  assert.equal(closed.boxes.length, 0);
});

test("interior art: sprite rows are even and use palette characters", () => {
  for (const [name, rows] of Object.entries(PIXEL_SPRITES)) {
    for (const row of rows) {
      assert.equal(row.length, rows[0].length, `${name} has uneven rows`);
      for (const c of row) assert.ok(c === "." || c in PIXEL_PALETTE, `${name} uses "${c}"`);
    }
  }
});
