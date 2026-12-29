/**
 * The coffee shop: the Owner's coffee-career history (Owner, 2026-12-17:
 * "ร้านกาแฟมีเพื่อการนี้"). Shown in the coffee shop's window and as its own
 * section of the list view. All copy lives in `data/portfolio.ts`.
 */
import { KeepWords } from "@/components/KeepWords";
import { careerCompetitions, careerHistory, careerIntro, careerSkills, careerTraining, techCv } from "@/data/portfolio";
import styles from "./CareerPanel.module.css";
import { ResumeImageViewer } from "./ResumeImageViewer";

type Level = 3 | 4;

function Heading({ level, className, children }: { level: Level | 5; className?: string; children: React.ReactNode }) {
  if (level === 3) return <h3 className={className}>{children}</h3>;
  if (level === 4) return <h4 className={className}>{children}</h4>;
  return <h5 className={className}>{children}</h5>;
}

/** `level` is the level of the block headings; each job sits one level below. */
export function CareerPanel({
  level = 4,
  showTechCv = true,
  resumeButtonVariant = "primary",
}: {
  level?: Level;
  showTechCv?: boolean;
  resumeButtonVariant?: "primary" | "secondary";
}) {
  const jobLevel = (level + 1) as 4 | 5;
  return (
    <div className={styles.career}>
      <p className={styles.intro}>
        <KeepWords text={careerIntro} />
      </p>
      <ResumeImageViewer variant={resumeButtonVariant} />
      {showTechCv && (
        <a className={styles.techCv} href={techCv.src} target="_blank" rel="noopener noreferrer">
          ดู Tech &amp; AI CV (PDF) <span aria-hidden="true">↗</span>
        </a>
      )}

      <Heading level={level} className={styles.blockTitle}>
        ประวัติการทำงาน
      </Heading>
      <ol className={styles.jobs}>
        {careerHistory.map((job) => (
          <li key={`${job.company}-${job.role}`} className={styles.job}>
            <Heading level={jobLevel} className={styles.jobTitle}>
              <span className={styles.company}>{job.company}</span>
              <span className={styles.role}>{job.role}</span>
              {job.employment && <span className={styles.employment}>({job.employment})</span>}
            </Heading>
            <p className={styles.period}>{job.period}</p>
            <ul className={styles.points}>
              {job.points.map((point) => (
                <li key={point}>
                  <KeepWords text={point} />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      <div className={styles.lists}>
        <div>
          <Heading level={level} className={styles.blockTitle}>
            ทักษะหลัก
          </Heading>
          <ul className={styles.tags}>
            {careerSkills.map((skill) => (
              <li key={skill}>{skill}</li>
            ))}
          </ul>
        </div>
        <div>
          <Heading level={level} className={styles.blockTitle}>
            อบรมและเวิร์กช็อป
          </Heading>
          <ul className={styles.points}>
            {careerTraining.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <Heading level={level} className={styles.blockTitle}>
            การแข่งขัน
          </Heading>
          <ul className={styles.points}>
            {careerCompetitions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
