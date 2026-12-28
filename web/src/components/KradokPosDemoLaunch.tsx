import Link from "next/link";
import { KeepWords } from "@/components/KeepWords";
// Same card look as the LINE demo's entry.
import styles from "./LineOrderingDemoLaunch.module.css";

/**
 * The Kradok POS entry in a project window: the demo itself runs on its own full-screen page
 * (/work/kradok-pos), in a landscape tablet frame on a computer and full screen on a phone.
 */
export function KradokPosDemoLaunch({ href }: { href: string }) {
  return (
    <div className={styles.card}>
      <p className={styles.kicker}>
        <span className={styles.badge}>ข้อมูลจำลอง</span> เดโม่ฝั่งร้าน · หน้าจอแท็บเล็ต
      </p>
      <p className={styles.lead}>
        ลองขายหน้าร้านของร้านตัวอย่างด้วยหน้าจอที่ยกโค้ดมาจากระบบจริง ตั้งแต่เลือกเมนูจนถึงปิดรอบการขาย
      </p>
      <ul className={styles.list}>
        <li>หน้าขาย ตัวเลือกเมนู ตะกร้า และพักบิล</li>
        <li>ชำระด้วยเงินสด PromptPay หรือแพลตฟอร์ม A พร้อมใบเสร็จและใบสั่งครัว</li>
        <li>
          <KeepWords text="คิวออเดอร์ บิลที่เปิดอยู่ และประวัติใบเสร็จ" />
        </li>
        <li>รอบการขาย เงินเข้า-ออก ค่าใช้จ่าย และปิดรอบนับเงิน</li>
      </ul>
      <Link href={href} prefetch={false} className={styles.open}>
        <>
          เปิดเดโม่เต็มจอ <span aria-hidden="true">↗</span>
        </>
      </Link>
    </div>
  );
}
