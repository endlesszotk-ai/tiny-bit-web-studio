import { qaSnapshotCards } from "./qaSnapshot.ts";

export interface ProofStripItem {
  readonly value: string;
  readonly label: string;
}

const qaCard = qaSnapshotCards.find((card) => card.id === "qa");
const automatedTestsValue = qaCard?.metrics[0]?.value ?? "";

export const proofStripItems: readonly ProofStripItem[] = [
  {
    value: automatedTestsValue,
    label: "Automated Tests (node:test)",
  },
  {
    value: "100 / 100 / 100",
    label: "Lighthouse A11y · Best Practices · SEO",
  },
  {
    value: "Production",
    label: "LINE LIFF & Kradok POS ใช้งานจริง",
  },
  {
    value: "Multi-Model",
    label: "Claude Code CLI + agy Harness",
  },
];

export const mobileCliWorkflow = {
  heading: "Production-Grade Mobile CLI Workflow",
  items: [
    "พัฒนาโปรเจกต์ทั้งหมดบน Huawei MatePad ผ่าน Termux โดยควบคุมงานจาก Terminal ทั้งหมด",
    "ใช้ Claude Code CLI เป็นตัววางแผน (Orchestrator / Planner / Reviewer) และเรียก agy CLI ผ่าน CLI Wrapper ทำหน้าที่ Scanner (สแกนโค้ด หาจุดแก้ ตรวจ diff) และ Coder (ลงมือแก้โค้ดและเขียนเทสต์)",
    "รัน lint, typecheck, node:test (1,086 เทสต์) และ build pipeline จาก CLI โดยตรง พิสูจน์ความเข้าใจระบบระดับ low-level วินัยการทำงานผ่าน Terminal และการคุมคุณภาพงานได้จริง แม้ในสภาพแวดล้อมที่มีข้อจำกัดด้านฮาร์ดแวร์",
  ],
} as const;

export const nextTechnicalFocus = {
  heading: "Next Technical Focus (แนวทางต่อยอดเชิงลึก)",
  items: [
    {
      title: "NPU & On-Device AI",
      description:
        "ศึกษาการทำงานและการรันโมเดล AI บนอุปกรณ์โดยตรง เพื่อลด Latency และต้นทุน Inference",
    },
    {
      title: "Deep AI Automation",
      description:
        "ต่อยอดจาก Multi-Model CLI Harness สู่การออกแบบ End-to-End Agentic & System Integration Workflow (API, Webhook, MCP) สำหรับงานระดับองค์กร",
    },
  ],
} as const;

export const careerListSection = {
  kicker: "Experience & Operations Background",
  title: "ประสบการณ์การทำงานและมุมมองธุรกิจ",
  summaryHeading: "AI & Product System Building (2025–2026)",
  summaryText:
    "ประสบการณ์คุมหน้าร้านและแก้คอขวดงานปฏิบัติการจริง คือที่มาของการออกแบบและพัฒนา LINE Direct Ordering และ Kradok POS",
} as const;

export const cvChoiceCopy = {
  primaryLabel: "Tech & AI Product CV (PDF)",
  secondaryLabel: "Coffee & F&B Resume (PNG)",
  secondaryNote: "(Optional: Domain Operations Background)",
} as const;

export const freelanceZoneCopy = {
  heading: "Freelance & Side Projects · Tiny Bit Web Studio",
  questSummaryClosed: "เปิดดูบอร์ดเลือก Quest & ประเมินขอบเขตงาน",
  questSummaryOpen: "ปิดบอร์ดเลือก Quest",
} as const;
