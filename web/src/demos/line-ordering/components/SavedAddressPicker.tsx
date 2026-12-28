"use client";

import React, { useState } from "react";

import { CheckIcon, TrashIcon } from "@/demos/line-ordering/components/Icons";
import type { SavedAddress } from "@/demos/line-ordering/lib/customer-checkout-details/saved-addresses";
import { MAX_ADDRESS_LABEL_LENGTH } from "@/demos/line-ordering/lib/customer-checkout-details/saved-addresses";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";

interface Props {
  addresses: SavedAddress[];
  defaultId: string | null;
  /** The address the form currently shows (matched by text), to mark it. */
  currentAddressText: string;
  onUse: (address: SavedAddress) => void;
  onSetDefault: (id: string, makeDefault: boolean) => Promise<boolean>;
  onRename: (id: string, label: string | null) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

/** Kept delivery addresses (up to 5): tap to use, mark one as the default, name or forget it. */
export function SavedAddressPicker({ addresses, defaultId, currentAddressText, onUse, onSetDefault, onRename, onDelete }: Props) {
  const { tr } = useLanguage();
  const [editing, setEditing] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (addresses.length === 0) return null;

  async function run(action: () => Promise<boolean>) {
    setBusy(true);
    setProblem(null);
    const ok = await action();
    setBusy(false);
    if (!ok) setProblem(tr("ทำรายการไม่สำเร็จ ลองอีกครั้ง", "That did not work. Please try again."));
    return ok;
  }

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">{tr("ที่อยู่ที่บันทึกไว้", "Your saved addresses")}</h3>
      <ul className="space-y-2">
        {addresses.map((a) => {
          const isDefault = a.id === defaultId;
          const isCurrent = !!currentAddressText.trim() && currentAddressText.trim() === (a.address_text ?? "").trim();
          return (
            <li key={a.id} className={`rounded-xl border p-3 ${isCurrent ? "border-brand bg-brand-faint" : "border-border-strong bg-white"}`}>
              <button
                type="button"
                onClick={() => onUse(a)}
                aria-pressed={isCurrent}
                className="w-full text-left min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-lg"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-foreground">{a.label ?? tr("ที่อยู่ที่บันทึกไว้", "Saved address")}</span>
                  {isDefault ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-sm text-brand">
                      <CheckIcon className="w-3.5 h-3.5" />
                      {tr("ค่าหลัก", "Default")}
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-sm text-muted-foreground line-clamp-2">{a.address_text}</span>
                <span className="block text-sm text-subtle-foreground">{a.recipient_name} · {a.recipient_phone}</span>
              </button>

              {editing === a.id ? (
                <form
                  className="mt-2 flex gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await run(() => onRename(a.id, labelDraft.trim() || null))) setEditing(null);
                  }}
                >
                  <label className="sr-only" htmlFor={`addr-label-${a.id}`}>{tr("ชื่อที่อยู่", "Address name")}</label>
                  <input
                    id={`addr-label-${a.id}`}
                    value={labelDraft}
                    maxLength={MAX_ADDRESS_LABEL_LENGTH}
                    onChange={(e) => setLabelDraft(e.target.value)}
                    placeholder={tr("เช่น บ้าน, ที่ทำงาน", "e.g. Home, Work")}
                    className="min-h-[44px] flex-1 min-w-0 rounded-xl border border-border-strong px-3 text-base"
                  />
                  <button type="submit" disabled={busy} className="min-h-[44px] px-4 rounded-xl bg-brand text-white text-sm font-semibold disabled:opacity-50 cursor-pointer">
                    {tr("บันทึก", "Save")}
                  </button>
                  <button type="button" onClick={() => setEditing(null)} className="min-h-[44px] px-3 rounded-xl border border-border-strong text-sm cursor-pointer">
                    {tr("ยกเลิก", "Cancel")}
                  </button>
                </form>
              ) : (
                <div className="mt-1 flex flex-wrap gap-x-4">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(() => onSetDefault(a.id, !isDefault))}
                    className="min-h-[44px] text-sm font-medium text-brand hover:underline underline-offset-4 disabled:opacity-50 cursor-pointer"
                  >
                    {isDefault ? tr("ยกเลิกค่าหลัก", "Remove as default") : tr("ตั้งเป็นค่าหลัก", "Set as default")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setLabelDraft(a.label ?? "");
                      setEditing(a.id);
                    }}
                    className="min-h-[44px] text-sm font-medium text-brand hover:underline underline-offset-4 disabled:opacity-50 cursor-pointer"
                  >
                    {tr("ตั้งชื่อ", "Name it")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(() => onDelete(a.id))}
                    aria-label={tr("ลบที่อยู่นี้", "Delete this address")}
                    className="min-h-[44px] inline-flex items-center gap-1 text-sm font-medium text-danger hover:underline underline-offset-4 disabled:opacity-50 cursor-pointer"
                  >
                    <TrashIcon className="w-4 h-4" />
                    {tr("ลบ", "Delete")}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}
      <p className="text-sm text-muted-foreground">
        {tr("เก็บได้สูงสุด 5 ที่อยู่ ที่อยู่ใหม่จะถูกบันทึกให้เองหลังสั่งซื้อ", "Up to 5 addresses are kept. A new address is saved automatically after you order.")}
      </p>
    </div>
  );
}
