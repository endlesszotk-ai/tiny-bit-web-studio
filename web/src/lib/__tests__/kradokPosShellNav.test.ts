/**
 * Kradok POS demo: the real app's test `components/pos/shell/shell-nav.test.ts` (Line-direct-order @ 3aad793), run against the
 * copied code in demos/kradok-pos. Only the import paths differ.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildShellNav,
  firstShellScreen,
  posAvailabilityFromStatus,
  readPosEntry,
  sectionOfScreen,
  shellScreens,
  splitBottomBar,
  type PosAvailability,
  type ShellSectionId,
} from "../../demos/kradok-pos/components/pos/shell/shell-nav.ts";
import { permissionsForRole, type StaffRole } from "../../demos/kradok-pos/lib/staff-auth/permissions.ts";

const state = (posOn: boolean | PosAvailability): PosAvailability => (posOn === true ? "on" : posOn === false ? "off" : posOn);
const sections = (role: StaffRole, posOn: boolean | PosAvailability) => buildShellNav(permissionsForRole(role), state(posOn)).map((s) => s.id);
const screens = (role: StaffRole, posOn: boolean | PosAvailability) => shellScreens(buildShellNav(permissionsForRole(role), state(posOn))).map((i) => i.id);
const POS_SECTIONS: ShellSectionId[] = ["sale", "openBills", "receipts", "shift"];

describe("buildShellNav: sections per role with the POS on", () => {
  it("OWNER sees all ten sections in plan order", () => {
    assert.deepEqual(sections("OWNER", true), ["sale", "delivery", "members", "openBills", "receipts", "stock", "shift", "catalog", "reports", "settings"]);
    assert.deepEqual(screens("OWNER", true).sort(), [
      "audit", "banner", "dayClose", "delivery", "fees", "hours", "members", "menu", "notify", "orders", "payments", "posChannels", "posOpenBills", "posQueue", "posReceipts", "posSell", "posShift", "posShifts", "privacy", "promos", "refunds", "reports", "staff", "stock", "stockCogs",
    ]);
  });

  it("MANAGER has no refunds, staff, LINE-alert or privacy screens", () => {
    const t = screens("MANAGER", true);
    for (const id of ["refunds", "staff", "notify", "privacy"] as const) assert.ok(!t.includes(id), id);
    for (const id of ["payments", "menu", "reports", "stock", "posShifts", "posChannels", "banner"] as const) assert.ok(t.includes(id), id);
  });

  it("STAFF gets selling, delivery (orders + fee requests), open bills, receipts and the current shift, nothing more", () => {
    assert.deepEqual(sections("STAFF", true), ["sale", "delivery", "openBills", "receipts", "shift"]);
    assert.deepEqual(screens("STAFF", true), ["posSell", "posQueue", "orders", "fees", "posOpenBills", "posReceipts", "posShift"]);
    const shift = buildShellNav(permissionsForRole("STAFF"), "on").find((s) => s.id === "shift");
    assert.deepEqual(shift?.items.map((i) => i.id), ["posShift"]);
  });

  it("the cost of goods screen appears once, under stock", () => {
    const nav = buildShellNav(permissionsForRole("OWNER"), "on");
    assert.equal(shellScreens(nav).filter((i) => i.id === "stockCogs").length, 1);
    assert.equal(sectionOfScreen(nav, "stockCogs"), "stock");
    assert.equal(sectionOfScreen(nav, "dayClose"), "reports");
  });

  it("POS sections open screens inside the shell (S3): selling + queue, open bills, receipts, current shift", () => {
    const nav = buildShellNav(permissionsForRole("OWNER"), "on");
    const items = Object.fromEntries(nav.filter((s) => POS_SECTIONS.includes(s.id)).map((s) => [s.id, s.items.map((i) => i.id)]));
    assert.deepEqual(items, { sale: ["posSell", "posQueue"], openBills: ["posOpenBills"], receipts: ["posReceipts"], shift: ["posShift", "posShifts"] });
    assert.ok(nav.every((s) => !s.pending));
  });
});

describe("buildShellNav: POS off (LINE-only package A), owner_only for others, or unknown", () => {
  for (const role of ["OWNER", "MANAGER", "STAFF"] as const) {
    it(`${role}: no POS section, no shift history, no platform channels`, () => {
      const ids = sections(role, false);
      for (const id of POS_SECTIONS) assert.ok(!ids.includes(id), id);
      const t = screens(role, false);
      assert.ok(!t.includes("posShifts") && !t.includes("posChannels"));
      assert.ok(ids.includes("delivery"));
    });
  }

  it("OWNER keeps every online-order and back-office screen with the POS off", () => {
    assert.deepEqual(sections("OWNER", false), ["delivery", "members", "stock", "catalog", "reports", "settings"]);
    assert.deepEqual(screens("OWNER", false).slice(0, 4), ["orders", "payments", "fees", "refunds"]);
  });

  it("STAFF with the POS off sees only delivery", () => {
    assert.deepEqual(sections("STAFF", false), ["delivery"]);
  });

  it("a session without use_pos never gets POS sections, even with the module on", () => {
    const ids = buildShellNav(["view_orders"], "on").map((s) => s.id);
    assert.deepEqual(ids, ["delivery"]);
  });

  it("a session with no permissions has no sections and no home screen", () => {
    assert.deepEqual(buildShellNav([], "on"), []);
    assert.equal(firstShellScreen([]), undefined);
  });
});

describe("buildShellNav: while the POS check is pending", () => {
  it("keeps the POS sections in place as pending placeholders, so the menu does not reshuffle", () => {
    for (const role of ["OWNER", "MANAGER", "STAFF"] as const) {
      const nav = buildShellNav(permissionsForRole(role), "checking");
      assert.deepEqual(nav.map((s) => s.id), sections(role, true), role);
      assert.deepEqual(nav.filter((s) => s.pending).map((s) => s.id), POS_SECTIONS, role);
    }
  });

  it("pending sections cannot be opened; every other screen can, and platform channels wait for the answer", () => {
    const t = screens("OWNER", "checking");
    for (const id of ["posSell", "posQueue", "posOpenBills", "posReceipts", "posShift", "posShifts", "posChannels"] as const) assert.ok(!t.includes(id), id);
    assert.deepEqual(t.slice(0, 4), ["orders", "payments", "fees", "refunds"]);
    assert.equal(sectionOfScreen(buildShellNav(permissionsForRole("OWNER"), "checking"), "posSell"), undefined);
    assert.equal(firstShellScreen(buildShellNav(permissionsForRole("OWNER"), "checking")), "orders");
  });

  it("unknown (server error, offline, timeout) hides the POS sections like off", () => {
    for (const role of ["OWNER", "STAFF"] as const) assert.deepEqual(sections(role, "unknown"), sections(role, false));
  });

  it("without use_pos nothing is pending", () => {
    assert.ok(buildShellNav(["view_orders"], "checking").every((s) => !s.pending));
  });
});

describe("posAvailabilityFromStatus", () => {
  it("200 = on, 404/403 = off, anything else (500, offline = 0) = unknown", () => {
    assert.equal(posAvailabilityFromStatus({ ok: true }), "on");
    assert.equal(posAvailabilityFromStatus({ ok: false, status: 404 }), "off");
    assert.equal(posAvailabilityFromStatus({ ok: false, status: 403 }), "off");
    assert.equal(posAvailabilityFromStatus({ ok: false, status: 500 }), "unknown");
    assert.equal(posAvailabilityFromStatus({ ok: false, status: 0 }), "unknown");
  });
});

describe("home screen, owners of screens, bottom bar", () => {
  it("the first screen is selling with the POS on and orders with it off", () => {
    for (const role of ["OWNER", "MANAGER", "STAFF"] as const) {
      assert.equal(firstShellScreen(buildShellNav(permissionsForRole(role), "on")), "posSell");
      assert.equal(firstShellScreen(buildShellNav(permissionsForRole(role), "off")), "orders");
    }
  });

  it("finds the section that owns a screen and falls back to undefined", () => {
    const nav = buildShellNav(permissionsForRole("MANAGER"), "on");
    assert.equal(sectionOfScreen(nav, "hours"), "settings");
    assert.equal(sectionOfScreen(nav, "promos"), "catalog");
    assert.equal(sectionOfScreen(nav, "posShifts"), "shift");
    assert.equal(sectionOfScreen(nav, "staff"), undefined);
  });

  it("phone bar shows the first four sections and puts the rest under More", () => {
    const { bar, more } = splitBottomBar(buildShellNav(permissionsForRole("OWNER"), "on"));
    assert.deepEqual(bar.map((s) => s.id), ["sale", "delivery", "members", "openBills"]);
    assert.equal(more.length, 6);
    const staff = splitBottomBar(buildShellNav(permissionsForRole("STAFF"), "off"));
    assert.deepEqual(staff.bar.map((s) => s.id), ["delivery"]);
    assert.deepEqual(staff.more, []);
  });
});

describe("readPosEntry", () => {
  it("maps the old /pos links (S2) to shell screens", () => {
    assert.deepEqual(readPosEntry(""), { screen: null, filter: null });
    assert.deepEqual(readPosEntry("?view=queue"), { screen: "posQueue", filter: null });
    assert.deepEqual(readPosEntry("?view=queue&filter=ACTIVE"), { screen: "posQueue", filter: "ACTIVE" });
    assert.deepEqual(readPosEntry("?view=queue&filter=AWAITING_PAYMENT"), { screen: "posOpenBills", filter: "AWAITING_PAYMENT" });
    assert.deepEqual(readPosEntry("?view=queue&filter=COMPLETED"), { screen: "posReceipts", filter: "COMPLETED" });
    assert.deepEqual(readPosEntry("?view=queue&filter=CANCELLED"), { screen: "posReceipts", filter: "CANCELLED" });
    assert.deepEqual(readPosEntry("?sheet=shift"), { screen: "posShift", filter: null });
    assert.deepEqual(readPosEntry("?view=other&sheet=x"), { screen: null, filter: null });
  });

  it("ignores filters the lists do not offer", () => {
    assert.deepEqual(readPosEntry("?view=queue&filter=PREPARING"), { screen: "posQueue", filter: null });
    assert.deepEqual(readPosEntry("?view=queue&filter=nonsense"), { screen: "posQueue", filter: null });
    assert.deepEqual(readPosEntry("?filter=COMPLETED"), { screen: null, filter: null });
  });
});
