"use client";

// Copied as is from Line-direct-order @ 3aad793 web/src/components/LoyaltyInvite.tsx
// (only the import paths point into the demo folder). See ../SOURCE.md.

import React, { useEffect, useState } from "react";
import { BAHT_PER_POINT, fetchLoyalty, joinLoyalty, type LoyaltyState } from "@/demos/line-ordering/lib/customer-loyalty/client";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";

/** Shown on the payment screen once the order is PAID: invites a non-member to join and earn this order's points. */
export function LoyaltyInvite(props: { orderId: string; onOpenMember: () => void }) {
  const { tr } = useLanguage();
  const [state, setState] = useState<LoyaltyState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchLoyalty().then((r) => {
      if (!cancelled && r.ok) setState(r.state);
    });
    return () => {
      cancelled = true;
    };
  }, [props.orderId]);

  if (!state) return null;

  async function join() {
    setBusy(true);
    setFailed(false);
    const r = await joinLoyalty(props.orderId);
    setBusy(false);
    if (r.ok) setState(r.state);
    else setFailed(true);
  }

  return (
    <div className="rounded-xl border border-brand-border bg-brand-soft p-4 space-y-2">
      {state.is_member ? (
        <>
          <p className="text-sm font-semibold text-brand">{tr(`แต้มสะสมของคุณ ${state.balance} แต้ม`, `Your points: ${state.balance}`)}</p>
          <button type="button" onClick={props.onOpenMember} className="min-h-[44px] px-4 rounded-xl border border-brand text-brand text-sm font-medium bg-white cursor-pointer">
            {tr("ดูแต้มและคูปอง", "View points and coupons")}
          </button>
        </>
      ) : (
        <>
          <p className="text-sm font-semibold text-brand">{tr("สมัครสมาชิกรับแต้มจากออเดอร์นี้", "Join to earn points from this order")}</p>
          <p className="text-sm text-body-foreground">
            {tr(`ทุก ${BAHT_PER_POINT} บาท ได้ 1 แต้ม ครบ 10 แต้มแลกส่วนลด 50 บาท`, `1 point per ฿${BAHT_PER_POINT}; 10 points = ฿50 off.`)}
          </p>
          {failed ? <p role="alert" className="text-sm text-danger-strong">{tr("สมัครไม่สำเร็จ กรุณาลองใหม่", "Could not sign you up. Please try again.")}</p> : null}
          <button type="button" disabled={busy} onClick={join} className="w-full min-h-[44px] rounded-xl bg-brand text-white text-sm font-medium disabled:opacity-50 cursor-pointer">
            {busy ? tr("กำลังสมัคร…", "Signing up…") : tr("สมัครสมาชิก (ฟรี)", "Join (free)")}
          </button>
        </>
      )}
    </div>
  );
}
