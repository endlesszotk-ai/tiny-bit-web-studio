export const REPO_URL = "https://github.com/endlesszotk-ai/tiny-bit-web-studio";

export const qaSnapshotHeading = "Engineering & QA Snapshot";

export const qaSnapshotNote =
  "วัดและนับจากโค้ดที่ commit 6c077bb เมื่อ 2026-12-28 เป็นผลทดสอบในสภาพควบคุม ไม่ใช่ข้อมูลจากผู้ใช้จริง";

export const qaSnapshotRepoNote =
  "repo สาธารณะเป็นสำเนาฉบับโชว์ ประวัติ commit เริ่มใหม่ และใช้ภาพเมืองชุดแทนที่";

export interface QaSnapshotMetric {
  readonly value: string;
  readonly label: string;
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
  readonly notes: readonly string[];
}

export const qaSnapshotCards: readonly QaSnapshotCard[] = [
  {
    id: "performance",
    title: "Performance & Reliability",
    table: {
      columns: ["หน้า / อุปกรณ์", "Performance", "FCP", "LCP"],
      rows: [
        ["เมือง (/) · Mobile", "77", "1.2 วิ", "1.2 วิ"],
        ["เมือง (/) · Desktop", "99", "0.3 วิ", "0.3 วิ"],
        ["แบบรายการ · Mobile", "62", "1.2 วิ", "3.4 วิ"],
        ["แบบรายการ · Desktop", "87", "0.3 วิ", "0.7 วิ"],
      ],
    },
    metrics: [
      {
        value: "100",
        label: "Accessibility, Best Practices และ SEO (ทั้งสองหน้า ทั้ง Mobile และ Desktop)",
      },
      {
        value: "308 kB",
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
        value: "1,055 / 1,055",
        label: "เทสต์ผ่าน (node:test)",
      },
    ],
    notes: [
      "ครอบคลุมระบบเมืองพิกเซลและมินิเกม ไพ่ทาโรต์รวมถึง API, เดโม LINE Ordering, Kradok POS และ LineQoa, การตัดคำไทย, คอนทราสต์สีและการจัดโฟกัส",
      "เป็น Unit test ระดับโมดูลและ API route ยังไม่มีชุด E2E อัตโนมัติ",
    ],
  },
  {
    id: "security",
    title: "AI & Security",
    metrics: [
      {
        value: "5 ครั้ง / 24 ชม.",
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
        value: "14–28 ธ.ค. 2026",
        label: "ช่วงเวลาพัฒนาตามประวัติ git",
      },
      {
        value: "410",
        label: "commits บนสาขา main",
      },
      {
        value: "134",
        label: "Pull Request ที่ merge แล้ว",
      },
    ],
    notes: [
      "เขียนโค้ดด้วย AI ตามกระบวนการของผม และผมอนุมัติก่อน merge ทุกครั้ง",
      "ดูเนื้อหาแบบรายการได้โดยไม่ต้องเล่นเกม หน้าต่างปิดด้วยปุ่ม Esc และเคารพการตั้งค่าลดการเคลื่อนไหว",
    ],
  },
];
