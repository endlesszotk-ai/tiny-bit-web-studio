/**
 * Visit time and money rules, mirroring the database functions (BOOKING_RULES.md).
 * Pure and browser-safe: used for previews; the server stays authoritative.
 */

const BLOCK_MS = 2 * 60 * 60_000;
const MINUTE_MS = 60_000;

export type VisitTerms = {
  started_at: string;
  first_block_satang: number;
  next_block_satang: number;
  credit_satang: number;
  prepaid_blocks: number;
  adjust_minutes: number;
};

export function blocksForBill(billSatang: number, firstBlockSatang: number, nextBlockSatang: number): number {
  return billSatang < firstBlockSatang ? 0 : 1 + Math.floor((billSatang - firstBlockSatang) / nextBlockSatang);
}

export function visitBlocks(terms: VisitTerms, billSatang: number): number {
  return Math.max(blocksForBill(billSatang, terms.first_block_satang, terms.next_block_satang), terms.prepaid_blocks);
}

export function billEndsAt(terms: VisitTerms, billSatang: number): string {
  const start = Date.parse(terms.started_at);
  const end = start + visitBlocks(terms, billSatang) * BLOCK_MS + terms.adjust_minutes * MINUTE_MS;
  // Time taken away by hand can put the end at or before the start.
  return new Date(end <= start ? start + MINUTE_MS : end).toISOString();
}

/** The bill total that gives one more block than the visit has now. */
export function nextStepSatang(terms: VisitTerms, billSatang: number): number {
  return terms.first_block_satang + visitBlocks(terms, billSatang) * terms.next_block_satang;
}

export function minimumSatang(terms: VisitTerms): number {
  return terms.first_block_satang + (terms.prepaid_blocks - 1) * terms.next_block_satang;
}

export function leftToPaySatang(terms: VisitTerms, billSatang: number): number {
  return Math.max(billSatang, minimumSatang(terms)) - terms.credit_satang;
}
