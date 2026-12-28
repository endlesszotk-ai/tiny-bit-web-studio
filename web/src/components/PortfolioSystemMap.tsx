import { siteSystemMap } from "@/data/portfolio";
import styles from "./PortfolioSystemMap.module.css";

/**
 * This site's entry in a project window: a read-only map of the site's own system (no
 * external data). Replaces the old font-roles box (Owner-approved draft, 2026-12-17).
 */
export function PortfolioSystemMap() {
  return (
    <div className={styles.card}>
      <div className={styles.bar}>
        <h4 className={styles.title}>{siteSystemMap.title}</h4>
        <span className={styles.badge}>{siteSystemMap.badge}</span>
      </div>
      <ol className={styles.boxes} role="list">
        {siteSystemMap.boxes.map((box) => (
          <li key={box.label} className={styles.box}>
            <p className={styles.text}>
              <strong>{box.label}:</strong> {box.text}
            </p>
            <p className={styles.tags} lang="en">
              {box.tags}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
