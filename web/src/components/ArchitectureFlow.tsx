import { KeepWords } from "@/components/KeepWords";
import type { ArchitectureFlowData } from "@/data/architectureFlows";
import styles from "./ArchitectureFlow.module.css";

interface ArchitectureFlowProps {
  flow: ArchitectureFlowData;
  level?: 3 | 4;
  className?: string;
}

function FlowArrow({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8 2v10M4 8.5L8 12.5l4-4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square" />
    </svg>
  );
}

function BranchArrow() {
  return (
    <svg
      className={styles.branchIcon}
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 2v7h8M9 6l3 3-3 3" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square" />
    </svg>
  );
}

export function ArchitectureFlow({ flow, level = 4, className }: ArchitectureFlowProps) {
  const headingId = `${flow.id}-heading`;
  const rootClass = className ? `${styles.root} ${className}` : styles.root;

  return (
    <section className={rootClass} aria-labelledby={headingId}>
      {level === 3 ? (
        <h3 id={headingId} className={styles.heading}>
          {flow.heading}
        </h3>
      ) : (
        <h4 id={headingId} className={styles.heading}>
          {flow.heading}
        </h4>
      )}

      <div className={styles.container}>
        <ol className={styles.list}>
          {flow.steps.map((step, index) => (
            <li key={step.id} className={styles.step}>
              <div className={styles.stepMain}>
                {step.kind === "node" ? (
                  <div className={styles.nodeGroup}>
                    <div className={styles.node}>
                      <span className={styles.nodeLabel}>{step.label}</span>
                      {step.meta && (
                        <span className={styles.nodeMeta}>
                          <KeepWords text={step.meta} />
                        </span>
                      )}
                    </div>

                    {step.branch && (
                      <div className={styles.branch}>
                        <BranchArrow />
                        <div className={styles.branchNode}>
                          <span className="sr-only">แยกไปที่ </span>
                          <span className={styles.nodeLabel}>{step.branch.label}</span>
                          {step.branch.meta && (
                            <span className={styles.nodeMeta}>
                              <KeepWords text={step.branch.meta} />
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <ul className={styles.parallelList} aria-label={step.label}>
                    {step.nodes.map((node) => (
                      <li key={node.id} className={styles.node}>
                        <span className={styles.nodeLabel}>{node.label}</span>
                        {node.meta && (
                          <span className={styles.nodeMeta}>
                            <KeepWords text={node.meta} />
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                {index < flow.steps.length - 1 && (
                  <span className={styles.connector} aria-hidden="true">
                    <FlowArrow className={styles.connectorIcon} />
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
