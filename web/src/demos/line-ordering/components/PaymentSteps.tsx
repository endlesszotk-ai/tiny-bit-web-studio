"use client";

import { CheckIcon } from "@/demos/line-ordering/components/Icons";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";

/**
 * The ordering steps shown from checkout to payment (Owner choice E3, 2026-12-08):
 * 1 = details, 2 = review the total, 3 = pay, 4 = shop confirms. `current` is the step the customer is on.
 * Display only: it never decides what the customer can do next.
 */
export function PaymentSteps({ current, allDone = false }: { current: 1 | 2 | 3 | 4; allDone?: boolean }) {
  const { tr } = useLanguage();
  const steps = [
    tr("กรอกข้อมูล", "Details"),
    tr("ตรวจยอด", "Review"),
    tr("ชำระเงิน", "Pay"),
    tr("ร้านยืนยัน", "Shop confirms"),
  ];
  return (
    <ol aria-label={tr("ขั้นตอนการสั่งซื้อ", "Order steps")} className="flex items-start">
      {steps.map((label, i) => {
        const n = i + 1;
        const done = allDone || n < current;
        const active = !allDone && n === current;
        return (
          <li key={label} aria-current={active ? "step" : undefined} className="flex-1 flex flex-col items-center gap-1 relative text-center">
            {i > 0 ? (
              <span aria-hidden="true" className={`absolute top-3.5 right-1/2 w-full h-0.5 ${done || active ? "bg-brand" : "bg-beige"}`} />
            ) : null}
            <span
              className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold ${
                done ? "bg-brand text-white" : active ? "bg-white text-brand border-2 border-brand" : "bg-white text-muted-foreground border border-beige"
              }`}
            >
              {done ? <CheckIcon className="w-4 h-4" /> : n}
            </span>
            <span className={`text-sm leading-tight ${active || done ? "text-foreground font-medium" : "text-muted-foreground"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
