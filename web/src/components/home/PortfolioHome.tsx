"use client";

/**
 * The home page (redesign, Owner 2026-12-17): the pixel town full screen,
 * and a plain "อ่านแบบรายการ" list view with the same content. A building's
 * door leads into its room, where that building's window opens (the gallery
 * has its photo frames instead); the list view is server-rendered too, so
 * search engines and visitors without JavaScript can read every section.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BuildingEntry } from "@/components/town/TownScene";
// Static, not dynamic: the site's main content is behind these doors, so it must not wait for a late chunk.
import InteriorScene from "@/components/town/InteriorScene";
import LazyBoundary from "@/components/town/LazyBoundary";
import { PixelStepWipe } from "@/components/PixelStepWipe";
import { PixelIcon } from "@/components/PixelIcon";
import { ProjectDetailModal, type ProjectTab } from "@/components/ProjectDetailModal";
import { ModalShell } from "@/components/ModalShell";
import { KeepWords } from "@/components/KeepWords";
import { GuildQuestBoard } from "@/components/GuildQuestBoard";
import { BriefBuilderModal } from "@/components/PortfolioModals";
import { projects, techCv, type ProjectCaseStudy } from "@/data/portfolio";
import { REPO_URL } from "@/data/qaSnapshot";
import { careerListSection, freelanceZoneCopy, heroAvailability } from "@/data/recruiter";
import { bookCopy } from "@/data/stampBook";
import { projectBriefTopic } from "@/lib/briefTopics";
import { BUG_HUNT_KEY } from "@/town/bugHunt/questRun";
import { TAROT_ROOM_ID, isInteriorId } from "@/town/interiors";
import { STAMP_PLACES, earnedPlaces } from "@/town/stampBook";
import { GALLERY_BUILDING_ID, type TownSectionId } from "@/town/townMap";
import { SHOW_RESUME } from "@/town/townDialog";
import { STAMP_KEY } from "@/town/townSave";
import { hasGalleryPhotos } from "@/data/gallery";
import { CareerPanel } from "./CareerPanel";
import { CvChoice } from "./CvChoice";
import { GalleryPanel } from "./GalleryPanel";
import { MobileCliWorkflow } from "./MobileCliWorkflow";
import { NextTechnicalFocus } from "./NextTechnicalFocus";
import { ProofStrip } from "./ProofStrip";
import { QaSnapshot } from "./QaSnapshot";
import { SanitizedArchFold } from "./SanitizedArchFold";
import zoneStyles from "./FreelanceZone.module.css";
import {
  AboutPanel,
  AiWorkflowPanel,
  ContactPanel,
  DEFAULT_BRIEF_TOPIC,
  FreelanceContactActions,
  IntroPanel,
  PricingPanel,
  ResumePanel,
  ServicesPanel,
  TechStackPanel,
  WorksPanel,
} from "./SitePanels";

// Loaded dynamically (SSR kept) so /?view=list does not download the town until requested.
const TownScene = dynamic(() => import("@/components/town/TownScene"), {
  loading: () => <div style={{ position: "fixed", inset: 0 }} aria-hidden="true" />,
});
// The gallery map loads only once the hero walks in.
const GalleryScene = dynamic(() => import("@/components/town/GalleryScene"), { ssr: false });
const TarotRoomScene = dynamic(() => import("@/components/town/tarot/TarotRoomScene"), { ssr: false });

type View = "game" | "list";
type WindowId = TownSectionId;
type ShopTab = "pricing" | "services";

/** Each window: the building's name as the kicker, the old site's heading as the title. */
const WINDOWS: Record<WindowId, { kicker: string; title: string; closeLabel: string }> = {
  about: { kicker: "โรงเตี๊ยม", title: "แนวคิดจากหน้างานจริง", closeLabel: "ปิดหน้าต่างโรงเตี๊ยม" },
  works: { kicker: "กิลด์ช่างฝีมือ", title: "ผลงานหลักและตัวอย่างแบบโต้ตอบ", closeLabel: "ปิดหน้าต่างกิลด์ช่างฝีมือ" },
  services: { kicker: "ร้านค้า", title: "ขอบเขตบริการและแพ็กเกจเริ่มต้น", closeLabel: "ปิดหน้าต่างร้านค้า" },
  // The quest board beside the shop (Owner, 2026-12-17): its own window.
  quest: { kicker: "บอร์ดเควสต์", title: "เลือก Quest สำหรับโปรเจกต์ของคุณ", closeLabel: "ปิดหน้าต่างบอร์ดเควสต์" },
  contact: { kicker: "ที่ทำการไปรษณีย์", title: "พร้อมเริ่มพูดคุยโปรเจกต์ของคุณแล้วหรือยัง?", closeLabel: "ปิดหน้าต่างที่ทำการไปรษณีย์" },
  // The resume is hidden for now (SHOW_RESUME, Owner 2026-12-17); the library keeps tech and process.
  resume: {
    kicker: "หอสมุด",
    title: SHOW_RESUME ? "เทคโนโลยี ขั้นตอนงาน และเรซูเม่" : "เทคโนโลยีและวิธีทำงาน",
    closeLabel: "ปิดหน้าต่างหอสมุด",
  },
  // The coffee shop holds the Owner's coffee-career history (Owner, 2026-12-17: "ร้านกาแฟมีเพื่อการนี้").
  career: { kicker: "ร้านกาแฟ", title: "ประวัติงานสายกาแฟ", closeLabel: "ปิดหน้าต่างร้านกาแฟ" },
};

const NO_SCRIPT_CSS = "<style>#town-view{display:none!important}#list-view{display:block!important}</style>";

export default function PortfolioHome({ initialView = "game" }: { initialView?: View } = {}) {
  const [view, setView] = useState<View>(initialView);
  const [townWanted, setTownWanted] = useState(initialView === "game");
  const [menuOpen, setMenuOpen] = useState(false);
  const [openWindow, setOpenWindow] = useState<WindowId | null>(null);
  const [shopTab, setShopTab] = useState<ShopTab>("pricing");
  const [selectedProject, setSelectedProject] = useState<{
    project: ProjectCaseStudy;
    tab: ProjectTab;
    seq: number;
  } | null>(null);
  const [wipeKey, setWipeKey] = useState(0);
  const [briefOpen, setBriefOpen] = useState(false);
  const [briefTopic, setBriefTopic] = useState(DEFAULT_BRIEF_TOPIC);
  const [stampAnnounce, setStampAnnounce] = useState("");
  const stampCountRef = useRef<number | null>(null);
  /** Set while the hero is inside a building. */
  const [inside, setInside] = useState<BuildingEntry | null>(null);
  const leaveBuilding = useCallback(() => setInside(null), []);
  const listTopRef = useRef<HTMLDivElement | null>(null);
  const openWindowRef = useRef(openWindow);
  openWindowRef.current = openWindow;
  /** The building window to reopen once a project or the brief helper closes. */
  const returnWindowRef = useRef<WindowId | null>(null);
  const pendingHashRef = useRef<string | null>(null);
  const questDetailsRef = useRef<HTMLDetailsElement | null>(null);

  const scrollToListHash = useCallback((hash: string) => {
    if (!hash) return;
    if ((hash === "services" || hash === "guild-quest-board") && questDetailsRef.current) {
      questDetailsRef.current.open = true;
    }
    window.requestAnimationFrame(() => {
      document.getElementById(hash)?.scrollIntoView({ behavior: "instant" });
    });
  }, []);

  // ?view=list (and the old ?view=resume link) opens the list view.
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("view");
    if (v === "list" || v === "resume") {
      const hash = window.location.hash.slice(1);
      if (hash) pendingHashRef.current = hash;
      setView("list");
    }
  }, []);

  useEffect(() => {
    if (view !== "list" || !pendingHashRef.current) return;
    const hash = pendingHashRef.current;
    pendingHashRef.current = null;
    scrollToListHash(hash);
  }, [view, scrollToListHash]);

  useEffect(() => {
    if (view !== "list") return;
    const onHashChange = () => {
      const hash = window.location.hash.slice(1);
      if (hash === "services" || hash === "guild-quest-board") scrollToListHash(hash);
    };
    const onClick = (event: MouseEvent) => {
      const target =
        event.target instanceof Element
          ? event.target.closest('a[href="#services"], a[href="#guild-quest-board"]')
          : null;
      if (!target) return;
      const hash = target.getAttribute("href")?.slice(1);
      if (!hash) return;
      event.preventDefault();
      if (window.location.hash !== `#${hash}`) {
        window.history.replaceState(null, "", `#${hash}`);
      }
      scrollToListHash(hash);
    };
    window.addEventListener("hashchange", onHashChange);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      document.removeEventListener("click", onClick);
    };
  }, [view, scrollToListHash]);

  const showView = useCallback((next: View) => {
    setMenuOpen(false);
    if (next === "game") setTownWanted(true);
    setView(next);
    const url = new URL(window.location.href);
    if (next === "list") url.searchParams.set("view", "list");
    else url.searchParams.delete("view");
    window.history.replaceState(null, "", url);
    window.setTimeout(() => {
      if (next === "list") {
        window.scrollTo(0, 0);
        listTopRef.current?.focus();
      } else {
        // The last scene canvas: the room's when the hero is inside one, else the town's.
        const scenes = document.querySelectorAll<HTMLCanvasElement>('#town-view canvas[role="img"]');
        scenes[scenes.length - 1]?.focus();
      }
    }, 0);
  }, []);

  const showList = useCallback(() => showView("list"), [showView]);
  const showTown = useCallback(() => showView("game"), [showView]);

  const onOpenSection = useCallback((section: TownSectionId) => {
    if (section === "services") setShopTab("pricing");
    setOpenWindow(section);
  }, []);

  const closeWindow = useCallback(() => setOpenWindow(null), []);

  const openProject = useCallback((project: ProjectCaseStudy, tab: ProjectTab = "demo") => {
    returnWindowRef.current = openWindowRef.current;
    setOpenWindow(null);
    setWipeKey((k) => k + 1);
    setSelectedProject((prev) => ({ project, tab, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const openBrief = useCallback((topic?: string) => {
    setMenuOpen(false);
    if (topic) setBriefTopic(topic);
    if (openWindowRef.current) returnWindowRef.current = openWindowRef.current;
    setOpenWindow(null);
    setSelectedProject(null);
    setBriefOpen(true);
  }, []);

  const startBrief = useCallback((topic: string) => openBrief(topic), [openBrief]);
  const openBriefDefault = useCallback(() => openBrief(), [openBrief]);

  const reopenReturn = useCallback(() => {
    const w = returnWindowRef.current;
    returnWindowRef.current = null;
    if (w) setOpenWindow(w);
  }, []);

  const closeProject = useCallback(() => {
    setSelectedProject(null);
    reopenReturn();
  }, [reopenReturn]);

  const inquireProject = useCallback(
    (project: ProjectCaseStudy) => openBrief(projectBriefTopic(project.title)),
    [openBrief],
  );

  const closeBrief = useCallback(() => {
    setBriefOpen(false);
    reopenReturn();
  }, [reopenReturn]);

  useEffect(() => {
    const readStampCount = () => {
      try {
        return earnedPlaces(window.localStorage.getItem(STAMP_KEY), window.localStorage.getItem(BUG_HUNT_KEY)).length;
      } catch {
        return 0;
      }
    };
    // Initial load: record current count without announcing.
    stampCountRef.current = readStampCount();
    const onStampChange = () => {
      const next = readStampCount();
      const prev = stampCountRef.current ?? next;
      stampCountRef.current = next;
      if (next > prev) {
        setStampAnnounce(`${bookCopy.title} ${bookCopy.count(next, STAMP_PLACES.length)}`);
      } else if (next < prev) {
        setStampAnnounce("");
      }
    };
    window.addEventListener("tinybit:stamp-change", onStampChange);
    return () => window.removeEventListener("tinybit:stamp-change", onStampChange);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [menuOpen]);

  const paused = openWindow !== null || selectedProject !== null || briefOpen;
  const win = openWindow ? WINDOWS[openWindow] : null;
  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <noscript dangerouslySetInnerHTML={{ __html: NO_SCRIPT_CSS }} />

      <div id="town-view" hidden={view !== "game"}>
        {townWanted && (
          <LazyBoundary onFail={showList}>
            <TownScene
              onOpenSection={onOpenSection}
              paused={paused}
              active={view === "game" && !inside}
              onShowList={showList}
              onEnterBuilding={setInside}
              inside={view === "game" ? (inside?.buildingId ?? null) : null}
            />
          </LazyBoundary>
        )}
        {inside?.buildingId === GALLERY_BUILDING_ID && (
          <LazyBoundary onFail={leaveBuilding}>
            <GalleryScene {...inside} active={view === "game" && !paused} onExit={leaveBuilding} onShowList={showList} />
          </LazyBoundary>
        )}
        {inside?.buildingId === TAROT_ROOM_ID && (
          <LazyBoundary onFail={leaveBuilding}>
            <TarotRoomScene
              art={inside.art}
              heroIndex={inside.heroIndex}
              labelFont={inside.labelFont}
              night={inside.night}
              outfit={inside.outfit}
              paused={paused}
              active={view === "game"}
              onExit={leaveBuilding}
              onShowList={showList}
            />
          </LazyBoundary>
        )}
        {inside && isInteriorId(inside.buildingId) && (
          <InteriorScene
            key={inside.buildingId}
            id={inside.buildingId}
            art={inside.art}
            heroIndex={inside.heroIndex}
            labelFont={inside.labelFont}
            night={inside.night}
            outfit={inside.outfit}
            paused={paused}
            active={view === "game"}
            onOpenSection={onOpenSection}
            onExit={leaveBuilding}
            onShowList={showList}
          />
        )}
      </div>

      <div id="list-view" className="home-list" hidden={view !== "list"}>
        <div ref={listTopRef} id="top" tabIndex={-1} className="home-list-top">
          <a className="skip-link" href="#main-content">
            ข้ามไปยังเนื้อหาหลัก
          </a>

          <header className="site-header">
            <nav className="nav-shell" aria-label="เมนูหลัก">
              <a className="brand" href="#top" onClick={closeMenu}>
                <span className="brand-mark" aria-hidden="true">
                  T
                </span>
                <span className="brand-wordmark">Tiny Bit Web Studio</span>
              </a>
              <div className={`nav-links ${menuOpen ? "is-open" : ""}`} id="primary-navigation">
                <div className="nav-link-group">
                  <a className="nav-item" href="#work" onClick={closeMenu}>
                    ผลงาน
                  </a>
                  <a className="nav-item" href="#engineering-qa" onClick={closeMenu}>
                    Engineering &amp; QA
                  </a>
                  <a className="nav-item" href="#about" onClick={closeMenu}>
                    แนวคิด &amp; AI
                  </a>
                  <a className="nav-item" href="#career" onClick={closeMenu}>
                    ประสบการณ์
                  </a>
                </div>
                {/* Back to town sits beside the CV link (Owner, 2026-12-17). */}
                <div className="nav-actions">
                  <button type="button" className="nav-cta nav-cta-town" onClick={showTown}>
                    <span aria-hidden="true">←</span> กลับไปที่เมือง
                  </button>
                  <a
                    className="nav-cta nav-cta-cv"
                    href={techCv.src}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={closeMenu}
                  >
                    Tech &amp; AI Product CV (PDF) <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </div>
              <div className="nav-header-end">
                <a
                  className="nav-icon-link"
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="GitHub repository ของเว็บนี้ (เปิดแท็บใหม่)"
                >
                  <PixelIcon name="github" />
                  <span className="nav-icon-link-label">GitHub</span>
                </a>
                <button
                  className="menu-toggle"
                  type="button"
                  aria-label={menuOpen ? "ปิดเมนูนำทาง" : "เปิดเมนูนำทาง"}
                  aria-expanded={menuOpen}
                  aria-controls="primary-navigation"
                  onClick={() => setMenuOpen((open) => !open)}
                >
                  <span />
                  <span />
                </button>
              </div>
            </nav>
          </header>
        </div>

        <main id="main-content">
          <section className="world-hero-section compact-hero" aria-labelledby="hero-title">
            <div className="container">
              <div className="world-hero-intro">
                <IntroPanel headline="h1" availability={heroAvailability} />
                <div className="world-hero-links">
                  <a className="button button-primary" href="#work">
                    ดูผลงาน ({projects.length}) <span aria-hidden="true">↓</span>
                  </a>
                  <a className="button button-secondary" href={techCv.src} target="_blank" rel="noopener noreferrer">
                    Tech &amp; AI Product CV (PDF) <span aria-hidden="true">↗</span>
                  </a>
                  <a className="hero-qa-link" href="#engineering-qa">
                    Engineering &amp; QA <span aria-hidden="true">↓</span>
                  </a>
                </div>
              </div>
              <ProofStrip />
            </div>
          </section>

          <section className="projects-section compact-projects-section" id="work" aria-labelledby="work-title">
            <div className="container">
              <div className="compact-section-head">
                <div>
                  <p className="section-kicker">Selected Case Studies</p>
                  <h2 className="section-title" id="work-title">
                    ผลงานหลักและตัวอย่างแบบโต้ตอบ
                  </h2>
                </div>
              </div>
              <WorksPanel level={3} fromList onOpenProject={openProject} />
            </div>
          </section>

          <section className="studio-hub-section" id="about" aria-labelledby="about-title">
            <div className="container">
              <div className="compact-section-head">
                <div>
                  <p className="section-kicker">Studio Approach &amp; Process</p>
                  <h2 className="section-title" id="about-title">
                    แนวคิดและวิธีทำงาน
                  </h2>
                </div>
              </div>
              <div className="home-list-block" id="engineering-qa">
                <QaSnapshot level={3} />
                <SanitizedArchFold />
              </div>
              <div className="home-list-block">
                <MobileCliWorkflow />
              </div>
              <div className="home-list-block">
                <AboutPanel level={3} />
              </div>
              <div className="home-list-block">
                <TechStackPanel />
              </div>
              <div className="home-list-block">
                <AiWorkflowPanel level={3} inList />
              </div>
              <div className="home-list-block">
                <NextTechnicalFocus />
              </div>
              <div className="home-list-block" id="resume">
                <h3 className="home-list-subtitle">เรซูเม่</h3>
                <CvChoice />
              </div>
              {SHOW_RESUME && (
                <div className="home-list-block">
                  <ResumePanel />
                </div>
              )}
            </div>
          </section>

          <section className="studio-hub-section" id="career" aria-labelledby="career-title">
            <div className="container">
              <div className="compact-section-head">
                <div>
                  <p className="section-kicker">{careerListSection.kicker}</p>
                  <h2 className="section-title" id="career-title">
                    {careerListSection.title}
                  </h2>
                </div>
              </div>
              <div className={zoneStyles.careerSummary}>
                <h3 className={zoneStyles.careerSummaryHeading}>{careerListSection.summaryHeading}</h3>
                <p className={zoneStyles.careerSummaryText}>
                  <KeepWords text={careerListSection.summaryText} />
                </p>
              </div>
              <div className={zoneStyles.careerCvBlock}>
                <CvChoice />
              </div>
              <div className={zoneStyles.careerPanelBlock}>
                <CareerPanel level={3} showTechCv={false} resumeButtonVariant="secondary" />
              </div>
            </div>
          </section>

          {hasGalleryPhotos && (
            <section className="studio-hub-section" id="gallery" aria-labelledby="gallery-title">
              <div className="container">
                <div className="compact-section-head">
                  <div>
                    <p className="section-kicker">Film Gallery</p>
                    <h2 className="section-title" id="gallery-title">
                      แกลเลอรี่ภาพถ่ายฟิล์ม
                    </h2>
                  </div>
                </div>
                <GalleryPanel level={3} />
              </div>
            </section>
          )}

          <div className={zoneStyles.questFoldWrap}>
            <details ref={questDetailsRef} className={zoneStyles.questDetails}>
              <summary className={`container ${zoneStyles.questSummaryWrap}`}>
                <span className={zoneStyles.questSummaryBar}>
                  <span className={zoneStyles.questSummary}>
                    <span className={zoneStyles.summaryClosed}>
                      <KeepWords text={freelanceZoneCopy.summaryClosed} />
                    </span>
                    <span className={zoneStyles.summaryOpen}>
                      <KeepWords text={freelanceZoneCopy.summaryOpen} />
                    </span>
                  </span>
                </span>
              </summary>
              <section className="studio-hub-section" id="services" aria-labelledby="services-title">
                <div className="container">
                  <div className="compact-section-head">
                    <div>
                      <p className="section-kicker">Services &amp; Pricing Scope</p>
                      <h2 className="section-title" id="services-title">
                        ขอบเขตบริการและแพ็กเกจเริ่มต้น
                      </h2>
                    </div>
                  </div>
                  <PricingPanel level={3} onStartBrief={startBrief} />
                  <div className="home-list-block">
                    <ServicesPanel level={3} />
                  </div>
                  <div className="home-list-block compact-footer-actions home-contact-actions">
                    <FreelanceContactActions onOpenBrief={openBriefDefault} tone="light" />
                  </div>
                </div>
              </section>
              <GuildQuestBoard onStartBrief={startBrief} />
            </details>
          </div>
        </main>

        <footer className="site-footer compact-footer" id="contact">
          <div className="container">
            <div className="compact-footer-cta">
              <div>
                <p className="footer-kicker">Start a Conversation</p>
                <h2><KeepWords text="ติดต่อเพื่อพูดคุยโอกาสทำงานหรือโปรเจกต์" /></h2>
                <p className="footer-desc">
                  ดาวน์โหลด CV ดูโค้ดบน GitHub หรือติดต่อทาง LINE และอีเมลได้ทันที ส่วนงานอิสระมีเครื่องมือเตรียมบรีฟอยู่ในส่วนบริการรับพัฒนาอิสระ
                </p>
              </div>
              <ContactPanel tone="dark" onOpenBrief={openBriefDefault} showFreelanceActions={false} />
            </div>
            <div className="footer-bottom">
              <a className="brand footer-brand" href="#top">
                <span className="brand-mark" aria-hidden="true">
                  T
                </span>
                <span className="brand-wordmark">Tiny Bit Web Studio</span>
              </a>
              <span>© {new Date().getFullYear()} ศิริโชค พลสุวรรณ</span>
              <a href="#top" className="back-to-top">
                กลับขึ้นด้านบน ↑
              </a>
            </div>
          </div>
        </footer>
      </div>

      {/* Building windows (the town's doors). */}
      <ModalShell
        isOpen={win !== null}
        titleId="building-window-title"
        kicker={win?.kicker}
        title={win?.title ?? ""}
        closeLabel={win?.closeLabel ?? "ปิดหน้าต่าง"}
        onClose={closeWindow}
        wide
      >
        {openWindow === "about" && (
          <>
            <IntroPanel headline="p" />
            <AboutPanel />
          </>
        )}
        {openWindow === "works" && <WorksPanel onOpenProject={openProject} />}
        {openWindow === "services" && (
          <>
            <div className="modal-tabs" role="tablist" aria-label="เลือกดูแพ็กเกจหรือบริการ">
              {(
                [
                  ["pricing", "เทียบแพ็กเกจเริ่มต้น (3)"],
                  ["services", "รายละเอียดบริการ (4)"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`shop-tab-${id}`}
                  aria-selected={shopTab === id}
                  aria-controls="shop-tab-panel"
                  className={`modal-tab-btn ${shopTab === id ? "is-active" : ""}`}
                  onClick={() => setShopTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div role="tabpanel" id="shop-tab-panel" aria-labelledby={`shop-tab-${shopTab}`}>
              {shopTab === "pricing" && <PricingPanel onStartBrief={startBrief} />}
              {shopTab === "services" && <ServicesPanel />}
            </div>
          </>
        )}
        {openWindow === "quest" && <GuildQuestBoard onStartBrief={startBrief} embedded />}
        {openWindow === "contact" && (
          <>
            <p className="modal-text">กดเปิดเครื่องมือเตรียมบรีฟเพื่อจัดข้อความสรุปขอบเขตและคัดลอกส่งพูดคุยได้ทันที</p>
            <ContactPanel tone="light" onOpenBrief={openBriefDefault} />
          </>
        )}
        {openWindow === "career" && <CareerPanel />}
        {openWindow === "resume" && (
          <>
            <TechStackPanel />
            <AiWorkflowPanel level={4} />
            <QaSnapshot level={4} />
            {SHOW_RESUME && (
              <>
                <p className="home-list-subtitle">เรซูเม่</p>
                <ResumePanel />
              </>
            )}
          </>
        )}
      </ModalShell>

      <ProjectDetailModal
        project={selectedProject?.project ?? null}
        initialTab={selectedProject?.tab ?? "demo"}
        openKey={selectedProject?.seq ?? 0}
        onClose={closeProject}
        onInquireProject={inquireProject}
      />
      <BriefBuilderModal isOpen={briefOpen} briefTopic={briefTopic} onChangeTopic={setBriefTopic} onClose={closeBrief} />
      <PixelStepWipe triggerKey={wipeKey} />
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {stampAnnounce}
      </div>
    </>
  );
}
