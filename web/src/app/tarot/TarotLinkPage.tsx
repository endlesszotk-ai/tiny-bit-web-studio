"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import styles from "./TarotLinkPage.module.css";
import LazyBoundary from "@/components/town/LazyBoundary";
import {
  TAROT_PORTFOLIO_HREF,
  TAROT_PORTFOLIO_LABEL,
  TAROT_QA_HREF,
  TAROT_QA_LABEL,
} from "@/lib/tarot/tarotLinks";

const TarotTentScene = dynamic(() => import("@/components/town/tarot/TarotTentScene"), {
  ssr: false,
});

export default function TarotLinkPage() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  const handleClose = useCallback(() => {
    router.push("/");
  }, [router]);

  const handleFail = useCallback(() => {
    setFailed(true);
  }, []);

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>ซุ้มพ่อหมอ</h1>
      <Link href="/" prefetch={false} className={styles.link}>
        <>เข้าเมือง Tiny Bit</>
      </Link>
      <div className={styles.linkGroup}>
        <Link href={TAROT_PORTFOLIO_HREF} prefetch={false} className={styles.link}>
          <>{TAROT_PORTFOLIO_LABEL}</>
        </Link>
        <Link href={TAROT_QA_HREF} prefetch={false} className={styles.secondaryLink}>
          <>{TAROT_QA_LABEL}</>
        </Link>
      </div>
      {!failed && (
        <LazyBoundary onFail={handleFail}>
          <TarotTentScene isOpen onClose={handleClose} showPortfolioLink />
        </LazyBoundary>
      )}
    </main>
  );
}
