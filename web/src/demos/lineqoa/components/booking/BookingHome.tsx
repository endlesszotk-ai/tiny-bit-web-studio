"use client";

import React, { useEffect, useRef, useState } from "react";

import { ActionBar, barButton, Dial, DialTimes, DialTimesRow, Fold, LoadProblem, Notice, PageSkeleton, partTitle, StateText, StoppedDial } from "@/demos/lineqoa/components/booking/ui";
import { Baht } from "@/demos/lineqoa/components/Baht";
import { DayTrack, dialPart, hourOfDay, nowText } from "@/demos/lineqoa/components/Dial";
import { describeBookingError, fetchAvailability, fetchRooms, type ApiFailure } from "@/demos/lineqoa/lib/bookings/client";
import {
  bandTimes,
  bookingDates,
  bookingPriceSatang,
  calendarBlanks,
  capacityText,
  dateParts,
  dateText,
  DAY_PARTS,
  hourState,
  hoursText,
  isRoomClosedOn,
  selectionQuery,
  shortMonth,
  touchedDays,
} from "@/demos/lineqoa/lib/bookings/customer-view";
import type { ClosedRoomDay, Room } from "@/demos/lineqoa/lib/bookings/types";
// DEMO CHANGE: navigation stays inside the demo frame.
import { useDemoRouter } from "@/demos/lineqoa/lib/demo-router";
import { formatBaht } from "@/demos/lineqoa/lib/format";
import { useLanguage } from "@/demos/lineqoa/lib/i18n/LanguageProvider";
import { addDays, bangkokInstant } from "@/demos/lineqoa/lib/time/bangkok";

/** Past the last bookable day, so a booking that runs past midnight is still checked. */
const AVAILABILITY_DAYS = 32;
const CLOCK_REFRESH_MS = 60_000;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const HOURS_PER_PART = 6;
const BLOCK_CHOICES = [1, 2, 3, 4];
/** The part of the day shown before the customer picks one: the afternoon. */
const DEFAULT_PART = 2;

const FOCUS = "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-not-allowed";
const CHOICE = `transition-colors duration-150 ${FOCUS}`;
const CHOICE_SELECTED = "bg-brand text-white enabled:active:bg-brand-hover";
const CHOICE_PLAIN = "enabled:hover:bg-surface-muted enabled:active:bg-surface-muted disabled:text-muted-foreground";
/** Prices and start hours are cells of one ruled strip; one that cannot be picked is grey text on the paper. */
const STRIP = "grid gap-px overflow-hidden rounded-lg border border-border-stronger bg-border-stronger";
const CELL = `${CHOICE} min-h-[56px] tabular-nums focus-visible:relative focus-visible:z-10`;
const CELL_IDLE = "bg-white enabled:hover:bg-surface-muted enabled:active:bg-surface-muted disabled:bg-background disabled:text-muted-foreground";

type Data =
  | { status: "loading" }
  | { status: "error"; error: ApiFailure }
  | { status: "ready"; rooms: Room[]; closed: ClosedRoomDay[] };

type Part = "date" | "room" | "hour";

function loadAvailability() {
  const today = bookingDates(Date.now())[0];
  return fetchAvailability(today, addDays(today, AVAILABILITY_DAYS));
}

function hasSelectableHour(date: string, nowMs: number, hours: number[] = HOURS): boolean {
  return hours.some((hour) => hourState(date, hour, nowMs) === "ok");
}

function partHours(part: number): number[] {
  const { from } = DAY_PARTS[part];
  return HOURS.slice(from, from + HOURS_PER_PART);
}

/** "day": the room is taken that day. "overnight": the time runs into a day it is taken. */
function findConflict(
  closed: ClosedRoomDay[],
  roomId: string,
  date: string,
  hour: number | null,
  blocks: number,
): "day" | "overnight" | null {
  if (isRoomClosedOn(closed, roomId, date)) return "day";
  if (hour === null) return null;
  return touchedDays(date, hour, blocks).some((day) => isRoomClosedOn(closed, roomId, day)) ? "overnight" : null;
}

/** Page 1: choose the day, room, start hour and length. */
export function BookingHome() {
  const { lang, tr } = useLanguage();
  const [data, setData] = useState<Data>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([fetchRooms(), loadAvailability()]).then(([rooms, availability]) => {
      if (cancelled) return;
      setNowMs(Date.now());
      if (!rooms.ok) setData({ status: "error", error: rooms.error });
      else if (!availability.ok) setData({ status: "error", error: availability.error });
      else setData({ status: "ready", rooms: rooms.data.rooms, closed: availability.data.closed });
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    let cancelled = false;
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      setNowMs(Date.now());
      // Silent: a failed reload keeps what is on screen.
      void loadAvailability().then((availability) => {
        if (cancelled || !availability.ok) return;
        setData((current) => (current.status === "ready" ? { ...current, closed: availability.data.closed } : current));
      });
    };
    const timer = window.setInterval(() => setNowMs(Date.now()), CLOCK_REFRESH_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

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
  if (data.rooms.length === 0) {
    return <StoppedDial message={tr("ขณะนี้ยังไม่เปิดรับจอง", "No rooms are open for booking right now.")} />;
  }
  return <BookingForm rooms={data.rooms} closed={data.closed} nowMs={nowMs} />;
}

/** One page that opens one part at a time: date, room and hours, start time. */
function BookingForm({ rooms, closed, nowMs }: { rooms: Room[]; closed: ClosedRoomDay[]; nowMs: number }) {
  const { lang, tr } = useLanguage();
  const router = useDemoRouter();
  const dates = bookingDates(nowMs);
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<number | null>(null);
  const [pickedHour, setPickedHour] = useState<number | null>(null);
  const [pickedPart, setPickedPart] = useState<number | null>(null);
  const [open, setOpen] = useState<Part | "none">("date");

  const date = pickedDate !== null && dates.includes(pickedDate) ? pickedDate : null;
  const room = rooms.find((r) => r.id === roomId) ?? null;
  const hour = date !== null && pickedHour !== null && hourState(date, pickedHour, nowMs) === "ok" ? pickedHour : null;
  // Without a date there is nothing else to choose yet.
  const shown = date === null ? "date" : open;

  const conflict = date !== null && room && blocks !== null ? findConflict(closed, room.id, date, hour, blocks) : null;
  let problem: string | null = null;
  if (conflict === "day") {
    problem = tr(
      "ห้องนี้ถูกจองในวันนั้นแล้ว กรุณาเลือกวันหรือห้องใหม่",
      "This room is already booked on that day. Please choose another day or room.",
    );
  } else if (conflict === "overnight") {
    problem = tr(
      "เวลานี้ข้ามเที่ยงคืนไปวันที่ห้องถูกจองแล้ว กรุณาเลือกเวลาเริ่มหรือระยะเวลาใหม่",
      "This time runs past midnight into a day the room is already booked. Please choose another start time or duration.",
    );
  }

  const startAt = date !== null && hour !== null ? bangkokInstant(date, hour) : null;
  const endAt = date !== null && hour !== null && blocks !== null ? bangkokInstant(date, hour + blocks * 2) : null;
  const times = startAt && endAt ? bandTimes(startAt.toISOString(), endAt.toISOString()) : null;
  const nextDay = times && times.daysLater > 0 ? tr(" ถึงวันถัดไป", ", next\u00a0day") : "";

  // Moves focus along when a tap closes the part it was in.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const focusedPart = useRef(shown);
  useEffect(() => {
    if (focusedPart.current === shown) return;
    focusedPart.current = shown;
    const target = shown === "none" ? continueRef.current : headingRef.current;
    target?.focus({ preventScroll: true });
    // The whole part, clear of the sticky header and bottom bar; focus alone would show only its heading.
    target?.closest("section")?.scrollIntoView({ block: "nearest" });
    // All chosen: the dial at the top holds the answer.
    if (shown === "none") window.scrollTo({ top: 0 });
  }, [shown]);

  function pickDate(day: string) {
    const keepsRoom = room !== null && !isRoomClosedOn(closed, room.id, day);
    setPickedDate(day);
    if (!keepsRoom) {
      setRoomId(null);
      setBlocks(null);
    }
    setPickedHour(null);
    setPickedPart(null);
    setOpen(keepsRoom ? "hour" : "room");
  }

  function pickPrice(day: string, pickedRoomId: string, pickedBlocks: number) {
    setRoomId(pickedRoomId);
    setBlocks(pickedBlocks);
    setOpen(hour !== null && findConflict(closed, pickedRoomId, day, hour, pickedBlocks) === null ? "none" : "hour");
  }

  function pickHour(day: string, nextHour: number) {
    setPickedHour(nextHour);
    setOpen(room && blocks !== null && findConflict(closed, room.id, day, nextHour, blocks) === null ? "none" : "hour");
  }

  const title = tr("จองห้องประชุม", "Book a meeting room");
  const dateLabel = tr("วันที่", "Date");
  const dateValue = date === null ? null : dateText(date, lang);
  const roomLabel = tr("ห้อง", "Room");
  const roomValue = room && blocks !== null ? `${room.name} ${hoursText(blocks, lang)}` : null;
  const hourLabel = tr("เวลาเริ่ม", "Start time");
  const hourValue = hour === null ? null : hourText(hour);

  return (
    <div className="flex flex-1 flex-col">
      {/* The colour of the hour now, then of the hour that was picked. */}
      <Dial
        size="form"
        part={dialPart(hour ?? hourOfDay(nowMs))}
        top={
          <>
            <Fold open={times === null}>
              <h1 className="font-display dial-title font-light leading-[1.4]">{title}</h1>
              <p className="text-sm text-muted-foreground min-[744px]:text-base">
                <span className="inline-block">{tr("ยอดที่ชำระใช้เป็นเครดิต", "The full amount is credit")}</span>
                {/* English needs a space between the two parts; Thai does not. */}
                {tr("", " ")}
                <span className="inline-block">{tr("ค่าอาหารและเครื่องดื่มได้เต็มจำนวน", "for food and drinks")}</span>
              </p>
            </Fold>
            <Fold open={times !== null}>
              <div className="flex justify-between gap-4 pb-4 text-base">
                <h1>{title}</h1>
                <p>{`${hoursText(blocks ?? 0, lang)}${nextDay}`}</p>
              </div>
            </Fold>
          </>
        }
      >
        {/* While a part is open again on a phone, the times take one line, so that the part stays on the screen. */}
        <div className="min-[744px]:hidden">
          <Fold open={times !== null && shown !== "none"}>{times ? <DialTimesRow start={times.start} end={times.end} /> : null}</Fold>
          <Fold open={times !== null && shown === "none"}>{times ? <DialTimes settle start={times.start} end={times.end} /> : null}</Fold>
        </div>
        <div className="max-[743px]:hidden">
          <Fold open={times !== null}>{times ? <DialTimes settle start={times.start} end={times.end} /> : null}</Fold>
        </div>
        {startAt && endAt && times ? (
          <div className="mt-6">
            <DayTrack startMs={startAt.getTime()} endMs={endAt.getTime()} />
          </div>
        ) : (
          <DayTrack nowMs={nowMs} nowLabel={nowText(nowMs, lang)} />
        )}
      </Dial>

      {/* On an iPad the form has one height at every step (`globals.css` sizes the numerals by it), and the dial has the rest. */}
      <div className="pt-2 pb-6 min-[744px]:pt-0 min-[744px]:pb-4 min-[744px]:max-lg:min-h-(--form-h)">
        <div className="hidden grid-cols-3 gap-x-8 border-b border-border-subtle min-[744px]:grid">
          <StepCell label={dateLabel} value={dateValue} open={shown === "date"} onOpen={() => setOpen("date")} />
          <StepCell label={roomLabel} value={roomValue} open={shown === "room"} disabled={date === null} onOpen={() => setOpen("room")} />
          <StepCell
            label={hourLabel}
            value={hourValue}
            open={shown === "hour" || shown === "none"}
            disabled={date === null || room === null}
            onOpen={() => setOpen("hour")}
          />
        </div>

        {shown === "date" ? (
          <DatePart headingRef={headingRef} dates={dates} date={date} rooms={rooms} closed={closed} nowMs={nowMs} onPick={pickDate} />
        ) : (
          <StepRow label={dateLabel} value={dateValue} onOpen={() => setOpen("date")} />
        )}

        {shown === "room" && date !== null ? (
          <RoomPart
            headingRef={headingRef}
            date={date}
            rooms={rooms}
            closed={closed}
            roomId={roomId}
            blocks={blocks}
            onPick={(pickedRoomId, pickedBlocks) => pickPrice(date, pickedRoomId, pickedBlocks)}
          />
        ) : (
          <StepRow label={roomLabel} value={roomValue} disabled={date === null} onOpen={() => setOpen("room")} />
        )}

        {(shown === "hour" || shown === "none") && date !== null ? (
          // On a wide screen the hours stay open, so that the page keeps its shape after the last choice.
          <div className={shown === "none" ? "max-[743px]:hidden" : undefined}>
            <HourPart
              headingRef={headingRef}
              date={date}
              hour={hour}
              nowMs={nowMs}
              pickedPart={pickedPart}
              onPickPart={setPickedPart}
              onPick={(nextHour) => pickHour(date, nextHour)}
            />
          </div>
        ) : null}
        {shown === "hour" ? null : (
          <StepRow label={hourLabel} value={hourValue} disabled={date === null || room === null} onOpen={() => setOpen("hour")} />
        )}
      </div>

      <ActionBar
        // Beside the button it stops, so that it is seen wherever the page is scrolled to.
        above={
          problem ? (
            <Notice tone="red" alert>
              {problem}
            </Notice>
          ) : null
        }
        summary={
          room && blocks !== null ? (
            <>
              <p className="font-display text-2xl leading-tight">
                <Baht satang={bookingPriceSatang(room, blocks)} />
              </p>
              <p className="text-sm text-muted-foreground">{tr("เป็นเครดิตค่าอาหาร", "Credit for food and drinks")}</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {date === null ? tr("เลือกวันที่ก่อน", "Choose a date first") : tr("เลือกห้องและจำนวนชั่วโมง", "Choose a room and hours")}
            </p>
          )
        }
      >
        <button
          ref={continueRef}
          type="button"
          disabled={date === null || !room || blocks === null || hour === null || problem !== null}
          onClick={() => {
            if (date !== null && room && blocks !== null && hour !== null) {
              router.push(`/book/confirm?${selectionQuery({ room: room.id, date, hour, blocks })}`);
            }
          }}
          className={barButton}
        >
          {tr("ดำเนินการจอง", "Continue")}
        </button>
      </ActionBar>
    </div>
  );
}

const hourText = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

type Step = { label: string; value: string | null; disabled?: boolean; onOpen: () => void };

/** A closed part on a phone: its value, and a tap that opens it again. */
function StepRow({ label, value, disabled, onOpen }: Step) {
  const { tr } = useLanguage();
  return (
    <button
      type="button"
      aria-expanded={false}
      disabled={disabled}
      onClick={onOpen}
      className={`flex min-h-[64px] w-full items-center gap-3 border-b border-border-subtle py-2 text-left enabled:active:bg-surface-muted min-[744px]:hidden ${FOCUS}`}
    >
      <span className="w-[76px] shrink-0 text-base text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 break-words text-base font-medium tabular-nums">{value}</span>
      {disabled ? null : (
        <span className="shrink-0 text-base underline decoration-1 underline-offset-4">
          {value === null ? tr("เลือก", "Choose") : tr("แก้ไข", "Edit")}
        </span>
      )}
    </button>
  );
}

/** The same part from 744 px: the three stand side by side, so that the open one always starts at the same height. */
function StepCell({ label, value, open, disabled, onOpen }: Step & { open: boolean }) {
  const { tr } = useLanguage();
  return (
    <button
      type="button"
      aria-expanded={open}
      disabled={disabled}
      onClick={onOpen}
      className={`-mb-px flex min-h-[72px] lg:min-h-[88px] flex-col justify-center border-b-2 text-left ${FOCUS} ${open ? "border-brand" : "border-transparent"}`}
    >
      {/* The link stands right after its own label: at the far end of the cell it reads as part of the next one. */}
      <span className="flex items-baseline gap-3 text-sm text-muted-foreground">
        {label}
        {disabled || open ? null : (
          <span className="text-foreground underline decoration-1 underline-offset-4">{value === null ? tr("เลือก", "Choose") : tr("แก้ไข", "Edit")}</span>
        )}
      </span>
      <span className="min-h-[26px] text-base font-medium tabular-nums">{value}</span>
    </button>
  );
}

function OpenPart({
  id,
  title,
  note,
  headingRef,
  children,
}: {
  id: string;
  title: string;
  note: string;
  headingRef: React.Ref<HTMLHeadingElement>;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="scroll-mt-14 scroll-mb-24 pt-5 pb-7 max-[743px]:border-b max-[743px]:border-border-subtle min-[744px]:pt-5 min-[744px]:pb-0 lg:pt-6 lg:pb-2">
      <div className="mb-4 min-[744px]:max-lg:mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
        {/* ui-ok: focus target of a script, not a control */}
        <h2 id={id} ref={headingRef} tabIndex={-1} className={`shrink-0 outline-none ${partTitle}`}>
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{note}</p>
      </div>
      {children}
    </section>
  );
}

function DatePart(props: {
  headingRef: React.Ref<HTMLHeadingElement>;
  dates: string[];
  date: string | null;
  rooms: Room[];
  closed: ClosedRoomDay[];
  nowMs: number;
  onPick: (date: string) => void;
}) {
  const { dates, date, rooms, closed, nowMs, onPick } = props;
  const { lang, tr } = useLanguage();
  const blanks = calendarBlanks(dates[0]);
  const firstMonday = addDays(dates[0], -blanks);

  return (
    <OpenPart
      id="date-title"
      headingRef={props.headingRef}
      title={tr("เลือกวันที่", "Choose a date")}
      note={tr("จองล่วงหน้าได้ 30 วัน", "Up to 30 days ahead")}
    >
      <div className="grid grid-cols-7 gap-y-1 max-[359px]:-mx-3.5 min-[744px]:max-lg:gap-y-0">
        {Array.from({ length: 7 }, (_, offset) => (
          <span key={`weekday-${offset}`} aria-hidden="true" className="border-b border-border-subtle pb-2 min-[744px]:max-lg:mb-1 text-center text-sm text-muted-foreground">
            {dateParts(addDays(firstMonday, offset), lang).weekday}
          </span>
        ))}
        {Array.from({ length: blanks }, (_, index) => (
          <span key={`blank-${index}`} aria-hidden="true" />
        ))}
        {dates.map((day) => {
          const full = rooms.every((r) => isRoomClosedOn(closed, r.id, day));
          let mark = "";
          if (full) mark = tr("เต็ม", "Full");
          else if (day === dates[0]) mark = tr("วันนี้", "Today");
          else if (day.endsWith("-01")) mark = shortMonth(day, lang);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={day === date}
              disabled={full || !hasSelectableHour(day, nowMs)}
              aria-label={full ? `${dateText(day, lang)} ${tr("เต็ม", "Full")}` : dateText(day, lang)}
              onClick={() => onPick(day)}
              className={`${CHOICE} flex min-h-[50px] flex-col items-center justify-center rounded-lg min-[744px]:max-lg:min-h-[46px] lg:min-h-[60px] ${day === date ? CHOICE_SELECTED : CHOICE_PLAIN}`}
            >
              <span className="font-display text-xl leading-5">{dateParts(day, lang).day}</span>
              {/* Clear of the figure: the marks of "วันนี้" stand 6 px higher than the letters of "ม.ค.". */}
              <span className="mt-1 min-h-5 text-sm leading-5">{mark}</span>
            </button>
          );
        })}
      </div>
    </OpenPart>
  );
}

/** A table of rooms and prices: one tap picks the room and the hours. */
function RoomPart(props: {
  headingRef: React.Ref<HTMLHeadingElement>;
  date: string;
  rooms: Room[];
  closed: ClosedRoomDay[];
  roomId: string | null;
  blocks: number | null;
  onPick: (roomId: string, blocks: number) => void;
}) {
  const { date, rooms, closed, roomId, blocks, onPick } = props;
  const { lang, tr } = useLanguage();

  return (
    <OpenPart
      id="rooms-title"
      headingRef={props.headingRef}
      title={tr("แตะราคาเพื่อเลือก", "Tap a price")}
      note={tr("ห้องละ 1\u00a0การ\u2060จอง\u2060ต่อวัน", "One booking per room a day")}
    >
      {rooms.map((room) => {
        const taken = isRoomClosedOn(closed, room.id, date);
        return (
          <div key={room.id} className="py-4 not-last:border-b not-last:border-border-subtle first-of-type:pt-0 last:pb-0 min-[744px]:flex min-[744px]:min-h-[88px] min-[744px]:items-center min-[744px]:gap-6">
            <div className={taken ? "flex-1" : "min-[744px]:w-[34%] min-[744px]:shrink-0"}>
              <div className={`flex items-baseline justify-between gap-3 ${taken ? "" : "min-[744px]:block"}`}>
                <p className={`min-w-0 text-base font-medium ${taken ? "text-muted-foreground" : ""}`}>{room.name}</p>
                {taken ? (
                  <StateText tone="grey" label={tr("ไม่ว่าง", "Not available")} />
                ) : (
                  <p className="shrink-0 text-sm text-muted-foreground">{capacityText(room.capacity_label, lang)}</p>
                )}
              </div>
              {room.description ? <p className="text-sm text-muted-foreground">{room.description}</p> : null}
            </div>
            {taken ? null : (
              <div className={`mt-3 flex-1 grid-cols-4 min-[744px]:mt-0 ${STRIP}`}>
                {BLOCK_CHOICES.map((choice) => {
                  const price = formatBaht(bookingPriceSatang(room, choice));
                  const selected = room.id === roomId && choice === blocks;
                  return (
                    <button
                      key={choice}
                      type="button"
                      aria-pressed={selected}
                      aria-label={`${room.name} ${hoursText(choice, lang)} ${price}`}
                      onClick={() => onPick(room.id, choice)}
                      className={`${CELL} flex flex-col items-center justify-center py-1.5 ${selected ? CHOICE_SELECTED : CELL_IDLE}`}
                    >
                      <span className={`text-sm ${selected ? "" : "text-muted-foreground"}`}>{hoursText(choice, lang)}</span>
                      <span className="text-base font-medium">{price.replace("฿", "")}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </OpenPart>
  );
}

function HourPart(props: {
  headingRef: React.Ref<HTMLHeadingElement>;
  date: string;
  hour: number | null;
  nowMs: number;
  pickedPart: number | null;
  onPickPart: (part: number) => void;
  onPick: (hour: number) => void;
}) {
  const { date, hour, nowMs, pickedPart, onPickPart, onPick } = props;
  const { lang, tr } = useLanguage();

  const bookable = DAY_PARTS.map((_, index) => hasSelectableHour(date, nowMs, partHours(index)));
  let part: number;
  if (pickedPart !== null && bookable[pickedPart]) part = pickedPart;
  else if (hour !== null) part = Math.floor(hour / HOURS_PER_PART);
  else if (bookable[DEFAULT_PART] || !bookable.includes(true)) part = DEFAULT_PART;
  else part = bookable.indexOf(true);

  const hourCell = (h: number) => (
    <button
      key={h}
      type="button"
      data-hour={h}
      aria-pressed={h === hour}
      disabled={hourState(date, h, nowMs) !== "ok"}
      onClick={() => onPick(h)}
      className={`${CELL} text-base min-[744px]:min-h-[44px] ${h === hour ? CHOICE_SELECTED : CELL_IDLE}`}
    >
      {hourText(h)}
    </button>
  );

  return (
    <OpenPart id="hour-title" headingRef={props.headingRef} title={tr("เริ่มกี่โมง", "Start time")} note={dateText(date, lang)}>
      <div className="min-[744px]:hidden">
        <div className="grid grid-cols-4 border-b border-border-subtle max-[359px]:grid-cols-[repeat(4,auto)]">
          {DAY_PARTS.map(({ from, label }, index) => (
            <button
              key={from}
              type="button"
              aria-pressed={index === part}
              disabled={!bookable[index]}
              onClick={() => onPickPart(index)}
              className={`min-h-[48px] border-b-2 text-base disabled:text-muted-foreground ${FOCUS} ${index === part ? "border-brand font-medium" : "border-transparent text-muted-foreground"}`}
            >
              {tr(label[0], label[1])}
            </button>
          ))}
        </div>
        <div className={`mt-4 grid-cols-3 ${STRIP}`}>{partHours(part).map(hourCell)}</div>
      </div>
      {/* All 24 hours at once where there is room, under the colours of their dials. */}
      <div className="hidden grid-cols-4 gap-x-4 min-[744px]:grid">
        {DAY_PARTS.map(({ from, label }, index) => (
          <div key={from} role="group" aria-label={tr(label[0], label[1])}>
            <p aria-hidden="true" className="flex items-center gap-2 pb-2 text-sm text-muted-foreground">
              <span data-dial={dialPart(from)} className="dial size-3" />
              {tr(label[0], label[1])}
            </p>
            <div className={STRIP}>{partHours(index).map(hourCell)}</div>
          </div>
        ))}
      </div>
    </OpenPart>
  );
}
