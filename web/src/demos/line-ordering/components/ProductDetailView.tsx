"use client";

import { MAX_LINE_NOTE_LENGTH } from "@/demos/line-ordering/lib/pricing/engine";
import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircleIcon,
  CheckIcon,
  MinusIcon,
  PlusIcon,
} from "@/demos/line-ordering/components/Icons";
import { CustomerSheet } from "@/demos/line-ordering/components/CustomerSheet";
import { ProductImage } from "@/demos/line-ordering/components/ProductImage";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";
import { displayName, type Language } from "@/demos/line-ordering/lib/i18n/language";
import { calculateUnitTotalSatang, formatBaht, formatBahtDelta } from "@/demos/line-ordering/lib/format";
import {
  buildSelectedOptionSnapshots,
  getEffectiveMaxSelect,
  getEffectiveMinSelect,
  MAX_CART_ITEM_QUANTITY,
  MIN_CART_ITEM_QUANTITY,
  toggleOptionSelection,
  validateAllOptionGroups,
  validateOptionGroupSelection,
} from "@/demos/line-ordering/lib/orderingLogic";
import type {
  OptionGroup,
  Product,
  SelectedOptionSnapshot,
} from "@/demos/line-ordering/types/ordering";

interface ProductDetailViewProps {
  product: Product;
  initialSelectedOptions?: SelectedOptionSnapshot[];
  initialQuantity?: number;
  initialNote?: string;
  isEditing?: boolean;
  onAddToCart: (params: {
    product: Product;
    selectedOptions: SelectedOptionSnapshot[];
    quantity: number;
    note?: string;
  }) => void;
  onCancel: () => void;
}

function getGroupRuleLabel(group: OptionGroup, selectedCount: number, lang: Language): string {
  const en = lang === "en";
  const minSelect = getEffectiveMinSelect(group);
  const maxSelect = getEffectiveMaxSelect(group);

  if (minSelect > 0 && minSelect === maxSelect) {
    return en ? `Required · choose ${minSelect}` : `จำเป็น · เลือก ${minSelect} รายการ`;
  }
  if (minSelect > 0) {
    return en ? `Required · choose ${minSelect}–${maxSelect} (${selectedCount}/${maxSelect})` : `จำเป็น · เลือก ${minSelect}–${maxSelect} รายการ (${selectedCount}/${maxSelect})`;
  }
  if (maxSelect === 1) {
    return en ? "Optional · choose 1" : "ไม่บังคับ · เลือกได้ 1 รายการ";
  }
  return en ? `Optional · up to ${maxSelect} (${selectedCount}/${maxSelect})` : `ไม่บังคับ · เลือกได้สูงสุด ${maxSelect} รายการ (${selectedCount}/${maxSelect})`;
}

export function ProductDetailView({
  product,
  initialSelectedOptions,
  initialQuantity = 1,
  initialNote = "",
  isEditing = false,
  onAddToCart,
  onCancel,
}: ProductDetailViewProps) {
  const { lang, tr } = useLanguage();
  const [selectionsByGroup, setSelectionsByGroup] = useState<
    Record<string, string[]>
  >(() => {
    const initial: Record<string, string[]> = {};
    for (const group of product.optionGroups) {
      if (initialSelectedOptions) {
        const availableIds = new Set(
          group.values
            .filter((v) => v.isAvailable !== false)
            .map((v) => v.id)
        );
        initial[group.id] = initialSelectedOptions
          .filter(
            (opt) => opt.groupId === group.id && availableIds.has(opt.valueId)
          )
          .map((opt) => opt.valueId);
      } else {
        initial[group.id] = [];
      }
    }
    return initial;
  });

  const [quantity, setQuantity] = useState<number>(() =>
    Math.min(
      MAX_CART_ITEM_QUANTITY,
      Math.max(MIN_CART_ITEM_QUANTITY, initialQuantity)
    )
  );
  const [note, setNote] = useState<string>(initialNote);
  const [groupErrors, setGroupErrors] = useState<Record<string, string>>({});
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState<boolean>(false);

  const groupRefs = useRef<Record<string, HTMLElement | null>>({});
  const firstOptionButtonRefs = useRef<
    Record<string, HTMLButtonElement | null>
  >({});

  const selectedSnapshots = useMemo<SelectedOptionSnapshot[]>(
    () => buildSelectedOptionSnapshots(product.optionGroups, selectionsByGroup),
    [product.optionGroups, selectionsByGroup]
  );

  const unitTotalSatang = calculateUnitTotalSatang(
    product.priceSatang,
    selectedSnapshots
  );
  const lineTotalSatang = unitTotalSatang * quantity;
  const isProductUnavailable = !product.isAvailable;

  function handleToggleOption(group: OptionGroup, valueId: string) {
    if (isProductUnavailable) return;
    scrollToNextRequired(group, selectionsByGroup[group.id] ?? [], valueId);

    setSelectionsByGroup((prev) => {
      const current = prev[group.id] ?? [];
      const next = toggleOptionSelection(group, current, valueId);

      if (hasAttemptedSubmit) {
        const err = validateOptionGroupSelection(group, next, lang);
        setGroupErrors((prevErrs) => {
          const copy = { ...prevErrs };
          if (err) {
            copy[group.id] = err;
          } else {
            delete copy[group.id];
          }
          return copy;
        });
      }

      return {
        ...prev,
        [group.id]: next,
      };
    });
  }

  // Required groups answered so far, for the "chosen 1/2" counter.
  const requiredGroups = product.optionGroups.filter((g) => getEffectiveMinSelect(g) > 0);
  const requiredDone = requiredGroups.filter(
    (g) => (selectionsByGroup[g.id] ?? []).length >= getEffectiveMinSelect(g)
  ).length;

  /** After a single-choice group is answered, bring the next unanswered required group into view. */
  function scrollToNextRequired(group: OptionGroup, currentIds: string[], valueId: string) {
    if (getEffectiveMaxSelect(group) !== 1) return;
    const next = toggleOptionSelection(group, currentIds, valueId);
    if (next.length < getEffectiveMinSelect(group)) return;
    const index = product.optionGroups.findIndex((g) => g.id === group.id);
    const target = product.optionGroups.slice(index + 1).find(
      (g) => getEffectiveMinSelect(g) > 0 && (selectionsByGroup[g.id] ?? []).length < getEffectiveMinSelect(g)
    );
    if (!target) return;
    window.setTimeout(() => {
      groupRefs.current[target.id]?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 150);
  }

  function handleSubmit() {
    if (isProductUnavailable) return;

    setHasAttemptedSubmit(true);
    const errors = validateAllOptionGroups(
      product.optionGroups,
      selectionsByGroup,
      lang
    );
    setGroupErrors(errors);

    const firstInvalidGroupId = product.optionGroups.find(
      (g) => Boolean(errors[g.id])
    )?.id;

    if (firstInvalidGroupId) {
      const el = groupRefs.current[firstInvalidGroupId];
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      firstOptionButtonRefs.current[firstInvalidGroupId]?.focus();
      return;
    }

    onAddToCart({
      product,
      selectedOptions: selectedSnapshots,
      quantity,
      note: note.trim() || undefined,
    });
  }

  const errorCount = Object.keys(groupErrors).length;

  const submitLabel = isProductUnavailable
    ? tr("สินค้าหมดชั่วคราว", "Temporarily sold out")
    : isEditing
    ? tr("บันทึกการแก้ไข", "Save changes")
    : tr("เพิ่มลงตะกร้า", "Add to cart");

  return (
    <CustomerSheet
      open
      wide
      title={displayName(product.name, product.englishName)}
      onClose={onCancel}
      footer={
        <div className="space-y-2">
          {requiredGroups.length > 0 && !isProductUnavailable ? (
            <p role="status" className={`text-center text-sm ${requiredDone === requiredGroups.length ? "text-brand font-medium" : "text-muted-foreground"}`}>
              {requiredDone === requiredGroups.length
                ? tr("เลือกครบแล้ว", "All chosen")
                : tr(`เลือกแล้ว ${requiredDone}/${requiredGroups.length} หัวข้อ`, `Chosen ${requiredDone}/${requiredGroups.length} sections`)}
            </p>
          ) : null}
        <button
          type="button"
          disabled={isProductUnavailable}
          onClick={handleSubmit}
          className="w-full min-h-[48px] px-5 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm sm:text-base font-semibold flex items-center justify-between transition-colors active:scale-[0.99] cursor-pointer"
        >
          <span>{submitLabel}</span>
          <span className="tabular-nums">{formatBaht(lineTotalSatang)}</span>
        </button>
        </div>
      }
    >
      <div className="space-y-5 [@media(max-height:600px)]:space-y-3">
        {/* Product image and info */}
        <div className="space-y-4 [@media(max-height:600px)]:space-y-3">
          <div className="aspect-[4/3] max-h-56 [@media(max-height:700px)]:max-h-40 [@media(max-height:600px)]:max-h-28 w-full overflow-hidden rounded-2xl border border-border-subtle bg-surface-muted">
            <ProductImage
              src={product.imageUrl}
              alt={displayName(product.name, product.englishName)}
              fallbackGradient={product.fallbackGradient}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="px-1">
            <p className="font-display text-xl font-semibold text-brand tabular-nums">
              {formatBaht(product.priceSatang)}
              <span className="ml-2 text-sm font-normal text-subtle-foreground">{tr("ราคาเริ่มต้น", "Starting price")}</span>
            </p>
            <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
              {product.description}
            </p>
          </div>
        </div>

        {/* Option groups and quantity */}
        <div className="space-y-5 [@media(max-height:600px)]:space-y-3">
          {isProductUnavailable ? (
            <div
              role="alert"
              className="rounded-2xl border border-danger-line bg-danger-soft p-4 flex items-start gap-3 text-sm text-danger-strong"
            >
              <AlertCircleIcon className="w-5 h-5 shrink-0 mt-0.5 text-danger" />
              <div>
                <p className="font-semibold">{tr("เมนูนี้หมดชั่วคราว", "This item is temporarily sold out")}</p>
                <p className="text-sm mt-0.5 text-danger">
                  {tr("ไม่สามารถเพิ่มรายการนี้ลงตะกร้าได้ในขณะนี้ กรุณาเลือกเมนูอื่น", "This item cannot be added to your cart right now. Please choose something else.")}
                </p>
              </div>
            </div>
          ) : null}

          {errorCount > 0 ? (
            <div
              role="alert"
              className="rounded-2xl border border-danger-line bg-danger-soft p-4 flex items-start gap-3 text-sm text-danger-strong"
            >
              <AlertCircleIcon className="w-5 h-5 shrink-0 mt-0.5 text-danger" />
              <div>
                <p className="font-semibold">
                  {tr("กรุณาเลือกตัวเลือกที่จำเป็นให้ครบถ้วน", "Please choose all required options")}
                </p>
                <p className="text-sm mt-0.5 text-danger">
                  {tr(`พบ ${errorCount} หัวข้อที่ยังไม่ครบตามเงื่อนไขที่กำหนด`, `${errorCount} option group(s) still need your choice`)}
                </p>
              </div>
            </div>
          ) : null}

          {product.optionGroups.length === 0 ? (
            <div className="rounded-2xl bg-white border border-border-subtle p-5 text-sm text-muted-foreground">
              {tr("เมนูนี้ไม่มีตัวเลือกเพิ่มเติม สามารถระบุจำนวนและเพิ่มลงตะกร้าได้ทันที", "This item has no extra options. Set the quantity and add it to your cart.")}
            </div>
          ) : (
            product.optionGroups.map((group) => {
              const selectedIds = selectionsByGroup[group.id] ?? [];
              const errorMessage = groupErrors[group.id];
              const maxSelect = getEffectiveMaxSelect(group);
              const isRequiredGroup = getEffectiveMinSelect(group) > 0;
              const isMaxReached =
                maxSelect > 1 && selectedIds.length >= maxSelect;
              // Short plain choices (sweetness, ice) sit as chips; options with a price or a note keep the full row.
              const asChips =
                group.values.length >= 2 &&
                group.values.every(
                  (v) => v.priceDeltaSatang === 0 && !v.description && displayName(v.label, v.labelEn).length <= 16
                );

              return (
                <section
                  key={group.id}
                  ref={(el) => {
                    groupRefs.current[group.id] = el;
                  }}
                  aria-labelledby={`group-heading-${group.id}`}
                  aria-describedby={
                    errorMessage ? `group-error-${group.id}` : undefined
                  }
                  className={`rounded-2xl bg-white border p-5 transition-colors ${
                    errorMessage
                      ? "border-danger-vivid ring-2 ring-danger-vivid/15"
                      : "border-border-subtle"
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-divider">
                    <div>
                      <h3
                        id={`group-heading-${group.id}`}
                        className="font-display text-base sm:text-lg font-semibold text-foreground"
                      >
                        {displayName(group.name, group.nameEn)}
                      </h3>
                      {group.description ? (
                        <p className="text-sm text-muted-foreground mt-0.5">
                          {group.description}
                        </p>
                      ) : null}
                    </div>

                    <span
                      className={`text-sm font-medium whitespace-nowrap ${
                        errorMessage
                          ? "text-danger"
                          : isRequiredGroup
                          ? "text-brand"
                          : "text-subtle-foreground"
                      }`}
                    >
                      {getGroupRuleLabel(group, selectedIds.length, lang)}
                    </span>
                  </div>

                  {errorMessage ? (
                    <p
                      id={`group-error-${group.id}`}
                      role="alert"
                      className="mt-3 text-sm font-medium text-danger flex items-center gap-1.5"
                    >
                      <AlertCircleIcon className="w-4 h-4 shrink-0" />
                      <span>{errorMessage}</span>
                    </p>
                  ) : null}

                  {isMaxReached ? (
                    <p className="mt-2.5 text-sm text-brand">
                      {tr(`เลือกครบ ${maxSelect} รายการแล้ว (แตะรายการที่เลือกอยู่เพื่อยกเลิก)`, `You have chosen ${maxSelect} (tap a chosen item to remove it)`)}
                    </p>
                  ) : null}

                  {asChips ? (
                    <div role="group" aria-labelledby={`group-heading-${group.id}`} className="mt-3 flex flex-wrap gap-2">
                      {group.values.map((option, optIdx) => {
                        const isSelected = selectedIds.includes(option.id);
                        const isDisabled =
                          isProductUnavailable || option.isAvailable === false || (!isSelected && isMaxReached);
                        return (
                          <button
                            key={option.id}
                            ref={(el) => {
                              if (optIdx === 0) firstOptionButtonRefs.current[group.id] = el;
                            }}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => handleToggleOption(group, option.id)}
                            aria-pressed={isSelected}
                            className={`min-h-[44px] px-4 rounded-xl border text-sm sm:text-base transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                              isSelected
                                ? "bg-brand border-brand text-white font-semibold scale-[1.03]"
                                : "bg-white border-border-stronger text-body-foreground hover:bg-background"
                            } ${isDisabled ? "opacity-45 cursor-not-allowed" : "cursor-pointer"}`}
                          >
                            {isSelected ? <CheckIcon className="mr-1.5 inline w-4 h-4 align-[-2px]" /> : null}
                            {displayName(option.label, option.labelEn)}
                            {option.isAvailable === false ? tr(" (หมดชั่วคราว)", " (sold out)") : ""}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                  <div
                    role="group"
                    aria-labelledby={`group-heading-${group.id}`}
                    className="mt-3 divide-y divide-surface-muted"
                  >
                    {group.values.map((option, optIdx) => {
                      const isSelected = selectedIds.includes(option.id);
                      const isOptionUnavailable = option.isAvailable === false;
                      const isDisabled =
                        isProductUnavailable ||
                        isOptionUnavailable ||
                        (!isSelected && isMaxReached);

                      return (
                        <button
                          key={option.id}
                          ref={(el) => {
                            if (optIdx === 0) {
                              firstOptionButtonRefs.current[group.id] = el;
                            }
                          }}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleToggleOption(group, option.id)}
                          aria-pressed={isSelected}
                          className={`w-full min-h-[48px] py-3 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                            isDisabled
                              ? "opacity-45 cursor-not-allowed"
                              : "hover:bg-background cursor-pointer"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-5 h-5 shrink-0 flex items-center justify-center border transition-colors ${
                                maxSelect === 1 ? "rounded-full" : "rounded-md"
                              } ${
                                isSelected
                                  ? "bg-brand border-brand text-white"
                                  : "bg-white border-border-stronger"
                              }`}
                              aria-hidden="true"
                            >
                              {isSelected ? (
                                maxSelect === 1 ? (
                                  <span className="w-2 h-2 rounded-full bg-white" />
                                ) : (
                                  <CheckIcon className="w-3.5 h-3.5" />
                                )
                              ) : null}
                            </span>

                            <div className="min-w-0">
                              <span
                                className={`text-sm sm:text-base block ${
                                  isSelected
                                    ? "font-semibold text-foreground"
                                    : "text-body-foreground"
                                }`}
                              >
                                {displayName(option.label, option.labelEn)}
                                {isOptionUnavailable ? tr(" (หมดชั่วคราว)", " (sold out)") : ""}
                              </span>
                              {option.description ? (
                                <span className="text-sm text-subtle-foreground block">
                                  {option.description}
                                </span>
                              ) : null}
                            </div>
                          </div>

                          <span className="text-sm tabular-nums text-muted-foreground whitespace-nowrap shrink-0">
                            {formatBahtDelta(option.priceDeltaSatang)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  )}
                </section>
              );
            })
          )}

          {/* Note for the shop: never changes the price */}
          <section className="rounded-2xl bg-white border border-border-subtle p-5 space-y-2">
            <label htmlFor="line-note" className="font-display text-base font-semibold text-foreground block">
              {tr("หมายเหตุถึงร้าน (ไม่บังคับ)", "Note to the shop (optional)")}
            </label>
            <textarea
              id="line-note"
              rows={2}
              maxLength={MAX_LINE_NOTE_LENGTH}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={tr("เช่น แยกน้ำแข็ง ไม่ใส่ฝา", "e.g. ice on the side, no lid")}
              className="w-full rounded-xl border border-border-stronger bg-white px-3 py-2 text-sm text-foreground placeholder:text-placeholder focus:outline-none focus:ring-2 focus:ring-brand"
            />
            <p className="text-sm text-muted-foreground tabular-nums">
              {tr("ไม่มีผลกับราคา", "Does not change the price")} · {[...note].length}/{MAX_LINE_NOTE_LENGTH}
            </p>
          </section>

          {/* Quantity + Desktop Purchase Module */}
          <section className="rounded-2xl bg-white border border-border-subtle p-5 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-display text-base font-semibold text-foreground">
                  {tr("จำนวนแก้ว", "Quantity")}
                </p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {tr(
                    `ราคาต่อแก้ว ${formatBaht(unitTotalSatang)} (สูงสุด ${MAX_CART_ITEM_QUANTITY} แก้ว/รายการ)`,
                    `${formatBaht(unitTotalSatang)} per drink (max ${MAX_CART_ITEM_QUANTITY} per item)`,
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.max(MIN_CART_ITEM_QUANTITY, q - 1))
                  }
                  disabled={
                    isProductUnavailable || quantity <= MIN_CART_ITEM_QUANTITY
                  }
                  aria-label={tr("ลดจำนวน", "Decrease quantity")}
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-border-strong bg-white hover:bg-surface-muted disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-foreground transition-colors cursor-pointer"
                >
                  <MinusIcon className="w-4 h-4" />
                </button>
                <span
                  aria-live="polite"
                  className="w-10 text-center font-display text-base font-semibold tabular-nums"
                >
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.min(MAX_CART_ITEM_QUANTITY, q + 1))
                  }
                  disabled={
                    isProductUnavailable || quantity >= MAX_CART_ITEM_QUANTITY
                  }
                  aria-label={tr("เพิ่มจำนวน", "Increase quantity")}
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-border-strong bg-white hover:bg-surface-muted disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-foreground transition-colors cursor-pointer"
                >
                  <PlusIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

          </section>
        </div>
      </div>
    </CustomerSheet>
  );
}
