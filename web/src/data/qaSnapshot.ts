export const REPO_URL = "https://github.com/endlesszotk-ai/tiny-bit-web-studio";
export const HARNESS_REPO_URL = "https://github.com/endlesszotk-ai/agent-harness";

export const qaSnapshotHeading = "Engineering & QA Snapshot";

export const qaSnapshotNote =
  "จำนวนเทสต์และ First Load JS วัดที่ commit a10c331 ตัวเลขอื่นวัดและนับที่ commit 9767acb ทั้งหมดเมื่อ 2026-12-29 เป็นผลทดสอบในสภาพควบคุม ไม่ใช่ข้อมูลจากผู้ใช้จริง";

export const qaSnapshotRepoNote =
  "repo สาธารณะเป็นสำเนาฉบับโชว์ ประวัติ commit เริ่มใหม่ และใช้ภาพเมืองชุดแทนที่";

export type LighthouseBand = "good" | "medium" | "poor";

export function lighthouseBand(score: number): LighthouseBand {
  if (score >= 90) return "good";
  if (score >= 50) return "medium";
  return "poor";
}

export interface QaSnapshotMetric {
  readonly value: string;
  readonly label: string;
  readonly wide?: boolean;
}

export interface QaSnapshotBreakdownItem {
  readonly label: string;
  readonly count: number;
}

export interface QaSnapshotTable {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface QaSnapshotCard {
  readonly id: "performance" | "qa" | "security" | "workflow";
  readonly title: string;
  readonly table?: QaSnapshotTable;
  readonly metrics: readonly QaSnapshotMetric[];
  readonly breakdownHeading?: string;
  readonly breakdown?: readonly QaSnapshotBreakdownItem[];
  readonly notes: readonly string[];
}

export const qaSnapshotCards: readonly QaSnapshotCard[] = [
  {
    id: "performance",
    title: "Performance & Reliability",
    table: {
      columns: ["หน้า / อุปกรณ์", "Performance", "FCP", "LCP"],
      rows: [
        ["เมือง (/) · Mobile", "76", "1.2 วิ", "1.2 วิ"],
        ["เมือง (/) · Desktop", "99", "0.3 วิ", "0.3 วิ"],
        ["แบบรายการ · Mobile", "90", "1.2 วิ", "1.2 วิ"],
        ["แบบรายการ · Desktop", "100", "0.4 วิ", "0.4 วิ"],
      ],
    },
    metrics: [
      {
        value: "100",
        label: "Accessibility, Best Practices และ SEO (ทั้งสองหน้า ทั้ง Mobile และ Desktop)",
      },
      {
        value: "256 kB",
        label: "First Load JS ของหน้าแรก (next build)",
      },
    ],
    notes: [
      "Lighthouse 13.9.1 บนเว็บจริง ค่ามัธยฐาน 3 รอบ รัน Chromium แบบ headless บนมือถือ Android โดยใช้โปรไฟล์จำลอง Mobile และ Desktop ของ Lighthouse",
    ],
  },
  {
    id: "qa",
    title: "Automated QA",
    metrics: [
      {
        value: "1,086 / 1,086",
        label: "เทสต์ผ่าน (node:test)",
      },
    ],
    breakdownHeading: "แยกตามหมวด (จำนวนเทสต์)",
    breakdown: [
      { label: "เดโมระบบธุรกิจ (LINE Ordering, Kradok POS, LineQoa)", count: 188 },
      { label: "ไพ่ทาโรต์และ /api/tarot", count: 117 },
      { label: "เนื้อหาเว็บและหน้าแบบรายการ", count: 78 },
      { label: "ตัดคำไทย ฟอนต์ คอนทราสต์ และโฟกัส", count: 27 },
      { label: "เมืองพิกเซล ห้อง ตัวละคร และการควบคุม", count: 333 },
      { label: "มินิเกมและเควสต์", count: 343 },
    ],
    notes: [
      "เป็น Unit test ระดับโมดูลและ API route ยังไม่มีชุด E2E อัตโนมัติ",
    ],
  },
  {
    id: "security",
    title: "AI & Security",
    metrics: [
      {
        value: "20 ครั้ง / 24 ชม.",
        label: "จำกัดการเรียก AI ต่อ IP (นับในหน่วยความจำของแต่ละเซิร์ฟเวอร์ จึงกันได้ระดับหนึ่ง)",
      },
      {
        value: "30 วิ",
        label: "หมดเวลาแล้วใช้คำทำนายสำรองของเว็บ",
      },
      {
        value: "ประมาณ 3 วิ",
        label: "เวลาตอบของ /api/tarot บนเว็บจริง (ลอง 3 คำขอ ได้คำตอบจาก AI 2 ครั้ง อีกครั้งใช้คำทำนายสำรอง)",
      },
    ],
    notes: [
      "หน้าไพ่ทาโรต์เรียก Gemini ผ่าน API ฝั่งเซิร์ฟเวอร์ คีย์ไม่ถูกส่งมาที่เบราว์เซอร์ และตรวจทั้งข้อมูลที่ส่งเข้าและคำตอบของ AI ก่อนแสดง",
      "เดโม LINE Ordering, Kradok POS และ LineQoa ใช้ข้อมูลตัวอย่างในเบราว์เซอร์ ไม่ต่อฐานข้อมูล LINE หรือระบบชำระเงินจริง",
    ],
  },
  {
    id: "workflow",
    title: "UX & Workflow",
    metrics: [
      {
        value: "14–29 ธ.ค. 2026",
        label: "ช่วงเวลาพัฒนาตามประวัติ git",
        wide: true,
      },
      {
        value: "439",
        label: "commits บนสาขา main",
      },
      {
        value: "143",
        label: "Pull Request ที่ merge แล้ว",
      },
    ],
    notes: [
      "เขียนโค้ดด้วย AI ตามกระบวนการของผม และผมอนุมัติก่อน merge ทุกครั้ง",
      "ดูเนื้อหาแบบรายการได้โดยไม่ต้องเล่นเกม หน้าต่างปิดด้วยปุ่ม Esc และเคารพการตั้งค่าลดการเคลื่อนไหว",
    ],
  },
];
