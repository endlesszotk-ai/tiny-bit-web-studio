"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

import { useAdminConfirm } from "@/demos/kradok-pos/components/admin/AdminConfirmSheet";
import { primaryButton, secondaryButton } from "@/demos/kradok-pos/components/admin/admin-form-ui";
import { transitionAdminOrder } from "@/demos/kradok-pos/lib/admin-orders/client";
import { shopDate } from "@/demos/kradok-pos/lib/admin-reports/ranges";
import { formatBaht, parseBahtInput } from "@/demos/line-ordering/lib/format";
import { cancelPosOrder, confirmPosPayment, fetchPosOrder, fetchPosOrders } from "@/demos/kradok-pos/lib/pos/client";
import { backgroundRefreshDue, loadOrderPages, MAX_ORDER_PAGES, rollShopDay } from "@/demos/kradok-pos/lib/pos/order-list";
import { NEXT_STATUS, ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL, SERVICE_MODE_LABEL, describePosFailure, queueText } from "@/demos/kradok-pos/lib/pos/labels";
import { normalizeOrderSearch, POS_ORDER_PAGE_SIZE, type PosChannel, type PosOrderDetail, type PosOrderFilter, type PosOrderSummary } from "@/demos/kradok-pos/lib/pos/types";
// DEMO CHANGE: the real file imports OrderStatus from `lib/orders/types`, which is not copied; the LINE demo's copy of the same type is used.
import type { OrderStatus } from "@/demos/line-ordering/lib/customer-orders/client";

import type { PrintKind } from "./PosReceipt";

const FILTERS: Array<{ id: PosOrderFilter; label: string }> = [
  { id: "ACTIVE", label: "กำลังดำเนินการ" },
  { id: "AWAITING_PAYMENT", label: "รอชำระ" },
  { id: "COMPLETED", label: "เสร็จแล้ว" },
  { id: "CANCELLED", label: "ยกเลิก" },
  { id: "ALL", label: "ทั้งหมด" },
];

const STATUS_TONE: Record<string, string> = {
  AWAITING_PAYMENT: "bg-warning-soft text-warning",
  CONFIRMED: "bg-info-soft text-info",
  PREPARING: "bg-info-soft text-info",
  READY_FOR_HANDOFF: "bg-brand-soft text-brand",
  COMPLETED: "bg-surface-muted text-muted-foreground",
  CANCELLED: "bg-danger-soft text-danger-strong",
};

const chip = (on: boolean) =>
  `min-h-[48px] shrink-0 rounded-xl px-4 text-base cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
    on ? "bg-brand text-white font-semibold" : "border border-border-strong bg-white hover:bg-surface-muted"
  }`;

/**
 * Order list for the counter. "คิวออเดอร์" shows every channel (LINE, counter, platforms); open
 * bills and receipt history pass `counterOnly` (counter and platform orders keyed at the counter,
 * no LINE orders) and the status chips they offer. The counter acts only on its own orders.
 * Every filter (status, channel, counter only, day, search) runs on the server before its
 * 100-order page; "ดูเพิ่ม" loads the next page (S4).
 */
export function PosQueuePanel(props: {
  channels: PosChannel[];
  active: boolean;
  /** Filter to open on (read once, when the list is first shown). */
  initialFilter?: PosOrderFilter;
  /** Status chips to offer; default all. */
  filters?: readonly PosOrderFilter[];
  /** Leave out LINE orders (filtered on the server, before the page limit). */
  counterOnly?: boolean;
  /** Receipt history: pick a Bangkok day (today first) and search by order or queue number. */
  history?: boolean;
  /** Section label for screen readers. */
  label?: string;
  onPrint: (order: PosOrderDetail, kind: PrintKind) => void;
  /** Opens the delivery section, where LINE orders are handled. */
  onOpenDelivery?: () => void;
}) {
  const { channels, active, initialFilter, filters, counterOnly, history, label, onPrint, onOpenDelivery } = props;
  const { prompt, dialog } = useAdminConfirm();
  const chips = filters ? FILTERS.filter((f) => filters.includes(f.id)) : FILTERS;
  const [filter, setFilterState] = useState<PosOrderFilter>(initialFilter ?? chips[0]?.id ?? "ACTIVE");
  const [channelCode, setChannelState] = useState<string | null>(null);
  // Receipt history opens on today's receipts; "" = every day. "Today" moves on at midnight
  // (the shop is open 24 hours) and a list showing today follows it (`rollShopDay`).
  const [dates, setDates] = useState(() => {
    const today = shopDate(Date.now());
    return { today, day: history ? today : "" };
  });
  const { today, day } = dates;
  const [searchText, setSearchText] = useState("");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [search, setSearchState] = useState("");
  const [pages, setPages] = useState(1);
  const [orders, setOrders] = useState<PosOrderSummary[] | null>(null);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Only the newest load may write the list (a slow answer for an old filter is dropped).
  const loadSeq = useRef(0);
  // When the running load started (null = none): the 15-second and back-to-the-app refreshes skip
  // while it is fresh instead of piling up, and go ahead once it is stale (`backgroundRefreshDue`);
  // each request also gives up after 20 s, so one hanging request cannot freeze the queue.
  const loadingSince = useRef<number | null>(null);

  // A new filter starts again on its first page, with nothing from the old list on screen.
  const restart = () => {
    setPages(1);
    setOrders(null);
    setNextBefore(null);
    setError(null);
    setLoadingMore(false);
  };
  const setFilter = (next: PosOrderFilter) => {
    if (next === filter) return;
    setFilterState(next);
    restart();
  };
  const setChannelCode = (next: string | null) => {
    if (next === channelCode) return;
    setChannelState(next);
    restart();
  };
  const setDay = (next: string) => {
    if (next === day) return;
    setDates((d) => ({ ...d, day: next }));
    restart();
  };
  // At midnight: move "today" on, and a list on today to the new day.
  const rollDay = useCallback(() => {
    if (!history) return;
    const next = rollShopDay(dates, shopDate(Date.now()));
    if (next === dates) return;
    if (next.day !== dates.day) restart();
    setDates(next);
  }, [history, dates]);
  const applySearch = (next: string) => {
    // "007" as printed on the receipt finds queue 7.
    const clean = normalizeOrderSearch(next);
    if (clean === null) {
      setSearchError("ค้นได้เฉพาะเลขออเดอร์หรือเลขคิว (ตัวเลข)");
      return;
    }
    setSearchError(null);
    if (clean === search) return;
    setSearchState(clean);
    restart();
  };

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    loadingSince.current = Date.now();
    const result = await loadOrderPages((before) => fetchPosOrders(filter, channelCode, { counterOnly, day: day || null, search: search || null, before }), pages);
    if (seq !== loadSeq.current) return;
    loadingSince.current = null;
    setLoadingMore(false);
    if (!result.ok) {
      setError(describePosFailure(result));
      return;
    }
    setError(null);
    setOrders(result.value.orders);
    setNextBefore(result.value.next_before);
  }, [filter, channelCode, counterOnly, day, search, pages]);

  // Reload on filter change, every 15 s while visible, and when the tablet comes back to the app.
  useEffect(() => {
    if (!active) return;
    // DEMO CHANGE: the real eslint-disable comment for react-hooks/set-state-in-effect is left out (rule not in this repo's config). Initial load for the chosen filter.
    void load();
    // A background refresh first checks the day (midnight), then reloads unless a load is running.
    const refresh = () => {
      rollDay();
      if (backgroundRefreshDue(loadingSince.current, Date.now())) void load();
    };
    const timer = window.setInterval(refresh, 15_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, load, rollDay]);

  function loadMore() {
    if (nextBefore === null || pages >= MAX_ORDER_PAGES) return;
    setLoadingMore(true);
    setPages((p) => p + 1);
  }

  async function run(order: PosOrderSummary, action: () => Promise<{ ok: boolean; message?: string }>) {
    setBusyId(order.order_id);
    setNotice(null);
    const result = await action();
    setBusyId(null);
    if (!result.ok) setNotice(result.message ?? "ทำรายการไม่สำเร็จ");
    await load();
  }

  function receipt(order: PosOrderSummary, kind: PrintKind) {
    return run(order, async () => {
      const result = await fetchPosOrder(order.order_id);
      if (!result.ok) return { ok: false, message: describePosFailure(result) };
      onPrint(result.value.order, kind);
      return { ok: true };
    });
  }

  function confirmPaid(order: PosOrderSummary) {
    return run(order, async () => {
      let cash: number | null = null;
      let reference: string | null = null;
      if (order.payment_method === "CASH") {
        const text = await prompt({
          title: `รับเงินสด คิว ${queueText(order.queue_number)}`,
          message: `ยอดที่ต้องชำระ ${formatBaht(order.total_satang)} — กรอกจำนวนเงินที่รับมา (บาท)`,
          confirmLabel: "ยืนยันรับเงิน",
          input: { label: "รับเงินมา (บาท)", required: true, maxLength: 12 },
        });
        if (text === null) return { ok: true };
        cash = parseBahtInput(text);
        if (cash === null || cash === 0) return { ok: false, message: "กรอกจำนวนเงินที่รับเป็นตัวเลข" };
      } else {
        // A3: optional reference (last digits or time of the transfer) to check the round later.
        const text = await prompt({
          title: "ยืนยันรับเงิน",
          message: `เห็นเงิน ${formatBaht(order.total_satang)} เข้าในบัญชีร้านแล้วใช่หรือไม่?`,
          confirmLabel: "ยืนยัน",
          input: { label: "เลขอ้างอิงการโอน (ไม่บังคับ)", required: false, maxLength: 40, placeholder: "เช่น 4 ตัวท้าย หรือเวลาที่เงินเข้า" },
        });
        if (text === null) return { ok: true };
        reference = text.trim() || null;
      }
      const result = await confirmPosPayment(order.order_id, cash, reference);
      if (!result.ok) return { ok: false, message: describePosFailure(result) };
      if (result.value.change_satang > 0) setNotice(`ทอนเงิน ${formatBaht(result.value.change_satang)}`);
      return { ok: true };
    });
  }

  function cancel(order: PosOrderSummary) {
    return run(order, async () => {
      const reason = await prompt({
        title: `ยกเลิกคิว ${queueText(order.queue_number)}`,
        message: order.payment_status === "PAID" ? "ออเดอร์นี้ชำระแล้ว ระบบจะบันทึกการคืนเงินเต็มจำนวน (เฉพาะผู้จัดการ/เจ้าของร้าน)" : "ยกเลิกออเดอร์ที่ยังไม่ชำระ",
        confirmLabel: "ยกเลิกออเดอร์",
        tone: "danger",
        input: { label: "เหตุผล", required: true, maxLength: 300 },
      });
      if (reason === null) return { ok: true };
      const result = await cancelPosOrder(order.order_id, reason);
      if (!result.ok) return { ok: false, message: describePosFailure(result) };
      return { ok: true };
    });
  }

  function advance(order: PosOrderSummary, to: "PREPARING" | "READY_FOR_HANDOFF" | "COMPLETED") {
    return run(order, async () => {
      const result = await transitionAdminOrder(order.order_id, { expected_status: order.status as OrderStatus, to_status: to });
      return result.ok ? { ok: true } : { ok: false, message: describePosFailure(result) };
    });
  }

  const filterChannels = [...(counterOnly ? [] : [{ code: "LINE", name: "LINE" }]), ...channels.filter((c) => !counterOnly || c.kind !== "ONLINE").map((c) => ({ code: c.code, name: c.name }))];

  return (
    <section aria-label={label ?? "คิวออเดอร์"} className="space-y-4">
      {dialog}
      <div className="scroll-chips flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="สถานะออเดอร์">
        {chips.length > 1 ? chips.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)} className={chip(filter === f.id)}>
            {f.label}
          </button>
        )) : null}
        {chips.length > 1 ? <span className="mx-1 w-px shrink-0 bg-border-subtle" aria-hidden="true" /> : null}
        <button type="button" aria-pressed={channelCode === null} onClick={() => setChannelCode(null)} className={chip(channelCode === null)}>
          ทุกช่องทาง
        </button>
        {filterChannels.map((c) => (
          <button key={c.code} type="button" aria-pressed={channelCode === c.code} onClick={() => setChannelCode(c.code)} className={chip(channelCode === c.code)}>
            {c.name}
          </button>
        ))}
        <button type="button" onClick={() => void load()} className={`${secondaryButton} shrink-0`}>
          รีเฟรช
        </button>
      </div>

      {history ? (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-base">
            <span className="text-muted-foreground">วันที่ขาย</span>
            <input
              type="date"
              value={day}
              max={today}
              onChange={(e) => setDay(e.target.value)}
              className="min-h-[52px] rounded-xl border border-border-strong bg-white px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </label>
          <button type="button" aria-pressed={day === today} onClick={() => setDay(today)} className={chip(day === today)}>
            วันนี้
          </button>
          <button type="button" aria-pressed={day === ""} onClick={() => setDay("")} className={chip(day === "")}>
            ทุกวัน
          </button>
          <form
            role="search"
            className="flex min-w-[16rem] flex-1 items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              applySearch(searchText);
            }}
          >
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-base">
              <span className="text-muted-foreground">ค้นเลขออเดอร์หรือเลขคิว</span>
              <input
                type="search"
                inputMode="numeric"
                value={searchText}
                maxLength={12}
                placeholder="เช่น 1042 หรือ 7"
                onChange={(e) => {
                  setSearchText(e.target.value);
                  if (e.target.value.trim() === "") applySearch("");
                }}
                className="min-h-[52px] w-full rounded-xl border border-border-strong bg-white px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              />
            </label>
            <button type="submit" className={`${primaryButton} shrink-0`}>
              ค้นหา
            </button>
          </form>
        </div>
      ) : null}
      {history && searchError ? (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-base text-danger-strong">
          {searchError}
        </p>
      ) : null}
      {history && search ? (
        <p className="text-base text-muted-foreground">
          ผลค้นหาเลข {search}
          {day ? ` ในวันที่เลือก (เลขคิวเริ่มใหม่ทุกวัน)` : " ทุกวัน"}
        </p>
      ) : null}

      {notice ? (
        <p role="status" className="rounded-xl bg-info-soft px-4 py-3 text-base text-info">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-base text-danger-strong">
          {error}
        </p>
      ) : null}
      {orders === null && !error ? <p role="status" className="py-10 text-center text-base text-muted-foreground">กำลังโหลดคิว…</p> : null}
      {orders !== null && orders.length === 0 ? <p className="py-10 text-center text-base text-muted-foreground">ไม่มีออเดอร์ในหมวดนี้</p> : null}

      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {(orders ?? []).map((order) => {
          const counter = order.channel_kind !== "ONLINE";
          const next = counter ? NEXT_STATUS[order.status] : undefined;
          const busy = busyId === order.order_id;
          return (
            <li key={order.order_id} className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-3xl font-bold leading-none">{queueText(order.queue_number)}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    ออเดอร์ #{order.order_number} · {new Date(order.created_at).toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`rounded-lg px-2.5 py-1 text-sm font-semibold ${STATUS_TONE[order.status] ?? "bg-surface-muted"}`}>{ORDER_STATUS_LABEL[order.status] ?? order.status}</span>
                  <span className="rounded-lg bg-surface-muted px-2.5 py-1 text-sm">{order.channel_name}</span>
                </div>
              </div>
              <ul className="space-y-0.5 text-base">
                {order.lines.map((line, i) => (
                  <li key={i}>
                    <span className="font-semibold">{line.quantity} × {line.product_name}</span>
                    {line.options.length > 0 ? <span className="text-muted-foreground"> · {line.options.join(", ")}</span> : null}
                    {line.note ? <span className="text-muted-foreground"> · หมายเหตุ: {line.note}</span> : null}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-muted-foreground">
                {order.service_mode ? `${SERVICE_MODE_LABEL[order.service_mode]} · ` : ""}
                {order.payment_method ? `${PAYMENT_METHOD_LABEL[order.payment_method] ?? order.payment_method} · ` : ""}
                <span className="text-base font-semibold text-foreground">{formatBaht(order.total_satang)}</span>
                {order.external_reference ? ` · อ้างอิง ${order.external_reference}` : ""}
              </p>

              {counter ? (
                <div className="mt-auto flex flex-wrap gap-2">
                  {order.status === "AWAITING_PAYMENT" ? (
                    <button type="button" disabled={busy} onClick={() => void confirmPaid(order)} className={`${primaryButton} flex-1`}>
                      รับเงินแล้ว
                    </button>
                  ) : null}
                  {next ? (
                    <button type="button" disabled={busy} onClick={() => void advance(order, next.to)} className={`${primaryButton} flex-1`}>
                      {next.label}
                    </button>
                  ) : null}
                  {order.status !== "CANCELLED" ? (
                    <>
                      <button type="button" disabled={busy} onClick={() => void receipt(order, "KOT")} className={secondaryButton}>
                        พิมพ์ KOT
                      </button>
                      <button type="button" disabled={busy} onClick={() => void receipt(order, "RECEIPT")} className={secondaryButton}>
                        ใบเสร็จ
                      </button>
                    </>
                  ) : null}
                  {order.status === "AWAITING_PAYMENT" || order.status === "CONFIRMED" || order.status === "PREPARING" || order.status === "READY_FOR_HANDOFF" ? (
                    <button type="button" disabled={busy} onClick={() => void cancel(order)} className="min-h-[52px] rounded-xl px-4 text-base text-danger-strong cursor-pointer hover:bg-danger-soft disabled:opacity-50">
                      ยกเลิก
                    </button>
                  ) : null}
                </div>
              ) : (
                <p className="mt-auto text-sm text-subtle-foreground">
                  ออเดอร์ LINE จัดการการชำระเงินและการส่งที่แถบ{" "}
                  {onOpenDelivery ? (
                    <button type="button" onClick={onOpenDelivery} className="min-h-[44px] font-semibold text-brand underline cursor-pointer">
                      เดลิเวอรี
                    </button>
                  ) : (
                    "เดลิเวอรี"
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {orders !== null && nextBefore !== null ? (
        pages < MAX_ORDER_PAGES ? (
          <div className="flex justify-center">
            <button type="button" disabled={loadingMore} onClick={loadMore} className={`${secondaryButton} min-h-[52px] min-w-[12rem]`}>
              {loadingMore ? "กำลังโหลด…" : "ดูเพิ่ม"}
            </button>
          </div>
        ) : (
          <p className="text-center text-base text-muted-foreground">
            แสดงได้ครั้งละ {(MAX_ORDER_PAGES * POS_ORDER_PAGE_SIZE).toLocaleString("th-TH")} รายการ เลือกวันที่หรือค้นเลขออเดอร์เพื่อดูรายการที่เก่ากว่า
          </p>
        )
      ) : null}
    </section>
  );
}
