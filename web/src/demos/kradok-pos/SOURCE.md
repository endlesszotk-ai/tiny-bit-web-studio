# Kradok POS demo: source

The counter screens in this folder are copied from the real product so the demo looks and
behaves like it. The Owner owns both repositories. All data is sample data: the shop
("Demo Tea Bar"), the menu, prices and pictures are the LINE demo's sample shop
(`demos/line-ordering/data/sampleShop.ts`), and the staff member is "พนักงานตัวอย่าง".
DEMO CHANGE (2026-12-17): seven of those menu pictures are the Owner's own photos of
drinks from Kradok Matcha (details in `demos/line-ordering/SOURCE.md`); names and prices
stay sample data.
Nothing from the real shop (`data/mockStoreData.ts`, logo, LIFF or Supabase ids, PromptPay
number) is copied.

- Source: `endlesszotk-ai/Line-direct-order` @ `3aad793226fbdb3449ad22412ae66c59335c64cf`,
  folder `web/src/`. The real page is `/pos` (`app/pos/page.tsx` → `AdminApp entry="pos"`).
- The demo is built in steps (one PR each): (1) shell, sale screen and cart,
  (2) payment, receipt/KOT and the order queue, (3) open bills, receipt history and parked bills,
  (4) the sales round, cash in/out and expenses, (5) links from the site. Delivery and the
  back office are not part of the demo.

## Step 1: shell, sale screen, cart

- Copied as is, apart from import paths:
  `components/admin/` AdminSheet, AdminConfirmSheet, admin-confirm-core, admin-form-ui;
  `components/pos/` PosProductSheet, shell/shell-nav;
  `lib/pos/` cart, labels, ticket, types, parked-carts, order-key;
  `lib/staff-auth/permissions.ts`.
- Shared with the LINE demo (the same real files, already copied there):
  `components/ProductImage` (with its sample-logo DEMO CHANGE), `lib/catalog/{build,types}`,
  `lib/format`, `lib/menu-images/url` (sample pictures). The real POS uses the same
  colours and base styles as the LINE app, so the app page wraps the screens in
  `lod-app` and loads the LINE demo's `demo.css` (colour tokens in `demo-theme.css`).
- Import paths: `@/…` became `@/demos/kradok-pos/…` (or `@/demos/line-ordering/…` for the
  shared files) in React files, and relative `….ts` paths in the plain TypeScript files, so
  the Node test runner can load them.
- `demo.css`: the real `@keyframes pop` / `.animate-pop` from the real `globals.css`
  (renamed `kpos-pop`, scoped to the demo page). Reduced motion uses the LINE demo's rule.
- Tests: the real tests `lib/pos/{pos-ui,ticket,parked-carts,order-key}.test.ts`,
  `components/pos/shell/shell-nav.test.ts` and `components/admin/admin-confirm-core.test.ts`
  run against the copies (`src/lib/__tests__/kradokPos*.test.ts`); only the import paths
  differ, and the two order-fingerprint tests in `pos-ui.test.ts` are left out
  (`request-hash.ts` is server code). `kradokPosDemoServer.test.ts` is new.

### Changed for the demo (search the code for `DEMO CHANGE`)

- `lib/demo-server/server.ts` (new): the in-browser stand-in for the real server. It runs
  the real rules from `lib/pos/handlers.ts` (`getPosSession`, `getPosMenu`, `guard`),
  `lib/pos/repository.ts` (`loadMenu`) and `lib/staff-auth/handlers.ts`
  (`getStaffSession`) on sample data: the channel filter (no LINE channel, platform
  channels only with the platform module on, no GP percent for STAFF), the channel-code
  check (422 `VALIDATION_FAILED`), module off or owner-only answering 404, and the menu
  built by the real `buildPublicCatalog`. Error bodies use the real
  `{ error: { code, message } }` envelope without the request id. Anything else answers
  404. There is no sign-in: the visitor counts as one signed-in STAFF member with the real
  STAFF permissions. Sales round #1 is open from page load, with no starting cash set
  (`opening_float_satang: 0`) and nothing sold; since step 4 it is a real round (see Step 4).
  Step 2 turned the platform module on and added "แพลตฟอร์ม A" (see Step 2).
  Requests wait 350 ms like the LINE demo, so loading states show.
- `lib/pos/client.ts`, `lib/admin-catalog/client.ts`: requests go to `demoFetch` (the demo
  server) instead of `fetch`. `lib/admin-catalog/client.ts` keeps only the staff-session
  types, the shared `request`, `fetchStaffSession` and `describeAdminFailure`; the
  sign-in, MFA and menu-editing calls are left out.
- `components/DemoPosApp.tsx` (new): the real `components/admin/AdminApp.tsx` with
  `entry="pos"`, cut down. Kept: the staff check, the POS module check (with the real
  "not available" and retry states), the real `buildShellNav` menu and the counter ticket
  kept in the page. The identity line reads "พนักงาน · พนักงานตัวอย่าง" (sample name in
  place of the email). Left out: sign-in and sign-out, every back-office screen, the LINE
  order pause switch and bell, printing, the old `/pos?view=` links. The menu shows only
  the screens of this step (`DEMO_SCREENS`: หน้าขาย); the order queue, open bills, receipt
  history, the sales round and the delivery screens are hidden. (Step 3 shows หน้าขาย,
  คิวออเดอร์, บิลที่เปิดอยู่ and ประวัติใบเสร็จ.)
- `components/pos/PosSale.tsx`: in steps 1 to 3 the round status was plain text (no round
  screen yet); since step 4 it is the real button again (`onOpenShift` required). The real
  `eslint-disable react-hooks/set-state-in-effect` comments are left out (that rule is not in
  this repo's lint config).
- `components/pos/PosCartPanel.tsx`: as the real file since step 3. (Step 1's optional
  `onCheckout` and step 2's optional `onPark`, which hid "พักบิล", were removed again.)
- `components/pos/shell/PosShell.tsx`: `onSignOut` is optional; without it the sidebar and
  the phone "More" sheet show only who is signed in, with no sign-out button.
- Not copied from the real page: its viewport setting that blocks zooming (the demo page
  can be zoomed, for accessibility) and its theme colour.

### Pages

- `app/work/kradok-pos/page.tsx`: the frame page, with the one "กลับเมือง" button and the
  "ข้อมูลจำลอง" note (text since 2026-12-17, approved by the Owner word for word, "ใช้ตามนี้ทั้ง 6 ข้อ":
  "หน้าขายหน้าร้านจากโค้ดจริง ร้าน เมนู และราคาเป็นตัวอย่าง รูปเครื่องดื่มส่วนใหญ่ถ่ายจากร้าน
  Kradok Matcha ของผม ไม่มีการขายหรือรับเงินจริง"; before: "... ร้าน เมนู ราคา และรูปเป็นตัวอย่าง
  ไม่มีการขายหรือรับเงินจริง"). On a large screen the screens show in a landscape tablet frame
  (a 1180 × 820 screen; `tabletFit.ts`, tested). With a mouse (`pointer: fine`) the frame is
  scaled down to fit the window but never below 0.85: there the 52px buttons stay at 44px or
  more, while the smaller 44px and 48px buttons (sheet "ปิด", cart −/+, confirm buttons) shrink
  to about 37px and 41px, which a mouse still hits easily (Owner 2026-12-17, option 1). On a
  touch screen (`pointer: coarse`, e.g. an iPad) the frame shows only at full size, so every
  button keeps its real size. Otherwise (a 1366 × 768 laptop, an iPad) the frame is dropped and
  the screens fill the area below the bar at their real size (≥1024 px wide still gets the
  sidebar layout); on a phone or a short window they also fill the screen below the bar. Not
  indexed and not linked from the town or the list view yet (step 5).
- `app/work/kradok-pos/app/page.tsx`: the screens on their own (inside the frame), with the
  LINE demo's `TownReturnBar` when opened outside it.

## Step 2: payment, receipt and kitchen ticket, order queue

- Copied as is, apart from import paths: `components/pos/` PosCheckoutSheet (cash with
  quick amounts and change, PromptPay confirmed by staff, platform channel, pay later),
  PosReceipt (receipt and KOT printed with `window.print` through `usePosPrint`),
  PosQueuePanel (the order queue, confirm payment, cancel, reprint);
  `lib/pos/` request-hash, order-list, menu (`applyChannelPrices`), errors
  (`posErrorResponse`).
- Copied in part (DEMO CHANGE in the file): `lib/pos/errors.ts` leaves out
  `mapPosDatabaseError` and adds a local `jsonError` without the request id;
  `lib/admin-reports/ranges.ts` keeps only `shopDate`; `lib/admin-orders/client.ts` keeps
  only `transitionAdminOrder` (the queue panel imports it; the demo server does not serve
  that route, because every demo sale completes at payment and there are no LINE orders).
- `components/PosQueuePanel.tsx`: the real `eslint-disable react-hooks/set-state-in-effect`
  comment is left out (rule not in this repo's lint config). `OrderStatus` is imported from the
  LINE demo's copy of `lib/customer-orders/client.ts` instead of the real `lib/orders/types.ts`
  (not copied); both declare the same six statuses.
- `components/pos/PosSale.tsx`: the real checkout sheet is rendered again and payment is
  passed to the cart. (In step 2 parking a bill still waited; step 3 brought it back, see
  Step 3.)
- `components/DemoPosApp.tsx`: the menu shows หน้าขาย and คิวออเดอร์ (`DEMO_SCREENS`). The
  queue is the real `PosQueuePanel` for the session's channels with the real label
  "คิวออเดอร์", without the delivery link (no delivery screens). Printing uses the real
  `usePosPrint` like `AdminApp`. Open bills were still "not yet" in step 2 (see Step 3).
- `lib/demo-server/orders.ts` (new): the real SQL functions run in memory on sample data:
  `pos_create_order` and `pos_confirm_payment` (migration 20270135) and `pos_cancel_order`
  (20270129) in the same order of checks, the insert triggers (queue number per Bangkok
  day, one live order per platform reference), the sale completing at payment (20270134),
  the full refund on cancelling a paid order (privileged roles only) and `listOrders` /
  `getOrder` from `lib/pos/repository.ts`. Errors are thrown as the real `PosError` codes
  and answered through the real `posErrorResponse`. The sample shop has no promo codes
  (`PROMO_INVALID`) and no members (`MEMBER_NOT_FOUND`).
- `lib/demo-server/server.ts`: new routes `GET/POST /api/pos/orders`,
  `GET /api/pos/orders/:id`, `POST /api/pos/orders/:id/confirm-payment`, `POST …/cancel`
  and `GET /api/pos/members` with the real request checks. DEMO CHANGEs: the platform
  module is on and the sample channel "แพลตฟอร์ม A" (code `PLATFORM_A`) sells the whole menu
  at the counter price (Owner 2026-12-17: "เท่าหน้าร้าน"); it has no GP percent, so the
  platform fee is 0. Sample menu ids are not UUIDs, so the order body checks product and
  option ids against a sample-id pattern instead. The request fingerprint is compared as
  JSON text instead of a SHA-256 hash. The origin check, rate limits and alerts are left
  out. The sales round's totals on the round itself are not recalculated yet (the round
  screen comes in step 4).
- Tests: `kradokPosDemoServer.test.ts` covers the new rules (cash change, pay later and
  confirm, idempotent replay and conflict, platform reference rules, discounts refused for
  STAFF, cancel rights, the list and the detail).

## Step 3: open bills, receipt history, parked bills

- Copied as is, apart from import paths: `components/pos/PosOpenBills.tsx` (บิลที่เปิดอยู่:
  bills parked on this device, plus counter orders sent but not paid, through the real
  `PosQueuePanel` on รอชำระ). Its real `eslint-disable react-hooks/set-state-in-effect` comment
  is left out (rule not in this repo's lint config).
- `components/pos/PosSale.tsx` and `PosCartPanel.tsx`: "พักบิล" is shown and parks the bill
  again, as in the real app (`park` → `parkCart` in the device's `localStorage`, key
  `kradok.pos.parked-carts.v1`, at most 20 bills, only menu choices; nothing goes to the
  server). The notice after parking links to บิลที่เปิดอยู่.
- `components/DemoPosApp.tsx`: the menu adds บิลที่เปิดอยู่ and ประวัติใบเสร็จ (`DEMO_SCREENS`),
  both drawn as in the real `AdminApp`: open bills restore a parked bill with the real
  `openParkedBill` (refused while a send is in flight) and go back to หน้าขาย; receipt history
  is the real `PosQueuePanel` with `history` and `counterOnly` (day picker, today first, search
  by order or queue number, เสร็จแล้ว / ยกเลิก / ทั้งหมด, reprint). DEMO CHANGE: without the old
  `/pos?view=` links, receipt history always opens on เสร็จแล้ว.
- Demo server: nothing new was needed. The list route from step 2 already runs the real
  `listOrders` filters (counter only = not the LINE channel, status, Bangkok day by
  `created_at`, search on order or queue number, 100 a page, `before` cursor on order number,
  not for ACTIVE). Like every demo order, receipts live in memory and are gone after a reload,
  while parked bills stay in this browser's storage (as on the real counter tablet).
- Small fixes from the step 2 review: `PosCheckoutSheet.tsx` quick cash amounts get the same
  focus ring as the other POS buttons (DEMO CHANGE; the real buttons have none), and the
  `OrderStatus` import note above.
- Tests: `kradokPosDemoServer.test.ts` adds open bills (AWAITING_PAYMENT with counter=1),
  receipt history by Bangkok day and by order or queue number, the 422 checks, and paging at
  100 orders with `next_before`. The real parked-cart and ticket tests already run
  (`kradokPosParkedCarts.test.ts`, `kradokPosTicket.test.ts`).

## Step 4: sales round, cash in/out, expenses

- Copied as is, apart from import paths: `components/pos/PosShiftPanel.tsx` (รอบปัจจุบัน: open a
  round with its starting cash, the round's live totals, close with a cash count and a note
  when it differs) and `components/pos/PosCashSheet.tsx` (เงินเข้า-ออก: cash in, cash out, a
  shop expense paid from the drawer or not, the round's log). The cash sheet's real
  `eslint-disable react-hooks/set-state-in-effect` comment is left out (DEMO CHANGE, rule not
  in this repo's lint config). Cancelling an entry shows only for OWNER/MANAGER, so the
  sample STAFF member never sees it, as on the real counter.
- `components/pos/PosSale.tsx`: back to the real file (step 1's optional `onOpenShift` and
  plain-text round status are gone): the round status opens รอบปัจจุบัน, and with no open
  round the real "เปิดรอบการขาย" button shows.
- `components/DemoPosApp.tsx`: the menu adds รอบปัจจุบัน (`DEMO_SCREENS`; the real label from
  `shell-nav.ts`), drawn as in the real `AdminApp` (`PosShiftPanel` with `onChanged` =
  `refreshPos` and back to หน้าขาย). Still left out (back office, OWNER/MANAGER): ประวัติรอบ,
  the round review, the PromptPay list and the expense list.
- `lib/demo-server/shifts.ts` (new): the real SQL functions run in memory, in the real order
  of checks: `pos_open_shift` (20270130: float 0 to 20,000 baht, one open round),
  `pos_close_shift` (20270135: no unpaid orders in the round, expected = float + cash sales
  − cash refunds + cash in − cash out − drawer expenses, a note when the count differs, a
  STAFF close with a difference waits for review), `pos_shift_totals` and `pos_drawer_cash`
  (20270132), `pos_record_cash_movement` and `pos_record_shop_expense` (20270133: key replay
  before the round checks, no cash out or drawer expense above the drawer's cash),
  `pos_void_cash_movement`, `pos_void_shop_expense` and `pos_cash_log` (20270132), and
  `shiftFromRow` / `getCashLog` from `lib/pos/repository.ts`. As in the real repository, the
  log's drawer figure is read from its first row, so an empty log reports 0 baht.
  DEMO CHANGE: no audit log rows and no Owner LINE alerts (POS_VARIANCE, POS_DRAWER_PAYOUT);
  one signed-in actor, so idempotency keys are not kept per actor.
- `lib/demo-server/orders.ts`: a cash refund records the round open at the time
  (`refunds.pos_shift_id`, 20270129), so it counts in that round's cash refunds. DEMO CHANGE
  (from the step 3 review): `counterOnly` leaves out the online channel, which is LINE; the
  real query leaves out the seeded LINE channel by its id.
- `lib/demo-server/server.ts`: round #1 is now made by the real open-round rule at page load
  with 0 baht (DEMO CHANGE, Owner 2026-12-17: "0 บาท"), so the visitor can sell at once and
  can close it and open new rounds with any starting cash. New routes, with the real handler
  checks and messages: POST `/api/pos/shifts` (201), POST `/api/pos/shifts/:id/close`, GET
  `/api/pos/shifts/:id/cash-log`, POST `/api/pos/shifts/:id/cash-movements` (201, optional
  Idempotency-Key), POST `/api/pos/expenses` (201), POST `/api/pos/cash-movements/:id/void`
  and `/api/pos/expenses/:id/void` (need `view_financial_reports`, so STAFF gets the real 403
  FORBIDDEN before anything else). Round, entry and expense ids are UUIDs.
- Tests: `kradokPosDemoShifts.test.ts` (open and close, the float limits, unpaid orders,
  the note on a difference, review for STAFF and not for OWNER, totals per payment method with
  a cash refund, cash in/out against the drawer, key replay and conflict, closed rounds,
  drawer and outside expenses, the log, voiding rules). `kradokPosDemoServer.test.ts` closes
  the round through the route before the SHIFT_REQUIRED check.

## Step 5: links from the site

- No file in this folder changed. The site links the demo the same way as the LINE demo:
  `demoPath: "/work/kradok-pos"` on the Kradok POS project (`data/portfolio.ts`), so the
  guild window and the list view show the existing "เปิดเดโม่เต็มจอ ↗" link and
  "รายละเอียดโปรเจกต์"; the project window shows `components/KradokPosDemoLaunch.tsx`
  (same card look as `LineOrderingDemoLaunch`). The frame page `/work/kradok-pos` is no longer
  noindex (like `/work/line-ordering`); the inner `/work/kradok-pos/app` stays noindex.
- The old hand-made demo is removed (Owner 2026-12-17, "จัดการเริ่มได้"):
  `components/KradokPosFlowDemo.tsx`, `lib/demoPos.ts`, its test `demoLogic.test.ts` and the
  `Demos.module.css` rules only it used.
- The card copy (launch card and `demoNotice`) is new, approved by the Owner word for word
  (2026-12-17, "ใช้ตามนี้ + แก้ X-RAY"). The X-RAY tab's phase 03 and one architecture line now
  describe this demo instead of the old one. Test: `kradokPosDemoLinks.test.ts`.
