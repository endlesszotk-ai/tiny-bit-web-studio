import { ArchitectureFlow } from "@/components/ArchitectureFlow";
import { KeepWords } from "@/components/KeepWords";
import { mobileCliHarnessFlow } from "@/data/architectureFlows";
import { mobileCliWorkflow } from "@/data/recruiter";
import styles from "./MobileCliWorkflow.module.css";

export function MobileCliWorkflow() {
  return (
    <div className={styles.root}>
      <h3 className="home-list-subtitle">{mobileCliWorkflow.heading}</h3>
      <ul className={styles.list}>
        {mobileCliWorkflow.items.map((item) => (
          <li key={item} className={styles.card}>
            <KeepWords text={item} />
          </li>
        ))}
      </ul>
      <ArchitectureFlow flow={mobileCliHarnessFlow} level={4} className={styles.flow} />
    </div>
  );
}
