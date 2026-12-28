import type { CartItem, SelectedOptionSnapshot } from "../types/ordering.ts";

/**
 * แปลงหน่วยสตางค์ (integer satang) เป็นข้อความสกุลเงินบาท
 */
export function formatBaht(satang: number): string {
  const safeSatang = Math.round(satang);
  const absSatang = Math.abs(safeSatang);
  const baht = absSatang / 100;
  const sign = safeSatang < 0 ? "-" : "";

  if (absSatang % 100 === 0) {
    return `${sign}฿${baht.toLocaleString("th-TH", {
      maximumFractionDigits: 0,
    })}`;
  }

  return `${sign}฿${baht.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatBahtDelta(deltaSatang: number): string {
  if (deltaSatang === 0) {
    return "+฿0";
  }
  if (deltaSatang > 0) {
    return `+${formatBaht(deltaSatang)}`;
  }
  return formatBaht(deltaSatang);
}

export function calculateUnitTotalSatang(
  basePriceSatang: number,
  selectedOptions: SelectedOptionSnapshot[]
): number {
  const optionsSum = selectedOptions.reduce(
    (sum, opt) => sum + opt.priceDeltaSatang,
    0
  );
  return basePriceSatang + optionsSum;
}

export function calculateCartSubtotalSatang(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.lineTotalSatang, 0);
}

export function calculateTotalPayableSatang(params: {
  itemSubtotalSatang: number;
  deliveryFeeSatang: number;
  discountSatang: number;
}): number {
  const total =
    params.itemSubtotalSatang +
    params.deliveryFeeSatang -
    params.discountSatang;
  return Math.max(0, total);
}

export function calculateTotalQuantity(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

const BAHT_INPUT = /^(\d{1,7})(?:\.(\d{1,2}))?$/;

/**
 * Parse a staff-entered baht amount ("95", "95.5", "1,250.25") into integer
 * satang without floating-point arithmetic. Returns null for anything else,
 * including negatives, more than 2 decimals, or more than 9,999,999 baht.
 */
export function parseBahtInput(input: string): number | null {
  const normalized = input.trim().replace(/,/g, "");
  const match = BAHT_INPUT.exec(normalized);
  if (!match) return null;
  const baht = Number.parseInt(match[1], 10);
  const satangPart = Number.parseInt((match[2] ?? "0").padEnd(2, "0"), 10);
  return baht * 100 + satangPart;
}

/** Integer satang → editable baht text ("9500" → "95", "9550" → "95.50"). */
export function satangToBahtInput(satang: number): string {
  const baht = Math.trunc(satang / 100);
  const rest = Math.abs(satang % 100);
  return rest === 0 ? String(baht) : `${baht}.${String(rest).padStart(2, "0")}`;
}
