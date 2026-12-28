"use client";

import React, { useState } from "react";

import { AdminSheet } from "@/demos/kradok-pos/components/admin/AdminSheet";
import {
  splitBottomBar,
  type PosAvailability,
  type ShellScreenId,
  type ShellSection,
  type ShellSectionId,
} from "@/demos/kradok-pos/components/pos/shell/shell-nav";

const ICON_PATHS: Record<ShellSectionId | "more", string> = {
  sale: "M3 4h2l2.4 10.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 1.9-1.4L21 8H6.2M10 20h.01M17 20h.01",
  delivery: "M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  members: "M3 6h18v12H3zM7 10h5M7 14h3M15 10.5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0z",
  openBills: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  receipts: "M12 7v5l3 2M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9z",
  stock: "M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8",
  shift: "M4 7h16v12H4zM8 7V4h8v3M12 11v4M10 13h4",
  catalog: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4zM9 8h6M9 12h6",
  reports: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  more: "M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z",
};

function SectionIcon({ id }: { id: ShellSectionId | "more" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICON_PATHS[id]} />
    </svg>
  );
}

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";

/**
 * Sign-out with a second confirm step, used at the bottom of the sidebar and in the phone "More"
 * sheet. `warning` says what is lost on this device (the bill on the sale screen, an unanswered
 * send) and shows in the confirm step.
 */
function SignOut(props: { identity: string; signingOut: boolean; onSignOut?: () => void; warning?: string | null }) {
  const { identity, signingOut, onSignOut, warning } = props;
  const [confirming, setConfirming] = useState(false);
  // DEMO CHANGE: the demo has no sign-in, so without `onSignOut` only who is signed in is shown.
  if (!onSignOut) return <p className="px-1 text-base text-muted-foreground break-words">{identity}</p>;
  return (
    <div className="space-y-2">
      <p className="px-1 text-base text-muted-foreground break-words">{identity}</p>
      {confirming ? (
        <div className="space-y-2 rounded-xl border border-danger-line bg-danger-soft p-3">
          <p className="text-base font-semibold text-danger-strong">ยืนยันออกจากระบบ?</p>
          {warning ? (
            <p role="alert" className="text-base text-danger-strong">
              {warning}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={signingOut} onClick={() => setConfirming(false)} className={`min-h-[52px] rounded-xl border border-border-strong bg-white text-base font-medium cursor-pointer disabled:opacity-60 ${focusRing}`}>
              ยกเลิก
            </button>
            <button type="button" disabled={signingOut} onClick={onSignOut} className="min-h-[52px] rounded-xl bg-danger text-white text-base font-semibold cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-danger">
              {signingOut ? "กำลังออก…" : "ออกจากระบบ"}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={`w-full min-h-[52px] rounded-xl border border-border-strong bg-white text-base font-medium cursor-pointer hover:bg-surface-muted ${focusRing}`}>
          ออกจากระบบ
        </button>
      )}
    </div>
  );
}

/**
 * Staff program shell (docs/POS_SHELL_PLAN.md §2, phases S2–S3), used by both
 * `/pos` and `/admin`: left sidebar of sections on `lg`+ screens (landscape
 * tablet, computer), bottom bar + "More" sheet below `lg` (phones, portrait
 * tablet). The active section's screens show as tabs under the header.
 * Choosing a section only navigates; hiding a section is a convenience, the
 * server checks every permission. A `pending` section (POS check not answered
 * yet) keeps its place but cannot be opened; sign-out and "More" always work.
 */
export function PosShell(props: {
  sections: ShellSection[];
  activeSection: ShellSectionId | undefined;
  activeScreen: ShellScreenId | undefined;
  onSelectSection: (id: ShellSectionId) => void;
  onSelectScreen: (id: ShellScreenId) => void;
  /** Header controls kept from the old Admin header: LINE order pause/resume and the bell. */
  storeStatus: React.ReactNode;
  bell: React.ReactNode;
  pos: PosAvailability;
  onRetryPos: () => void;
  identity: string;
  signingOut: boolean;
  /** DEMO CHANGE: optional; the demo has no sign-out. */
  onSignOut?: () => void;
  /** Shown in the sign-out confirm step: what on this device's sale screen is lost. */
  signOutWarning?: string | null;
  /** The screen fills the area under the header and scrolls by itself (the sale screen). */
  fullBleed?: boolean;
  children: React.ReactNode;
}) {
  const { sections, activeSection, activeScreen, onSelectSection, onSelectScreen, storeStatus, bell, pos, onRetryPos, identity, signingOut, onSignOut, signOutWarning, fullBleed, children } = props;
  const [moreOpen, setMoreOpen] = useState(false);
  const { bar, more } = splitBottomBar(sections);
  const active = sections.find((s) => s.id === activeSection);
  const moreActive = more.some((s) => s.id === activeSection);

  const sidebarEntry = (s: ShellSection) => {
    const selected = s.id === activeSection;
    const cls = `flex w-full min-h-[52px] items-center gap-3 rounded-xl px-3 text-left text-base font-semibold ${focusRing} ${
      s.pending ? "cursor-wait text-subtle-foreground" : selected ? "bg-brand text-white cursor-pointer" : "text-foreground hover:bg-surface-muted cursor-pointer"
    }`;
    return (
      <li key={s.id}>
        <button
          type="button"
          aria-current={selected ? "page" : undefined}
          aria-disabled={s.pending ? true : undefined}
          title={s.pending ? "กำลังตรวจสถานะระบบขายหน้าร้าน" : undefined}
          onClick={() => (s.pending ? undefined : onSelectSection(s.id))}
          className={cls}
        >
          <SectionIcon id={s.id} />
          {s.label}
        </button>
      </li>
    );
  };

  const tabClass = (selected: boolean) =>
    `shrink-0 inline-flex items-center min-h-[52px] px-4 rounded-xl text-base font-semibold cursor-pointer whitespace-nowrap ${focusRing} ${
      selected ? "bg-brand text-white" : "text-foreground hover:bg-surface-muted"
    }`;

  return (
    <div className="min-h-screen bg-background text-foreground lg:flex">
      <nav aria-label="เมนูหลัก" className="hidden lg:flex lg:sticky lg:top-0 lg:h-dvh w-64 shrink-0 flex-col border-r border-border-subtle bg-white">
        <p className="px-5 pt-5 pb-3 font-display text-lg font-semibold">Kradok POS</p>
        <ul aria-busy={pos === "checking" ? true : undefined} className="flex-1 space-y-1 overflow-y-auto px-3">
          {sections.map(sidebarEntry)}
        </ul>
        <div className="border-t border-border-subtle p-3">
          <SignOut identity={identity} signingOut={signingOut} onSignOut={onSignOut} warning={signOutWarning} />
        </div>
      </nav>

      <div className={`min-w-0 flex-1 ${fullBleed ? "lg:flex lg:h-dvh lg:flex-col" : ""}`}>
        <header className="sticky top-0 z-30 shrink-0 border-b border-border-subtle bg-white/95 backdrop-blur">
          <div className="px-3 sm:px-6 py-2 flex items-center justify-between gap-2">
            <p className="hidden sm:block min-w-0 truncate font-display text-lg font-semibold">{active?.label ?? "หลังร้าน"}</p>
            {storeStatus}
            <div className="flex shrink-0 items-center gap-2">{bell}</div>
          </div>
          {active && active.items.length > 1 ? (
            <nav aria-label={`หัวข้อใน${active.label}`} className="border-t border-border-subtle">
              <div className="scroll-chips flex gap-1 overflow-x-auto px-3 sm:px-6 py-2">
                {active.items.map((item) => (
                  <button key={item.id} type="button" aria-current={activeScreen === item.id ? "page" : undefined} onClick={() => onSelectScreen(item.id)} className={tabClass(activeScreen === item.id)}>
                    {item.label}
                  </button>
                ))}
              </div>
            </nav>
          ) : null}
        </header>

        {pos === "unknown" ? (
          <div role="status" className="mx-3 sm:mx-6 mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-line bg-warning-soft px-4 py-3 text-base">
            <span>ตรวจสถานะระบบขายหน้าร้านไม่ได้ จึงซ่อนเมนูขายไว้ก่อน</span>
            <button type="button" onClick={onRetryPos} className={`min-h-[52px] rounded-xl border border-border-strong bg-white px-4 font-medium cursor-pointer ${focusRing}`}>
              ลองใหม่
            </button>
          </div>
        ) : null}

        {fullBleed ? <div className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">{children}</div> : <div className="px-3 sm:px-6 py-4 sm:py-6 pb-28 lg:pb-6">{children}</div>}
      </div>

      <nav aria-label="เมนูหลัก" className="fixed inset-x-0 bottom-0 z-40 border-t border-border-subtle bg-white lg:hidden pb-[calc(env(safe-area-inset-bottom)+0.5rem)]">
        <ul aria-busy={pos === "checking" ? true : undefined} className="mx-auto flex max-w-xl">
          {[...bar, null].map((s) => {
            const id = s?.id ?? "more";
            const selected = s ? s.id === activeSection : moreActive;
            const cls = `flex w-full min-h-[64px] flex-col items-center justify-center gap-0.5 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${
              s?.pending ? "cursor-wait text-subtle-foreground" : selected ? "text-brand cursor-pointer" : "text-muted-foreground cursor-pointer"
            }`;
            return (
              <li key={id} className="flex-1 min-w-0">
                <button
                  type="button"
                  aria-current={selected ? "page" : undefined}
                  aria-haspopup={s ? undefined : "dialog"}
                  aria-disabled={s?.pending ? true : undefined}
                  onClick={() => (s ? (s.pending ? undefined : onSelectSection(s.id)) : setMoreOpen(true))}
                  className={cls}
                >
                  <span className={`rounded-full px-4 py-1 ${selected ? "bg-brand-soft" : ""}`}>
                    <SectionIcon id={id} />
                  </span>
                  <span className="max-w-full truncate px-0.5">{s ? s.shortLabel : "เพิ่มเติม"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <AdminSheet open={moreOpen} title="เพิ่มเติม" onClose={() => setMoreOpen(false)}>
        <div className="space-y-4">
          {more.length > 0 ? (
            <ul className="divide-y divide-surface-muted rounded-xl border border-border-subtle">
              {more.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-current={s.id === activeSection ? "page" : undefined}
                    aria-disabled={s.pending ? true : undefined}
                    onClick={() => {
                      if (s.pending) return;
                      onSelectSection(s.id);
                      setMoreOpen(false);
                    }}
                    className={`flex w-full min-h-[52px] items-center gap-3 px-4 text-left text-base hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${s.pending ? "cursor-wait text-subtle-foreground" : "cursor-pointer"}`}
                  >
                    <SectionIcon id={s.id} />
                    <span className="flex-1">{s.label}</span>
                    <span aria-hidden="true" className="text-subtle-foreground">›</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="border-t border-border-subtle pt-4">
            <SignOut identity={identity} signingOut={signingOut} onSignOut={onSignOut} warning={signOutWarning} />
          </div>
        </div>
      </AdminSheet>
    </div>
  );
}
