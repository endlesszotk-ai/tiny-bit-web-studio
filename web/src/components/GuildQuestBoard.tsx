"use client";

import { useId, useState } from "react";
import { KeepWords } from "@/components/KeepWords";
import { buildQuestBrief } from "@/lib/cta";
import { questBriefTopic } from "@/lib/briefTopics";
import { questScopeGroupName } from "@/lib/questBoard";
import styles from "./GuildQuestBoard.module.css";

type Scope = "one-page" | "business-site" | "custom-system";
type AddOn = "login" | "payments" | "animation";

const addOns: { id: AddOn; label: string }[] = [
  { id: "login", label: "ระบบสมาชิก / Login" },
  { id: "payments", label: "ระบบชำระเงิน" },
  { id: "animation", label: "Motion / Animation พิเศษ" },
];

const scopeDetails: Record<Scope, { title: string; price: string; duration: string }> = {
  "one-page": { title: "Side Quest · One-page Website", price: "2,500 บาท (ราคาอ้างอิงเริ่มต้น)", duration: "ประมาณ 3 วัน (อ้างอิงเดิม)" },
  "business-site": { title: "Main Quest · Business Website", price: "5,500 บาท (ราคาอ้างอิงเริ่มต้น)", duration: "ประมาณ 5 วัน (อ้างอิงเดิม)" },
  "custom-system": { title: "Co-op Raid · Custom System / Web App", price: "ประเมินตามขอบเขต", duration: "ประเมินหลังสรุปฟังก์ชัน" },
};

/**
 * `embedded` renders the board inside its own window beside the shop (the
 * window shows the title as its h3; the summary is an h4, no section
 * padding); otherwise it is a page section with an h2 title.
 */
export function GuildQuestBoard({
  onStartBrief,
  embedded = false,
}: {
  onStartBrief: (topic: string) => void;
  embedded?: boolean;
}) {
  const scopeGroup = questScopeGroupName(useId());
  const [scope, setScope] = useState<Scope>("one-page");
  const [selected, setSelected] = useState<AddOn[]>([]);
  const [copyState, setCopyState] = useState("idle");
  const detail = scopeDetails[scope];
  const hasCustomWork = scope === "custom-system" || selected.length > 0;

  const copyBrief = async () => {
    const brief = buildQuestBrief({
      scope: detail.title,
      addOns: selected.map((id) => addOns.find((item) => item.id === id)?.label ?? id),
      estimate: hasCustomWork
        ? "ต้องประเมินเพิ่มเติมหลังสรุปขอบเขต (ยังไม่มีราคา/ระยะเวลาสำหรับส่วนเสริม)"
        : `${detail.price} · ${detail.duration}`,
    });
    try {
      await navigator.clipboard.writeText(brief);
      setCopyState("copied");
      return;
    } catch {
      // Fall back to a temporary off-screen textarea when Clipboard API fails.
    }
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const textarea = document.createElement("textarea");
    textarea.value = brief;
    textarea.readOnly = true;
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    textarea.style.opacity = "0";
    textarea.setAttribute("aria-hidden", "true");
    document.body.appendChild(textarea);
    try {
      textarea.focus();
      textarea.select();
      const copied = document.execCommand("copy");
      setCopyState(copied ? "copied" : "failed");
    } catch {
      setCopyState("failed");
    } finally {
      textarea.remove();
      previousFocus?.focus();
    }
  };

  const briefTopic = questBriefTopic(
    scope,
    addOns.filter((item) => selected.includes(item.id)).map((item) => item.label),
  );

  const Wrapper = embedded ? "div" : "section";
  const SummaryTag = embedded ? "h4" : "h3";

  return (
    <Wrapper
      id={embedded ? undefined : "guild-quest-board"}
      className={embedded ? styles.embedded : styles.section}
      aria-labelledby={embedded ? undefined : "guild-title"}
    >
      <div className={embedded ? undefined : styles.inner}>
        <p className={styles.kicker}>TINY BIT WEB STUDIO · GUILD BOARD</p>
        {!embedded && (
          <h2 id="guild-title" className={styles.title}>
            <KeepWords text="เลือก Quest สำหรับโปรเจกต์ของคุณ" />
          </h2>
        )}
        <p className={styles.intro}>เลือกขอบเขตและฟีเจอร์ที่ต้องการ เพื่อจัดทำบรีฟเบื้องต้น ราคาที่แสดงเป็นราคาอ้างอิงจากแพ็กเกจปัจจุบัน ไม่ใช่ใบเสนอราคาสุดท้าย</p>
        <div className={styles.grid}>
          <div className={styles.options}>
            <fieldset>
              <legend>เลือกประเภท Quest</legend>
              {(["one-page", "business-site", "custom-system"] as Scope[]).map((id) => (
                <label key={id} className={styles.option}>
                  <input type="radio" name={scopeGroup} checked={scope === id} onChange={() => { setScope(id); setCopyState("idle"); }} />
                  <span>{scopeDetails[id].title}</span>
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>เพิ่มความสามารถ (ส่วนเสริมต้องประเมินราคา)</legend>
              {addOns.map((item) => (
                <label key={item.id} className={styles.option}>
                  <input
                    type="checkbox"
                    checked={selected.includes(item.id)}
                    onChange={(event) => {
                      setSelected((current) => event.target.checked ? [...current, item.id] : current.filter((entry) => entry !== item.id));
                      setCopyState("idle");
                    }}
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </fieldset>
          </div>
          <aside className={styles.summary}>
            <span className={styles.summaryLabel}>QUEST SUMMARY</span>
            <SummaryTag>{detail.title}</SummaryTag>
            <p><strong>งบประมาณ:</strong> {hasCustomWork ? "ต้องประเมินเพิ่มเติม" : detail.price}</p>
            <p><strong>ระยะเวลา:</strong> {hasCustomWork ? "ต้องประเมินเพิ่มเติม" : detail.duration}</p>
            <p className={styles.caveat}>เมื่อเพิ่มระบบสมาชิก ระบบชำระเงิน หรือแอนิเมชันพิเศษ จะยังไม่แสดงราคาหรือกำหนดส่งอัตโนมัติจนกว่าจะสรุปขอบเขตจริง</p>
            <button type="button" className={styles.primary} onClick={() => onStartBrief(briefTopic)}>เริ่มคุย Quest นี้</button>
            <button type="button" className={styles.secondary} onClick={copyBrief}>คัดลอก Quest Brief</button>
            <p className={copyState === "idle" ? "sr-only" : undefined} role="status" aria-live="polite">
              {copyState === "copied"
                ? "คัดลอกบรีฟแล้ว"
                : copyState === "failed"
                  ? "คัดลอกอัตโนมัติไม่ได้ กรุณาลองอีกครั้งจากเบราว์เซอร์ที่รองรับ Clipboard"
                  : ""}
            </p>
          </aside>
        </div>
      </div>
    </Wrapper>
  );
}
