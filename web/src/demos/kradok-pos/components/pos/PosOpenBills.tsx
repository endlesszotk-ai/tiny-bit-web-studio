"use client";

import React, { useEffect, useState } from "react";

import { useAdminConfirm } from "@/demos/kradok-pos/components/admin/AdminConfirmSheet";
import { primaryButton, secondaryButton } from "@/demos/kradok-pos/components/admin/admin-form-ui";
import { formatBaht } from "@/demos/line-ordering/lib/format";
import { SERVICE_MODE_LABEL } from "@/demos/kradok-pos/lib/pos/labels";
import { deviceStorage, parkedEstimate, readParkedCarts, removeParkedCart, type ParkedCart } from "@/demos/kradok-pos/lib/pos/parked-carts";
import type { PosChannel, PosOrderDetail } from "@/demos/kradok-pos/lib/pos/types";

import { PosQueuePanel } from "./PosQueuePanel";
import type { PrintKind } from "./PosReceipt";

const TIME = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });

/**
 * "บิลที่เปิดอยู่" (Owner answer Q4): carts parked on this device, and counter orders sent but
 * not paid yet. A parked cart holds only menu choices (no phone, name or member); it is put
 * back on the sale screen and the server prices it again when it is sent.
 */
export function PosOpenBills(props: {
  channels: PosChannel[];
  hasTicket: boolean;
  /** The sale screen's bill is being sent: no parked bill can be opened until it ends. */
  sending: boolean;
  /** The sale screen's last send got no answer and the queue is not checked yet (unanswered key or queue check); opening another bill drops it. */
  unanswered: boolean;
  onRestore: (cart: ParkedCart) => void;
  onPrint: (order: PosOrderDetail, kind: PrintKind) => void;
}) {
  const { channels, hasTicket, sending, unanswered, onRestore, onPrint } = props;
  const { confirm, dialog } = useAdminConfirm();
  const [parked, setParked] = useState<ParkedCart[] | null>(null);
  const known = new Set(channels.map((c) => c.code));

  useEffect(() => {
    // DEMO CHANGE: the real eslint-disable comment for react-hooks/set-state-in-effect is left out (rule not in this repo's config). Read the device's parked carts once shown.
    setParked(readParkedCarts(deviceStorage()));
  }, []);

  async function restore(cart: ParkedCart) {
    if (sending) return;
    if (
      unanswered &&
      !(await confirm({
        title: "บิลที่ส่งล่าสุดยังไม่ได้รับคำตอบ",
        message: "ร้านอาจบันทึกบิลนั้นไว้แล้ว ดูในคิวออเดอร์ก่อน ถ้าเปิดบิลนี้ บิลก่อนหน้าจะถูกแทน ระบบจะไม่เตือนและไม่กันบันทึกซ้ำให้บิลนั้นอีก",
        confirmLabel: "ดูแล้ว เปิดบิลนี้",
        tone: "danger",
      }))
    )
      return;
    if (hasTicket && !(await confirm({ title: "เปิดบิลที่พักไว้", message: "ตะกร้าที่หน้าขายตอนนี้จะถูกแทนด้วยบิลนี้", confirmLabel: "เปิดบิลนี้" }))) return;
    onRestore(cart);
  }

  async function remove(cart: ParkedCart) {
    if (!(await confirm({ title: "ลบบิลที่พักไว้", message: "บิลนี้ยังไม่ได้ส่งไปที่ร้าน ลบแล้วเอากลับไม่ได้", confirmLabel: "ลบบิล", tone: "danger" }))) return;
    setParked(removeParkedCart(deviceStorage(), cart.id));
  }

  return (
    <div className="space-y-8">
      {dialog}
      <section aria-labelledby="parked-title" className="space-y-3">
        <div>
          <h2 id="parked-title" className="text-lg font-semibold">
            บิลที่พักไว้ในเครื่องนี้
          </h2>
          <p className="text-base text-muted-foreground">ยังไม่ได้ส่งไปที่ร้าน เห็นเฉพาะเครื่องนี้ ราคาจะคิดใหม่ตอนส่ง</p>
        </div>
        {sending ? <p role="status" className="rounded-xl bg-info-soft px-4 py-3 text-base text-info">กำลังส่งบิลที่หน้าขาย รอให้ส่งเสร็จก่อนจึงจะเปิดบิลที่พักไว้ได้</p> : null}
        {parked === null ? <p role="status" className="text-base text-muted-foreground">กำลังโหลด…</p> : null}
        {parked && parked.length === 0 ? (
          <p className="rounded-2xl border border-border-subtle bg-white p-5 text-base text-muted-foreground">ไม่มีบิลที่พักไว้ กด &quot;พักบิล&quot; ที่ตะกร้าเพื่อเก็บบิลไว้ก่อน</p>
        ) : null}
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {(parked ?? []).map((cart) => {
            const usable = known.has(cart.channel_code);
            return (
              <li key={cart.id} className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-white p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-lg font-semibold">{cart.channel_name}</p>
                  <p className="text-base text-muted-foreground">{TIME.format(new Date(cart.parked_at))}</p>
                </div>
                <p className="text-base text-muted-foreground">
                  {SERVICE_MODE_LABEL[cart.service_mode]} · {cart.lines.reduce((n, l) => n + l.quantity, 0)} รายการ · ประมาณ {formatBaht(parkedEstimate(cart))}
                </p>
                <ul className="space-y-1 text-base">
                  {cart.lines.slice(0, 4).map((line, i) => (
                    <li key={i} className="truncate">
                      {line.quantity} × {line.name}
                    </li>
                  ))}
                  {cart.lines.length > 4 ? <li className="text-muted-foreground">และอีก {cart.lines.length - 4} รายการ</li> : null}
                </ul>
                {cart.pending_key ? <p className="rounded-xl bg-danger-soft px-3 py-2 text-base text-danger-strong">บิลนี้ส่งแล้วไม่ได้รับคำตอบ ร้านอาจบันทึกไว้แล้ว ดูในคิวออเดอร์ก่อนส่ง</p> : null}
                {!usable ? <p className="text-base text-danger-strong">ช่องทางขายนี้ปิดแล้ว เปิดบิลนี้ไม่ได้</p> : null}
                <div className="mt-auto flex gap-2">
                  <button type="button" disabled={!usable || sending} onClick={() => void restore(cart)} className={`${primaryButton} min-h-[52px] flex-1`}>
                    เปิดบิลนี้
                  </button>
                  <button type="button" onClick={() => void remove(cart)} className={`${secondaryButton} min-h-[52px]`}>
                    ลบ
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="unpaid-title" className="space-y-3">
        <div>
          <h2 id="unpaid-title" className="text-lg font-semibold">
            ส่งแล้ว รอชำระ
          </h2>
          <p className="text-base text-muted-foreground">ออเดอร์หน้าร้านที่ส่งเข้าครัวแล้วแต่ยังไม่ได้รับเงิน</p>
        </div>
        <PosQueuePanel channels={channels} active initialFilter="AWAITING_PAYMENT" filters={["AWAITING_PAYMENT"]} counterOnly label="บิลที่ส่งแล้วรอชำระ" onPrint={onPrint} />
      </section>
    </div>
  );
}
