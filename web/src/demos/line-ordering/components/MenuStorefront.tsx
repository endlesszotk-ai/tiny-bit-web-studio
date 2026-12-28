"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircleIcon,
  CloseIcon,
  PlusIcon,
  SearchIcon,
} from "@/demos/line-ordering/components/Icons";
import { ProductImage } from "@/demos/line-ordering/components/ProductImage";
import { filterStorefrontProducts } from "@/demos/line-ordering/lib/catalog/filter";
import { formatBaht } from "@/demos/line-ordering/lib/format";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";
import { displayName } from "@/demos/line-ordering/lib/i18n/language";
import { resolveBanner } from "@/demos/line-ordering/lib/storefront-banner/resolve";
import type { PublicBanner } from "@/demos/line-ordering/lib/storefront-banner/types";
import { availabilityBadgeLabel, formatTodayHours } from "@/demos/line-ordering/lib/store-hours/format";
import type { StoreAvailabilityStatus, TodayHours } from "@/demos/line-ordering/lib/store-hours/types";
import type { Category, Product, ShopInfo } from "@/demos/line-ordering/types/ordering";

interface MenuStorefrontProps {
  shop: ShopInfo;
  categories: Category[];
  products: Product[];
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  /** Live shop status for the badge on the shop box; no badge while unknown. */
  availabilityStatus?: StoreAvailabilityStatus | null;
  /** Today's opening window shown under the badge; hidden when missing (closed all day or unknown). */
  todayHours?: TodayHours | null;
  /** The shop's own banner texts and picture; built-in banner when missing. */
  banner?: PublicBanner | null;
  onSelectProduct: (product: Product) => void;
  /** Adds one cup with no options; only offered for products without required options. */
  onQuickAdd: (product: Product) => void;
}

/** The search box shows only when the menu is long enough to need it. */
const SEARCH_MIN_PRODUCTS = 12;

const BADGE_STYLE: Record<StoreAvailabilityStatus, { box: string; dot: string }> = {
  OPEN: { box: "border-sage bg-white text-sage-strong", dot: "bg-success-vivid" },
  CLOSED: { box: "border-danger-line bg-danger-soft text-danger-strong", dot: "bg-danger-vivid" },
  PAUSED: { box: "border-warning-line bg-warning-soft text-warning", dot: "bg-warning-vivid" },
};

export function getEffectiveSelectedCategoryId(
  categories: Category[],
  selectedCategoryId: string
): string {
  return categories.some((category) => category.id === selectedCategoryId)
    ? selectedCategoryId
    : "all";
}

export function MenuStorefront({
  shop,
  categories,
  products,
  isLoading = false,
  errorMessage = null,
  onRetry,
  availabilityStatus = null,
  todayHours = null,
  banner = null,
  onSelectProduct,
  onQuickAdd,
}: MenuStorefrontProps) {
  const { tr, lang } = useLanguage();
  const bannerText = resolveBanner(shop, banner, lang);
  const categoryIdsKey = categories.map((category) => category.id).join("\u0000");
  const [categorySelection, setCategorySelection] = useState({
    categoryIdsKey,
    categoryId: "all",
  });
  const [searchQuery, setSearchQuery] = useState<string>("");
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const effectiveSelectedCategoryId = getEffectiveSelectedCategoryId(
    categories,
    categorySelection.categoryId
  );

  if (categorySelection.categoryIdsKey !== categoryIdsKey) {
    setCategorySelection({
      categoryIdsKey,
      categoryId: effectiveSelectedCategoryId,
    });
  }

  const showSearch = products.length > SEARCH_MIN_PRODUCTS;

  const filteredProducts = filterStorefrontProducts({
    products,
    categoryId: effectiveSelectedCategoryId,
    searchQuery,
  });

  const activeCategory = categories.find(
    (category) => category.id === effectiveSelectedCategoryId
  );

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) {
    if (categories.length === 0) return;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % categories.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + categories.length) % categories.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = categories.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const targetCategory = categories[nextIndex];
      setCategorySelection({ categoryIdsKey, categoryId: targetCategory.id });
      tabRefs.current[targetCategory.id]?.focus();
    }
  }

  return (
    <div
      className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-4 sm:py-8 pb-12"
    >
      {/* Hero Banner: Shop Identity */}
      <section className="relative overflow-hidden rounded-2xl border border-beige border-t-4 border-t-matcha bg-linen text-foreground mb-4 sm:mb-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative z-10 p-4 sm:p-8 lg:p-10 lg:col-span-7 flex flex-col justify-between">
            {availabilityStatus ? (
              <div className="mb-2 flex flex-col items-start gap-1 sm:absolute sm:top-5 sm:right-5 sm:mb-0 sm:items-end">
                <span
                  role="status"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${BADGE_STYLE[availabilityStatus].box}`}
                >
                  <span aria-hidden="true" className={`h-2 w-2 rounded-full ${BADGE_STYLE[availabilityStatus].dot}`} />
                  {availabilityBadgeLabel(availabilityStatus, lang)}
                </span>
                {todayHours ? (
                  <p className="text-sm leading-snug text-muted-foreground sm:text-right">
                    {formatTodayHours(todayHours, lang).label}
                    <br className="hidden sm:inline" />{" "}
                    <span className="whitespace-nowrap">({formatTodayHours(todayHours, lang).range})</span>
                  </p>
                ) : null}
              </div>
            ) : null}
            <div>
              <p className="text-sm font-medium text-muted-foreground tracking-wide mb-1 sm:mb-2 sm:pr-32">
                {bannerText.subtitle}
              </p>
              <h1 className="font-display text-xl sm:text-3xl lg:text-4xl font-semibold leading-tight text-brand [text-wrap:balance] mb-1 sm:mb-3">
                {shop.name}
              </h1>
              <p className="mt-1 text-sm sm:text-base text-body-foreground leading-relaxed max-w-xl">
                {bannerText.description}
              </p>
            </div>

            <div className="mt-3 sm:mt-6 pt-3 sm:pt-4 border-t border-beige flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-body-foreground">
              <span>{bannerText.info}</span>
            </div>
          </div>

          <div className="relative order-first h-36 sm:h-auto sm:min-h-[200px] lg:order-none lg:min-h-[260px] lg:col-span-5 border-b lg:border-b-0 lg:border-l border-beige">
            <ProductImage
              src={bannerText.imageUrl}
              alt={`${shop.name} — ${bannerText.subtitle}`}
              fallbackGradient="from-linen via-background to-white"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Category Filter + Search Toolbar */}
      <section aria-label={tr("ตัวกรองเมนูและค้นหา", "Menu filter and search")} className="mb-4 sm:mb-6 space-y-3 sm:space-y-4">
        <div className="flex flex-col-reverse md:flex-row md:items-center md:justify-between gap-3 sm:gap-4">
          <div
            role="tablist"
            aria-label={tr("หมวดหมู่เครื่องดื่ม", "Drink categories")}
            className="scroll-chips flex items-center gap-2 overflow-x-auto py-1 -mx-4 px-4 sm:-mx-1 sm:px-1"
          >
            {categories.map((category, index) => {
              const isActive = category.id === effectiveSelectedCategoryId;
              return (
                <button
                  key={category.id}
                  ref={(el) => {
                    tabRefs.current[category.id] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() =>
                    setCategorySelection({
                      categoryIdsKey,
                      categoryId: category.id,
                    })
                  }
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    isActive
                      ? "bg-brand text-white"
                      : "bg-white text-body-foreground border border-beige hover:bg-linen"
                  }`}
                >
                  <span>{displayName(category.name, category.nameEn)}</span>
                </button>
              );
            })}
          </div>

          {showSearch ? (
          <div className="relative w-full md:w-72 shrink-0">
            <SearchIcon className="w-4 h-4 text-subtle-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr("ค้นหาเมนู เช่น มัทฉะ, ชาเขียว", "Search the menu, e.g. matcha")}
              aria-label={tr("ค้นหาเมนูเครื่องดื่ม", "Search drinks")}
              className="w-full min-h-[44px] pl-10 pr-11 rounded-xl bg-white border border-border-stronger text-sm text-foreground placeholder:text-subtle-foreground focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label={tr("ล้างคำค้นหา", "Clear search")}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-subtle-foreground hover:text-foreground cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            ) : null}
          </div>
          ) : null}
        </div>

        <div className="flex items-baseline justify-between gap-4 border-b border-border-subtle pb-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-foreground">
              {activeCategory ? displayName(activeCategory.name, activeCategory.nameEn) : tr("เมนูเครื่องดื่ม", "Drinks menu")}
            </h2>
            {activeCategory ? (
              <p className="hidden sm:block text-sm text-muted-foreground mt-0.5">
                {activeCategory.description}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Loading / Error / Empty / Product Grid */}
      {isLoading ? (
        <div
          aria-busy="true"
          aria-label={tr("กำลังโหลดรายการเมนู", "Loading the menu")}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6"
        >
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-white border border-border-subtle p-4 space-y-3 animate-pulse"
            >
              <div className="h-36 rounded-xl bg-divider" />
              <div className="h-4 w-2/3 rounded bg-divider" />
              <div className="h-3 w-full rounded bg-surface-muted" />
            </div>
          ))}
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl bg-danger-soft border border-danger-line p-8 text-center"
        >
          <AlertCircleIcon className="w-7 h-7 text-danger mx-auto mb-2" />
          <p className="font-display text-base font-semibold text-danger-strong mb-1">
            {tr("ไม่สามารถโหลดข้อมูลเมนูได้", "The menu could not be loaded")}
          </p>
          <p className="text-sm text-danger mb-5">{errorMessage}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-brand text-white text-sm font-medium hover:bg-brand-hover transition-colors cursor-pointer"
            >
              {tr("ลองใหม่อีกครั้ง", "Try again")}
            </button>
          ) : null}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl bg-white border border-border-subtle p-8 sm:p-12 text-center">
          <p className="font-display text-base font-semibold text-foreground mb-1">
            {tr("ยังไม่มีรายการเมนูในขณะนี้", "There are no menu items right now")}
          </p>
          <p className="text-sm text-muted-foreground">
            {tr("กรุณาตรวจสอบใหม่อีกครั้งเมื่อทางร้านเปิดรายการสินค้า", "Please check again when the shop adds items.")}
          </p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-border-subtle p-8 sm:p-12 text-center">
          <p className="font-display text-base font-semibold text-foreground mb-1">
            {tr("ไม่พบเมนูที่ตรงกับคำค้นหา", "No menu items match your search")}
          </p>
          <p className="text-sm text-muted-foreground mb-5">
            {tr("ลองเปลี่ยนคำค้นหาหรือเลือกดูจากเมนูทั้งหมด", "Try a different search or browse the whole menu.")}
          </p>
          <button
            type="button"
            onClick={() => {
              setCategorySelection({ categoryIdsKey, categoryId: "all" });
              setSearchQuery("");
            }}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-brand text-white text-sm font-medium hover:bg-brand-hover transition-colors cursor-pointer"
          >
            {tr("แสดงเมนูทั้งหมด", "Show the whole menu")}
          </button>
        </div>
      ) : (
        <section
          aria-label={tr("รายการเครื่องดื่ม", "Drink list")}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6"
        >
          {filteredProducts.map((product) => {
            const categoryLabel =
              (() => {
                const c = categories.find((x) => x.id === product.categoryId);
                return c ? displayName(c.name, c.nameEn) : "";
              })();
            const isUnavailable = !product.isAvailable;

            return (
              // DEMO CHANGE: a sold-out card fades only its picture and uses the
              // stronger red, so its text keeps 4.5:1 contrast.
              <article
                key={product.id}
                className={`group bg-white rounded-2xl border border-border-subtle overflow-hidden flex flex-row sm:flex-col transition-colors duration-150 ${
                  isUnavailable
                    ? ""
                    : "hover:border-border-stronger"
                }`}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  disabled={isUnavailable}
                  onClick={() => onSelectProduct(product)}
                  className="w-28 min-h-[128px] sm:w-full sm:h-auto sm:aspect-[4/3] shrink-0 overflow-hidden bg-linen relative cursor-pointer disabled:cursor-not-allowed"
                >
                  <ProductImage
                    src={product.imageUrl}
                    alt={product.name}
                    fallbackGradient={product.fallbackGradient}
                    className={`w-full h-full object-cover${isUnavailable ? " opacity-75" : ""}`}
                  />
                </button>

                <div className="flex-1 p-3.5 sm:p-5 flex flex-col justify-between gap-3 min-w-0">
                  <div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                      {effectiveSelectedCategoryId === "all" ? <span className="truncate">{categoryLabel}</span> : null}
                      {isUnavailable ? (
                        <>
                          {effectiveSelectedCategoryId === "all" ? <span aria-hidden="true">·</span> : null}
                          <span className="text-danger-strong font-medium whitespace-nowrap">
                            {tr("สินค้าหมดชั่วคราว", "Temporarily sold out")}
                          </span>
                        </>
                      ) : product.highlightNote ? (
                        <>
                          {effectiveSelectedCategoryId === "all" ? <span aria-hidden="true">·</span> : null}
                          <span className="rounded-full bg-brand-soft px-2 py-0.5 text-sage-strong font-medium whitespace-nowrap">
                            {product.highlightNote}
                          </span>
                        </>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      disabled={isUnavailable}
                      onClick={() => onSelectProduct(product)}
                      className="flex items-center min-h-[44px] text-left w-full cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg"
                    >
                      <h3 className="font-display text-base sm:text-lg font-semibold text-foreground leading-snug group-hover:text-brand transition-colors">
                        {displayName(product.name, product.englishName)}
                      </h3>
                    </button>

                    <p className="text-sm text-muted-foreground line-clamp-2 leading-relaxed">
                      {product.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div>
                      <span className="font-display text-base sm:text-lg font-semibold text-foreground tabular-nums">
                        {formatBaht(product.priceSatang)}
                      </span>
                    </div>

                    {(() => {
                      const dn = displayName(product.name, product.englishName);
                      const quickAddable =
                        !isUnavailable && product.optionGroups.every((g) => !g.required && g.minSelect === 0);
                      const base =
                        "min-h-[44px] rounded-xl bg-linen hover:bg-brand text-brand hover:text-white disabled:opacity-50 disabled:hover:bg-linen disabled:hover:text-brand disabled:cursor-not-allowed text-sm font-medium flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer";
                      return (
                        <button
                          type="button"
                          disabled={isUnavailable}
                          onClick={() => (quickAddable ? onQuickAdd(product) : onSelectProduct(product))}
                          aria-label={
                            isUnavailable
                              ? tr(`${dn} สินค้าหมดชั่วคราว`, `${dn} is temporarily sold out`)
                              : quickAddable
                                ? tr(`เพิ่ม ${dn} ลงตะกร้า`, `Add ${dn} to cart`)
                                : tr(`เลือกตัวเลือก ${dn}`, `Choose options for ${dn}`)
                          }
                          className={`${base} ${isUnavailable ? "px-4 py-2" : "min-w-[44px] px-3.5"}`}
                        >
                          {isUnavailable ? tr("หมด", "Sold out") : (<><PlusIcon className="w-5 h-5" />{quickAddable ? tr("เพิ่ม", "Add") : tr("เลือก", "Choose")}</>)}
                        </button>
                      );
                    })()}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
