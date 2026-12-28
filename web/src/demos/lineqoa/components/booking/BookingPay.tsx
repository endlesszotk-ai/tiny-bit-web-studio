"use client";

import Image from "next/image";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  Dial,
  DialFacts,
  dialButton,
  DialTimes,
  LoadProblem,
  Notice,
  PageSkeleton,
  PageTitle,
  paper,
  partTitle,
  primaryButton,
  secondaryButton,
  StoppedDial,
  textLink,
  type Tone,
} from "@/demos/lineqoa/components/booking/ui";
import { Baht } from "@/demos/lineqoa/components/Baht";
import { Phrases, Words } from "@/demos/lineqoa/components/Phrases";
import { DayTrack, dialPart, hourOfDay } from "@/demos/lineqoa/components/Dial";
import { CustomerSheet } from "@/demos/lineqoa/components/CustomerSheet";
import { Check } from "@/demos/lineqoa/components/icons";
import {
  describeBookingError,
  fetchBookingPayment,
  newIdempotencyKey,
  sendSlip,
  type ApiFailure,
  type BookingPaymentView,
} from "@/demos/lineqoa/lib/bookings/client";
import { bandTimes, bookingTimeText, clockText, dateText, hoursText } from "@/demos/lineqoa/lib/bookings/customer-view";
import { qrSvg } from "@/demos/lineqoa/lib/booking-payments/qr";
import { prepareSlip } from "@/demos/lineqoa/lib/booking-payments/prepare-slip";
import { saveQrBlob, toPngBlob } from "@/demos/lineqoa/lib/booking-payments/save-qr";
// DEMO CHANGE: navigation stays inside the demo frame.
import { DemoLink } from "@/demos/lineqoa/lib/demo-router";
import { formatBaht } from "@/demos/lineqoa/lib/format";
import { useLanguage } from "@/demos/lineqoa/lib/i18n/LanguageProvider";
import { bangkokDate } from "@/demos/lineqoa/lib/time/bangkok";

const REFRESH_MS = 10_000;
const TICK_MS = 1_000;
const SLIP_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** After these the server no longer takes this slip, so the screen is read again. */
const SLIP_CLOSED_CODES = ["SLIP_NOT_EXPECTED", "SLIP_TOO_LATE"];
/** The room is no longer held for these. */
const OVER_STATES: readonly BookingPaymentView["booking"]["status"][] = ["EXPIRED", "REJECTED", "CANCELLED", "NO_SHOW"];
/** Under this many seconds the countdown turns red. */
const URGENT_SECONDS = 180;

type Data =
  | { status: "loading" }
  | { status: "error"; error: ApiFailure }
  /** `offsetMs` is the server clock minus this phone's clock. */
  | { status: "ready"; view: BookingPaymentView; offsetMs: number };

/** Page 3: pay by PromptPay, send the slip, and see what happened to the booking. */
export function BookingPay({ bookingId }: { bookingId: string }) {
  const { lang, tr } = useLanguage();
  const [data, setData] = useState<Data>({ status: "loading" });
  const [nowMs, setNowMs] = useState(0);
  const [slipError, setSlipError] = useState<ApiFailure | null>(null);
  const [slipChosen, setSlipChosen] = useState(false);
  const requested = useRef(0);
  const applied = useRef(0);

  /** Reads the booking again; a failure keeps what is already on screen. */
  const load = useCallback((): Promise<ApiFailure | null> => {
    const sequence = ++requested.current;
    const sentAt = Date.now();
    return fetchBookingPayment(bookingId).then((result) => {
      // A newer answer is already on screen.
      if (sequence < applied.current) return null;
      if (!result.ok) {
        setData((current) => (current.status === "ready" ? current : { status: "error", error: result.error }));
        return result.error;
      }
      applied.current = sequence;
      const receivedAt = Date.now();
      const serverMs = Date.parse(result.data.server_time);
      const offsetMs = Number.isNaN(serverMs) ? 0 : serverMs - (sentAt + receivedAt) / 2;
      setNowMs(receivedAt);
      setData({ status: "ready", view: result.data, offsetMs });
      return null;
    });
  }, [bookingId]);

  const view = data.status === "ready" ? data.view : null;
  const awaitingPayment = view?.booking.status === "PENDING_PAYMENT";
  const awaitingReview = view?.slip ? !view.slip.reviewed : false;
  const polling = awaitingPayment || awaitingReview;
  const holdExpiresAt = awaitingPayment ? view.booking.hold_expires_at : null;
  const secondsLeft =
    data.status === "ready" && holdExpiresAt !== null
      ? Math.max(0, Math.ceil((Date.parse(holdExpiresAt) - (nowMs + data.offsetMs)) / 1000))
      : null;
  const timeUp = secondsLeft === 0;

  useEffect(() => {
    void load();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      setNowMs(Date.now());
      void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  useEffect(() => {
    if (!polling) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [polling, load]);

  useEffect(() => {
    if (!awaitingPayment) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, [awaitingPayment]);

  // The countdown only asks; the server decides whether the time has run out.
  useEffect(() => {
    if (timeUp) void load();
  }, [timeUp, load]);

  if (data.status === "loading") return <PageSkeleton />;
  if (data.status === "error") {
    if (data.error.code === "NOT_FOUND") {
      return (
        <StoppedDial
          message={describeBookingError(data.error, lang)}
          action={
            <DemoLink href="/my-bookings" className={`${dialButton} w-full`}>
              {tr("การจองของฉัน", "My bookings")}
            </DemoLink>
          }
        />
      );
    }
    return (
      <LoadProblem
        message={describeBookingError(data.error, lang)}
        code={data.error.code}
        onRetry={() => {
          setData({ status: "loading" });
          void load();
        }}
      />
    );
  }

  const { booking, slip, can_submit_slip: canSubmitSlip, late_slip_until: lateSlipUntil, promptpay, test_mode: testMode } = data.view;
  const lateDeadline = lateSlipUntil
    ? `${dateText(bangkokDate(new Date(lateSlipUntil)), lang)} ${clockText(lateSlipUntil)}`
    : null;
  const lateSlipPossible = booking.status === "EXPIRED" && canSubmitSlip;
  const newTimeLink = (
    <DemoLink href="/" className={`${secondaryButton} w-full wide:w-64`}>
      {tr("กลับไปเลือกเวลาใหม่", "Choose a new time")}
    </DemoLink>
  );

  const part = dialPart(hourOfDay(Date.parse(booking.starts_at)));

  let status: React.ReactNode;
  if (booking.status === "PENDING_PAYMENT") {
    status = (
      <>
        <Dial size="fill" part={part} top={<PageTitle backHref="/my-bookings">{tr("ชำระเงิน", "Payment")}</PageTitle>}>
          <p className="dial-amount -ml-[0.03em] font-display font-light leading-none tracking-[-0.015em]">
            <Baht satang={booking.total_satang} />
          </p>
          {secondsLeft !== null ? (
            <p aria-live="off" className="mt-3 text-base">
              {timeUp ? (
                tr("กำลังตรวจสอบเวลา…", "Checking the time…")
              ) : (
                <>
                  {tr("กรุณาโอนและแนบสลิปภายใน", "Transfer and attach your slip within")}{" "}
                  <span className={`font-medium tabular-nums ${secondsLeft < URGENT_SECONDS ? "text-danger-strong" : "text-warning"}`}>
                    {countdownText(secondsLeft)}
                  </span>
                </>
              )}
            </p>
          ) : null}
          <div className="mt-2 break-words text-sm leading-relaxed tabular-nums text-muted-foreground">
            <p>
              {`${booking.room_name}, ${dateText(bangkokDate(new Date(booking.starts_at)), lang)}, `}
              <span className="whitespace-nowrap">{bookingTimeText(booking.starts_at, booking.ends_at)}</span>
            </p>
            <p>{`${tr("รหัสจอง", "Booking code")} ${booking.booking_code}`}</p>
          </div>
          <div className="mt-6 max-[743px]:hidden">
            <DayTrack startMs={Date.parse(booking.starts_at)} endMs={Date.parse(booking.ends_at)} />
          </div>
        </Dial>
        <div>
          {promptpay ? (
            <QrCard
              promptpay={promptpay}
              testMode={testMode}
              amountSatang={booking.total_satang}
              bookingCode={booking.booking_code}
              slipChosen={slipChosen && canSubmitSlip}
            />
          ) : (
            <div className="py-7">
              <Notice tone="red" alert>
                {/* DEMO CHANGE: demo has no LINE chat contact. */}
                {tr(
                  "ร้านยังไม่ได้ตั้งค่าบัญชีรับเงิน กรุณาอย่าโอนเงิน",
                  "The shop has not set up its account yet. Please do not transfer money.",
                )}
              </Notice>
            </div>
          )}
        </div>
      </>
    );
  } else {
    let tone: Tone | undefined;
    let title: React.ReactNode = tr("รายละเอียดการจอง", "Booking details");
    let explanation: React.ReactNode = null;
    /** What follows the band; by default the booking code. */
    let details: React.ReactNode = (
      <p className="break-words pb-6 text-sm text-muted-foreground tabular-nums wide:mr-auto wide:pb-0">
        {`${tr("รหัสจอง", "Booking code")} ${booking.booking_code}`}
      </p>
    );

    if (booking.status === "PENDING_VERIFY") {
      title = tr("ร้านได้รับสลิปแล้ว", "The shop has your slip");
      explanation = (
        <p>
          {tr(
            "ห้องถูกเก็บไว้ให้คุณแล้ว การจองจะยืนยันเมื่อพนักงานตรวจเงินเสร็จ",
            "Your room is being held. The booking is confirmed once staff have checked the payment.",
          )}
        </p>
      );
      details = <NextSteps bookingCode={booking.booking_code} />;
    } else if (lateSlipPossible) {
      tone = "red";
      title = tr("หมดเวลาชำระเงินแล้ว", "The payment time ran out");
      explanation = (
        <>
          <p className="font-bold text-danger-strong">
            {tr("ถ้ายังไม่ได้โอน ห้ามโอนเงิน กรุณาจองใหม่", "If you have not paid, do not transfer money. Please book again.")}
          </p>
          <p>{tr("ห้องถูกปล่อยให้ผู้อื่นจองได้", "The room was released and others can book it.")}</p>
          {lateDeadline ? (
            <p>
              {/* DEMO CHANGE: demo has no refunds or LINE follow-up. */}
              {tr(
                `ถ้าโอนเงินไปแล้ว ส่งสลิปได้ถึง ${lateDeadline} ร้านจะตรวจสอบและยืนยันให้หากห้องยังว่าง`,
                `If you have already paid, you can send the slip until ${lateDeadline}. The shop will check it and confirm if the room is still free.`,
              )}
            </p>
          ) : null}
        </>
      );
    } else if (booking.status === "EXPIRED" && slip && !slip.reviewed) {
      tone = "blue";
      title = tr("ร้านกำลังตรวจสลิปที่ส่งหลังหมดเวลา", "The shop is checking your late slip");
      explanation = <p>{tr("การจองยังไม่ยืนยันจนกว่าร้านจะตรวจเสร็จ", "Your booking is not confirmed until the check is done.")}</p>;
    } else if (booking.status === "EXPIRED") {
      title = tr("หมดเวลาชำระเงินแล้ว", "The payment time ran out");
      details = (
        <>
          {details}
          <div>{newTimeLink}</div>
        </>
      );
    } else if (booking.status === "CONFIRMED") {
      tone = "green";
      title = (
        <span className="flex items-start gap-2">
          <Check size={24} strokeWidth={1.25} aria-hidden="true" className="mt-1.5 shrink-0 max-[359px]:hidden min-[744px]:mt-4.5 split:mt-1.5" />
          <span>
            <Phrases>{tr("ยืนยันการจองแล้ว", "Booking confirmed")}</Phrases>
          </span>
        </span>
      );
      explanation = (
        <p>
          <span className="inline-block">{tr("แจ้งรหัสจองกับพนักงานเมื่อมาถึง", "Show your booking code to staff when you arrive.")}</span>{" "}
          <span className="inline-block">{tr("เวลาเริ่มนับเมื่อพนักงานเปิดห้องให้", "Your time starts when staff open the room.")}</span>
        </p>
      );
      details = (
        <div className="border-t border-border-subtle py-6 wide:border-t-0 wide:py-0">
          <p className="text-sm text-muted-foreground">{tr("รหัสจอง", "Booking code")}</p>
          <p className="mt-1 break-words font-display text-xl min-[375px]:text-2xl">{booking.booking_code}</p>
        </div>
      );
    } else if (booking.status === "REJECTED" || booking.status === "CANCELLED") {
      tone = "red";
      title =
        booking.status === "REJECTED"
          ? tr("ร้านไม่สามารถยืนยันการจองนี้ได้", "The shop could not confirm this booking")
          : tr("การจองถูกยกเลิกแล้ว", "The booking was cancelled");
      explanation = (
        <>
          {booking.status === "REJECTED" && data.view.reject_reason ? (
            <p className="break-words">
              {tr("เหตุผล", "Reason")}: {data.view.reject_reason}
            </p>
          ) : null}
          {/* DEMO CHANGE: demo has no LINE chat or refunds. */}
        </>
      );
    } else if (booking.status === "NO_SHOW") {
      title = tr("บันทึกว่าไม่ได้มาใช้ห้อง", "Recorded as a no\u2011show");
      // DEMO CHANGE: demo has no LINE chat.
      explanation = null;
    }

    status = (
      <>
        {/* A booking that is over has no hour any more, so its dial goes dark. */}
        <Dial
          size="fill"
          wide={!lateSlipPossible}
          under={booking.status === "PENDING_VERIFY" ? "34.5rem" : undefined}
          part={OVER_STATES.includes(booking.status) ? undefined : part}
          top={
            <PageTitle backHref="/my-bookings" tone={tone} large>
              {title}
            </PageTitle>
          }
        >
          <BookingDial booking={booking} />
        </Dial>
        {/* On a wide screen what to do, the code and the way on stand side by side under the dial. */}
        <div className="wide:flex wide:flex-wrap wide:items-center wide:gap-x-12 wide:pt-8">
          {explanation ? (
            <div className="space-y-2 pt-7 pb-6 text-base leading-relaxed wide:min-w-0 wide:text-balance wide:flex-1 wide:py-0">{explanation}</div>
          ) : (
            <div className="h-7 wide:hidden" />
          )}
          {details}
          {lateSlipPossible ? null : (
            <div className="mt-4 wide:mt-0">
              <MyBookingsLink />
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <div className={`flex flex-1 flex-col pb-8 ${awaitingPayment ? "" : paper}`}>
      {status}

      {slipError && !canSubmitSlip && SLIP_CLOSED_CODES.includes(slipError.code) ? (
        <div className="py-3">
          <Notice tone="red" alert>
            {describeBookingError(slipError, lang)}
          </Notice>
        </div>
      ) : null}

      {/* Stays in this position when the hold runs out, so a chosen file is not lost. */}
      {canSubmitSlip ? (
        <SlipCard
          key="slip"
          bookingId={bookingId}
          numbered={awaitingPayment}
          disabled={timeUp}
          error={slipError}
          onError={setSlipError}
          onRefresh={load}
          onChosenChange={setSlipChosen}
        />
      ) : null}

      {lateSlipPossible ? newTimeLink : null}
    </div>
  );
}

function countdownText(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The booked time, room and day on the dial. */
function BookingDial({ booking }: { booking: BookingPaymentView["booking"] }) {
  const { lang, tr } = useLanguage();
  const { start, end, daysLater } = bandTimes(booking.starts_at, booking.ends_at);
  const nextDay = daysLater > 0 ? tr(" ถึงวันถัดไป", ", next\u00a0day") : "";
  return (
    <>
      <DialTimes start={start} end={end} />
      <div className="mt-6">
        <DayTrack startMs={Date.parse(booking.starts_at)} endMs={Date.parse(booking.ends_at)} />
      </div>
      <DialFacts>
        <p className="min-w-0 break-words font-medium">{booking.room_name}</p>
        <p>{`${hoursText(booking.blocks, lang)}${nextDay}`}</p>
        <p className="w-full wide:w-auto">{dateText(bangkokDate(new Date(booking.starts_at)), lang)}</p>
      </DialFacts>
    </>
  );
}

/** What happens after the slip was sent. */
function NextSteps({ bookingCode }: { bookingCode: string }) {
  const { tr } = useLanguage();
  const step = "pb-5 wide:pb-0";
  const stepTitle = "text-base font-medium";
  return (
    <section className="pb-2 wide:order-last wide:w-full wide:pt-6 wide:pb-0">
      <h2 className={`mb-3 ${partTitle}`}>{tr("จากนี้", "What happens next")}</h2>
      <ol className="text-base leading-relaxed wide:grid wide:grid-cols-3 wide:gap-x-12">
        <li className={step}>
          <p className={`${stepTitle} text-info`}>{tr("ตอนนี้: รอพนักงานตรวจสอบสลิป", "Now: staff are checking your slip")}</p>
          <p>{tr("เปิดหน้านี้หรือการจองของฉันเพื่อดูผล", "Open this page or My bookings to see the result.")}</p>
        </li>
        <li className={step}>
          <p className={stepTitle}>{tr("เมื่อมาถึงร้าน", "When you arrive")}</p>
          <p>
            {tr("แจ้งรหัสจองกับพนักงาน", "Show your booking code to staff")}{" "}
            <span className="whitespace-nowrap font-bold tabular-nums">{bookingCode}</span>
          </p>
        </li>
        <li className={step}>
          <p className={stepTitle}>{tr("เมื่อพนักงานเปิดห้องให้", "When staff open the room")}</p>
          <p>{tr("เวลาเริ่มนับตอนนั้น ไม่ใช่ตอนที่จอง", "Your time starts then, not at the booked time.")}</p>
        </li>
      </ol>
    </section>
  );
}

function MyBookingsLink() {
  const { tr } = useLanguage();
  return (
    <DemoLink href="/my-bookings" className={`${secondaryButton} w-full wide:w-64`}>
      {tr("การจองของฉัน", "My bookings")}
    </DemoLink>
  );
}

/** A section heading with its step number, or without one. */
function SectionTitle({ step, children }: { step?: number; children: React.ReactNode }) {
  return (
    <h2 className={`col-span-full flex gap-4 text-left ${partTitle}`}>
      {step === undefined ? null : <span className="text-muted-foreground">{step}</span>}
      <span>{children}</span>
    </h2>
  );
}

function QrCard({
  promptpay,
  testMode,
  amountSatang,
  bookingCode,
  slipChosen,
}: {
  promptpay: NonNullable<BookingPaymentView["promptpay"]>;
  testMode: boolean;
  amountSatang: number;
  bookingCode: string;
  slipChosen: boolean;
}) {
  const { tr } = useLanguage();
  const [enlarged, setEnlarged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<readonly [string, string] | null>(null);
  const svg = useMemo(() => qrSvg(promptpay.qr_payload), [promptpay.qr_payload]);
  const amount = formatBaht(amountSatang);

  async function copy(text: string) {
    setFeedback(null);
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(["คัดลอกแล้ว", "Copied"]);
    } catch {
      setFeedback(["คัดลอกไม่สำเร็จ", "Could not copy"]);
    }
  }

  async function save() {
    setSaving(true);
    setFeedback(null);
    try {
      const png = await toPngBlob(new Blob([svg], { type: "image/svg+xml" }));
      const how = await saveQrBlob(png, `promptpay-${bookingCode}.png`);
      if (how === "downloaded") setFeedback(["บันทึกรูป QR แล้ว", "QR image saved"]);
    } catch {
      setFeedback([
        "บันทึกไม่สำเร็จ ลองกดค้างที่ QR แล้วเลือกบันทึกรูป",
        "Could not save. Try pressing and holding the QR code, then choose Save image.",
      ]);
    } finally {
      setSaving(false);
    }
  }

  const qrImage = (size: string) => (
    <div
      role="img"
      aria-label={tr(`QR PromptPay ของร้าน สำหรับชำระ ${amount}`, `The shop’s PromptPay QR to pay ${amount}`)}
      className={`${size} aspect-square bg-white p-3 [&>svg]:h-full [&>svg]:w-full`}
      // Drawn locally from the server's PromptPay payload; contains no external content.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );

  return (
    // From 744 px what to do with the code stands beside it, so that the main button is higher up.
    <section className="grid grid-cols-1 gap-3 pt-4 pb-6 text-center min-[744px]:grid-cols-[15rem_1fr] min-[744px]:gap-x-10 min-[744px]:text-left">
      <SectionTitle step={1}>{tr("โอนเงิน", "Transfer")}</SectionTitle>
      {testMode ? (
        <p className="col-span-full text-left text-base font-bold text-danger-strong">
          {tr(
            "นี่คือระบบทดสอบ ห้ามโอนเงินจริง QR นี้จ่ายเงินไม่ได้ ข้ามไปส่งรูปอะไรก็ได้แทนสลิป",
            "This is a test copy. Do not transfer money: this QR code cannot be paid. Go on and send any image as the slip.",
          )}
        </p>
      ) : null}
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => setEnlarged(true)}
          aria-label={tr("ขยาย QR", "Enlarge the QR code")}
          className="mx-auto block cursor-zoom-in rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {qrImage("w-60")}
        </button>
        <p className="text-center text-sm text-muted-foreground">{tr("แตะที่ QR เพื่อขยาย", "Tap the QR code to enlarge")}</p>
      </div>
      <div className="space-y-3 min-[744px]:pt-3">
        <CustomerSheet
          open={enlarged}
          title={
            testMode
              ? tr("QR ทดสอบ จ่ายเงินไม่ได้", "Test QR, cannot be paid")
              : tr(`QR PromptPay ของร้าน ${amount}`, `Shop PromptPay QR ${amount}`)
          }
          onClose={() => setEnlarged(false)}
        >
          <div className="flex justify-center py-2">{qrImage("w-full max-w-xs")}</div>
        </CustomerSheet>

        {testMode ? null : (
          <div className="break-words text-base">
            <p className="font-medium">{promptpay.account_name}</p>
            <p className="tabular-nums">{promptpay.id_display}</p>
          </div>
        )}

        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className={`${slipChosen ? secondaryButton : primaryButton} w-full`}
        >
          {tr("บันทึกรูป QR", "Save QR image")}
        </button>
        <div className="flex flex-wrap justify-center gap-x-6 min-[744px]:justify-start">
          <button type="button" onClick={() => void copy(plainBaht(amountSatang))} className={textLink}>
            {tr("คัดลอกยอด", "Copy amount")}
          </button>
          {testMode ? null : (
            <button type="button" onClick={() => void copy(promptpay.id_display.replace(/\D/g, ""))} className={textLink}>
              {tr("คัดลอกเลขพร้อมเพย์", "Copy PromptPay number")}
            </button>
          )}
      </div>
        <p role="status" className="text-sm font-medium">
          {feedback ? tr(...feedback) : null}
        </p>
        {/* DEMO CHANGE: hide bank-app scan instructions for the non-payable test QR. */}
        {testMode ? null : (
          <p className="text-sm text-muted-foreground">
            {tr(
              "จ่ายบนมือถือเครื่องนี้: บันทึกรูป QR แล้วเลือกสแกนจากอัลบั้มในแอปธนาคาร",
              "Paying on this phone? Save the QR image, then choose it from your album in your banking app.",
            )}
          </p>
        )}
      </div>
    </section>
  );
}

/** The amount as a banking app takes it: `1200` or `1200.50`. */
function plainBaht(satang: number): string {
  return satang % 100 === 0 ? String(satang / 100) : (satang / 100).toFixed(2);
}

/** A retry of the same file reuses its key, so it cannot be recorded twice. */
type ChosenSlip = { file: File; key: string; previewUrl: string | null };

function SlipCard({
  bookingId,
  numbered,
  disabled,
  error,
  onError,
  onRefresh,
  onChosenChange,
}: {
  bookingId: string;
  /** Step 2 of paying; a late slip stands on its own. */
  numbered: boolean;
  disabled: boolean;
  error: ApiFailure | null;
  onError: (error: ApiFailure | null) => void;
  onRefresh: () => Promise<ApiFailure | null>;
  onChosenChange: (chosen: boolean) => void;
}) {
  const { lang, tr } = useLanguage();
  const [chosen, setChosen] = useState<ChosenSlip | null>(null);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const sending = useRef(false);

  async function choose(picked: File) {
    onError(null);
    // A large photo takes a moment to shrink; the input stays disabled meanwhile.
    setPreparing(true);
    const prepared = await prepareSlip(picked);
    setPreparing(false);
    if (!prepared.ok) {
      setChosen(null);
      onChosenChange(false);
      onError({ status: 422, code: prepared.problem });
      return;
    }
    const { file } = prepared;
    setChosen({ file, key: newIdempotencyKey(), previewUrl: null });
    onChosenChange(true);
    // A data URL needs no revoking, so it survives the page being hidden and shown again.
    const reader = new FileReader();
    reader.onload = () => {
      const previewUrl = typeof reader.result === "string" ? reader.result : null;
      setChosen((current) => (current?.file === file ? { ...current, previewUrl } : current));
    };
    reader.readAsDataURL(file);
  }

  async function send() {
    if (!chosen || disabled || preparing || sending.current) return;
    sending.current = true;
    setBusy(true);
    onError(null);
    const result = await sendSlip(bookingId, chosen.file, chosen.key);
    if (result.ok) {
      // This card goes away once the new state is read; if that fails, sending again is harmless.
      onError(await onRefresh());
    } else {
      onError(result.error);
      if (SLIP_CLOSED_CODES.includes(result.error.code)) await onRefresh();
    }
    sending.current = false;
    setBusy(false);
  }

  return (
    <section className="space-y-4 border-t border-border-subtle pt-7 pb-6">
      <SectionTitle step={numbered ? 2 : undefined}>{tr("ส่งสลิป", "Send the slip")}</SectionTitle>
      {/* The wrappers around the file input keep their places, so it stays mounted. */}
      <div className={chosen ? "flex items-center gap-3" : undefined}>
        {chosen?.previewUrl ? (
          <Image
            src={chosen.previewUrl}
            alt={tr("ตัวอย่างสลิปที่เลือก", "Preview of the chosen slip")}
            width={600}
            height={800}
            unoptimized
            className="h-24 w-auto max-w-24 shrink-0 rounded-lg border border-border-subtle object-contain"
          />
        ) : null}
        <div className={chosen ? "min-w-0" : undefined}>
          {chosen ? <p className="text-base">{tr("เลือกรูปแล้ว", "Image chosen")}</p> : null}
          <label
            className={`relative focus-within:ring-2 focus-within:ring-brand has-disabled:cursor-not-allowed has-disabled:opacity-50 ${
              chosen
                ? textLink
                : "flex min-h-[112px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-border-stronger bg-white p-3 text-center text-sm transition-colors duration-150 hover:bg-surface-muted active:bg-surface-muted"
            }`}
          >
            <input
              type="file"
              accept={SLIP_TYPES.join(",")}
              disabled={disabled || busy || preparing}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                // Cleared so that choosing the same file again is noticed.
                event.target.value = "";
                if (file) void choose(file);
              }}
            />
            {chosen ? (
              <span>{preparing ? tr("กำลังเตรียมรูป…", "Preparing the image…") : tr("เปลี่ยนรูป", "Change image")}</span>
            ) : (
              <>
                <span className="text-base font-medium">
                  {preparing ? tr("กำลังเตรียมรูป…", "Preparing the image…") : tr("เลือกรูปสลิป", "Choose the slip image")}
                </span>
                <span className="text-muted-foreground">
                  <Words>{tr("ภาพแคปหน้าจอหรือรูปถ่ายสลิป", "A screenshot or a photo of the slip")}</Words>
                </span>
              </>
            )}
          </label>
        </div>
      </div>
      {error ? (
        <Notice tone="red" alert>
          <Words>{describeBookingError(error, lang)}</Words>
        </Notice>
      ) : null}
      {chosen ? (
        <button type="button" onClick={() => void send()} disabled={busy || disabled || preparing} className={`${primaryButton} w-full`}>
          {busy ? tr("กำลังส่ง…", "Sending…") : tr("ส่งหลักฐานการโอน", "Send slip")}
        </button>
      ) : null}
    </section>
  );
}
