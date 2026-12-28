"use client";

import Image from "next/image";
import React, { useCallback, useEffect, useRef, useState } from "react";

import { Baht } from "@/demos/lineqoa/components/Baht";
import {
  amountVerdict,
  bookingSlotText,
  rejectAmount,
  type NoAmountChoice,
} from "@/demos/lineqoa/components/admin/bookings/booking-slip-view";
import { useAdminConfirm } from "@/demos/lineqoa/components/admin/shell/AdminConfirmSheet";
import {
  choiceButton,
  dangerButton,
  dangerOutlineButton,
  EmptyDial,
  errorText,
  Field,
  inputClass,
  okText,
  primaryButton,
  ProblemDial,
  ReloadButton,
  secondaryButton,
  sectionClass,
  textButton,
  warningText,
} from "@/demos/lineqoa/components/admin/shell/admin-form-ui";
import { ChevronLeft, ChevronRight } from "@/demos/lineqoa/components/icons";
import {
  bookingSlipUrl,
  confirmBooking,
  describeBookingPaymentFailure,
  fetchBookingReview,
  rejectBooking,
} from "@/demos/lineqoa/lib/booking-payments/client";
import type { ReviewQueueItem } from "@/demos/lineqoa/lib/booking-payments/types";
import { formatBaht } from "@/demos/lineqoa/lib/format";
import { formatShopDateTime } from "@/demos/lineqoa/lib/time/format";

const SHOP_TZ = "Asia/Bangkok";
const REFRESH_MS = 30_000;

const REJECT_REASONS = [
  "ยอดเงินที่โอนไม่ตรงกับราคาจอง",
  "รูปสลิปไม่ชัดหรืออ่านไม่ได้",
  "ไม่พบเงินเข้าบัญชีร้าน",
  // DEMO CHANGE: demo has no refunds or LINE follow-up.
  "ห้องไม่ว่างแล้ว",
];

const NO_AMOUNT_CHOICES: Array<{ id: NoAmountChoice; label: string }> = [
  { id: "none_found", label: "ไม่พบเงินเข้า" },
  { id: "unknown", label: "ยังไม่ทราบยอด" },
];

function LateText() {
  return <span className="block text-base font-bold text-warning">สลิปช้า (หมดเวลาถือห้องแล้ว)</span>;
}

function SlipImage({ booking }: { booking: ReviewQueueItem }) {
  const [failed, setFailed] = useState(false);
  const src = bookingSlipUrl(booking.id);
  return (
    <div>
      {failed ? (
        <p role="alert" className={errorText}>เปิดรูปสลิปไม่ได้</p>
      ) : (
        // DEMO CHANGE: the slip is a data URL drawn by the demo server.
        <Image
          src={src}
          alt={`สลิปของการจอง ${booking.booking_code}`}
          width={600}
          height={900}
          unoptimized
          onError={() => setFailed(true)}
          className="h-auto w-auto max-h-[26rem] max-w-full rounded-lg min-[744px]:max-h-[40rem]"
        />
      )}
      {/* DEMO CHANGE: no full-size link, as it would open outside the demo frame. */}
    </div>
  );
}

/** One booking's slip and decision. Keyed by booking id, so a refresh keeps what is typed. */
function SlipReview({ booking, onDone, onStale }: {
  booking: ReviewQueueItem;
  onDone: (bookingId: string, message: string) => void;
  onStale: (message: string) => void;
}) {
  const { confirm, dialog } = useAdminConfirm();
  const [amount, setAmount] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [choice, setChoice] = useState<NoAmountChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const verdict = amountVerdict(amount, booking.total_satang);
  const code = booking.booking_code;

  /** Asks first, then sends once; a second tap while either is open does nothing. */
  async function decide(
    question: Parameters<typeof confirm>[0],
    send: () => ReturnType<typeof confirmBooking>,
    message: string,
  ) {
    if (busyRef.current) return;
    busyRef.current = true;
    if (await confirm(question)) {
      setBusy(true);
      setError(null);
      const r = await send();
      setBusy(false);
      if (r.ok) onDone(booking.id, message);
      else if (r.code === "INVALID_STATE") onStale(describeBookingPaymentFailure(r));
      else setError(describeBookingPaymentFailure(r));
    }
    busyRef.current = false;
  }

  function accept(event: React.FormEvent) {
    event.preventDefault();
    if (verdict.kind !== "exact" && verdict.kind !== "over") return;
    const received = verdict.amount;
    void decide(
      {
        title: "ยืนยันรับเงินและยืนยันการจอง",
        message: `ยืนยันการจอง ${code}\nยอดที่เข้าบัญชีร้านจริง ${formatBaht(received)}`,
        confirmLabel: "ยืนยันการจอง",
      },
      () => confirmBooking(booking.id, { received_amount_satang: received }),
      `ยืนยันการจอง ${code} แล้ว`,
    );
  }

  function reject() {
    const text = reason.trim();
    if (!text) return setError("กรุณาระบุเหตุผล (ลูกค้าจะเห็นข้อความนี้)");
    const received = rejectAmount(amount, choice);
    if (!received.ok) {
      return setError(
        received.problem === "invalid"
          ? "กรอกจำนวนเงินเป็นตัวเลข เช่น 800 หรือ 800.50"
          : "กรุณากรอกยอดที่เข้าบัญชี หรือเลือก “ไม่พบเงินเข้า” หรือ “ยังไม่ทราบยอด”",
      );
    }
    const seen =
      received.value === null ? "ยังไม่ทราบยอด" : received.value === 0 ? "ไม่พบเงินเข้า" : formatBaht(received.value);
    setError(null);
    void decide(
      {
        title: "ปฏิเสธสลิป",
        message: `ปฏิเสธสลิปของการจอง ${code}?\nห้องจะถูกปล่อยทันที\nยอดที่เข้าบัญชีร้าน: ${seen}\nเหตุผลที่ลูกค้าจะเห็น: “${text}”`,
        confirmLabel: "ปฏิเสธสลิป",
        tone: "danger",
      },
      () => rejectBooking(booking.id, { reason: text, received_amount_satang: received.value }),
      `ปฏิเสธสลิปของการจอง ${code} แล้ว`,
    );
  }

  const amountId = `slip-amount-${booking.id}`;
  const reasonId = `slip-reason-${booking.id}`;

  return (
    // The slip keeps its own column beside the price and the amount, so that staff compare them without scrolling.
    <section
      aria-label={`สลิปของการจอง ${code}`}
      className={`${sectionClass} space-y-5 min-[744px]:grid min-[744px]:grid-cols-2 min-[744px]:grid-rows-[auto_auto_1fr] min-[744px]:gap-x-6 min-[744px]:gap-y-5 min-[744px]:space-y-0`}
    >
      {dialog}
      <div className="min-w-0 min-[744px]:col-start-2">
        <h2 className="text-base font-bold tabular-nums">{code}</h2>
        {booking.slip_is_late ? <LateText /> : null}
        {booking.slip_is_late ? (
          <p className="mt-1 text-base leading-relaxed">
            การจองนี้หมดเวลาแล้วและห้องถูกปล่อย ระบบจะปิดห้องให้ใหม่เมื่อยืนยัน ถ้าห้องยังว่าง
          </p>
        ) : null}
        <p className="mt-2 text-sm text-muted-foreground">ราคาจอง</p>
        <p className="board-time font-display font-light leading-none tracking-[-0.02em]">
          <Baht satang={booking.total_satang} />
        </p>
      </div>

      <div className="min-w-0 min-[744px]:col-start-1 min-[744px]:row-span-3 min-[744px]:row-start-1">
        <SlipImage booking={booking} />
      </div>

      <div className="min-w-0 space-y-4 min-[744px]:col-start-2">
        <form onSubmit={accept} noValidate className="space-y-3">
          <Field id={amountId} label="ยอดที่เข้าบัญชีร้านจริง (บาท)" hint="เช็กจากบัญชีร้าน ไม่ใช่จากรูปสลิป">
            <input id={amountId} inputMode="decimal" autoComplete="off" className={`${inputClass} tabular-nums`} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <div aria-live="polite" className="empty:hidden">
            {verdict.kind === "invalid" ? <p className={errorText}>กรอกจำนวนเงินเป็นตัวเลข เช่น 800 หรือ 800.50</p> : null}
            {verdict.kind === "short" ? <p className={errorText}>ยอดน้อยกว่าราคาจอง ต้องปฏิเสธ</p> : null}
            {verdict.kind === "over" ? (
              // DEMO CHANGE: the demo does not include refund recording.
              <p className={warningText}>ยอดเกินราคาจอง {formatBaht(verdict.extra)}</p>
            ) : null}
          </div>
          <button type="submit" className={`${primaryButton} w-full`} disabled={busy || (verdict.kind !== "exact" && verdict.kind !== "over")}>
            {busy ? "กำลังบันทึก…" : "ยืนยันรับเงินและยืนยันการจอง"}
          </button>
        </form>
        <button type="button" className={`${rejecting ? secondaryButton : dangerOutlineButton} w-full`} disabled={busy} aria-expanded={rejecting} onClick={() => setRejecting((v) => !v)}>
          ปฏิเสธสลิป
        </button>

        {rejecting ? (
          <div className="space-y-4 border-b border-border-subtle pb-5">
            <Field id={reasonId} label="เหตุผลที่ปฏิเสธ" hint="ลูกค้าจะเห็นข้อความนี้">
              <div className="mb-2 flex flex-col gap-2">
                {REJECT_REASONS.map((preset) => (
                  <button key={preset} type="button" className={`${choiceButton(reason === preset)} text-left`} aria-pressed={reason === preset} onClick={() => setReason(preset)}>
                    {preset}
                  </button>
                ))}
              </div>
              <input id={reasonId} maxLength={300} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            {amount.trim() ? null : (
              <fieldset>
                <legend className="mb-1.5 text-base font-medium">ยอดที่เข้าบัญชีร้าน (เมื่อไม่ได้กรอกยอด)</legend>
                <div className="flex flex-wrap gap-x-5">
                  {NO_AMOUNT_CHOICES.map((option) => (
                    <label key={option.id} className="inline-flex min-h-[44px] items-center gap-2 text-base cursor-pointer">
                      <input
                        type="radio"
                        name={`slip-no-amount-${booking.id}`}
                        className="h-6 w-6"
                        checked={choice === option.id}
                        onChange={() => setChoice(option.id)}
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
                {/* DEMO CHANGE: the demo does not include the refunds page. */}
              </fieldset>
            )}
            <button type="button" className={`${dangerButton} w-full`} disabled={busy} onClick={reject}>
              {busy ? "กำลังบันทึก…" : "ยืนยันการปฏิเสธ"}
            </button>
          </div>
        ) : null}
        {error ? <p role="alert" className={errorText}>{error}</p> : null}
      </div>

      <dl className="grid min-w-0 grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1.5 pt-1 text-base min-[744px]:col-start-2">
        <dt className="text-muted-foreground">ห้อง</dt>
        <dd>{booking.room_name}</dd>
        <dt className="text-muted-foreground">วันและเวลา</dt>
        <dd className="tabular-nums">{bookingSlotText(booking.starts_at, booking.ends_at)}</dd>
        <dt className="text-muted-foreground">ชื่อ</dt>
        <dd className="min-w-0 break-words">{booking.contact_name}</dd>
        <dt className="text-muted-foreground">โทร</dt>
        <dd>
          {/* DEMO CHANGE: the phone number is plain text, not a call link. */}
          {booking.contact_phone}
        </dd>
        <dt className="text-muted-foreground">องค์กร</dt>
        <dd className="min-w-0 break-words">{booking.organization_name ?? "—"}</dd>
        <dt className="text-muted-foreground">หมายเหตุ</dt>
        <dd className="min-w-0 whitespace-pre-line break-words">{booking.note ?? "—"}</dd>
        <dt className="text-muted-foreground">ส่งสลิปเมื่อ</dt>
        <dd>{formatShopDateTime(booking.slip_uploaded_at, SHOP_TZ)}</dd>
      </dl>
    </section>
  );
}

export function AdminBookingSlips({ initialBookingId, onQueueCount }: {
  initialBookingId?: string | null;
  /** Told how many slips wait, each time the queue changes. */
  onQueueCount?: (count: number) => void;
}) {
  const [queue, setQueue] = useState<ReviewQueueItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialBookingId?.toLowerCase() ?? null);
  const [notice, setNotice] = useState<string | null>(null);
  const [staleError, setStaleError] = useState<string | null>(null);
  /** Only the newest request may replace the queue. */
  const latest = useRef(0);
  /** The queue as last set, for callbacks that outlive their render. */
  const queueRef = useRef<ReviewQueueItem[]>([]);

  const showQueue = useCallback((items: ReviewQueueItem[]) => {
    queueRef.current = items;
    setQueue(items);
    onQueueCount?.(items.length);
  }, [onQueueCount]);

  const load = useCallback(() => {
    const request = ++latest.current;
    return fetchBookingReview().then((r) => {
      if (request !== latest.current) return;
      if (r.ok) {
        showQueue(r.value.bookings);
        setLoadError(null);
      } else setLoadError(describeBookingPaymentFailure(r));
    });
  }, [showQueue]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    // DEMO CHANGE: reload when the demo's customer/staff switch shows this screen again.
    const onVisible = () => void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      // A response still on its way must not report an old count after this screen is gone.
      latest.current += 1;
      window.clearInterval(timer);
    };
  }, [load]);

  function select(id: string | null) {
    setSelectedId(id);
    setNotice(null);
    setStaleError(null);
  }

  function done(bookingId: string, message: string) {
    showQueue(queueRef.current.filter((item) => item.id !== bookingId));
    setSelectedId((current) => (current === bookingId ? null : current));
    setStaleError(null);
    setNotice(message);
    void load();
  }

  function stale(message: string) {
    setNotice(null);
    setStaleError(message);
    void load();
  }

  const selected = queue?.find((item) => item.id === selectedId);

  return (
    <div className="space-y-4">
      <div aria-live="polite" className="space-y-2 empty:hidden">
        {notice ? <p role="status" className={okText}>{notice}</p> : null}
        {staleError ? <p role="alert" className={errorText}>{staleError}</p> : null}
        {loadError && queue ? <p role="alert" className={errorText}>{loadError}</p> : null}
      </div>
      <div className="flex items-center justify-between gap-3">
        {selectedId ? (
          <button type="button" className={`${textButton} gap-1 xl:hidden`} onClick={() => select(null)}>
            <ChevronLeft aria-hidden="true" size={20} className="-ml-1" />
            กลับไปรายการ
          </button>
        ) : null}
        {queue && queue.length > 0 ? (
          <p className={`text-base ${selectedId ? "hidden xl:block" : ""}`}>รอตรวจ {queue.length}&nbsp;รายการ</p>
        ) : null}
        <ReloadButton onReload={load} className="ml-auto" />
      </div>

      {!queue ? (
        loadError ? <ProblemDial message={loadError} /> : <p role="status" className="text-base text-muted-foreground">กำลังโหลด…</p>
      ) : (
        <div className={selectedId ? "xl:grid xl:grid-cols-[17rem_1fr] xl:items-start xl:gap-8" : ""}>
          <div className={selectedId ? "hidden xl:block" : ""}>
            {queue.length === 0 ? (
              <EmptyDial live>ตรวจสลิปครบทุกรายการแล้ว</EmptyDial>
            ) : (
              <ul className="border-t border-foreground">
                {queue.map((item) => {
                  const chosen = selectedId === item.id;
                  return (
                    <li key={item.id} className="border-b border-border-subtle">
                      <button
                        type="button"
                        aria-current={chosen ? "true" : undefined}
                        onClick={() => select(item.id)}
                        className={`flex min-h-[60px] w-full items-center gap-3 rounded-lg py-3 text-left text-base cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 ${
                          chosen ? "on-brand my-1 px-3" : "active:bg-surface-muted"
                        }`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-3 font-bold">
                            <span className="min-w-0 break-words">{item.contact_name}</span>
                            <span className="text-base tabular-nums">{formatBaht(item.total_satang)}</span>
                          </span>
                          <span className="block break-words">
                            {item.room_name} <span className="inline-block tabular-nums">{bookingSlotText(item.starts_at, item.ends_at)}</span>
                          </span>
                          <span className="block text-sm tabular-nums text-muted-foreground">
                            {item.booking_code} <span className="inline-block">ส่งสลิปเมื่อ {formatShopDateTime(item.slip_uploaded_at, SHOP_TZ)}</span>
                          </span>
                          {item.slip_is_late ? <LateText /> : null}
                        </span>
                        <ChevronRight aria-hidden="true" size={20} className="shrink-0 text-muted-foreground" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {selectedId ? (
            selected ? (
              <SlipReview key={selected.id} booking={selected} onDone={done} onStale={stale} />
            ) : (
              <p role="status" className="text-base text-muted-foreground">การจองนี้ไม่ได้รอตรวจแล้ว</p>
            )
          ) : null}
        </div>
      )}
    </div>
  );
}
