"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

import { AdminSheet } from "@/demos/kradok-pos/components/admin/AdminSheet";
import { Field, inputClass, primaryButton, secondaryButton } from "@/demos/kradok-pos/components/admin/admin-form-ui";
import { formatBaht, parseBahtInput } from "@/demos/line-ordering/lib/format";
import { fetchPosCashLog, recordPosCashMovement, recordPosExpense, voidPosCashMovement, voidPosExpense } from "@/demos/kradok-pos/lib/pos/client";
import { EXPENSE_CATEGORY_LABEL } from "@/demos/kradok-pos/lib/pos/labels";
import { describePosFailure } from "@/demos/kradok-pos/lib/pos/labels";
import { EXPENSE_CATEGORIES, type ExpenseCategory, type PosCashLog } from "@/demos/kradok-pos/lib/pos/types";

type Mode = "CASH_IN" | "CASH_OUT" | "EXPENSE";
const MODE_LABEL: Record<Mode, string> = { CASH_IN: "เงินเข้าลิ้นชัก", CASH_OUT: "เงินออกจากลิ้นชัก", EXPENSE: "ค่าใช้จ่ายร้าน" };

const time = (iso: string) => new Date(iso).toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });

/**
 * Cash put into / taken out of the drawer during the open shift, and shop expenses. Every
 * amount is checked by the database (the drawer cannot go below zero); the list below is what
 * it returned. Only OWNER/MANAGER can cancel an entry, with a reason.
 */
export function PosCashSheet(props: { open: boolean; shiftId: string; role: "OWNER" | "MANAGER" | "STAFF"; onClose: () => void; onChanged: () => void }) {
  const { open, shiftId, role, onClose, onChanged } = props;
  const [mode, setMode] = useState<Mode>("CASH_IN");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("INGREDIENTS");
  const [fromDrawer, setFromDrawer] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<PosCashLog | null>(null);
  const [voidId, setVoidId] = useState<{ id: string; type: Mode } | null>(null);
  const [voidReason, setVoidReason] = useState("");
  // One key per distinct entry: a retry of the same entry (slow network, double tap) is recorded once.
  const keyRef = useRef<{ sig: string; key: string } | null>(null);
  const canVoid = role === "OWNER" || role === "MANAGER";

  const load = useCallback(async () => {
    const result = await fetchPosCashLog(shiftId);
    if (result.ok) setLog(result.value);
    else setError(describePosFailure(result));
  }, [shiftId]);

  useEffect(() => {
    // DEMO CHANGE: the real eslint-disable comment for react-hooks/set-state-in-effect is left out (rule not in this repo's config). Load when the sheet opens.
    if (open) void load();
  }, [open, load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const satang = parseBahtInput(amount);
    if (satang === null || satang <= 0) return setError("กรอกจำนวนเงินเป็นตัวเลข เช่น 200 หรือ 200.50");
    if (mode !== "EXPENSE" && !reason.trim()) return setError("กรุณาใส่เหตุผล");
    const sig = JSON.stringify([mode, satang, reason.trim(), category, fromDrawer, shiftId]);
    if (!keyRef.current || keyRef.current.sig !== sig) keyRef.current = { sig, key: crypto.randomUUID() };
    const key = keyRef.current.key;
    setBusy(true);
    setError(null);
    const result =
      mode === "EXPENSE"
        ? await recordPosExpense(
            {
              category,
              amount_satang: satang,
              paid_from: fromDrawer ? "DRAWER" : "OUTSIDE",
              ...(fromDrawer ? { shift_id: shiftId } : {}),
              ...(reason.trim() ? { note: reason.trim() } : {}),
            },
            key,
          )
        : await recordPosCashMovement(shiftId, mode, satang, reason.trim(), key);
    setBusy(false);
    if (!result.ok) return setError(describePosFailure(result));
    keyRef.current = null;
    setAmount("");
    setReason("");
    await load();
    onChanged();
  }

  async function submitVoid(e: React.FormEvent) {
    e.preventDefault();
    if (!voidId || !voidReason.trim()) return;
    setBusy(true);
    setError(null);
    const result = voidId.type === "EXPENSE" ? await voidPosExpense(voidId.id, voidReason.trim()) : await voidPosCashMovement(voidId.id, voidReason.trim());
    setBusy(false);
    if (!result.ok) return setError(describePosFailure(result));
    setVoidId(null);
    setVoidReason("");
    await load();
    onChanged();
  }

  return (
    <AdminSheet open={open} title="เงินเข้า-ออก / ค่าใช้จ่าย" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-base">
          เงินสดที่ควรมีในลิ้นชักตอนนี้ <strong>{log ? formatBaht(log.drawer_cash_satang) : "…"}</strong>
        </p>
        <div role="tablist" aria-label="ประเภทรายการ" className="flex flex-wrap gap-2">
          {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={`min-h-[52px] rounded-xl border px-4 text-base font-semibold ${mode === m ? "border-brand bg-brand text-white" : "border-border-strong bg-white"}`}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="space-y-3">
          <Field id="pos-cash-amount" label="จำนวนเงิน (บาท)">
            <input id="pos-cash-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} autoComplete="off" />
          </Field>
          {mode === "EXPENSE" ? (
            <>
              <Field id="pos-expense-category" label="หมวดค่าใช้จ่าย">
                <select id="pos-expense-category" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} className={inputClass}>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {EXPENSE_CATEGORY_LABEL[c]}
                    </option>
                  ))}
                </select>
              </Field>
              <label className="flex min-h-[52px] items-center gap-3 text-base">
                <input type="checkbox" checked={fromDrawer} onChange={(e) => setFromDrawer(e.target.checked)} className="h-6 w-6" />
                จ่ายจากเงินสดในลิ้นชัก (หักจากเงินที่ควรมีตอนปิดรอบการขาย)
              </label>
            </>
          ) : null}
          <Field id="pos-cash-reason" label={mode === "EXPENSE" ? "หมายเหตุ (ไม่บังคับ)" : "เหตุผล"}>
            <input id="pos-cash-reason" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} className={inputClass} autoComplete="off" />
          </Field>
          {error ? (
            <p role="alert" className="text-base text-danger-strong">
              {error}
            </p>
          ) : null}
          <button type="submit" disabled={busy || amount.trim() === ""} className={`${primaryButton} w-full`}>
            {busy ? "กำลังบันทึก…" : `บันทึก${MODE_LABEL[mode]}`}
          </button>
        </form>

        <h3 className="font-display text-base font-semibold">รายการของรอบการขายนี้</h3>
        {log && log.entries.length === 0 ? <p className="text-base text-muted-foreground">ยังไม่มีรายการ</p> : null}
        <ul className="divide-y divide-border-subtle">
          {(log?.entries ?? []).map((entry) => (
            <li key={entry.id} className="py-2 text-base">
              <div className="flex justify-between gap-3">
                <span className={entry.voided_at ? "text-muted-foreground line-through" : ""}>
                  {time(entry.created_at)} · {MODE_LABEL[entry.entry_type]}
                  {entry.entry_type === "EXPENSE" ? ` · ${EXPENSE_CATEGORY_LABEL[entry.label as ExpenseCategory] ?? entry.label}` : ` · ${entry.label}`}
                </span>
                <span className={entry.voided_at ? "text-muted-foreground line-through" : "font-semibold"}>
                  {entry.entry_type === "CASH_IN" ? "+" : "−"}
                  {formatBaht(entry.amount_satang)}
                </span>
              </div>
              {entry.note ? <p className="text-sm text-muted-foreground">{entry.note}</p> : null}
              {entry.voided_at ? <p className="text-sm text-danger-strong">ยกเลิกแล้ว: {entry.void_reason}</p> : null}
              {canVoid && !entry.voided_at ? (
                voidId?.id === entry.id ? (
                  <form onSubmit={submitVoid} className="mt-2 flex gap-2">
                    <input aria-label="เหตุผลที่ยกเลิก" value={voidReason} maxLength={200} onChange={(e) => setVoidReason(e.target.value)} className={inputClass} placeholder="เหตุผลที่ยกเลิก" />
                    <button type="submit" disabled={busy || !voidReason.trim()} className={primaryButton}>
                      ยกเลิกรายการ
                    </button>
                    <button type="button" onClick={() => setVoidId(null)} className={secondaryButton}>
                      ไม่
                    </button>
                  </form>
                ) : (
                  <button type="button" onClick={() => setVoidId({ id: entry.id, type: entry.entry_type })} className="mt-1 text-sm font-semibold text-danger-strong underline">
                    ยกเลิกรายการนี้
                  </button>
                )
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </AdminSheet>
  );
}
