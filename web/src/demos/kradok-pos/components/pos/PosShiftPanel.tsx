"use client";

import React, { useState } from "react";

import { PosCashSheet } from "@/demos/kradok-pos/components/pos/PosCashSheet";
import { Field, inputClass, primaryButton, secondaryButton } from "@/demos/kradok-pos/components/admin/admin-form-ui";
import { formatBaht, parseBahtInput } from "@/demos/line-ordering/lib/format";
import { closePosShift, openPosShift } from "@/demos/kradok-pos/lib/pos/client";
import { describePosFailure } from "@/demos/kradok-pos/lib/pos/labels";
import { MAX_OPENING_FLOAT_SATANG, type PosCloseShiftResult, type PosShift } from "@/demos/kradok-pos/lib/pos/types";

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-1.5 text-base ${strong ? "font-semibold" : ""}`}>
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}

/**
 * "รอบการขาย → รอบปัจจุบัน" as a full screen in the staff shell (S3; was a sheet on `/pos`):
 * open the shop's one shift with the drawer float, record cash in/out and expenses, or count
 * the drawer and close it. Same API calls and messages as before.
 */
export function PosShiftPanel(props: { shift: PosShift | null; role: "OWNER" | "MANAGER" | "STAFF"; onChanged: () => void | boolean | Promise<void | boolean>; onBackToSale?: () => void }) {
  const { shift, role, onChanged, onBackToSale } = props;
  const [cashOpen, setCashOpen] = useState(false);
  const [float, setFloat] = useState("");
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState<PosCloseShiftResult | null>(null);

  function reset() {
    setError(null);
    setClosed(null);
    setFloat("");
    setCounted("");
    setNote("");
  }

  async function submitOpen(e: React.FormEvent) {
    e.preventDefault();
    const satang = float.trim() === "" ? 0 : parseBahtInput(float);
    if (satang === null) return setError("กรอกเงินทอนเริ่มต้นเป็นตัวเลข เช่น 500 หรือ 500.50");
    if (satang > MAX_OPENING_FLOAT_SATANG) return setError(`เงินทอนเริ่มต้นใส่ได้ไม่เกิน ${formatBaht(MAX_OPENING_FLOAT_SATANG)}`);
    setBusy(true);
    setError(null);
    const result = await openPosShift(satang);
    if (!result.ok) {
      setBusy(false);
      return setError(describePosFailure(result));
    }
    // Go back to the sale screen only once the shell has the open round, so the sale screen
    // never flashes "ยังไม่ได้เปิดรอบการขาย" and staff cannot press open a second time.
    const loaded = await onChanged();
    setBusy(false);
    reset();
    // The round is open; if the shell could not load it, stay here (the shell shows "ลองใหม่").
    if (loaded === false) return setError("เปิดรอบการขายแล้ว แต่โหลดสถานะใหม่ไม่สำเร็จ กด \"ลองใหม่\" ด้านบนก่อนกลับไปหน้าขาย");
    onBackToSale?.();
  }

  async function submitClose(e: React.FormEvent) {
    e.preventDefault();
    if (!shift) return;
    const satang = parseBahtInput(counted);
    if (satang === null) return setError("กรอกยอดเงินสดที่นับได้เป็นตัวเลข เช่น 3250 หรือ 3250.50");
    setBusy(true);
    setError(null);
    const result = await closePosShift(shift.id, satang, note.trim() || null);
    setBusy(false);
    if (!result.ok) return setError(describePosFailure(result));
    setClosed(result.value);
    onChanged();
  }

  const title = closed ? "ปิดรอบการขายแล้ว" : shift ? `รอบการขาย #${shift.shift_number} เปิดอยู่` : "ยังไม่เปิดรอบการขาย";
  return (
    <section aria-label="รอบปัจจุบัน" className="max-w-xl rounded-2xl border border-border-subtle bg-white p-4 sm:p-6">
      <h2 className="mb-3 font-display text-lg font-semibold">{title}</h2>
      <div>
        {closed ? (
          <div className="space-y-3">
            <Line label="เงินสดที่ควรมี" value={formatBaht(closed.expected_cash_satang)} />
            <Line label="เงินสดที่นับได้" value={formatBaht(closed.counted_cash_satang)} />
            <Line
              label="ผลต่าง"
              value={closed.variance_satang === 0 ? "ตรงกัน" : `${closed.variance_satang > 0 ? "เกิน" : "ขาด"} ${formatBaht(Math.abs(closed.variance_satang))}`}
              strong
            />
            {closed.needs_review ? (
              <p role="status" className="rounded-xl bg-warning-soft px-4 py-3 text-base text-warning">
                ยอดเงินสดไม่ตรง รอบการขายนี้รอผู้จัดการหรือเจ้าของร้านกดตรวจในหลังร้าน
              </p>
            ) : null}
            <button type="button" onClick={reset} className={`${primaryButton} w-full`}>
              เรียบร้อย
            </button>
          </div>
        ) : shift ? (
          <form onSubmit={submitClose} className="space-y-3">
            <div className="divide-y divide-border-subtle">
              <Line label="เปิดรอบการขายเมื่อ" value={new Date(shift.opened_at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" })} />
              <Line label="เงินทอนเริ่มต้น" value={formatBaht(shift.opening_float_satang)} />
              <Line label="ขายเงินสด" value={formatBaht(shift.totals.cash_sales_satang)} />
              <Line label="คืนเงินสด" value={formatBaht(shift.totals.cash_refunds_satang)} />
              <Line label="เงินเข้าลิ้นชัก" value={formatBaht(shift.totals.cash_in_satang)} />
              <Line label="เงินออกจากลิ้นชัก" value={formatBaht(shift.totals.cash_out_satang)} />
              <Line label="ค่าใช้จ่ายที่จ่ายจากลิ้นชัก" value={formatBaht(shift.totals.drawer_expenses_satang)} />
              <Line label="ขาย PromptPay" value={formatBaht(shift.totals.promptpay_sales_satang)} />
              <Line label="ขายผ่านแพลตฟอร์ม" value={formatBaht(shift.totals.platform_sales_satang)} />
              <Line label="ออเดอร์ที่ขายได้" value={String(shift.totals.order_count)} />
              <Line label="ออเดอร์ที่ยกเลิก" value={String(shift.totals.cancelled_order_count ?? 0)} />
              <Line label="เงินสดที่ควรมีในลิ้นชักตอนนี้" value={formatBaht(shift.expected_cash_now_satang ?? 0)} strong />
            </div>
            <p className="text-sm text-subtle-foreground">การคืนเงินสดที่บันทึกผ่านหลังร้านไม่ถูกนับในยอดลิ้นชักนี้</p>
            <button type="button" onClick={() => setCashOpen(true)} className={`${secondaryButton} w-full`}>
              เงินเข้า-ออก / ค่าใช้จ่าย
            </button>
            <h3 className="pt-2 font-display text-base font-semibold">ปิดรอบการขาย</h3>
            <Field id="pos-counted" label="นับเงินสดในลิ้นชักได้ (บาท)">
              <input id="pos-counted" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} className={inputClass} autoComplete="off" />
            </Field>
            <Field id="pos-close-note" label="หมายเหตุ (จำเป็นถ้ายอดไม่ตรง)" hint="ถ้ายอดไม่ตรง ผู้จัดการหรือเจ้าของร้านจะตรวจภายหลัง และระบบแจ้งเจ้าของร้าน">
              <input id="pos-close-note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className={inputClass} autoComplete="off" />
            </Field>
            {error ? (
              <p role="alert" className="text-base text-danger-strong">
                {error}
              </p>
            ) : null}
            <div className="flex gap-3">
              {onBackToSale ? (
                <button type="button" onClick={onBackToSale} className={`${secondaryButton} flex-1`}>
                  กลับหน้าขาย
                </button>
              ) : null}
              <button type="submit" disabled={busy || counted.trim() === ""} className={`${primaryButton} flex-1`}>
                {busy ? "กำลังปิดรอบการขาย…" : "ปิดรอบการขาย"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={submitOpen} className="space-y-3">
            <p className="text-base text-muted-foreground">นับเงินทอนในลิ้นชักแล้วกรอกยอดเริ่มต้น ร้านเปิดรอบการขายได้ครั้งละหนึ่งรอบ</p>
            <Field id="pos-float" label="เงินทอนเริ่มต้น (บาท)">
              <input id="pos-float" inputMode="decimal" value={float} onChange={(e) => setFloat(e.target.value)} placeholder="0" className={inputClass} autoComplete="off" />
            </Field>
            {error ? (
              <p role="alert" className="text-base text-danger-strong">
                {error}
              </p>
            ) : null}
            <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
              {busy ? "กำลังเปิดรอบการขาย…" : "เปิดรอบการขาย"}
            </button>
          </form>
        )}
      </div>
      {shift && cashOpen ? <PosCashSheet open shiftId={shift.id} role={role} onClose={() => setCashOpen(false)} onChanged={onChanged} /> : null}
    </section>
  );
}
