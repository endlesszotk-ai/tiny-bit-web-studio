"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

import { dialPart, hourOfDay } from "@/demos/lineqoa/components/Dial";
import { AdminScheduleSheet } from "@/demos/lineqoa/components/admin/bookings/AdminScheduleSheet";
import { reopenNotice, reopenQuestion } from "@/demos/lineqoa/components/admin/bookings/booking-questions";
import {
  assignLanes,
  awaitsAcknowledgement,
  barPosition,
  byStart,
  dayPercent,
  daySummary,
  dayText,
  itemKey,
  itemState,
  itemsOnDay,
  itemStatusClass,
  itemStatusText,
  itemTimeText,
  itemTitle,
  matchesFilter,
  openingHour,
  SCHEDULE_FILTERS,
  weekStart,
  type ScheduleFilter,
} from "@/demos/lineqoa/components/admin/bookings/schedule-view";
import { timeLeft, toBangkokInput } from "@/demos/lineqoa/components/admin/bookings/visit-view";
import { useAdminConfirm } from "@/demos/lineqoa/components/admin/shell/AdminConfirmSheet";
import {
  choiceButton,
  EmptyDial,
  errorText,
  FilterTabs,
  inputClass,
  okText,
  ProblemDial,
  ReloadButton,
  smallButton,
  textButton,
} from "@/demos/lineqoa/components/admin/shell/admin-form-ui";
import { ChevronLeft, ChevronRight } from "@/demos/lineqoa/components/icons";
import type { ApiResult } from "@/demos/lineqoa/lib/admin-api/client";
import { formatBaht } from "@/demos/lineqoa/lib/format";
import { describeScheduleFailure, fetchSchedule, reopenRoomDay } from "@/demos/lineqoa/lib/schedule/client";
import type { Schedule, ScheduleClosedDay, ScheduleItem, ScheduleRoom } from "@/demos/lineqoa/lib/schedule/types";
import { addDays, bangkokDate, isCalendarDate } from "@/demos/lineqoa/lib/time/bangkok";

const REFRESH_MS = 30_000;
const TICK_MS = 10_000;
/** A two-hour booking still holds its three lines of text. */
const HOUR_PX = 32;
/** A bar is never shorter than a touch target. */
const MIN_BAR_PX = 44;
const HOUR_LINES = Array.from({ length: 12 }, (_, i) => i * 2);

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";
const itemBase = `cursor-pointer rounded-lg border text-left ${focusRing} focus-visible:ring-offset-2`;

/** A visit that has run past its end. */
const overText = (item: ScheduleItem, now: number): string | null => {
  if (itemState(item) !== "IN_USE" || !item.visit) return null;
  const left = timeLeft(item.visit.ends_at, now);
  return left.level === "over" ? left.text : null;
};

/**
 * What staff must do is solid, so that it is seen first: ink for a booking to acknowledge or a slip
 * to check, red for a room past its time. A room in use has an ink edge, a coming booking a thin
 * outline, and one that is over only its ground.
 */
function itemButton(item: ScheduleItem, now: number): string {
  if (overText(item, now)) return `${itemBase} dial border-transparent`;
  if (awaitsAcknowledgement(item) || item.booking?.awaiting_review) {
    return `${itemBase} on-brand border-transparent hover:bg-brand-hover active:bg-brand-hover`;
  }
  switch (itemState(item)) {
    case "IN_USE":
      return `${itemBase} border-foreground border-l-[5px] bg-white hover:bg-surface-muted active:bg-surface-muted`;
    case "CONFIRMED":
    case "PENDING_PAYMENT":
    case "PENDING_VERIFY":
      return `${itemBase} border-border-stronger bg-white hover:bg-surface-muted active:bg-surface-muted`;
    default:
      return `${itemBase} border-transparent bg-surface-muted hover:border-border-stronger`;
  }
}

type ViewMode = "day" | "week";

type GridProps = {
  rooms: ScheduleRoom[];
  items: ScheduleItem[];
  today: string;
  now: number;
  onSelect: (item: ScheduleItem) => void;
};

function StatusText({ item, now }: { item: ScheduleItem; now: number }) {
  const over = overText(item, now);
  return <span className={`font-medium ${over ? "text-danger-strong" : itemStatusClass(item)}`}>{over ?? itemStatusText(item)}</span>;
}

function RoomHeading({ room }: { room: ScheduleRoom }) {
  return (
    <>
      <span className="block break-words text-base font-medium">{room.name}</span>
      <span className="block break-words text-sm font-normal text-muted-foreground">{room.is_active ? room.capacity_label : "ปิดให้บริการ"}</span>
    </>
  );
}

/** One day as a timetable: a column per room, the hours running down. It scrolls by itself and opens at the hours that matter. */
function DayTimetable({ rooms, items, today, onSelect, day, now, startAtNow }: GridProps & { day: string; startAtNow: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  /** Chosen once, so that a refresh never moves what staff are reading. */
  const [openAt] = useState(() => openingHour(items, day, startAtNow ? now : null));
  useEffect(() => {
    if (box.current) box.current.scrollTop = openAt * HOUR_PX;
  }, [openAt]);
  const columns = { gridTemplateColumns: `3.25rem repeat(${rooms.length}, minmax(0, 1fr))` };
  return (
    <div
      ref={box}
      role="region"
      aria-label={`ตารางเวลา ${dayText(day)}`}
      tabIndex={0}
      // 41rem is what stands above it and the bottom bar, so that it ends on the first screen of an iPad.
      className={`relative max-h-[max(26rem,calc(100dvh-41rem))] scroll-pt-16 overflow-y-auto border-b border-border-subtle ${focusRing}`}
    >
      <div className="sticky top-0 z-10 grid gap-x-3 border-b border-foreground bg-background py-2" style={columns}>
        <span />
        {rooms.map((room) => (
          <h2 key={room.id} className="min-w-0">
            <RoomHeading room={room} />
          </h2>
        ))}
      </div>
      <div className="relative grid gap-x-3" style={{ ...columns, height: 24 * HOUR_PX }}>
        {HOUR_LINES.map((hour) => (
          <div key={hour} aria-hidden="true" className="absolute inset-x-0 border-t border-border-subtle first:border-t-0" style={{ top: hour * HOUR_PX }}>
            {/* The label of the present moment stands here instead when the two would meet. */}
            <span className={`pl-2.5 text-sm tabular-nums text-muted-foreground ${day === today && Math.abs(hourOfDay(now) - hour) < 0.75 ? "invisible" : ""}`}>{String(hour).padStart(2, "0")}:00</span>
          </div>
        ))}
        {/* The colours of the four parts of the day, as on the customer pages. */}
        <div aria-hidden="true" className="absolute inset-y-0 left-0 flex w-1 flex-col">
          {[0, 6, 12, 18].map((hour) => (
            <span key={hour} data-dial={dialPart(hour)} className="dial flex-1" />
          ))}
        </div>
        {day === today ? (
          <div aria-hidden="true" className="absolute inset-x-0 border-t-2 border-brand" style={{ top: `${dayPercent(now, day)}%` }}>
            <span className="absolute top-0 left-1 bg-background px-1.5 text-sm font-medium tabular-nums">{toBangkokInput(new Date(now).toISOString()).slice(11)}</span>
          </div>
        ) : null}
        <span />
        {rooms.map((room) => {
          const roomItems = itemsOnDay(items.filter((item) => item.room_id === room.id), day);
          const lanes = assignLanes(roomItems, (MIN_BAR_PX / HOUR_PX) * 60 * 60_000);
          const laneCount = Math.max(0, ...lanes) + 1;
          return (
            <div key={room.id} className="relative min-w-0">
              {roomItems.map((item, index) => {
                const { start, length } = barPosition(item, day);
                const title = itemTitle(item);
                const time = itemTimeText(item, day);
                const state = overText(item, now) ?? itemStatusText(item);
                return (
                  <button
                    key={itemKey(item)}
                    type="button"
                    title={`${title} · ${time} · ${state}`}
                    aria-label={`${room.name} · ${title} · ${time} · ${state}`}
                    data-dial={overText(item, now) ? "over" : undefined}
                    onClick={() => onSelect(item)}
                    className={`${itemButton(item, now)} absolute flex flex-col justify-start overflow-hidden px-2.5 py-1 text-sm leading-[18px]`}
                    style={{
                      // A short bar is made taller without leaving the day.
                      top: `min(${start}%, calc(100% - ${MIN_BAR_PX}px))`,
                      height: `${length}%`,
                      minHeight: MIN_BAR_PX,
                      left: `${(lanes[index] / laneCount) * 100}%`,
                      width: `${100 / laneCount}%`,
                    }}
                  >
                    <span className="block w-full shrink-0 truncate font-bold">{title}</span>
                    <span className="block w-full shrink-0 truncate tabular-nums">{time}</span>
                    {/* Bars side by side have no room for the full text, and waiting is the part staff must act on. */}
                    <span className={`block w-full shrink-0 truncate font-medium ${overText(item, now) ? "text-danger-strong" : itemStatusClass(item)}`}>
                      {awaitsAcknowledgement(item) ? "รอรับทราบ" : state}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A week with the same room columns, one row per day. */
function WeekTimetable({ rooms, items, today, now, onSelect, days, onOpenDay }: GridProps & { days: string[]; onOpenDay: (day: string) => void }) {
  return (
    <table className="w-full table-fixed border-collapse">
      <thead>
        <tr className="border-b border-foreground">
          <td className="w-32" />
          {rooms.map((room) => (
            <th key={room.id} scope="col" className="px-1.5 py-2 text-left align-top">
              <RoomHeading room={room} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {days.map((day) => (
          <tr key={day} className="border-b border-border-subtle align-top">
            <th scope="row" className="py-1.5 pr-2 text-left font-normal">
              <button type="button" onClick={() => onOpenDay(day)} className={`${textButton} text-left whitespace-nowrap ${day === today ? "font-bold" : ""}`}>
                {dayText(day)}
              </button>
              {day === today ? <span className="block text-sm font-bold">วันนี้</span> : null}
            </th>
            {rooms.map((room) => (
              <td key={room.id} className="px-1.5 py-1.5">
                <ul className="space-y-1.5">
                  {itemsOnDay(items.filter((item) => item.room_id === room.id), day)
                    .sort(byStart)
                    .map((item) => (
                      <li key={itemKey(item)}>
                        <button type="button" data-dial={overText(item, now) ? "over" : undefined} onClick={() => onSelect(item)} className={`${itemButton(item, now)} min-h-[44px] w-full px-2 py-1 text-sm`}>
                          <span className="block break-words font-bold tabular-nums">{itemTimeText(item, day)}</span>
                          <span className="block break-words">{itemTitle(item)}</span>
                          <StatusText item={item} now={now} />
                        </button>
                      </li>
                    ))}
                </ul>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The phone layout of both views: rows by day, then by time. */
function Agenda({ rooms, items, today, now, onSelect, days, emptyText }: GridProps & { days: string[]; emptyText: string }) {
  const groups = days.map((day) => ({ day, items: itemsOnDay(items, day).sort(byStart) })).filter((group) => group.items.length > 0);

  return (
    <div className="space-y-5 min-[744px]:hidden">
      {groups.length === 0 ? <EmptyDial live={days.includes(today)}>{emptyText}</EmptyDial> : null}
      {groups.map((group) => (
        <section key={group.day} aria-label={dayText(group.day)}>
          {/* The date above the list already names the one day of the day view. */}
          {days.length > 1 ? (
            <h2 className="border-b border-foreground pb-2 font-display text-xl leading-snug">
              {dayText(group.day)}
              {group.day === today ? " (วันนี้)" : ""}
            </h2>
          ) : null}
          <ul>
            {group.items.map((item) => (
              <li key={itemKey(item)} className="border-b border-border-subtle">
                <button type="button" onClick={() => onSelect(item)} className={`flex min-h-[60px] w-full items-center gap-3 rounded-lg py-3 text-left cursor-pointer active:bg-surface-muted ${focusRing}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-display text-xl">{itemTimeText(item, group.day)}</span>
                    <span className="block break-words text-base">{itemTitle(item)}</span>
                    <span className="block break-words text-base">
                      <span className="text-muted-foreground">{rooms.find((r) => r.id === item.room_id)?.name}</span> <StatusText item={item} now={now} />
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" size={20} className="shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const arrowButton = `${smallButton} inline-flex w-12 shrink-0 items-center justify-center`;

/** The date in our own words, with the browser's date picker under the finger. */
function DateField({ day, text, onPick }: { day: string; text: string; onPick: (day: string) => void }) {
  return (
    <div className="relative flex min-h-[48px] min-w-0 flex-1 items-center justify-center rounded-lg border border-border-stronger bg-white px-2 py-1 text-center text-base font-bold leading-snug hover:bg-surface-muted focus-within:ring-2 focus-within:ring-brand">
      <span aria-hidden="true">{text}</span>
      <input
        type="date"
        aria-label="ไปวันที่"
        // ui-ok: the box around it shows the focus ring
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        value={day}
        onClick={(e) => {
          // A computer opens the picker only from its small icon, which is not visible here.
          try {
            e.currentTarget.showPicker();
          } catch {
            // Not supported or not allowed: typing the date still works.
          }
        }}
        onChange={(e) => {
          if (isCalendarDate(e.target.value)) onPick(e.target.value);
        }}
      />
    </div>
  );
}

// DEMO CHANGE: no `onOpenVisits`; the rooms-in-use screen is not in the demo.
export function AdminSchedule({ onOpenSlips }: {
  onOpenSlips: (bookingId?: string) => void;
}) {
  const [mode, setMode] = useState<ViewMode>("day");
  /** Null follows today. */
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [filter, setFilter] = useState<ScheduleFilter>("active");
  /** Narrows the list on a phone; from 744 px every room has its own column. */
  const [chosenRoom, setChosenRoom] = useState("");
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [loadError, setLoadError] = useState<{ from: string; to: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ key: string; message: string } | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Server-corrected time once loaded; set by each load and by the ticking timer. */
  const [now, setNow] = useState(() => Date.now());
  /** Server time minus device time, measured at the last load. */
  const offset = useRef(0);
  /** Only the newest request may replace the schedule. */
  const latest = useRef(0);
  const newest = useRef<Promise<void> | null>(null);
  /** The days a load asks for, so that a reload after a change uses the days on screen. */
  const range = useRef({ from: "", to: "" });
  const sending = useRef(false);
  const { confirm, dialog } = useAdminConfirm();

  const today = bangkokDate(new Date(now));
  const day = pickedDay ?? today;
  const from = mode === "day" ? day : weekStart(day);
  const to = mode === "day" ? day : addDays(from, 6);

  /** Resolves once the newest data has arrived, even if a later request replaced this one. */
  const load = useCallback((): Promise<void> => {
    const request = ++latest.current;
    const asked = range.current;
    const pending: Promise<void> = fetchSchedule(asked.from, asked.to).then((r) => {
      if (request !== latest.current) return newest.current ?? undefined;
      if (r.ok) {
        offset.current = Date.parse(r.value.server_time) - Date.now();
        setNow(Date.now() + offset.current);
        setSchedule(r.value);
        setLoadError(null);
      } else setLoadError({ ...asked, message: describeScheduleFailure(r) });
    });
    newest.current = pending;
    return pending;
  }, []);

  useEffect(() => {
    range.current = { from, to };
    void load();
  }, [from, to, load]);

  useEffect(() => {
    const refresh = window.setInterval(() => void load(), REFRESH_MS);
    const tick = window.setInterval(() => setNow(Date.now() + offset.current), TICK_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(refresh);
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  /** Data of another range is never shown under these dates. */
  const view = schedule && schedule.from === from && schedule.to === to ? schedule : null;
  const problem = loadError && loadError.from === from && loadError.to === to ? loadError.message : null;
  const days = mode === "day" ? [day] : Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const items = view ? view.items.filter((item) => matchesFilter(item, filter)) : [];
  const hasShownItems = days.some((d) => itemsOnDay(items, d).length > 0);
  const emptyText = filter === "active" && mode === "day" && day === today ? "ยังไม่มีการจองในวันนี้" : "ไม่มีรายการในช่วงที่เลือก";
  const summary = view ? daySummary(view.items, from, to) : null;
  const reopenable = view ? view.closed_days.filter((closed) => closed.can_reopen) : [];
  const selected = view?.items.find((item) => itemKey(item) === selectedKey) ?? null;
  // The item left the schedule: forget it, so that the sheet does not come back by itself.
  if (view && selectedKey !== null && !selected) setSelectedKey(null);
  const roomId = view?.rooms.some((room) => room.id === chosenRoom) ? chosenRoom : "";
  const roomName = (id: string) => view?.rooms.find((room) => room.id === id)?.name ?? "";

  function goTo(target: string) {
    setPickedDay(target === today ? null : target);
  }

  function select(item: ScheduleItem) {
    setActionError(null);
    setSelectedKey(itemKey(item));
  }

  /** Sends one change at a time; `key` names what it changes. */
  async function submit(key: string, send: () => Promise<ApiResult<unknown>>, done: string) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setNotice(null);
    setActionError(null);
    const r = await send();
    if (r.ok) {
      setSelectedKey((current) => (current === key ? null : current));
      setNotice(done);
    } else setActionError({ key, message: describeScheduleFailure(r) });
    await load();
    sending.current = false;
    setBusy(false);
  }

  async function reopen(closed: ScheduleClosedDay) {
    const room = roomName(closed.room_id);
    if (!(await confirm(reopenQuestion(room, closed.day)))) return;
    await submit(`${closed.room_id}:${closed.day}`, () => reopenRoomDay(closed.room_id, closed.day), reopenNotice(room, closed.day));
  }

  const step = mode === "day" ? 1 : 7;

  return (
    <div className="space-y-4">
      {dialog}
      <div aria-live="polite" className="space-y-2 empty:hidden">
        {notice ? <p role="status" className={okText}>{notice}</p> : null}
        {problem && view ? <p role="alert" className={errorText}>{problem}</p> : null}
        {actionError && !selected ? <p role="alert" className={errorText}>{actionError.message}</p> : null}
      </div>

      <div className="flex items-start justify-between gap-3">
        <p className="flex min-w-0 flex-wrap gap-x-4 pt-2.5 text-base tabular-nums">
          <span>จองยืนยันแล้ว {summary ? `${summary.count} รายการ` : "–"}</span>
          <span>ยอดจองยืนยัน {summary ? formatBaht(summary.totalSatang) : "–"}</span>
          <span className={summary && summary.unacknowledged > 0 ? "font-bold text-warning" : undefined}>
            รอพนักงานรับทราบ {summary ? `${summary.unacknowledged} รายการ` : "–"}
          </span>
        </p>
        {/* As wide as "กำลังโหลด…", so that the text beside it does not break anew. */}
        <div className="flex min-w-23 shrink-0 justify-end">
          <ReloadButton onReload={load} />
        </div>
      </div>

      {reopenable.length > 0 ? (
        <section>
          <h2 className="text-base font-medium">ห้องที่ยังปิดรับจอง ทั้งที่การใช้ห้องจบแล้ว</h2>
          <ul>
            {reopenable.map((closed) => (
              <li key={`${closed.room_id}:${closed.day}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border-subtle py-2 text-base">
                <p className="min-w-0 break-words tabular-nums">
                  <span className="font-bold">{roomName(closed.room_id)}</span> {dayText(closed.day)}
                  {closed.booking_code ? <span className="block text-sm text-muted-foreground">{closed.booking_code}</span> : null}
                </p>
                <button type="button" className={smallButton} disabled={busy} onClick={() => void reopen(closed)}>
                  {closed.day === today ? "เปิดรับจองวันนี้ใหม่" : "เปิดรับจองวันนั้นใหม่"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex min-w-0 flex-1 items-stretch gap-2 min-[744px]:max-w-md">
          <button type="button" aria-label="ก่อนหน้า" className={arrowButton} onClick={() => goTo(addDays(day, -step))}>
            <ChevronLeft aria-hidden="true" size={22} strokeWidth={1.5} />
          </button>
          <DateField day={day} text={mode === "day" ? dayText(day) : `${dayText(from)} – ${dayText(to)}`} onPick={goTo} />
          <button type="button" aria-label="ถัดไป" className={arrowButton} onClick={() => goTo(addDays(day, step))}>
            <ChevronRight aria-hidden="true" size={22} strokeWidth={1.5} />
          </button>
          <button type="button" className={`${textButton} shrink-0 justify-center self-center`} disabled={day === today} onClick={() => setPickedDay(null)}>
            วันนี้
          </button>
        </div>
        <div className="flex w-full gap-2 min-[744px]:ml-auto min-[744px]:w-auto">
          <div role="group" aria-label="มุมมอง" className="flex shrink-0 gap-2">
            {(["day", "week"] as const).map((value) => (
              <button key={value} type="button" aria-pressed={mode === value} className={choiceButton(mode === value)} onClick={() => setMode(value)}>
                {value === "day" ? "วัน" : "สัปดาห์"}
              </button>
            ))}
          </div>
          <select
            aria-label="ห้อง"
            className={`${inputClass} min-w-0 min-[744px]:hidden`}
            value={roomId}
            onChange={(e) => setChosenRoom(e.target.value)}
          >
            <option value="">ทุกห้อง</option>
            {view?.rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <FilterTabs label="แสดง" options={SCHEDULE_FILTERS} value={filter} onChange={setFilter} />

      {!view ? (
        problem ? <ProblemDial message={problem} /> : <p role="status" className="text-base text-muted-foreground">กำลังโหลด…</p>
      ) : (
        <>
          <div className="hidden space-y-3 min-[744px]:block">
            {hasShownItems ? null : <p className="font-display text-xl leading-snug">{emptyText}</p>}
            {mode === "day" ? (
              <DayTimetable
                key={`${day}:${filter}`}
                rooms={view.rooms}
                items={items}
                today={today}
                onSelect={select}
                day={day}
                now={now}
                startAtNow={day === today && filter !== "ended"}
              />
            ) : (
              <WeekTimetable
                rooms={view.rooms}
                items={items}
                today={today}
                now={now}
                onSelect={select}
                days={days}
                onOpenDay={(target) => {
                  goTo(target);
                  setMode("day");
                }}
              />
            )}
          </div>
          <Agenda
            rooms={view.rooms}
            items={roomId ? items.filter((item) => item.room_id === roomId) : items}
            today={today}
            now={now}
            onSelect={select}
            days={days}
            emptyText={emptyText}
          />
        </>
      )}

      {selected ? (
        <AdminScheduleSheet
          key={itemKey(selected)}
          item={selected}
          roomName={roomName(selected.room_id)}
          now={now}
          busy={busy}
          error={actionError?.key === itemKey(selected) ? actionError.message : null}
          onClose={() => setSelectedKey(null)}
          onSubmit={(send, done) => void submit(itemKey(selected), send, done)}
          onReload={load}
          onOpenSlips={onOpenSlips}
        />
      ) : null}
    </div>
  );
}
