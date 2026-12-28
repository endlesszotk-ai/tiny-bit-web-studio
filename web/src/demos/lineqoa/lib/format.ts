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

const MAX_BAHT = 9_999_999;
const BAHT_INPUT = /^(\d{1,7}|\d{1,3}(?:,\d{3}){1,2})(?:\.(\d{1,2}))?$/;

/**
 * Parse a staff-entered baht amount ("95", "95.5", "1,250.25") into integer
 * satang without floating-point arithmetic. Returns null for anything else,
 * including negatives, more than 2 decimals, more than 9,999,999 baht, or a
 * comma that does not separate thousands ("800,50" must not become 80,050).
 */
export function parseBahtInput(input: string): number | null {
  const match = BAHT_INPUT.exec(input.trim());
  if (!match) return null;
  const baht = Number.parseInt(match[1].replaceAll(",", ""), 10);
  if (baht > MAX_BAHT) return null;
  const satangPart = Number.parseInt((match[2] ?? "0").padEnd(2, "0"), 10);
  return baht * 100 + satangPart;
}

/** Integer satang → editable baht text ("9500" → "95", "9550" → "95.50"). */
export function satangToBahtInput(satang: number): string {
  const baht = Math.trunc(satang / 100);
  const rest = Math.abs(satang % 100);
  return rest === 0 ? String(baht) : `${baht}.${String(rest).padStart(2, "0")}`;
}

/** "คุณ" before a customer's name, unless they typed it themselves. */
export function khunName(name: string): string {
  return name.startsWith("คุณ") ? name : `คุณ${name}`;
}
