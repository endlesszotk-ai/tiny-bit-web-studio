import type { Metadata } from "next";
import Link from "next/link";
import { DemoBackLink } from "../DemoBackLink";
import styles from "./KradokPosDemo.module.css";
import { TabletStage } from "./TabletStage";

export const metadata: Metadata = {
  title: "Kradok POS · เดโม่หน้าขาย | Tiny Bit Web Studio",
  description: "ลองใช้หน้าขายหน้าร้านของ Kradok POS ด้วยข้อมูลจำลอง",
};

/**
 * Full-screen demo page: the counter screens of Kradok POS. On a large screen they show inside a
 * landscape tablet frame, laid out as on a 1180 × 820 tablet: scaled to fit for a mouse user (never
 * below 0.85) and only at full size on a touch screen (see tabletFit.ts); otherwise, and on a phone,
 * they fill the area below the bar at their real size. The screens run in their own frame (/work/kradok-pos/app).
 */
export default function KradokPosDemoPage() {
  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        {/* Back to the town at the spot the visitor left (Owner, 2026-12-17). */}
        <DemoBackLink className={styles.back}>
        <Link href="/" prefetch={false} className={styles.back}>
          <>
            <span aria-hidden="true">←</span> กลับเมือง
          </>
        </Link>
        </DemoBackLink>
        <div className={styles.titleBlock}>
          <h1 className={styles.title}>Kradok POS</h1>
          <p className={styles.note}>
            <span className={styles.badge}>ข้อมูลจำลอง</span> หน้าขายหน้าร้านจากโค้ดจริง ร้าน เมนู และราคาเป็นตัวอย่าง รูปเครื่องดื่มส่วนใหญ่ถ่ายจากร้าน Kradok Matcha ของผม ไม่มีการขายหรือรับเงินจริง
          </p>
        </div>
      </header>
      <TabletStage src="/work/kradok-pos/app" title="เดโม่หน้าขายหน้าร้าน Kradok POS (ข้อมูลจำลอง)" />
    </div>
  );
}
