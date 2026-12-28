# LINE Direct Ordering demo: source

The customer screens in this folder are copied from the real product so the demo
looks and behaves like it. The Owner owns both repositories.

- Source: `endlesszotk-ai/Line-direct-order` @ `3aad793226fbdb3449ad22412ae66c59335c64cf`, folder `web/src/`.
- Copied as is, apart from import paths: `components/` Icons, MenuStorefront, CustomerSheet,
  ProductDetailView, CartView, LanguageSwitch, BottomNav; `types/ordering.ts`;
  `lib/` catalog/{build,filter,types}, format, orderingLogic, pricing/engine,
  store-hours/{format,types}, storefront-banner/{resolve,types}, i18n/language.
- Step 3 (checkout, address, delivery fee), copied as is apart from import paths:
  `components/` PaymentSteps, SavedAddressPicker; `lib/` checkout/{decide,types},
  delivery-settings/types, customer-orders/{pin,pluscode}, view-history,
  customer-checkout-details/saved-addresses (imports its type from `./types.ts`, which
  holds the two types copied from the real `handlers.ts`).
- Step 4 (payment, slip, order status), copied as is apart from import paths:
  `components/Skeletons.tsx`; `lib/` customer-orders/{qr,save-qr}, payments/{image,
  slip-check-view}. `qr.ts` uses `qrcode-generator` 2.0.4 (MIT, no dependencies), the
  same QR library and version as the real app, so the QR is drawn in the browser.
- Step 5 (order history, membership, deep links), copied as is apart from import paths:
  `components/` OrdersView, MemberView, LoyaltyInvite; `lib/deep-link.ts`;
  `lib/customer-loyalty/types.ts` holds the response types copied from the real
  `lib/customer-loyalty/handlers.ts` (the route handlers themselves need the real server).
- Import paths: `@/…` became `@/demos/line-ordering/…` in React files and relative `….ts`
  paths in the plain TypeScript files, so the Node test runner can load them.
- Changed for the demo (search the code for `DEMO CHANGE`):
  - `lib/catalog/client.ts`: the catalog and cart-price requests go to the in-browser
    demo server (`lib/demo-server/server.ts`) instead of `fetch`.
  - `lib/menu-images/url.ts`: menu pictures (see Menu photos below) from `public/demos/line-ordering/menu/`
    instead of the real image storage.
  - `lib/i18n/LanguageProvider.tsx`: the language is not saved on a server.
  - `lib/i18n/language.ts`, `lib/cart-storage.ts`: own browser-storage keys.
  - `components/ProductImage.tsx`, `components/StoreHeader.tsx`: the sample shop's logo.
  - `components/MenuStorefront.tsx`: a sold-out card fades only its picture, not the whole
    card, and its sold-out label uses `text-danger-strong`, so the text keeps 4.5:1 contrast.
  - `components/DemoOrderingApp.tsx`: a trimmed version of the real `OrderingApp.tsx`
    with the menu, item options, cart, checkout, quote review and fee-request screens,
    the real order placing (`placeOrder`: same idempotency key, same "check the fee
    again" errors), the real payment page and "order again", and the real
    browser-history handling, "My orders" (opening an order shows its payment and status
    page), membership with "use this coupon" (fills the checkout code), the bottom
    navigation and footer on the menu, orders and member pages, and the `?view=orders` /
    `?view=member` deep links. It does not post the order into the shop's LINE chat (no
    LINE in the demo). The policy tick is kept in memory, the customer counts as signed in
    (no LINE sign-in, so no LINE profile is shown or needed; the real screens show none
    either), and the shop is always open. The footer names the sample shop and says it is
    sample data instead of the real shop's address, phone, LINE OA link and privacy and
    terms links; the real PromptPay line is kept. Left out of the real controller: LIFF
    sign-in and the signed-out screens' sign-in buttons, the server language sync on
    sign-in, the shop-status check (always open), the policy record on the server, and
    the LINE chat message after ordering.
  - `components/PaymentView.tsx` (step 4): the real payment and status page (PromptPay
    QR, 15-minute bar, slip sheet with preview, payment-steps track and the four-dot
    order track, cancel, order summary, order again). Changes: the QR says it is a
    sample that cannot be paid; the "call the shop" and "chat on LINE" links are plain
    text (the sample shop has neither); the
    pickup Google Maps button is plain text and the prep time is written in; a
    "แนบสลิปตัวอย่าง" button draws a sample slip (`lib/sample-slip/draw.ts`, new) that
    goes through the real upload step; the shop-side panel is added. The real wording
    that says the customer "will get a LINE message" is kept.
  - `components/DemoShopControls.tsx` (new): stands in for the staff screens. Its
    buttons are the real staff buttons with their real labels and flow. Slip pop-up
    (`AdminSlipPopup.tsx`): "ได้รับยอดแล้ว" → "ยืนยัน ได้รับยอดแล้ว", and "ไม่ได้รับยอด" →
    a reason box that starts with the real default text (300 characters at most, not
    empty) → "ยืนยัน ไม่ได้รับยอด", each with "กลับ". Late slip
    (`AdminLateSlipPanel.tsx`): "ได้รับยอดแล้ว – นำออเดอร์กลับมา" → "ยืนยัน นำออเดอร์
    กลับมา". Order steps are the admin order page's (`AdminOrders.tsx` `NEXT_STEP`),
    which staff use for LINE orders: "เริ่มเตรียมออเดอร์", "เตรียมเสร็จ พร้อมส่งมอบ", then
    "ส่งมอบเรียบร้อย (เสร็จสิ้น)" for pickup, or "ส่งถึงแล้ว + ปิดออเดอร์" for delivery. As
    in the real app, that last press takes the missing delivery steps
    (`deliveryStepsBeforeClose`, copied as is into `orders.ts`) and then completes the
    order in one go; this is the real behaviour, not a demo invention. DEMO CHANGE: for
    an external rider (Lalamove) the real shop first books the rider on the order page
    (WAITING_FOR_MANUAL_BOOKING → BOOKED); the demo has no rider booking and treats the
    delivery as booked when the order is closed. Left out: the pop-up's "ดูภายหลัง"
    (only hides the pop-up), the late slip's owner-only "record a refund" path, the
    staff cancel and refund panels. The confirm texts that say the customer gets a
    message are kept word for word; the demo sends no LINE message. The POS counter
    queue buttons ("เริ่มทำ", "ทำเสร็จ", "ส่งมอบแล้ว") are for walk-in orders only and are
    not used here.
    The real app does not read slips automatically (staff check the bank app; only a
    payment-provider webhook can confirm by itself), so the demo shows no "amount
    matches" result.
  - `lib/demo-server/orders.ts` (new, step 4): the real order and payment rules from
    `lib/orders` and `lib/payments`: one order per unused, unexpired quote for the total
    the customer saw; a retry with the same key replays it; 15-minute unpaid window and
    expiry; slip type by its bytes, up to 5 MB; a slip only makes the payment
    UNDER_REVIEW; PAID only on the shop's confirmation; a rejection gives a fresh 15
    minutes; one late slip within 24 hours; cancel only before a slip; order steps
    CONFIRMED → PREPARING → READY_FOR_HANDOFF → COMPLETED; a delivery must be delivered
    before the order completes (a pickup is marked delivered on completion); payment
    confirmation puts an external-rider delivery in WAITING_FOR_MANUAL_BOOKING; expiry
    and cancel also cancel the delivery, and a late-slip revive starts it again. The PromptPay block is a
    sample with no number, and the QR text is a plain "sample, do not pay" sentence,
    not a PromptPay payload. The slip picture is not kept. No rider is booked, so there
    is no tracking link. The expiry is applied when the order is read (the real app
    runs a job).
  - `lib/customer-orders/client.ts`, `lib/customer-checkout-details/client.ts`: the real
    files; only the request function sends the calls to the demo server instead of
    `fetch`. `GET /api/orders` ("My orders") is answered by the demo server too.
  - `components/CheckoutView.tsx`: the drawn map (`DemoPinMap`) replaces the Leaflet
    map; "use my location" moves the pin to a sample spot (no device location); the
    address autofill reads the sample street names; short Google Maps links are not
    resolved (the real "could not read" message shows); pasted pins outside the sample
    map are not used; the policy and terms links are plain text; the shop's prep time
    is written in.
  - `components/QuoteReviewViews.tsx`: the pickup "open in Google Maps" link is plain
    text (the sample shop has no real pin); prep time written in.
  - `components/DemoPinMap.tsx` (new, replaces `PinMap.tsx`): a drawn SVG town with the
    pin fixed in the middle; drag, arrow keys and zoom buttons move the map, as the
    real map does. No map tiles or network calls.
  - `lib/demo-server/server.ts`: runs the real `decideDelivery` (free in-house delivery
    up to 2 km road distance, otherwise a courier quote, otherwise the shop sets the
    fee). Road distance is measured along the drawn street grid. The courier quote is
    an invented sample price (40 baht + 8 baht per started km, kept as a sample with the
    Owner's OK on 2026-12-17), not Lalamove's rates,
    and no Lalamove call is made. The sample shop has no promo codes of its own: the only
    codes that exist are the visitor's loyalty coupons (evaluated like the real
    `evaluate_promo_code_for_customer`: VALID with its discount up to the item subtotal,
    INACTIVE once used, any other code NOT_FOUND, and the code is echoed only when VALID).
    A valid code gives its discount in the cart price and the quote, as the real server.
    Saved addresses, quotes, orders, membership and points live only in memory and are
    gone on reload; the real app keeps them on its server. The cart and the language
    survive a reload, as in the real app (browser storage).
  - `lib/customer-loyalty/client.ts` (step 5): the real file; only `call` answers from the
    demo server instead of `fetch`.
  - `lib/demo-server/loyalty.ts` (new, step 5): the real membership and points rules from
    the database migrations (`loyalty_points`, `loyalty_rewards`, `loyalty_audit_fixes`,
    `late_slip_and_money_path_fixes`): 1 point for every full 50 baht of (items −
    discount), delivery earns nothing; a member earns once per order when its payment
    becomes PAID; joining is idempotent and awards the order passed in only on the call
    that creates the membership and only if that order is PAID; 10 points make one
    50-baht coupon `RWD-` + 10 characters, idempotent per key; an order with the coupon
    uses it up, an order cancelled or expired before payment gives it back, and a late
    slip revive takes it again (or fails if it was used since); reading gives the 30
    newest ledger rows and coupons. DEMO CHANGE: one visitor = one customer; the refund,
    staff adjustment and retention steps (REVERSE, ADJUST, RETURN, FORFEIT) have no shop
    screens in the demo and never happen; "keep my account" only answers (there is no
    retention clock). The member page keeps the real wording that ties membership to the
    LINE account and the real 2-year deletion notice. The numbers (1 point per 50 baht,
    10 points = a 50-baht coupon) are the real ones in all three places
    (`lib/customer-loyalty/client.ts`, `lib/demo-server/loyalty.ts`,
    `components/LoyaltyInvite.tsx`), not sample numbers; the Owner approved showing them
    (2026-12-17, "ขั้น 5 โอเคทั้งสองข้อ").
  - `lib/demo-server/orders.ts` (step 5): the order list as the real
    `listOrdersForCustomer` (newest first, at most 50, item count = sum of quantities);
    orders keep the coupon code they were priced with.
- The language switch and every screen use the real `tr(th, en)` pairs; the real guard
  test against bare Thai text in JSX is ported (`web/src/lib/__tests__/lineOrderingHistory.test.ts`)
  and covers every demo component.
- On the site: the LINE Direct Ordering project window and the list view link to the
  demo page `/work/line-ordering` (the phone frame, which loads `/work/line-ordering/app`).
  The old in-modal demo (`components/LineOrderingFlowDemo.tsx`, `lib/demoOrder.ts`) was
  removed in step 5.
- Never copied: the real shop data (`data/mockStoreData.ts`), the logo, sign-in and
  database settings, the PromptPay number, or any customer data.
- New for the demo: `data/sampleMap.ts` (the drawn map's size, streets, sample
  addresses and road distance), `data/sampleShop.ts` (invented shop and menu, written as database
  rows so the real catalog builder and price engine run on it), `lib/demo-server/`,
  `demo.css` and `demo-theme.css` (the real colours, renamed `--lod-*` and set only on
  the demo page), the drawn sample pictures in `public/demos/line-ordering/` (banner,
  logo, `menu/strawberry-milk.svg`).
- Menu photos (DEMO CHANGE, 2026-12-17, Owner's request): `menu/matcha-latte.webp`,
  `matcha-straight.webp`, `matcha-coconut.webp`, `hojicha-latte.webp`, `thai-tea.webp`,
  `lemon-tea.webp`, `cocoa.webp` are the Owner's own photos of drinks from their shop
  Kradok Matcha (cups carry its sticker), sent by the Owner in chat on 2026-12-17. Cropped
  square, 512 px, WebP (8–11 KB each). They replace the drawn pictures of the same names
  and are matched to the sample drinks by look only; the shop name, menu names, prices and
  options stay sample data. Three of the Owner's photos are not used (two black iced
  coffees, one more green matcha), because the sample menu has no coffee item. They go
  through the real image slot (`image_path` → `menuImageUrl`), so the real alt text stays
  (the menu name in the LINE screens, empty in the POS sale tile, as in the real app).
  Copy changed with the photos, approved by the Owner word for word on 2026-12-17
  ("ใช้ตามนี้ทั้ง 6 ข้อ"), so no line still calls the pictures sample: the frame notes on
  `/work/line-ordering` and `/work/kradok-pos` ("... ร้าน เมนู และราคาเป็นตัวอย่าง
  รูปเครื่องดื่มส่วนใหญ่ถ่ายจากร้าน Kradok Matcha ของผม ..."), the storefront banner
  `prepTimeText` / `prepTimeTextEn` ("เดโม่: ร้าน เมนู และราคาเป็นข้อมูลจำลอง
  รูปเครื่องดื่มส่วนใหญ่ถ่ายจากร้าน Kradok Matcha ...", "Demo: the shop, menu and prices are
  sample data. Most drink photos are from the Kradok Matcha shop. ..."), the subtitle
  "ร้านตัวอย่าง · ข้อมูลจำลอง" (was "... ข้อมูลจำลองทั้งหมด") and the lemon tea description
  "ชามะนาว ..." (was "ชาดำกับมะนาว ...", the photo is not black tea). The footer line in
  `DemoOrderingApp.tsx` changed too, approved by the Owner word for word ("ใช้ตามนี้"):
  "ร้านตัวอย่างสำหรับเดโม่ เมนูและราคาเป็นข้อมูลจำลอง รูปเครื่องดื่มส่วนใหญ่ถ่ายจากร้าน Kradok Matcha" /
  "A sample shop for this demo. The menu and prices are sample data. Most drink photos are
  from the Kradok Matcha shop." (was "... เมนู ราคา และรูปเป็นข้อมูลจำลอง" / "... The menu, prices
  and pictures are sample data."). No visible line still calls the pictures sample.
- Font: the real app uses Noto Sans Thai and Prompt; the demo uses IBM Plex Sans Thai,
  which this site already loads.
- Colours (contrast audit, 2026-12-17): the real colours are kept as they are; every text
  pair the demo uses passes WCAG AA (4.5:1), checked by `web/src/lib/__tests__/colorContrast.test.ts`.
  Until this audit the demo did NOT show them: the site's `globals.css` sets `a` and
  `button, input, select, textarea` colour and font outside any CSS layer, which beats
  Tailwind's layered utilities, so every button and link lost its `text-*` colour, size and
  weight (dark text on the dark green buttons, about 1.4:1). `demo.css` now hands those
  elements back to the Tailwind layers (`color`/`font: revert-layer`, `text-decoration` on
  links). This restores the real app's look; it is not a DEMO CHANGE. Disabled buttons keep
  the real app's `disabled:opacity-*` (they are meant to look faint). The sample slip's
  "not a real slip" line (demo-only drawing) is darker terracotta `#965a50` (5.4:1 on white,
  was `#b96f63` 3.8:1).
