"use client";

import Image from "next/image";
import React, { useRef, useState } from "react";

import { noShowNotice, noShowQuestion } from "@/demos/lineqoa/components/admin/bookings/booking-questions";
import { bookingDateText, bookingSlotText } from "@/demos/lineqoa/components/admin/bookings/booking-slip-view";
import {
  awaitsAcknowledgement,
  canCancel,
  canMarkNoShow,
  canResendNotice,
  ITEM_STATE_LABEL,
  itemState,
  itemStatusClass,
  itemTitle,
} from "@/demos/lineqoa/components/admin/bookings/schedule-view";
import { timeText, toBangkokInput } from "@/demos/lineqoa/components/admin/bookings/visit-view";
import {
  errorText,
  EVENT_LABEL,
  sendResultMessage,
  STATUS_CLASS,
  STATUS_LABEL,
} from "@/demos/lineqoa/components/admin/settings/notification-view";
import { useAdminConfirm } from "@/demos/lineqoa/components/admin/shell/AdminConfirmSheet";
import { AdminSheet } from "@/demos/lineqoa/components/admin/shell/AdminSheet";
import {
  dangerOutlineButton,
  errorText as errorClass,
  okText,
  primaryButton,
  secondaryButton,
  smallButton,
} from "@/demos/lineqoa/components/admin/shell/admin-form-ui";
import type { ApiResult } from "@/demos/lineqoa/lib/admin-api/client";
import { bookingSlipUrl } from "@/demos/lineqoa/lib/booking-payments/client";
import { formatBaht, khunName } from "@/demos/lineqoa/lib/format";
import { describeNotificationFailure, resendNotification } from "@/demos/lineqoa/lib/notification-settings/client";
import type { NotificationAudience, NotificationNotice } from "@/demos/lineqoa/lib/notification-settings/types";
import { cancelBooking, markNoShow } from "@/demos/lineqoa/lib/schedule/client";
import type { ScheduleItem, ScheduleVisit } from "@/demos/lineqoa/lib/schedule/types";
import { keepUnits } from "@/demos/lineqoa/lib/time/format";

const AUDIENCE_LABEL: Record<NotificationAudience, string> = { CUSTOMER: "ลูกค้า", STAFF: "พนักงาน" };

/** The result of the latest resend, shown beside its message. */
type ResendFeedback = { id: string; tone: "ok" | "error"; text: string };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words tabular-nums">{children}</dd>
    </div>
  );
}

/** Facts that belong together, divided from the next group by a thin line. */
function Facts({ children }: { children: React.ReactNode }) {
  return <dl className="space-y-1.5 border-b border-border-subtle pb-4">{children}</dl>;
}

function actualTimeText(visit: ScheduleVisit): string {
  if (visit.closed_at !== null) return bookingSlotText(visit.started_at, visit.closed_at);
  const started = keepUnits(`${bookingDateText(visit.started_at)} ${toBangkokInput(visit.started_at).slice(11)} น.`);
  return `เริ่ม ${started} ถึง ${timeText(visit.ends_at, Date.parse(visit.started_at))}`;
}

function LineNotices({ notices, disabled, resendingId, feedback, onResend }: {
  notices: NotificationNotice[];
  disabled: boolean;
  resendingId: string | null;
  feedback: ResendFeedback | null;
  onResend: (notice: NotificationNotice) => void;
}) {
  return (
    <section>
      <h3 className="text-base font-bold">ข้อความ LINE</h3>
      <ul>
        {notices.map((notice) => {
          const audience = AUDIENCE_LABEL[notice.audience];
          const event = EVENT_LABEL[notice.event_type];
          const reason = errorText(notice.error);
          const result = feedback?.id === notice.id ? feedback : null;
          return (
            <li key={notice.id} className="border-b border-border-subtle py-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words">
                    {audience} · {event}
                  </p>
                  <p className={`break-words text-sm font-medium ${STATUS_CLASS[notice.status]}`}>
                    {STATUS_LABEL[notice.status]}
                    {reason ? <span className="font-normal text-muted-foreground"> {reason}</span> : null}
                  </p>
                </div>
                {canResendNotice(notice) ? (
                  <button
                    type="button"
                    className={`${smallButton} shrink-0`}
                    aria-label={`ส่งซ้ำ ${event} ถึง${audience}`}
                    disabled={disabled}
                    onClick={() => onResend(notice)}
                  >
                    {resendingId === notice.id ? "กำลังส่ง…" : "ส่งซ้ำ"}
                  </button>
                ) : null}
              </div>
              {result ? (
                <p role={result.tone === "error" ? "alert" : "status"} className={`mt-1 ${result.tone === "ok" ? okText : errorClass}`}>
                  {result.text}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function AdminScheduleSheet({ item, roomName, now, busy, error, onClose, onSubmit, onReload, onOpenSlips }: {
  item: ScheduleItem;
  roomName: string;
  now: number;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  /** Sends one change; the parent closes the sheet, shows the notice and reloads. */
  onSubmit: (send: () => Promise<ApiResult<unknown>>, notice: string) => void;
  /** Reloads the schedule while the sheet stays open. */
  onReload: () => Promise<void>;
  onOpenSlips: (bookingId?: string) => void;
}) {
  const { confirm, prompt, dialog } = useAdminConfirm();
  const { booking, visit } = item;
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<ResendFeedback | null>(null);
  /** Guards against a double tap before the busy state has rendered. */
  const resending = useRef(false);
  const locked = busy || resendingId !== null;

  /** Not sent through `onSubmit`: an ok answer can still report a failed message, so the sheet stays open. */
  async function resend(notice: NotificationNotice) {
    if (resending.current) return;
    resending.current = true;
    setResendingId(notice.id);
    setFeedback(null);
    const r = await resendNotification(notice.id);
    setFeedback(
      r.ok
        ? { id: notice.id, ...sendResultMessage("resend", AUDIENCE_LABEL[notice.audience], r.value) }
        : { id: notice.id, tone: "error", text: describeNotificationFailure(r) },
    );
    await onReload();
    resending.current = false;
    setResendingId(null);
  }

  async function noShow(id: string, code: string) {
    if (await confirm(noShowQuestion(code))) onSubmit(() => markNoShow(id), noShowNotice(code));
  }

  async function cancel(target: NonNullable<ScheduleItem["booking"]>) {
    const { id, booking_code: code, contact_name: name } = target;
    // DEMO CHANGE: the demo does not send LINE messages or include the refunds page.
    const reason = await prompt({
      title: "ยกเลิกการจอง",
      message: `ยกเลิกการจอง ${code} ของ${khunName(name)}? ย้อนกลับไม่ได้\nห้องจะเปิดรับจองทันที`,
      tone: "danger",
      cancelLabel: "ไม่ยกเลิก",
      confirmLabel: "ยกเลิกการจอง",
      input: { label: "เหตุผล (เห็นเฉพาะพนักงาน)", maxLength: 300, required: true, multiline: true },
    });
    if (reason !== null) onSubmit(() => cancelBooking(id, reason), `ยกเลิกการจอง ${code} แล้ว`);
  }

  return (
    <>
      {/* Before the sheet, so that unmounting both restores page scrolling in the right order. */}
      {dialog}
      <AdminSheet open title={itemTitle(item)} onClose={onClose}>
        <div className="space-y-4 text-base">
          {error ? <p role="alert" className={errorClass}>{error}</p> : null}
          <Facts>
            <Row label="สถานะ">
              <span className={`font-bold ${itemStatusClass(item)}`}>{ITEM_STATE_LABEL[itemState(item)]}</span>
              {booking?.slip_is_late ? <span className="ml-2 font-bold text-warning">สลิปช้า</span> : null}
            </Row>
            {booking && booking.acknowledged_by_name !== null ? (
              <Row label="รับทราบใน LINE">
                รับทราบแล้วโดย {booking.acknowledged_by_name}
                {booking.acknowledged_at ? ` · ${timeText(booking.acknowledged_at, now)}` : null}
              </Row>
            ) : awaitsAcknowledgement(item) ? (
              <Row label="รับทราบใน LINE">รอรับทราบ</Row>
            ) : null}
            {booking?.status === "PENDING_PAYMENT" && booking.hold_expires_at ? (
              <Row label="ถือห้องถึง">{timeText(booking.hold_expires_at, now)}</Row>
            ) : null}
            {booking?.end_reason ? <Row label="เหตุผล">{booking.end_reason}</Row> : null}
          </Facts>
          <Facts>
            <Row label="ห้อง">{roomName}</Row>
            {booking ? <Row label="เวลาจอง">{bookingSlotText(booking.starts_at, booking.ends_at)}</Row> : null}
            {booking ? <Row label="ระยะเวลา">{booking.blocks * 2}&nbsp;ชม.</Row> : null}
            {visit ? <Row label="ใช้จริง">{actualTimeText(visit)}</Row> : null}
            {booking ? <Row label="รหัสการจอง">{booking.booking_code}</Row> : null}
          </Facts>
          {booking ? (
            <Facts>
              <Row label="ชื่อผู้จอง">{booking.contact_name}</Row>
              <Row label="โทร">
                {/* The negative margin keeps the 44 px touch height without opening a gap in the list. */}
                {/* DEMO CHANGE: the phone number is plain text, not a call link. */}
                {booking.contact_phone}
              </Row>
              {booking.organization_name ? <Row label="องค์กร">{booking.organization_name}</Row> : null}
              {booking.note ? <Row label="หมายเหตุ"><span className="whitespace-pre-line">{booking.note}</span></Row> : null}
            </Facts>
          ) : null}
          <Facts>
            {booking ? (
              <>
                <Row label="ราคาจอง">{formatBaht(booking.total_satang)}</Row>
                <Row label="ยอดที่ได้รับจริง">
                  {booking.received_amount_satang === null ? "ยังไม่บันทึก" : formatBaht(booking.received_amount_satang)}
                </Row>
              </>
            ) : null}
            {visit ? <Row label="ยอดบิลล่าสุด">{formatBaht(visit.bill_total_satang)}</Row> : null}
            {booking?.has_slip ? (
              <Row label="สลิป">
                {/* DEMO CHANGE: the drawn slip is shown here instead of a link that leaves the frame. */}
                <Image
                  src={bookingSlipUrl(booking.id)}
                  alt={`สลิปของการจอง ${booking.booking_code}`}
                  width={600}
                  height={900}
                  unoptimized
                  className="h-auto w-auto max-h-[26rem] max-w-full rounded-lg"
                />
              </Row>
            ) : null}
          </Facts>

          {booking && booking.line_notices.length > 0 ? (
            <LineNotices
              notices={booking.line_notices}
              disabled={locked}
              resendingId={resendingId}
              feedback={feedback}
              onResend={(notice) => void resend(notice)}
            />
          ) : null}

          <div className="flex flex-col gap-3">
            {booking?.awaiting_review ? (
              <button type="button" className={primaryButton} disabled={locked} onClick={() => onOpenSlips(booking.id)}>
                ไปตรวจสลิป
              </button>
            ) : null}
            {/* DEMO CHANGE: the rooms-in-use screen is not in the demo, so there is no button to it. */}
            {booking && canMarkNoShow(item, now) ? (
              <button type="button" className={secondaryButton} disabled={locked} onClick={() => void noShow(booking.id, booking.booking_code)}>
                ลูกค้าไม่มาตามนัด
              </button>
            ) : null}
            {booking && canCancel(item) ? (
              <button type="button" className={dangerOutlineButton} disabled={locked} onClick={() => void cancel(booking)}>
                ยกเลิกการจอง
              </button>
            ) : null}
          </div>
        </div>
      </AdminSheet>
    </>
  );
}
