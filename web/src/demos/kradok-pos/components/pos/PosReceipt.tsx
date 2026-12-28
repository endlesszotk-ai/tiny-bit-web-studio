"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { formatBaht } from "@/demos/line-ordering/lib/format";
import { ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL, SERVICE_MODE_LABEL, queueText } from "@/demos/kradok-pos/lib/pos/labels";
import type { PosOrderDetail, PosReceiptInfo } from "@/demos/kradok-pos/lib/pos/types";

export type PrintKind = "RECEIPT" | "KOT";

const PRINT_CSS = `
.pos-print-root { display: none; }
@page { size: 80mm auto; margin: 3mm; }
@media print {
  body > *:not(.pos-print-root) { display: none !important; }
  .pos-print-root { display: block !important; width: 74mm; margin: 0 auto; color: #000; background: #fff; font-size: 12px; line-height: 1.35; }
}
`;

function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" });
}

function Rule() {
  return <hr style={{ border: 0, borderTop: "1px dashed #000", margin: "6px 0" }} />;
}

function Row({ left, right, bold }: { left: string; right: string; bold?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontWeight: bold ? 700 : 400 }}>
      <span>{left}</span>
      <span>{right}</span>
    </div>
  );
}

/** 80 mm customer receipt. Not a tax invoice. Every amount comes from the server's order snapshot. */
export function ReceiptView({ order, info }: { order: PosOrderDetail; info: PosReceiptInfo }) {
  return (
    <div>
      {info.shop_name ? <div style={{ textAlign: "center", fontWeight: 700, fontSize: 16 }}>{info.shop_name}</div> : null}
      {info.address ? <div style={{ textAlign: "center" }}>{info.address}</div> : null}
      <div style={{ textAlign: "center" }}>ใบเสร็จรับเงิน (ไม่ใช่ใบกำกับภาษี)</div>
      <Rule />
      <Row left={`ออเดอร์ #${order.order_number}`} right={`คิว ${queueText(order.queue_number)}`} bold />
      <div>{dateTime(order.created_at)}</div>
      <div>
        {order.channel_name}
        {order.service_mode ? ` · ${SERVICE_MODE_LABEL[order.service_mode] ?? order.service_mode}` : ""}
      </div>
      {order.external_reference ? <div>เลขอ้างอิง: {order.external_reference}</div> : null}
      <Rule />
      {order.lines.map((line, i) => (
        <div key={i} style={{ marginBottom: 4 }}>
          <Row left={`${line.quantity} × ${line.product_name}`} right={formatBaht(line.line_total_satang)} />
          {line.options.map((o, j) => (
            <div key={j} style={{ paddingLeft: 12 }}>
              {o.option_name}
              {o.additional_price_satang > 0 ? ` (+${formatBaht(o.additional_price_satang)})` : ""}
            </div>
          ))}
          {line.note ? <div style={{ paddingLeft: 12 }}>หมายเหตุ: {line.note}</div> : null}
        </div>
      ))}
      <Rule />
      <Row left="ยอดสินค้า" right={formatBaht(order.item_subtotal_satang)} />
      {order.discount_satang > 0 ? <Row left={`ส่วนลด${order.promo_code ? ` (${order.promo_code})` : ""}`} right={`-${formatBaht(order.discount_satang)}`} /> : null}
      <Row left="ยอดสุทธิ" right={formatBaht(order.total_satang)} bold />
      <Rule />
      <Row left="ชำระโดย" right={order.payment_method ? (PAYMENT_METHOD_LABEL[order.payment_method] ?? order.payment_method) : "—"} />
      {order.payment_method === "CASH" && order.amount_received_satang != null ? (
        <>
          <Row left="รับเงิน" right={formatBaht(order.amount_received_satang)} />
          <Row left="เงินทอน" right={formatBaht(order.change_satang ?? 0)} />
        </>
      ) : null}
      <Row left="สถานะ" right={order.payment_status === "PAID" ? "ชำระแล้ว" : (ORDER_STATUS_LABEL[order.status] ?? order.status)} />
      <Rule />
      <div style={{ textAlign: "center" }}>{info.footer ?? "ขอบคุณที่อุดหนุน"}</div>
    </div>
  );
}

/** Kitchen order ticket: the queue number first, big, then what to make. No prices. */
export function KotView({ order }: { order: PosOrderDetail }) {
  return (
    <div>
      <div style={{ textAlign: "center", fontSize: 34, fontWeight: 700, lineHeight: 1.1 }}>{queueText(order.queue_number)}</div>
      <div style={{ textAlign: "center", fontWeight: 700 }}>
        {order.channel_name} · {order.service_mode ? (SERVICE_MODE_LABEL[order.service_mode] ?? order.service_mode) : "—"}
      </div>
      <div style={{ textAlign: "center" }}>
        ออเดอร์ #{order.order_number} · {dateTime(order.created_at)}
      </div>
      {order.external_reference ? <div style={{ textAlign: "center" }}>อ้างอิง: {order.external_reference}</div> : null}
      <Rule />
      {order.lines.map((line, i) => (
        <div key={i} style={{ marginBottom: 6 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>
            {line.quantity} × {line.product_name}
          </div>
          {line.options.map((o, j) => (
            <div key={j} style={{ paddingLeft: 12 }}>
              – {o.option_name}
            </div>
          ))}
          {line.note ? <div style={{ paddingLeft: 12, fontWeight: 700 }}>** {line.note}</div> : null}
        </div>
      ))}
    </div>
  );
}

/**
 * Browser printing (no hardware integration): the ticket is rendered in a hidden root that only
 * the print stylesheet shows, then `window.print()` opens the system dialog.
 */
export function usePosPrint() {
  const [job, setJob] = useState<{ order: PosOrderDetail; kind: PrintKind; info: PosReceiptInfo } | null>(null);

  useEffect(() => {
    if (!job) return;
    const done = () => setJob(null);
    window.addEventListener("afterprint", done);
    // Wait one frame so the hidden root is in the document before the dialog opens.
    const frame = requestAnimationFrame(() => window.print());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("afterprint", done);
    };
  }, [job]);

  const print = useCallback((order: PosOrderDetail, kind: PrintKind, info: PosReceiptInfo) => setJob({ order, kind, info }), []);

  const root =
    job && typeof document !== "undefined"
      ? createPortal(
          <div className="pos-print-root" aria-hidden="true">
            <style>{PRINT_CSS}</style>
            {job.kind === "KOT" ? <KotView order={job.order} /> : <ReceiptView order={job.order} info={job.info} />}
          </div>,
          document.body,
        )
      : null;

  return { print, printRoot: root };
}
