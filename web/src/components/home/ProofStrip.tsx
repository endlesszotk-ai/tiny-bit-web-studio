import { KeepWords } from "@/components/KeepWords";
import { heroTechStack, proofStripItems } from "@/data/recruiter";
import styles from "./ProofStrip.module.css";

export function ProofStrip() {
  return (
    <>
      <ul className={styles.grid} aria-label="สรุปหลักฐานคุณภาพงาน">
        {proofStripItems.map((item) => (
          <li key={item.label} className={styles.item}>
            <span className={styles.value}>{item.value}</span>
            <span className={styles.label}>
              <KeepWords text={item.label} />
            </span>
          </li>
        ))}
      </ul>
      <ul className={styles.techPills} aria-label="เทคโนโลยีหลัก">
        {heroTechStack.map((tech) => (
          <li key={tech} className={styles.techPill}>
            {tech}
          </li>
        ))}
      </ul>
    </>
  );
}
