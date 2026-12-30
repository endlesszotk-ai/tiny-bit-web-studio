"use client";

import { KeepWords } from "@/components/KeepWords";
import { sanitizedArchitecturePattern } from "@/data/qaSnapshot";
import styles from "./SanitizedArchFold.module.css";

export function SanitizedArchFold() {
  return (
    <details className={styles.fold}>
      <summary className={styles.summary}>{sanitizedArchitecturePattern.summary}</summary>
      <dl className={styles.list}>
        {sanitizedArchitecturePattern.items.map((item) => (
          <div key={item.title} className={styles.item}>
            <dt className={styles.term} lang="en">
              {item.title}
            </dt>
            <dd className={styles.desc}>
              <KeepWords text={item.description} />
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
