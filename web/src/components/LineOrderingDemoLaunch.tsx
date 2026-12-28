import Link from "next/link";
import { KeepWords } from "@/components/KeepWords";
import styles from "./LineOrderingDemoLaunch.module.css";

/**
 * The LINE Direct Ordering entry in a project window: the demo itself runs on its own
 * full-screen page (/work/line-ordering), in a phone frame, so it lays out as on a phone.
 */
export function LineOrderingDemoLaunch({ href }: { href: string }) {
  return (
    <div className={styles.card}>
      <p className={styles.kicker}>
        <span className={styles.badge}>ข้อมูลจำลอง</span> เดโม่ฝั่งลูกค้า · เปิดในกรอบมือถือ
      </p>
      <p className={styles.lead}>
        <KeepWords text="ลองสั่งเครื่องดื่มจากร้านตัวอย่างด้วยหน้าจอที่ยกโค้ดมาจากระบบจริง ตั้งแต่เลือกเมนูจนถึงติดตามสถานะออเดอร์" />
      </p>
      <ul className={styles.list}>
        <li>เมนู ตัวเลือก และตะกร้า</li>
        <li>ที่อยู่ ปักหมุดบนแผนที่วาด และค่าส่ง</li>
        <li>QR ตัวอย่าง แนบสลิปตัวอย่าง และกดฝั่งร้านเพื่อดูสถานะ</li>
        <li>
          <KeepWords text="ออเดอร์ของฉัน สมาชิกสะสมแต้ม และสลับไทย/อังกฤษ" />
        </li>
      </ul>
      <Link href={href} prefetch={false} className={styles.open}>
        <>
          เปิดเดโม่เต็มจอ <span aria-hidden="true">↗</span>
        </>
      </Link>
    </div>
  );
}
