import type { PublicOptionGroup, PublicProduct } from "../../../line-ordering/lib/catalog/types.ts";

/**
 * Pure cart helpers for the POS screen. Amounts here are only a display estimate: the database
 * prices every order again (prices, options, promo code, discount) and returns the real total.
 */

export const POS_MAX_QUANTITY = 20;
export const POS_MAX_LINES = 50;

export type PosCartLine = {
  /** Stable signature: same product + options + note merge into one line. */
  key: string;
  productId: string;
  name: string;
  /** Estimated price of one item (base + options), integer satang. */
  unitSatang: number;
  quantity: number;
  optionValueIds: string[];
  optionLabels: string[];
  note: string;
};

export function effectiveMin(group: PublicOptionGroup): number {
  if (group.min_selections > 0) return group.min_selections;
  return group.is_required ? 1 : 0;
}

export function effectiveMax(group: PublicOptionGroup): number {
  return Math.max(effectiveMin(group), group.max_selections);
}

/** Groups the cashier has to answer (a group that still has something to choose). */
export function visibleGroups(product: PublicProduct): PublicOptionGroup[] {
  return product.option_groups.filter((g) => g.values.length > 0);
}

/** A product with nothing to choose can be added with one tap. */
export function needsOptions(product: PublicProduct): boolean {
  return visibleGroups(product).length > 0;
}

/** Tap on an option: single-choice groups swap, multi-choice groups toggle up to the maximum. */
export function toggleValue(group: PublicOptionGroup, current: string[], valueId: string): string[] {
  const max = effectiveMax(group);
  if (current.includes(valueId)) return current.filter((id) => id !== valueId);
  if (max <= 1) return [valueId];
  return current.length >= max ? current : [...current, valueId];
}

/** Group id -> Thai message for every group whose choice count is outside min..max. */
export function selectionProblems(product: PublicProduct, selected: Record<string, string[]>): Record<string, string> {
  const problems: Record<string, string> = {};
  for (const group of visibleGroups(product)) {
    const picked = (selected[group.id] ?? []).filter((id) => group.values.some((v) => v.id === id));
    const min = effectiveMin(group);
    const max = effectiveMax(group);
    if (picked.length < min) problems[group.id] = `เลือก ${group.name} อย่างน้อย ${min} รายการ`;
    else if (picked.length > max) problems[group.id] = `เลือก ${group.name} ได้สูงสุด ${max} รายการ`;
  }
  return problems;
}

export function clampQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.min(POS_MAX_QUANTITY, Math.max(1, Math.trunc(quantity)));
}

export function buildLine(product: PublicProduct, selected: Record<string, string[]>, note: string, quantity: number): PosCartLine {
  const optionValueIds: string[] = [];
  const optionLabels: string[] = [];
  let unit = product.base_price_satang;
  for (const group of visibleGroups(product)) {
    for (const value of group.values) {
      if ((selected[group.id] ?? []).includes(value.id)) {
        optionValueIds.push(value.id);
        optionLabels.push(value.name);
        unit += value.additional_price_satang;
      }
    }
  }
  const cleanNote = note.trim().slice(0, 140);
  return {
    key: `${product.id}|${[...optionValueIds].sort().join(",")}|${cleanNote}`,
    productId: product.id,
    name: product.name,
    unitSatang: unit,
    quantity: clampQuantity(quantity),
    optionValueIds,
    optionLabels,
    note: cleanNote,
  };
}

export function addLine(lines: PosCartLine[], line: PosCartLine): PosCartLine[] {
  const existing = lines.find((l) => l.key === line.key);
  if (existing) return lines.map((l) => (l === existing ? { ...l, quantity: clampQuantity(l.quantity + line.quantity) } : l));
  return lines.length >= POS_MAX_LINES ? lines : [...lines, line];
}

/** Quantity 0 removes the line. */
export function setLineQuantity(lines: PosCartLine[], key: string, quantity: number): PosCartLine[] {
  if (quantity <= 0) return lines.filter((l) => l.key !== key);
  return lines.map((l) => (l.key === key ? { ...l, quantity: clampQuantity(quantity) } : l));
}

export function estimateSubtotal(lines: PosCartLine[]): number {
  return lines.reduce((sum, l) => sum + l.unitSatang * l.quantity, 0);
}

export function itemCount(lines: PosCartLine[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}

export function toOrderLines(lines: PosCartLine[]) {
  return lines.map((l) => ({
    product_id: l.productId,
    quantity: l.quantity,
    options: l.optionValueIds.map((option_value_id) => ({ option_value_id })),
    ...(l.note ? { note: l.note } : {}),
  }));
}

/** Quick-cash buttons: the exact amount plus the next round notes above it (at most 4). */
export function quickCashAmounts(totalSatang: number): number[] {
  if (totalSatang <= 0) return [];
  const result = new Set<number>([totalSatang]);
  for (const note of [2000, 5000, 10000, 50000, 100000]) {
    result.add(Math.ceil(totalSatang / note) * note);
  }
  return [...result].sort((a, b) => a - b).slice(0, 4);
}
