"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";

function BackLinkInner({ className, children }: { className: string; children: ReactNode }) {
  const fromList = useSearchParams().get("from") === "list";
  if (!fromList) return children;
  return (
    <Link href="/?view=list#work" prefetch={false} className={className}>
      <>
        <span aria-hidden="true">←</span> กลับหน้ารายการ
      </>
    </Link>
  );
}

/**
 * Back link for demo pages: renders the passed default ("กลับเมือง" to "/") in
 * static HTML and switches to "กลับหน้ารายการ" ("/?view=list#work") with ?from=list.
 */
export function DemoBackLink({ className, children }: { className: string; children: ReactNode }) {
  return (
    <Suspense fallback={children}>
      <BackLinkInner className={className}>{children}</BackLinkInner>
    </Suspense>
  );
}
