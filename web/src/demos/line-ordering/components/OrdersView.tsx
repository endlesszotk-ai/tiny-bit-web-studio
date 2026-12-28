"use client";

// Copied as is from Line-direct-order @ 3aad793 web/src/components/OrdersView.tsx
// (only the import paths point into the demo folder). See ../SOURCE.md.

import { ListSkeleton } from "@/demos/line-ordering/components/Skeletons";
import React, { useEffect, useState } from "react";
import {
  describeOrderError,
  describeOrderState,
  fetchOrders,
  orderNeedsPayment,
  type CustomerOrderSummary,
} from "@/demos/line-ordering/lib/customer-orders/client";
import { formatBaht } from "@/demos/line-ordering/lib/format";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";
import { numberLocale, type Language } from "@/demos/line-ordering/lib/i18n/language";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; orders: CustomerOrderSummary[] };

function formatWhen(iso: string, lang: Language): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(numberLocale(lang), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
}

const PROGRESS_STAGES = ["CONFIRMED", "PREPARING", "READY_FOR_HANDOFF", "COMPLETED"] as const;

/** Four-segment bar for a paid order that is still moving (confirmed → preparing → ready → done). */
function OrderProgress({ status, paymentStatus }: { status: string; paymentStatus: string | null }) {
  const { tr } = useLanguage();
  const index = PROGRESS_STAGES.indexOf(status as (typeof PROGRESS_STAGES)[number]);
  if (index < 0 || status === "COMPLETED" || paymentStatus === null) return null;
  const labels = [tr("ยืนยันแล้ว", "Confirmed"), tr("กำลังเตรียม", "Preparing"), tr("พร้อมแล้ว", "Ready"), tr("เสร็จสิ้น", "Done")];
  return (
    <span
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={PROGRESS_STAGES.length}
      aria-valuenow={index + 1}
      aria-valuetext={labels[index]}
      className="mt-3 flex gap-1.5"
    >
      {PROGRESS_STAGES.map((stage, i) => (
        <span key={stage} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= index ? "bg-matcha" : "bg-border-subtle"}`} />
      ))}
    </span>
  );
}

/** M8c: the signed-in customer's own recent orders; tapping one opens its status/payment screen. */
export function OrdersView(props: { onOpenOrder: (orderId: string) => void; onReturnToStore: () => void; signedIn: boolean }) {
  const { lang, tr } = useLanguage();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!props.signedIn) return;
    let cancelled = false;
    fetchOrders().then((result) => {
      if (cancelled) return;
      setState(
        result.ok
          ? { status: "ready", orders: result.data.orders }
          : { status: "error", message: describeOrderError(result.error, lang) },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [props.signedIn, attempt, lang]);

  // Quiet refresh: every 30 s while an order is still in progress and the tab is visible, and when the
  // customer returns to the app. A failed refresh keeps the last good list on screen.
  const hasActive = state.status === "ready" && state.orders.some((o) => o.status !== "COMPLETED" && o.status !== "CANCELLED");
  useEffect(() => {
    if (!props.signedIn || !hasActive) return;
    let cancelled = false;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      fetchOrders().then((result) => {
        if (!cancelled && result.ok) setState({ status: "ready", orders: result.data.orders });
      });
    };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [props.signedIn, hasActive]);

  if (!props.signedIn) {
    return (
      <p role="status" className="max-w-md mx-auto w-full px-4 py-16 text-center text-sm text-muted-foreground">
        {tr("กรุณาเปิดร้านผ่าน LINE เพื่อดูคำสั่งซื้อของคุณ", "Please open the shop in LINE to see your orders.")}
      </p>
    );
  }
  if (state.status === "loading") {
    return (
      <ListSkeleton label={tr("กำลังโหลดคำสั่งซื้อ…", "Loading your orders…")} />
    );
  }
  if (state.status === "error") {
    return (
      <div className="max-w-md mx-auto w-full px-4 py-16 text-center">
        <p role="alert" className="text-sm text-danger-strong mb-4">{state.message}</p>
        <button
          type="button"
          onClick={() => {
            setState({ status: "loading" });
            setAttempt((n) => n + 1);
          }}
          className="min-h-[48px] px-6 rounded-xl bg-brand text-white text-sm font-medium cursor-pointer"
        >
          {tr("ลองใหม่", "Retry")}
        </button>
      </div>
    );
  }
  if (state.orders.length === 0) {
    return (
      <div className="max-w-md mx-auto w-full px-4 py-16 text-center">
        <p className="text-sm text-muted-foreground mb-4">{tr("ยังไม่มีคำสั่งซื้อ", "You have no orders yet.")}</p>
        <button
          type="button"
          onClick={props.onReturnToStore}
          className="min-h-[48px] px-6 rounded-xl bg-brand text-white text-sm font-medium cursor-pointer"
        >
          {tr("ไปเลือกเมนู", "Browse the menu")}
        </button>
      </div>
    );
  }
  return (
    <section aria-label={tr("คำสั่งซื้อของฉัน", "My orders")} className="max-w-md mx-auto w-full px-4 py-5 space-y-5">
      {[
        { key: "active", title: tr("กำลังดำเนินการ", "In progress"), list: state.orders.filter((o) => o.status !== "COMPLETED" && o.status !== "CANCELLED") },
        { key: "history", title: tr("ประวัติ", "History"), list: state.orders.filter((o) => o.status === "COMPLETED" || o.status === "CANCELLED") },
      ]
        .filter((g) => g.list.length > 0)
        .map((g) => (
          <div key={g.key} className="space-y-2">
            <h2 className="font-display text-base font-semibold text-foreground">{g.title}</h2>
            <ul className="space-y-3">
              {g.list.map((order) => {
                const needsPay = orderNeedsPayment(order.status, order.payment_status);
                const chip =
                  order.status === "CANCELLED"
                    ? "bg-danger-soft text-danger-strong"
                    : order.status === "COMPLETED"
                      ? "bg-surface-muted text-muted-foreground"
                      : needsPay
                        ? "bg-warning-soft text-warning"
                        : "bg-brand-soft text-brand";
                return (
                  <li key={order.order_id}>
                    <button
                      type="button"
                      onClick={() => props.onOpenOrder(order.order_id)}
                      className="w-full min-h-[64px] text-left rounded-2xl border border-border-subtle bg-white px-4 py-3 hover:bg-surface-muted cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-sm">{tr("คำสั่งซื้อ", "Order")} #{order.order_number}</span>
                        <span className="tabular-nums text-sm">{formatBaht(order.total_satang)}</span>
                      </span>
                      <span className="mt-1 block text-sm text-muted-foreground">
                        {formatWhen(order.created_at, lang)} · {order.item_count} {tr("รายการ", "items")}
                      </span>
                      <span className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-medium ${chip}`}>
                        {describeOrderState(order.status, order.payment_status, lang)}
                        {needsPay ? ` · ${tr("แตะเพื่อชำระเงิน", "Tap to pay")}` : ""}
                      </span>
                      <OrderProgress status={order.status} paymentStatus={order.payment_status} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
    </section>
  );
}
