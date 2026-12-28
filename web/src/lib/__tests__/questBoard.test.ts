import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { AA_LARGE, contrastRatio } from "../contrast.ts";
import { questScopeGroupName } from "../questBoard.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const SCOPES = ["one-page", "business-site", "custom-system"] as const;
type Scope = (typeof SCOPES)[number];

type Radio = { board: string; value: Scope; name: string; checked: boolean };
type Board = { id: string; scope: Scope; radios: Radio[] };

/** Two boards on one page, each with its own state, as PortfolioHome mounts them. */
function page(nameFor: (boardId: string) => string): { boards: Board[]; all: Radio[] } {
  const boards: Board[] = ["list", "window"].map((id) => ({
    id,
    scope: "one-page" as Scope,
    radios: SCOPES.map((value) => ({ board: id, value, name: nameFor(id), checked: false })),
  }));
  const all = boards.flatMap((board) => board.radios);
  // Mount order: each board renders its default selection.
  for (const board of boards) applyProps(all, board.radios.find((r) => r.value === board.scope)!, board);
  return { boards, all };
}

/** Browser rule: checking a radio unchecks every other radio with the same name in the document (no form). */
function check(all: Radio[], radio: Radio) {
  for (const other of all) if (other !== radio && other.name === radio.name) other.checked = false;
  radio.checked = true;
}

function applyProps(all: Radio[], radio: Radio, board: Board) {
  if (board.scope === radio.value) check(all, radio);
  else radio.checked = false;
}

/**
 * A click on a controlled radio: the browser checks it, the board's state
 * changes, then React restores the controlled value of the clicked radio and of
 * every radio sharing its name (React DOM's restoreControlledState).
 */
function click(boards: Board[], all: Radio[], radio: Radio) {
  check(all, radio);
  const owner = boards.find((b) => b.id === radio.board)!;
  owner.scope = radio.value;
  applyProps(all, radio, owner);
  for (const other of all) {
    if (other === radio || other.name !== radio.name) continue;
    applyProps(all, other, boards.find((b) => b.id === other.board)!);
  }
}

const checkedValue = (board: Board) => board.radios.find((r) => r.checked)?.value;

test("one fixed group name across both boards clears the visitor's pick (the bug)", () => {
  const { boards, all } = page(() => "quest-scope");
  const win = boards[1];
  click(boards, all, win.radios.find((r) => r.value === "custom-system")!);
  assert.equal(win.scope, "custom-system");
  assert.notEqual(checkedValue(win), "custom-system");
});

test("each board's radio group keeps the checked circle on its own selection", () => {
  const { boards, all } = page((id) => questScopeGroupName(`:r${id}:`));
  const [list, win] = boards;
  assert.equal(checkedValue(list), "one-page");
  assert.equal(checkedValue(win), "one-page");

  click(boards, all, win.radios.find((r) => r.value === "custom-system")!);
  assert.equal(checkedValue(win), "custom-system");
  assert.equal(checkedValue(list), "one-page");

  click(boards, all, list.radios.find((r) => r.value === "business-site")!);
  assert.equal(checkedValue(list), "business-site");
  assert.equal(checkedValue(win), "custom-system");
});

test("questScopeGroupName gives different instances different names", () => {
  assert.notEqual(questScopeGroupName(":r1:"), questScopeGroupName(":r2:"));
});

test("GuildQuestBoard names its radio group per instance; the page mounts it twice", () => {
  const board = read("components/GuildQuestBoard.tsx");
  assert.match(board, /questScopeGroupName\(useId\(\)\)/);
  assert.match(board, /name=\{scopeGroup\}/);
  assert.doesNotMatch(board, /name="quest-scope"/);
  assert.match(board, /checked=\{scope === id\}/);
  assert.match(board, /checked=\{selected\.includes\(item\.id\)\}/);
  const home = read("components/home/PortfolioHome.tsx");
  assert.equal(home.match(/<GuildQuestBoard\b/g)?.length, 2);
});

test("the checked control colour (accent) reads at 3:1 or more on the light surfaces", () => {
  const theme = read("app/pixel-theme.css");
  const v = (name: string) => theme.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, "i"))![1];
  const css = read("components/GuildQuestBoard.module.css");
  assert.match(css, /\.option input \{[^}]*accent-color: var\(--accent\)/);
  for (const bg of ["--surface", "--surface-subtle"]) {
    assert.ok(contrastRatio(v("--accent"), v(bg)) >= AA_LARGE, `accent on ${bg}`);
  }
});
