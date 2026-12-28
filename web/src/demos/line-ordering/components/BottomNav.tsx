"use client";

import React from "react";
import { ShoppingBagIcon } from "@/demos/line-ordering/components/Icons";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";
import type { AppView } from "@/demos/line-ordering/types/ordering";

interface BottomNavProps {
  currentView: AppView;
  cartItemCount: number;
  onGoStore: () => void;
  onOpenCart: () => void;
  onOpenOrders: () => void;
  onOpenMember: () => void;
}

function CupIcon({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 7h12l-1.4 12.2a2 2 0 0 1-2 1.8H9.4a2 2 0 0 1-2-1.8L6 7z" />
      <path d="M5 7h14M13 3l-1 4" />
    </svg>
  );
}

function ReceiptIcon({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" />
      <path d="M9 8h6M9 12h6" />
    </svg>
  );
}

function UserIcon({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
    </svg>
  );
}

/** Mobile bottom navigation (menu, cart, orders, member). Hidden from md up, where the header has the links. */
export function BottomNav({ currentView, cartItemCount, onGoStore, onOpenCart, onOpenOrders, onOpenMember }: BottomNavProps) {
  const { tr } = useLanguage();
  const items = [
    { view: "store", label: tr("เมนู", "Menu"), icon: <CupIcon />, onClick: onGoStore },
    { view: "cart", label: tr("ตะกร้า", "Cart"), icon: <ShoppingBagIcon className="w-6 h-6" />, onClick: onOpenCart, badge: cartItemCount },
    { view: "orders", label: tr("ออเดอร์", "Orders"), icon: <ReceiptIcon />, onClick: onOpenOrders },
    { view: "member", label: tr("สมาชิก", "Member"), icon: <UserIcon />, onClick: onOpenMember },
  ] as const;

  return (
    <>
    {currentView === "store" && cartItemCount > 0 ? (
      <div className="md:hidden fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 px-4 pb-2 pointer-events-none">
        <button
          type="button"
          onClick={onOpenCart}
          className="pointer-events-auto mx-auto flex w-full max-w-md min-h-[48px] items-center justify-between gap-3 rounded-full bg-brand px-5 text-white shadow-lg cursor-pointer active:scale-[0.99] animate-sheet-up"
        >
          <span key={cartItemCount} className="animate-cart-bump text-sm font-semibold tabular-nums">
            {tr(`ตะกร้า (${cartItemCount})`, `Cart (${cartItemCount})`)}
          </span>
          <span className="text-sm font-semibold">{tr("ดูตะกร้า", "View cart")} →</span>
        </button>
      </div>
    ) : null}
    <nav
      aria-label={tr("เมนูหลัก", "Main navigation")}
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-background/95 backdrop-blur-md border-t border-border-subtle pb-[calc(env(safe-area-inset-bottom)+0.5rem)]"
    >
      <ul className="grid grid-cols-4">
        {items.map((item) => {
          const active = currentView === item.view;
          const badge = "badge" in item ? item.badge : 0;
          return (
            <li key={item.view}>
              <button
                type="button"
                onClick={item.onClick}
                aria-current={active ? "page" : undefined}
                aria-label={
                  badge > 0 ? tr(`${item.label} (${badge} รายการ)`, `${item.label} (${badge} items)`) : item.label
                }
                className={`relative w-full min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[13px] font-medium cursor-pointer ${
                  active ? "text-brand" : "text-muted-foreground"
                }`}
              >
                <span className="relative">
                  {item.icon}
                  {badge > 0 ? (
                    <span key={badge} className="animate-cart-bump absolute -top-1.5 -right-2.5 min-w-[20px] h-[20px] px-1 rounded-full bg-brand text-white text-xs leading-[20px] tabular-nums text-center">
                      {badge}
                    </span>
                  ) : null}
                </span>
                {active ? <span aria-hidden="true" className="absolute top-0 h-0.5 w-8 rounded-full bg-matcha" /> : null}
                <span>{item.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
    </>
  );
}
