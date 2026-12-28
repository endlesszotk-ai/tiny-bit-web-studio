"use client";

// Copied as is from Line-direct-order @ 3aad793 web/src/components/MemberView.tsx
// (only the import paths point into the demo folder). See ../SOURCE.md.

import { ListSkeleton } from "@/demos/line-ordering/components/Skeletons";
import React, { useEffect, useState } from "react";
import {
  BAHT_PER_POINT,
  COUPON_BAHT,
  POINTS_PER_COUPON,
  fetchLoyalty,
  joinLoyalty,
  redeemLoyaltyReward,
  renewMembership,
  type LoyaltyState,
} from "@/demos/line-ordering/lib/customer-loyalty/client";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";
import { numberLocale } from "@/demos/line-ordering/lib/i18n/language";

type State = { status: "loading" } | { status: "error" } | { status: "ready"; data: LoyaltyState };

const KIND_TEXT: Record<string, [string, string]> = {
  EARN: ["ได้รับแต้ม", "Points earned"],
  REVERSE: ["หักแต้มคืน (คืนเงิน)", "Points returned (refund)"],
  REDEEM: ["แลกคูปอง", "Coupon redeemed"],
  ADJUST: ["ร้านปรับแต้ม", "Adjusted by the shop"],
  RETURN: ["คืนแต้ม (ยกเลิกคูปองหลังคืนเงิน)", "Points returned (coupon cancelled after refund)"],
  FORFEIT: ["แต้มหมดเมื่อสิ้นสุดสมาชิก", "Points forfeited (membership ended)"],
};

/** Member page: points, coupons and history of the signed-in LINE customer. */
export function MemberView(props: { signedIn: boolean; onUseCoupon: (code: string) => void }) {
  const { lang, tr } = useLanguage();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!props.signedIn) return;
    let cancelled = false;
    fetchLoyalty().then((r) => {
      if (!cancelled) setState(r.ok ? { status: "ready", data: r.state } : { status: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [props.signedIn, attempt]);

  if (!props.signedIn) {
    return (
      <p role="status" className="max-w-md mx-auto w-full px-4 py-16 text-center text-sm text-muted-foreground">
        {tr("กรุณาเปิดร้านผ่าน LINE เพื่อดูข้อมูลสมาชิกของคุณ", "Please open the shop in LINE to see your membership.")}
      </p>
    );
  }
  if (state.status === "loading") {
    return (
      <ListSkeleton label={tr("กำลังโหลดข้อมูลสมาชิก…", "Loading your membership…")} />
    );
  }
  if (state.status === "error") {
    return (
      <div className="max-w-md mx-auto w-full px-4 py-16 text-center">
        <p role="alert" className="text-sm text-danger-strong mb-4">{tr("โหลดข้อมูลสมาชิกไม่สำเร็จ", "Your membership could not be loaded.")}</p>
        <button type="button" onClick={() => { setState({ status: "loading" }); setAttempt((n) => n + 1); }} className="min-h-[48px] px-6 rounded-xl bg-brand text-white text-sm font-medium cursor-pointer">
          {tr("ลองใหม่", "Retry")}
        </button>
      </div>
    );
  }

  const data = state.data;

  async function join() {
    setBusy(true);
    setMessage(null);
    const r = await joinLoyalty();
    setBusy(false);
    if (r.ok) setState({ status: "ready", data: r.state });
    else setMessage(tr("สมัครสมาชิกไม่สำเร็จ กรุณาลองใหม่", "Could not sign you up. Please try again."));
  }

  async function keepAccount() {
    setBusy(true);
    setMessage(null);
    const r = await renewMembership();
    setBusy(false);
    if (r.ok) {
      setState({ status: "ready", data: r.state });
      setMessage(tr("เก็บบัญชีของคุณไว้อีก 2 ปีแล้ว", "Your account is kept for another 2 years."));
    } else setMessage(tr("ทำรายการไม่สำเร็จ กรุณาลองใหม่", "Something went wrong. Please try again."));
  }

  async function redeem() {
    setBusy(true);
    setMessage(null);
    const r = await redeemLoyaltyReward();
    setBusy(false);
    setConfirming(false);
    if (r.ok) {
      setState({ status: "ready", data: r.state });
      setMessage(tr("แลกคูปองสำเร็จ ใช้ได้ตอนสั่งซื้อครั้งถัดไป", "Coupon redeemed. Use it on your next order."));
    } else if (r.code === "INSUFFICIENT_POINTS") {
      setMessage(tr("แต้มไม่พอสำหรับแลกคูปอง", "Not enough points to redeem a coupon."));
    } else {
      setMessage(tr("แลกคูปองไม่สำเร็จ กรุณาลองใหม่", "The coupon could not be redeemed. Please try again."));
    }
  }

  if (!data.is_member) {
    return (
      <section aria-label={tr("สมาชิก", "Membership")} className="max-w-md mx-auto w-full px-4 py-8 space-y-4">
        <div className="rounded-2xl border border-border-subtle bg-white p-5 space-y-3">
          <h2 className="font-semibold text-base">{tr("สมัครสมาชิกสะสมแต้ม", "Join the points club")}</h2>
          <p className="text-sm text-body-foreground">
            {tr(
              `ทุก ${BAHT_PER_POINT} บาท ได้ 1 แต้ม (ไม่รวมค่าส่ง) สะสมครบ ${POINTS_PER_COUPON} แต้ม แลกเป็นส่วนลด ${COUPON_BAHT} บาทสำหรับออเดอร์ถัดไป แต้มไม่หมดอายุขณะที่บัญชียังใช้งานอยู่ (ดูนโยบายความเป็นส่วนตัว)`,
              `Earn 1 point for every ฿${BAHT_PER_POINT} (delivery excluded). ${POINTS_PER_COUPON} points = ฿${COUPON_BAHT} off your next order. Points do not expire while your account is active (see the privacy notice).`,
            )}
          </p>
          <p className="text-sm text-muted-foreground">{tr("ระบบจำสมาชิกจากบัญชี LINE ที่คุณใช้เข้าสู่ระบบ", "Your membership is tied to the LINE account you signed in with.")}</p>
          {message ? <p role="alert" className="text-sm text-danger-strong">{message}</p> : null}
          <button type="button" disabled={busy} onClick={join} className="w-full min-h-[48px] rounded-xl bg-brand text-white text-sm font-medium disabled:opacity-50 cursor-pointer">
            {busy ? tr("กำลังสมัคร…", "Signing up…") : tr("สมัครสมาชิก (ฟรี)", "Join (free)")}
          </button>
        </div>
      </section>
    );
  }

  const canRedeem = data.balance >= POINTS_PER_COUPON;
  const available = data.rewards.filter((r) => r.status === "AVAILABLE");
  const used = data.rewards.filter((r) => r.status === "USED");
  const when = (iso: string) =>
    new Date(iso).toLocaleDateString(numberLocale(lang), { dateStyle: "medium", timeZone: "Asia/Bangkok" });

  return (
    <section aria-label={tr("สมาชิก", "Membership")} className="max-w-md mx-auto w-full px-4 py-5 space-y-4">
      <div className="rounded-2xl bg-linen border border-beige text-foreground p-5">
        <p className="text-sm text-muted-foreground">{tr("แต้มสะสมของคุณ", "Your points")}</p>
        <p className="text-4xl font-bold tabular-nums text-brand">{data.balance}</p>
        <p className="text-sm mt-2 text-body-foreground">
          {canRedeem
            ? tr(`แลกคูปองลด ${COUPON_BAHT} บาทได้แล้ว`, `You can redeem a ฿${COUPON_BAHT} coupon now`)
            : tr(`อีก ${POINTS_PER_COUPON - Math.max(0, data.balance)} แต้ม แลกคูปองลด ${COUPON_BAHT} บาท`, `${POINTS_PER_COUPON - Math.max(0, data.balance)} more points for a ฿${COUPON_BAHT} coupon`)}
        </p>
        <div
          role="progressbar"
          aria-label={tr("ความคืบหน้าแต้มสะสม", "Points progress")}
          aria-valuemin={0}
          aria-valuemax={POINTS_PER_COUPON}
          aria-valuenow={Math.min(POINTS_PER_COUPON, Math.max(0, data.balance))}
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-beige/60"
        >
          <div
            className="h-full rounded-full bg-matcha transition-[width] duration-500"
            style={{ width: `${Math.min(100, Math.max(0, (data.balance / POINTS_PER_COUPON) * 100))}%` }}
          />
        </div>
        <p className="mt-1 text-sm text-muted-foreground tabular-nums">
          {Math.min(POINTS_PER_COUPON, Math.max(0, data.balance))}/{POINTS_PER_COUPON} {tr("แต้ม", "points")}
        </p>
      </div>

      {message ? <p role="status" className="text-sm text-brand">{message}</p> : null}

      {confirming ? (
        <div role="alertdialog" aria-label={tr("ยืนยันการแลกคูปอง", "Confirm redeeming")} className="rounded-2xl border border-warning-line bg-warning-soft/60 p-4 space-y-3">
          <p className="text-sm">{tr(`ใช้ ${POINTS_PER_COUPON} แต้ม แลกคูปองส่วนลด ${COUPON_BAHT} บาท?`, `Use ${POINTS_PER_COUPON} points for a ฿${COUPON_BAHT} coupon?`)}</p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={redeem} className="flex-1 min-h-[48px] rounded-xl bg-brand text-white text-sm font-medium disabled:opacity-50 cursor-pointer">
              {busy ? tr("กำลังแลก…", "Redeeming…") : tr("ยืนยัน", "Confirm")}
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="flex-1 min-h-[48px] rounded-xl border border-border-strong bg-white text-sm font-medium cursor-pointer">
              {tr("ยกเลิก", "Cancel")}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={!canRedeem || busy} onClick={() => { setMessage(null); setConfirming(true); }} className="w-full min-h-[48px] rounded-xl bg-brand text-white text-sm font-medium disabled:opacity-40 cursor-pointer">
          {tr(`แลกคูปองลด ${COUPON_BAHT} บาท (${POINTS_PER_COUPON} แต้ม)`, `Redeem a ฿${COUPON_BAHT} coupon (${POINTS_PER_COUPON} points)`)}
        </button>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">{tr("คูปองของฉัน", "My coupons")}</h3>
        {available.length === 0 ? <p className="text-sm text-muted-foreground">{tr("ยังไม่มีคูปองที่ใช้ได้", "No coupons available.")}</p> : null}
        <ul className="space-y-2">
          {available.map((r) => (
            <li key={r.id} className="rounded-2xl border border-dashed border-brand-border bg-brand-soft px-4 py-3 flex items-center justify-between gap-3">
              <span>
                <span className="block text-xl font-bold tabular-nums text-brand">{tr(`ลด ฿${r.discount_satang / 100}`, `฿${r.discount_satang / 100} off`)}</span>
                <span className="block text-sm text-muted-foreground">{tr("ใช้ได้ 1 ครั้ง", "One use")} · <span className="font-mono">{r.code}</span></span>
              </span>
              <button type="button" onClick={() => props.onUseCoupon(r.code)} className="min-h-[44px] px-4 rounded-xl bg-brand text-white text-sm font-medium cursor-pointer">
                {tr("ใช้คูปอง", "Use")}
              </button>
            </li>
          ))}
        </ul>
        {used.length > 0 ? (
          <p className="text-sm text-muted-foreground">{tr(`ใช้แล้ว ${used.length} ใบ`, `${used.length} coupon(s) already used`)}</p>
        ) : null}
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">{tr("ประวัติแต้ม", "Points history")}</h3>
        {data.history.length === 0 ? <p className="text-sm text-muted-foreground">{tr("ยังไม่มีรายการ", "Nothing yet.")}</p> : null}
        <ul className="divide-y divide-divider rounded-2xl border border-border-subtle bg-white">
          {data.history.map((h, i) => (
            <li key={`${h.created_at}-${i}`} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
              <span>
                <span className="block">{tr(KIND_TEXT[h.kind]?.[0] ?? h.kind, KIND_TEXT[h.kind]?.[1] ?? h.kind)}{h.order_number ? ` · #${h.order_number}` : ""}</span>
                <span className="block text-sm text-muted-foreground">{when(h.created_at)}</span>
              </span>
              <span className={`tabular-nums font-semibold ${h.points < 0 ? "text-danger-strong" : "text-brand"}`}>{h.points > 0 ? `+${h.points}` : h.points}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl border border-border-subtle bg-white p-4 space-y-2">
        <p className="text-sm text-muted-foreground">
          {tr(
            "หากไม่มีการสั่งซื้อนาน 2 ปี บัญชีและแต้มสะสมจะถูกลบตามนโยบายความเป็นส่วนตัว (เราจะเตือนทาง LINE ก่อน 30 วัน)",
            "If there is no order for 2 years, your account and points are deleted under the privacy notice (we warn you in LINE 30 days before).",
          )}
        </p>
        <button type="button" disabled={busy} onClick={keepAccount} className="w-full min-h-[48px] rounded-xl border border-brand text-brand bg-white text-sm font-medium disabled:opacity-50 cursor-pointer">
          {tr("เก็บบัญชีของฉันไว้", "Keep my account")}
        </button>
      </div>
    </section>
  );
}
