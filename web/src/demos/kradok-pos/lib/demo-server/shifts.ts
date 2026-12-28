/**
 * The demo's stand-in for the real POS database functions of the sales round (shift), the drawer
 * cash in/out and the shop expenses. Everything is kept in memory for one page load. Each function
 * runs the real rules, in the real order, from the latest migration that defines it in
 * `endlesszotk-ai/Line-direct-order` @ 3aad793:
 *
 *   openShift          → `pos_open_shift` (20270130_pos_receipt_info_and_shift_counts.sql)
 *   closeShift         → `pos_close_shift` (20270135_pos_promptpay_reference_and_round_review.sql)
 *   totals, drawerCash → `pos_shift_totals`, `pos_drawer_cash` (20270132_pos_drawer_cash_and_expenses.sql)
 *   recordCashMovement → `pos_record_cash_movement` (20270133_audit_fixes_stock_and_pos.sql)
 *   recordExpense      → `pos_record_shop_expense` (20270133)
 *   voidCashMovement, voidExpense, cashLog → `pos_void_cash_movement`, `pos_void_shop_expense`,
 *                        `pos_cash_log` (20270132)
 *   currentShift       → `getCurrentShift` / `shiftFromRow` in `lib/pos/repository.ts`
 *   cashLogResponse    → `getCashLog` in `lib/pos/repository.ts`
 *
 * A failure throws `PosError` with the code the real `mapPosDatabaseError` gives the database
 * message (for example `pos_drawer_insufficient` → DRAWER_INSUFFICIENT).
 *
 * DEMO CHANGE: audit logs and the Owner's LINE alerts (POS_VARIANCE, POS_DRAWER_PAYOUT) are side
 * effects the demo does not keep. There is one signed-in actor, so the idempotency keys are not
 * stored per actor. The rows are kept as they are written, so "append-only" holds by itself.
 */
import type { StaffRole } from "../staff-auth/permissions.ts";
import {
  EXPENSE_CATEGORIES,
  PosError,
  type ExpenseCategory,
  type ExpensePaidFrom,
  type PosCashLog,
  type PosCloseShiftResult,
  type PosShift,
  type PosShiftTotals,
} from "../pos/types.ts";
import type { DemoOrder } from "./orders.ts";

type DemoShift = {
  id: string;
  shift_number: number;
  status: "OPEN" | "CLOSED";
  opened_at: string;
  opening_float_satang: number;
  closed_at: string | null;
  counted_cash_satang: number | null;
  expected_cash_satang: number | null;
  variance_satang: number | null;
  variance_note: string | null;
  /** Set when an OWNER/MANAGER closed with a variance (reviewed at once). */
  variance_approved_at: string | null;
  variance_reviewed: boolean;
  /** The figures stored on the round at close (`pos_shifts` columns); null while it is open. */
  closed_totals: PosShiftTotals | null;
};

type DemoCashMovement = {
  id: string;
  shift_id: string;
  kind: "CASH_IN" | "CASH_OUT";
  amount_satang: number;
  reason: string;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
  idempotency_key: string | null;
};

type DemoExpense = {
  id: string;
  expense_number: number;
  category: ExpenseCategory;
  amount_satang: number;
  paid_from: ExpensePaidFrom;
  shift_id: string | null;
  note: string | null;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
  idempotency_key: string | null;
};

/** Real limits: `p_opening_float_satang > 2000000` (pos_open_shift), entries and counts `> 1000000000`. */
const MAX_FLOAT_SATANG = 2_000_000;
const MAX_ENTRY_SATANG = 1_000_000_000;
const KEY = /^[A-Za-z0-9_-]{16,128}$/;

/** Real `nullif(btrim(coalesce(text, '')), '')`. */
const cleaned = (value: string | null | undefined): string | null => (value ?? "").trim() || null;

export type DemoShiftBookOptions = {
  role: StaffRole;
  /** Every counter order (the order book's list), read when totals are counted. */
  orders: () => DemoOrder[];
  now: () => Date;
  newId: () => string;
};

export function createDemoShiftBook(options: DemoShiftBookOptions) {
  const { role, now, newId } = options;
  const privileged = role === "OWNER" || role === "MANAGER";
  const shifts: DemoShift[] = [];
  const movements: DemoCashMovement[] = [];
  const expenses: DemoExpense[] = [];
  let lastShiftNumber = 0;
  let lastExpenseNumber = 0;

  const PAID = ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"];

  /** Real `pos_shift_totals`: the round's orders and payments, cash refunds paid from it, drawer entries. */
  function totals(shiftId: string): PosShiftTotals {
    const all = options.orders();
    const mine = all.filter((o) => o.shift_id === shiftId);
    const sales = (method: string) => mine.filter((o) => o.payment.method === method && PAID.includes(o.payment.status)).reduce((sum, o) => sum + o.payment.amount_satang, 0);
    // Cash refunds recorded against this round, whichever round the order was sold in.
    const cashRefunds = all
      .filter((o) => o.payment.method === "CASH")
      .flatMap((o) => o.refunds)
      .filter((r) => r.shift_id === shiftId)
      .reduce((sum, r) => sum + r.amount_satang, 0);
    const live = movements.filter((m) => m.shift_id === shiftId && m.voided_at === null);
    return {
      cash_sales_satang: sales("CASH"),
      cash_refunds_satang: cashRefunds,
      promptpay_sales_satang: sales("PROMPTPAY"),
      platform_sales_satang: sales("PLATFORM"),
      order_count: mine.filter((o) => o.status !== "CANCELLED").length,
      cancelled_order_count: mine.filter((o) => o.status === "CANCELLED").length,
      cash_in_satang: live.filter((m) => m.kind === "CASH_IN").reduce((sum, m) => sum + m.amount_satang, 0),
      cash_out_satang: live.filter((m) => m.kind === "CASH_OUT").reduce((sum, m) => sum + m.amount_satang, 0),
      drawer_expenses_satang: expenses
        .filter((e) => e.shift_id === shiftId && e.paid_from === "DRAWER" && e.voided_at === null)
        .reduce((sum, e) => sum + e.amount_satang, 0),
    };
  }

  /** Real expected-cash sum (`pos_drawer_cash`, and the same sum in `pos_close_shift` and `shiftFromRow`). */
  function expected(shift: DemoShift, t: PosShiftTotals): number {
    return shift.opening_float_satang + t.cash_sales_satang - t.cash_refunds_satang + t.cash_in_satang - t.cash_out_satang - t.drawer_expenses_satang;
  }

  /** Real `pos_drawer_cash`: the cash the drawer should hold right now. */
  function drawerCash(shiftId: string): number {
    const shift = shifts.find((s) => s.id === shiftId);
    return shift ? expected(shift, totals(shiftId)) : 0;
  }

  const findShift = (id: string) => shifts.find((s) => s.id === id);

  /** Real `shiftFromRow` (repository.ts): live totals while open, the stored ones once closed. */
  function toDto(shift: DemoShift): PosShift {
    const open = shift.status === "OPEN";
    const t = open ? totals(shift.id) : (shift.closed_totals as PosShiftTotals);
    return {
      id: shift.id,
      shift_number: shift.shift_number,
      status: shift.status,
      opened_at: shift.opened_at,
      opening_float_satang: shift.opening_float_satang,
      closed_at: shift.closed_at,
      counted_cash_satang: shift.counted_cash_satang,
      expected_cash_satang: shift.expected_cash_satang,
      variance_satang: shift.variance_satang,
      variance_note: shift.variance_note,
      needs_review: shift.status === "CLOSED" && (shift.variance_satang ?? 0) !== 0 && !shift.variance_reviewed,
      variance_reviewed_at: shift.variance_reviewed ? shift.variance_approved_at ?? shift.closed_at : null,
      totals: t,
      expected_cash_now_satang: open ? expected(shift, t) : null,
    };
  }

  /** Real `getCurrentShift`: the one OPEN round, or null. */
  function currentShift(): PosShift | null {
    const open = shifts.find((s) => s.status === "OPEN");
    return open ? toDto(open) : null;
  }

  function openShiftId(): string | null {
    return shifts.find((s) => s.status === "OPEN")?.id ?? null;
  }

  /** Real `pos_open_shift`. */
  function openShift(openingFloatSatang: number, at: Date = now()): { shift_id: string; shift_number: number } {
    if (!Number.isSafeInteger(openingFloatSatang) || openingFloatSatang < 0 || openingFloatSatang > MAX_FLOAT_SATANG) throw new PosError("INVALID");
    if (shifts.some((s) => s.status === "OPEN")) throw new PosError("SHIFT_OPEN");
    lastShiftNumber += 1;
    const shift: DemoShift = {
      id: newId(),
      shift_number: lastShiftNumber,
      status: "OPEN",
      opened_at: at.toISOString(),
      opening_float_satang: openingFloatSatang,
      closed_at: null,
      counted_cash_satang: null,
      expected_cash_satang: null,
      variance_satang: null,
      variance_note: null,
      variance_approved_at: null,
      variance_reviewed: false,
      closed_totals: null,
    };
    shifts.push(shift);
    return { shift_id: shift.id, shift_number: shift.shift_number };
  }

  /** Real `pos_close_shift` (20270135: any operator may close with a variance and a note). */
  function closeShift(shiftId: string, countedCashSatang: number, noteText: string | null): PosCloseShiftResult {
    const note = cleaned(noteText);
    if (!Number.isSafeInteger(countedCashSatang) || countedCashSatang < 0 || countedCashSatang > MAX_ENTRY_SATANG || (note !== null && note.length > 300)) {
      throw new PosError("INVALID");
    }
    const shift = findShift(shiftId);
    if (!shift) throw new PosError("NOT_FOUND");
    if (shift.status !== "OPEN") throw new PosError("SHIFT_CLOSED");
    if (options.orders().some((o) => o.shift_id === shift.id && o.status === "AWAITING_PAYMENT")) throw new PosError("UNPAID_ORDERS");

    const t = totals(shift.id);
    const expectedCash = expected(shift, t);
    const variance = countedCashSatang - expectedCash;
    if (variance !== 0 && note === null) throw new PosError("NOTE_REQUIRED");
    const reviewed = variance !== 0 && privileged;
    const at = now().toISOString();

    shift.status = "CLOSED";
    shift.closed_at = at;
    shift.counted_cash_satang = countedCashSatang;
    shift.expected_cash_satang = expectedCash;
    shift.variance_satang = variance;
    shift.variance_note = note;
    shift.variance_reviewed = reviewed;
    shift.variance_approved_at = reviewed ? at : null;
    shift.closed_totals = t;

    return {
      shift_id: shift.id,
      shift_number: shift.shift_number,
      expected_cash_satang: expectedCash,
      counted_cash_satang: countedCashSatang,
      variance_satang: variance,
      needs_review: variance !== 0 && !reviewed,
      totals: t,
    };
  }

  /** Real `pos_record_cash_movement`. */
  function recordCashMovement(shiftId: string, kind: "CASH_IN" | "CASH_OUT", amountSatang: number, reasonText: string, keyText: string | null): { id: string } {
    const reason = cleaned(reasonText);
    const key = cleaned(keyText);
    if (
      (kind !== "CASH_IN" && kind !== "CASH_OUT") || !Number.isSafeInteger(amountSatang) || amountSatang <= 0 || amountSatang > MAX_ENTRY_SATANG
      || reason === null || reason.length > 200 || (key !== null && !KEY.test(key))
    ) {
      throw new PosError("INVALID");
    }
    const shift = findShift(shiftId);
    if (!shift) throw new PosError("NOT_FOUND");
    // A repeat of the same key returns the first entry (checked before the round's state).
    if (key !== null) {
      const old = movements.find((m) => m.idempotency_key === key);
      if (old) {
        if (old.shift_id !== shift.id || old.kind !== kind || old.amount_satang !== amountSatang) throw new PosError("IDEMPOTENCY_CONFLICT");
        return { id: old.id };
      }
    }
    if (shift.status !== "OPEN") throw new PosError("SHIFT_CLOSED");
    if (kind === "CASH_OUT" && amountSatang > drawerCash(shift.id)) throw new PosError("DRAWER_INSUFFICIENT");
    const row: DemoCashMovement = { id: newId(), shift_id: shift.id, kind, amount_satang: amountSatang, reason, created_at: now().toISOString(), voided_at: null, void_reason: null, idempotency_key: key };
    movements.push(row);
    return { id: row.id };
  }

  /** Real `pos_record_shop_expense`. */
  function recordExpense(
    input: { shift_id: string | null; category: ExpenseCategory; amount_satang: number; paid_from: ExpensePaidFrom; note: string | null },
    keyText: string | null,
  ): { id: string } {
    const note = cleaned(input.note);
    const key = cleaned(keyText);
    if (
      !(EXPENSE_CATEGORIES as readonly string[]).includes(input.category) || (input.paid_from !== "DRAWER" && input.paid_from !== "OUTSIDE")
      || !Number.isSafeInteger(input.amount_satang) || input.amount_satang <= 0 || input.amount_satang > MAX_ENTRY_SATANG
      || (note !== null && note.length > 200)
      || (input.paid_from === "DRAWER" && input.shift_id === null) || (input.paid_from === "OUTSIDE" && input.shift_id !== null)
      || (key !== null && !KEY.test(key))
    ) {
      throw new PosError("INVALID");
    }
    if (key !== null) {
      const old = expenses.find((e) => e.idempotency_key === key);
      if (old) {
        if (old.category !== input.category || old.amount_satang !== input.amount_satang || old.paid_from !== input.paid_from) throw new PosError("IDEMPOTENCY_CONFLICT");
        return { id: old.id };
      }
    }
    if (input.paid_from === "DRAWER") {
      const shift = findShift(input.shift_id as string);
      if (!shift) throw new PosError("NOT_FOUND");
      if (shift.status !== "OPEN") throw new PosError("SHIFT_CLOSED");
      if (input.amount_satang > drawerCash(shift.id)) throw new PosError("DRAWER_INSUFFICIENT");
    }
    lastExpenseNumber += 1;
    const row: DemoExpense = {
      id: newId(),
      expense_number: lastExpenseNumber,
      category: input.category,
      amount_satang: input.amount_satang,
      paid_from: input.paid_from,
      shift_id: input.shift_id,
      note,
      created_at: now().toISOString(),
      voided_at: null,
      void_reason: null,
      idempotency_key: key,
    };
    expenses.push(row);
    return { id: row.id };
  }

  /** Real `pos_void_cash_movement`: OWNER/MANAGER, open round only. */
  function voidCashMovement(id: string, reasonText: string): void {
    if (!privileged) throw new PosError("FORBIDDEN");
    const reason = cleaned(reasonText);
    if (reason === null || reason.length > 200) throw new PosError("INVALID");
    const row = movements.find((m) => m.id === id);
    if (!row) throw new PosError("NOT_FOUND");
    const shift = findShift(row.shift_id) as DemoShift;
    if (row.voided_at !== null) throw new PosError("ALREADY_VOIDED");
    if (shift.status !== "OPEN") throw new PosError("SHIFT_CLOSED");
    // Cancelling cash put in must not leave the drawer short of cash already taken out.
    if (row.kind === "CASH_IN" && drawerCash(shift.id) - row.amount_satang < 0) throw new PosError("DRAWER_INSUFFICIENT");
    row.voided_at = now().toISOString();
    row.void_reason = reason;
  }

  /** Real `pos_void_shop_expense`: OWNER/MANAGER; a drawer expense of a closed round stays. */
  function voidExpense(id: string, reasonText: string): void {
    if (!privileged) throw new PosError("FORBIDDEN");
    const reason = cleaned(reasonText);
    if (reason === null || reason.length > 200) throw new PosError("INVALID");
    const row = expenses.find((e) => e.id === id);
    if (!row) throw new PosError("NOT_FOUND");
    if (row.voided_at !== null) throw new PosError("ALREADY_VOIDED");
    if (row.shift_id !== null && findShift(row.shift_id)?.status !== "OPEN") throw new PosError("SHIFT_CLOSED");
    row.voided_at = now().toISOString();
    row.void_reason = reason;
  }

  /**
   * Real `pos_cash_log` read through the real `getCashLog` (repository.ts): the round's cash in/out
   * and its expenses (paid from the drawer, so expenses paid outside it are not listed), oldest
   * first, cancelled ones included. As in the real repository, the drawer figure is read from the
   * first row, so an empty log reports 0.
   */
  function cashLog(shiftId: string): PosCashLog {
    if (!findShift(shiftId)) throw new PosError("NOT_FOUND");
    const rows = [
      ...movements.filter((m) => m.shift_id === shiftId).map((m) => ({ entry_type: m.kind, id: m.id, amount_satang: m.amount_satang, label: m.reason, note: null, created_at: m.created_at, voided_at: m.voided_at, void_reason: m.void_reason })),
      ...expenses.filter((e) => e.shift_id === shiftId).map((e) => ({ entry_type: "EXPENSE" as const, id: e.id, amount_satang: e.amount_satang, label: e.category as string, note: e.note, created_at: e.created_at, voided_at: e.voided_at, void_reason: e.void_reason })),
    ].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
    return { entries: rows, drawer_cash_satang: rows.length ? drawerCash(shiftId) : 0 };
  }

  return { currentShift, openShiftId, openShift, closeShift, recordCashMovement, recordExpense, voidCashMovement, voidExpense, cashLog, drawerCash, totals, shifts, movements, expenses };
}

export type DemoShiftBook = ReturnType<typeof createDemoShiftBook>;
