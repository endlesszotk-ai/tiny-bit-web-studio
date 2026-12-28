"use client";

import React from "react";
import {
  MinusIcon,
  PlusIcon,
  ShoppingBagIcon,
  TrashIcon,
} from "@/demos/line-ordering/components/Icons";
import { ProductImage } from "@/demos/line-ordering/components/ProductImage";
import { describeCartIssue } from "@/demos/line-ordering/lib/catalog/client";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";
import { displayName } from "@/demos/line-ordering/lib/i18n/language";
import {
  calculateTotalQuantity,
  formatBaht,
  formatBahtDelta,
} from "@/demos/line-ordering/lib/format";
import {
  MAX_CART_ITEM_QUANTITY,
  MIN_CART_ITEM_QUANTITY,
} from "@/demos/line-ordering/lib/orderingLogic";
import type { CartItem, ServerCartPricing } from "@/demos/line-ordering/types/ordering";

interface CartViewProps {
  items: CartItem[];
  /** Server-validated amounts; the cart never shows browser-computed totals. */
  pricing: ServerCartPricing;
  /** Last confirmed prices, shown faded while new ones are being checked (never used to allow checkout). */
  stalePricing?: ServerCartPricing | null;
  onRetryPricing: () => void;
  /** Set when the store cannot accept orders now (closed/paused/unknown). */
  checkoutBlock: { title: string; detail: string | null; onRetry?: () => void } | null;
  onUpdateQuantity: (itemId: string, nextQuantity: number) => void;
  onRemoveItem: (itemId: string) => void;
  onEditItem: (item: CartItem) => void;
  onContinueShopping: () => void;
  onProceedToCheckout: () => void;
}

const SWIPE_REMOVE_PX = 90;

/** Swipe a cart line left to remove it; the Undo bar (5 s) stays the safety net. */
function SwipeToRemove({
  onRemove,
  children,
  className,
}: {
  onRemove: () => void;
  children: React.ReactNode;
  className: string;
}) {
  const [dx, setDx] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);
  const start = React.useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null);
  return (
    <li
      className={className}
      style={{
        touchAction: "pan-y",
        transform: dx ? `translateX(${dx}px)` : undefined,
        transition: dragging ? "none" : "transform 150ms ease-out",
      }}
      onTouchStart={(e) => {
        const t = e.touches[0];
        start.current = { x: t.clientX, y: t.clientY, horizontal: null };
        setDragging(true);
      }}
      onTouchMove={(e) => {
        const s = start.current;
        if (!s) return;
        const t = e.touches[0];
        const moveX = t.clientX - s.x;
        const moveY = t.clientY - s.y;
        if (s.horizontal === null && (Math.abs(moveX) > 8 || Math.abs(moveY) > 8)) {
          s.horizontal = Math.abs(moveX) > Math.abs(moveY);
        }
        if (s.horizontal) setDx(Math.min(0, moveX));
      }}
      onTouchEnd={() => {
        const shouldRemove = dx <= -SWIPE_REMOVE_PX;
        start.current = null;
        setDragging(false);
        setDx(0);
        if (shouldRemove) onRemove();
      }}
      onTouchCancel={() => {
        start.current = null;
        setDragging(false);
        setDx(0);
      }}
    >
      {children}
    </li>
  );
}

export function CartView({
  items,
  pricing,
  stalePricing = null,
  onRetryPricing,
  checkoutBlock,
  onUpdateQuantity,
  onRemoveItem,
  onEditItem,
  onContinueShopping,
  onProceedToCheckout,
}: CartViewProps) {
  const { tr, lang } = useLanguage();
  const totalQty = calculateTotalQuantity(items);
  const isPriced = pricing.status === "ok";
  const canCheckout = isPriced && checkoutBlock === null;
  // While new prices are being checked, keep showing the last confirmed ones (faded)
  // instead of "—"; checkout stays blocked until the server confirms (isPriced).
  const refreshing = pricing.status === "loading" && stalePricing?.status === "ok";
  const shown = refreshing && stalePricing ? stalePricing : pricing;
  const staleClass = refreshing ? " opacity-50 transition-opacity" : "";
  const subtotalLabel =
    shown.status === "ok" ? formatBaht(shown.itemSubtotalSatang) : "—";

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto w-full px-4 sm:px-6 py-12 sm:py-16">
        <div className="bg-white rounded-2xl border border-border-subtle p-8 sm:p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-surface-muted text-muted-foreground flex items-center justify-center mx-auto mb-4">
            <ShoppingBagIcon className="w-7 h-7" />
          </div>
          <h2 className="font-display text-xl font-semibold text-foreground mb-2">
            {tr("ตะกร้าของคุณยังว่างอยู่", "Your cart is empty")}
          </h2>
          <p className="text-sm sm:text-base text-muted-foreground max-w-sm mx-auto mb-6 leading-relaxed">
            {tr(
              "เลือกเครื่องดื่มมัทฉะหรือชาเขียวแก้วโปรดจากเมนูหน้าร้าน และปรับแต่งความหวานหรือท็อปปิ้งได้ตามใจชอบ",
              "Pick your favourite matcha or green tea from the menu and customise the sweetness or toppings.",
            )}
          </p>
          <button
            type="button"
            onClick={onContinueShopping}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm sm:text-base font-medium transition-colors cursor-pointer"
          >
            {tr("เลือกดูเมนูเครื่องดื่ม", "Browse the drinks menu")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-8 pb-32 lg:pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left: Cart Items */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-border-subtle pb-3">
            <h2 className="font-display text-lg sm:text-xl font-semibold text-foreground">
              {tr(`รายการในตะกร้า (${totalQty} แก้ว)`, `Items in your cart (${totalQty} ${totalQty === 1 ? "drink" : "drinks"})`)}
            </h2>
            <button
              type="button"
              onClick={onContinueShopping}
              className="min-h-[44px] px-3 text-sm font-medium text-brand hover:underline underline-offset-4 cursor-pointer"
            >
              {tr("+ สั่งเมนูเพิ่ม", "+ Add more")}
            </button>
          </div>

          <ul className="space-y-3">
            {items.map((item) => (
              <SwipeToRemove
                key={item.id}
                onRemove={() => onRemoveItem(item.id)}
                className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 flex gap-3.5 sm:gap-4"
              >
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-surface-muted shrink-0">
                  <ProductImage
                    src={item.productImageUrl}
                    alt={displayName(item.productName, item.productNameEn)}
                    fallbackGradient={item.fallbackGradient}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-base sm:text-lg font-semibold text-foreground">
                        {displayName(item.productName, item.productNameEn)}
                      </h3>
                      {item.note ? (
                        <p className="mt-1 text-sm text-body-foreground break-words">
                          {tr("หมายเหตุ", "Note")}: {item.note}
                        </p>
                      ) : null}
                      {item.selectedOptions.length > 0 ? (
                        <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                          {item.selectedOptions.map((opt) => (
                            <li
                              key={`${opt.groupId}-${opt.valueId}`}
                              className="flex items-center gap-1.5"
                            >
                              <span>
                                {displayName(opt.groupName, opt.groupNameEn)}: {displayName(opt.label, opt.labelEn)}
                              </span>
                              {opt.priceDeltaSatang > 0 ? (
                                <span className="tabular-nums text-subtle-foreground">
                                  ({formatBahtDelta(opt.priceDeltaSatang)})
                                </span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      {pricing.status === "invalid" &&
                      pricing.issuesByItemId[item.id] ? (
                        <ul
                          role="alert"
                          className="mt-1.5 space-y-0.5 text-sm font-medium text-danger-strong"
                        >
                          {pricing.issuesByItemId[item.id].map((code) => (
                            <li key={code}>{describeCartIssue(code, lang)}</li>
                          ))}
                        </ul>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => onEditItem(item)}
                        className="mt-1.5 inline-flex items-center min-h-[36px] text-sm font-medium text-brand hover:underline underline-offset-4 cursor-pointer"
                      >
                        {tr("แก้ไขตัวเลือก", "Edit options")}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={tr(`ลบ ${displayName(item.productName, item.productNameEn)} ออกจากตะกร้า`, `Remove ${displayName(item.productName, item.productNameEn)} from cart`)}
                      className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-subtle-foreground hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-surface-muted">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQuantity(item.id, item.quantity - 1)
                        }
                        disabled={item.quantity <= MIN_CART_ITEM_QUANTITY}
                        aria-label={tr(`ลดจำนวน ${displayName(item.productName, item.productNameEn)}`, `Decrease quantity of ${displayName(item.productName, item.productNameEn)}`)}
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-border-strong bg-white hover:bg-surface-muted disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-foreground transition-colors cursor-pointer"
                      >
                        <MinusIcon className="w-4 h-4" />
                      </button>
                      <span className="w-8 text-center font-display text-sm sm:text-base font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQuantity(item.id, item.quantity + 1)
                        }
                        disabled={item.quantity >= MAX_CART_ITEM_QUANTITY}
                        aria-label={
                          item.quantity >= MAX_CART_ITEM_QUANTITY
                            ? tr(`${displayName(item.productName, item.productNameEn)} ถึงจำนวนสูงสุด ${MAX_CART_ITEM_QUANTITY} แก้ว`, `${displayName(item.productName, item.productNameEn)} is at the maximum of ${MAX_CART_ITEM_QUANTITY}`)
                            : tr(`เพิ่มจำนวน ${displayName(item.productName, item.productNameEn)}`, `Increase quantity of ${displayName(item.productName, item.productNameEn)}`)
                        }
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-border-strong bg-white hover:bg-surface-muted disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-foreground transition-colors cursor-pointer"
                      >
                        <PlusIcon className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="text-right">
                      <p className={`font-display text-base sm:text-lg font-semibold text-foreground tabular-nums${staleClass}`}>
                        {shown.status === "ok" &&
                        shown.lineTotalsByItemId[item.id] !== undefined
                          ? formatBaht(shown.lineTotalsByItemId[item.id])
                          : "—"}
                      </p>
                      {item.quantity > 1 &&
                      shown.status === "ok" &&
                      shown.unitPricesByItemId[item.id] !== undefined ? (
                        <p className={`text-sm text-subtle-foreground tabular-nums${staleClass}`}>
                          {formatBaht(shown.unitPricesByItemId[item.id])} / {tr("แก้ว", "drink")}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              </SwipeToRemove>
            ))}
          </ul>
        </div>

        {/* Right: Subtotal Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 bg-white rounded-2xl border border-border-subtle p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-foreground">
            {tr("สรุปยอด", "Summary")}
          </h2>

          <div className="space-y-2.5 text-sm border-b border-divider pb-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">
                {tr(`ยอดรวมค่าเครื่องดื่ม (${totalQty} แก้ว)`, `Drinks subtotal (${totalQty})`)}
              </span>
              <span className={`font-semibold text-foreground tabular-nums${staleClass}`}>
                {subtotalLabel}
              </span>
            </div>
            <div className="flex items-start justify-between gap-4 text-sm text-muted-foreground">
              <span>{tr("ค่าจัดส่งลูกค้า", "Delivery fee")}</span>
              <span className="text-right text-subtle-foreground">
                {tr("คำนวณตามหมุดที่อยู่จัดส่งในหน้าถัดไป", "Calculated from your delivery pin on the next page")}
              </span>
            </div>
          </div>

          <div aria-live="polite" className="text-sm">
            {pricing.status === "loading" ? (
              <p className="text-muted-foreground">{tr("กำลังอัปเดตราคา…", "Updating prices…")}</p>
            ) : null}
            {pricing.status === "invalid" ? (
              <p role="alert" className="font-medium text-danger-strong">
                {tr("มีบางรายการที่ต้องแก้ไขก่อนดำเนินการต่อ", "Some items need to be fixed before you continue")}
              </p>
            ) : null}
            {pricing.status === "error" ? (
              <div role="alert" className="space-y-2">
                <p className="font-medium text-danger-strong">
                  {tr("ตรวจสอบราคาไม่สำเร็จ กรุณาลองใหม่อีกครั้ง", "Prices could not be checked. Please try again.")}
                </p>
                <button
                  type="button"
                  onClick={onRetryPricing}
                  className="min-h-[44px] px-4 rounded-xl border border-border-strong bg-white hover:bg-surface-muted text-sm font-medium text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  {tr("ลองตรวจสอบราคาอีกครั้ง", "Check prices again")}
                </button>
              </div>
            ) : null}
          </div>

          {checkoutBlock ? (
            <div role="alert" className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning space-y-1">
              <p className="font-semibold">{checkoutBlock.title}</p>
              {checkoutBlock.detail ? <p>{checkoutBlock.detail}</p> : null}
              {checkoutBlock.onRetry ? (
                <button
                  type="button"
                  onClick={checkoutBlock.onRetry}
                  className="mt-1 min-h-[44px] px-4 rounded-xl border border-border-strong bg-white text-sm font-medium text-foreground cursor-pointer"
                >
                  {tr("ตรวจสอบสถานะร้านอีกครั้ง", "Check the shop status again")}
                </button>
              ) : null}
            </div>
          ) : null}

          <p className="text-sm text-muted-foreground leading-relaxed">
            {tr(
              "จัดส่งฟรีโดยร้านเมื่อระยะทางถนนไม่เกิน 2 กม. หากเกินระยะทางจะแสดงค่าจัดส่งลูกค้าก่อนยืนยันคำสั่งซื้อ",
              "Free delivery by the shop when the road distance is 2 km or less. Beyond that, the delivery fee is shown before you confirm your order.",
            )}
          </p>

          <button
            type="button"
            onClick={onProceedToCheckout}
            disabled={!canCheckout}
            className="hidden lg:flex w-full min-h-[48px] px-6 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed text-white text-base font-semibold items-center justify-between transition-colors active:scale-[0.99] cursor-pointer"
          >
            <span>{tr("ไปหน้าข้อมูลจัดส่ง", "Continue to delivery details")}</span>
            <span className="tabular-nums">{subtotalLabel}</span>
          </button>
        </aside>
      </div>

      {/* Mobile Sticky Bottom CTA */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-background/95 backdrop-blur-md border-t border-border-subtle px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom)+0.5rem)]">
        <div className="max-w-5xl mx-auto">
          <button
            type="button"
            onClick={onProceedToCheckout}
            disabled={!canCheckout}
            className="w-full min-h-[48px] px-5 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm sm:text-base font-semibold flex items-center justify-between transition-colors active:scale-[0.99] cursor-pointer"
          >
            <span>{tr("ไปหน้าข้อมูลจัดส่ง", "Continue to delivery details")}</span>
            <span className="tabular-nums">{subtotalLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
