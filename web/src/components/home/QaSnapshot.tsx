"use client";

import { KeepWords } from "@/components/KeepWords";
import {
  REPO_URL,
  lighthouseBand,
  qaSnapshotCards,
  qaSnapshotHeading,
  qaSnapshotNote,
  qaSnapshotRepoNote,
  type LighthouseBand,
} from "@/data/qaSnapshot";
import { Heading, type HeadingLevel } from "./SitePanels";
import styles from "./QaSnapshot.module.css";

const BAND_LABEL: Record<LighthouseBand, string> = {
  good: "ดี",
  medium: "ปานกลาง",
  poor: "ต้องปรับ",
};

const BAND_CLASS: Record<LighthouseBand, string> = {
  good: styles.bandGood,
  medium: styles.bandMedium,
  poor: styles.bandPoor,
};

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
              <>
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
                          {row.map((cell, index) => {
                            if (index === 0) {
                              return (
                                <th key={cell} scope="row">
                                  {cell}
                                </th>
                              );
                            }
                            if (card.id === "performance" && index === 1) {
                              const band = lighthouseBand(Number(cell));
                              return (
                                <td key={`${row[0]}-${card.table!.columns[index]}`}>
                                  <span className={styles.scoreCell}>
                                    <span className={`${styles.bandMarker} ${BAND_CLASS[band]}`} aria-hidden="true" />
                                    {cell}
                                    <span className="sr-only"> ({BAND_LABEL[band]})</span>
                                  </span>
                                </td>
                              );
                            }
                            return <td key={`${row[0]}-${card.table!.columns[index]}`}>{cell}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {card.id === "performance" && (
                  <ul className={styles.legend} aria-label="คำอธิบายสีคะแนน Performance">
                    <li className={styles.legendItem}>
                      <span className={`${styles.bandMarker} ${styles.bandGood}`} aria-hidden="true" />
                      <span>ดี 90 ขึ้นไป</span>
                    </li>
                    <li className={styles.legendItem}>
                      <span className={`${styles.bandMarker} ${styles.bandMedium}`} aria-hidden="true" />
                      <span>ปานกลาง 50–89</span>
                    </li>
                    <li className={styles.legendItem}>
                      <span className={`${styles.bandMarker} ${styles.bandPoor}`} aria-hidden="true" />
                      <span>ต้องปรับ ต่ำกว่า 50</span>
                    </li>
                  </ul>
                )}
              </>
            )}

            <dl
              className={`${styles.metrics} ${
                card.id === "performance" || card.id === "workflow" ? styles.metricsPaired : ""
              }`}
            >
              {card.metrics.map((metric) => (
                <div
                  key={`${card.id}-${metric.value}-${metric.label}`}
                  className={`${styles.metric} ${metric.wide ? styles.metricWide : ""}`}
                >
                  <dt className={styles.metricValue}>{metric.value}</dt>
                  <dd className={styles.metricLabel}>
                    <KeepWords text={metric.label} />
                  </dd>
                </div>
              ))}
            </dl>

            {card.breakdown && (
              <div className={styles.breakdown}>
                {card.breakdownHeading && <p className={styles.breakdownHeading}>{card.breakdownHeading}</p>}
                <ul className={styles.breakdownList}>
                  {(() => {
                    const total = card.breakdown.reduce((acc, entry) => acc + entry.count, 0);
                    return card.breakdown.map((item) => {
                      const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
                      return (
                        <li key={item.label} className={styles.breakdownItem}>
                          <span>
                            <KeepWords text={item.label} />
                          </span>
                          <span className={styles.breakdownCount}>
                            {`${item.count.toLocaleString("en-US")} (${pct}%)`}
                          </span>
                        </li>
                      );
                    });
                  })()}
                </ul>
              </div>
            )}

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
