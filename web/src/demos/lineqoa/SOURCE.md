# LineQoa demo: source

The customer and staff screens in this folder are copied from the LineQoa product so the
demo looks and behaves like the real screens. All data is sample data:
- Customer: "ลูกค้าตัวอย่าง", phone "000-000-0000"
- Staff: "พนักงานตัวอย่าง"
- Rooms: ห้องประชุมใหญ่ (800฿ + 400฿/2 h), ห้องประชุมเล็ก 1 (600฿ + 300฿/2 h), ห้องประชุมเล็ก 2 (600฿ + 300฿/2 h)
- PromptPay QR: non-payable test payload `"LINEQOA TEST - DO NOT PAY"`
- Slip image: generated SVG data URL created by code in `lib/demo-server/server.ts`

Nothing from a real shop, LINE credentials, Supabase credentials, PromptPay account, or
customer data is copied.

- Source: `endlesszotk-ai/LineQoa` @ `618038d`, folder `web/src/`.
- Screens copied: `BookingHome`, `BookingConfirm`, `BookingPay`, `MyBookings`, `CustomerShell`,
  `CustomerHeader`, `AdminBookingSlips`, `AdminSchedule`, `AdminScheduleSheet`, plus their
  supporting components, pure view helpers, types, `demo.css` (from `globals.css`), and
  `fonts/` (`Fahkwang-Light.woff2`, `Fahkwang-Regular.woff2`, `OFL.txt`).
- Out of scope (hidden/omitted): visits management screen (open room / bill / close bill),
  settings, chat replies, staff management, refunds, push notifications, LINE messages,
  `/privacy` and `/terms` pages.

## Changed for the demo (search the code for `DEMO CHANGE`)

- `demo.css`: scoped under `.lqd-app` and `body:has(.lqd-app)` so portfolio pages are unaffected;
  removed dead `@theme inline` and `@custom-variant` rules (Tailwind compiles only from
  `web/src/app/globals.css`); mapped `--lod-*` variables from `line-ordering/demo-theme.css`
  to LineQoa variables under `body:has(.lqd-app), .lqd-app, body:has(.lqd-app) .on-light`,
  overrode `--lod-*` text/border/status variables on `.on-brand` and `.dial` dark surfaces,
  and overrode `--font-sans` / `--font-display` / `--font-mono` inside the demo. When
  `/work/lineqoa/app` is opened directly (`TownReturnBar` precedes `.lqd-app`), keeps
  `TownReturnBar` sticky and offsets the desktop fixed dial panel, demo banner, and staff
  nav below it.
- `demo-theme.css` (new): imported by `web/src/app/globals.css`; defines only the extra tokens
  (`--color-info-line`, `--color-success`, `--color-success-soft`, `--color-success-line`) and
  the `.lqd-app`-scoped `split` and `wide` custom variants that `line-ordering/demo-theme.css`
  does not define.
- `lib/demo-server/server.ts` (new): in-browser demo server implementing the rules from
  `docs/BOOKING_RULES.md` §1.1–1.2 in memory only (reset on reload, no network). Seeds one
  active visit for the demo customer (so the time dial and "สั่งเพิ่มอีก ... ได้เวลาเพิ่ม 2 ชม."
  show in "การจองของฉัน"), one booking awaiting slip review, and one confirmed booking.
  Shares `canReopenDay` between schedule `can_reopen` and `POST /api/admin/rooms/:id/reopen-day`
  (matching `staff_reopen_room_day`, including refusing past Bangkok days). Validates slip
  uploads (`Idempotency-Key` 400/409, `FormData`, presence, magic-byte image type, ≤ 5 MB;
  201 fresh / 200 replay) with the same limits, status, and error codes as LineQoa's slip
  API route. Gates `promptpay` / `late_slip_until` on active hold / late window, enforces
  booking/confirm/reject/cancel limits (`normalizePhone`, text lengths, `isSatang`), and caps
  schedule GET range at 7 days with exact overlap/occupied-until rules.
- `lib/demo-server/runtime.ts` (new): singleton holding the shared server instance so the
  "ลูกค้า" / "พนักงาน" switch shares the same data.
- `lib/demo-router.tsx` (new): in-app router (`DemoRouterProvider`, `DemoLink`,
  `useDemoRouter`, `useDemoSearchParams`, `useDemoPathname`) replacing `next/link` and
  `next/navigation` so no click leaves the phone frame.
- `lib/customer-session/useCustomerSession.ts`: fixed demo session replacing LIFF sign-in;
  removes `@line/liff`.
- `lib/bookings/client.ts`, `lib/admin-api/client.ts`, `lib/customer-policy/client.ts`,
  `lib/i18n/LanguageProvider.tsx`: route API requests to `demoFetch` instead of `fetch`.
- `lib/booking-payments/client.ts`: `bookingSlipUrl` returns the drawn SVG data URL from
  `demoSlipDataUrl`.
- `components/icons.tsx`: inline SVG icons (`Check`, `ChevronLeft`, `ChevronRight`) replacing
  `lucide-react`.
- `components/DemoLineQoaApp.tsx` (new): always-visible `"เดโม่ · ข้อมูลจำลอง"` banner and
  `"ลูกค้า"` / `"พนักงาน"` switch (staff tabs: ตรวจสลิป, ตารางจอง). Keeps both customer and
  staff panels mounted (hiding the inactive one) to preserve routes and typed state, clears
  any leftover body scroll lock on switch, and provides accessible tablist keyboard navigation
  (`aria-controls`, arrow keys, `Home`/`End`, height ≥ 44 px).
- `lib/i18n/language.ts`: prefixes `LANGUAGE_STORAGE_KEY` to `"lqd-customer-language"`.
- `components/booking/ui.tsx`: uses `DemoLink` instead of `next/link`; `LoadProblem` only retries
  and never reloads the page (demo session never expires).
- `components/booking/BookingConfirm.tsx`: uses `DemoLink` / `useDemoRouter` /
  `useDemoSearchParams`; `/privacy` and `/terms` links rendered as plain text.
- `components/booking/BookingPay.tsx`: uses `DemoLink`; hides the bank-app QR scan instruction
  when `testMode` is true; removes LINE chat and refund promises from terminal/unconfigured states.
- `components/booking/CustomerShell.tsx`: skips reading `window.location.search` for
  `liff.state`.
- `components/admin/bookings/AdminBookingSlips.tsx`: displays slip as a data URL image without
  a full-size link; phone number rendered as plain text; removes refund-recording wording on
  overpayment, the refunds-page notice when amount is unknown, and the refund promise on reject
  preset 4; reloads on `visibilitychange`, which `DemoLineQoaApp` dispatches when switching
  side or staff tab.
- `components/admin/bookings/AdminScheduleSheet.tsx`: `tel:` rendered as plain text, slip
  shown inline as an image instead of a link, visits-screen button removed, cancel prompt no
  longer mentions a LINE message or the refunds page.
- Imports rewritten to `@/demos/lineqoa/...` in TSX and relative `.ts` paths in files loaded
  by Node tests.

## Copied files (not deleted)

Core files verified in this demo directory:
- Styles & fonts: `demo.css`, `demo-theme.css`, `fonts/Fahkwang-Light.woff2`,
  `fonts/Fahkwang-Regular.woff2`, `fonts/OFL.txt`
- Demo shell & routing: `components/DemoLineQoaApp.tsx`, `lib/demo-router.tsx`,
  `lib/demo-server/server.ts`, `lib/demo-server/runtime.ts`
- Customer screens & UI: `components/booking/BookingHome.tsx`,
  `components/booking/BookingConfirm.tsx`, `components/booking/BookingPay.tsx`,
  `components/booking/MyBookings.tsx`, `components/booking/CustomerShell.tsx`,
  `components/booking/CustomerHeader.tsx`, `components/booking/ui.tsx`,
  `components/Baht.tsx`, `components/Dial.tsx`, `components/Phrases.tsx`,
  `components/CustomerSheet.tsx`, `components/icons.tsx`
- Staff screens & UI: `components/admin/bookings/AdminBookingSlips.tsx`,
  `components/admin/bookings/AdminSchedule.tsx`,
  `components/admin/bookings/AdminScheduleSheet.tsx`,
  `components/admin/bookings/booking-questions.ts`,
  `components/admin/bookings/booking-slip-view.ts`,
  `components/admin/bookings/schedule-view.ts`,
  `components/admin/bookings/visit-view.ts`,
  `components/admin/settings/notification-view.ts`,
  `components/admin/shell/AdminConfirmSheet.tsx`,
  `components/admin/shell/AdminSheet.tsx`,
  `components/admin/shell/admin-form-ui.ts`
- Libraries: `lib/admin-api/client.ts`, `lib/booking-payments/client.ts`,
  `lib/booking-payments/prepare-slip.ts`, `lib/booking-payments/qr.ts`,
  `lib/booking-payments/save-qr.ts`, `lib/booking-payments/types.ts`,
  `lib/bookings/client.ts`, `lib/bookings/customer-view.ts`, `lib/bookings/types.ts`,
  `lib/customer-policy/client.ts`, `lib/customer-policy/version.ts`,
  `lib/customer-session/client.ts`, `lib/customer-session/useCustomerSession.ts`,
  `lib/format.ts`, `lib/i18n/LanguageProvider.tsx`, `lib/i18n/language.ts`,
  `lib/i18n/sync.ts`, `lib/notification-settings/client.ts`,
  `lib/notification-settings/types.ts`, `lib/payment-settings/image.ts`,
  `lib/schedule/client.ts`, `lib/schedule/types.ts`, `lib/time/bangkok.ts`,
  `lib/time/format.ts`, `lib/validation/parse.ts`, `lib/visits/time.ts`

### Copied but unused files / exports (kept as-is, do not delete)

- `TestModeBanner` (component from source, replaced by the demo's own `"เดโม่ · ข้อมูลจำลอง"` banner)
- `ViewportLock` (component from source, not mounted in the demo frame)
- `lib/test-mode.ts` (unused in the demo; `test_mode: true` is returned directly by `server.ts`)
- Dead refund client code in `lib/booking-payments/client.ts`: `fetchBookingRefunds`, `recordBookingRefund`
- Dead LIFF / auth / MFA client code in `lib/admin-api/client.ts`: `signIn`, `fetchMfaStatus`, `enrollMfa`, `verifyMfa`, `signOut`, `MfaPending`, `MfaEnrollment`
- Dead notification resend client code in `lib/notification-settings/client.ts`: `resendNotification`, `describeNotificationFailure` (unreachable while `line_notices` is always `[]`)
- Unused export in `lib/visits/time.ts`: `visitBlocks` (no longer called by `server.ts`, still used internally by `billEndsAt` / `nextStepSatang`)
