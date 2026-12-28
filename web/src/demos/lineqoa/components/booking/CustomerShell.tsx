"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";

import { CustomerHeader } from "@/demos/lineqoa/components/booking/CustomerHeader";
import { LoadProblem, PageSkeleton, StoppedDial } from "@/demos/lineqoa/components/booking/ui";
import { describeSignInError } from "@/demos/lineqoa/lib/customer-session/client";
import { useCustomerSession } from "@/demos/lineqoa/lib/customer-session/useCustomerSession";
import { fetchSavedLanguage, saveLanguageToServer, useLanguage } from "@/demos/lineqoa/lib/i18n/LanguageProvider";
import type { Language } from "@/demos/lineqoa/lib/i18n/language";
import { syncSignedInLanguage } from "@/demos/lineqoa/lib/i18n/sync";

type Customer = { displayName: string | null };

const CustomerContext = createContext<Customer>({ displayName: null });

export function useCustomer(): Customer {
  return useContext(CustomerContext);
}

/** Frame of every booking page; the page itself is shown only to a signed-in customer. */
export function CustomerShell({ children }: { children: React.ReactNode }) {
  const [signInAttempt, setSignInAttempt] = useState(0);
  return (
    <>
      <div aria-hidden="true" className="dial dial-turn fixed inset-y-0 left-0 hidden w-(--side) split:block" />
      <CustomerHeader />
      <div className="flex w-full flex-1 flex-col px-6 min-[744px]:px-12 split:ml-(--side) split:w-(--pane) split:px-[max(2rem,calc((var(--pane)-35rem)/2))] split:pt-24">
        {/* The key remounts the sign-in, so a retry starts again from "loading". */}
        <SignedIn key={signInAttempt} onRetry={() => setSignInAttempt((n) => n + 1)}>
          {children}
        </SignedIn>
      </div>
    </>
  );
}

function SignedIn({ onRetry, children }: { onRetry: () => void; children: React.ReactNode }) {
  const session = useCustomerSession();
  const { lang, tr, suggestFromLiff, adoptSaved, choiceVersion } = useLanguage();

  // Keep the language the customer saved; only when none exists adopt the LINE
  // app language and tell the server, so LINE messages match the screens.
  const lastSyncedLanguage = useRef<Language | null>(null);
  const signedInLiffLanguage = session.status === "signed_in" ? (session.language ?? null) : undefined;
  useEffect(() => {
    if (signedInLiffLanguage === undefined) return;
    let cancelled = false;
    void syncSignedInLanguage({
      liffLanguage: signedInLiffLanguage,
      fetchSaved: fetchSavedLanguage,
      adopt: adoptSaved,
      suggest: suggestFromLiff,
      save: saveLanguageToServer,
      choiceVersion,
      isCancelled: () => cancelled,
      lastSynced: lastSyncedLanguage,
    });
    return () => {
      cancelled = true;
    };
  }, [signedInLiffLanguage, suggestFromLiff, adoptSaved, choiceVersion]);

  // DEMO CHANGE: there is no LIFF deep link to follow from the page address.

  if (session.status === "signed_in") {
    return <CustomerContext.Provider value={{ displayName: session.displayName }}>{children}</CustomerContext.Provider>;
  }
  if (session.status === "error") {
    return <LoadProblem message={describeSignInError(session.code, lang)} onRetry={onRetry} />;
  }
  if (session.status === "unconfigured") {
    return (
      <StoppedDial
        message={tr("ระบบจองยังไม่พร้อมใช้งาน กรุณาติดต่อร้านทางแชท LINE", "Booking is not available yet. Please contact the shop in the LINE chat.")}
      />
    );
  }
  return <PageSkeleton />;
}
