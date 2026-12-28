"use client";

import { KeepWords } from "@/components/KeepWords";
import { REPO_URL, qaSnapshotCards, qaSnapshotHeading, qaSnapshotNote, qaSnapshotRepoNote } from "@/data/qaSnapshot";
import { Heading, type HeadingLevel } from "./SitePanels";
import styles from "./QaSnapshot.module.css";

function CardHeading({ level, className, children }: { level: HeadingLevel; className?: string; children: React.ReactNode }) {
  return level === 3 ? (
    <h4 className={className} lang="en">
      {children}
    </h4>
  ) : (
    <h5 className={className} lang="en">
      {children}
    </h5>
  );
}

export function QaSnapshot({ level = 3 }: { level?: HeadingLevel }) {
  return (
    <section className={styles.root} aria-label={qaSnapshotHeading}>
      <Heading level={level} className="home-list-subtitle">
        {qaSnapshotHeading}
      </Heading>
      <p className={styles.note}>
        <KeepWords text={qaSnapshotNote} />
      </p>

      <div className={styles.grid}>
        {qaSnapshotCards.map((card) => (
          <article key={card.id} className={styles.card}>
            <CardHeading level={level} className={styles.cardTitle}>
              {card.title}
            </CardHeading>

            {card.table && (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      {card.table.columns.map((col) => (
                        <th key={col} scope="col">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {card.table.rows.map((row) => (
                      <tr key={row[0]}>
                        {row.map((cell, index) =>
                          index === 0 ? (
                            <th key={cell} scope="row">
                              {cell}
                            </th>
                          ) : (
                            <td key={`${row[0]}-${card.table!.columns[index]}`}>{cell}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <dl className={styles.metrics}>
              {card.metrics.map((metric) => (
                <div key={`${card.id}-${metric.value}-${metric.label}`} className={styles.metric}>
                  <dt className={styles.metricValue}>{metric.value}</dt>
                  <dd className={styles.metricLabel}>
                    <KeepWords text={metric.label} />
                  </dd>
                </div>
              ))}
            </dl>

            <div className={styles.notes}>
              {card.notes.map((note) => (
                <p key={note} className={styles.cardNote}>
                  <KeepWords text={note} />
                </p>
              ))}
            </div>
          </article>
        ))}
      </div>

      <div className={styles.actions}>
        <a
          className={`button button-secondary ${styles.repoLink}`}
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          ดู GitHub Repo <span aria-hidden="true">↗</span>
        </a>
      </div>
      <p className={styles.note}>
        <KeepWords text={qaSnapshotRepoNote} />
      </p>
    </section>
  );
}
