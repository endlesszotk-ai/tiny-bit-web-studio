import { displayName, type Language } from "./i18n/language.ts";
import { calculateUnitTotalSatang } from "./format.ts";
import type {
  CartItem,
  OptionGroup,
  Product,
  SelectedOptionSnapshot,
} from "../types/ordering.ts";

export const MIN_CART_ITEM_QUANTITY = 1;
export const MAX_CART_ITEM_QUANTITY = 20;

export function buildOptionsSignature(
  options: SelectedOptionSnapshot[]
): string {
  return [...options]
    .sort((a, b) =>
      `${a.groupId}:${a.valueId}`.localeCompare(`${b.groupId}:${b.valueId}`)
    )
    .map((opt) => `${opt.groupId}:${opt.valueId}`)
    .join("|");
}

export function getEffectiveMinSelect(group: OptionGroup): number {
  if (group.minSelect > 0) return group.minSelect;
  return group.required ? 1 : 0;
}

export function getEffectiveMaxSelect(group: OptionGroup): number {
  const min = getEffectiveMinSelect(group);
  return Math.max(min, group.maxSelect);
}

export function validateOptionGroupSelection(
  group: OptionGroup,
  selectedValueIds: string[],
  lang: Language = "th"
): string | null {
  const availableIds = new Set(
    group.values
      .filter((value) => value.isAvailable !== false)
      .map((value) => value.id)
  );
  const validSelected = selectedValueIds.filter((id) => availableIds.has(id));
  const minSelect = getEffectiveMinSelect(group);
  const maxSelect = getEffectiveMaxSelect(group);

  if (minSelect > 0 && validSelected.length < minSelect) {
    return lang === "en" ? `Please choose at least ${minSelect} for ${displayName(group.name, group.nameEn)}` : `กรุณาเลือก${group.name}อย่างน้อย ${minSelect} รายการ`;
  }
  if (validSelected.length > maxSelect) {
    return lang === "en" ? `You can choose at most ${maxSelect} for ${displayName(group.name, group.nameEn)}` : `เลือก${group.name}ได้สูงสุด ${maxSelect} รายการ`;
  }
  return null;
}

export function validateAllOptionGroups(
  optionGroups: OptionGroup[],
  selectionsByGroup: Record<string, string[]>,
  lang: Language = "th"
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const group of optionGroups) {
    const selectedIds = selectionsByGroup[group.id] ?? [];
    const error = validateOptionGroupSelection(group, selectedIds, lang);
    if (error) {
      errors[group.id] = error;
    }
  }
  return errors;
}

export function toggleOptionSelection(
  group: OptionGroup,
  currentSelectedIds: string[],
  valueId: string
): string[] {
  const targetOption = group.values.find((v) => v.id === valueId);
  if (!targetOption || targetOption.isAvailable === false) {
    return currentSelectedIds;
  }

  const minSelect = getEffectiveMinSelect(group);
  const maxSelect = getEffectiveMaxSelect(group);

  if (maxSelect === 1) {
    const isAlreadySelected = currentSelectedIds.includes(valueId);
    if (isAlreadySelected && minSelect === 0) {
      return [];
    }
    return [valueId];
  }

  if (currentSelectedIds.includes(valueId)) {
    return currentSelectedIds.filter((id) => id !== valueId);
  }

  if (currentSelectedIds.length >= maxSelect) {
    return currentSelectedIds;
  }

  return [...currentSelectedIds, valueId];
}

export function buildSelectedOptionSnapshots(
  optionGroups: OptionGroup[],
  selectionsByGroup: Record<string, string[]>
): SelectedOptionSnapshot[] {
  const result: SelectedOptionSnapshot[] = [];
  for (const group of optionGroups) {
    const selectedIds = selectionsByGroup[group.id] ?? [];
    for (const value of group.values) {
      if (value.isAvailable !== false && selectedIds.includes(value.id)) {
        result.push({
          groupId: group.id,
          groupName: group.name,
          groupNameEn: group.nameEn ?? null,
          valueId: value.id,
          label: value.label,
          labelEn: value.labelEn ?? null,
          priceDeltaSatang: value.priceDeltaSatang,
        });
      }
    }
  }
  return result;
}

export function clampQuantity(quantity: number): number {
  const rounded = Math.round(quantity);
  return Math.min(MAX_CART_ITEM_QUANTITY, Math.max(MIN_CART_ITEM_QUANTITY, rounded));
}

/** Lines with different notes stay separate; with no note the signature is unchanged. */
export function cartLineSignature(productId: string, selectedOptions: SelectedOptionSnapshot[], note?: string): string {
  const base = `${productId}__${buildOptionsSignature(selectedOptions)}`;
  return note ? `${base}__note:${note}` : base;
}

export function addOrMergeCartItem(
  cartItems: CartItem[],
  params: {
    product: Product;
    selectedOptions: SelectedOptionSnapshot[];
    quantity: number;
    note?: string;
    editingCartItemId?: string | null;
    idGenerator?: (signature: string) => string;
  }
): CartItem[] {
  const { product, selectedOptions, editingCartItemId } = params;
  const safeQuantity = clampQuantity(params.quantity);
  const unitTotalSatang = calculateUnitTotalSatang(
    product.priceSatang,
    selectedOptions
  );
  const note = params.note?.trim() || undefined;
  const signature = cartLineSignature(product.id, selectedOptions, note);

  if (editingCartItemId) {
    const duplicateTarget = cartItems.find(
      (item) =>
        item.id !== editingCartItemId &&
        cartLineSignature(item.productId, item.selectedOptions, item.note) === signature
    );

    if (duplicateTarget) {
      return cartItems
        .filter((item) => item.id !== editingCartItemId)
        .map((item) => {
          if (item.id !== duplicateTarget.id) return item;
          const mergedQty = clampQuantity(item.quantity + safeQuantity);
          return {
            ...item,
            quantity: mergedQty,
            unitTotalSatang,
            lineTotalSatang: unitTotalSatang * mergedQty,
          };
        });
    }

    return cartItems.map((item) =>
      item.id === editingCartItemId
        ? {
            ...item,
            selectedOptions,
            note,
            quantity: safeQuantity,
            unitTotalSatang,
            lineTotalSatang: unitTotalSatang * safeQuantity,
          }
        : item
    );
  }

  const existingIndex = cartItems.findIndex(
    (item) =>
      cartLineSignature(item.productId, item.selectedOptions, item.note) === signature
  );

  if (existingIndex >= 0) {
    return cartItems.map((item, idx) => {
      if (idx !== existingIndex) return item;
      const nextQty = clampQuantity(item.quantity + safeQuantity);
      return {
        ...item,
        quantity: nextQty,
        unitTotalSatang,
        lineTotalSatang: unitTotalSatang * nextQty,
      };
    });
  }

  const newId = params.idGenerator
    ? params.idGenerator(signature)
    : `${signature}__${Date.now()}`;

  const newItem: CartItem = {
    id: newId,
    productId: product.id,
    productName: product.name,
    productNameEn: product.englishName || null,
    productImageUrl: product.imageUrl,
    fallbackGradient: product.fallbackGradient,
    basePriceSatang: product.priceSatang,
    selectedOptions,
    ...(note ? { note } : {}),
    quantity: safeQuantity,
    unitTotalSatang,
    lineTotalSatang: unitTotalSatang * safeQuantity,
  };

  return [...cartItems, newItem];
}

export function updateCartItemQuantity(
  cartItems: CartItem[],
  itemId: string,
  nextQuantity: number
): CartItem[] {
  const safeQty = clampQuantity(nextQuantity);
  return cartItems.map((item) =>
    item.id === itemId
      ? {
          ...item,
          quantity: safeQty,
          lineTotalSatang: item.unitTotalSatang * safeQty,
        }
      : item
  );
}

export function removeCartItem(
  cartItems: CartItem[],
  itemId: string
): CartItem[] {
  return cartItems.filter((item) => item.id !== itemId);
}

/** The part of a past order line that "order again" needs. */
export interface ReorderLine {
  productId: string | null;
  quantity: number;
  note?: string | null;
  optionValueIds: Array<string | null>;
}

/**
 * Rebuilds cart lines from a past order against the CURRENT menu. A line is skipped
 * (and counted) when its product or a chosen option is gone or unavailable, or the
 * options no longer satisfy the product's rules. Prices always come from the live
 * menu here and are re-checked by the server when the cart is priced.
 */
export function rebuildCartFromOrder(
  cartItems: CartItem[],
  lines: ReorderLine[],
  products: Product[]
): { items: CartItem[]; skipped: number } {
  let items = cartItems;
  let skipped = 0;
  for (const line of lines) {
    const product = products.find((p) => p.id === line.productId);
    if (!product || !product.isAvailable || product.isVisible === false) {
      skipped += 1;
      continue;
    }
    const selections: Record<string, string[]> = {};
    let usable = true;
    for (const valueId of line.optionValueIds) {
      const group = valueId
        ? product.optionGroups.find((g) => g.values.some((v) => v.id === valueId))
        : undefined;
      const value = group?.values.find((v) => v.id === valueId);
      if (!group || !value || value.isAvailable === false || group.isAvailable === false || group.isVisible === false) {
        usable = false;
        break;
      }
      (selections[group.id] ??= []).push(value.id);
    }
    if (!usable || Object.keys(validateAllOptionGroups(product.optionGroups, selections)).length > 0) {
      skipped += 1;
      continue;
    }
    items = addOrMergeCartItem(items, {
      product,
      selectedOptions: buildSelectedOptionSnapshots(product.optionGroups, selections),
      quantity: line.quantity,
      note: line.note ?? undefined,
    });
  }
  return { items, skipped };
}
