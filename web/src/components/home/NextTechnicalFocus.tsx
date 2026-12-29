import { KeepWords } from "@/components/KeepWords";
import { nextTechnicalFocus } from "@/data/recruiter";
import styles from "./NextTechnicalFocus.module.css";

export function NextTechnicalFocus() {
  return (
    <div className={styles.root}>
      <h3 className="home-list-subtitle">{nextTechnicalFocus.heading}</h3>
      <ul className={styles.list}>
        {nextTechnicalFocus.items.map((item) => (
          <li key={item.title} className={styles.item}>
            <strong className={styles.title}>{item.title}</strong>
            <p className={styles.description}>
              <KeepWords text={item.description} />
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
