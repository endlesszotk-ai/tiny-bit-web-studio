"use client";

import { useState } from "react";
import { KeepWords } from "@/components/KeepWords";
import type { ProjectCaseStudy } from "@/data/portfolio";
import {
  kradokPosProofCaption,
  kradokPosProofImages,
  lineOrderingProofCaption,
  lineOrderingProofImages,
  lineOrderingProofNote,
} from "@/data/proof";
import { ModalShell } from "./ModalShell";
import { ProjectDemoStage } from "./ProjectDemos";
import { ProofGallery } from "./ProofGallery";

export type ProjectTab = "demo" | "xray" | "specs";

interface ProjectDetailModalProps {
  project: ProjectCaseStudy | null;
  initialTab?: ProjectTab;
  openKey?: number;
  onClose: () => void;
  onInquireProject: (project: ProjectCaseStudy) => void;
}

const tabs: { id: ProjectTab; label: string }[] = [
  { id: "demo", label: "[LIVE DEMO]" },
  { id: "xray", label: "[VIBE CODE X-RAY]" },
  { id: "specs", label: "[TECH & QA SPECS]" },
];

function MetricBadge({ label, value, measured }: { label: string; value: string; measured: boolean }) {
  return (
    <span className={`qa-metric-badge ${measured ? "is-measured" : "is-unmeasured"}`}>
      <strong>{label}</strong><span>{value}</span>
    </span>
  );
}

export function ProjectDetailModal({
  project,
  initialTab = "demo",
  openKey = 0,
  onClose,
  onInquireProject,
}: ProjectDetailModalProps) {
  const stateKey = `${openKey}:${project?.id ?? ""}`;
  const [tabState, setTabState] = useState<{ key: string; tab: ProjectTab }>({
    key: "",
    tab: initialTab,
  });
  const activeTab = tabState.key === stateKey ? tabState.tab : initialTab;
  const setActiveTab = (tab: ProjectTab) => setTabState({ key: stateKey, tab });
  const measuredLighthouse =
    project?.qaMetrics.lighthouse.filter((metric) => metric.status === "measured" && metric.score !== null) ?? [];
  const coverage = project?.qaMetrics.testCoverage ?? { value: null, status: "not-measured" as const, note: "" };
  const testSuite = project?.qaMetrics.testSuite ?? { passed: null, total: null, status: "not-verified" as const, note: "" };
  const testsVerified = testSuite.status === "verified" && testSuite.passed !== null && testSuite.total !== null;

  return (
    <ModalShell
      isOpen={Boolean(project)}
      titleId="modal-project-title"
      kicker={project ? `${project.category} · ${project.statusType}` : undefined}
      title={project?.title ?? ""}
      closeLabel="ปิดรายละเอียดโครงการ"
      onClose={onClose}
      wide
    >
      {project && (
        <div className="project-detail-content">
          <p className="modal-text project-detail-subtitle">
            <KeepWords text={project.subtitle} />
          </p>
          {project.realUse && (
            <p className="modal-text project-detail-real-use">
              <KeepWords text={project.realUse} />
            </p>
          )}
          <div className="modal-tabs" role="tablist" aria-label="Project detail views">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`project-tab-${tab.id}`}
                aria-controls={`project-panel-${tab.id}`}
                aria-selected={activeTab === tab.id}
                className={`modal-tab-btn ${activeTab === tab.id ? "is-active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === "demo" && (
            <section id="project-panel-demo" role="tabpanel" aria-labelledby="project-tab-demo" className="modal-demo-wrap">
              <ProjectDemoStage projectId={project.id} />
              <p className="modal-demo-note">
                <KeepWords text={project.demoNotice} />
              </p>
            </section>
          )}

          {activeTab === "xray" && (
            <section id="project-panel-xray" role="tabpanel" aria-labelledby="project-tab-xray" className="project-xray-panel">
              <div className="project-metadata-heading">
                <div><span className="modal-section-label">ENGINEERING JOURNAL</span><h3>Build breakdown</h3></div>
                {!project.buildDuration.startsWith("Not tracked") && <MetricBadge label="BUILD DURATION" value={project.buildDuration} measured />}
              </div>
              <p className="modal-demo-note">
                ขั้นตอนด้านล่างเป็นการสรุปแนวทางทำงานร่วมกับ AI ที่เขียนขึ้นภายหลัง ไม่ใช่ prompt ที่ใช้จริงแบบคำต่อคำ
              </p>
              <div className="workflow-timeline">
                {project.claudeWorkflow.map((step, index) => (
                  <article className="workflow-step" key={step.phase}>
                    <span className="workflow-index">{String(index + 1).padStart(2, "0")}</span>
                    <div className="workflow-step-content">
                      <h4>{step.phase}</h4>
                      {/* The <p> is a grid: the span keeps the text a single grid item. */}
                      <p><strong>PROMPT INTENT</strong><span><KeepWords text={step.prompt} /></span></p>
                      <p><strong>ARCHITECTURE</strong><span><KeepWords text={step.architecture} /></span></p>
                      <p><strong>OUTPUT</strong><span><KeepWords text={step.deliverable} /></span></p>
                    </div>
                  </article>
                ))}
              </div>
              {project.demoCloning && (
                <div className="project-cloning">
                  <div className="project-metadata-heading">
                    <div>
                      <span className="modal-section-label" lang="en">{project.demoCloning.kicker}</span>
                      <h3>{project.demoCloning.heading}</h3>
                    </div>
                  </div>
                  <p className="modal-text">
                    <KeepWords text={project.demoCloning.intro} />
                  </p>
                  <ol className="ai-workflow-list">
                    {project.demoCloning.points.map((point) => (
                      <li key={point.label} className="ai-workflow-item">
                        <p className="ai-workflow-text">
                          <strong>{point.label}:</strong> {point.text}
                        </p>
                        <p className="ai-workflow-tags" lang="en">
                          {point.tags}
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <div className="modal-status-box">
                <h4 className="modal-section-label">Architecture decisions</h4>
                <ul className="modal-list">{project.architectureHighlights.map((item) => <li key={item}><KeepWords text={item} /></li>)}</ul>
                <h4 className="modal-section-label">Prompt strategy</h4>
                <ul className="modal-list">{project.promptInsights.map((item) => <li key={item}><KeepWords text={item} /></li>)}</ul>
              </div>
            </section>
          )}

          {activeTab === "specs" && (
            <section id="project-panel-specs" role="tabpanel" aria-labelledby="project-tab-specs" className="project-specs-panel">
              <div className="modal-status-box">
                <dl className="compact-work-brief project-brief-dl">
                  <dt>ปัญหาหน้างาน</dt>
                  <dd><KeepWords text={project.brief.problem} /></dd>
                  <dt>สิ่งที่ระบบแก้ได้</dt>
                  <dd><KeepWords text={project.brief.solution} /></dd>
                  <dt>สถาปัตยกรรม &amp; Stack</dt>
                  <dd><KeepWords text={project.brief.architecture} /></dd>
                </dl>
              </div>
              <div className="project-specs-grid">
                <article className="modal-status-box">
                  <h4 className="modal-section-label">TECH STACK</h4>
                  <div className="project-tech-tags">{project.stack.map((tech) => <span key={tech}>{tech}</span>)}</div>
                  <h4 className="modal-section-label">PROJECT STATUS</h4>
                  <p className="modal-text">{project.statusType}</p>
                </article>
                <article className="modal-status-box">
                  <h4 className="modal-section-label">BUSINESS OUTCOME</h4>
                  <p className="modal-text">
                    <KeepWords text={project.businessOutcome} />
                  </p>
                </article>
              </div>
              {/* Only measured QA results are shown; unmeasured ones stay in the data but are not listed. */}
              {(measuredLighthouse.length > 0 || coverage.status === "measured" || testsVerified) && (
                <div className="modal-status-box">
                  {measuredLighthouse.length > 0 && (
                    <>
                      <h4 className="modal-section-label">LIGHTHOUSE AUDIT</h4>
                      <div className="qa-metrics-grid">
                        {measuredLighthouse.map((metric) => (
                          <MetricBadge key={metric.name} label={metric.name} value={`${metric.score}/100`} measured />
                        ))}
                      </div>
                    </>
                  )}
                  {(coverage.status === "measured" || testsVerified) && (
                    <>
                      <h4 className="modal-section-label">TEST COVERAGE & SUITE</h4>
                      <div className="qa-metrics-grid">
                        {coverage.status === "measured" && coverage.value !== null && (
                          <MetricBadge label="COVERAGE" value={`${coverage.value}%`} measured />
                        )}
                        {testsVerified && (
                          <MetricBadge label="AUTOMATED TESTS" value={`${testSuite.passed}/${testSuite.total} PASS`} measured />
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
              <div className="modal-status-box">
                <h4 className="modal-section-label">SCOPE & DELIVERY</h4>
                <ul className="modal-list">{project.whatWasBuilt.map((item) => <li key={item}><KeepWords text={item} /></li>)}</ul>
              </div>
              {project.id === "line-ordering" && (
                <ProofGallery
                  images={lineOrderingProofImages}
                  caption={lineOrderingProofCaption}
                  note={lineOrderingProofNote}
                />
              )}
              {project.id === "kradok-pos" && (
                <ProofGallery
                  images={kradokPosProofImages}
                  caption={kradokPosProofCaption}
                />
              )}
            </section>
          )}

          <div className="modal-story-grid project-context-grid">
            <div><h4 className="modal-section-label">โจทย์ของโครงการ</h4><p className="modal-text"><KeepWords text={project.context} /></p><p className="modal-text"><strong>ความท้าทาย:</strong> <KeepWords text={project.challenge} /></p></div>
            <div><h4 className="modal-section-label">แนวทางการออกแบบ</h4><p className="modal-text"><KeepWords text={project.approach} /></p><p className="modal-text"><strong>บทบาท:</strong> <KeepWords text={project.role} /></p></div>
          </div>
          <div className="modal-actions">
            <div className="modal-stack">{project.stack.join(" · ")}</div>
            <button type="button" className="button button-primary" onClick={() => onInquireProject(project)}>เตรียมบรีฟงานลักษณะนี้ ↗</button>
          </div>
        </div>
      )}
    </ModalShell>
  );
}
