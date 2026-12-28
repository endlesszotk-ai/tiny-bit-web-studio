"use client";

import React, { useCallback, useEffect, useState } from "react";

import { PosOpenBills } from "@/demos/kradok-pos/components/pos/PosOpenBills";
import { PosQueuePanel } from "@/demos/kradok-pos/components/pos/PosQueuePanel";
import { usePosPrint } from "@/demos/kradok-pos/components/pos/PosReceipt";
import { EMPTY_TICKET, PosSale, type PosTicket } from "@/demos/kradok-pos/components/pos/PosSale";
import { PosShiftPanel } from "@/demos/kradok-pos/components/pos/PosShiftPanel";
import { PosShell } from "@/demos/kradok-pos/components/pos/shell/PosShell";
import {
  buildShellNav,
  firstShellScreen,
  POS_CHECK_TIMEOUT_MS,
  posAvailabilityFromStatus,
  sectionOfScreen,
  shellScreens,
  type PosAvailability,
  type ShellScreenId,
  type ShellSection,
  type ShellSectionId,
} from "@/demos/kradok-pos/components/pos/shell/shell-nav";
import { describeAdminFailure, fetchStaffSession, type StaffSession } from "@/demos/kradok-pos/lib/admin-catalog/client";
import { fetchPosSession, type PosSessionDto } from "@/demos/kradok-pos/lib/pos/client";
import { describePosFailure } from "@/demos/kradok-pos/lib/pos/labels";
import { openParkedBill, ticketHasUncheckedSend, ticketLocked } from "@/demos/kradok-pos/lib/pos/ticket";
import { DEMO_STAFF_NAME } from "@/demos/kradok-pos/lib/demo-server/server";

/**
 * DEMO CHANGE: the real `components/admin/AdminApp.tsx` with `entry="pos"`, cut down to what this
 * demo step shows (see SOURCE.md). Kept: the staff check, the POS module check, the shell with its
 * sections and the counter ticket that lives in the page. Left out: sign-in and sign-out, every
 * back-office screen, the LINE order pause switch and bell, the old `/pos?view=` links (and the
 * queue filter they carried), the round history and review, and delivery.
 */

type GateState =
  | { status: "loading" }
  | { status: "denied"; message: string }
  | { status: "error"; message: string }
  | { status: "ready"; session: StaffSession };

const ROLE_LABEL: Record<StaffSession["role"], string> = {
  OWNER: "เจ้าของร้าน",
  MANAGER: "ผู้จัดการ",
  STAFF: "พนักงาน",
};

/** Screens drawn edge to edge (no page padding or heading): the sale screen has its own layout. */
const FULL_BLEED: readonly ShellScreenId[] = ["posSell"];
/** Screens that draw their own heading (the real list also has the delivery queue and the round). */
const NO_HEADING: readonly ShellScreenId[] = ["orders", "posSell", "posShift"];

/**
 * DEMO CHANGE: the screens the demo has (หน้าขาย, คิวออเดอร์, บิลที่เปิดอยู่, ประวัติใบเสร็จ,
 * รอบปัจจุบัน). The real menu for a staff member also lists the delivery screens, which are not
 * part of the demo.
 */
const DEMO_SCREENS: readonly ShellScreenId[] = ["posSell", "posQueue", "posOpenBills", "posReceipts", "posShift"];

function demoSections(sections: ShellSection[]): ShellSection[] {
  return sections.map((s) => ({ ...s, items: s.items.filter((i) => DEMO_SCREENS.includes(i.id)) })).filter((s) => s.items.length > 0);
}

export function DemoPosApp() {
  const [gate, setGate] = useState<GateState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [screen, setScreen] = useState<ShellScreenId>("posSell");
  const [lastScreen, setLastScreen] = useState<Partial<Record<ShellSectionId, ShellScreenId>>>({});
  const [pos, setPos] = useState<PosAvailability>("checking");
  const [posAttempt, setPosAttempt] = useState(0);
  const [posSession, setPosSession] = useState<PosSessionDto | null>(null);
  const [posMessage, setPosMessage] = useState<string | null>(null);
  const [ticket, setTicket] = useState<PosTicket>(EMPTY_TICKET);
  const { print, printRoot } = usePosPrint();

  useEffect(() => {
    let cancelled = false;
    fetchStaffSession().then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setGate({ status: "ready", session: result.value });
      } else if (result.status === 403) {
        setGate({ status: "denied", message: describeAdminFailure(result) });
      } else {
        // DEMO CHANGE: no sign-in page to go back to; a 401 shows the message like any error.
        setGate({ status: "error", message: describeAdminFailure(result) });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Whether the POS module is usable by this person (same check as the real page).
  const canUsePos = gate.status === "ready" && gate.session.permissions.includes("use_pos");
  const checkPos = gate.status === "ready";
  useEffect(() => {
    if (!checkPos) return;
    let cancelled = false;
    setPos("checking");
    const timer = setTimeout(() => {
      if (!cancelled) setPos((p) => (p === "checking" ? "unknown" : p));
    }, POS_CHECK_TIMEOUT_MS);
    fetchPosSession().then((result) => {
      clearTimeout(timer);
      if (cancelled) return;
      if (result.ok) setPosSession(result.value);
      setPosMessage(result.ok ? null : result.status === 404 ? "ระบบขายหน้าร้านยังไม่เปิดใช้งาน" : result.status === 403 ? describeAdminFailure(result) : describePosFailure(result));
      setPos(posAvailabilityFromStatus(result));
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [checkPos, posAttempt]);

  /** After a sale or a round change: reload the POS session. */
  const [posRefreshError, setPosRefreshError] = useState<string | null>(null);
  const refreshPos = useCallback(async (): Promise<boolean> => {
    const result = await fetchPosSession();
    if (result.ok) {
      setPosSession(result.value);
      setPosRefreshError(null);
      return true;
    }
    if (result.status === 404 || result.status === 403) {
      setPosMessage(result.status === 404 ? "ระบบขายหน้าร้านยังไม่เปิดใช้งาน" : describeAdminFailure(result));
      setPosRefreshError(null);
      setPos("off");
    } else {
      setPosRefreshError(`โหลดสถานะรอบการขายใหม่ไม่สำเร็จ หน้าจออาจยังแสดงข้อมูลเก่า (${describePosFailure(result)})`);
    }
    return false;
  }, []);

  if (gate.status === "loading") {
    return (
      <main className="min-h-screen flex items-center justify-center bg-background text-sm text-muted-foreground">
        <p role="status">กำลังตรวจสอบสิทธิ์…</p>
      </main>
    );
  }

  if (gate.status !== "ready") {
    return (
      <main className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="max-w-sm text-center space-y-4">
          <p role="alert" className="text-base text-danger-strong">{gate.message}</p>
          {gate.status === "error" ? (
            <button
              type="button"
              onClick={() => {
                setGate({ status: "loading" });
                setAttempt((n) => n + 1);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-brand text-white text-sm font-medium cursor-pointer"
            >
              ลองใหม่
            </button>
          ) : null}
        </div>
      </main>
    );
  }

  if (!(canUsePos && pos === "on")) {
    const checking = pos === "checking";
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-sm space-y-4 text-center">
          {checking ? (
            <p role="status" className="text-lg text-muted-foreground">
              กำลังเปิดหน้าขาย…
            </p>
          ) : (
            <p role="alert" className="text-lg text-danger-strong">
              {posMessage ?? (pos === "off" ? "ระบบขายหน้าร้านยังไม่เปิดใช้งาน" : "ตรวจสถานะระบบขายหน้าร้านไม่สำเร็จ")}
            </p>
          )}
          {pos === "unknown" ? (
            <button type="button" onClick={() => setPosAttempt((n) => n + 1)} className="min-h-[52px] cursor-pointer rounded-xl bg-brand px-5 text-base font-semibold text-white">
              ลองใหม่
            </button>
          ) : null}
        </div>
      </main>
    );
  }

  const { session } = gate;
  const posState: PosAvailability = canUsePos ? pos : "off";
  const sections = demoSections(buildShellNav(session.permissions, posState));
  const allScreens = shellScreens(sections);
  const activeScreen: ShellScreenId | undefined = allScreens.some((t) => t.id === screen) ? screen : firstShellScreen(sections);
  const activeSection = activeScreen ? sectionOfScreen(sections, activeScreen) : undefined;
  const posOn = posState === "on" ? posSession : null;
  const printOrder = (order: Parameters<typeof print>[0], kind: Parameters<typeof print>[1]) => {
    if (posOn) print(order, kind, posOn.receipt);
  };
  // DEMO CHANGE: the sample staff member's name in place of the signed-in email.
  const identity = `${ROLE_LABEL[session.role]} · ${DEMO_STAFF_NAME}`;

  function selectScreen(id: ShellScreenId) {
    setScreen(id);
    const owner = sectionOfScreen(sections, id);
    if (owner) setLastScreen((m) => ({ ...m, [owner]: id }));
  }

  function selectSection(id: ShellSectionId) {
    const items = (sections.find((s) => s.id === id)?.items ?? []).map((i) => i.id);
    const remembered = lastScreen[id];
    const target = items.find((i) => i === remembered) ?? items[0];
    if (target) selectScreen(target);
  }

  return (
    <PosShell
      sections={sections}
      activeSection={activeSection}
      activeScreen={activeScreen}
      onSelectSection={selectSection}
      onSelectScreen={selectScreen}
      storeStatus={null}
      bell={null}
      pos={posState}
      onRetryPos={() => setPosAttempt((n) => n + 1)}
      identity={identity}
      signingOut={false}
      fullBleed={activeScreen ? FULL_BLEED.includes(activeScreen) : false}
    >
      {printRoot}
      {posOn && posRefreshError ? (
        <div role="alert" className="mx-3 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-danger-soft px-4 py-3 text-base text-danger-strong sm:mx-6">
          <span>{posRefreshError}</span>
          <button type="button" onClick={() => void refreshPos()} className="min-h-[52px] cursor-pointer rounded-xl border border-border-strong bg-white px-5 text-base font-medium text-foreground">
            ลองใหม่
          </button>
        </div>
      ) : null}
      <main className={`min-w-0 ${activeScreen && FULL_BLEED.includes(activeScreen) ? "lg:flex lg:min-h-0 lg:flex-1 lg:flex-col" : ""}`}>
        {activeScreen && !NO_HEADING.includes(activeScreen) ? <h1 className="mb-4 font-display text-xl font-semibold">{allScreens.find((t) => t.id === activeScreen)?.label}</h1> : null}
        {posOn && activeScreen === "posSell" ? (
          <PosSale session={posOn} staffId={session.user_id} ticket={ticket} setTicket={setTicket} onSessionChanged={refreshPos} onOpenShift={() => selectScreen("posShift")} onOpenBills={() => selectScreen("posOpenBills")} onOpenQueue={() => selectScreen("posQueue")} onPrint={printOrder} />
        ) : null}
        {/* DEMO CHANGE: no link to the delivery screen (not part of the demo), so the queue shows its LINE note without it. */}
        {posOn && activeScreen === "posQueue" ? <PosQueuePanel channels={posOn.channels} active label="คิวออเดอร์" onPrint={printOrder} /> : null}
        {posOn && activeScreen === "posOpenBills" ? (
          <PosOpenBills
            channels={posOn.channels}
            hasTicket={ticket.lines.length > 0}
            sending={ticketLocked(ticket)}
            unanswered={ticketHasUncheckedSend(ticket)}
            onPrint={printOrder}
            onRestore={(cart) => {
              // Refused while a send is in flight (the parked bill then stays on the device).
              if (ticketLocked(ticket)) return;
              setTicket((t) => openParkedBill(t, cart, { staffId: session.user_id, now: new Date() }) ?? t);
              selectScreen("posSell");
            }}
          />
        ) : null}
        {/* DEMO CHANGE: no old `/pos?view=` links, so receipt history always opens on เสร็จแล้ว (the real page opens on ยกเลิก when the link asked for it). */}
        {posOn && activeScreen === "posReceipts" ? (
          <PosQueuePanel channels={posOn.channels} active initialFilter="COMPLETED" filters={["COMPLETED", "CANCELLED", "ALL"]} counterOnly history label="ประวัติใบเสร็จ" onPrint={printOrder} />
        ) : null}
        {posOn && activeScreen === "posShift" ? <PosShiftPanel shift={posOn.current_shift} role={posOn.role} onChanged={refreshPos} onBackToSale={() => selectScreen("posSell")} /> : null}
      </main>
    </PosShell>
  );
}
