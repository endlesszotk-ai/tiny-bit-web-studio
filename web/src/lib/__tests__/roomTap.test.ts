import assert from "node:assert/strict";
import test from "node:test";
import {
  findGalleryTarget,
  GALLERY_COLS,
  GALLERY_EXIT,
  GALLERY_FRAMES,
  GALLERY_GAME,
  GALLERY_HOST,
  GALLERY_ROWS,
  GALLERY_SPAWN,
  isAtExit,
  isGalleryTileSolid,
} from "../../town/galleryMap.ts";
import {
  findInteriorTarget,
  INTERIOR_COLS,
  INTERIOR_ENTRY,
  INTERIOR_EXIT,
  INTERIOR_ROWS,
  INTERIORS,
  isAtInteriorExit,
  isInteriorSolid,
  type InteriorId,
} from "../../town/interiors.ts";
import { roomTap, type RoomTapSpec } from "../../town/roomTap.ts";

function interiorSpec(id: InteriorId): RoomTapSpec {
  const room = INTERIORS[id];
  return {
    host: room.host,
    isSolid: (x, y) => isInteriorSolid(room, x, y),
    findTarget: (hero) => findInteriorTarget(room, hero),
    isAtExit: isAtInteriorExit,
    cols: INTERIOR_COLS,
    rows: INTERIOR_ROWS,
  };
}

const gallerySpec: RoomTapSpec = {
  host: GALLERY_HOST,
  isSolid: isGalleryTileSolid,
  findTarget: (hero) => findGalleryTarget(hero),
  isAtExit,
  cols: GALLERY_COLS,
  rows: GALLERY_ROWS,
};

test("roomTap: every real interior handles host, each look item, game, exit, floor, and empty wall", () => {
  for (const id of Object.keys(INTERIORS) as InteriorId[]) {
    const room = INTERIORS[id];
    const spec = interiorSpec(id);

    // Host.
    const hostRes = roomTap(spec, INTERIOR_ENTRY, room.host);
    assert.ok(hostRes, `${id}: host reachable`);
    assert.equal(hostRes.act, "use", `${id}: host acts`);
    const hostEnd = hostRes.path.length ? hostRes.path[hostRes.path.length - 1] : INTERIOR_ENTRY;
    assert.equal(spec.findTarget({ x: hostEnd.x, y: hostEnd.y, facing: hostRes.facing })?.kind, "host", `${id}: faces host`);

    // Each look item (pick a tile not within 1 of host so non-host filter allows it).
    for (const p of room.props.filter((x) => x.look)) {
      const itemTiles = Array.from({ length: p.w }, (_, dx) => ({ x: p.x + dx, y: p.y }));
      const itemTile =
        itemTiles.find((t) => Math.max(Math.abs(t.x - room.host.x), Math.abs(t.y - room.host.y)) > 1) ?? itemTiles[0];
      const itemRes = roomTap(spec, INTERIOR_ENTRY, itemTile);
      assert.ok(itemRes, `${id}: item ${p.kind} reachable`);
      assert.equal(itemRes.act, "use", `${id}: item ${p.kind} acts`);
      const end = itemRes.path.length ? itemRes.path[itemRes.path.length - 1] : INTERIOR_ENTRY;
      assert.equal(spec.findTarget({ x: end.x, y: end.y, facing: itemRes.facing })?.kind, "item", `${id}: faces ${p.kind}`);
    }

    // Mini-game (pick a tile not within 1 of host so non-host filter allows it).
    if (room.game) {
      const gameTiles = Array.from({ length: room.game.w }, (_, dx) => ({ x: room.game!.x + dx, y: room.game!.y }));
      const gameTile =
        gameTiles.find((t) => Math.max(Math.abs(t.x - room.host.x), Math.abs(t.y - room.host.y)) > 1) ?? gameTiles[0];
      const gameRes = roomTap(spec, INTERIOR_ENTRY, gameTile);
      assert.ok(gameRes, `${id}: game reachable`);
      assert.equal(gameRes.act, "use", `${id}: game acts`);
      const end = gameRes.path.length ? gameRes.path[gameRes.path.length - 1] : INTERIOR_ENTRY;
      assert.equal(spec.findTarget({ x: end.x, y: end.y, facing: gameRes.facing })?.kind, "game", `${id}: faces game`);
    }

    // Exit.
    const exitRes = roomTap(spec, INTERIOR_ENTRY, INTERIOR_EXIT);
    assert.ok(exitRes, `${id}: exit reachable`);
    assert.equal(exitRes.act, "exit", `${id}: exit triggers exit`);

    // Plain floor (entry tile itself -> empty path, no act).
    const floorRes = roomTap(spec, INTERIOR_ENTRY, INTERIOR_ENTRY);
    assert.deepEqual(floorRes, { path: [], facing: "down", act: null });

    // Empty north wall (no prop at x=6, y=2).
    const wallRes = roomTap(spec, INTERIOR_ENTRY, { x: 6, y: 2 });
    assert.ok(wallRes, `${id}: empty wall falls back to nearest free tile`);
    assert.equal(wallRes.act, null, `${id}: empty wall does not act`);
  }
});

test("roomTap: gallery handles host, frames, darkroom game, exit, floor, and empty wall", () => {
  // Host.
  const hostRes = roomTap(gallerySpec, GALLERY_SPAWN, GALLERY_HOST);
  assert.ok(hostRes);
  assert.equal(hostRes.act, "use");
  const hostEnd = hostRes.path.length ? hostRes.path[hostRes.path.length - 1] : GALLERY_SPAWN;
  assert.equal(gallerySpec.findTarget({ x: hostEnd.x, y: hostEnd.y, facing: hostRes.facing })?.kind, "host");

  // Frame on partition (row 9 -> fallback tile below row 10 -> stands on row 11).
  const partFrame = GALLERY_FRAMES[0];
  const fRes = roomTap(gallerySpec, GALLERY_SPAWN, { x: partFrame.x, y: partFrame.y });
  assert.ok(fRes);
  assert.equal(fRes.act, "use");
  const fEnd = fRes.path.length ? fRes.path[fRes.path.length - 1] : GALLERY_SPAWN;
  assert.equal(gallerySpec.findTarget({ x: fEnd.x, y: fEnd.y, facing: fRes.facing })?.kind, "frame");

  // Darkroom game.
  const gameRes = roomTap(gallerySpec, GALLERY_SPAWN, GALLERY_GAME);
  assert.ok(gameRes);
  assert.equal(gameRes.act, "use");
  const gEnd = gameRes.path.length ? gameRes.path[gameRes.path.length - 1] : GALLERY_SPAWN;
  assert.equal(gallerySpec.findTarget({ x: gEnd.x, y: gEnd.y, facing: gameRes.facing })?.kind, "game");

  // Exit.
  const exitRes = roomTap(gallerySpec, GALLERY_SPAWN, GALLERY_EXIT);
  assert.ok(exitRes);
  assert.equal(exitRes.act, "exit");

  // Plain floor.
  assert.deepEqual(roomTap(gallerySpec, GALLERY_SPAWN, GALLERY_SPAWN), { path: [], facing: "down", act: null });

  // Empty wall (far corner top-left has nothing).
  const wallRes = roomTap(gallerySpec, GALLERY_SPAWN, { x: 0, y: 2 });
  assert.ok(wallRes);
  assert.equal(wallRes.act, null);
});
