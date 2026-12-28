import type { Metadata } from "next";
import Link from "next/link";
import { DemoBackLink } from "../DemoBackLink";
import styles from "./LineOrderingDemo.module.css";

export const metadata: Metadata = {
  title: "LINE Direct Ordering · เดโม่ฝั่งลูกค้า | Tiny Bit Web Studio",
  description: "ลองใช้หน้าจอสั่งเครื่องดื่มฝั่งลูกค้าของ LINE Direct Ordering ด้วยข้อมูลจำลอง",
};

/**
 * Full-screen demo page: the customer screens of LINE Direct Ordering in a phone
 * frame. The screens run in their own frame (/work/line-ordering/app) so they
 * lay out exactly as on a phone, whatever the size of this window.
 */
export default function LineOrderingDemoPage() {
  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        {/*
          Back to the town at the spot the visitor left (Owner, 2026-12-17:
          "เพิ่มปุ่มกลับเมืองในทุกๆหน้าต่างที่เปิดแล้วต้องออกจากเมือง").
        */}
        <DemoBackLink className={styles.back}>
        <Link href="/" className={styles.back} prefetch={false}>
          <>
            <span aria-hidden="true">←</span> กลับเมือง
          </>
        </Link>
        </DemoBackLink>
        <div className={styles.titleBlock}>
          <h1 className={styles.title}>LINE Direct Ordering</h1>
          <p className={styles.note}>
            <span className={styles.badge}>ข้อมูลจำลอง</span> หน้าจอฝั่งลูกค้าจากโค้ดจริง ร้าน เมนู และราคาเป็นตัวอย่าง รูปเครื่องดื่มส่วนใหญ่ถ่ายจากร้าน Kradok Matcha ของผม ไม่มีการสั่งหรือจ่ายเงินจริง
          </p>
        </div>
      </header>
      {/* role, not <main>: the theme's `main` rule would add a full-height dotted page here. */}
      <div className={styles.stage} role="main">
        <div className={styles.phone}>
          <iframe
            className={styles.screen}
            src="/work/line-ordering/app"
            title="เดโม่หน้าจอสั่งเครื่องดื่มฝั่งลูกค้า (ข้อมูลจำลอง)"
          />
        </div>
      </div>
    </div>
  );
}
