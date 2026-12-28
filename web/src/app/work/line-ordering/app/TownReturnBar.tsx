"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./TownReturnBar.module.css";

/**
 * "กลับเมือง" for a visitor who opened these demo screens on their own,
 * outside the phone frame of /work/line-ordering (Owner, 2026-12-17: a back
 * to town button on every page that leaves the town). Inside the frame the
 * frame page has the button, so this shows nothing there.
 */
export function TownReturnBar() {
  const [topLevel, setTopLevel] = useState(false);
  const [fromList, setFromList] = useState(false);
  useEffect(() => {
    try {
      setTopLevel(window.self === window.top);
      setFromList(new URLSearchParams(window.location.search).get("from") === "list");
    } catch {
      setTopLevel(false);
    }
  }, []);
  if (!topLevel) return null;
  return (
    <div className={styles.bar}>
      {fromList ? (
        <Link href="/?view=list#work" className={styles.back} prefetch={false}>
          <>
            <span aria-hidden="true">←</span> กลับหน้ารายการ
          </>
        </Link>
      ) : (
        <Link href="/" className={styles.back} prefetch={false}>
          <>
            <span aria-hidden="true">←</span> กลับเมือง
          </>
        </Link>
      )}
      <span className={styles.note}>เดโม่ข้อมูลจำลอง</span>
    </div>
  );
}
