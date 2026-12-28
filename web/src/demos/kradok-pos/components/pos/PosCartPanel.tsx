"use client";

import React from "react";

import { primaryButton } from "@/demos/kradok-pos/components/admin/admin-form-ui";
import { formatBaht } from "@/demos/line-ordering/lib/format";
import { estimateSubtotal, itemCount, type PosCartLine } from "@/demos/kradok-pos/lib/pos/cart";
import { SERVICE_MODE_LABEL } from "@/demos/kradok-pos/lib/pos/labels";
import type { PosServiceMode } from "@/demos/kradok-pos/lib/pos/types";

const serviceChip = (on: boolean) =>
  `min-h-[52px] flex-1 rounded-xl border px-3 text-base cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
    on ? "border-brand bg-brand text-white font-semibold" : "border-border-strong bg-white hover:bg-surface-muted"
  }`;

/**
 * The running ticket with dine-in/takeaway on top (S3). Totals shown here are estimates; the
 * server prices the order when it is saved. "พักบิล" keeps the cart on this device only.
 */
export function PosCartPanel(props: {
  lines: PosCartLine[];
  disabled: boolean;
  /** A send of this bill is in flight: no edit, park or clear until it ends. */
  locked: boolean;
  service: PosServiceMode;
  onService: (mode: PosServiceMode) => void;
  onQuantity: (key: string, quantity: number) => void;
  onClear: () => void;
  onPark: () => void;
  onCheckout: () => void;
}) {
  const { lines, disabled, locked, service, onService, onQuantity, onClear, onPark, onCheckout } = props;
  const subtotal = estimateSubtotal(lines);
  return (
    <section aria-label="ตะกร้า" className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-4 pt-3">
        <h2 className="font-display text-lg font-semibold">
          ตะกร้า <span className="text-base font-normal text-muted-foreground">({itemCount(lines)} แก้ว/ชิ้น)</span>
        </h2>
        {lines.length > 0 ? (
          <div className="flex gap-1">
            <button type="button" disabled={locked} onClick={onPark} className="min-h-[52px] rounded-xl px-3 text-base font-medium text-brand cursor-pointer hover:bg-brand-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-50">
              พักบิล
            </button>
            <button type="button" disabled={locked} onClick={onClear} className="min-h-[52px] rounded-xl px-3 text-base text-danger-strong cursor-pointer hover:bg-danger-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger disabled:cursor-not-allowed disabled:opacity-50">
              ล้าง
            </button>
          </div>
        ) : null}
      </div>
      <div role="group" aria-label="ทานที่ร้านหรือกลับบ้าน" className="flex gap-2 px-4 py-2">
        {(["DINE_IN", "TAKEAWAY"] as const).map((mode) => (
          <button key={mode} type="button" aria-pressed={service === mode} disabled={locked} onClick={() => onService(mode)} className={`${serviceChip(service === mode)} disabled:cursor-not-allowed disabled:opacity-50`}>
            {SERVICE_MODE_LABEL[mode]}
          </button>
        ))}
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-border-subtle overflow-y-auto px-4">
        {lines.length === 0 ? (
          <li className="py-10 text-center text-base text-muted-foreground">แตะเมนูทางซ้ายเพื่อเพิ่มรายการ</li>
        ) : (
          lines.map((line) => (
            <li key={line.key} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-semibold">{line.name}</p>
                  {line.optionLabels.length > 0 ? <p className="text-sm text-muted-foreground">{line.optionLabels.join(" · ")}</p> : null}
                  {line.note ? <p className="text-sm text-muted-foreground">หมายเหตุ: {line.note}</p> : null}
                </div>
                <p className="shrink-0 text-base font-semibold">{formatBaht(line.unitSatang * line.quantity)}</p>
              </div>
              <div className="mt-2 flex items-center gap-2" role="group" aria-label={`จำนวน ${line.name}`}>
                <button type="button" aria-label={line.quantity === 1 ? `เอา ${line.name} ออก` : `ลด ${line.name}`} disabled={locked} onClick={() => onQuantity(line.key, line.quantity - 1)} className="h-12 w-12 rounded-xl border border-border-strong bg-white text-xl cursor-pointer hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50">
                  {line.quantity === 1 ? "🗑" : "−"}
                </button>
                <span className="w-10 text-center text-lg font-semibold">{line.quantity}</span>
                <button type="button" aria-label={`เพิ่ม ${line.name}`} disabled={locked} onClick={() => onQuantity(line.key, line.quantity + 1)} className="h-12 w-12 rounded-xl border border-border-strong bg-white text-xl cursor-pointer hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50">
                  +
                </button>
              </div>
            </li>
          ))
        )}
      </ul>
      <div className="space-y-2 border-t border-border-subtle px-4 py-3">
        <div className="flex items-baseline justify-between">
          <span className="text-base text-muted-foreground">ยอดโดยประมาณ</span>
          <span className="text-2xl font-bold">{formatBaht(subtotal)}</span>
        </div>
        <p className="text-sm text-subtle-foreground">ระบบคิดราคาและส่วนลดจริงตอนบันทึกออเดอร์</p>
        <button type="button" disabled={disabled || lines.length === 0} onClick={onCheckout} className={`${primaryButton} min-h-[60px] w-full text-lg`}>
          ชำระเงิน
        </button>
      </div>
    </section>
  );
}
