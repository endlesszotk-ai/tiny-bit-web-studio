import React from "react";

/** On every page of a test copy, in both languages because it stands outside the language switch. */
export function TestModeBanner() {
  return (
    <p
      role="note"
      data-test-copy
      className="relative z-30 bg-background px-4 pt-[calc(env(safe-area-inset-top)+0.375rem)] pb-1.5 text-center text-sm font-bold text-danger-strong"
    >
      <span className="inline-block">ระบบทดสอบ ห้ามโอนเงินจริง</span>{" "}
      <span lang="en" className="inline-block">
        Test copy, do not pay
      </span>
    </p>
  );
}
