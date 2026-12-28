import Link from "next/link";
import { KeepWords } from "@/components/KeepWords";
import styles from "./LineOrderingDemoLaunch.module.css";

/**
 * The LineQoa entry in a project window: the demo runs on its own full-screen
 * page (/work/lineqoa) in a phone frame with a switch between customer and staff.
 */
export function LineQoaDemoLaunch({ href }: { href: string }) {
  return (
    <div className={styles.card}>
      <p className={styles.kicker}>
        <span className={styles.badge}>ข้อมูลจำลอง</span> เดโม่ลูกค้าและพนักงาน · เปิดในกรอบมือถือ
      </p>
      <p className={styles.lead}>
        <KeepWords text="ลองจองห้องประชุมร้านกาแฟจากหน้าจอที่ยกโค้ดมาจากระบบจริง แล้วสลับเป็นฝั่งพนักงานเพื่อตรวจสลิปและดูตารางจอง" />
      </p>
      <ul className={styles.list}>
        <li>เลือกวันที่ ห้อง ระยะเวลา 2/4/6/8 ชม. และเวลาเริ่ม</li>
        <li>QR ตัวอย่าง แนบสลิปตัวอย่าง และติดตามสถานะ</li>
        <li>หน้าการจองของฉัน พร้อมเวลาห้องที่กำลังใช้งาน</li>
        <li>สลับฝั่งพนักงานเพื่อตรวจสลิปและดูตารางจอง</li>
      </ul>
      <Link href={href} prefetch={false} className={styles.open}>
        <>
          เปิดเดโม่เต็มจอ <span aria-hidden="true">↗</span>
        </>
      </Link>
    </div>
  );
}
