import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isTopModal, nextTabTarget } from "../focusTrap.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("nextTabTarget: empty container focuses container", () => {
  assert.deepEqual(nextTabTarget([], null, false), { action: "container" });
  assert.deepEqual(nextTabTarget([], null, true), { action: "container" });
});

test("nextTabTarget: active element outside container (null, body, or foreign) lands inside", () => {
  const items = ["a", "b", "c"];
  assert.deepEqual(nextTabTarget(items, null, false), { action: "focus", target: "a" });
  assert.deepEqual(nextTabTarget(items, null, true), { action: "focus", target: "c" });
  assert.deepEqual(nextTabTarget(items, "outside", false), { action: "focus", target: "a" });
  assert.deepEqual(nextTabTarget(items, "outside", true), { action: "focus", target: "c" });
});

test("nextTabTarget: wraps at both ends and lets middle elements advance natively", () => {
  const items = ["first", "middle", "last"];
  assert.deepEqual(nextTabTarget(items, "first", true), { action: "focus", target: "last" });
  assert.deepEqual(nextTabTarget(items, "last", false), { action: "focus", target: "first" });
  assert.deepEqual(nextTabTarget(items, "first", false), { action: "native" });
  assert.deepEqual(nextTabTarget(items, "middle", false), { action: "native" });
  assert.deepEqual(nextTabTarget(items, "middle", true), { action: "native" });
  assert.deepEqual(nextTabTarget(items, "last", true), { action: "native" });
});

test("nextTabTarget: single focusable element wraps to itself at both ends", () => {
  assert.deepEqual(nextTabTarget(["only"], "only", false), { action: "focus", target: "only" });
  assert.deepEqual(nextTabTarget(["only"], "only", true), { action: "focus", target: "only" });
});

test("isTopModal: returns false when container itself or an ancestor is hidden", () => {
  const prevDoc = globalThis.document;
  const fakeDoc = {
    querySelectorAll: () => [],
  };
  Object.defineProperty(globalThis, "document", { value: fakeDoc, configurable: true });
  try {
    const makeEl = (opts: { hidden?: boolean; hiddenAncestor?: boolean; ariaHidden?: string }) => ({
      hidden: Boolean(opts.hidden),
      closest: (selector: string) => (selector === "[hidden]" && opts.hiddenAncestor ? {} : null),
      getAttribute: (name: string) => (name === "aria-hidden" ? (opts.ariaHidden ?? null) : null),
    });
    const callIsTopModal = (el: ReturnType<typeof makeEl>): boolean =>
      Reflect.apply(isTopModal, undefined, [el]);

    assert.equal(callIsTopModal(makeEl({})), true);
    assert.equal(callIsTopModal(makeEl({ hidden: true })), false);
    assert.equal(callIsTopModal(makeEl({ hiddenAncestor: true })), false);
    assert.equal(callIsTopModal(makeEl({ ariaHidden: "true" })), false);
  } finally {
    if (prevDoc === undefined) {
      delete (globalThis as { document?: Document }).document;
    } else {
      Object.defineProperty(globalThis, "document", { value: prevDoc, configurable: true });
    }
  }
});

test("isTopModal handles hidden overlays and open dialogs; ModalShell listens on window for Escape", () => {
  const prevDoc = globalThis.document;
  const makeEl = (opts: { hidden?: boolean; contains?: (other: unknown) => boolean }) => ({
    hidden: Boolean(opts.hidden),
    closest: () => null,
    getAttribute: () => null,
    contains: opts.contains ?? (() => false),
  });
  const baseModal = makeEl({});
  const hiddenTop = makeEl({ hidden: true });
  const openDialog = makeEl({});
  let dialogs: unknown[] = [];
  let modals: unknown[] = [baseModal, hiddenTop];
  const fakeDoc = {
    querySelectorAll: (sel: string) => {
      if (sel === "dialog[open]") return dialogs;
      if (sel === '[aria-modal="true"]') return modals;
      return [];
    },
  };
  Object.defineProperty(globalThis, "document", { value: fakeDoc, configurable: true });
  try {
    const check = (el: ReturnType<typeof makeEl>): boolean => Reflect.apply(isTopModal, undefined, [el]);
    assert.equal(check(baseModal), true);
    modals = [baseModal, makeEl({})];
    assert.equal(check(baseModal), false);
    modals = [baseModal];
    dialogs = [openDialog];
    assert.equal(check(baseModal), false);
  } finally {
    if (prevDoc === undefined) {
      delete (globalThis as { document?: Document }).document;
    } else {
      Object.defineProperty(globalThis, "document", { value: prevDoc, configurable: true });
    }
  }
  const shell = read("../../components/ModalShell.tsx");
  assert.match(shell, /window\.addEventListener\("keydown", handleKeyDown\)/);
  assert.match(shell, /event\.key === "Escape"/);
  assert.doesNotMatch(shell, /onKeyDown=\{[^}]*stopPropagation/);
});

test("internal <Link> elements disable prefetch to avoid unused CSS preload warnings", () => {
  const files = [
    "../../components/home/SitePanels.tsx",
    "../../components/KradokPosDemoLaunch.tsx",
    "../../components/LineOrderingDemoLaunch.tsx",
    "../../components/LineQoaDemoLaunch.tsx",
    "../../app/work/lineqoa/page.tsx",
    "../../app/work/DemoBackLink.tsx",
    "../../app/work/kradok-pos/page.tsx",
    "../../app/work/line-ordering/page.tsx",
    "../../app/work/line-ordering/app/TownReturnBar.tsx",
  ];
  for (const file of files) {
    const src = read(file);
    const links = src.match(/<Link\b[^>]*>/g) ?? [];
    assert.ok(links.length > 0, `expected at least one <Link> in ${file}`);
    for (const tag of links) {
      assert.ok(tag.includes("prefetch={false}"), `missing prefetch={false} in ${file}: ${tag}`);
    }
  }
});

test("ModalShell uses focusTrap, checks isTopModal, and depends only on [isOpen]", () => {
  const src = read("../../components/ModalShell.tsx");
  assert.ok(src.includes("trapTabKey(event, panel)"));
  assert.ok(src.includes("isTopModal(panel)"));
  assert.ok(src.includes("captureFocus()"));
  assert.ok(src.includes("restoreFocus("));
  assert.ok(src.includes("useLayoutEffect("));
  assert.match(src, /\}, \[isOpen\]\);/);
  assert.ok(!src.includes("}, [isOpen, onClose]);"));
});

test("town overlays without ModalShell use trapTabKey", () => {
  for (const file of [
    "../../components/town/RewardReveal.tsx",
    "../../components/town/Festival.tsx",
    "../../components/town/TownLoading.tsx",
    "../../components/town/TownScene.tsx",
  ]) {
    const src = read(file);
    assert.ok(src.includes("trapTabKey("), `expected trapTabKey in ${file}`);
    assert.ok(src.includes("isTopModal("), `expected isTopModal in ${file}`);
  }
});

test("live regions are always mounted with role=status and aria-live=polite", () => {
  const guild = read("../../components/GuildQuestBoard.tsx");
  assert.match(guild, /role="status" aria-live="polite"/);
  assert.doesNotMatch(guild, /\{copyState === "copied" && <p/);

  const brief = read("../../components/PortfolioModals.tsx");
  assert.match(brief, /role="status"\s+aria-live="polite"/);
  assert.doesNotMatch(brief, /\{copyStatus === "copied" && \(\s*<p/);

  const scene = read("../../components/town/TownScene.tsx");
  assert.match(scene, /<div className=\{styles\.toast\} role="status" aria-live="polite" data-empty=/);
  assert.doesNotMatch(scene, /\{toast && \(\s*<div className=\{styles\.toast\}/);
  assert.match(scene, /<div className=\{styles\.readyNote\} data-empty=/);

  const home = read("../../components/home/PortfolioHome.tsx");
  assert.match(home, /<div className="sr-only" role="status" aria-live="polite" aria-atomic="true">/);
  assert.ok(home.includes("bookCopy.title") && home.includes("bookCopy.count("));

  const css = read("../../components/town/TownScene.module.css");
  assert.deepEqual([...css.matchAll(/z-index:\s*(\d+)/g)].map((m) => m[1]), ["2"]);
});
