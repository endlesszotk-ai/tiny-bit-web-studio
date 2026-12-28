"use client";

import React, { useEffect, useMemo, useState } from "react";

import { AdminSheet } from "@/demos/kradok-pos/components/admin/AdminSheet";
import { useAdminConfirm } from "@/demos/kradok-pos/components/admin/AdminConfirmSheet";
import { primaryButton, secondaryButton } from "@/demos/kradok-pos/components/admin/admin-form-ui";
import { ProductImage } from "@/demos/line-ordering/components/ProductImage";
import type { PublicCatalog, PublicProduct } from "@/demos/line-ordering/lib/catalog/types";
import { formatBaht } from "@/demos/line-ordering/lib/format";
import { menuImageUrl } from "@/demos/line-ordering/lib/menu-images/url";
import { addLine, itemCount, needsOptions, buildLine, setLineQuantity, estimateSubtotal, type PosCartLine } from "@/demos/kradok-pos/lib/pos/cart";
import { fetchPosMenu, fetchPosOrder, type PosSessionDto } from "@/demos/kradok-pos/lib/pos/client";
import { PAYMENT_METHOD_LABEL, describePosFailure, queueText } from "@/demos/kradok-pos/lib/pos/labels";
import { deviceStorage, parkCart, removeParkedCart, restoreParkedLines } from "@/demos/kradok-pos/lib/pos/parked-carts";
import { forgetUnansweredSend, parkedSend, startNewBill, ticketAfterPark, ticketAfterPlaced, ticketAfterSendFailed, ticketLocked, withLines, type PosPlaced, type PosQueueCheckReason, type PosTicket } from "@/demos/kradok-pos/lib/pos/ticket";
import type { PosOrderDetail } from "@/demos/kradok-pos/lib/pos/types";

export { EMPTY_TICKET, type PosTicket } from "@/demos/kradok-pos/lib/pos/ticket";

import { PosCartPanel } from "./PosCartPanel";
import { PosCheckoutSheet } from "./PosCheckoutSheet";
import { PosProductSheet } from "./PosProductSheet";
import type { PrintKind } from "./PosReceipt";

type MenuState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; code: string; catalog: PublicCatalog };

const chip = (on: boolean) =>
  `min-h-[52px] shrink-0 rounded-xl px-5 text-base cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
    on ? "bg-brand text-white font-semibold" : "border border-border-strong bg-white hover:bg-surface-muted"
  }`;

/**
 * "สั่งและชำระเงิน → หน้าขาย" inside the staff shell (S3; was the whole `/pos` page). Product
 * cards with photos, categories on top, the ticket on the right with dine-in/takeaway. Every
 * price, discount, total, change and permission is decided by the server; amounts shown while
 * building the ticket are estimates. Same API calls as before.
 */
export function PosSale(props: {
  session: PosSessionDto;
  /** Signed-in staff user id: kept with an unanswered send's key when the bill is parked. */
  staffId: string;
  ticket: PosTicket;
  setTicket: React.Dispatch<React.SetStateAction<PosTicket>>;
  onSessionChanged: () => void;
  onOpenShift: () => void;
  onOpenBills: () => void;
  onOpenQueue: () => void;
  onPrint: (order: PosOrderDetail, kind: PrintKind) => void;
}) {
  const { session, staffId, ticket, setTicket, onSessionChanged, onOpenShift, onOpenBills, onOpenQueue, onPrint } = props;
  const { confirm, dialog } = useAdminConfirm();
  const [menuAttempt, setMenuAttempt] = useState(0);
  const [menu, setMenu] = useState<MenuState>({ status: "loading" });
  const [category, setCategory] = useState<string | "ALL">("ALL");
  const [pickProduct, setPickProduct] = useState<PublicProduct | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const placed = ticket.placed?.result ?? null;
  const placedDetail = ticket.placed?.detail ?? null;
  const printError = ticket.placed?.printError ?? null;
  const [notice, setNotice] = useState<{ tone: "info" | "error"; text: string; toBills?: boolean } | null>(null);

  const channels = useMemo(() => session.channels, [session]);
  const channel = channels.find((c) => c.code === ticket.channelCode) ?? channels.find((c) => c.code === "POS") ?? channels[0] ?? null;
  const channelCode = channel?.code ?? ticket.channelCode;
  const shift = session.current_shift;
  const lines = ticket.lines;
  // While a send is in flight the bill is locked: no edit, park, clear, reopen or channel switch,
  // so the saved order and what is left on the ticket or the device can never be the same items.
  const locked = ticketLocked(ticket);
  const LOCKED_TEXT = "กำลังส่งบิลนี้ รอให้ส่งเสร็จก่อนจึงจะแก้ พัก ล้าง หรือเปลี่ยนบิลได้";
  // Every line change goes through `withLines`: removing the last line starts a new bill.
  const setLines = (update: (l: PosCartLine[]) => PosCartLine[]) => setTicket((t) => withLines(t, update(t.lines)));
  const UNANSWERED_TEXT = "บิลนี้ส่งแล้วไม่ได้รับคำตอบ ร้านอาจบันทึกไว้แล้ว ดูในคิวออเดอร์ก่อน ถ้าคีย์บิลเดิมส่งใหม่ ระบบยังกันบันทึกซ้ำให้";
  const QUEUE_CHECK_TEXT: Record<PosQueueCheckReason, string> = {
    OTHER_STAFF: "บิลนี้พนักงานคนอื่นส่งไว้แล้วไม่ได้รับคำตอบ ร้านอาจบันทึกไว้แล้ว ระบบกันบันทึกซ้ำให้ไม่ได้ ดูในคิวออเดอร์ก่อนส่ง",
    EXPIRED: "บิลนี้ส่งไว้นานเกิน 23 ชั่วโมงแล้วไม่ได้รับคำตอบ ร้านอาจบันทึกไว้แล้ว ระบบกันบันทึกซ้ำให้ไม่ได้ ดูในคิวออเดอร์ก่อนส่ง",
    UNKNOWN: "บิลนี้เคยส่งแล้วไม่ได้รับคำตอบ ร้านอาจบันทึกไว้แล้ว ระบบกันบันทึกซ้ำให้ไม่ได้ ดูในคิวออเดอร์ก่อนส่ง",
  };
  const QUEUE_CHECK_BLOCK = "ดูในคิวออเดอร์ก่อน แล้วกด 'พบในคิวแล้ว' หรือ 'ไม่พบในคิว' จึงจะส่งบิลนี้ได้";
  // A queue check has no key, so its warning must not promise duplicate protection.
  const confirmUnanswered = (confirmLabel: string) =>
    ticket.queueCheck
      ? confirm({ title: "บิลที่ส่งล่าสุดยังไม่ได้รับคำตอบ", message: `${QUEUE_CHECK_TEXT[ticket.queueCheck.reason]} บิลใหม่จะส่งได้หลังกดว่าดูคิวแล้ว`, confirmLabel, tone: "danger" })
      : !ticket.unanswered || confirm({ title: "บิลที่ส่งล่าสุดยังไม่ได้รับคำตอบ", message: UNANSWERED_TEXT, confirmLabel, tone: "danger" });

  useEffect(() => {
    let cancelled = false;
    // DEMO CHANGE: the real eslint-disable comment for react-hooks/set-state-in-effect is left out (rule not in this repo's config). Reload the menu for the chosen channel.
    setMenu({ status: "loading" });
    fetchPosMenu(channelCode).then((result) => {
      if (cancelled) return;
      if (result.ok) setMenu({ status: "ready", code: channelCode, catalog: result.value.catalog });
      else setMenu({ status: "error", message: describePosFailure(result) });
    });
    return () => {
      cancelled = true;
    };
  }, [channelCode, menuAttempt]);

  // Put a parked cart back once its channel's menu is here: lines are rebuilt from the current
  // menu (what can no longer be sold is left out), then the parked copy is removed.
  const restore = ticket.restore;
  useEffect(() => {
    if (!restore || locked) return;
    if (!channels.some((c) => c.code === restore.channel_code)) {
      // The bill's channel was closed meanwhile: leave it parked (with its own key) and say so.
      setTicket((t) => (t.restore?.id === restore.id ? { ...t, restore: null, orderKey: null, unanswered: false, queueCheck: null } : t));
      // DEMO CHANGE: eslint-disable comment left out (see above). The parked bill cannot be put back.
      setNotice({ tone: "error", text: "เปิดบิลที่พักไว้ไม่ได้ ช่องทางขายของบิลนี้ปิดแล้ว บิลยังอยู่ในบิลที่เปิดอยู่" });
      return;
    }
    if (menu.status !== "ready" || menu.code !== restore.channel_code) return;
    const { lines: restored, dropped } = restoreParkedLines(menu.catalog, restore.lines);
    // Items tapped while the menu was loading are kept and merged after the parked ones.
    setTicket((t) => ({ ...t, lines: t.lines.reduce(addLine, restored), service: restore.service_mode, restore: null }));
    removeParkedCart(deviceStorage(), restore.id);
    setNotice(
      dropped > 0
        ? { tone: "error", text: `เปิดบิลที่พักไว้แล้ว ${dropped} รายการไม่มีขายแล้วหรือตัวเลือกเปลี่ยน จึงไม่ได้ใส่กลับ` }
        : { tone: "info", text: "เปิดบิลที่พักไว้แล้ว ราคาคิดตามเมนูปัจจุบัน" },
    );
  }, [restore, locked, menu, channels, setTicket]);

  async function switchChannel(code: string) {
    if (code === channelCode) return;
    if (locked) return setNotice({ tone: "error", text: LOCKED_TEXT });
    if (lines.length > 0 && !(await confirm({ title: "เปลี่ยนช่องทางขาย", message: "ราคาแต่ละช่องทางไม่เหมือนกัน ตะกร้าปัจจุบันจะถูกล้าง", confirmLabel: "เปลี่ยนช่องทาง", tone: "danger" }))) return;
    if (!(await confirmUnanswered("เปลี่ยนช่องทาง"))) return;
    setCategory("ALL");
    setTicket((t) => startNewBill(t, { channelCode: code }) ?? t);
  }

  function tapProduct(product: PublicProduct) {
    if (!product.is_orderable) return;
    if (locked) return setNotice({ tone: "error", text: LOCKED_TEXT });
    if (needsOptions(product)) setPickProduct(product);
    else setLines((l) => addLine(l, buildLine(product, {}, "", 1)));
  }

  function park() {
    if (!channel) return;
    if (locked) return setNotice({ tone: "error", text: LOCKED_TEXT });
    // An unanswered send's key goes with the parked bill (with who sent it and when), so the
    // same staff member sending it again within 23 hours cannot save twice.
    const now = new Date();
    const pending = parkedSend(ticket, staffId, now);
    const result = parkCart(deviceStorage(), { id: crypto.randomUUID(), now, channelCode: channel.code, channelName: channel.name, serviceMode: ticket.service, lines, pending });
    if (!result.ok) {
      setNotice({
        tone: "error",
        text:
          result.reason === "FULL"
            ? "พักบิลได้ไม่เกิน 20 บิลต่อเครื่อง ลบหรือเปิดบิลที่พักไว้ก่อน"
            : result.reason === "EMPTY"
              ? "ตะกร้าว่าง ไม่มีรายการให้พัก"
              : "พักบิลไม่ได้ เครื่องนี้เก็บข้อมูลไม่ได้ (อาจเปิดโหมดส่วนตัวอยู่)",
      });
      return;
    }
    setTicket((t) => ticketAfterPark(t) ?? t);
    setCartOpen(false);
    setNotice({
      tone: "info",
      text: pending
        ? "พักบิลไว้ในเครื่องนี้แล้ว บิลนี้ส่งแล้วไม่ได้รับคำตอบ ดูในคิวออเดอร์ก่อนส่งใหม่ (ระบบกันบันทึกซ้ำให้เฉพาะคุณที่ส่งบิลนี้ ภายใน 23 ชั่วโมง)"
        : "พักบิลไว้ในเครื่องนี้แล้ว",
      toBills: true,
    });
  }

  async function clearBill() {
    if (locked) return setNotice({ tone: "error", text: LOCKED_TEXT });
    if (!(await confirmUnanswered("ล้างบิล"))) return;
    setTicket((t) => startNewBill(t) ?? t);
  }

  // Everything here writes to the ticket in the shell (not to this screen's state), so the
  // result still lands, and the pop-up still shows, if staff left the sale screen meanwhile.
  async function onPlaced(result: PosPlaced, sentKey: string) {
    setCheckoutOpen(false);
    setCartOpen(false);
    setTicket((t) => ticketAfterPlaced(t, sentKey, result));
    onSessionChanged();
    const id = result.order.order_id;
    const detail = await fetchPosOrder(id);
    setTicket((t) =>
      t.placed?.result.order.order_id === id
        ? { ...t, placed: { ...t.placed, detail: detail.ok ? detail.value.order : null, printError: detail.ok ? null : describePosFailure(detail) } }
        : t,
    );
  }
  const closePlaced = () => setTicket((t) => ({ ...t, placed: null }));

  const catalog = menu.status === "ready" ? menu.catalog : null;
  const products = (catalog?.products ?? []).filter((p) => category === "ALL" || p.category_id === category);
  const subtotal = estimateSubtotal(lines);
  const cart = (onCheckout: () => void) => (
    <PosCartPanel
      lines={lines}
      disabled={!shift || !channel}
      locked={locked}
      service={ticket.service}
      onService={(service) => setTicket((t) => (ticketLocked(t) ? t : { ...t, service }))}
      onQuantity={(k, q) => setLines((l) => setLineQuantity(l, k, q))}
      onClear={() => void clearBill()}
      onPark={park}
      onCheckout={() => (ticket.queueCheck ? setNotice({ tone: "error", text: QUEUE_CHECK_BLOCK }) : onCheckout())}
    />
  );

  return (
    <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[1fr_24rem] lg:grid-rows-[minmax(0,1fr)]">
      {dialog}
      <section aria-label="หน้าขาย" className="flex min-w-0 flex-col lg:min-h-0">
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border-subtle bg-white px-3 py-2 sm:px-6">
          {channels.length > 1 ? (
            <div role="group" aria-label="ช่องทางขาย" className="scroll-chips flex w-full min-w-0 basis-full items-center gap-1 overflow-x-auto sm:w-auto sm:flex-1 sm:basis-auto">
              <span className="shrink-0 pr-1 text-base text-muted-foreground">ช่องทางขาย</span>
              {channels.map((c) => (
                <button key={c.code} type="button" aria-pressed={channel?.code === c.code} onClick={() => void switchChannel(c.code)} className={`min-h-[52px] shrink-0 rounded-xl border-2 px-5 text-base cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${channel?.code === c.code ? "border-brand bg-brand-soft font-semibold text-brand" : "border-transparent bg-surface-muted hover:bg-border-subtle"}`}>
                  {c.name}
                </button>
              ))}
            </div>
          ) : null}
          <button type="button" onClick={onOpenShift} className={`${secondaryButton} ml-auto min-h-[52px]`}>
            <span className={shift ? "text-brand" : "text-danger-strong"}>{shift ? `● รอบการขาย #${shift.shift_number} เปิดอยู่` : "○ ยังไม่เปิดรอบการขาย"}</span>
          </button>
        </div>

        {!shift ? (
          <div className="mx-3 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-warning-soft px-4 py-3 text-warning sm:mx-6">
            <p className="text-base font-semibold">ยังไม่ได้เปิดรอบการขาย — เปิดรอบการขายก่อนจึงจะบันทึกออเดอร์ได้</p>
            <button type="button" onClick={onOpenShift} className={primaryButton}>
              เปิดรอบการขาย
            </button>
          </div>
        ) : null}
        {ticket.queueCheck && !checkoutOpen && !locked ? (
          <div role="alert" className="mx-3 mt-3 space-y-2 rounded-xl bg-danger-soft px-4 py-3 text-base text-danger-strong sm:mx-6">
            <p>{QUEUE_CHECK_TEXT[ticket.queueCheck.reason]}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onOpenQueue} className={secondaryButton}>
                ดูคิวออเดอร์
              </button>
              {lines.length > 0 ? (
                <>
                  <button type="button" onClick={() => setTicket((t) => startNewBill(forgetUnansweredSend(t)) ?? t)} className={secondaryButton}>
                    พบในคิวแล้ว ล้างบิลนี้
                  </button>
                  <button type="button" onClick={() => setTicket(forgetUnansweredSend)} className={secondaryButton}>
                    ไม่พบในคิว ส่งบิลนี้ได้
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setTicket(forgetUnansweredSend)} className={secondaryButton}>
                  ดูคิวแล้ว เริ่มบิลใหม่
                </button>
              )}
            </div>
          </div>
        ) : ticket.unanswered && !checkoutOpen && !locked ? (
          <div role="alert" className="mx-3 mt-3 space-y-2 rounded-xl bg-danger-soft px-4 py-3 text-base text-danger-strong sm:mx-6">
            <p>{lines.length > 0 ? UNANSWERED_TEXT : "บิลที่ส่งล่าสุดไม่ได้รับคำตอบ ร้านอาจบันทึกไว้แล้ว ดูในคิวออเดอร์ก่อนคีย์บิลใหม่"}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onOpenQueue} className={secondaryButton}>
                ดูคิวออเดอร์
              </button>
              {lines.length > 0 ? (
                <>
                  <button type="button" onClick={() => setCheckoutOpen(true)} className={secondaryButton}>
                    ลองส่งอีกครั้ง
                  </button>
                  <button type="button" onClick={() => setTicket((t) => startNewBill(forgetUnansweredSend(t)) ?? t)} className={secondaryButton}>
                    พบในคิวแล้ว ล้างบิลนี้
                  </button>
                  <button type="button" onClick={() => setTicket(forgetUnansweredSend)} className={secondaryButton}>
                    ไม่พบในคิว ส่งเป็นบิลใหม่
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setTicket(forgetUnansweredSend)} className={secondaryButton}>
                  ดูคิวแล้ว เริ่มบิลใหม่
                </button>
              )}
            </div>
          </div>
        ) : ticket.sendError && !checkoutOpen ? (
          <div role="alert" className="mx-3 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-danger-soft px-4 py-3 text-base text-danger-strong sm:mx-6">
            <span>บิลนี้ยังส่งไม่สำเร็จ: {ticket.sendError}</span>
            <button type="button" onClick={() => setCheckoutOpen(true)} className={secondaryButton}>
              ลองส่งอีกครั้ง
            </button>
          </div>
        ) : locked && !checkoutOpen ? (
          <div role="status" className="mx-3 mt-3 rounded-xl bg-info-soft px-4 py-3 text-base text-info sm:mx-6">
            กำลังส่งบิลนี้ รอสักครู่
          </div>
        ) : null}
        {notice ? (
          <div role="status" className={`mx-3 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-base sm:mx-6 ${notice.tone === "error" ? "bg-danger-soft text-danger-strong" : "bg-info-soft text-info"}`}>
            <span>{notice.text}</span>
            <div className="flex gap-2">
              {notice.toBills ? (
                <button type="button" onClick={onOpenBills} className={secondaryButton}>
                  ดูบิลที่เปิดอยู่
                </button>
              ) : null}
              <button type="button" onClick={() => setNotice(null)} className={secondaryButton}>
                ปิด
              </button>
            </div>
          </div>
        ) : null}

        {catalog ? (
          <div
            className="scroll-chips flex shrink-0 gap-2 overflow-x-auto px-3 py-2 pr-10 max-[359px]:[-webkit-mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] max-[359px]:[mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] min-[360px]:pr-3 sm:px-6"
            role="tablist"
            aria-label="หมวดเมนู"
          >
            <button type="button" role="tab" aria-selected={category === "ALL"} onClick={() => setCategory("ALL")} className={chip(category === "ALL")}>
              ทั้งหมด
            </button>
            {catalog.categories.map((c) => (
              <button key={c.id} type="button" role="tab" aria-selected={category === c.id} onClick={() => setCategory(c.id)} className={chip(category === c.id)}>
                {c.name}
              </button>
            ))}
          </div>
        ) : null}
        <div className="px-3 pb-44 sm:px-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pb-4">
          {menu.status === "loading" ? <p role="status" className="py-16 text-center text-base text-muted-foreground">กำลังโหลดเมนู…</p> : null}
          {menu.status === "error" ? (
            <div className="py-16 text-center">
              <p role="alert" className="mb-3 text-base text-danger-strong">
                {menu.message}
              </p>
              <button type="button" onClick={() => setMenuAttempt((n) => n + 1)} className={secondaryButton}>
                ลองใหม่
              </button>
            </div>
          ) : null}
          {catalog && products.length === 0 ? <p className="py-16 text-center text-base text-muted-foreground">ไม่มีเมนูที่ขายในช่องทางนี้</p> : null}
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {products.map((product) => (
              <li key={product.id}>
                <button
                  type="button"
                  disabled={!product.is_orderable}
                  onClick={() => tapProduct(product)}
                  className="flex w-full flex-col overflow-hidden rounded-2xl border border-border-subtle bg-white text-left cursor-pointer hover:border-brand-border active:bg-brand-faint disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span className={`relative block aspect-[4/3] w-full bg-linen ${product.is_orderable ? "" : "opacity-50"}`}>
                    <ProductImage src={menuImageUrl(product.image_path)} alt="" />
                  </span>
                  <span className="flex min-h-[88px] w-full flex-col justify-between gap-1 p-3">
                    <span className="text-lg font-semibold leading-snug">{product.name}</span>
                    {product.is_orderable ? (
                      <span className="text-base text-muted-foreground">{formatBaht(product.base_price_satang)}</span>
                    ) : (
                      <span className="self-start rounded-lg bg-surface-muted px-2.5 py-1 text-base font-semibold text-muted-foreground">ไม่พร้อมขาย</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <aside className="hidden min-h-0 border-l border-border-subtle bg-white lg:flex lg:flex-col">{cart(() => setCheckoutOpen(true))}</aside>

      {lines.length > 0 ? (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-30 border-t border-border-subtle bg-white p-3 lg:hidden">
          <button type="button" onClick={() => setCartOpen(true)} className={`${primaryButton} min-h-[60px] w-full text-lg`}>
            ตะกร้า {itemCount(lines)} รายการ · {formatBaht(subtotal)}
          </button>
        </div>
      ) : null}

      <AdminSheet open={cartOpen} title="ตะกร้า" onClose={() => setCartOpen(false)}>
        <div className="h-[70dvh]">
          {cart(() => {
            setCartOpen(false);
            setCheckoutOpen(true);
          })}
        </div>
      </AdminSheet>

      {pickProduct ? (
        <PosProductSheet
          key={pickProduct.id}
          product={pickProduct}
          onClose={() => setPickProduct(null)}
          onAdd={(line) => {
            setLines((l) => addLine(l, line));
            setPickProduct(null);
          }}
        />
      ) : null}

      {channel ? (
        <PosCheckoutSheet
          key={ticket.billId}
          open={checkoutOpen}
          channel={channel}
          role={session.role}
          lines={lines}
          service={ticket.service}
          orderKey={ticket.orderKey}
          onOrderKey={(orderKey) => setTicket((t) => ({ ...t, orderKey }))}
          sending={ticket.sending}
          onSending={(sending) => setTicket((t) => ({ ...t, sending, sendError: sending ? null : t.sendError }))}
          draft={ticket.checkoutDraft}
          onDraft={(checkoutDraft) => setTicket((t) => ({ ...t, checkoutDraft }))}
          sendError={ticket.sendError}
          unanswered={ticket.unanswered}
          onSendFailed={(message, failure, sentKey) => setTicket((t) => ticketAfterSendFailed(t, sentKey, failure, message))}
          onClose={() => setCheckoutOpen(false)}
          onPlaced={(p, sentKey) => void onPlaced(p, sentKey)}
        />
      ) : null}

      <AdminSheet open={placed !== null} title="บันทึกออเดอร์แล้ว" onClose={closePlaced}>
        {placed ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-muted-foreground">คิวที่</p>
            <p className="animate-pop text-7xl font-bold leading-none">{queueText(placed.order.queue_number)}</p>
            <p className="text-base text-muted-foreground">ออเดอร์ #{placed.order.order_number}</p>
            <p className="text-3xl font-bold">{formatBaht(placed.order.total_satang)}</p>
            {placed.method === "CASH" && placed.payNow ? (
              <p className="rounded-2xl bg-brand-faint px-4 py-3 text-2xl font-bold" aria-live="polite">
                เงินทอน {formatBaht(placed.order.change_satang)}
              </p>
            ) : null}
            <p className="text-base text-muted-foreground">
              {placed.payNow ? `ชำระแล้ว · ${PAYMENT_METHOD_LABEL[placed.method]}` : "ยังไม่ชำระ — กด 'รับเงินแล้ว' ที่บิลที่เปิดอยู่เมื่อลูกค้าจ่าย"}
              {placed.order.replayed ? " (ออเดอร์นี้บันทึกไว้แล้วก่อนหน้า)" : ""}
            </p>
            {printError ? (
              <p role="alert" className="text-base text-danger-strong">
                {printError}
              </p>
            ) : null}
            <div className="flex gap-2">
              <button type="button" disabled={!placedDetail} onClick={() => placedDetail && onPrint(placedDetail, "KOT")} className={`${secondaryButton} min-h-[56px] flex-1`}>
                พิมพ์ KOT
              </button>
              <button type="button" disabled={!placedDetail} onClick={() => placedDetail && onPrint(placedDetail, "RECEIPT")} className={`${secondaryButton} min-h-[56px] flex-1`}>
                พิมพ์ใบเสร็จ
              </button>
            </div>
            <button type="button" onClick={closePlaced} className={`${primaryButton} min-h-[60px] w-full text-lg`}>
              ออเดอร์ถัดไป
            </button>
          </div>
        ) : null}
      </AdminSheet>
    </div>
  );
}
