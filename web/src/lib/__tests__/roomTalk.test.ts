import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { pickRoomLine, roomChoices, roomSpeaker, roomTalkText, type RoomTalkConfig } from "../../town/roomTalk.ts";

const plain: RoomTalkConfig = { name: "host", intro: ["one", "two"] };
const full: RoomTalkConfig = { ...plain, lines: ["a", "b", "c"], openLabel: "open it" };
const ids = (...args: Parameters<typeof roomChoices>) => roomChoices(...args).map((c) => c.id);

test("an intro page before the last only moves on", () => {
  assert.deepEqual(roomChoices(plain, { kind: "intro", page: 0 }), [{ id: "next", label: "ถัดไป" }]);
  assert.deepEqual(ids(full, { kind: "intro", page: 0 }), ["next"]);
});

test("the last intro page closes, and offers the window after close", () => {
  assert.deepEqual(roomChoices(plain, { kind: "intro", page: 1 }), [{ id: "close", label: "ปิด" }]);
  assert.deepEqual(roomChoices(full, { kind: "intro", page: 1 }), [
    { id: "close", label: "ปิด" },
    { id: "open", label: "open it" },
  ]);
});

test("a line offers the window, another line and close", () => {
  assert.deepEqual(roomChoices(full, { kind: "line", index: 0 }), [
    { id: "open", label: "open it" },
    { id: "more", label: "คุยต่อ" },
    { id: "close", label: "ปิด" },
  ]);
  assert.deepEqual(ids({ ...plain, lines: ["a", "b"] }, { kind: "line", index: 1 }), ["more", "close"]);
  assert.deepEqual(ids({ ...plain, lines: ["a"], openLabel: "open it" }, { kind: "line", index: 0 }), ["open", "close"]);
  assert.deepEqual(ids({ ...plain, lines: ["a"] }, { kind: "line", index: 0 }), ["close"]);
});

test("a room with a mini-game offers it after the window", () => {
  const room: RoomTalkConfig = { ...full, playLabel: "play it" };
  assert.deepEqual(ids(room, { kind: "intro", page: 0 }), ["next"]);
  assert.deepEqual(ids(room, { kind: "intro", page: 1 }), ["close", "open", "play"]);
  assert.deepEqual(ids(room, { kind: "line", index: 0 }), ["open", "play", "more", "close"]);
  assert.equal(roomChoices(room, { kind: "line", index: 0 })[1].label, "play it");
  assert.ok(!ids(full, { kind: "intro", page: 1 }).includes("play"));
  assert.ok(!ids(full, { kind: "line", index: 0 }).includes("play"));
});

test("a greeting puts close first, so mashing A does not reopen the window", () => {
  const greeting = { kind: "line", index: 0, greeting: true } as const;
  assert.deepEqual(ids({ ...full, playLabel: "play it" }, greeting), ["close", "open", "play", "more"]);
  assert.deepEqual(ids(full, greeting), ["close", "open", "more"]);
  assert.deepEqual(ids({ ...plain, lines: ["a", "b"], playLabel: "play it" }, greeting), ["close", "play", "more"]);
  assert.deepEqual(ids({ ...plain, lines: ["a"] }, greeting), ["close"]);
  assert.equal(roomTalkText(full, greeting), "a");
});

test("the text is the intro page or the line", () => {
  assert.equal(roomTalkText(full, { kind: "intro", page: 1 }), "two");
  assert.equal(roomTalkText(full, { kind: "line", index: 2 }), "c");
});

test("a thing looked at shows its own name and line, with only close", () => {
  const room: RoomTalkConfig = { ...full, items: { globe: { name: "a globe", text: "it turns" } } };
  const item = { kind: "item", id: "globe" } as const;
  assert.deepEqual(roomChoices(room, item), [{ id: "close", label: "ปิด" }]);
  assert.equal(roomTalkText(room, item), "it turns");
  assert.equal(roomSpeaker(room, item), "a globe");
  assert.equal(roomSpeaker(room, { kind: "intro", page: 0 }), "host");
  assert.equal(roomSpeaker(room, { kind: "line", index: 0 }), "host");
});

test("pickRoomLine stays in range and never repeats the last line", () => {
  for (const count of [2, 3, 5]) {
    for (const last of [null, ...Array.from({ length: count }, (_, i) => i)]) {
      for (const value of [0, 0.25, 0.5, 0.75, 0.999999]) {
        const index = pickRoomLine(count, last, () => value);
        assert.ok(Number.isInteger(index) && index >= 0 && index < count, `${count} ${last} ${value}`);
        assert.notEqual(index, last);
      }
    }
  }
  assert.equal(pickRoomLine(1, 0, () => 0.9), 0);
});

test("a room ignores a key a window has already handled", () => {
  const scene = readFileSync(new URL("../../components/town/RoomScene.tsx", import.meta.url), "utf8");
  assert.match(scene, /const onDown = \(e: KeyboardEvent\) => \{[^{}]*?if \(e\.defaultPrevented\) return;/);
});
