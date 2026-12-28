"use client";

/**
 * DEMO CHANGE: Unified shell for the LineQoa interactive demo.
 * Always shows the "เดโม่ · ข้อมูลจำลอง" banner and a visible "ลูกค้า" / "พนักงาน"
 * switch sharing the single in-memory demo server instance.
 */

import React, { useEffect, useRef, useState } from "react";

import { AdminBookingSlips } from "@/demos/lineqoa/components/admin/bookings/AdminBookingSlips";
import { AdminSchedule } from "@/demos/lineqoa/components/admin/bookings/AdminSchedule";
import { BookingConfirm } from "@/demos/lineqoa/components/booking/BookingConfirm";
import { BookingHome } from "@/demos/lineqoa/components/booking/BookingHome";
import { BookingPay } from "@/demos/lineqoa/components/booking/BookingPay";
import { CustomerShell } from "@/demos/lineqoa/components/booking/CustomerShell";
import { MyBookings } from "@/demos/lineqoa/components/booking/MyBookings";
import { DemoRouterProvider, useDemoPathname } from "@/demos/lineqoa/lib/demo-router";
import { LanguageProvider } from "@/demos/lineqoa/lib/i18n/LanguageProvider";

type Mode = "customer" | "staff";
type StaffTab = "slips" | "schedule";

function CustomerRoutes() {
  const pathname = useDemoPathname();
  if (pathname === "/my-bookings") return <MyBookings />;
  if (pathname === "/book/confirm") return <BookingConfirm />;
  const payMatch = /^\/book\/([^/]+)\/pay$/.exec(pathname);
  if (payMatch) return <BookingPay bookingId={decodeURIComponent(payMatch[1])} />;
  return <BookingHome />;
}

export function DemoLineQoaApp() {
  const [mode, setMode] = useState<Mode>("customer");
  const [staffTab, setStaffTab] = useState<StaffTab>("slips");
  const [slipBookingId, setSlipBookingId] = useState<string | null>(null);
  const [slipJumpKey, setSlipJumpKey] = useState(0);
  const [queueCount, setQueueCount] = useState<number | null>(null);
  const customerTabRef = useRef<HTMLButtonElement>(null);
  const staffTabRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Clear any body scroll lock left by a dialog/sheet inside the hidden side.
    document.body.style.overflow = "";
    const previousLang = mode === "staff" ? document.documentElement.lang : null;
    if (mode === "staff") {
      document.documentElement.lang = "th";
    }
    // Both sides stay mounted: ask their screens to reload what the other side changed.
    document.dispatchEvent(new Event("visibilitychange"));
    if (previousLang !== null) {
      return () => {
        document.documentElement.lang = previousLang;
      };
    }
  }, [mode, staffTab]);

  function openSlips(bookingId?: string) {
    setSlipBookingId(bookingId ?? null);
    setSlipJumpKey((k) => k + 1);
    setStaffTab("slips");
    setMode("staff");
  }

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, current: Mode) {
    let next: Mode | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      next = current === "customer" ? "staff" : "customer";
    } else if (event.key === "Home") {
      next = "customer";
    } else if (event.key === "End") {
      next = "staff";
    }
    if (!next) return;
    event.preventDefault();
    setMode(next);
    (next === "customer" ? customerTabRef : staffTabRef).current?.focus();
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Always-visible demo banner & customer/staff switch */}
      <div
        data-demo-banner
        className="sticky top-0 z-40 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-[#17181c] px-3 text-white"
      >
        <span className="truncate text-xs font-medium tracking-wide sm:text-sm">เดโม่ · ข้อมูลจำลอง</span>
        <div role="tablist" aria-label="สลับมุมมอง" className="flex shrink-0 items-center gap-1 rounded-md bg-white/10 p-0.5">
          <button
            ref={customerTabRef}
            id="lqd-tab-customer"
            type="button"
            role="tab"
            aria-selected={mode === "customer"}
            aria-controls="lqd-panel-customer"
            tabIndex={mode === "customer" ? 0 : -1}
            onClick={() => setMode("customer")}
            onKeyDown={(e) => handleTabKeyDown(e, "customer")}
            className={`min-h-11 rounded px-3 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              mode === "customer" ? "bg-white text-[#17181c]" : "text-white/85 hover:text-white"
            }`}
          >
            ลูกค้า
          </button>
          <button
            ref={staffTabRef}
            id="lqd-tab-staff"
            type="button"
            role="tab"
            aria-selected={mode === "staff"}
            aria-controls="lqd-panel-staff"
            tabIndex={mode === "staff" ? 0 : -1}
            onClick={() => setMode("staff")}
            onKeyDown={(e) => handleTabKeyDown(e, "staff")}
            className={`min-h-11 rounded px-3 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              mode === "staff" ? "bg-white text-[#17181c]" : "text-white/85 hover:text-white"
            }`}
          >
            พนักงาน
          </button>
        </div>
      </div>

      {/* Keep both panels mounted so switching preserves each side's route and typed state. */}
      <div
        id="lqd-panel-customer"
        role="tabpanel"
        aria-labelledby="lqd-tab-customer"
        hidden={mode !== "customer"}
        className={mode === "customer" ? "customer flex flex-1 flex-col" : "customer hidden"}
      >
        <DemoRouterProvider>
          <LanguageProvider>
            <CustomerShell>
              <CustomerRoutes />
            </CustomerShell>
          </LanguageProvider>
        </DemoRouterProvider>
      </div>

      <div
        id="lqd-panel-staff"
        role="tabpanel"
        aria-labelledby="lqd-tab-staff"
        hidden={mode !== "staff"}
        data-staff-shell
        className={mode === "staff" ? "flex flex-1 flex-col bg-background" : "hidden"}
      >
        <nav aria-label="เมนูพนักงาน" className="sticky top-12 z-30 border-b border-border-subtle bg-background px-4">
          <div className="flex items-center gap-5">
            <button
              type="button"
              aria-pressed={staffTab === "slips"}
              onClick={() => setStaffTab("slips")}
              className={`inline-flex min-h-[48px] items-center gap-2 border-b-2 text-base transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${
                staffTab === "slips" ? "border-brand font-bold text-brand" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              ตรวจสลิป
              {queueCount !== null && queueCount > 0 ? (
                <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-medium text-white tabular-nums">{queueCount}</span>
              ) : null}
            </button>
            <button
              type="button"
              aria-pressed={staffTab === "schedule"}
              onClick={() => setStaffTab("schedule")}
              className={`inline-flex min-h-[48px] items-center border-b-2 text-base transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${
                staffTab === "schedule" ? "border-brand font-bold text-brand" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              ตารางจอง
            </button>
          </div>
        </nav>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5">
          <div hidden={staffTab !== "slips"}>
            <AdminBookingSlips key={slipJumpKey} initialBookingId={slipBookingId} onQueueCount={setQueueCount} />
          </div>
          <div hidden={staffTab !== "schedule"}>
            <AdminSchedule onOpenSlips={openSlips} />
          </div>
        </main>
      </div>
    </div>
  );
}
