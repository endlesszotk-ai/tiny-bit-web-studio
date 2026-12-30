"use client";

/**
 * The site's content, as panels that both the town's building windows and
 * the plain list view render. Every line of copy and every price comes word
 * for word from the old single-page site (Owner, 2026-12-17: "ใช้คำและราคา
 * จากเว็บเดิมทุกคำ"); only where a piece sits has changed.
 */
import Link from "next/link";
import { useState } from "react";
import { ArchitectureFlow } from "@/components/ArchitectureFlow";
import { KeepWords } from "@/components/KeepWords";
import type { ProjectTab } from "@/components/ProjectDetailModal";
import { productionSystemFlow } from "@/data/architectureFlows";
import {
  aboutPrinciples,
  aiWorkflowClosing,
  aiWorkflowClosingList,
  aiWorkflowHeading,
  aiWorkflowIntro,
  aiWorkflowSteps,
  contactEmail,
  pricingTiers,
  projects,
  services,
  techCv,
  verifiedTechStack,
  type ProjectCaseStudy,
  type ProjectFilter,
} from "@/data/portfolio";
import { HARNESS_REPO_URL, REPO_URL } from "@/data/qaSnapshot";
import { resolveFastworkCta } from "@/lib/cta";
import { RESUME_PLACEHOLDER } from "@/town/townDialog";
import proofStyles from "./ProofStrip.module.css";

export type HeadingLevel = 3 | 4;

export function Heading({ level, className, children }: { level: HeadingLevel; className?: string; children: React.ReactNode }) {
  return level === 3 ? <h3 className={className}>{children}</h3> : <h4 className={className}>{children}</h4>;
}

/** Brief topics used by the pricing cards, word for word from the old site. */
const TIER_TOPICS: Record<string, string> = {
  "one-page": "One-page Website (อ้างอิงเริ่มต้น 2,500 บาท)",
  "business-site": "Business Website (อ้างอิงเริ่มต้น 5,500 บาท)",
  "custom-system": "Custom System / Web App (ประเมินตามขอบเขต)",
};

export const DEFAULT_BRIEF_TOPIC = "Business Website (อ้างอิงเริ่มต้น 5,500 บาท)";

// ----------------------------------------------------------------- intro

/** Who the studio is: the old hero's role line and lead. */
export function IntroPanel({ headline, availability }: { headline: "h1" | "p"; availability?: string }) {
  return (
    <div className="home-intro">
      <p className="hero-role">ศิริโชค พลสุวรรณ (จ๋าย) · AI-First Full-Stack Builder · Open to Full-Time (Bangkok / Hybrid)</p>
      {availability && (
        <p className={proofStyles.availability}>
          <KeepWords text={availability} />
        </p>
      )}
      {headline === "h1" ? (
        <h1 id="hero-title" className="world-hero-title">
          พัฒนาเว็บแอปและระบบ AI ที่ใช้งานได้จริงจากโจทย์หน้างาน
        </h1>
      ) : (
        <p className="world-hero-title home-intro-title">พัฒนาเว็บแอปและระบบ AI ที่ใช้งานได้จริงจากโจทย์หน้างาน</p>
      )}
      <p className="world-hero-lead">
        รวมผลงานระบบที่ใช้งานจริง เดโมโต้ตอบ และสรุปวิศวกรรม/QA สำหรับตรวจงานได้ใน 30 วินาที
        หรือสลับไปเดินสำรวจในเมืองพิกเซลได้ทุกเมื่อ
      </p>
    </div>
  );
}

// ----------------------------------------------------------------- about

/** The inn: the studio's approach and its working principles. */
export function AboutPanel({ level = 4 }: { level?: HeadingLevel }) {
  return (
    <div className="modal-about-grid">
      <div>
        <p className="about-quote modal-about-quote">
          &ldquo;เทคโนโลยีที่ดีไม่ใช่แค่ทำงานได้
          แต่ควรทำให้เรื่องยากกลายเป็นเรื่องที่เข้าใจและใช้งานได้ง่ายขึ้น&rdquo;
        </p>
        <p className="modal-text">
          <KeepWords text="ประสบการณ์ในธุรกิจเครื่องดื่มทำให้ผมคุ้นเคยกับบริบทของร้านค้าจริง ตั้งแต่หน้าบาร์ การรับออเดอร์ การจัดการวัตถุดิบ ไปจนถึงการตรวจสอบยอดขาย จึงนำมุมมองเหล่านั้นมาออกแบบหน้าจอและลำดับงานให้คนทำงานจริงใช้ได้คล่อง" />
        </p>
      </div>

      <div className="modal-principles-list">
        {aboutPrinciples.map((principle) => (
          <div key={principle.title} className="principle-item">
            <Heading level={level}>{principle.title}</Heading>
            <p>
              <KeepWords text={principle.description} />
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------- works

/** The guild: the works; each opens its existing interactive demo. */
export function WorksPanel({
  level = 4,
  fromList = false,
  onOpenProject,
}: {
  level?: HeadingLevel;
  fromList?: boolean;
  onOpenProject: (project: ProjectCaseStudy, tab?: ProjectTab) => void;
}) {
  const [activeFilter, setActiveFilter] = useState<ProjectFilter>("all");
  const visibleProjects =
    activeFilter === "all" ? projects : projects.filter((project) => project.filterGroup === activeFilter);
  const showProductionFlow = visibleProjects.some((project) => project.id === "line-ordering");

  return (
    <div className="home-works">
      <div className="filter-group" role="group" aria-label="กรองประเภทโครงการ">
        <button
          type="button"
          className={`filter-btn ${activeFilter === "all" ? "is-active" : ""}`}
          aria-pressed={activeFilter === "all"}
          onClick={() => setActiveFilter("all")}
        >
          ทั้งหมด ({projects.length})
        </button>
        <button
          type="button"
          className={`filter-btn ${activeFilter === "system" ? "is-active" : ""}`}
          aria-pressed={activeFilter === "system"}
          onClick={() => setActiveFilter("system")}
        >
          ระบบ &amp; POS
        </button>
        <button
          type="button"
          className={`filter-btn ${activeFilter === "website" ? "is-active" : ""}`}
          aria-pressed={activeFilter === "website"}
          onClick={() => setActiveFilter("website")}
        >
          เว็บไซต์
        </button>
      </div>

      <div className="compact-work-grid">
        {visibleProjects.map((project) => (
          <article key={project.id} className="compact-work-card">
            <div>
              <div className="case-meta-line">
                <span className="case-status-text">{project.statusType}</span>
                <span aria-hidden="true">·</span>
                <span>{project.category}</span>
              </div>
              <Heading level={level} className="compact-work-title">
                {project.title}
              </Heading>
              <p className="compact-work-sub">
                <KeepWords text={project.subtitle} />
              </p>
              {project.realUse && (
                <p className="compact-work-real-use">
                  <KeepWords text={project.realUse} />
                </p>
              )}
              <dl className="compact-work-quick">
                <div className="compact-work-quick-row">
                  <dt>โจทย์</dt>
                  <dd>
                    <KeepWords text={project.quick.problem} />
                  </dd>
                </div>
                <div className="compact-work-quick-row">
                  <dt>สถาปัตยกรรม</dt>
                  <dd>
                    <KeepWords text={project.quick.architecture} />
                  </dd>
                </div>
                <div className="compact-work-quick-row">
                  <dt>หลักฐาน</dt>
                  <dd>
                    <KeepWords text={project.quick.proof} />
                  </dd>
                </div>
              </dl>
            </div>

            <div className="compact-work-foot">
              <div className="compact-work-actions">
                {project.demoPath ? (
                  <Link
                    href={fromList && project.demoPath !== "/tarot" ? `${project.demoPath}?from=list` : project.demoPath}
                    prefetch={false}
                    className="button button-primary compact-demo-link"
                  >
                    <>{project.id === "tarot-tent" ? "ลองเล่นเลย ↗" : "เปิดเดโม่เต็มจอ ↗"}</>
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="button button-primary"
                    onClick={() => onOpenProject(project, "demo")}
                  >
                    เปิดตัวอย่างโต้ตอบ ↗
                  </button>
                )}
                <button
                  type="button"
                  className="stage-link-btn compact-detail-btn"
                  onClick={() => onOpenProject(project, "specs")}
                >
                  <KeepWords text="รายละเอียด & สถาปัตยกรรม" />
                </button>
                {project.id === "portfolio-site" && (
                  <a
                    href={REPO_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="button button-secondary compact-github-link"
                  >
                    GitHub ↗
                  </a>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>

      {showProductionFlow && (
        <ArchitectureFlow flow={productionSystemFlow} level={level} className="compact-work-flow" />
      )}
    </div>
  );
}

// ------------------------------------------------------- services, prices

type GoalOption = "one-page" | "business-site" | "custom-system";

/** The shop: the three starting packages and their reference prices. */
export function PricingPanel({
  level = 4,
  onStartBrief,
}: {
  level?: HeadingLevel;
  onStartBrief: (topic: string) => void;
}) {
  const [selectedGoal, setSelectedGoal] = useState<GoalOption>("business-site");

  return (
    <div>
      <div className="goal-selector modal-goal-selector" role="group" aria-label="เลือกเป้าหมายเพื่อเน้นแพ็กเกจที่เหมาะสม">
        <span className="goal-selector-label">เป้าหมายของคุณ:</span>
        <button
          type="button"
          className={`goal-btn ${selectedGoal === "one-page" ? "is-active" : ""}`}
          aria-pressed={selectedGoal === "one-page"}
          onClick={() => setSelectedGoal("one-page")}
        >
          หน้าเดียว เปิดตัวไว
        </button>
        <button
          type="button"
          className={`goal-btn ${selectedGoal === "business-site" ? "is-active" : ""}`}
          aria-pressed={selectedGoal === "business-site"}
          onClick={() => setSelectedGoal("business-site")}
        >
          เว็บธุรกิจหลายหน้า
        </button>
        <button
          type="button"
          className={`goal-btn ${selectedGoal === "custom-system" ? "is-active" : ""}`}
          aria-pressed={selectedGoal === "custom-system"}
          onClick={() => setSelectedGoal("custom-system")}
        >
          ระบบสั่งซื้อ / POS / Web App
        </button>
      </div>

      <div className="pricing-grid modal-pricing-grid">
        {pricingTiers.map((tier) => {
          const isRecommended = selectedGoal === tier.id;
          return (
            <article key={tier.id} className={`tier-card ${isRecommended ? "is-recommended" : ""}`}>
              <div>
                <div className="tier-top">
                  <div className="tier-meta">
                    <span>{tier.duration}</span>
                    {isRecommended && <span className="tier-rec-label">ตรงกับเป้าหมาย</span>}
                  </div>
                  <Heading level={level} className="tier-name">
                    {tier.name}
                  </Heading>
                  <p className="tier-audience">{tier.audience}</p>
                  <div className="tier-price">
                    <strong className="tabular-nums">{tier.price}</strong>
                    <span>{tier.priceUnit}</span>
                  </div>
                </div>

                <ul className="tier-list">
                  {tier.included.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>

                <p className="tier-excluded">{tier.excludedNote}</p>
              </div>

              <button
                type="button"
                className={`button ${isRecommended ? "button-primary" : "button-secondary"}`}
                onClick={() => onStartBrief(TIER_TOPICS[tier.id] ?? DEFAULT_BRIEF_TOPIC)}
              >
                {tier.ctaLabel} <span aria-hidden="true">↗</span>
              </button>
            </article>
          );
        })}
      </div>

      <p className="pricing-footnote">
        หมายเหตุ: ราคา ระยะเวลา และจำนวนรอบแก้ไขข้างต้นเป็นข้อมูลอ้างอิงเบื้องต้น
        (รอการยืนยันเป็นลายลักษณ์อักษรร่วมกันตามขอบเขตงานจริงก่อนเริ่มดำเนินงาน)
      </p>
    </div>
  );
}

/** The shop: the four kinds of service. */
export function ServicesPanel({ level = 4 }: { level?: HeadingLevel }) {
  return (
    <div className="modal-services-grid">
      {services.map((service) => (
        <article key={service.id} className="modal-service-card">
          <span className="capability-tag">{service.tag}</span>
          <Heading level={level} className="modal-service-title">
            {service.title}
          </Heading>
          <p className="modal-service-ideal">
            <KeepWords text={service.idealFor} />
          </p>
          <p className="modal-text">
            <KeepWords text={service.summary} />
          </p>
          <ul className="capability-outcomes">
            {service.outcomes.map((outcome) => (
              <li key={outcome}>
                <KeepWords text={outcome} />
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- library

/** The library: the tech the studio builds with. */
export function TechStackPanel() {
  return (
    <div className="about-stack-block">
      <span className="about-stack-label">เทคโนโลยีที่ใช้พัฒนา</span>
      <div className="about-stack-list">{verifiedTechStack.join(" · ")}</div>
    </div>
  );
}

/**
 * The library: how the Owner works with AI (Owner-approved copy, 2026-12-17),
 * each point with a small technical tag line.
 */
export function AiWorkflowPanel({ level = 3, inList = false }: { level?: HeadingLevel; inList?: boolean }) {
  return (
    <div className="ai-workflow">
      <Heading level={level} className="home-list-subtitle">
        {aiWorkflowHeading}
      </Heading>
      <p className="modal-text">
        <KeepWords text={aiWorkflowIntro} />
      </p>
      <ol className="ai-workflow-list">
        {aiWorkflowSteps.map((step) => (
          <li key={step.label} className="ai-workflow-item">
            <p className="ai-workflow-text">
              <strong>{step.label}:</strong> {step.text}
            </p>
            <p className="ai-workflow-tags" lang="en">
              {step.tags}
            </p>
          </li>
        ))}
      </ol>
      <p className="modal-text">
        <KeepWords text={inList ? aiWorkflowClosingList : aiWorkflowClosing} />
      </p>
      <a
        href={HARNESS_REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="button button-secondary"
      >
        ดู Agent Harness บน GitHub ↗
      </a>
    </div>
  );
}

/**
 * The library: work history. Sample text until the Owner gives the real
 * history (Owner, 2026-12-17: "เดี๋ยวคุณถามผมแยกทีหลังอีกที ตอนนี้ขึ้นตัวอย่าง
 * ไปก่อน").
 */
export function ResumePanel() {
  return <p className="modal-text home-sample-note">{RESUME_PLACEHOLDER}</p>;
}

// ---------------------------------------------------------------- contact

const LINE_URL = "https://line.me/ti/p/~otkjay";
const INSTAGRAM_URL = "https://www.instagram.com/srcjay.p/";

export function FreelanceContactActions({ onOpenBrief, tone = "light" }: { onOpenBrief: () => void; tone?: "dark" | "light" }) {
  const fastworkCta = resolveFastworkCta(process.env.NEXT_PUBLIC_FASTWORK_URL);
  const quietClass = tone === "dark" ? "button button-ghost-dark home-contact-quiet" : "button button-secondary home-contact-quiet";
  return (
    <>
      {fastworkCta.enabled && fastworkCta.href ? (
        <a className={quietClass} href={fastworkCta.href} target="_blank" rel="noopener noreferrer">
          ติดต่อผ่าน Fastwork <span aria-hidden="true">↗</span>
        </a>
      ) : (
        <span className="button-disabled-note" aria-label="ลิงก์โปรไฟล์ Fastwork รอการยืนยันจากเจ้าของผลงาน">
          ลิงก์โปรไฟล์ Fastwork: รอยืนยัน URL จริงก่อนเปิดใช้งาน
        </span>
      )}
      <button type="button" className={quietClass} onClick={onOpenBrief}>
        เปิดเครื่องมือเตรียมบรีฟงาน <span aria-hidden="true">↗</span>
      </button>
    </>
  );
}

/** The post office: the old footer's contact block, with the brief helper. */
export function ContactPanel({
  onOpenBrief,
  tone,
  showFreelanceActions = true,
}: {
  onOpenBrief: () => void;
  tone: "dark" | "light";
  showFreelanceActions?: boolean;
}) {
  const primaryBtnClass = tone === "dark" ? "button button-light" : "button button-primary";
  const linkClass = tone === "dark" ? "button button-ghost-dark" : "button button-secondary";
  const quietClass = tone === "dark" ? "button button-ghost-dark home-contact-quiet" : "button button-secondary home-contact-quiet";
  return (
    <div className="home-contact-rows">
      <div className="compact-footer-actions home-contact-actions">
        <a className={primaryBtnClass} href={techCv.src} download={techCv.downloadName}>
          Tech &amp; AI Product CV (PDF) <span aria-hidden="true">↓</span>
        </a>
        <a className={linkClass} href={REPO_URL} target="_blank" rel="noopener noreferrer">
          GitHub <span aria-hidden="true">↗</span>
        </a>
        <a className={linkClass} href={LINE_URL} target="_blank" rel="noopener noreferrer">
          LINE: otkjay <span aria-hidden="true">↗</span>
        </a>
        <a className={linkClass} href={`mailto:${contactEmail}`}>
          {contactEmail}
        </a>
      </div>
      <div className="compact-footer-actions home-contact-actions home-contact-row-secondary">
        {showFreelanceActions && <FreelanceContactActions onOpenBrief={onOpenBrief} tone={tone} />}
        <a className={quietClass} href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
          Instagram: srcjay.p <span aria-hidden="true">↗</span>
        </a>
      </div>
    </div>
  );
}
