import { careerResumeImage, techCv } from "@/data/portfolio";
import { cvChoiceCopy } from "@/data/recruiter";
import styles from "./CvChoice.module.css";

export function CvChoice() {
  return (
    <div className={styles.root}>
      <a
        className={`button button-primary ${styles.primary}`}
        href={techCv.src}
        target="_blank"
        rel="noopener noreferrer"
      >
        {cvChoiceCopy.primaryLabel} <span aria-hidden="true">↗</span>
      </a>
      <div className={styles.secondaryRow}>
        <a
          className={styles.secondaryLink}
          href={careerResumeImage.src}
          target="_blank"
          rel="noopener noreferrer"
        >
          {cvChoiceCopy.secondaryLabel}
        </a>
        <span className={styles.secondaryNote}>{cvChoiceCopy.secondaryNote}</span>
      </div>
    </div>
  );
}
