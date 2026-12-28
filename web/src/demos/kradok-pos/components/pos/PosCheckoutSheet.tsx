"use client";

import React, { useState } from "react";

import { AdminSheet } from "@/demos/kradok-pos/components/admin/AdminSheet";
import { Field, inputClass, primaryButton, secondaryButton } from "@/demos/kradok-pos/components/admin/admin-form-ui";
import { formatBaht, parseBahtInput } from "@/demos/line-ordering/lib/format";
import { estimateSubtotal, quickCashAmounts, toOrderLines, type PosCartLine } from "@/demos/kradok-pos/lib/pos/cart";
import { createPosOrder, findPosMember } from "@/demos/kradok-pos/lib/pos/client";
import { SERVICE_MODE_LABEL, describePosFailure } from "@/demos/kradok-pos/lib/pos/labels";
import { orderKeyFor, type PosOrderKey } from "@/demos/kradok-pos/lib/pos/order-key";
import { posOrderRequestHash } from "@/demos/kradok-pos/lib/pos/request-hash";
import { sendFailureKind, type PosCheckoutDraft, type PosPlaced, type PosSendFailure } from "@/demos/kradok-pos/lib/pos/ticket";
import type { PosChannel, PosCreateOrderInput, PosMember, PosPaymentMethod, PosServiceMode } from "@/demos/kradok-pos/lib/pos/types";

export type { PosCheckoutDraft, PosPlaced } from "@/demos/kradok-pos/lib/pos/ticket";

const chip = (on: boolean) =>
  `min-h-[56px] flex-1 rounded-xl border px-4 text-base cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
    on ? "border-brand bg-brand text-white font-semibold" : "border-border-strong bg-white hover:bg-surface-muted"
  }`;

/**
 * Service mode, member, discount and payment for the ticket. The body never carries a total:
 * the database prices the cart and answers with the real amount and the change.
 */
export function PosCheckoutSheet(props: {
  open: boolean;
  channel: PosChannel;
  role: "OWNER" | "MANAGER" | "STAFF";
  lines: PosCartLine[];
  /** Dine-in or takeaway, chosen on the cart (S3). */
  service: PosServiceMode;
  /** The ticket's pending Idempotency-Key and whether a send is in flight. Both live on the
   * ticket in the shell, so leaving the sale screen and coming back cannot save it twice. */
  orderKey: PosOrderKey | null;
  onOrderKey: (key: PosOrderKey) => void;
  sending: boolean;
  onSending: (sending: boolean) => void;
  draft: PosCheckoutDraft | null;
  onDraft: (draft: PosCheckoutDraft) => void;
  /** The last send's error, kept on the ticket so it still shows after leaving and coming back. */
  sendError: string | null;
  /** The last send of this bill got no answer: its key is reused whatever the body. */
  unanswered: boolean;
  /** The send failed: the ticket stops sending, keeps the error and learns whether it had an answer. */
  onSendFailed: (message: string, failure: PosSendFailure, sentKey: string) => void;
  onClose: () => void;
  /** The send with `sentKey` was saved (the ticket clears only the bill that carried that key). */
  onPlaced: (placed: PosPlaced, sentKey: string) => void;
}) {
  const { open, channel, role, lines, service, orderKey, onOrderKey, sending: busy, onSending, draft, onDraft, sendError, unanswered, onSendFailed, onClose, onPlaced } = props;
  const platform = channel.kind === "PLATFORM";
  const canDiscount = !platform && (role === "OWNER" || role === "MANAGER");

  const [method, setMethod] = useState<PosPaymentMethod>(draft?.method ?? "CASH");
  const [payNow, setPayNow] = useState(draft?.payNow ?? true);
  const [cash, setCash] = useState(draft?.cash ?? "");
  const [reference, setReference] = useState(draft?.reference ?? "");
  const [ppReference, setPpReference] = useState(draft?.ppReference ?? "");
  const [promo, setPromo] = useState(draft?.promo ?? "");
  const [phone, setPhone] = useState(draft?.phone ?? "");
  const [member, setMember] = useState<PosMember | null>(draft?.member ?? null);
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [discount, setDiscount] = useState(draft?.discount ?? "");
  const [discountReason, setDiscountReason] = useState(draft?.discountReason ?? "");
  const [error, setError] = useState<string | null>(sendError);

  const estimate = estimateSubtotal(lines);
  const effectiveMethod: PosPaymentMethod = platform ? "PLATFORM" : method;
  const cashSatang = cash.trim() === "" ? null : parseBahtInput(cash);
  const hasDiscount = promo.trim() !== "" || discount.trim() !== "";

  async function lookupMember() {
    setMemberBusy(true);
    setMemberError(null);
    const result = await findPosMember(phone.trim());
    setMemberBusy(false);
    if (!result.ok) return setMemberError(describePosFailure(result));
    setMember(result.value.member);
  }

  async function submit() {
    setError(null);
    if (platform && reference.trim() === "") return setError("กรุณาใส่เลขออเดอร์ของแพลตฟอร์ม");
    if (effectiveMethod === "CASH" && payNow && (cashSatang === null || cashSatang === 0)) return setError("กรอกจำนวนเงินที่รับมา หรือเลือก 'ชำระทีหลัง'");
    const manual = discount.trim() === "" ? 0 : parseBahtInput(discount);
    if (manual === null) return setError("กรอกส่วนลดเป็นตัวเลข เช่น 20 หรือ 20.50");
    if (manual > 0 && discountReason.trim() === "") return setError("กรุณาใส่เหตุผลของส่วนลดพิเศษ");

    const input: PosCreateOrderInput = {
      channel_code: channel.code,
      service_mode: service,
      lines: toOrderLines(lines),
      promo_code: promo.trim() || null,
      manual_discount_satang: manual,
      discount_reason: manual > 0 ? discountReason.trim() : null,
      member_customer_id: member?.customer_id ?? null,
      payment_method: effectiveMethod,
      pay_now: platform ? true : payNow,
      cash_received_satang: effectiveMethod === "CASH" && payNow ? cashSatang : null,
      external_reference: platform ? reference.trim() : null,
      promptpay_reference: !platform && effectiveMethod === "PROMPTPAY" && payNow ? ppReference.trim() || null : null,
    };
    const hash = posOrderRequestHash(input);
    // One Idempotency-Key per distinct request body, kept on the ticket: a retry after a network
    // drop reuses it (the server answers with the order it already saved), an edited ticket gets
    // a fresh one.
    if (busy) return;
    const key = orderKeyFor(orderKey, hash, () => crypto.randomUUID(), unanswered);
    onOrderKey(key);
    onDraft({ method, payNow, cash, reference, ppReference, promo, phone, member, discount, discountReason });
    onSending(true);
    const result = await createPosOrder(input, key.key);
    if (!result.ok) {
      const failure = sendFailureKind(result);
      const message =
        failure === "NO_ANSWER"
          ? "ส่งแล้วไม่ได้รับคำตอบ ร้านอาจบันทึกไว้แล้ว ตรวจอินเทอร์เน็ตแล้วกดอีกครั้ง หรือดูในคิวออเดอร์ (ระบบกันบันทึกซ้ำให้)"
          : describePosFailure(result);
      setError(message);
      onSendFailed(message, failure, key.key);
      return;
    }
    onPlaced({ order: result.value.order, method: effectiveMethod, payNow: input.pay_now }, key.key);
  }

  const change = effectiveMethod === "CASH" && payNow && cashSatang !== null && cashSatang >= estimate ? cashSatang - estimate : null;

  return (
    <AdminSheet open={open} title="ชำระเงิน" onClose={onClose} wide>
      <div className="space-y-5">
        <div className="flex items-baseline justify-between rounded-2xl bg-brand-faint px-4 py-3">
          <span className="text-base text-muted-foreground">
            ยอดสินค้าโดยประมาณ ({channel.name} · {SERVICE_MODE_LABEL[service]})
          </span>
          <span className="text-2xl font-bold">{formatBaht(estimate)}</span>
        </div>

        {platform ? (
          <Field id="pos-ref" label="เลขออเดอร์ของแพลตฟอร์ม (จำเป็น)" hint="ออเดอร์แพลตฟอร์มถือว่าชำระแล้วทันที ไม่มีส่วนลดหรือสมาชิก">
            <input id="pos-ref" value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} className={inputClass} autoComplete="off" />
          </Field>
        ) : (
          <>
            <div role="group" aria-label="วิธีชำระเงิน" className="flex gap-2">
              <button type="button" aria-pressed={method === "CASH"} onClick={() => setMethod("CASH")} className={chip(method === "CASH")}>
                เงินสด
              </button>
              <button type="button" aria-pressed={method === "PROMPTPAY"} onClick={() => setMethod("PROMPTPAY")} className={chip(method === "PROMPTPAY")}>
                PromptPay
              </button>
            </div>
            <div role="group" aria-label="เวลาชำระ" className="flex gap-2">
              <button type="button" aria-pressed={payNow} onClick={() => setPayNow(true)} className={chip(payNow)}>
                {method === "CASH" ? "รับเงินแล้ว" : "ลูกค้าโอนแล้ว"}
              </button>
              <button type="button" aria-pressed={!payNow} onClick={() => setPayNow(false)} className={chip(!payNow)}>
                ชำระทีหลัง
              </button>
            </div>
            {method === "PROMPTPAY" && payNow ? (
              <>
                <p className="rounded-xl bg-info-soft px-4 py-3 text-base text-info">กดยืนยันหลังเห็นเงินเข้าในแอปธนาคารของร้านแล้วเท่านั้น</p>
                <Field id="pos-pp-ref" label="เลขอ้างอิงการโอน (ไม่บังคับ)" hint="เช่น 4 ตัวท้ายของรายการ หรือเวลาที่เงินเข้า ช่วยตรวจยอดตอนปิดรอบ">
                  <input id="pos-pp-ref" value={ppReference} maxLength={40} onChange={(e) => setPpReference(e.target.value)} className={inputClass} autoComplete="off" />
                </Field>
              </>
            ) : null}
            {method === "CASH" && payNow ? (
              <div className="space-y-2">
                <Field id="pos-cash" label="รับเงินมา (บาท)">
                  <input id="pos-cash" inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} className={inputClass} autoComplete="off" />
                </Field>
                <div className="flex flex-wrap gap-2">
                  {/* DEMO CHANGE: the same focus ring as the other POS buttons (the real quick amounts have none). */}
                  {quickCashAmounts(estimate).map((amount) => (
                    <button key={amount} type="button" onClick={() => setCash(String(amount / 100))} className="min-h-[48px] rounded-xl border border-border-strong bg-white px-4 text-base cursor-pointer hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                      {formatBaht(amount)}
                    </button>
                  ))}
                </div>
                {change !== null ? (
                  <p className="text-lg font-semibold" aria-live="polite">
                    เงินทอนโดยประมาณ {formatBaht(change)}
                    {hasDiscount || canDiscount ? <span className="text-sm font-normal text-muted-foreground"> (ระบบคิดจริงหลังหักส่วนลด)</span> : null}
                  </p>
                ) : null}
              </div>
            ) : null}

            <fieldset className="space-y-3 rounded-2xl border border-border-subtle p-4">
              <legend className="px-1 text-base font-semibold">สมาชิกและส่วนลด (ไม่บังคับ)</legend>
              {member ? (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-faint px-4 py-3">
                  <p className="text-base">
                    <span className="font-semibold">{member.display_name}</span> · {member.points_balance} แต้ม
                  </p>
                  <button type="button" onClick={() => setMember(null)} className={secondaryButton}>
                    เอาออก
                  </button>
                </div>
              ) : (
                <div>
                  <label htmlFor="pos-phone" className="mb-1 block text-base font-medium">
                    เบอร์โทรสมาชิก LINE
                  </label>
                  <div className="flex gap-2">
                    <input id="pos-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} autoComplete="off" />
                    <button type="button" disabled={memberBusy || phone.trim().length < 9} onClick={lookupMember} className={`${secondaryButton} shrink-0`}>
                      {memberBusy ? "กำลังค้น…" : "ค้นหา"}
                    </button>
                  </div>
                  {memberError ? (
                    <p role="alert" className="mt-1 text-base text-danger-strong">
                      {memberError}
                    </p>
                  ) : null}
                </div>
              )}
              <Field id="pos-promo" label="โค้ดส่วนลด">
                <input id="pos-promo" value={promo} maxLength={40} onChange={(e) => setPromo(e.target.value)} className={inputClass} autoComplete="off" />
              </Field>
              {canDiscount ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="pos-discount" label="ส่วนลดพิเศษ (บาท)" hint="เฉพาะผู้จัดการ/เจ้าของร้าน">
                    <input id="pos-discount" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} className={inputClass} autoComplete="off" />
                  </Field>
                  <Field id="pos-discount-reason" label="เหตุผล">
                    <input id="pos-discount-reason" value={discountReason} maxLength={200} onChange={(e) => setDiscountReason(e.target.value)} className={inputClass} autoComplete="off" />
                  </Field>
                </div>
              ) : null}
            </fieldset>
          </>
        )}

        {error ? (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-base text-danger-strong">
            {error}
          </p>
        ) : null}
        <button type="button" onClick={submit} disabled={busy} className={`${primaryButton} min-h-[60px] w-full text-lg`}>
          {busy ? "กำลังบันทึก…" : platform || payNow ? "บันทึกและยืนยันการชำระ" : "บันทึกออเดอร์ (ยังไม่ชำระ)"}
        </button>
      </div>
    </AdminSheet>
  );
}
