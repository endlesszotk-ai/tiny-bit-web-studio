"use client";

// Copied from Line-direct-order @ 3aad793 web/src/components/PaymentView.tsx.
// Changes for the demo are marked DEMO CHANGE and listed in ../SOURCE.md.

import { ListSkeleton } from "@/demos/line-ordering/components/Skeletons";
import { PaymentSteps } from "@/demos/line-ordering/components/PaymentSteps";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CustomerSheet } from "@/demos/line-ordering/components/CustomerSheet";
import { AlertCircleIcon, CheckIcon } from "@/demos/line-ordering/components/Icons";
import { LoyaltyInvite } from "@/demos/line-ordering/components/LoyaltyInvite";
// DEMO CHANGE: the demo's shop-side panel (new; the real app has staff screens).
import { DemoShopControls } from "@/demos/line-ordering/components/DemoShopControls";
import { formatCountdown, useCountdown } from "@/demos/line-ordering/components/QuoteReviewViews";
import {
  cancelOrder,
  describeOrderError,
  fetchOrder,
  fetchPayment,
  newIdempotencyKey,
  uploadPaymentProof,
  type CustomerOrderView,
  type CustomerPaymentView,
} from "@/demos/line-ordering/lib/customer-orders/client";
import { qrSvg } from "@/demos/line-ordering/lib/customer-orders/qr";
import { qrFileName, saveQrBlob, toPngBlob } from "@/demos/line-ordering/lib/customer-orders/save-qr";
// DEMO CHANGE: the sample shop instead of the real shop's data/mockStoreData.
import { SHOP_INFO } from "@/demos/line-ordering/data/sampleShop";
import { drawSampleSlip } from "@/demos/line-ordering/lib/sample-slip/draw";
import { formatBaht } from "@/demos/line-ordering/lib/format";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";
import { displayName, pick, type Language } from "@/demos/line-ordering/lib/i18n/language";

const POLL_MS = 5000;
const POLL_AFTER_PAID_MS = 20000;
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

/** Wording for an order the customer collects at the shop (F-PICK); other statuses are shared. */
const PICKUP_STATUS_TEXT: Record<string, [string, string]> = {
  READY_FOR_HANDOFF: ["ออเดอร์พร้อมแล้ว มารับที่ร้านได้เลย", "Your order is ready. Come and collect it at the shop."],
  COMPLETED: ["รับออเดอร์เรียบร้อย ขอบคุณที่สั่งกับเรา", "Order collected. Thank you for ordering with us."],
};

const ORDER_STATUS_TEXT: Record<string, [string, string]> = {
  AWAITING_PAYMENT: ["รอชำระเงิน กรุณาชำระภายในเวลาที่แสดง มิฉะนั้นออเดอร์จะถูกยกเลิกอัตโนมัติ", "Awaiting payment. Please pay within the time shown, otherwise the order is cancelled automatically."],
  CONFIRMED: ["ร้านได้รับเงินแล้ว กำลังเตรียมออเดอร์ของคุณ", "The shop has received your payment and is preparing your order."],
  PREPARING: ["กำลังเตรียมเครื่องดื่มของคุณอยู่", "Your drinks are being prepared."],
  READY_FOR_HANDOFF: ["ออเดอร์พร้อมแล้ว กำลังจัดส่งให้คุณ", "Your order is ready and is on its way to you."],
  COMPLETED: ["ส่งมอบเรียบร้อย ขอบคุณที่สั่งกับเรา", "Delivered. Thank you for ordering with us."],
  CANCELLED: ["ออเดอร์ถูกยกเลิก", "The order was cancelled."],
};

type Banner = { tone: "wait" | "ok" | "bad" | "info"; title: string; detail: string; contact?: boolean };

// DEMO CHANGE: the sample shop has no phone number or LINE OA, so the real "call" and
// "chat on LINE" links are plain text (see the banner below).

const TONE: Record<Banner["tone"], string> = {
  wait: "text-warning bg-warning-soft/60 border-warning-line",
  info: "text-info bg-info-soft/60 border-info/30",
  ok: "text-brand bg-brand-soft border-brand-border",
  bad: "text-danger-strong bg-danger-soft border-danger-line",
};

function bannerFor(view: CustomerPaymentView, pickup: boolean, lang: Language): Banner {
  const t = (th: string, en: string) => pick(lang, th, en);
  const statusText = (status: string): string => {
    const pair = (pickup ? PICKUP_STATUS_TEXT[status] : undefined) ?? ORDER_STATUS_TEXT[status];
    return pair ? t(pair[0], pair[1]) : status;
  };
  const { payment } = view;
  if (payment.order_status === "CANCELLED" && payment.late_slip_allowed) {
    return {
      tone: "bad",
      title: t("ออเดอร์หมดเวลาชำระเงินและถูกยกเลิกแล้ว", "The payment time ran out and the order was cancelled"),
      detail: t(
        "ถ้าคุณโอนเงินไปแล้ว ส่งสลิปด้านล่างได้ภายใน 24 ชั่วโมง ร้านจะตรวจสอบ ถ้าได้รับเงินร้านจะนำออเดอร์กลับมาหรือโอนคืนให้ ถ้ายังไม่ได้โอน ห้ามโอนเงิน กรุณาสั่งใหม่",
        "If you have already paid, send your slip below within 24 hours. The shop will check it and either bring your order back or return your money. If you have not paid, do not transfer money; please order again.",
      ),
      contact: true,
    };
  }
  if (payment.order_status === "CANCELLED" && payment.status === "UNDER_REVIEW") {
    return {
      tone: "info",
      title: t("ร้านกำลังตรวจสอบสลิปที่ส่งมาหลังหมดเวลา", "The shop is checking the slip you sent after the time ran out"),
      detail: t(
        "ออเดอร์ถูกยกเลิกแล้ว ถ้าร้านพบว่าเงินเข้าบัญชี ร้านจะนำออเดอร์กลับมาหรือโอนเงินคืนให้ คุณจะได้รับข้อความทาง LINE",
        "The order was cancelled. If the shop finds the money in its account, it will bring your order back or return your money. You will get a LINE message.",
      ),
      contact: true,
    };
  }
  if (payment.order_status === "CANCELLED" && payment.status === "REJECTED" && payment.late_slip_sent) {
    return {
      tone: "bad",
      title: t("ออเดอร์ถูกยกเลิก", "The order was cancelled"),
      detail: payment.rejection_reason
        ? t(`ร้านแจ้งว่า: ${payment.rejection_reason} หากมีข้อสงสัยติดต่อร้าน`, `The shop says: ${payment.rejection_reason} Contact the shop if you have questions.`)
        : t("หากชำระเงินแล้ว ติดต่อร้านเพื่อตรวจสอบและขอคืนเงิน", "If you have already paid, please contact the shop to check and request a refund."),
      contact: true,
    };
  }
  if (payment.order_status === "CANCELLED") {
    return { tone: "bad", title: t("ออเดอร์ถูกยกเลิก", "The order was cancelled"), detail: t("หากชำระเงินแล้ว ติดต่อร้านเพื่อตรวจสอบและขอคืนเงิน", "If you have already paid, please contact the shop to check and request a refund."), contact: true };
  }
  switch (payment.status) {
    case "PAID":
      return {
        tone: "ok",
        title: t("ชำระเงินเรียบร้อย", "Payment received"),
        detail: `${t("ร้านตรวจสอบยอดเข้าแล้ว สถานะคำสั่งซื้อ", "The shop has verified your payment. Order status")}: ${statusText(payment.order_status)}`,
      };
    case "UNDER_REVIEW":
      return {
        tone: "info",
        title: t("ร้านกำลังตรวจสอบสลิปของคุณ", "The shop is checking your slip"),
        detail: t("สลิปเป็นเพียงหลักฐาน คำสั่งซื้อจะยืนยันเมื่อร้านตรวจสอบว่าเงินเข้าบัญชีครบถ้วนแล้ว", "A slip is only evidence. Your order is confirmed once the shop has verified the full amount arrived."),
      };
    case "REJECTED":
      return {
        tone: "bad",
        title: t("ร้านยังตรวจสอบการชำระเงินไม่ผ่าน", "The shop could not verify your payment"),
        detail: payment.rejection_reason
          ? t(`เหตุผลจากร้าน: ${payment.rejection_reason} — กรุณาแนบสลิปใหม่หรือติดต่อร้าน`, `Reason from the shop: ${payment.rejection_reason} — please attach a new slip or contact the shop.`)
          : t("กรุณาแนบสลิปใหม่หรือติดต่อร้าน", "Please attach a new slip or contact the shop."),
      };
    case "REFUNDED":
    case "PARTIALLY_REFUNDED":
      return { tone: "info", title: t("มีการคืนเงิน", "A refund was made"), detail: t("กรุณาติดต่อร้านหากต้องการสอบถามรายละเอียด", "Please contact the shop if you have questions.") };
    default:
      return {
        tone: "wait",
        title: t("รอชำระเงิน", "Awaiting payment"),
        detail: t("ชำระเงินเต็มจำนวนผ่าน PromptPay ด้านล่าง คำสั่งซื้อจะยืนยันเมื่อร้านตรวจสอบเงินเข้าแล้ว", "Pay the full amount by PromptPay below. Your order is confirmed once the shop has verified the money."),
      };
  }
}

/** A QR box that opens larger in a sheet when tapped, so a banking app can scan it more easily. */
function ZoomableQr(props: { title: string; render: (big: boolean) => React.ReactNode }) {
  const { tr } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={tr("ขยาย QR", "Enlarge the QR code")}
        className="mx-auto block cursor-zoom-in rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        {props.render(false)}
      </button>
      <p className="text-sm text-subtle-foreground">{tr("แตะที่ QR เพื่อขยาย", "Tap the QR code to enlarge")}</p>
      <CustomerSheet open={open} title={props.title} onClose={() => setOpen(false)}>
        <div className="flex justify-center py-2">{props.render(true)}</div>
      </CustomerSheet>
    </>
  );
}

/**
 * "Save the QR to this phone": the customer usually opens the shop in LINE on the
 * same phone as the banking app, so they save the picture and choose it from the
 * photo album inside the banking app.
 */
function SaveQrButton(props: { getImage: () => Promise<Blob>; orderNumber: number | null }) {
  const { tr } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const png = await toPngBlob(await props.getImage());
      const how = await saveQrBlob(png, qrFileName(props.orderNumber));
      setMessage(how === "downloaded" ? tr("บันทึกรูป QR แล้ว", "QR image saved") : null);
    } catch {
      setMessage(tr("บันทึกไม่สำเร็จ ลองกดค้างที่ QR แล้วเลือกบันทึกรูป", "Could not save. Try pressing and holding the QR code, then choose Save image."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void save()}
        disabled={busy}
        className="w-full max-w-xs mx-auto min-h-[48px] px-4 rounded-xl border border-brand text-brand bg-white hover:bg-surface-muted text-sm font-semibold disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        {busy ? tr("กำลังบันทึก…", "Saving…") : tr("บันทึก QR ลงเครื่อง", "Save QR to this phone")}
      </button>
      <p role="status" className="text-sm text-muted-foreground">
        {message ?? tr("จ่ายบนมือถือเครื่องนี้: บันทึก QR แล้วเปิดแอปธนาคาร เลือกสแกนจากรูป/อัลบั้ม", "Paying on this phone? Save the QR, then open your banking app and choose a picture from your album.")}
      </p>
    </div>
  );
}

function ShopQr({ view }: { view: CustomerPaymentView }) {
  const { tr } = useLanguage();
  const promptpay = view.promptpay;
  const payload = promptpay?.qr_payload ?? null;
  const svg = useMemo(() => (payload ? qrSvg(payload) : null), [payload]);
  if (!promptpay) return null;
  return (
    <div className="space-y-3 text-center">
      {svg ? (
        <ZoomableQr
          title={tr(`QR PromptPay ของร้าน ${formatBaht(view.payment.amount_satang)}`, `Shop PromptPay QR ${formatBaht(view.payment.amount_satang)}`)}
          render={(big) => (
            <div
              role="img"
              // DEMO CHANGE: says it is a sample QR.
              aria-label={tr(`QR ตัวอย่าง สแกนจ่ายไม่ได้ ยอด ${formatBaht(view.payment.amount_satang)}`, `Sample QR that cannot be paid, ${formatBaht(view.payment.amount_satang)}`)}
              className={`${big ? "w-full max-w-xs aspect-square" : "w-56 h-56 sm:w-64 sm:h-64"} rounded-xl border border-border-subtle bg-white p-2 [&>svg]:w-full [&>svg]:h-full`}
              // Drawn locally from the server's PromptPay payload; contains no external content.
              // DEMO CHANGE: the demo server's payload is a plain sample text.
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          )}
        />
      ) : null}
      <p className="text-xl font-bold tabular-nums text-brand">{formatBaht(view.payment.amount_satang)}</p>
      {/* DEMO CHANGE: the sample QR holds a "cannot be paid" text, not a PromptPay payload. */}
      <p className="text-sm font-semibold text-danger-strong">
        {tr("QR ตัวอย่าง สแกนจ่ายไม่ได้ ไม่มีบัญชีจริง ห้ามโอนเงิน", "Sample QR: it cannot be paid and has no real account. Do not transfer money.")}
      </p>
      {svg ? (
        <SaveQrButton
          orderNumber={view.payment.order_number}
          getImage={async () => new Blob([svg], { type: "image/svg+xml" })}
        />
      ) : null}
      <p className="text-sm text-muted-foreground">
        PromptPay {promptpay.id_display}
        {promptpay.account_name ? ` · ${promptpay.account_name}` : ""}
      </p>
    </div>
  );
}

/** After payment: where the order is, in four dots (confirmed, preparing, ready, done). */
const TIMELINE_STAGES = ["CONFIRMED", "PREPARING", "READY_FOR_HANDOFF", "COMPLETED"] as const;

function OrderTimeline({ status, pickup }: { status: string; pickup: boolean }) {
  const { tr } = useLanguage();
  const labels = [
    tr("ยืนยันแล้ว", "Confirmed"),
    tr("กำลังเตรียม", "Preparing"),
    pickup ? tr("พร้อมรับ", "Ready") : tr("พร้อมส่ง", "Ready to go"),
    pickup ? tr("รับแล้ว", "Collected") : tr("ส่งแล้ว", "Delivered"),
  ];
  const current = TIMELINE_STAGES.indexOf(status as (typeof TIMELINE_STAGES)[number]);
  if (current < 0) return null;
  return (
    <ol aria-label={tr("สถานะออเดอร์", "Order progress")} className="flex items-start">
      {labels.map((label, i) => {
        const done = i < current || status === "COMPLETED";
        const active = i === current && status !== "COMPLETED";
        return (
          <li key={label} aria-current={active ? "step" : undefined} className="flex-1 min-w-0 text-center">
            <div className="flex items-center">
              <span className={`h-0.5 flex-1 ${i === 0 ? "bg-transparent" : done || active ? "bg-matcha" : "bg-divider"}`} />
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-sm transition-colors duration-300 ${
                  done ? "border-brand bg-brand text-white" : active ? "border-brand bg-white text-brand ring-4 ring-brand/15" : "border-border-strong bg-white text-subtle-foreground"
                }`}
              >
                {done ? <CheckIcon className="h-4 w-4" /> : i + 1}
              </span>
              <span className={`h-0.5 flex-1 ${i === labels.length - 1 ? "bg-transparent" : done ? "bg-matcha" : "bg-divider"}`} />
            </div>
            <span className={`mt-1 block px-0.5 text-sm leading-tight ${active ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** One bar for the whole 15 minutes the order can wait for payment; turns red in the last 3 minutes. */
function OrderDeadline({ payBy, offsetMs }: { payBy: string; offsetMs: number }) {
  const { tr } = useLanguage();
  const total = 15 * 60;
  const seconds = useCountdown(payBy, offsetMs);
  if (seconds === null || Number.isNaN(Date.parse(payBy))) return null;
  const urgent = seconds < 180;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className={urgent ? "font-semibold text-danger-strong" : "text-muted-foreground"}>
          {seconds === 0 ? tr("หมดเวลาชำระเงินแล้ว", "Payment time is up") : tr("ชำระภายใน", "Pay within")}
        </span>
        <span className={`tabular-nums font-semibold ${urgent ? "text-danger-strong" : "text-foreground"}`}>{formatCountdown(seconds)}</span>
      </div>
      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-divider" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(seconds, total)} aria-label={tr("เวลาที่เหลือในการชำระเงิน", "Time left to pay")}>
        <div className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${urgent ? "bg-danger-vivid" : "bg-matcha"}`} style={{ width: `${Math.min(100, (seconds / total) * 100)}%` }} />
      </div>
    </div>
  );
}

export function PaymentView(props: { orderId: string; onReturnToStore: () => void; onOpenMember: () => void; onReorder?: (order: CustomerOrderView) => void }) {
  const { orderId } = props;
  const { lang, tr } = useLanguage();
  const [payment, setPayment] = useState<CustomerPaymentView | null>(null);
  const [order, setOrder] = useState<CustomerOrderView | null>(null);
  // Server clock minus this device's clock; keeps the countdowns right even when the phone's clock is off.
  const [offsetMs, setOffsetMs] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [slipOpen, setSlipOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);
  // One key per selected file; a retry of the same upload reuses it.
  const proofKey = useRef<string | null>(null);

  const acceptPayment = useCallback((data: CustomerPaymentView, sentAt: number) => {
    const serverMs = Date.parse(data.server_time);
    setOffsetMs(Number.isNaN(serverMs) ? 0 : serverMs - (sentAt + Date.now()) / 2);
    setPayment(data);
  }, []);

  const refresh = useCallback(async () => {
    const sentAt = Date.now();
    // The order is read again too, so the tracking link and later steps show up after payment.
    const [result, orderResult] = await Promise.all([fetchPayment(orderId), fetchOrder(orderId)]);
    if (orderResult.ok) setOrder(orderResult.data.order);
    if (result.ok) {
      acceptPayment(result.data, sentAt);
      setLoadError(null);
    } else {
      setLoadError(describeOrderError(result.error, lang));
    }
    return result.ok ? result.data : null;
  }, [orderId, lang, acceptPayment]);

  useEffect(() => {
    let cancelled = false;
    fetchOrder(orderId).then((result) => {
      if (!cancelled && result.ok) setOrder(result.data.order);
    });
    return () => {
      cancelled = true;
    };
  }, [orderId, lang]);

  useEffect(() => {
    let cancelled = false;
    const sentAt = Date.now();
    fetchPayment(orderId).then((result) => {
      if (cancelled) return;
      if (result.ok) acceptPayment(result.data, sentAt);
      else setLoadError(describeOrderError(result.error, lang));
    });
    return () => {
      cancelled = true;
    };
  }, [orderId, lang, acceptPayment]);

  const status = payment?.payment.status;
  const orderStatus = payment?.payment.order_status;
  // Keep following the order after payment (preparing, ready, delivered) until it ends.
  const polling = Boolean(payment) && orderStatus !== "COMPLETED" && orderStatus !== "CANCELLED";
  const pollMs = status === "PENDING" || status === "UNDER_REVIEW" ? POLL_MS : POLL_AFTER_PAID_MS;
  useEffect(() => {
    if (!polling) return;
    const timer = window.setInterval(() => {
      void refresh();
    }, pollMs);
    return () => window.clearInterval(timer);
  }, [polling, pollMs, refresh]);

  // Back from the banking app: check the status straight away instead of waiting for the next poll.
  useEffect(() => {
    if (!polling) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [polling, refresh]);

  async function handleUpload() {
    if (!file) return;
    if (file.size > MAX_PROOF_BYTES) {
      setUploadError(describeOrderError({ status: 413, code: "REQUEST_TOO_LARGE" }, lang));
      return;
    }
    proofKey.current ??= newIdempotencyKey();
    setUploading(true);
    setUploadError(null);
    const result = await uploadPaymentProof(orderId, file, proofKey.current);
    setUploading(false);
    if (!result.ok) {
      setUploadError(describeOrderError(result.error, lang));
      return;
    }
    setFile(null);
    proofKey.current = null;
    setSlipOpen(false);
    await refresh();
  }

  // DEMO CHANGE: draws the sample slip for the "แนบสลิปตัวอย่าง" button (new).
  async function attachSampleSlip() {
    if (!payment) return;
    try {
      const slip = await drawSampleSlip({
        orderNumber: payment.payment.order_number,
        amountSatang: payment.payment.amount_satang,
        shopName: SHOP_INFO.name,
        at: new Date(),
      });
      setFile(slip);
      proofKey.current = null;
      setUploadError(null);
    } catch {
      setUploadError(tr("วาดสลิปตัวอย่างไม่สำเร็จ กรุณาเลือกรูปแทน", "Could not draw the sample slip. Please choose a picture instead."));
    }
  }

  if (!payment) {
    return (
      <div className="max-w-xl mx-auto w-full px-4 py-16 text-center text-sm text-muted-foreground">
        {loadError ? (
          <div className="space-y-3">
            <p role="alert" className="text-danger-strong">
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="min-h-[44px] px-5 rounded-xl bg-brand text-white text-sm font-medium cursor-pointer"
            >
              {tr("ลองใหม่", "Retry")}
            </button>
          </div>
        ) : (
          <ListSkeleton label={tr("กำลังโหลดข้อมูลการชำระเงิน…", "Loading payment details…")} rows={2} />
        )}
      </div>
    );
  }

  async function handleCancel() {
    if (cancelling) return;
    setCancelling(true);
    setCancelError(null);
    const result = await cancelOrder(orderId);
    setCancelling(false);
    if (!result.ok) {
      setCancelError(
        result.error.status === 409
          ? tr("ยกเลิกไม่ได้แล้ว (อาจส่งสลิปหรือชำระเงินไปแล้ว) กรุณาตรวจสอบสถานะ", "This order can no longer be cancelled (a slip was sent or it was paid). Please check its status.")
          : tr("ยกเลิกไม่สำเร็จ กรุณาลองใหม่", "Could not cancel. Please try again."),
      );
    } else {
      setConfirmCancel(false);
    }
    await refresh();
  }

  const banner = bannerFor(payment, order?.delivery?.method === "PICKUP", lang);
  const awaiting = payment.payment.order_status === "AWAITING_PAYMENT";
  const canPay = awaiting && (payment.payment.status === "PENDING" || payment.payment.status === "REJECTED");

  return (
    <div className="max-w-xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-8 pb-16 space-y-5">
      <section className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">{tr("หมายเลขคำสั่งซื้อ", "Order number")}</p>
            <h2 className="text-xl font-bold text-foreground tabular-nums">#{payment.payment.order_number}</h2>
          </div>
          <div className="text-right">
            <p className="text-sm text-muted-foreground">{tr("ยอดที่ต้องชำระ", "Total to pay")}</p>
            <p className="text-xl font-bold text-brand tabular-nums">{formatBaht(payment.payment.amount_satang)}</p>
          </div>
        </div>
        {canPay && payment.pay_by ? <OrderDeadline payBy={payment.pay_by} offsetMs={offsetMs} /> : null}
      </section>

      {canPay ? (
        <section className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-foreground">{tr("ชำระเงินผ่าน PromptPay", "Pay by PromptPay")}</h3>

          {payment.promptpay ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">{tr("โอนผ่าน QR ของร้านแล้วแนบสลิป", "Transfer with the shop’s QR and attach your slip")}</p>
              <ShopQr view={payment} />
            </div>
          ) : null}

          {!payment.promptpay ? (
            <p role="alert" className="text-sm text-warning">
              {tr("ร้านยังไม่ได้เปิดช่องทางชำระเงินออนไลน์ กรุณาติดต่อร้านเพื่อชำระเงิน", "The shop has not enabled online payment yet. Please contact the shop to pay.")}
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-4">
        {payment.payment.order_status !== "CANCELLED" ? (
          <PaymentSteps
            allDone={payment.payment.status === "PAID"}
            current={payment.payment.status === "UNDER_REVIEW" ? 4 : 3}
          />
        ) : null}

        {payment.payment.status === "PAID" && payment.payment.order_status !== "CANCELLED" ? (
          <OrderTimeline status={payment.payment.order_status} pickup={order?.delivery?.method === "PICKUP"} />
        ) : null}

        <div role="status" aria-live="polite" className={`rounded-xl border p-4 ${TONE[banner.tone]}`}>
          <p className="font-display text-sm sm:text-base font-semibold flex items-center gap-1.5">
            {banner.tone === "ok" ? <CheckIcon className="w-4 h-4 animate-pop" /> : null}
            {banner.title}
          </p>
          <p className="text-sm mt-1 leading-relaxed opacity-90">{banner.detail}</p>
          {banner.contact ? (
            // DEMO CHANGE: plain text instead of the real call and LINE chat links (the sample shop has neither).
            <p className="text-sm mt-2">
              {tr("ในแอปจริงมีปุ่มโทรหาร้านและแชท LINE ร้านตรงนี้ (ร้านตัวอย่างไม่มีเบอร์และ LINE จริง)", "In the real app, buttons to call the shop and chat on LINE show here (the sample shop has no real number or LINE).")}
            </p>
          ) : null}
        </div>
        {payment.payment.status === "PAID" && payment.payment.order_status !== "CANCELLED" ? (
          <LoyaltyInvite orderId={props.orderId} onOpenMember={props.onOpenMember} />
        ) : null}
        {order?.delivery?.tracking_url && order.delivery.tracking_url.startsWith("https://") ? (
          <div className="rounded-xl border border-border-subtle bg-white p-4 space-y-2">
            <p className="font-display text-sm font-semibold text-foreground">{tr("ติดตามการจัดส่ง", "Track your delivery")}</p>
            <p className="text-sm text-muted-foreground">{tr("เปิดดูตำแหน่งไรเดอร์และสถานะการส่งของออเดอร์นี้ได้ที่ลิงก์ด้านล่าง", "Open the link below to see the rider's location and the delivery status of this order.")}</p>
            <a
              className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-brand text-white text-sm font-semibold"
              href={order.delivery.tracking_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {tr("ติดตามการจัดส่ง", "Track your delivery")}
            </a>
          </div>
        ) : null}
        {loadError ? (
          <p role="alert" className="text-sm text-warning">
            {tr("อัปเดตสถานะไม่ได้ชั่วคราว ระบบจะลองใหม่อัตโนมัติ", "Status could not be updated for now. We will retry automatically.")}
          </p>
        ) : null}
      </section>

      {/* DEMO CHANGE: the shop-side panel (new), so the visitor can move the order as staff would. */}
      <DemoShopControls orderId={orderId} orderStatus={payment.payment.order_status} amountSatang={payment.payment.amount_satang} onChanged={refresh} />

      {payment.payment.can_submit_proof ? (
        <section className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-base font-semibold text-foreground">{tr("แนบสลิปการโอน", "Attach your transfer slip")}</h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {payment.payment.late_slip_allowed
              ? tr(
                  "ส่งได้ 1 ครั้ง ภายใน 24 ชั่วโมงหลังออเดอร์ถูกยกเลิก รองรับรูป JPEG, PNG, WebP ไม่เกิน 5 MB ร้านจะตรวจสอบเงินเข้าบัญชีก่อนนำออเดอร์กลับมาหรือโอนคืน",
                  "You can send one slip within 24 hours of the cancellation. JPEG, PNG or WebP images up to 5 MB. The shop checks the money arrived before bringing the order back or returning your money.",
                )
              : tr(
                  "ใช้เมื่อโอนผ่าน QR ของร้าน รองรับรูป JPEG, PNG, WebP ไม่เกิน 5 MB ร้านจะตรวจสอบเงินเข้าบัญชีก่อนยืนยันคำสั่งซื้อ",
                  "Use this when you transfer with the shop’s QR. JPEG, PNG or WebP images up to 5 MB. The shop checks the money arrived before confirming your order.",
                )}
          </p>
          <button
            type="button"
            onClick={() => setSlipOpen(true)}
            className="w-full min-h-[48px] rounded-xl border border-brand text-brand bg-white hover:bg-brand-faint text-sm font-semibold cursor-pointer"
          >
            {file ? tr(`แนบสลิปแล้ว: ${file.name}`, `Slip chosen: ${file.name}`) : tr("แนบสลิป", "Attach slip")}
          </button>
          <CustomerSheet
            open={slipOpen}
            title={tr("แนบสลิปการโอน", "Attach your transfer slip")}
            onClose={() => setSlipOpen(false)}
            footer={
              file ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => {
                      setFile(null);
                      proofKey.current = null;
                      setUploadError(null);
                    }}
                    className="min-h-[48px] rounded-xl border border-border-strong bg-white disabled:opacity-60 text-foreground text-sm font-semibold cursor-pointer"
                  >
                    {tr("เลือกรูปอื่น", "Choose another")}
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => void handleUpload()}
                    className="min-h-[48px] rounded-xl bg-brand disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    {uploading ? tr("กำลังส่งสลิป…", "Sending slip…") : tr("ยืนยันอัปโหลด", "Confirm upload")}
                  </button>
                </div>
              ) : null
            }
          >
            <div className="space-y-3">
              {previewUrl ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">{tr("ตรวจสอบสลิปก่อนส่ง", "Check your slip before sending")}</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={previewUrl} alt={tr("ตัวอย่างสลิปที่เลือก", "Preview of the chosen slip")} className="w-full max-h-[55vh] object-contain rounded-xl border border-border-subtle bg-background" />
                  <p className="text-sm text-muted-foreground">{file?.name}</p>
                </div>
              ) : (
                <>
                  <label htmlFor="proof-file" className="block text-sm font-medium text-foreground">
                    {tr("เลือกรูปสลิป", "Choose the slip image")}
                  </label>
                  <input
                    id="proof-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      setFile(e.target.files?.[0] ?? null);
                      proofKey.current = null;
                      setUploadError(null);
                    }}
                    className="block w-full text-sm text-body-foreground file:mr-3 file:min-h-[44px] file:px-4 file:rounded-xl file:border file:border-border-strong file:bg-background file:text-sm file:font-medium"
                  />
                  {/* DEMO CHANGE: a drawn sample slip for visitors without a real one; it goes through the real upload. */}
                  <button
                    type="button"
                    onClick={() => void attachSampleSlip()}
                    className="w-full min-h-[48px] rounded-xl border border-dashed border-border-strong bg-background text-foreground text-sm font-semibold cursor-pointer"
                  >
                    {tr("แนบสลิปตัวอย่าง", "Attach a sample slip")}
                  </button>
                  <p className="text-sm text-muted-foreground">
                    {tr("เดโม่: วาดสลิปตัวอย่างที่ไม่ใช่การโอนเงินจริง แล้วส่งตามขั้นตอนจริง", "Demo: draws a sample slip that is not a real transfer, then sends it the real way.")}
                  </p>
                </>
              )}
              {uploadError ? (
                <p role="alert" className="text-sm text-danger flex items-start gap-1.5">
                  <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </p>
              ) : null}
            </div>
          </CustomerSheet>
        </section>
      ) : null}

      {order ? (
        <section className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-3 text-sm">
          <h3 className="font-display text-base font-semibold text-foreground">{tr("รายการสั่งซื้อ", "Your order")}</h3>
          <ul className="space-y-2">
            {order.lines.map((line, index) => (
              <li key={index} className="flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">
                    {displayName(line.product_name, line.product_name_en)} × {line.quantity}
                  </p>
                  {line.options.length > 0 ? (
                    <p className="text-sm text-subtle-foreground">{line.options.map((o) => displayName(o.option_name, o.option_name_en)).join(" · ")}</p>
                  ) : null}
                  {line.customer_note ? (
                    <p className="text-sm text-body-foreground break-words">{tr("หมายเหตุ", "Note")}: {line.customer_note}</p>
                  ) : null}
                </div>
                <span className="tabular-nums shrink-0">{formatBaht(line.line_total_satang)}</span>
              </li>
            ))}
          </ul>
          <div className="pt-3 border-t border-divider space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{tr("ยอดรวมสินค้า", "Items subtotal")}</span>
              <span className="tabular-nums">{formatBaht(order.item_subtotal_satang)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{tr("ค่าจัดส่ง", "Delivery fee")}</span>
              <span className="tabular-nums">
                {order.delivery_fee_satang === 0 ? tr("฿0 (ฟรี)", "฿0 (free)") : formatBaht(order.delivery_fee_satang)}
              </span>
            </div>
            {order.discount_satang > 0 ? (
              <div className="flex justify-between text-brand">
                <span>{tr("ส่วนลด", "Discount")}{order.promo_code ? ` (${order.promo_code})` : ""}</span>
                <span className="tabular-nums">-{formatBaht(order.discount_satang)}</span>
              </div>
            ) : null}
            <div className="flex justify-between font-semibold">
              <span>{tr("ยอดชำระสุทธิ", "Total paid")}</span>
              <span className="tabular-nums">{formatBaht(order.total_satang)}</span>
            </div>
          </div>
          <div className="pt-3 border-t border-divider text-sm text-muted-foreground space-y-0.5">
            <p>
              {order.delivery?.method === "PICKUP" ? tr("ผู้สั่ง", "Ordered by") : tr("ผู้รับ", "Recipient")}: {order.recipient.name} · {order.recipient.phone}
            </p>
            {order.delivery?.method === "PICKUP" ? (
              <>
                <p>{tr("รับที่ร้าน", "Pickup at")}: {order.recipient.address}</p>
                {/* DEMO CHANGE: the sample shop's prepTimeText holds the demo notice, so the real wording's time is written out. */}
                <p>{tr("ไม่ต้องนัดเวลา ชงสด 10–15 นาที มารับได้เมื่อร้านแจ้งว่าพร้อม", "No appointment needed. Drinks are made fresh in 10–15 minutes; collect when the shop says it is ready.")}</p>
                {/* DEMO CHANGE: no "View the shop on Google Maps" link; the sample shop is on a drawn map only. */}
                <p>{tr("ในแอปจริงมีปุ่มดูหมุดร้านใน Google Maps ตรงนี้", "In the real app, a button to view the shop on Google Maps shows here.")}</p>
              </>
            ) : (
              <>
                <p>{order.recipient.address}</p>
                <p>
                  {tr("การส่งมอบ", "Handoff")}:{" "}
                  {order.recipient.handoff_method === "HAND_TO_RECIPIENT" ? tr("ส่งถึงมือผู้รับโดยตรง", "Hand to the recipient") : tr("วางไว้ตามจุดที่ระบุ", "Leave at the location")}
                </p>
              </>
            )}
          </div>
        </section>
      ) : null}

      {payment.payment.can_cancel ? (
        <div className="text-center">
          <button
            type="button"
            onClick={() => {
              setCancelError(null);
              setConfirmCancel(true);
            }}
            className="min-h-[44px] px-3 text-sm text-muted-foreground underline cursor-pointer"
          >
            {tr("ยกเลิกออเดอร์", "Cancel this order")}
          </button>
          <CustomerSheet
            open={confirmCancel}
            title={tr("ยกเลิกคำสั่งซื้อ", "Cancel this order")}
            onClose={() => {
              if (!cancelling) setConfirmCancel(false);
            }}
            footer={
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => void handleCancel()}
                  className="min-h-[48px] px-4 rounded-xl bg-danger disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {cancelling ? tr("กำลังยกเลิก…", "Cancelling…") : tr("ยืนยันยกเลิกคำสั่งซื้อ", "Yes, cancel the order")}
                </button>
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => setConfirmCancel(false)}
                  className="min-h-[48px] px-4 rounded-xl border border-border-strong bg-white text-sm font-medium cursor-pointer"
                >
                  {tr("ไม่ยกเลิก", "Keep order")}
                </button>
              </div>
            }
          >
            <p className="text-sm text-muted-foreground leading-relaxed text-left">
              {tr(
                "คำสั่งซื้อจะส่งถึงร้านเมื่อคุณชำระเงินและแนบสลิปแล้วเท่านั้น หากไม่ต้องการสั่งแล้ว ยกเลิกได้ที่นี่ (ยกเลิกไม่ได้หลังแนบสลิป) ห้ามโอนเงินหลังยกเลิก",
                "Your order only reaches the shop after you pay and attach a slip. If you no longer want it, cancel here (not possible after a slip is sent). Do not transfer money after cancelling.",
              )}
            </p>
            {cancelError ? (
              <p role="alert" className="text-sm text-danger mt-3 text-left">
                {cancelError}
              </p>
            ) : null}
          </CustomerSheet>
        </div>
      ) : null}

      {order && props.onReorder && order.lines.some((line) => line.product_id) ? (
        <button
          type="button"
          onClick={() => props.onReorder?.(order)}
          className="w-full min-h-[48px] px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold transition-colors cursor-pointer"
        >
          {tr("สั่งซ้ำออเดอร์นี้", "Order this again")}
        </button>
      ) : null}

      <button
        type="button"
        onClick={props.onReturnToStore}
        className="w-full min-h-[44px] px-4 rounded-xl border border-border-strong bg-white hover:bg-surface-muted text-sm font-medium text-body-foreground transition-colors cursor-pointer"
      >
        {tr("กลับไปหน้าเมนู", "Back to the menu")}
      </button>
    </div>
  );
}
