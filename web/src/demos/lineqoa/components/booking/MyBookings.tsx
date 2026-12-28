"use client";

import React, { useEffect, useState } from "react";

import { Dial, dialButton, DialFacts, DialTimes, LoadProblem, PageSkeleton, secondaryButton, StateText, StoppedDial, textLink } from "@/demos/lineqoa/components/booking/ui";
import { Baht } from "@/demos/lineqoa/components/Baht";
import { DayTrack, dialPart, hourOfDay } from "@/demos/lineqoa/components/Dial";
import { describeBookingError, fetchMyBookings, type ApiFailure } from "@/demos/lineqoa/lib/bookings/client";
import {
  bandTimes,
  bookingTimeText,
  customerState,
  dateText,
  hoursText,
  moreToOrderSatang,
  splitBookings,
  STATE_LABEL,
  STATE_TONE,
} from "@/demos/lineqoa/lib/bookings/customer-view";
import type { CustomerBooking, CustomerVisit } from "@/demos/lineqoa/lib/bookings/types";
// DEMO CHANGE: links move inside the demo frame.
import { DemoLink } from "@/demos/lineqoa/lib/demo-router";
import { formatBaht } from "@/demos/lineqoa/lib/format";
import type { Language } from "@/demos/lineqoa/lib/i18n/language";
import { useLanguage } from "@/demos/lineqoa/lib/i18n/LanguageProvider";
import { bangkokDate } from "@/demos/lineqoa/lib/time/bangkok";
import { keepUnits } from "@/demos/lineqoa/lib/time/format";

const REFRESH_MS = 30_000;
const MINUTE_MS = 60_000;

const ENDING_SOON_MS = 30 * MINUTE_MS;

const TAB =
  "min-h-[52px] shrink-0 border-b-2 text-base transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white";

/** An iPad held upright has room for two bookings side by side. */
const TWO_UP = "min-[744px]:max-lg:grid min-[744px]:max-lg:grid-cols-2 min-[744px]:max-lg:gap-x-12";

const TIME_TEXT = {
  ok: "text-foreground",
  soon: "text-warning",
  over: "text-danger-strong",
};

/** Booked day and time range, e.g. for the card of one booking. */
function bookedTimeText(booking: CustomerBooking, lang: Language): string {
  return keepUnits(`${dateText(bangkokDate(new Date(booking.starts_at)), lang)} · ${bookingTimeText(booking.starts_at, booking.ends_at)}`);
}

type Tab = "upcoming" | "history";

type Data =
  | { status: "loading" }
  | { status: "error"; error: ApiFailure }
  | { status: "ready"; bookings: CustomerBooking[] };

/** Page 4: the customer's own bookings, with the running visit. */
export function MyBookings() {
  const { lang, tr } = useLanguage();
  const [data, setData] = useState<Data>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [nowMs, setNowMs] = useState(0);
  const [tab, setTab] = useState<Tab>("upcoming");

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void fetchMyBookings().then((result) => {
        if (cancelled) return;
        setNowMs(Date.now());
        setData((current) => {
          if (result.ok) return { status: "ready", bookings: result.data.bookings };
          // Silent: a failed refresh keeps the list on screen.
          return current.status === "ready" ? current : { status: "error", error: result.error };
        });
      });
    };
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      setNowMs(Date.now());
      load();
    };
    load();
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [attempt]);

  if (data.status === "loading") return <PageSkeleton />;
  if (data.status === "error") {
    return (
      <LoadProblem
        message={describeBookingError(data.error, lang)}
        code={data.error.code}
        onRetry={() => {
          setData({ status: "loading" });
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

  const groups = splitBookings(data.bookings, nowMs);
  const shown = groups[tab];
  const tabs: { id: Tab; label: string }[] = [
    { id: "upcoming", label: tr("กำลังมาถึง", "Upcoming") },
    { id: "history", label: tr("ประวัติ", "History") },
  ];

  const top = (
    <>
      <h1 className="font-display text-2xl">{tr("การจองของฉัน", "My bookings")}</h1>
      <div className="mt-1 flex gap-7">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`${TAB} ${tab === id ? "border-white font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {label} <span className="tabular-nums">({groups[id].length})</span>
          </button>
        ))}
      </div>
    </>
  );

  if (shown.length === 0) {
    return tab === "upcoming" ? (
      <StoppedDial
        part={dialPart(hourOfDay(nowMs))}
        top={top}
        nowMs={nowMs}
        message={tr("ยังไม่มีการจอง", "No bookings yet")}
        action={
          <DemoLink href="/" className={`${dialButton} w-full`}>
            {tr("จองห้องประชุม", "Book a room")}
          </DemoLink>
        }
      />
    ) : (
      <StoppedDial top={top} message={tr("ยังไม่มีประวัติ", "No history yet")} />
    );
  }
  if (tab === "history") {
    return (
      <div className="pb-8">
        {/* These are over, so the dial has no hour and no hand, and is only as high as its title. */}
        <Dial top={top} wide>
          <div className="mt-6 min-[744px]:mt-10">
            <DayTrack />
          </div>
        </Dial>
        <ul className="min-[744px]:grid min-[744px]:grid-cols-2 min-[744px]:gap-x-12">
          {shown.map((booking) => (
            <li key={booking.id} className="border-b border-border-subtle py-6">
              <PastBooking booking={booking} />
            </li>
          ))}
        </ul>
      </div>
    );
  }
  // The visit in use, or else the next booking, is the dial of the page; the others are rows under it.
  const [first, ...rest] = shown;
  const running = runningVisit(first);
  const alone = rest.length === 0 && running === null;
  return (
    <div className={`flex flex-1 flex-col ${alone ? "" : "pb-8"}`}>
      <HeroDial booking={first} nowMs={nowMs} top={top} alone={alone} />
      {running ? (
        <div className="pt-6 split:pt-0">
          <VisitMoney booking={first} visit={running} />
        </div>
      ) : null}
      {alone ? null : (
        <ul className={`${TWO_UP} ${running ? "mt-8 border-t border-foreground" : "pt-2 split:-mt-7 split:pt-0"}`}>
          {rest.map((booking) => (
            <li key={booking.id} className="border-b border-border-subtle py-6">
              <ComingBooking booking={booking} nowMs={nowMs} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function runningVisit(booking: CustomerBooking): CustomerVisit | null {
  return booking.visit && booking.visit.closed_at === null ? booking.visit : null;
}

/** Time left in a running visit, with the colour it is shown in. */
function timeLeftText(visit: CustomerVisit, nowMs: number, lang: Language): { text: string; color: string } {
  const msLeft = Date.parse(visit.ends_at) - nowMs;
  if (msLeft <= 0) return { text: lang === "th" ? "หมดเวลาแล้ว" : "Time is up", color: TIME_TEXT.over };
  const minutesLeft = Math.ceil(msLeft / MINUTE_MS);
  const hours = Math.floor(minutesLeft / 60);
  const minutes = minutesLeft % 60;
  const parts = (h: string, m: string) => [hours ? `${hours} ${h}` : "", minutes ? `${minutes} ${m}` : ""].filter(Boolean).join(" ");
  return {
    text: lang === "th" ? `เหลือ ${parts("ชม.", "นาที")}` : `${parts("h", "min")} left`,
    color: msLeft <= ENDING_SOON_MS ? TIME_TEXT.soon : TIME_TEXT.ok,
  };
}

function BookingHead({ booking }: { booking: CustomerBooking }) {
  const { tr } = useLanguage();
  const state = customerState(booking);
  const [th, en] = STATE_LABEL[state];
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="min-w-0 break-words text-base font-medium">{booking.room_name}</h2>
      <StateText tone={STATE_TONE[state]} label={tr(th, en)} />
    </div>
  );
}

/** Where a booking leads: to its payment while that is open, else to its details. */
function BookingAction({ booking, onDial }: { booking: CustomerBooking; onDial?: boolean }) {
  const { tr } = useLanguage();
  const href = `/book/${booking.id}/pay`;
  return booking.status === "PENDING_PAYMENT" ? (
    <DemoLink href={href} className={`${onDial ? dialButton : secondaryButton} mt-4 w-full min-[744px]:w-auto min-[744px]:min-w-[16rem]`}>
      {tr("ชำระเงินต่อ", "Continue to payment")}
    </DemoLink>
  ) : (
    <DemoLink href={href} className={`${textLink} ${onDial ? "focus-visible:ring-white focus-visible:ring-offset-0" : ""}`}>
      {tr("ดูรายละเอียด", "View details")}
    </DemoLink>
  );
}

/** The first booking on the dial of the page: the running time of a visit, or the booked time. */
function HeroDial({ booking, nowMs, top, alone }: { booking: CustomerBooking; nowMs: number; top: React.ReactNode; alone: boolean }) {
  const { lang, tr } = useLanguage();
  const visit = runningVisit(booking);
  const startsAt = visit ? visit.started_at : booking.starts_at;
  const endsAt = visit ? visit.ends_at : booking.ends_at;
  const { start, end, daysLater, endDay } = bandTimes(startsAt, endsAt);
  const nextDay = daysLater > 0 ? tr("ถึงวันถัดไป", "next day") : null;
  const left = visit ? timeLeftText(visit, nowMs, lang) : null;
  return (
    <Dial size={alone ? "fill" : undefined} wide={alone} part={dialPart(hourOfDay(Date.parse(startsAt)))} top={top}>
      <div className="mt-5 mb-4">
        <BookingHead booking={booking} />
        <p className="break-words text-sm tabular-nums text-muted-foreground">{booking.booking_code}</p>
      </div>
      <DialTimes start={start} end={end} />
      <div className="mt-6">
        <DayTrack startMs={Date.parse(startsAt)} endMs={Date.parse(endsAt)} nowMs={visit ? nowMs : undefined} />
      </div>
      {visit && left ? (
        <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-4">
          <p className={`font-display text-2xl ${left.color}`}>{left.text}</p>
          {nextDay ? <p className="text-base">{nextDay}</p> : null}
          {endDay !== bangkokDate(new Date(nowMs)) ? <p className="text-base">{dateText(endDay, lang)}</p> : null}
        </div>
      ) : (
        <>
          <DialFacts>
            <p>{`${dateText(bangkokDate(new Date(booking.starts_at)), lang)}${nextDay ? ` ${nextDay}` : ""}`}</p>
            <p className="tabular-nums">{`${hoursText(booking.blocks, lang)} · ${formatBaht(booking.total_satang)}`}</p>
          </DialFacts>
          <BookingAction booking={booking} onDial />
        </>
      )}
    </Dial>
  );
}

/** A coming booking after the first: a row whose track has the colour of its hour. */
function ComingBooking({ booking, nowMs }: { booking: CustomerBooking; nowMs: number }) {
  const { lang } = useLanguage();
  const visit = runningVisit(booking);
  const startsAt = visit ? visit.started_at : booking.starts_at;
  const endsAt = visit ? visit.ends_at : booking.ends_at;
  const { start, end, daysLater } = bandTimes(startsAt, endsAt);
  const left = visit ? timeLeftText(visit, nowMs, lang) : null;
  return (
    <article data-dial={dialPart(hourOfDay(Date.parse(startsAt)))} className="hour-track">
      <BookingHead booking={booking} />
      <p className="mt-1 mb-3 font-display text-2xl tabular-nums">
        {start}–{end}
        {daysLater > 0 ? <span className="ml-1 align-super font-sans text-sm">+{daysLater}</span> : null}
      </p>
      <DayTrack startMs={Date.parse(startsAt)} endMs={Date.parse(endsAt)} nowMs={visit ? nowMs : undefined} plain />
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 text-base tabular-nums">
        <p>{dateText(bangkokDate(new Date(booking.starts_at)), lang)}</p>
        <p>{`${hoursText(booking.blocks, lang)} · ${formatBaht(booking.total_satang)}`}</p>
      </div>
      <p className="break-words text-sm tabular-nums text-muted-foreground">{booking.booking_code}</p>
      {visit && left ? (
        <div className="mt-3">
          <p className={`mb-3 text-base font-medium ${left.color}`}>{left.text}</p>
          <VisitMoney booking={booking} visit={visit} />
        </div>
      ) : (
        <BookingAction booking={booking} />
      )}
    </article>
  );
}

/** A booking that is over: no dial, no colour. */
function PastBooking({ booking }: { booking: CustomerBooking }) {
  const { lang, tr } = useLanguage();
  const { visit } = booking;
  return (
    <article>
      <BookingHead booking={booking} />
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 text-base tabular-nums">
        <p>{bookedTimeText(booking, lang)}</p>
        <p>{formatBaht(booking.total_satang)}</p>
      </div>
      <div className="flex justify-between gap-3 text-sm text-muted-foreground">
        <span className="min-w-0 break-words tabular-nums">{booking.booking_code}</span>
        <span>{hoursText(booking.blocks, lang)}</span>
      </div>
      {booking.status === "REJECTED" && booking.reject_reason ? (
        <p className="mt-2 break-words text-sm text-danger-strong">
          {tr("เหตุผล", "Reason")}: {booking.reject_reason}
        </p>
      ) : null}
      {visit?.closed_at ? (
        <dl className="mt-3 space-y-1 text-base">
          <Row label={tr("ยอดบิลสุดท้าย", "Final bill")} value={formatBaht(visit.bill_total_satang)} />
          <Row label={tr("เวลาที่ใช้จริง", "Time used")} value={bookingTimeText(visit.started_at, visit.closed_at)} />
        </dl>
      ) : (
        <DemoLink href={`/book/${booking.id}/pay`} className={`${textLink} mt-1`}>
          {tr("ดูรายละเอียด", "View details")}
        </DemoLink>
      )}
    </article>
  );
}

/** The money of a running visit, and what the next order gives. */
function VisitMoney({ booking, visit }: { booking: CustomerBooking; visit: CustomerVisit }) {
  const { lang, tr } = useLanguage();
  const more = moreToOrderSatang(visit);
  const nextStep = visit.next_step_satang;
  return (
    <div className={TWO_UP}>
      <dl className="space-y-2 text-base min-[744px]:max-lg:row-span-2">
        <Row label={tr("ยอดบิล", "Bill")} value={formatBaht(visit.bill_total_satang)} />
        <Row label={tr("เครดิตจากการจอง", "Booking credit")} value={formatBaht(visit.credit_satang)} />
        <Row label={tr("ยอดที่ต้องจ่ายเพิ่ม", "Left to pay")} value={<Baht satang={visit.left_to_pay_satang} />} emphasised />
      </dl>
      {visit.end_decision_needed ? (
        <p className="mt-3 text-base font-bold text-warning min-[744px]:max-lg:mt-0">
          {tr("ต่อเวลาอัตโนมัติไม่ได้ กรุณาสอบถามพนักงาน", "Your time cannot be extended automatically. Please ask our staff.")}
        </p>
      ) : more !== null ? (
        <div className="mt-3 space-y-2 min-[744px]:max-lg:mt-0">
          <p className="text-base font-medium">
            {tr(`สั่งเพิ่มอีก ${formatBaht(more)} ได้เวลาเพิ่ม 2 ชม.`, `Order ${formatBaht(more)} more to get 2 more hours`)}
          </p>
          {nextStep !== null && nextStep > 0 ? <NextStepBar billSatang={visit.bill_total_satang} nextStepSatang={nextStep} /> : null}
        </div>
      ) : null}
      <div className="mt-4 text-sm text-muted-foreground min-[744px]:max-lg:col-start-2">
        <p className="tabular-nums">{bookedTimeText(booking, lang)}</p>
        <p className="tabular-nums">{`${hoursText(booking.blocks, lang)} · ${formatBaht(booking.total_satang)}`}</p>
        <p>{tr("ยอดบิลอัปเดตโดยพนักงาน", "The bill is updated by staff.")}</p>
      </div>
    </div>
  );
}

/** How far the bill is towards the total that gives 2 more hours. `nextStepSatang` must be above zero. */
function NextStepBar({ billSatang, nextStepSatang }: { billSatang: number; nextStepSatang: number }) {
  const { tr } = useLanguage();
  const percent = Math.min(100, Math.max(0, (billSatang / nextStepSatang) * 100));
  const maxBaht = Math.round(nextStepSatang / 100);
  const nowBaht = Math.min(maxBaht, Math.max(0, Math.round(billSatang / 100)));

  return (
    <div>
      <div
        role="progressbar"
        aria-label={tr("ยอดบิลถึงขั้นถัดไป", "Bill towards the next step")}
        aria-valuemin={0}
        aria-valuemax={maxBaht}
        aria-valuenow={nowBaht}
        className="h-1 bg-border-subtle"
      >
        <div className="h-full bg-foreground" style={{ width: `${percent}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between gap-3 text-sm tabular-nums text-muted-foreground">
        <span>{formatBaht(billSatang)}</span>
        <span>{formatBaht(nextStepSatang)}</span>
      </div>
    </div>
  );
}

function Row({ label, value, emphasised }: { label: string; value: React.ReactNode; emphasised?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`text-right tabular-nums ${emphasised ? "font-display text-2xl leading-none" : ""}`}>{value}</dd>
    </div>
  );
}
