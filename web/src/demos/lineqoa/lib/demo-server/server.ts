/**
 * DEMO CHANGE: In-browser demo server for the LineQoa interactive demo.
 *
 * Implements the rules from LineQoa docs/BOOKING_RULES.md §1.1–1.2 in memory:
 * - 3 rooms: large (800 + 400 per 2 h), two small (600 + 300 per 2 h)
 * - 2/4/6/8 h (1–4 blocks), start on the hour, 1 h ahead to 30 days ahead
 * - A booking closes the room for every Bangkok day it touches (end at 00:00 stays on prior day)
 * - 15 min hold, one unpaid booking per customer
 * - Slip amount below booking price is rejected and frees the room at once
 * - Late slip within 24 h of expiry waits in queue without closing the room again
 * - Seeded active visit for the demo customer + one pending slip + one confirmed booking
 *
 * No network, no database, no real money, no personal data.
 */

import { detectProofImageType, MAX_PROOF_BYTES } from "../payment-settings/image.ts";
import { addDays, bangkokDate, bangkokInstant, isCalendarDate } from "../time/bangkok.ts";
import { normalizePhone } from "../validation/parse.ts";
import { billEndsAt, leftToPaySatang, nextStepSatang, type VisitTerms } from "../visits/time.ts";

export const DEMO_CUSTOMER_NAME = "ลูกค้าตัวอย่าง";
export const DEMO_CUSTOMER_PHONE = "000-000-0000";
export const DEMO_STAFF_NAME = "พนักงานตัวอย่าง";
export const DEMO_POLICY_VERSION = "2026-12-22";
export const DEMO_TEST_QR_PAYLOAD = "LINEQOA TEST - DO NOT PAY";
export const HOLD_MINUTES = 15;

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;
const LATE_SLIP_WINDOW_MS = 24 * HOUR_MS;
const NO_SHOW_AFTER_MS = 30 * 60_000;
const BLOCK_HOURS = 2;
const MIN_NOTICE_MS = HOUR_MS;
const MAX_AHEAD_DAYS = 30;
const MAX_SCHEDULE_RANGE_DAYS = 7;
const MAX_REASON_LENGTH = 300;
const MAX_AMOUNT_SATANG = 1_000_000_000;
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{16,128}$/;

function isSatang(value: unknown, min: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= MAX_AMOUNT_SATANG;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function overlapsRange(startsAt: string, endsAt: string, rangeStartMs: number, rangeEndMs: number): boolean {
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  if (start >= rangeEndMs) return false;
  return start === end ? start >= rangeStartMs : end > rangeStartMs;
}

export const DEMO_ROOMS = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    code: "LARGE",
    name: "ห้องประชุมใหญ่",
    size_type: "LARGE" as const,
    capacity_label: "10–12 คน",
    description: "เหมาะสำหรับประชุมทีม เวิร์กชอป หรือนัดพบกลุ่มใหญ่",
    image_url: null,
    color_hex: "#17181c",
    first_block_satang: 80000,
    next_block_satang: 40000,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    code: "SMALL_1",
    name: "ห้องประชุมเล็ก 1",
    size_type: "SMALL" as const,
    capacity_label: "4–6 คน",
    description: "เหมาะสำหรับคุยงาน ประชุมย่อย หรือติวเป็นกลุ่ม",
    image_url: null,
    color_hex: "#17181c",
    first_block_satang: 60000,
    next_block_satang: 30000,
    is_active: true,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    code: "SMALL_2",
    name: "ห้องประชุมเล็ก 2",
    size_type: "SMALL" as const,
    capacity_label: "4–6 คน",
    description: "เหมาะสำหรับประชุมออนไลน์หรือคุยงานกลุ่มเล็ก",
    image_url: null,
    color_hex: "#17181c",
    first_block_satang: 60000,
    next_block_satang: 30000,
    is_active: true,
  },
] as const;

type RoomEntry = (typeof DEMO_ROOMS)[number];

type BookingStatus =
  | "PENDING_PAYMENT"
  | "PENDING_VERIFY"
  | "CONFIRMED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED"
  | "NO_SHOW";

type StoredBooking = {
  id: string;
  booking_code: string;
  room_id: string;
  room_name: string;
  first_block_satang: number;
  next_block_satang: number;
  starts_at: string;
  ends_at: string;
  blocks: number;
  total_satang: number;
  status: BookingStatus;
  hold_expires_at: string;
  contact_name: string;
  contact_phone: string;
  organization_name: string | null;
  note: string | null;
  created_at: string;
  slip_uploaded_at: string | null;
  slip_is_late: boolean;
  slip_data_url: string | null;
  reviewed_at: string | null;
  received_amount_satang: number | null;
  reject_reason: string | null;
  cancel_reason: string | null;
  acknowledged_by_name: string | null;
  acknowledged_at: string | null;
};

type StoredVisit = {
  id: string;
  booking_id: string;
  room_id: string;
  started_at: string;
  ends_at: string;
  closed_at: string | null;
  first_block_satang: number;
  next_block_satang: number;
  credit_satang: number;
  prepaid_blocks: number;
  bill_total_satang: number;
  adjust_minutes: number;
  end_decision_needed: boolean;
};

type ClosedDayRecord = {
  room_id: string;
  day: string;
  booking_id: string | null;
  visit_id: string | null;
  released_at: string | null;
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function err(status: number, code: string, message?: string): Response {
  return json(status, { error: { code, message: message ?? code } });
}

function priceForBlocks(room: Pick<RoomEntry, "first_block_satang" | "next_block_satang">, blocks: number): number {
  return room.first_block_satang + (blocks - 1) * room.next_block_satang;
}

/** Bangkok calendar days touched by [startsMs, endsMs); ending at 00:00 does not touch the next day. */
function touchedDaysByMs(startsMs: number, endsMs: number): string[] {
  const first = bangkokDate(new Date(startsMs));
  const last = bangkokDate(new Date(endsMs - 1));
  const days = [first];
  while (days[days.length - 1] < last) days.push(addDays(days[days.length - 1], 1));
  return days;
}

function makeUuid(counter: number): string {
  const hex = counter.toString(16).padStart(12, "0");
  return `aaaaaaaa-aaaa-4aaa-8aaa-${hex}`;
}

function makeSlipSvgDataUrl(bookingCode: string, roomName: string, amountBaht: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="580" viewBox="0 0 420 580">
  <rect width="420" height="580" fill="#f6f6f4"/>
  <rect x="20" y="20" width="380" height="540" rx="8" fill="#ffffff" stroke="#d9d9d4" stroke-width="2"/>
  <rect x="20" y="20" width="380" height="72" rx="8" fill="#17181c"/>
  <text x="210" y="54" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="18" font-weight="600">สลิปตัวอย่าง (เดโม่)</text>
  <text x="210" y="76" text-anchor="middle" fill="#cfcbc4" font-family="sans-serif" font-size="12">SAMPLE SLIP · DO NOT PAY</text>
  <text x="210" y="138" text-anchor="middle" fill="#166534" font-family="sans-serif" font-size="22" font-weight="600">โอนเงินจำลองสำเร็จ</text>
  <line x1="48" y1="168" x2="372" y2="168" stroke="#d9d9d4" stroke-width="1"/>
  <text x="48" y="208" fill="#66655f" font-family="sans-serif" font-size="14">รหัสการจอง</text>
  <text x="372" y="208" text-anchor="end" fill="#1a1a1c" font-family="sans-serif" font-size="15" font-weight="600">${bookingCode}</text>
  <text x="48" y="246" fill="#66655f" font-family="sans-serif" font-size="14">ห้อง</text>
  <text x="372" y="246" text-anchor="end" fill="#1a1a1c" font-family="sans-serif" font-size="15">${roomName}</text>
  <text x="48" y="284" fill="#66655f" font-family="sans-serif" font-size="14">ผู้โอน</text>
  <text x="372" y="284" text-anchor="end" fill="#1a1a1c" font-family="sans-serif" font-size="15">${DEMO_CUSTOMER_NAME}</text>
  <text x="48" y="322" fill="#66655f" font-family="sans-serif" font-size="14">เบอร์โทร</text>
  <text x="372" y="322" text-anchor="end" fill="#1a1a1c" font-family="sans-serif" font-size="15">${DEMO_CUSTOMER_PHONE}</text>
  <line x1="48" y1="354" x2="372" y2="354" stroke="#d9d9d4" stroke-width="1"/>
  <text x="48" y="402" fill="#66655f" font-family="sans-serif" font-size="15">จำนวนเงิน</text>
  <text x="372" y="402" text-anchor="end" fill="#17181c" font-family="sans-serif" font-size="26" font-weight="600">฿${amountBaht}</text>
  <rect x="48" y="446" width="324" height="72" rx="6" fill="#fef3c7" stroke="#fcd34d" stroke-width="1"/>
  <text x="210" y="476" text-anchor="middle" fill="#8a4b00" font-family="sans-serif" font-size="13" font-weight="600">ภาพนี้สร้างจากโค้ดเพื่อใช้ทดสอบเดโม่เท่านั้น</text>
  <text x="210" y="498" text-anchor="middle" fill="#8a4b00" font-family="sans-serif" font-size="12">ไม่มีการโอนเงินจริงใด ๆ ทั้งสิ้น</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function formatPlainBaht(satang: number): string {
  const baht = satang / 100;
  return satang % 100 === 0 ? baht.toLocaleString("en-US") : baht.toFixed(2);
}

export type DemoLineQoaServer = {
  handle(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
  getSlipDataUrl(bookingId: string): string;
};

export function createDemoLineQoaServer(options: { now?: () => Date } = {}): DemoLineQoaServer {
  const nowFn = options.now ?? (() => new Date());
  let seq = 100;
  let policyAccepted = false;
  let savedLanguage: "th" | "en" | null = null;

  const bookings: StoredBooking[] = [];
  const visits: StoredVisit[] = [];
  const closedDays: ClosedDayRecord[] = [];
  const createIdempotency = new Map<string, { body: string; bookingId: string }>();
  const slipIdempotency = new Map<string, { bookingId: string; bytes: Uint8Array; status: BookingStatus; isLate: boolean }>();

  // Seed initial sample data relative to the server's clock.
  const seedNowMs = nowFn().getTime();
  const seedToday = bangkokDate(new Date(seedNowMs));
  const seedTomorrow = addDays(seedToday, 1);
  const seedDayAfter = addDays(seedToday, 2);

  // 1) A visit already in progress for the demo customer (Large room, 4 h prepaid = 1,200, bill = 1,400 -> order 200 more for 2 more h).
  const activeStartMs = Math.floor(seedNowMs / HOUR_MS) * HOUR_MS - HOUR_MS;
  const activeEndMs = activeStartMs + 4 * HOUR_MS;
  const activeBooking: StoredBooking = {
    id: makeUuid(1),
    booking_code: "LQ-DEMO-001",
    room_id: DEMO_ROOMS[0].id,
    room_name: DEMO_ROOMS[0].name,
    first_block_satang: DEMO_ROOMS[0].first_block_satang,
    next_block_satang: DEMO_ROOMS[0].next_block_satang,
    starts_at: new Date(activeStartMs).toISOString(),
    ends_at: new Date(activeEndMs).toISOString(),
    blocks: 2,
    total_satang: 120000,
    status: "CONFIRMED",
    hold_expires_at: new Date(activeStartMs - 30 * 60_000).toISOString(),
    contact_name: DEMO_CUSTOMER_NAME,
    contact_phone: DEMO_CUSTOMER_PHONE,
    organization_name: null,
    note: "รายการตัวอย่างที่กำลังใช้งานห้องอยู่",
    created_at: new Date(activeStartMs - 2 * HOUR_MS).toISOString(),
    slip_uploaded_at: new Date(activeStartMs - 90 * 60_000).toISOString(),
    slip_is_late: false,
    slip_data_url: makeSlipSvgDataUrl("LQ-DEMO-001", DEMO_ROOMS[0].name, "1,200"),
    reviewed_at: new Date(activeStartMs - 80 * 60_000).toISOString(),
    received_amount_satang: 120000,
    reject_reason: null,
    cancel_reason: null,
    acknowledged_by_name: DEMO_STAFF_NAME,
    acknowledged_at: new Date(activeStartMs - 75 * 60_000).toISOString(),
  };
  const activeVisit: StoredVisit = {
    id: makeUuid(2),
    booking_id: activeBooking.id,
    room_id: activeBooking.room_id,
    started_at: activeBooking.starts_at,
    ends_at: activeBooking.ends_at,
    closed_at: null,
    first_block_satang: activeBooking.first_block_satang,
    next_block_satang: activeBooking.next_block_satang,
    credit_satang: 120000,
    prepaid_blocks: 2,
    bill_total_satang: 140000,
    adjust_minutes: 0,
    end_decision_needed: false,
  };
  bookings.push(activeBooking);
  visits.push(activeVisit);
  for (const day of touchedDaysByMs(activeStartMs, activeEndMs)) {
    closedDays.push({ room_id: activeBooking.room_id, day, booking_id: activeBooking.id, visit_id: activeVisit.id, released_at: null });
  }

  // 2) One booking with a sample slip waiting for staff review (Small room 1, tomorrow 14:00–16:00).
  const slipStart = bangkokInstant(seedTomorrow, 14);
  const slipEnd = bangkokInstant(seedTomorrow, 16);
  const slipBooking: StoredBooking = {
    id: makeUuid(3),
    booking_code: "LQ-DEMO-002",
    room_id: DEMO_ROOMS[1].id,
    room_name: DEMO_ROOMS[1].name,
    first_block_satang: DEMO_ROOMS[1].first_block_satang,
    next_block_satang: DEMO_ROOMS[1].next_block_satang,
    starts_at: slipStart.toISOString(),
    ends_at: slipEnd.toISOString(),
    blocks: 1,
    total_satang: 60000,
    status: "PENDING_VERIFY",
    hold_expires_at: new Date(seedNowMs + HOLD_MINUTES * 60_000).toISOString(),
    contact_name: DEMO_CUSTOMER_NAME,
    contact_phone: DEMO_CUSTOMER_PHONE,
    organization_name: null,
    note: "สลิปตัวอย่างสำหรับทดสอบหน้าตรวจสลิป",
    created_at: new Date(seedNowMs - 10 * 60_000).toISOString(),
    slip_uploaded_at: new Date(seedNowMs - 5 * 60_000).toISOString(),
    slip_is_late: false,
    slip_data_url: makeSlipSvgDataUrl("LQ-DEMO-002", DEMO_ROOMS[1].name, "600"),
    reviewed_at: null,
    received_amount_satang: null,
    reject_reason: null,
    cancel_reason: null,
    acknowledged_by_name: null,
    acknowledged_at: null,
  };
  bookings.push(slipBooking);
  for (const day of touchedDaysByMs(slipStart.getTime(), slipEnd.getTime())) {
    closedDays.push({ room_id: slipBooking.room_id, day, booking_id: slipBooking.id, visit_id: null, released_at: null });
  }

  // 3) One confirmed booking (Small room 2, day after tomorrow 10:00–14:00).
  const confStart = bangkokInstant(seedDayAfter, 10);
  const confEnd = bangkokInstant(seedDayAfter, 14);
  const confBooking: StoredBooking = {
    id: makeUuid(4),
    booking_code: "LQ-DEMO-003",
    room_id: DEMO_ROOMS[2].id,
    room_name: DEMO_ROOMS[2].name,
    first_block_satang: DEMO_ROOMS[2].first_block_satang,
    next_block_satang: DEMO_ROOMS[2].next_block_satang,
    starts_at: confStart.toISOString(),
    ends_at: confEnd.toISOString(),
    blocks: 2,
    total_satang: 90000,
    status: "CONFIRMED",
    hold_expires_at: new Date(seedNowMs - 30 * 60_000).toISOString(),
    contact_name: DEMO_CUSTOMER_NAME,
    contact_phone: DEMO_CUSTOMER_PHONE,
    organization_name: null,
    note: null,
    created_at: new Date(seedNowMs - 60 * 60_000).toISOString(),
    slip_uploaded_at: new Date(seedNowMs - 55 * 60_000).toISOString(),
    slip_is_late: false,
    slip_data_url: makeSlipSvgDataUrl("LQ-DEMO-003", DEMO_ROOMS[2].name, "900"),
    reviewed_at: new Date(seedNowMs - 50 * 60_000).toISOString(),
    received_amount_satang: 90000,
    reject_reason: null,
    cancel_reason: null,
    acknowledged_by_name: DEMO_STAFF_NAME,
    acknowledged_at: new Date(seedNowMs - 45 * 60_000).toISOString(),
  };
  bookings.push(confBooking);
  for (const day of touchedDaysByMs(confStart.getTime(), confEnd.getTime())) {
    closedDays.push({ room_id: confBooking.room_id, day, booking_id: confBooking.id, visit_id: null, released_at: null });
  }

  function releaseDaysForBooking(bookingId: string, atIso: string) {
    for (const entry of closedDays) {
      if (entry.booking_id === bookingId && entry.released_at === null) entry.released_at = atIso;
    }
  }

  function expireHolds(nowMs: number) {
    const atIso = new Date(nowMs).toISOString();
    for (const booking of bookings) {
      if (booking.status === "PENDING_PAYMENT" && Date.parse(booking.hold_expires_at) <= nowMs) {
        booking.status = "EXPIRED";
        releaseDaysForBooking(booking.id, atIso);
      }
    }
  }

  function activeClosedDays(): ClosedDayRecord[] {
    return closedDays.filter((entry) => entry.released_at === null);
  }

  function isDayTaken(roomId: string, day: string): boolean {
    return activeClosedDays().some((entry) => entry.room_id === roomId && entry.day === day);
  }

  /** Same rule as staff_reopen_room_day: booking is NO_SHOW or its visit is closed, and no open visit runs over that day. */
  function canReopenDay(entry: ClosedDayRecord, nowMs: number): boolean {
    let allowed = false;
    if (entry.visit_id !== null) {
      const visit = visits.find((v) => v.id === entry.visit_id) ?? null;
      allowed = visit !== null && visit.closed_at !== null;
    } else if (entry.booking_id !== null) {
      const booking = bookings.find((b) => b.id === entry.booking_id) ?? null;
      const visit = visits.find((v) => v.booking_id === entry.booking_id) ?? null;
      allowed = (booking !== null && booking.status === "NO_SHOW") || (visit !== null && visit.closed_at !== null);
    }
    if (!allowed) return false;
    // Mirrors schedule/handlers.ts: never offer to reopen a past Bangkok day.
    if (entry.day < bangkokDate(new Date(nowMs))) return false;
    const blockedByOpenVisit = visits.some((v) => {
      if (v.room_id !== entry.room_id || v.closed_at !== null) return false;
      const startMs = Date.parse(v.started_at);
      const endMs = Math.max(Date.parse(v.ends_at), nowMs);
      return touchedDaysByMs(startMs, endMs).includes(entry.day);
    });
    return !blockedByOpenVisit;
  }

  function toPublicBooking(b: StoredBooking) {
    return {
      id: b.id,
      booking_code: b.booking_code,
      room_id: b.room_id,
      room_name: b.room_name,
      starts_at: b.starts_at,
      ends_at: b.ends_at,
      blocks: b.blocks,
      total_satang: b.total_satang,
      status: b.status,
      hold_expires_at: b.status === "PENDING_PAYMENT" ? b.hold_expires_at : null,
      contact_name: b.contact_name,
      contact_phone: b.contact_phone,
      organization_name: b.organization_name,
      note: b.note,
      created_at: b.created_at,
    };
  }

  function isAwaitingReview(b: StoredBooking): boolean {
    return b.status === "PENDING_VERIFY" || (b.status === "EXPIRED" && b.slip_is_late && b.reviewed_at === null);
  }

  function toCustomerBooking(b: StoredBooking) {
    const visit = visits.find((v) => v.booking_id === b.id) ?? null;
    let customerVisit = null;
    if (visit) {
      const terms: VisitTerms = {
        started_at: visit.started_at,
        first_block_satang: visit.first_block_satang,
        next_block_satang: visit.next_block_satang,
        credit_satang: visit.credit_satang,
        prepaid_blocks: visit.prepaid_blocks,
        adjust_minutes: visit.adjust_minutes,
      };
      const endsAt = visit.closed_at ? visit.ends_at : billEndsAt(terms, visit.bill_total_satang);
      customerVisit = {
        started_at: visit.started_at,
        ends_at: endsAt,
        closed_at: visit.closed_at,
        bill_total_satang: visit.bill_total_satang,
        credit_satang: visit.credit_satang,
        left_to_pay_satang: leftToPaySatang(terms, visit.bill_total_satang),
        next_step_satang: visit.end_decision_needed ? null : nextStepSatang(terms, visit.bill_total_satang),
        end_decision_needed: visit.end_decision_needed,
      };
    }
    return {
      ...toPublicBooking(b),
      reject_reason: b.reject_reason,
      awaiting_review: isAwaitingReview(b),
      visit: customerVisit,
    };
  }

  function toScheduleBooking(b: StoredBooking) {
    return {
      id: b.id,
      booking_code: b.booking_code,
      status: b.status,
      starts_at: b.starts_at,
      ends_at: b.ends_at,
      blocks: b.blocks,
      total_satang: b.total_satang,
      received_amount_satang: b.received_amount_satang,
      contact_name: b.contact_name,
      contact_phone: b.contact_phone,
      organization_name: b.organization_name,
      note: b.note,
      hold_expires_at: b.status === "PENDING_PAYMENT" ? b.hold_expires_at : null,
      has_slip: b.slip_uploaded_at !== null,
      slip_is_late: b.slip_is_late,
      awaiting_review: isAwaitingReview(b),
      end_reason: b.status === "CANCELLED" ? b.cancel_reason : b.status === "REJECTED" ? b.reject_reason : null,
      acknowledged_by_name: b.acknowledged_by_name,
      acknowledged_at: b.acknowledged_at,
      // DEMO CHANGE: LINE messages are out of scope for this demo.
      line_notices: [],
    };
  }

  async function readJson(init?: RequestInit): Promise<Record<string, unknown> | null> {
    if (!init?.body || typeof init.body !== "string") return null;
    try {
      return JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  function headerValue(headers: HeadersInit | undefined, name: string): string | null {
    if (!headers) return null;
    const target = name.toLowerCase();
    if (headers instanceof Headers) return headers.get(target);
    if (Array.isArray(headers)) {
      const pair = headers.find(([k]) => k.toLowerCase() === target);
      return pair ? pair[1] : null;
    }
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === target) return v;
    }
    return null;
  }

  async function handle(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(rawUrl, "http://demo.local");
    const method = (init?.method ?? "GET").toUpperCase();
    const path = url.pathname;
    const now = nowFn();
    const nowMs = now.getTime();
    const nowIso = now.toISOString();

    expireHolds(nowMs);

    // Language & Policy
    if (path === "/api/me/language") {
      if (method === "GET") return json(200, { language: savedLanguage });
      if (method === "PUT") {
        const body = await readJson(init);
        if (body?.language === "th" || body?.language === "en") savedLanguage = body.language;
        return json(200, { ok: true });
      }
    }

    if (path === "/api/me/policy-acceptance") {
      if (method === "GET") return json(200, { policy_version: DEMO_POLICY_VERSION, accepted: policyAccepted });
      if (method === "PUT") {
        policyAccepted = true;
        return json(200, { ok: true });
      }
    }

    // Customer: rooms & availability
    if (path === "/api/rooms" && method === "GET") {
      return json(200, {
        rooms: DEMO_ROOMS.filter((r) => r.is_active).map((room) => ({
          id: room.id,
          code: room.code,
          name: room.name,
          size_type: room.size_type,
          capacity_label: room.capacity_label,
          description: room.description,
          image_url: room.image_url,
          color_hex: room.color_hex,
          first_block_satang: room.first_block_satang,
          next_block_satang: room.next_block_satang,
        })),
        hold_minutes: HOLD_MINUTES,
      });
    }

    if (path === "/api/availability" && method === "GET") {
      const from = url.searchParams.get("from") ?? "";
      const to = url.searchParams.get("to") ?? "";
      if (!isCalendarDate(from) || !isCalendarDate(to) || from > to) {
        return err(422, "VALIDATION_FAILED");
      }
      const closed = activeClosedDays()
        .filter((d) => d.day >= from && d.day <= to)
        .map((d) => ({ room_id: d.room_id, day: d.day }));
      return json(200, { from, to, closed });
    }

    // Customer: list bookings
    if (path === "/api/bookings/me" && method === "GET") {
      return json(200, { bookings: bookings.map(toCustomerBooking) });
    }

    // Customer: create booking
    if (path === "/api/bookings" && method === "POST") {
      const key = headerValue(init?.headers, "idempotency-key") ?? "";
      const rawBody = typeof init?.body === "string" ? init.body : "";
      if (key && createIdempotency.has(key)) {
        const hit = createIdempotency.get(key)!;
        if (hit.body !== rawBody) return err(409, "IDEMPOTENCY_CONFLICT");
        const existing = bookings.find((b) => b.id === hit.bookingId)!;
        return json(200, { booking: toPublicBooking(existing), replayed: true });
      }

      if (!policyAccepted) return err(409, "POLICY_NOT_ACCEPTED");

      const body = await readJson(init);
      if (!body) return err(422, "VALIDATION_FAILED");

      const roomId = typeof body.room_id === "string" ? body.room_id : "";
      const date = typeof body.date === "string" ? body.date : "";
      const startHour = typeof body.start_hour === "number" ? body.start_hour : NaN;
      const blocks = typeof body.blocks === "number" ? body.blocks : NaN;
      const confirmedTotal = typeof body.confirmed_total_satang === "number" ? body.confirmed_total_satang : NaN;
      const contactName = typeof body.contact_name === "string" ? body.contact_name.trim() : "";
      const rawPhone = typeof body.contact_phone === "string" ? body.contact_phone : "";
      const contactPhone = normalizePhone(rawPhone);
      const rawOrg = typeof body.organization_name === "string" ? body.organization_name.trim() : null;
      const rawNote = typeof body.note === "string" ? body.note.trim() : null;
      const organizationName = rawOrg ? rawOrg : null;
      const note = rawNote ? rawNote : null;

      if (
        !isCalendarDate(date) ||
        !Number.isInteger(startHour) || startHour < 0 || startHour > 23 ||
        !Number.isInteger(blocks) || blocks < 1 || blocks > 4 ||
        !Number.isInteger(confirmedTotal) || confirmedTotal <= 0 ||
        !contactName || contactName.length > 100 ||
        contactPhone === null ||
        (organizationName !== null && organizationName.length > 120) ||
        (note !== null && note.length > 500)
      ) {
        return err(422, "VALIDATION_FAILED");
      }

      const room = DEMO_ROOMS.find((r) => r.id === roomId && r.is_active);
      if (!room) return err(409, "ROOM_CLOSED");

      if (bookings.some((b) => b.status === "PENDING_PAYMENT")) {
        return err(409, "TOO_MANY_UNPAID");
      }

      const startsAt = bangkokInstant(date, startHour);
      const startsMs = startsAt.getTime();
      if (startsMs < nowMs + MIN_NOTICE_MS) return err(422, "TOO_SOON");
      if (startsMs > nowMs + MAX_AHEAD_DAYS * DAY_MS) return err(422, "TOO_FAR");

      const expectedTotal = priceForBlocks(room, blocks);
      if (confirmedTotal !== expectedTotal) return err(409, "PRICE_CHANGED");

      const endsAt = bangkokInstant(date, startHour + blocks * BLOCK_HOURS);
      const days = touchedDaysByMs(startsMs, endsAt.getTime());
      if (days.some((day) => isDayTaken(room.id, day))) {
        return err(409, "DAY_TAKEN");
      }

      const id = makeUuid(++seq);
      const bookingCode = `LQ-DEMO-${String(bookings.length + 1).padStart(3, "0")}`;
      const newBooking: StoredBooking = {
        id,
        booking_code: bookingCode,
        room_id: room.id,
        room_name: room.name,
        first_block_satang: room.first_block_satang,
        next_block_satang: room.next_block_satang,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        blocks,
        total_satang: expectedTotal,
        status: "PENDING_PAYMENT",
        hold_expires_at: new Date(nowMs + HOLD_MINUTES * 60_000).toISOString(),
        contact_name: contactName,
        contact_phone: contactPhone,
        organization_name: organizationName,
        note,
        created_at: nowIso,
        slip_uploaded_at: null,
        slip_is_late: false,
        slip_data_url: null,
        reviewed_at: null,
        received_amount_satang: null,
        reject_reason: null,
        cancel_reason: null,
        acknowledged_by_name: null,
        acknowledged_at: null,
      };
      bookings.push(newBooking);
      for (const day of days) {
        closedDays.push({ room_id: room.id, day, booking_id: id, visit_id: null, released_at: null });
      }
      if (key) createIdempotency.set(key, { body: rawBody, bookingId: id });
      return json(201, { booking: toPublicBooking(newBooking), replayed: false });
    }

    // Customer: payment view
    const payMatch = /^\/api\/bookings\/([^/]+)\/payment$/.exec(path);
    if (payMatch && method === "GET") {
      const bookingId = decodeURIComponent(payMatch[1]);
      const booking = bookings.find((b) => b.id === bookingId);
      if (!booking) return err(404, "NOT_FOUND");
      const holdRuns = booking.status === "PENDING_PAYMENT" && Date.parse(booking.hold_expires_at) > nowMs;
      let lateSlipUntil: string | null = null;
      if (
        booking.status === "EXPIRED" &&
        booking.slip_uploaded_at === null &&
        booking.received_amount_satang === null
      ) {
        const deadline = Date.parse(booking.hold_expires_at) + LATE_SLIP_WINDOW_MS;
        if (nowMs <= deadline) lateSlipUntil = new Date(deadline).toISOString();
      }
      return json(200, {
        booking: toPublicBooking(booking),
        reject_reason: booking.reject_reason,
        slip: booking.slip_uploaded_at
          ? { uploaded_at: booking.slip_uploaded_at, is_late: booking.slip_is_late, reviewed: booking.reviewed_at !== null }
          : null,
        can_submit_slip: holdRuns || lateSlipUntil !== null,
        late_slip_until: lateSlipUntil,
        promptpay: holdRuns
          ? {
              id_display: DEMO_CUSTOMER_PHONE,
              account_name: "บัญชีตัวอย่าง",
              qr_payload: DEMO_TEST_QR_PAYLOAD,
            }
          : null,
        test_mode: true,
        server_time: nowIso,
      });
    }

    // Customer: upload slip
    const slipMatch = /^\/api\/bookings\/([^/]+)\/slip$/.exec(path);
    if (slipMatch && method === "POST") {
      const bookingId = decodeURIComponent(slipMatch[1]);
      const booking = bookings.find((b) => b.id === bookingId);
      if (!booking) return err(404, "NOT_FOUND");
      const key = headerValue(init?.headers, "idempotency-key") ?? "";
      if (!IDEMPOTENCY_KEY.test(key)) {
        return err(400, "IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header (16–128 letters, digits, - or _) is required.");
      }
      if (!(init?.body instanceof FormData)) {
        return err(415, "UNSUPPORTED_MEDIA_TYPE", "Send the slip as multipart/form-data.");
      }
      const file = init.body.get("file");
      if (!file || typeof file === "string") {
        return err(422, "VALIDATION_FAILED", "Attach the slip image as `file`.");
      }
      if (file.size > MAX_PROOF_BYTES) {
        return err(413, "REQUEST_TOO_LARGE", "The slip image must be 5 MB or smaller.");
      }
      if (file.size === 0) {
        return err(422, "VALIDATION_FAILED", "The slip image is empty.");
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = detectProofImageType(bytes);
      if (!type) {
        return err(415, "UNSUPPORTED_MEDIA_TYPE", "The slip must be a JPEG, PNG, or WebP image.");
      }
      const hit = slipIdempotency.get(key);
      if (hit) {
        if (hit.bookingId !== bookingId || !sameBytes(hit.bytes, bytes)) {
          return err(409, "IDEMPOTENCY_CONFLICT", "This request key was already used for a different upload.");
        }
        return json(200, { status: hit.status, is_late: hit.isLate, replayed: true });
      }
      if (booking.slip_uploaded_at !== null) return err(409, "SLIP_NOT_EXPECTED");
      const lateUntilMs = Date.parse(booking.hold_expires_at) + LATE_SLIP_WINDOW_MS;
      let isLate = false;
      if (booking.status === "PENDING_PAYMENT") {
        booking.status = "PENDING_VERIFY";
        isLate = false;
      } else if (booking.status === "EXPIRED") {
        if (nowMs > lateUntilMs) return err(409, "SLIP_TOO_LATE");
        isLate = true;
      } else {
        return err(409, "SLIP_NOT_EXPECTED");
      }
      booking.slip_uploaded_at = nowIso;
      booking.slip_is_late = isLate;
      booking.slip_data_url = makeSlipSvgDataUrl(booking.booking_code, booking.room_name, formatPlainBaht(booking.total_satang));
      slipIdempotency.set(key, { bookingId, bytes, status: booking.status, isLate });
      return json(201, { status: booking.status, is_late: isLate, replayed: false });
    }

    // Admin: session
    if (path === "/api/admin/session" && method === "GET") {
      return json(200, {
        user_id: "00000000-0000-4000-8000-000000000001",
        role: "STAFF",
        email: null,
        permissions: ["review_booking_payments"],
      });
    }

    // Admin: review queue
    if (path === "/api/admin/bookings/review" && method === "GET") {
      const queue = bookings
        .filter(isAwaitingReview)
        .sort((a, b) => Date.parse(a.slip_uploaded_at ?? a.created_at) - Date.parse(b.slip_uploaded_at ?? b.created_at))
        .map((b) => ({
          id: b.id,
          booking_code: b.booking_code,
          status: b.status,
          room_name: b.room_name,
          starts_at: b.starts_at,
          ends_at: b.ends_at,
          total_satang: b.total_satang,
          contact_name: b.contact_name,
          contact_phone: b.contact_phone,
          organization_name: b.organization_name,
          note: b.note,
          slip_uploaded_at: b.slip_uploaded_at ?? b.created_at,
          slip_is_late: b.slip_is_late,
        }));
      return json(200, { bookings: queue });
    }

    // Admin: confirm booking
    const confirmMatch = /^\/api\/admin\/bookings\/([^/]+)\/confirm$/.exec(path);
    if (confirmMatch && method === "POST") {
      const bookingId = decodeURIComponent(confirmMatch[1]);
      const booking = bookings.find((b) => b.id === bookingId);
      if (!booking) return err(404, "NOT_FOUND");
      if (!isAwaitingReview(booking)) return err(409, "INVALID_STATE");
      const body = await readJson(init);
      const received = body?.received_amount_satang;
      if (!isSatang(received, 1)) return err(422, "VALIDATION_FAILED");
      if (received < booking.total_satang) return err(422, "AMOUNT_SHORT");
      if (booking.slip_is_late) {
        if (Date.parse(booking.ends_at) <= nowMs) return err(409, "BOOKING_ENDED");
        const days = touchedDaysByMs(Date.parse(booking.starts_at), Date.parse(booking.ends_at));
        if (days.some((day) => isDayTaken(booking.room_id, day))) return err(409, "DAY_TAKEN");
        for (const day of days) {
          closedDays.push({ room_id: booking.room_id, day, booking_id: booking.id, visit_id: null, released_at: null });
        }
      }
      booking.status = "CONFIRMED";
      booking.received_amount_satang = received;
      booking.reviewed_at = nowIso;
      return json(200, { status: "CONFIRMED" });
    }

    // Admin: reject booking
    const rejectMatch = /^\/api\/admin\/bookings\/([^/]+)\/reject$/.exec(path);
    if (rejectMatch && method === "POST") {
      const bookingId = decodeURIComponent(rejectMatch[1]);
      const booking = bookings.find((b) => b.id === bookingId);
      if (!booking) return err(404, "NOT_FOUND");
      if (!isAwaitingReview(booking)) return err(409, "INVALID_STATE");
      const body = await readJson(init);
      const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
      const received = body?.received_amount_satang;
      if (!reason || reason.length > MAX_REASON_LENGTH || (received !== null && !isSatang(received, 0))) {
        return err(422, "VALIDATION_FAILED");
      }
      booking.status = "REJECTED";
      booking.reject_reason = reason;
      booking.received_amount_satang = received === null ? null : received;
      booking.reviewed_at = nowIso;
      releaseDaysForBooking(booking.id, nowIso);
      return json(200, { status: "REJECTED" });
    }

    // Admin: schedule
    if (path === "/api/admin/schedule" && method === "GET") {
      const from = url.searchParams.get("from") ?? "";
      const to = url.searchParams.get("to") ?? "";
      if (!isCalendarDate(from) || !isCalendarDate(to)) {
        return err(422, "VALIDATION_FAILED", "from and to must be dates as YYYY-MM-DD.");
      }
      if (to < from || to > addDays(from, MAX_SCHEDULE_RANGE_DAYS - 1)) {
        return err(422, "VALIDATION_FAILED", `to must be from 0 to ${MAX_SCHEDULE_RANGE_DAYS - 1} days after from.`);
      }
      const rangeStart = bangkokInstant(from, 0).getTime();
      const rangeEnd = bangkokInstant(addDays(to, 1), 0).getTime();
      const items = bookings
        .map((booking) => {
          const visit = visits.find((v) => v.booking_id === booking.id) ?? null;
          const occupiedEnd = visit
            ? (visit.closed_at ?? (nowMs > Date.parse(visit.ends_at) ? nowIso : visit.ends_at))
            : null;
          const realOverlaps = visit && occupiedEnd ? overlapsRange(visit.started_at, occupiedEnd, rangeStart, rangeEnd) : false;
          const startsAt = visit && realOverlaps ? visit.started_at : booking.starts_at;
          const endsAt = visit && realOverlaps && occupiedEnd ? occupiedEnd : booking.ends_at;
          return {
            room_id: booking.room_id,
            starts_at: startsAt,
            ends_at: endsAt,
            booking: toScheduleBooking(booking),
            visit: visit
              ? {
                  id: visit.id,
                  started_at: visit.started_at,
                  ends_at: visit.ends_at,
                  closed_at: visit.closed_at,
                  bill_total_satang: visit.bill_total_satang,
                }
              : null,
          };
        })
        .filter((item) => overlapsRange(item.starts_at, item.ends_at, rangeStart, rangeEnd));

      const closed = activeClosedDays()
        .filter((d) => d.day >= from && d.day <= to)
        .map((d) => {
          const booking = bookings.find((b) => b.id === d.booking_id) ?? null;
          return {
            room_id: d.room_id,
            day: d.day,
            can_reopen: canReopenDay(d, nowMs),
            booking_code: booking?.booking_code ?? null,
          };
        });

      return json(200, {
        from,
        to,
        rooms: DEMO_ROOMS.map((room) => ({
          id: room.id,
          name: room.name,
          capacity_label: room.capacity_label,
          color_hex: room.color_hex,
          is_active: room.is_active,
        })),
        items,
        closed_days: closed,
        server_time: nowIso,
      });
    }

    // Admin: cancel booking
    const cancelMatch = /^\/api\/admin\/bookings\/([^/]+)\/cancel$/.exec(path);
    if (cancelMatch && method === "POST") {
      const bookingId = decodeURIComponent(cancelMatch[1]);
      const booking = bookings.find((b) => b.id === bookingId);
      if (!booking) return err(404, "NOT_FOUND");
      if (visits.some((v) => v.booking_id === booking.id)) return err(409, "ALREADY_OPENED");
      if (booking.status !== "PENDING_PAYMENT" && booking.status !== "PENDING_VERIFY" && booking.status !== "CONFIRMED") {
        return err(409, "INVALID_STATE");
      }
      const body = await readJson(init);
      const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
      if (!reason || reason.length > MAX_REASON_LENGTH) return err(422, "VALIDATION_FAILED");
      booking.status = "CANCELLED";
      booking.cancel_reason = reason;
      releaseDaysForBooking(booking.id, nowIso);
      return json(200, { ok: true });
    }

    // Admin: no-show
    const noShowMatch = /^\/api\/admin\/bookings\/([^/]+)\/no-show$/.exec(path);
    if (noShowMatch && method === "POST") {
      const bookingId = decodeURIComponent(noShowMatch[1]);
      const booking = bookings.find((b) => b.id === bookingId);
      if (!booking) return err(404, "NOT_FOUND");
      if (visits.some((v) => v.booking_id === booking.id)) return err(409, "ALREADY_OPENED");
      if (booking.status !== "CONFIRMED") return err(409, "INVALID_STATE");
      if (nowMs < Date.parse(booking.starts_at) + NO_SHOW_AFTER_MS) return err(409, "TOO_EARLY");
      booking.status = "NO_SHOW";
      return json(200, { ok: true });
    }

    // Admin: reopen closed day
    const reopenMatch = /^\/api\/admin\/rooms\/([^/]+)\/reopen-day$/.exec(path);
    if (reopenMatch && method === "POST") {
      const roomId = decodeURIComponent(reopenMatch[1]);
      const body = await readJson(init);
      const day = typeof body?.day === "string" ? body.day : "";
      if (!isCalendarDate(day)) return err(422, "VALIDATION_FAILED");
      const entry = activeClosedDays().find((d) => d.room_id === roomId && d.day === day);
      if (!entry) return err(409, "NOT_CLOSED");
      if (!canReopenDay(entry, nowMs)) return err(409, "DAY_IN_USE");
      entry.released_at = nowIso;
      return json(200, { ok: true });
    }

    return err(404, "NOT_FOUND");
  }

  function getSlipDataUrl(bookingId: string): string {
    const booking = bookings.find((b) => b.id === bookingId);
    if (booking?.slip_data_url) return booking.slip_data_url;
    return makeSlipSvgDataUrl(booking?.booking_code ?? "LQ-DEMO", booking?.room_name ?? "ห้องประชุม", booking ? formatPlainBaht(booking.total_satang) : "0");
  }

  return { handle, getSlipDataUrl };
}
