/**
 * POS shell navigation model (docs/POS_SHELL_PLAN.md §2.1, phases S2–S3): which
 * sections the sidebar (large screens) or bottom bar (phones) shows, and which
 * screens each section holds. It only decides what to show; every API still
 * re-checks the session, the permission and the POS module on the server.
 */

/** Screens rendered inside the shell (back-office content still lives in `components/admin/` until S5/S6 move it). */
export type ShellScreenId =
  | "posSell"
  | "posQueue"
  | "orders"
  | "payments"
  | "fees"
  | "refunds"
  | "members"
  | "posOpenBills"
  | "posReceipts"
  | "stock"
  | "stockCogs"
  | "posShift"
  | "posShifts"
  | "menu"
  | "promos"
  | "posChannels"
  | "reports"
  | "dayClose"
  | "audit"
  | "banner"
  | "hours"
  | "delivery"
  | "staff"
  | "notify"
  | "privacy";

export type ShellSectionId =
  | "sale"
  | "delivery"
  | "members"
  | "openBills"
  | "receipts"
  | "stock"
  | "shift"
  | "catalog"
  | "reports"
  | "settings";

export type ShellItem = { id: ShellScreenId; label: string };

/**
 * `pending` = a POS-only section drawn while `GET /api/pos/session` has not answered yet:
 * it keeps its place in the menu but cannot be opened, so the menu does not reshuffle and
 * every other section (and sign-out) stays usable during the check (review of #408).
 */
export type ShellSection = { id: ShellSectionId; label: string; shortLabel: string; items: ShellItem[]; pending?: boolean };

/**
 * Whether the POS module can be used by this person, from `GET /api/pos/session`:
 * `on` = 200; `off` = 404 (module off, or `owner_only` and not the OWNER) or 403;
 * `checking` = not answered yet; `unknown` = server error, no network or no answer in time.
 */
export type PosAvailability = "checking" | "on" | "off" | "unknown";

/**
 * Safest default (writer's choice, S2): only a confirmed `on` makes the POS
 * sections usable. After a server error, offline or a timeout they stay hidden
 * (the shell shows a notice with a retry) so a shop with the POS off never sees
 * POS screens whose APIs would answer 404. A 401 is handled by the caller (sign in again).
 */
export function posAvailabilityFromStatus(result: { ok: true } | { ok: false; status: number }): PosAvailability {
  if (result.ok) return "on";
  if (result.status === 404 || result.status === 403) return "off";
  return "unknown";
}

/** How long the shell waits for the POS check before treating it as unknown (retry notice). */
export const POS_CHECK_TIMEOUT_MS = 10_000;

/** Queue filters the order lists offer as chips. */
export type PosEntryFilter = "ACTIVE" | "AWAITING_PAYMENT" | "COMPLETED" | "CANCELLED" | "ALL";
const ENTRY_FILTERS: readonly PosEntryFilter[] = ["ACTIVE", "AWAITING_PAYMENT", "COMPLETED", "CANCELLED", "ALL"];

/**
 * Old `/pos` links (S2, kept so bookmarks and runbooks still work) mapped to a shell screen:
 * `?view=queue&filter=AWAITING_PAYMENT` → open bills, `?view=queue&filter=COMPLETED|CANCELLED`
 * → receipt history, other `?view=queue` → the order queue, `?sheet=shift` → the shift screen.
 * Anything else = no change. The caller clears the query after reading it.
 */
export function readPosEntry(search: string): { screen: ShellScreenId | null; filter: PosEntryFilter | null } {
  const params = new URLSearchParams(search);
  if (params.get("sheet") === "shift") return { screen: "posShift", filter: null };
  if (params.get("view") !== "queue") return { screen: null, filter: null };
  const raw = params.get("filter");
  const filter = ENTRY_FILTERS.find((f) => f === raw) ?? null;
  if (filter === "AWAITING_PAYMENT") return { screen: "posOpenBills", filter };
  if (filter === "COMPLETED" || filter === "CANCELLED") return { screen: "posReceipts", filter };
  return { screen: "posQueue", filter };
}

const has = (permissions: readonly string[], permission: string) => permissions.includes(permission);

const screen = (id: ShellScreenId, label: string): ShellItem => ({ id, label });
const when = (condition: boolean, item: ShellItem): ShellItem[] => (condition ? [item] : []);

/**
 * Sections in sidebar order (plan §2.1). Sections without any item are dropped.
 * POS-only items (selling, the queue, open bills, receipts, the shift, shift
 * history and platform channels) show only when the POS module answered 200 for
 * this person (`on`): with it off that is the LINE-only package. While the check
 * runs (`checking`) the POS-only sections are kept as `pending` placeholders and
 * platform channels stay hidden.
 */
export function buildShellNav(permissions: readonly string[], posState: PosAvailability): ShellSection[] {
  const canPos = has(permissions, "use_pos");
  const pending = canPos && posState === "checking";
  const pos = canPos && (posState === "on" || pending);
  const posOn = canPos && posState === "on";
  const sections: ShellSection[] = [
    {
      id: "sale",
      label: "สั่งและชำระเงิน",
      shortLabel: "ขาย",
      items: [...when(pos, screen("posSell", "หน้าขาย")), ...when(pos, screen("posQueue", "คิวออเดอร์"))],
    },
    {
      id: "delivery",
      label: "เดลิเวอรี",
      shortLabel: "เดลิเวอรี",
      items: [
        ...when(has(permissions, "view_orders"), screen("orders", "ออเดอร์")),
        ...when(has(permissions, "verify_payments"), screen("payments", "ตรวจสลิป")),
        ...when(has(permissions, "set_manual_delivery_fee"), screen("fees", "คำขอค่าส่ง")),
        ...when(has(permissions, "manage_refunds"), screen("refunds", "คืนเงิน")),
      ],
    },
    {
      id: "members",
      label: "บัตรสมาชิก",
      shortLabel: "สมาชิก",
      items: when(has(permissions, "manage_loyalty"), screen("members", "สมาชิกและแต้ม")),
    },
    {
      id: "openBills",
      label: "บิลที่เปิดอยู่",
      shortLabel: "บิลเปิด",
      items: when(pos, screen("posOpenBills", "บิลที่เปิดอยู่")),
    },
    {
      id: "receipts",
      label: "ประวัติใบเสร็จ",
      shortLabel: "ใบเสร็จ",
      items: when(pos, screen("posReceipts", "ประวัติใบเสร็จ")),
    },
    {
      id: "stock",
      label: "สินค้าคงคลัง",
      shortLabel: "สต็อก",
      // "ต้นทุนขาย" lives here only (not also under Reports).
      items: [
        ...when(has(permissions, "manage_stock"), screen("stock", "สต็อกและสูตร")),
        ...when(has(permissions, "manage_stock"), screen("stockCogs", "ต้นทุนขาย")),
      ],
    },
    {
      id: "shift",
      label: "รอบการขาย",
      shortLabel: "รอบขาย",
      items: [
        ...when(pos, screen("posShift", "รอบปัจจุบัน")),
        ...when(pos && has(permissions, "view_financial_reports"), screen("posShifts", "ประวัติรอบ")),
      ],
    },
    {
      id: "catalog",
      label: "เมนูและโปรโมชั่น",
      shortLabel: "เมนู",
      items: [
        ...when(has(permissions, "manage_catalog"), screen("menu", "เมนู")),
        ...when(has(permissions, "manage_promotions"), screen("promos", "โค้ดส่วนลด")),
        ...when(posOn && has(permissions, "manage_pos_channels"), screen("posChannels", "ช่องทางแพลตฟอร์ม")),
      ],
    },
    {
      id: "reports",
      label: "รายงาน",
      shortLabel: "รายงาน",
      items: [
        ...when(has(permissions, "view_financial_reports"), screen("reports", "รายงาน")),
        ...when(has(permissions, "view_financial_reports"), screen("dayClose", "สรุปปิดวัน")),
        ...when(has(permissions, "view_audit_logs"), screen("audit", "ประวัติการใช้งาน")),
      ],
    },
    {
      id: "settings",
      label: "ตั้งค่า",
      shortLabel: "ตั้งค่า",
      items: [
        ...when(has(permissions, "manage_store_settings"), screen("banner", "ข้อมูลร้าน")),
        ...when(has(permissions, "manage_store_settings"), screen("hours", "เวลาเปิด-ปิด")),
        ...when(has(permissions, "manage_store_settings"), screen("delivery", "การจัดส่ง")),
        ...when(has(permissions, "manage_staff"), screen("staff", "พนักงาน")),
        ...when(has(permissions, "manage_staff"), screen("notify", "แจ้งเตือน LINE")),
        ...when(has(permissions, "manage_staff"), screen("privacy", "ข้อมูลส่วนบุคคล")),
      ],
    },
  ];
  const POS_ONLY: readonly ShellSectionId[] = ["sale", "openBills", "receipts", "shift"];
  return sections.filter((s) => s.items.length > 0).map((s) => (pending && POS_ONLY.includes(s.id) ? { ...s, pending: true } : s));
}

/** Every screen the session can open, in sidebar order. */
export function shellScreens(sections: readonly ShellSection[]): ShellItem[] {
  return sections.filter((s) => !s.pending).flatMap((s) => s.items);
}

/** The section that owns a screen, or undefined when the session cannot see it. */
export function sectionOfScreen(sections: readonly ShellSection[], id: ShellScreenId): ShellSectionId | undefined {
  return sections.find((s) => !s.pending && s.items.some((i) => i.id === id))?.id;
}

/** First screen the session can open inside the shell (home screen of `/admin`). */
export function firstShellScreen(sections: readonly ShellSection[]): ShellScreenId | undefined {
  return shellScreens(sections)[0]?.id;
}

/**
 * Phone bottom bar: the first `slots` sections, then "More" (always present,
 * it holds the rest and sign-out).
 */
export function splitBottomBar(sections: readonly ShellSection[], slots = 4): { bar: ShellSection[]; more: ShellSection[] } {
  return { bar: sections.slice(0, slots), more: sections.slice(slots) };
}
