"use client";

import React, { useEffect, useState } from "react";
import { AlertCircleIcon } from "@/demos/line-ordering/components/Icons";
import { PaymentSteps } from "@/demos/line-ordering/components/PaymentSteps";
import type { FeeRequestView, QuoteResponse } from "@/demos/line-ordering/lib/customer-orders/client";
import { formatBaht } from "@/demos/line-ordering/lib/format";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";

/** Seconds left until an ISO time, ticking once a second; null when there is no time. */
/** `offsetMs` = server clock minus this device's clock, so a wrong phone clock does not skew the countdown. */
export function useCountdown(expiresAt: string | null, offsetMs = 0): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);
  if (!expiresAt) return null;
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - (now + offsetMs)) / 1000));
}

export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function TotalsCard(props: {
  itemSubtotalSatang: number;
  deliveryFeeSatang: number;
  discountSatang: number;
  totalSatang: number;
  deliveryNote: string;
  promoCode: string | null;
}) {
  const { tr } = useLanguage();
  return (
    <div className="space-y-2.5 text-sm">
      <div className="flex items-center justify-between gap-4">
        <span className="text-muted-foreground">{tr("ยอดรวมสินค้า", "Items subtotal")}</span>
        <span className="tabular-nums text-foreground">{formatBaht(props.itemSubtotalSatang)}</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-muted-foreground">{tr("ค่าจัดส่ง", "Delivery fee")} ({props.deliveryNote})</span>
        <span className="tabular-nums text-foreground">
          {props.deliveryFeeSatang === 0 ? tr("฿0 (ฟรี)", "฿0 (free)") : formatBaht(props.deliveryFeeSatang)}
        </span>
      </div>
      {props.discountSatang > 0 ? (
        <div className="flex items-center justify-between gap-4 text-brand">
          <span>{tr("ส่วนลด", "Discount")}{props.promoCode ? ` (${props.promoCode})` : ""}</span>
          <span className="tabular-nums">-{formatBaht(props.discountSatang)}</span>
        </div>
      ) : null}
      <div className="pt-3 border-t border-divider flex items-baseline justify-between gap-4">
        <span className="font-display text-base font-semibold text-foreground">{tr("ยอดที่ต้องชำระ", "Total to pay")}</span>
        <span className="font-display text-xl font-bold text-brand tabular-nums">
          {formatBaht(props.totalSatang)}
        </span>
      </div>
    </div>
  );
}

function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="text-sm text-danger flex items-start gap-1.5">
      <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
      <span>{text}</span>
    </p>
  );
}

const PRIMARY =
  "w-full min-h-[48px] px-5 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-60 disabled:cursor-wait text-white text-base font-semibold transition-colors active:scale-[0.99] cursor-pointer";
const SECONDARY =
  "w-full min-h-[44px] px-4 rounded-xl border border-border-strong bg-white hover:bg-surface-muted disabled:opacity-60 text-sm font-medium text-body-foreground transition-colors cursor-pointer";

/** The server's quote, shown for confirmation. A quote lives at most 5 minutes. */
export function QuoteReviewView(props: {
  quote: QuoteResponse;
  submitting: boolean;
  error: string | null;
  onConfirm: () => void;
  onEdit: () => void;
  /** Asks the server for a fresh quote from the same details. */
  onRequote: () => void;
}) {
  const { quote } = props;
  const { tr } = useLanguage();
  const seconds = useCountdown(quote.expires_at);
  const expired = seconds === 0;
  const km = quote.road_distance_meters === null ? null : (quote.road_distance_meters / 1000).toFixed(1);
  const deliveryNote =
    quote.delivery_method === "PICKUP"
      ? tr("รับที่ร้าน (ไม่มีค่าจัดส่ง)", "Pickup at the shop (no delivery fee)")
      : quote.delivery_method === "IN_HOUSE"
        ? tr(`ร้านจัดส่งเอง${km ? ` ระยะทางถนน ${km} กม.` : ""}`, `Shop delivery${km ? `, road distance ${km} km` : ""}`)
        : tr("ไรเดอร์ภายนอก", "External rider");

  return (
    <div className="max-w-xl mx-auto w-full px-4 sm:px-6 py-6 space-y-4">
      <PaymentSteps current={2} />
      <section className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-4">
        <h2 className="font-display text-lg font-semibold text-foreground pb-2 border-b border-divider">
          {tr("ตรวจสอบยอดก่อนยืนยันสั่งซื้อ", "Review your total before ordering")}
        </h2>
        <TotalsCard
          itemSubtotalSatang={quote.item_subtotal_satang}
          deliveryFeeSatang={quote.delivery_fee_satang}
          discountSatang={quote.discount_satang}
          totalSatang={quote.total_satang}
          deliveryNote={deliveryNote}
          promoCode={quote.promo?.code ?? null}
        />
        {quote.pickup_location ? (
          <div className="rounded-xl bg-background border border-border-subtle p-3 text-sm text-muted-foreground leading-relaxed space-y-1">
            <p className="font-semibold text-foreground">{tr("รับที่ร้าน", "Pickup at the shop")}</p>
            <p>{quote.pickup_location.address}</p>
            {/* DEMO CHANGE: the real text takes the time from the shop's prepTimeText; the sample shop's holds the demo notice. */}
            <p>{tr(`ไม่ต้องนัดเวลา ชงสด 10–15 นาที มารับได้เมื่อร้านแจ้งว่าพร้อม`, "No appointment needed. Drinks are made fresh in 10–15 minutes; collect when the shop says it is ready.")}</p>
            {/* DEMO CHANGE: the real link opens the shop's pin in Google Maps. The sample shop is not a
                real place, so the demo shows the button's words without the link. */}
            <p className="inline-flex flex-col min-h-[44px] justify-center">
              <span className="font-semibold text-brand underline opacity-60">{tr("ดูหมุดร้านใน Google Maps", "View the shop on Google Maps")}</span>
              <span className="text-xs">{tr("เดโม่: ร้านตัวอย่างไม่มีหมุดจริง จึงไม่เปิด Google Maps", "Demo: the sample shop has no real pin, so Google Maps does not open.")}</span>
            </p>
          </div>
        ) : null}
        <p role="status" className={`text-sm ${expired ? "text-danger font-semibold" : "text-muted-foreground"}`}>
          {expired
            ? tr("ราคานี้หมดอายุแล้ว กดขอราคาใหม่เพื่อตรวจยอดอีกครั้ง", "This price has expired. Tap Get a new price to check your total again.")
            : tr(`ราคานี้ใช้ได้อีก ${formatCountdown(seconds ?? 0)} นาที`, `This price is valid for ${formatCountdown(seconds ?? 0)} more minutes`)}
        </p>
        <div className="rounded-xl bg-background border border-border-subtle p-3 text-sm text-muted-foreground leading-relaxed">
          {tr(
            "เมื่อกดยืนยัน ระบบจะสร้างคำสั่งซื้อและให้ชำระเงินผ่าน PromptPay เต็มจำนวนในขั้นตอนถัดไป คำสั่งซื้อจะถือว่าชำระแล้วเมื่อร้านตรวจสอบเงินเข้าเรียบร้อยเท่านั้น",
            "When you confirm, we create your order and you pay the full amount by PromptPay on the next step. Your order counts as paid only once the shop has verified the money.",
          )}
        </div>
        <ErrorLine text={props.error} />
        <div className="flex flex-col gap-2.5">
          {expired ? (
            <button type="button" className={PRIMARY} disabled={props.submitting} onClick={props.onRequote}>
              {props.submitting ? tr("กำลังขอราคาใหม่…", "Getting a new price…") : tr("ขอราคาใหม่", "Get a new price")}
            </button>
          ) : (
            <button type="button" className={PRIMARY} disabled={props.submitting} onClick={props.onConfirm}>
              {props.submitting ? tr("กำลังสร้างคำสั่งซื้อ…", "Creating your order…") : tr(`ยืนยันสั่งซื้อ ${formatBaht(quote.total_satang)}`, `Confirm order ${formatBaht(quote.total_satang)}`)}
            </button>
          )}
          <button type="button" className={SECONDARY} disabled={props.submitting} onClick={props.onEdit}>
            {tr("แก้ไขข้อมูล", "Edit details")}
          </button>
        </div>
      </section>
    </div>
  );
}

/** Out of the free range or no automatic price: the shop sets the delivery fee, then the customer confirms. */
export function FeeRequestStatusView(props: {
  request: FeeRequestView;
  refreshFailed: boolean;
  submitting: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  onEdit: () => void;
}) {
  const { request } = props;
  const { tr } = useLanguage();
  const seconds = useCountdown(request.status === "FEE_OFFERED" ? request.offer_expires_at : null);
  const offerExpired = request.status === "FEE_OFFERED" && seconds === 0;

  if (request.status === "FEE_OFFERED" && !offerExpired && request.total_satang !== null && request.delivery_fee_satang !== null) {
    return (
      <div className="max-w-xl mx-auto w-full px-4 sm:px-6 py-6 space-y-4">
        <PaymentSteps current={2} />
        <section className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-4">
          <h2 className="font-display text-lg font-semibold text-foreground pb-2 border-b border-divider">
            {tr("ร้านแจ้งค่าส่งแล้ว", "The shop has set your delivery fee")}
          </h2>
          <TotalsCard
            itemSubtotalSatang={request.item_subtotal_satang}
            deliveryFeeSatang={request.delivery_fee_satang}
            discountSatang={request.discount_satang}
            totalSatang={request.total_satang}
            deliveryNote={tr("ร้านกำหนด", "set by the shop")}
            promoCode={null}
          />
          <p role="status" className="text-sm text-muted-foreground">
            {tr(`ยืนยันได้อีก ${formatCountdown(seconds ?? 0)} นาที หลังจากนั้นต้องตรวจสอบค่าส่งใหม่`, `You can confirm for ${formatCountdown(seconds ?? 0)} more minutes, then the fee must be checked again`)}
          </p>
          <ErrorLine text={props.error} />
          <div className="flex flex-col gap-2.5">
            <button type="button" className={PRIMARY} disabled={props.submitting} onClick={props.onConfirm}>
              {props.submitting ? tr("กำลังสร้างคำสั่งซื้อ…", "Creating your order…") : tr(`ยืนยันสั่งซื้อ ${formatBaht(request.total_satang)}`, `Confirm order ${formatBaht(request.total_satang)}`)}
            </button>
            <button type="button" className={SECONDARY} disabled={props.submitting} onClick={props.onCancel}>
              {tr("ไม่สั่งแล้ว (ยกเลิกคำขอ)", "I do not want to order (cancel request)")}
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (request.status === "AWAITING_FEE") {
    return (
      <div className="max-w-xl mx-auto w-full px-4 sm:px-6 py-6 space-y-4">
        <PaymentSteps current={2} />
        <section className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-4">
          <h2 className="font-display text-lg font-semibold text-foreground pb-2 border-b border-divider">
            {tr("รอร้านแจ้งค่าส่ง", "Waiting for the shop to set the delivery fee")}
          </h2>
          <p role="status" className="text-sm text-body-foreground leading-relaxed">
            {tr(
              "จุดส่งนี้อยู่นอกพื้นที่ส่งฟรีหรือระบบคำนวณอัตโนมัติไม่ได้ ร้านกำลังตรวจสอบค่าส่งให้คุณ หน้านี้จะอัปเดตเอง ยังไม่มีการสร้างคำสั่งซื้อหรือเรียกเก็บเงิน",
              "This address is outside the free delivery area or cannot be priced automatically. The shop is checking the delivery fee for you. This page updates by itself. No order has been created and you have not been charged.",
            )}
          </p>
          <p className="text-sm text-muted-foreground">
            {tr("ยอดสินค้า", "Items")} {formatBaht(request.item_subtotal_satang)}
            {request.discount_satang > 0 ? ` · ${tr("ส่วนลด", "Discount")} -${formatBaht(request.discount_satang)}` : ""}
          </p>
          {props.refreshFailed ? (
            <p role="alert" className="text-sm text-warning">
              {tr("อัปเดตสถานะไม่ได้ชั่วคราว ระบบจะลองใหม่อัตโนมัติ", "Status could not be updated for now. We will retry automatically.")}
            </p>
          ) : null}
          <ErrorLine text={props.error} />
          <button type="button" className={SECONDARY} disabled={props.submitting} onClick={props.onCancel}>
            {tr("ยกเลิกคำขอ", "Cancel request")}
          </button>
        </section>
      </div>
    );
  }

  // DECLINED, CANCELLED, CONFIRMED, EXPIRED, or an offer that has lapsed on the clock.
  const text =
    request.status === "DECLINED"
      ? tr("ร้านไม่สามารถจัดส่งไปยังจุดนี้ได้ กรุณาแก้ไขที่อยู่/หมุด หรือติดต่อร้าน", "The shop cannot deliver to this location. Please edit the address/pin or contact the shop.")
      : request.status === "CANCELLED"
        ? tr("คำขอนี้ถูกยกเลิกแล้ว", "This request was cancelled.")
        : request.status === "CONFIRMED"
          ? tr("คำขอนี้ถูกใช้สร้างคำสั่งซื้อไปแล้ว กรุณาตรวจสอบรายการสั่งซื้อ", "This request has already been used to create an order. Please check your orders.")
          : tr("ค่าส่งที่ร้านแจ้งหมดเวลายืนยันแล้ว กรุณาตรวจสอบค่าส่งใหม่อีกครั้ง", "The delivery fee offer has expired. Please check the delivery fee again.");
  return (
    <div className="max-w-xl mx-auto w-full px-4 sm:px-6 py-6 space-y-4">
      <PaymentSteps current={2} />
      <section className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-4">
        <p role="status" className="text-sm text-body-foreground leading-relaxed">
          {text}
        </p>
        <button type="button" className={PRIMARY} onClick={props.onEdit}>
          {tr("แก้ไขข้อมูลและลองใหม่", "Edit details and try again")}
        </button>
      </section>
    </div>
  );
}
