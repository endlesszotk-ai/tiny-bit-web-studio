"use client";

/**
 * DEMO CHANGE (new; the real app has no such panel on the customer screen): stands in
 * for the shop's staff screens, so a visitor can see the customer screen move through
 * the real states. It only changes the in-browser demo server.
 *
 * Each button is a real staff button with its real label and flow:
 * - the slip pop-up (`AdminSlipPopup.tsx`): "ได้รับยอดแล้ว" / "ไม่ได้รับยอด", each with its
 *   real second step ("ยืนยัน ได้รับยอดแล้ว" / "ยืนยัน ไม่ได้รับยอด", the reason box starting
 *   with the real default text) and "กลับ";
 * - the late-slip panel (`AdminLateSlipPanel.tsx`): "ได้รับยอดแล้ว – นำออเดอร์กลับมา", then
 *   "ยืนยัน นำออเดอร์กลับมา";
 * - the admin order page's next step (`AdminOrders.tsx` NEXT_STEP), the buttons used for LINE
 *   orders: "เริ่มเตรียมออเดอร์", "เตรียมเสร็จ พร้อมส่งมอบ", then "ส่งมอบเรียบร้อย (เสร็จสิ้น)",
 *   or "ส่งถึงแล้ว + ปิดออเดอร์" when delivery steps are chained before closing.
 * Texts are the real ones word for word; the English lines are the demo's own (the real
 * staff screens are Thai only).
 */
import React, { useState } from "react";
import { demoDelay, demoServer } from "@/demos/line-ordering/lib/demo-server/server";
import { closeChainsDelivery, type DemoShopAction } from "@/demos/line-ordering/lib/demo-server/orders";
import { DEFAULT_NOT_RECEIVED_REASON } from "@/demos/line-ordering/lib/payments/slip-check-view";
import { formatBaht } from "@/demos/line-ordering/lib/format";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";

type Mode = "view" | "confirm_received" | "confirm_not_received" | "revive";

const primaryButton =
  "min-h-[48px] px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand";
const secondaryButton =
  "min-h-[48px] px-4 rounded-xl border border-border-strong bg-white text-foreground text-sm font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand";

/** Real NEXT_STEP labels (AdminOrders.tsx). */
const NEXT_STEP_LABEL: Record<"START_PREPARING" | "READY_FOR_HANDOFF" | "COMPLETE", [string, string]> = {
  START_PREPARING: ["เริ่มเตรียมออเดอร์", "Start preparing the order"],
  READY_FOR_HANDOFF: ["เตรียมเสร็จ พร้อมส่งมอบ", "Prepared, ready to hand over"],
  COMPLETE: ["ส่งมอบเรียบร้อย (เสร็จสิ้น)", "Handed over (complete)"],
};

export function DemoShopControls(props: { orderId: string; orderStatus: string; amountSatang: number; onChanged: () => Promise<unknown> }) {
  const { tr } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>("view");
  const [reason, setReason] = useState(DEFAULT_NOT_RECEIVED_REASON);
  // Read on every render: the parent re-renders after each refresh, with the new statuses.
  const actions = demoServer.shopActions(props.orderId);
  const reviewing = actions.some((a) => a === "PAYMENT_RECEIVED" || a === "PAYMENT_NOT_RECEIVED" || a === "REVIVE_LATE");
  const nextStep = actions.find((a): a is keyof typeof NEXT_STEP_LABEL => a in NEXT_STEP_LABEL);
  const late = actions.includes("REVIVE_LATE");

  async function act(action: DemoShopAction, why?: string) {
    if (busy) return;
    setBusy(true);
    try {
      await demoDelay();
      demoServer.shopAct(props.orderId, action, why);
    } catch {
      // Aborted: nothing changed.
    }
    setMode("view");
    setReason(DEFAULT_NOT_RECEIVED_REASON);
    await props.onChanged();
    setBusy(false);
  }

  function nextStepLabel(step: keyof typeof NEXT_STEP_LABEL): string {
    if (step === "COMPLETE" && closeChainsDelivery(demoServer.shopDelivery(props.orderId))) {
      return tr("ส่งถึงแล้ว + ปิดออเดอร์", "Delivered + close the order");
    }
    return tr(NEXT_STEP_LABEL[step][0], NEXT_STEP_LABEL[step][1]);
  }

  let hint: string;
  if (reviewing) {
    // The real slip pop-up's own reminder to staff.
    hint = tr(
      "สลิปเป็นเพียงหลักฐาน กรุณาเช็กยอดเงินเข้าบัญชีร้านในแอปธนาคารให้ตรงกับยอดข้างบน ก่อนกด “ได้รับยอดแล้ว”",
      "A slip is only evidence. Check the money arrived in the shop’s bank app for the amount above before pressing “Payment received”.",
    );
  } else if (nextStep) {
    hint = tr("ปุ่มของหน้าออเดอร์ฝั่งร้านในแอปจริง กดเพื่อเลื่อนสถานะออเดอร์ทีละขั้น", "The shop’s order page button in the real app. Press it to move the order one step.");
  } else if (props.orderStatus === "AWAITING_PAYMENT" || props.orderStatus === "CANCELLED") {
    hint = tr("ส่งสลิปก่อน แล้วปุ่มฝั่งร้านจะขึ้นที่นี่", "Send a slip first; the shop’s buttons then show here.");
  } else {
    hint = tr("ออเดอร์นี้ไม่มีขั้นตอนฝั่งร้านเหลือแล้ว", "This order has no shop steps left.");
  }

  const amount = formatBaht(props.amountSatang);
  const saving = tr("กำลังบันทึก…", "Saving…");

  return (
    <section
      aria-labelledby="demo-shop-title"
      className="rounded-2xl border-2 border-dashed border-border-strong bg-surface-muted p-4 sm:p-5 space-y-3"
    >
      <div>
        <h3 id="demo-shop-title" className="font-display text-base font-semibold text-foreground">
          {tr("จำลองฝั่งร้าน (เดโม่)", "Shop side (demo)")}
        </h3>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {tr(
            "ในแอปจริง พนักงานร้านกดปุ่มเหล่านี้จากหน้าจอฝั่งร้าน ในเดโม่นี้คุณกดแทนร้านได้ เพื่อดูหน้าลูกค้าเปลี่ยนสถานะ",
            "In the real app, shop staff press these buttons on the staff screens. Here you can press them for the shop to see the customer screen change.",
          )}
        </p>
      </div>
      <p className="text-sm text-body-foreground leading-relaxed">{hint}</p>

      {reviewing && mode === "view" ? (
        <div className="flex flex-wrap gap-2">
          {late ? (
            <button type="button" disabled={busy} className={primaryButton} onClick={() => setMode("revive")}>
              {tr("ได้รับยอดแล้ว – นำออเดอร์กลับมา", "Payment received – bring the order back")}
            </button>
          ) : (
            <button type="button" disabled={busy} className={primaryButton} onClick={() => setMode("confirm_received")}>
              {tr("ได้รับยอดแล้ว", "Payment received")}
            </button>
          )}
          <button type="button" disabled={busy} className={secondaryButton} onClick={() => setMode("confirm_not_received")}>
            {tr("ไม่ได้รับยอด", "Payment not received")}
          </button>
        </div>
      ) : null}

      {reviewing && mode === "confirm_received" ? (
        <div className="space-y-2 rounded-xl border border-border-strong bg-white p-3">
          <p className="text-sm">
            {tr("ยืนยันว่า", "Confirm that ")}
            <strong>{tr(`เงิน ${amount} เข้าบัญชีร้านแล้ว`, `${amount} has arrived in the shop’s account`)}</strong>
            {tr(
              " (ตรวจในแอปธนาคารแล้ว)? ออเดอร์จะเข้าสู่ขั้นเตรียมสินค้าและลูกค้าจะได้รับข้อความ",
              " (checked in the bank app)? The order moves on to preparation and the customer gets a message.",
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} className={primaryButton} onClick={() => void act("PAYMENT_RECEIVED")}>
              {busy ? saving : tr("ยืนยัน ได้รับยอดแล้ว", "Confirm payment received")}
            </button>
            <button type="button" disabled={busy} className={secondaryButton} onClick={() => setMode("view")}>
              {tr("กลับ", "Back")}
            </button>
          </div>
        </div>
      ) : null}

      {reviewing && mode === "revive" ? (
        <div className="space-y-2 rounded-xl border border-border-strong bg-white p-3">
          <p className="text-sm">
            {tr("ยืนยันว่า", "Confirm that ")}
            <strong>{tr(`เงิน ${amount} เข้าบัญชีร้านแล้ว`, `${amount} has arrived in the shop’s account`)}</strong>
            {tr(
              " (ตรวจในแอปธนาคารแล้ว)? ออเดอร์จะกลับมาเป็น “ยืนยันแล้ว” และลูกค้าจะได้รับข้อความ — ต้องเปิดร้านอยู่ และโค้ดส่วนลด/คูปองของออเดอร์ต้องยังใช้ได้",
              " (checked in the bank app)? The order goes back to “Confirmed” and the customer gets a message. The shop must be open, and the order’s promo code or coupon must still be valid.",
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} className={primaryButton} onClick={() => void act("REVIVE_LATE")}>
              {busy ? saving : tr("ยืนยัน นำออเดอร์กลับมา", "Confirm, bring the order back")}
            </button>
            <button type="button" disabled={busy} className={secondaryButton} onClick={() => setMode("view")}>
              {tr("กลับ", "Back")}
            </button>
          </div>
        </div>
      ) : null}

      {reviewing && mode === "confirm_not_received" ? (
        <div className="space-y-2 rounded-xl border border-border-strong bg-white p-3">
          <label htmlFor="demo-slip-reason" className="block text-sm font-medium">
            {tr("ข้อความถึงลูกค้า (ลูกค้าจะเห็น และส่งสลิปใหม่ได้)", "Message to the customer (they see it and can send a new slip)")}
          </label>
          <textarea
            id="demo-slip-reason"
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
            className="w-full min-h-[88px] rounded-xl border border-border-strong bg-white px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || !reason.trim()} className={primaryButton} onClick={() => void act("PAYMENT_NOT_RECEIVED", reason)}>
              {busy ? saving : tr("ยืนยัน ไม่ได้รับยอด", "Confirm payment not received")}
            </button>
            <button type="button" disabled={busy} className={secondaryButton} onClick={() => setMode("view")}>
              {tr("กลับ", "Back")}
            </button>
          </div>
        </div>
      ) : null}

      {nextStep ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className={`w-full sm:w-auto ${primaryButton}`} onClick={() => void act(nextStep)}>
            {busy ? saving : nextStepLabel(nextStep)}
          </button>
        </div>
      ) : null}
    </section>
  );
}
