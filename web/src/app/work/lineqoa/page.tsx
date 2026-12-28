import type { Metadata } from "next";
import Link from "next/link";
import { DemoBackLink } from "../DemoBackLink";
import styles from "./LineQoaDemo.module.css";

export const metadata: Metadata = {
  title: "LineQoa · เดโม่จองห้องประชุม | Tiny Bit Web Studio",
  description: "ลองใช้หน้าจอจองห้องประชุมร้านกาแฟฝั่งลูกค้าและหลังร้านพนักงานของ LineQoa ด้วยข้อมูลจำลอง",
};

/**
 * Full-screen demo page: the customer and staff screens of LineQoa in a phone
 * frame. The screens run in their own frame (/work/lineqoa/app) so they lay out
 * cleanly without affecting the portfolio styles.
 */
export default function LineQoaDemoPage() {
  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        <DemoBackLink className={styles.back}>
          <Link href="/" className={styles.back} prefetch={false}>
            <>
              <span aria-hidden="true">←</span> กลับเมือง
            </>
          </Link>
        </DemoBackLink>
        <div className={styles.titleBlock}>
          <h1 className={styles.title}>LineQoa</h1>
          <p className={styles.note}>
            <span className={styles.badge}>ข้อมูลจำลอง</span> เดโม่นี้ยกหน้าจอจากโค้ดของระบบมาทำงานกับห้องและข้อมูลตัวอย่าง ไม่เชื่อม LINE หรือฐานข้อมูล ไม่มีการจองหรือรับเงินจริง
          </p>
        </div>
      </header>
      <div className={styles.stage} role="main">
        <div className={styles.phone}>
          <iframe
            className={styles.screen}
            src="/work/lineqoa/app"
            title="เดโม่หน้าจอจองห้องประชุม LineQoa (ข้อมูลจำลอง)"
          />
        </div>
      </div>
    </div>
  );
}
