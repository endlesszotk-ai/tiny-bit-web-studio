"use client";

import React, { useState } from "react";

import { AdminSheet } from "@/demos/kradok-pos/components/admin/AdminSheet";
import { inputClass, primaryButton } from "@/demos/kradok-pos/components/admin/admin-form-ui";
import type { PublicProduct } from "@/demos/line-ordering/lib/catalog/types";
import { formatBaht, formatBahtDelta } from "@/demos/line-ordering/lib/format";
import { buildLine, clampQuantity, effectiveMax, effectiveMin, selectionProblems, toggleValue, visibleGroups, type PosCartLine } from "@/demos/kradok-pos/lib/pos/cart";

/** Option picker for one product: large chips, required/chosen counters, quantity and a note. */
export function PosProductSheet(props: { product: PublicProduct | null; onClose: () => void; onAdd: (line: PosCartLine) => void }) {
  const { product, onClose, onAdd } = props;
  // The sheet is keyed by product in the parent, so state starts fresh for each product.
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [showProblems, setShowProblems] = useState(false);

  if (!product) return null;
  const groups = visibleGroups(product);
  const problems = selectionProblems(product, selected);
  const line = buildLine(product, selected, note, quantity);

  function submit() {
    if (!product) return;
    if (Object.keys(problems).length > 0) {
      setShowProblems(true);
      return;
    }
    onAdd(buildLine(product, selected, note, quantity));
  }

  return (
    <AdminSheet open title={product.name} onClose={onClose} wide>
      <div className="space-y-5">
        <p className="text-lg font-semibold">{formatBaht(product.base_price_satang)}</p>
        {groups.map((group) => {
          const picked = (selected[group.id] ?? []).length;
          const min = effectiveMin(group);
          const max = effectiveMax(group);
          const problem = showProblems ? problems[group.id] : undefined;
          return (
            <fieldset key={group.id} className="space-y-2">
              <legend className="flex flex-wrap items-baseline gap-2 text-base font-semibold">
                {group.name}
                <span className="text-sm font-normal text-muted-foreground">
                  {min > 0 ? `จำเป็น · เลือก ${picked}/${max <= 1 ? 1 : `${min}–${max}`}` : max > 1 ? `เลือกได้ไม่เกิน ${max}` : "ไม่บังคับ"}
                </span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {group.values.map((value) => {
                  const on = (selected[group.id] ?? []).includes(value.id);
                  return (
                    <button
                      key={value.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSelected((s) => ({ ...s, [group.id]: toggleValue(group, s[group.id] ?? [], value.id) }))}
                      className={`min-h-[52px] rounded-xl border px-4 text-base cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                        on ? "border-brand bg-brand text-white font-semibold" : "border-border-strong bg-white hover:bg-surface-muted"
                      }`}
                    >
                      {value.name}
                      {value.additional_price_satang !== 0 ? <span className="ml-1 text-sm opacity-80">{formatBahtDelta(value.additional_price_satang)}</span> : null}
                    </button>
                  );
                })}
              </div>
              {problem ? (
                <p role="alert" className="text-base text-danger-strong">
                  {problem}
                </p>
              ) : null}
            </fieldset>
          );
        })}

        <div>
          <label htmlFor="pos-line-note" className="mb-1 block text-base font-semibold">
            หมายเหตุ (ไม่บังคับ)
          </label>
          <input id="pos-line-note" value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} className={inputClass} autoComplete="off" />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2" role="group" aria-label="จำนวน">
            <button type="button" aria-label="ลดจำนวน" onClick={() => setQuantity((q) => clampQuantity(q - 1))} className="h-14 w-14 rounded-xl border border-border-strong bg-white text-2xl cursor-pointer hover:bg-surface-muted">
              −
            </button>
            <span className="w-12 text-center text-xl font-semibold" aria-live="polite">
              {quantity}
            </span>
            <button type="button" aria-label="เพิ่มจำนวน" onClick={() => setQuantity((q) => clampQuantity(q + 1))} className="h-14 w-14 rounded-xl border border-border-strong bg-white text-2xl cursor-pointer hover:bg-surface-muted">
              +
            </button>
          </div>
          <button type="button" onClick={submit} className={`${primaryButton} min-h-[56px] flex-1 text-base`}>
            เพิ่มลงตะกร้า · {formatBaht(line.unitSatang * quantity)}
          </button>
        </div>
      </div>
    </AdminSheet>
  );
}
