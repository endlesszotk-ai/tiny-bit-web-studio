"use client";

import React, { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { useCustomer } from "@/demos/lineqoa/components/booking/CustomerShell";
import {
  ActionBar,
  barButton,
  Dial,
  dialButton,
  DialFacts,
  DialTimes,
  fieldClass,
  LoadProblem,
  Notice,
  PageSkeleton,
  PageTitle,
  partTitle,
  StoppedDial,
  textLink,
} from "@/demos/lineqoa/components/booking/ui";
import { Baht } from "@/demos/lineqoa/components/Baht";
import { DayTrack, dialPart } from "@/demos/lineqoa/components/Dial";
import { Words } from "@/demos/lineqoa/components/Phrases";
import {
  createBooking,
  describeBookingError,
  fetchRooms,
  newIdempotencyKey,
  type ApiFailure,
  type CreateBookingInput,
} from "@/demos/lineqoa/lib/bookings/client";
import { bandTimes, bookingPriceSatang, dateText, hoursText, parseSelection, type Selection } from "@/demos/lineqoa/lib/bookings/customer-view";
import type { Room } from "@/demos/lineqoa/lib/bookings/types";
import { acceptPolicy, fetchPolicyAcceptance } from "@/demos/lineqoa/lib/customer-policy/client";
import { CURRENT_POLICY_VERSION } from "@/demos/lineqoa/lib/customer-policy/version";
// DEMO CHANGE: navigation stays inside the demo frame.
import { DemoLink, useDemoRouter, useDemoSearchParams } from "@/demos/lineqoa/lib/demo-router";
import { useLanguage } from "@/demos/lineqoa/lib/i18n/LanguageProvider";
import { bangkokInstant } from "@/demos/lineqoa/lib/time/bangkok";
import { normalizePhone } from "@/demos/lineqoa/lib/validation/parse";

const FIELD_LABEL = "mb-2 block text-base";

/** After these the chosen room or time cannot be booked, so the customer is sent back to page 1. */
const CHOOSE_AGAIN_CODES = ["DAY_TAKEN", "ROOM_CLOSED", "TOO_SOON", "TOO_FAR"];

type Acceptance = Awaited<ReturnType<typeof fetchPolicyAcceptance>>;

type Data =
  | { status: "loading" }
  | { status: "error"; error: ApiFailure }
  | { status: "ready"; rooms: Room[]; holdMinutes: number; acceptance: Acceptance };

/** Page 2: the customer's details, then the booking is created. */
export function BookingConfirm() {
  const searchParams = useDemoSearchParams();
  const query = searchParams.toString();
  const selection = parseSelection(new URLSearchParams(query));
  const { tr } = useLanguage();

  if (!selection) {
    return <DeadEnd message={tr("ข้อมูลการจองไม่ครบ กรุณาเลือกใหม่", "The booking details are incomplete. Please choose again.")} />;
  }
  return <ConfirmBooking key={query} selection={selection} />;
}

function DeadEnd({ message }: { message: string }) {
  const { tr } = useLanguage();
  return (
    <StoppedDial
      message={message}
      action={
        <DemoLink href="/" className={`${dialButton} w-full`}>
          {tr("เลือกใหม่", "Choose again")}
        </DemoLink>
      }
    />
  );
}

function ConfirmBooking({ selection }: { selection: Selection }) {
  const { lang, tr } = useLanguage();
  const router = useDemoRouter();
  const { displayName } = useCustomer();

  const [data, setData] = useState<Data>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState(() => displayName ?? "");
  const [phone, setPhone] = useState("");
  const [organization, setOrganization] = useState("");
  const [note, setNote] = useState("");
  const [showExtra, setShowExtra] = useState(false);
  const [ticked, setTicked] = useState(false);
  const [invalid, setInvalid] = useState({ name: false, phone: false, policy: false });
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);

  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const policyRef = useRef<HTMLInputElement>(null);
  const organizationRef = useRef<HTMLInputElement>(null);
  const sending = useRef(false);
  const booked = useRef(false);
  const idempotency = useRef<{ body: string; key: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([fetchRooms(), fetchPolicyAcceptance()]).then(([rooms, acceptance]) => {
      if (cancelled) return;
      // The page can stay mounted while hidden; when it is shown again after a
      // booking was made, the button must not stay busy.
      if (booked.current) {
        booked.current = false;
        sending.current = false;
        setBusy(false);
      }
      setData((current) => {
        if (rooms.ok) return { status: "ready", rooms: rooms.data.rooms, holdMinutes: rooms.data.hold_minutes, acceptance };
        // A failed reload keeps what is on screen.
        return current.status === "ready" ? current : { status: "error", error: rooms.error };
      });
    });
    return () => {
      cancelled = true;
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

  const room = data.rooms.find((r) => r.id === selection.room);
  if (!room) return <DeadEnd message={describeBookingError({ status: 0, code: "ROOM_CLOSED" }, lang)} />;

  const { acceptance, holdMinutes } = data;
  const needsConsent = !acceptance?.accepted;
  const total = bookingPriceSatang(room, selection.blocks);
  const startAt = bangkokInstant(selection.date, selection.hour);
  const endAt = bangkokInstant(selection.date, selection.hour + selection.blocks * 2);
  const times = bandTimes(startAt.toISOString(), endAt.toISOString());
  const nextDay = times.daysLater > 0 ? tr(" ถึงวันถัดไป", ", next\u00a0day") : "";

  function setAccepted(accepted: boolean, version: string) {
    setData((current) =>
      current.status === "ready" ? { ...current, acceptance: { policy_version: version, accepted } } : current,
    );
  }

  function stop(error: ApiFailure) {
    sending.current = false;
    setBusy(false);
    setFailure(error);
  }

  async function submit(roomId: string) {
    if (sending.current) return;
    const contactName = name.trim();
    const contactPhone = normalizePhone(phone);
    const problems = { name: contactName === "", phone: contactPhone === null, policy: needsConsent && !ticked };
    setInvalid(problems);
    if (contactName === "") return nameRef.current?.focus();
    if (contactPhone === null) return phoneRef.current?.focus();
    if (problems.policy) return policyRef.current?.focus();

    sending.current = true;
    setBusy(true);
    setFailure(null);
    const version = acceptance?.policy_version ?? CURRENT_POLICY_VERSION;
    if (needsConsent) {
      if (!(await acceptPolicy(version))) return stop({ status: 0, code: "UNKNOWN" });
      setAccepted(true, version);
    }

    const input: CreateBookingInput = {
      room_id: roomId,
      date: selection.date,
      start_hour: selection.hour,
      blocks: selection.blocks,
      confirmed_total_satang: total,
      contact_name: contactName,
      contact_phone: contactPhone,
      organization_name: organization.trim() || null,
      note: note.trim() || null,
    };
    // A retry of the same request reuses its key, so it cannot book twice.
    const body = JSON.stringify(input);
    if (idempotency.current?.body !== body) idempotency.current = { body, key: newIdempotencyKey() };
    const result = await createBooking(input, idempotency.current.key);

    if (result.ok) {
      idempotency.current = null;
      booked.current = true;
      router.replace(`/book/${result.data.booking.id}/pay`);
      return;
    }
    stop(result.error);
    if (result.error.code === "POLICY_NOT_ACCEPTED") {
      setTicked(false);
      setAccepted(false, version);
    }
    // The new total or the current policy version has to be read again.
    if (result.error.code === "PRICE_CHANGED" || result.error.code === "POLICY_NOT_ACCEPTED") setAttempt((n) => n + 1);
  }

  const nameError = invalid.name ? tr("กรุณากรอกชื่อผู้จอง", "Please enter a name") : null;
  const phoneError = invalid.phone ? tr("กรุณากรอกเบอร์โทรให้ถูกต้อง", "Please enter a valid phone number") : null;
  const policyError = invalid.policy && needsConsent ? tr("กรุณาติ๊กรับทราบก่อนจอง", "Please tick to accept before booking") : null;

  return (
    <form
      noValidate
      className="flex flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(room.id);
      }}
    >
      <Dial part={dialPart(selection.hour)} top={<PageTitle backHref="/">{tr("ยืนยันการจอง", "Confirm booking")}</PageTitle>}>
        <DialTimes start={times.start} end={times.end} />
        <div className="mt-6">
          <DayTrack startMs={startAt.getTime()} endMs={endAt.getTime()} />
        </div>
        <DialFacts>
          <p className="min-w-0 break-words font-medium">{room.name}</p>
          <p>{`${hoursText(selection.blocks, lang)}${nextDay}`}</p>
          <p className="w-full">{dateText(selection.date, lang)}</p>
        </DialFacts>
      </Dial>

      <div className="pb-8">
        <div className="grid grid-cols-1 gap-x-6 gap-y-5 pt-7 pb-6 min-[744px]:grid-cols-2 split:pt-0">
          <div>
            <label htmlFor="contact-name" className={FIELD_LABEL}>
              {tr("ชื่อผู้จอง", "Name")}
            </label>
            <input
              ref={nameRef}
              id="contact-name"
              type="text"
              autoComplete="name"
              required
              maxLength={100}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setInvalid((current) => ({ ...current, name: false }));
              }}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? "contact-name-error" : undefined}
              className={fieldClass}
            />
            <FieldError id="contact-name-error" message={nameError} />
          </div>

          <div>
            <label htmlFor="contact-phone" className={FIELD_LABEL}>
              {tr("เบอร์โทร", "Phone")}
            </label>
            <input
              ref={phoneRef}
              id="contact-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
                setInvalid((current) => ({ ...current, phone: false }));
              }}
              aria-invalid={phoneError ? true : undefined}
              aria-describedby={phoneError ? "contact-phone-error" : undefined}
              className={fieldClass}
            />
            <FieldError id="contact-phone-error" message={phoneError} />
          </div>

          {showExtra ? (
            <>
              <div className="col-span-full">
                <label htmlFor="organization-name" className={FIELD_LABEL}>
                  {tr("หน่วยงาน/บริษัท (ไม่บังคับ)", "Company (optional)")}
                </label>
                <input
                  ref={organizationRef}
                  id="organization-name"
                  type="text"
                  autoComplete="organization"
                  maxLength={120}
                  value={organization}
                  onChange={(event) => setOrganization(event.target.value)}
                  className={fieldClass}
                />
              </div>

              <div className="col-span-full">
                <label htmlFor="booking-note" className={FIELD_LABEL}>
                  {tr("หมายเหตุ เช่น ขอจัดโต๊ะ (ไม่บังคับ)", "Note, e.g. table layout (optional)")}
                </label>
                <textarea
                  id="booking-note"
                  rows={3}
                  maxLength={500}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  className={`${fieldClass} py-2`}
                />
              </div>
            </>
          ) : (
            <button
              type="button"
              className={`${textLink} justify-self-start`}
              onClick={() => {
                // Rendered at once, so focus can move to the field that just appeared.
                flushSync(() => setShowExtra(true));
                organizationRef.current?.focus();
              }}
            >
              {tr("เพิ่มหน่วยงานหรือหมายเหตุ", "Add company or note")}
            </button>
          )}
        </div>

        <h2 className={`mb-3 ${partTitle}`}>{tr("ก่อนยืนยัน", "Before you confirm")}</h2>
        <ul className="grid gap-x-8 gap-y-3.5 text-base min-[744px]:max-lg:grid-cols-2">
          <li>
            {tr(
              `ระบบจะเก็บห้องไว้ ${holdMinutes} นาทีหลังสร้างรายการ เพื่อรอโอนเงินและแนบสลิป`,
              `We hold the room for ${holdMinutes} minutes while you transfer the money and attach the slip.`,
            )}
          </li>
          <li>
            <Words>
              {tr(
                "ยอดที่ชำระใช้เป็นเครดิตค่าอาหารและเครื่องดื่มได้เต็มจำนวนในวันที่ใช้ห้อง ส่วนที่ใช้ไม่หมดไม่คืนเงินและไม่ยกยอด",
                "The full amount is credit for food and drinks during your visit. Unused credit is not refunded or carried over.",
              )}
            </Words>
          </li>
          <li>{tr("เวลาเริ่มนับเมื่อพนักงานเปิดห้องให้", "Your time starts when staff open the room.")}</li>
          <li>
            {tr(
              "ยกเลิกหรือเลื่อนเองไม่ได้ กรุณาติดต่อร้านทางแชท LINE",
              "You cannot cancel or change the booking yourself. Please contact the shop in the LINE chat.",
            )}
          </li>
        </ul>

        {needsConsent ? (
          <div className="mt-7 text-base">
            <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
              <input
                ref={policyRef}
                type="checkbox"
                checked={ticked}
                onChange={(event) => {
                  setTicked(event.target.checked);
                  setInvalid((current) => ({ ...current, policy: false }));
                }}
                aria-invalid={policyError ? true : undefined}
                aria-describedby={policyError ? "policy-error" : undefined}
                className="h-6 w-6 shrink-0"
              />
              <span>
                {tr("ฉันรับทราบ", "I have read and accept the")}{" "}
                {/* DEMO CHANGE: the privacy and terms pages are not in the demo, so they are plain text. */}
                <Words>{tr("นโยบายความเป็นส่วนตัว", "privacy notice")}</Words>{" "}
                {tr("และ", "and")}{" "}
                {tr("เงื่อนไข", "terms")}
              </span>
            </label>
            <FieldError id="policy-error" message={policyError} />
          </div>
        ) : null}
      </div>

      <ActionBar
        above={
          failure ? (
            <Notice tone="red" alert>
              <p>{describeBookingError(failure, lang)}</p>
              {failure.code === "TOO_MANY_UNPAID" ? (
                <DemoLink href="/my-bookings" className={textLink}>
                  {tr("ไปที่การจองของฉัน", "Go to my bookings")}
                </DemoLink>
              ) : null}
              {CHOOSE_AGAIN_CODES.includes(failure.code) ? (
                <DemoLink href="/" className={textLink}>
                  {tr("เลือกใหม่", "Choose again")}
                </DemoLink>
              ) : null}
            </Notice>
          ) : null
        }
        summary={
          <>
            <p className="font-display text-2xl leading-tight">
              <Baht satang={total} />
            </p>
            <p className="text-sm text-muted-foreground">{tr("เป็นเครดิตค่าอาหาร", "Credit for food and drinks")}</p>
          </>
        }
      >
        <button type="submit" disabled={busy} className={barButton}>
          {busy ? tr("กำลังสร้างรายการ…", "Creating…") : tr("ยืนยันและไปชำระเงิน", "Confirm and pay")}
        </button>
      </ActionBar>
    </form>
  );
}

function FieldError({ id, message }: { id: string; message: string | null }) {
  return message ? (
    <p id={id} className="mt-1 text-sm text-danger">
      {message}
    </p>
  ) : null;
}
