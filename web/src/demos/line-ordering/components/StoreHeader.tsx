"use client";

import React from "react";
import { ArrowLeftIcon, ShoppingBagIcon } from "@/demos/line-ordering/components/Icons";
import { SHOP_INFO } from "@/demos/line-ordering/data/sampleShop";
import { LanguageSwitch } from "@/demos/line-ordering/components/LanguageSwitch";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";
import type { AppView } from "@/demos/line-ordering/types/ordering";

interface StoreHeaderProps {
  currentView: AppView;
  pageTitle: string;
  cartItemCount: number;
  onBack?: () => void;
  onOpenCart: () => void;
  onGoStore: () => void;
  onOpenOrders: () => void;
  onOpenMember: () => void;
}

export function StoreHeader({
  currentView,
  pageTitle,
  cartItemCount,
  onBack,
  onOpenCart,
  onGoStore,
  onOpenOrders,
  onOpenMember,
}: StoreHeaderProps) {
  const isStore = currentView === "store";
  const { tr } = useLanguage();

  return (
    <header className="sticky top-0 z-30 h-14 bg-background/92 backdrop-blur-md border-b border-border-subtle">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 min-w-0">
          {!isStore && onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label={tr("ย้อนกลับ", "Back")}
              className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-foreground hover:bg-divider active:scale-[0.97] transition-colors cursor-pointer"
            >
              <ArrowLeftIcon className="w-5 h-5" />
            </button>
          ) : null}

          {isStore ? (
            <button
              type="button"
              onClick={onGoStore}
              className="min-h-[44px] flex items-center gap-2 text-left font-display text-base sm:text-lg font-bold tracking-tight text-foreground truncate max-w-[14rem] sm:max-w-none cursor-pointer"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/demos/line-ordering/logo.svg" alt="" width={32} height={32} className="w-8 h-8 rounded-full shrink-0" />
              <span className="truncate">{SHOP_INFO.name}</span>
            </button>
          ) : (
            <h1 className="font-display text-base sm:text-lg font-semibold text-foreground truncate">
              {pageTitle}
            </h1>
          )}
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
          <button
            type="button"
            onClick={onGoStore}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
              currentView === "store"
                ? "text-brand underline underline-offset-4"
                : "hover:text-foreground"
            }`}
          >
            {tr("เมนูเครื่องดื่ม", "Drinks menu")}
          </button>
          <button
            type="button"
            onClick={onOpenCart}
            className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
              currentView === "cart"
                ? "text-brand underline underline-offset-4"
                : "hover:text-foreground"
            }`}
          >
            {tr("ตะกร้าสินค้า", "Cart")}
          </button>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <LanguageSwitch />
          {currentView === "store" || currentView === "cart" ? (
            <button
              type="button"
              onClick={onOpenOrders}
              className="hidden md:block min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-border-strong bg-white hover:bg-surface-muted text-foreground text-sm font-medium whitespace-nowrap cursor-pointer"
            >
              <span className="sm:hidden">{tr("ออเดอร์", "Orders")}</span>
              <span className="hidden sm:inline">{tr("ออเดอร์ของฉัน", "My orders")}</span>
            </button>
          ) : null}
          {currentView === "store" || currentView === "cart" ? (
            <button
              type="button"
              onClick={onOpenMember}
              className="hidden md:block min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-border-strong bg-white hover:bg-surface-muted text-foreground text-sm font-medium whitespace-nowrap cursor-pointer"
            >
              {tr("สมาชิก", "Member")}
            </button>
          ) : null}
          {currentView !== "payment" && currentView !== "orders" && currentView !== "member" ? (
            <button
              type="button"
              onClick={onOpenCart}
              aria-label={tr(`เปิดตะกร้าสินค้า (${cartItemCount} รายการ)`, `Open cart (${cartItemCount} items)`)}
              className={`min-h-[44px] px-3.5 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-medium items-center gap-2 transition-colors active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${isStore ? "hidden md:flex" : "flex"}`}
            >
              <ShoppingBagIcon className="w-4 h-4" />
              <span>{tr("ตะกร้า", "Cart")}</span>
              <span className="tabular-nums text-sm bg-white/15 px-1.5 py-0.5 rounded-md">
                {cartItemCount}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onGoStore}
              className="min-h-[44px] px-3.5 rounded-xl border border-border-strong bg-white hover:bg-surface-muted text-foreground text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {tr("หน้าร้าน", "Shop")}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
