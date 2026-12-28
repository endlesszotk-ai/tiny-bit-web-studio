import Link from "next/link";
import { KeepWords } from "@/components/KeepWords";
// Same card look as the LINE and Kradok demo entries.
import styles from "./LineOrderingDemoLaunch.module.css";

/**
 * The tarot tent entry in a project window: opens the standalone /tarot page.
 */
export function TarotDemoLaunch({ href }: { href: string }) {
  return (
    <div className={styles.card}>
      <p className={styles.kicker}>
        <span className={styles.badge}>ลองเล่นได้จริง</span> ซุ้มพ่อหมอ
      </p>
      <p className={styles.lead}>
        <strong>
          <KeepWords text="ถามคำถาม แล้วหยิบไพ่กับพ่อหมอจ๋าย" />
        </strong>
      </p>
      <p className={styles.lead}>
        <KeepWords text="เลือกหัวข้อ พิมพ์คำถาม สับไพ่ แล้วเปิดทีละใบ มี AI ช่วยอ่านคำทำนาย" />
      </p>
      <Link href={href} prefetch={false} className={styles.open}>
        <>
          เข้าซุ้มพ่อหมอ <span aria-hidden="true">↗</span>
        </>
      </Link>
    </div>
  );
}
