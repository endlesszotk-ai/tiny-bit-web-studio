"use client";

import { useCallback, useState } from "react";
import { projects } from "@/data/portfolio";
import { briefTopicOptions } from "@/lib/briefTopics";
import { resolveFastworkCta } from "@/lib/cta";
import { ModalShell } from "./ModalShell";

interface BriefBuilderModalProps {
  isOpen: boolean;
  briefTopic: string;
  onChangeTopic: (topic: string) => void;
  onClose: () => void;
}

export function BriefBuilderModal({
  isOpen,
  briefTopic,
  onChangeTopic,
  onClose,
}: BriefBuilderModalProps) {
  const [briefReadiness, setBriefReadiness] = useState(
    "มีรายละเอียดและเป้าหมายเบื้องต้นแล้ว"
  );
  const [briefNotes, setBriefNotes] = useState("");
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "fallback">(
    "idle"
  );

  const fastworkCta = resolveFastworkCta(process.env.NEXT_PUBLIC_FASTWORK_URL);

  const compiledBrief = [
    "สวัสดีครับ สนใจสอบถามงานพัฒนาเว็บไซต์ / ระบบ",
    `- ประเภทงานที่สนใจ: ${briefTopic}`,
    `- ความพร้อมของข้อมูล: ${briefReadiness}`,
    ...(briefNotes.trim() ? [`- รายละเอียดเพิ่มเติม: ${briefNotes.trim()}`] : []),
  ].join("\n");

  const handleCopyBrief = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(compiledBrief);
        setCopyStatus("copied");
        return;
      }
      throw new Error("Clipboard API unavailable");
    } catch {
      try {
        const area = document.createElement("textarea");
        area.value = compiledBrief;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.focus();
        area.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(area);
        setCopyStatus(ok ? "copied" : "fallback");
      } catch {
        setCopyStatus("fallback");
      }
    }
  };

  const handleClose = useCallback(() => {
    setCopyStatus("idle");
    onClose();
  }, [onClose]);

  return (
    <ModalShell
      isOpen={isOpen}
      titleId="modal-brief-title"
      kicker="Start a Conversation"
      title="เตรียมข้อความบรีฟสำหรับส่งพูดคุย"
      closeLabel="ปิดหน้าต่างเตรียมบรีฟงาน"
      onClose={handleClose}
    >
      <p className="modal-text">
        เลือกหัวข้อและความพร้อมของข้อมูลเพื่อจัดข้อความบรีฟเบื้องต้น
        แล้วคัดลอกนำไปวางส่งพูดคุยได้ทันที
      </p>

      <div className="brief-fields modal-brief-fields">
        <div>
          <label className="brief-label modal-brief-label" htmlFor="modal-brief-topic">
            ประเภทงานหรือแพ็กเกจที่สนใจ
          </label>
          <select
            id="modal-brief-topic"
            className="brief-select modal-brief-input"
            value={briefTopic}
            onChange={(e) => {
              onChangeTopic(e.target.value);
              setCopyStatus("idle");
            }}
          >
            {briefTopicOptions(briefTopic, projects.map((project) => project.title)).map((topic) => (
              <option key={topic} value={topic}>
                {topic}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            className="brief-label modal-brief-label"
            htmlFor="modal-brief-readiness"
          >
            ความพร้อมของเนื้อหาและข้อมูล
          </label>
          <select
            id="modal-brief-readiness"
            className="brief-select modal-brief-input"
            value={briefReadiness}
            onChange={(e) => {
              setBriefReadiness(e.target.value);
              setCopyStatus("idle");
            }}
          >
            <option value="มีรายละเอียดและเป้าหมายเบื้องต้นแล้ว">
              มีรายละเอียดและเป้าหมายเบื้องต้นแล้ว
            </option>
            <option value="มีตัวอย่างที่ชอบ แต่ยังไม่ได้จัดเตรียมเนื้อหา">
              มีตัวอย่างที่ชอบ แต่ยังไม่ได้จัดเตรียมเนื้อหา
            </option>
            <option value="อยากปรึกษาเพื่อวางโครงสร้างตั้งแต่เริ่มต้น">
              อยากปรึกษาเพื่อวางโครงสร้างตั้งแต่เริ่มต้น
            </option>
          </select>
        </div>

        <div>
          <label className="brief-label modal-brief-label" htmlFor="modal-brief-notes">
            รายละเอียดเพิ่มเติม (สำหรับช่วยจัดข้อความคัดลอกเท่านั้น)
          </label>
          <textarea
            id="modal-brief-notes"
            className="brief-textarea modal-brief-input"
            placeholder="เช่น ลักษณะธุรกิจ สิ่งที่ต้องการให้ช่วยแก้ หรือช่วงเวลาที่อยากเปิดใช้งาน"
            value={briefNotes}
            onChange={(e) => {
              setBriefNotes(e.target.value);
              setCopyStatus("idle");
            }}
          />
        </div>
      </div>

      <div className="modal-brief-preview">
        <span className="modal-brief-preview-label">ตัวอย่างข้อความที่จะคัดลอก</span>
        <pre>{compiledBrief}</pre>
      </div>

      <div className="brief-actions modal-brief-actions">
        <button
          type="button"
          className="button button-primary"
          onClick={handleCopyBrief}
        >
          {copyStatus === "copied"
            ? "คัดลอกข้อความบรีฟแล้ว ✓"
            : "คัดลอกข้อความบรีฟงาน"}
        </button>

        {fastworkCta.enabled && fastworkCta.href ? (
          <a
            className="button button-secondary"
            href={fastworkCta.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            ติดต่อผ่าน Fastwork <span aria-hidden="true">↗</span>
          </a>
        ) : (
          <span
            className="modal-fastwork-pending"
            aria-label="ลิงก์โปรไฟล์ Fastwork รอการยืนยันจากเจ้าของผลงาน"
          >
            ลิงก์โปรไฟล์ Fastwork: รอยืนยัน URL จริงก่อนเปิดใช้งาน
          </span>
        )}
      </div>

      <p
        className={
          copyStatus === "copied"
            ? "modal-copy-feedback is-ok"
            : copyStatus === "fallback"
              ? "modal-copy-feedback is-warn"
              : "sr-only"
        }
        role="status"
        aria-live="polite"
      >
        {copyStatus === "copied"
          ? "คัดลอกข้อความเรียบร้อยแล้ว สามารถนำไปวางส่งในช่องทางติดต่อได้ทันที"
          : copyStatus === "fallback"
            ? "เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ กรุณาลากคลุมคัดลอกข้อความจากกรอบตัวอย่างด้านบนด้วยตนเอง"
            : ""}
      </p>
    </ModalShell>
  );
}
