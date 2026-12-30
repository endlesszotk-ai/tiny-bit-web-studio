export const REPO_URL = "https://github.com/endlesszotk-ai/tiny-bit-web-studio";
export const HARNESS_REPO_URL = "https://github.com/endlesszotk-ai/agent-harness";

export const TEST_COUNT = 1101;
const FORMATTED_TEST_COUNT = TEST_COUNT.toLocaleString("en-US");

export const qaSnapshotHeading = "Engineering & QA Snapshot";

export const qaSnapshotNote =
  "จำนวนเทสต์และ First Load JS ตรวจจากผลรันเมื่อ 2026-12-30 ส่วน Lighthouse วัดเว็บจริงเมื่อ 2026-12-30 ที่ commit a598d79 ตัวเลขอื่นอ้างอิงรอบนับเมื่อ 2026-12-29 ที่ commit 9767acb เป็นผลทดสอบในสภาพควบคุม ไม่ใช่ข้อมูลจากผู้ใช้จริง";

export interface SanitizedArchitectureItem {
  readonly title: string;
  readonly description: string;
}

export const sanitizedArchitecturePattern = {
  summary: "Sanitized Architecture Pattern · Order & Slip Verification",
  items: [
    {
      title: "ลำดับสถานะออเดอร์ (Order Flow)",
      description:
        "รอแนบสลิป → รอตรวจยอด → เตรียมเครื่องดื่ม → เสร็จสิ้น โดยออเดอร์จะขยับเข้าคิวเตรียมได้หลังจากแอดมินตรวจยอดเงินและยืนยันสลิปแล้วเท่านั้น",
    },
    {
      title: "การตรวจสิทธิ์ฝั่งเซิร์ฟเวอร์ (Server-Side Access Control)",
      description:
        "การสร้างออเดอร์ แนบสลิป และอัปเดตสถานะฝั่งแอดมินส่งผ่าน API ฝั่งเซิร์ฟเวอร์ที่ตรวจสอบสิทธิ์และสถานะรายการก่อนบันทึกลงฐานข้อมูลเสมอ ไม่เปิดให้ฝั่งเบราว์เซอร์แก้ข้อมูลสำคัญโดยตรง",
    },
    {
      title: "กันกดยืนยันซ้ำ & ซิงก์จอ POS (Concurrency & Realtime Sync)",
      description:
        "ตรวจสถานะเดิมของออเดอร์ก่อนเปลี่ยนสถานะทุกครั้งเพื่อกันการกดยืนยันซ้ำ และซิงก์รายการผ่าน Supabase Realtime เพื่อให้หน้าจอ POS อัปเดตตรงกันเมื่อกลับมาต่อเน็ต",
    },
  ],
} as const satisfies {
  readonly summary: string;
  readonly items: readonly SanitizedArchitectureItem[];
};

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
        ["แบบรายการ · Mobile", "93", "1.2 วิ", "1.2 วิ"],
        ["แบบรายการ · Desktop", "100", "0.4 วิ", "0.4 วิ"],
      ],
    },
    metrics: [
      {
        value: "100",
        label: "Accessibility, Best Practices และ SEO (ทั้งสองหน้า ทั้ง Mobile และ Desktop)",
      },
      {
        value: "257 kB",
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
        value: `${FORMATTED_TEST_COUNT} / ${FORMATTED_TEST_COUNT}`,
        label: "เทสต์ผ่าน (node:test)",
      },
    ],
    breakdownHeading: "แยกตามหมวด (จำนวนเทสต์)",
    breakdown: [
      { label: "Business & AI API (เดโมระบบธุรกิจ ไพ่ทาโรต์ และ /api/tarot)", count: 312 },
      { label: "Interactive / Town (เมืองพิกเซล มินิเกม และเควสต์)", count: 677 },
      { label: "Web / A11y (เนื้อหาเว็บ ตัดคำไทย ฟอนต์ คอนทราสต์ และโฟกัส)", count: 112 },
    ],
    notes: [
      "เป็น Unit test ระดับโมดูลและ API route",
      "Playwright E2E (5 smoke flows) — Configured in GitHub Actions CI",
    ],
  },
  {
    id: "security",
    title: "AI & Security",
    metrics: [
      {
        value: "20 / IP · 200 รวม",
        label: "จำกัดการเรียก AI ต่อ 24 ชม. ด้วย Upstash Redis REST (Per-IP 20/24h + Global Cap 200/24h)",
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
      "ใช้ตัวนับในหน่วยความจำแทนเฉพาะสภาพแวดล้อมที่ยังไม่ตั้งค่า Redis และบันทึก log แบบ JSON ระบุสาเหตุทุกครั้งที่ใช้คำทำนายสำรอง",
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
