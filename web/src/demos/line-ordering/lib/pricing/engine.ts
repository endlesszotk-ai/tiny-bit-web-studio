import {
  buildActiveCatalogIndex,
  type ActiveCatalogIndex,
} from "../catalog/build.ts";
import type { CatalogRows } from "../catalog/types.ts";

/**
 * Server-side cart pricing (BACKEND_FOUNDATION_DECISIONS §2).
 *
 *   unit price  = product base price + Σ (option additional price × selected count)
 *   line total  = unit price × quantity
 *   subtotal    = Σ line totals
 *
 * All amounts are integer satang. Any intermediate result that is not a safe
 * integer is rejected instead of being rounded.
 */

/** Per-line quantity limit (Owner decision 2026-12-01; BUSINESS_RULES §5.10). */
export const MAX_LINE_QUANTITY = 20;
/** Upper bound on distinct cart lines in one request. */
export const MAX_CART_LINES = 50;
/** Upper bound on option selections in one line. */
export const MAX_OPTIONS_PER_LINE = 50;

export type CartOptionInput = {
  option_value_id: string;
  count: number;
};

export type CartLineInput = {
  product_id: string;
  quantity: number;
  options: CartOptionInput[];
  /** Optional customer note for this line (at most MAX_LINE_NOTE_LENGTH characters). Never affects a price. */
  note?: string;
};

export const MAX_LINE_NOTE_LENGTH = 140;

export type PricedOption = {
  option_value_id: string;
  group_id: string;
  group_name: string;
  option_name: string;
  selected_count: number;
  additional_price_satang: number;
};

export type PricedLine = {
  product_id: string;
  product_name: string;
  quantity: number;
  base_unit_price_satang: number;
  options: PricedOption[];
  unit_price_satang: number;
  line_total_satang: number;
};

export type PricedCart = {
  lines: PricedLine[];
  item_subtotal_satang: number;
};

export type PricingErrorCode =
  | "PRODUCT_UNAVAILABLE"
  | "OPTION_UNAVAILABLE"
  | "OPTION_NOT_FOR_PRODUCT"
  | "OPTION_DUPLICATE"
  | "OPTION_COUNT_UNSUPPORTED"
  | "OPTION_SELECTION_TOO_FEW"
  | "OPTION_SELECTION_TOO_MANY"
  | "QUANTITY_INVALID"
  | "AMOUNT_OUT_OF_RANGE";

export type PricingIssue = {
  code: PricingErrorCode;
  line_index: number;
  product_id: string;
  group_id?: string;
  option_value_id?: string;
};

export type PricingResult =
  | { ok: true; cart: PricedCart }
  | { ok: false; issues: PricingIssue[] };

function safeAdd(a: number, b: number): number | null {
  const sum = a + b;
  return Number.isSafeInteger(sum) ? sum : null;
}

function safeMultiply(a: number, b: number): number | null {
  const product = a * b;
  return Number.isSafeInteger(product) ? product : null;
}

function priceLine(
  index: ActiveCatalogIndex,
  line: CartLineInput,
  lineIndex: number,
): { line: PricedLine } | { issues: PricingIssue[] } {
  const issue = (
    code: PricingErrorCode,
    extra: Partial<PricingIssue> = {},
  ): PricingIssue => ({ code, line_index: lineIndex, product_id: line.product_id, ...extra });

  const product = index.products.get(line.product_id);
  if (!product) {
    return { issues: [issue("PRODUCT_UNAVAILABLE")] };
  }

  if (
    !Number.isSafeInteger(line.quantity) ||
    line.quantity < 1 ||
    line.quantity > MAX_LINE_QUANTITY
  ) {
    return { issues: [issue("QUANTITY_INVALID")] };
  }

  const issues: PricingIssue[] = [];
  const selectedCountByGroup = new Map<string, number>();
  const seenValueIds = new Set<string>();
  const pricedOptions: PricedOption[] = [];

  for (const option of line.options) {
    const optionIssue = { option_value_id: option.option_value_id };
    if (seenValueIds.has(option.option_value_id)) {
      issues.push(issue("OPTION_DUPLICATE", optionIssue));
      continue;
    }
    seenValueIds.add(option.option_value_id);

    const value = index.values.get(option.option_value_id);
    if (!value) {
      issues.push(issue("OPTION_UNAVAILABLE", optionIssue));
      continue;
    }
    const group = index.groups.get(value.group_id);
    if (!group || group.product_id !== product.id) {
      issues.push(issue("OPTION_NOT_FOR_PRODUCT", optionIssue));
      continue;
    }
    // The catalog has no per-value "repeatable" setting yet, so each option
    // value may be selected at most once per product unit.
    if (option.count !== 1) {
      issues.push(issue("OPTION_COUNT_UNSUPPORTED", { ...optionIssue, group_id: group.id }));
      continue;
    }

    selectedCountByGroup.set(group.id, (selectedCountByGroup.get(group.id) ?? 0) + option.count);
    pricedOptions.push({
      option_value_id: value.id,
      group_id: group.id,
      group_name: group.name,
      option_name: value.name,
      selected_count: option.count,
      additional_price_satang: value.additional_price_satang,
    });
  }

  const productGroups = index.groupsByProduct.get(product.id) ?? [];
  for (const group of productGroups) {
    const count = selectedCountByGroup.get(group.id) ?? 0;
    if (count < group.min_selections) {
      issues.push(issue("OPTION_SELECTION_TOO_FEW", { group_id: group.id }));
    } else if (count > group.max_selections) {
      issues.push(issue("OPTION_SELECTION_TOO_MANY", { group_id: group.id }));
    }
  }

  if (issues.length > 0) {
    return { issues };
  }

  // Present options in catalog order (group order, then value order).
  const groupOrder = new Map(productGroups.map((g, i) => [g.id, i]));
  const valueOrder = new Map<string, number>();
  for (const group of productGroups) {
    (index.valuesByGroup.get(group.id) ?? []).forEach((v, i) => valueOrder.set(v.id, i));
  }
  pricedOptions.sort(
    (a, b) =>
      (groupOrder.get(a.group_id) ?? 0) - (groupOrder.get(b.group_id) ?? 0) ||
      (valueOrder.get(a.option_value_id) ?? 0) - (valueOrder.get(b.option_value_id) ?? 0),
  );

  let unitPrice: number | null = product.base_price_satang;
  for (const option of pricedOptions) {
    const optionTotal = safeMultiply(option.additional_price_satang, option.selected_count);
    unitPrice = optionTotal === null || unitPrice === null ? null : safeAdd(unitPrice, optionTotal);
  }
  const lineTotal = unitPrice === null ? null : safeMultiply(unitPrice, line.quantity);
  if (unitPrice === null || lineTotal === null) {
    return { issues: [issue("AMOUNT_OUT_OF_RANGE")] };
  }

  return {
    line: {
      product_id: product.id,
      product_name: product.name,
      quantity: line.quantity,
      base_unit_price_satang: product.base_price_satang,
      options: pricedOptions,
      unit_price_satang: unitPrice,
      line_total_satang: lineTotal,
    },
  };
}

export function priceCartWithIndex(
  index: ActiveCatalogIndex,
  lines: CartLineInput[],
): PricingResult {
  const issues: PricingIssue[] = [];
  const priced: PricedLine[] = [];

  lines.forEach((line, lineIndex) => {
    const result = priceLine(index, line, lineIndex);
    if ("issues" in result) issues.push(...result.issues);
    else priced.push(result.line);
  });

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  let subtotal: number | null = 0;
  for (const line of priced) {
    subtotal = subtotal === null ? null : safeAdd(subtotal, line.line_total_satang);
  }
  if (subtotal === null) {
    return {
      ok: false,
      issues: [{ code: "AMOUNT_OUT_OF_RANGE", line_index: -1, product_id: "" }],
    };
  }

  return { ok: true, cart: { lines: priced, item_subtotal_satang: subtotal } };
}

export function priceCart(rows: CatalogRows, lines: CartLineInput[]): PricingResult {
  return priceCartWithIndex(buildActiveCatalogIndex(rows), lines);
}
