import { TEST_COUNT } from "./qaSnapshot.ts";

const formattedTestCount = TEST_COUNT.toLocaleString("en-US");

export type ProjectId = "line-ordering" | "kradok-pos" | "lineqoa" | "tarot-tent" | "portfolio-site";
export type ProjectFilter = "all" | "system" | "website";

export interface ProjectCaseStudy {
  id: ProjectId;
  filterGroup: Exclude<ProjectFilter, "all">;
  title: string;
  subtitle: string;
  category: string;
  statusType:
    | "Production / ใช้งานจริง"
    | "Trial / ทดลองใช้งานจริง"
    | "Demo / เปิดให้ลองเล่นจริง"
    | "Demo / เว็บพอร์ตนี้";
  role: string;
  context: string;
  challenge: string;
  approach: string;
  keyDecisions: string[];
  whatWasBuilt: string[];
  demoNotice: string;
  /** Where the system is used for real, in the Owner's own words (shown on the card and in the detail window). */
  realUse?: string;
  /** A full-screen demo page of the project's real screens, when there is one. */
  demoPath?: string;
  /** X-RAY tab: a section on how the demos were cloned from the real code (this site's entry only). */
  demoCloning?: {
    kicker: string;
    heading: string;
    intro: string;
    points: AiWorkflowStep[];
  };
  stack: string[];
  /** The card's "problem / what it solves / architecture" block, in the list view and the guild (Owner plan, 2026-12-27). The stack line under it is `stack`. */
  brief: { problem: string; solution: string; architecture: string };
  /** Short 3-line summary shown on project cards and at the top of the detail modal. */
  quick: { problem: string; architecture: string; proof: string };
  /** Time tracking is explicitly marked when no verified duration was recorded. */
  buildDuration: string;
  /** Workflow blueprint, not a verbatim transcript of historical prompts. */
  claudeWorkflow: {
    phase: string;
    prompt: string;
    architecture: string;
    deliverable: string;
  }[];
  qaMetrics: {
    lighthouse: { name: string; score: number | null; status: "measured" | "not-measured" }[];
    testCoverage: { value: number | null; status: "measured" | "not-measured"; note: string };
    testSuite: { passed: number | null; total: number | null; status: "verified" | "not-verified"; note: string };
  };
  businessOutcome: string;
  architectureHighlights: string[];
  promptInsights: string[];
}

export interface ServiceCapability {
  id: string;
  tag: string;
  title: string;
  idealFor: string;
  summary: string;
  outcomes: string[];
}

export interface PricingTier {
  id: string;
  name: string;
  badge?: string;
  audience: string;
  price: string;
  priceUnit: string;
  duration: string;
  included: string[];
  excludedNote: string;
  ctaLabel: string;
}

/** One point of "วิธีทำงานกับ AI ของผม" in the library, with its small technical tag line. */
export interface AiWorkflowStep {
  label: string;
  text: string;
  tags: string;
}

export const projects: ProjectCaseStudy[] = [
  {
    id: "line-ordering",
    filterGroup: "system",
    title: "LINE Direct Ordering",
    subtitle: "ระบบสั่งเครื่องดื่มผ่าน LINE OA พร้อมขั้นแนบสลิป–ตรวจยอดก่อนเข้าคิวเตรียม และส่งต่อเข้า POS",
    category: "F&B Ordering System",
    statusType: "Production / ใช้งานจริง",
    role: "ออกแบบลำดับการสั่งซื้อ UX/UI และพัฒนาเว็บแอปเชื่อมต่อ LINE Platform",
    context:
      "รับออเดอร์ผ่านแชต LINE ด้วยมือ ทำให้ออเดอร์ตกหล่นในแชต ต้องเปิดแผนที่เช็กค่าส่งและคิดเงินเอง และต้องถามความหวานหรือชนิดนมทีละขั้น",
    challenge:
      "ทำอย่างไรให้ลูกค้าสั่งเครื่องดื่มและปรับแต่งรายละเอียดได้ครบภายในไม่กี่แตะบนมือถือ และส่งข้อมูลเข้าคิวหน้าร้านโดยไม่ตกหล่น",
    approach:
      "UX ฝั่งลูกค้าคล้ายแอปเดลิเวอรี เลือกความหวาน ชนิดนม และคอมเมนต์แยกน้ำแข็งได้ เมื่อแนบสลิปจะแจ้งเตือนทั้งเว็บแอดมินและ LINE แอดมินตรวจยอดและยืนยันสลิปก่อนเข้าคิวเตรียมเครื่องดื่ม ค่าส่งประเมินคร่าว ๆ ด้วย Lalamove Sandbox API โดยไม่ต้องผูกเครดิต API จริง แล้วร้านเรียกไรเดอร์เอง",
    keyDecisions: [
      "แยกตัวเลือกที่ต้องเลือก (เช่น ระดับความหวาน ชนิดนม) ออกจากตัวเลือกเสริมและคอมเมนต์แยกน้ำแข็ง เพื่อลดความสับสนบนหน้าจอมือถือ",
      "แสดงสรุปยอดและรายละเอียดปรับแต่งของแต่ละแก้วให้ตรวจสอบชัดเจนก่อนกดสั่ง",
      "วางโครงสร้างข้อมูลคำสั่งซื้อให้เชื่อมต่อไปยังฝั่งจัดการคิวหน้าร้านได้ตรงกัน",
    ],
    whatWasBuilt: [
      "ขั้นตอนเลือกเมนู ปรับความหวาน ชนิดนม และคอมเมนต์แยกน้ำแข็ง พร้อมตะกร้าสินค้าสำหรับมือถือ",
      "โครงสร้างสถานะออเดอร์และการตรวจสอบความถูกต้องของรายการคำสั่งซื้อ",
      "ลูกค้ากดสั่งและแนบสลิป พนักงาน (จ๋ายเอง) จึงเห็นออเดอร์ พร้อมแจ้งเตือนจากเว็บแอปและข้อความแจ้งเตือนใน LINE จากนั้นตรวจว่ายอดตรงและเงินเข้าจริง ใส่ยอดและยืนยันสลิป ออเดอร์จึงเริ่มขั้นตอนเตรียม",
    ],
    // Owner, 2026-12-17: "ระบบเคยใช้จริงโดยร้านของผมเอง ผมเป็นเจ้าของร้านมัทฉะชื่อ kradok matcha
    // นำไปใช้รับออเดอร์จากลูกค้าจริงแทนการใช้แอปเดลิเวอรี่". No numbers or quotes beyond this.
    realUse: "พัฒนาและใช้งานจริงในการรับออเดอร์และจัดการหน้าร้าน Kradok Matcha (2025–2026)",
    demoNotice:
      "เดโม่นี้คือหน้าจอฝั่งลูกค้าที่ยกโค้ดมาจากระบบจริง (เมนู ตะกร้า ที่อยู่และค่าส่ง ชำระเงิน PromptPay สถานะออเดอร์ ออเดอร์ของฉัน สมาชิกสะสมแต้ม ไทย/อังกฤษ) ทำงานกับร้านและข้อมูลตัวอย่าง ไม่เชื่อมระบบจริง ไม่มีการสั่งหรือจ่ายเงินจริง และไม่มีข้อมูลลูกค้า",
    demoPath: "/work/line-ordering",

    brief: {
      problem: "รับออเดอร์ผ่านแชต LINE ด้วยมือ ทำให้ออเดอร์ตกหล่นในแชต ต้องเปิดแผนที่เช็กค่าส่งและคิดเงินเอง และต้องถามความหวานหรือชนิดนมทีละขั้น",
      solution: "UX ฝั่งลูกค้าคล้ายแอปเดลิเวอรี เลือกความหวาน ชนิดนม และคอมเมนต์แยกน้ำแข็งได้ เมื่อแนบสลิปจะแจ้งเตือนทั้งเว็บแอดมินและ LINE แอดมินตรวจยอดและยืนยันสลิปก่อนเข้าคิวเตรียมเครื่องดื่ม ค่าส่งประเมินคร่าว ๆ ด้วย Lalamove Sandbox API โดยไม่ต้องผูกเครดิต API จริง แล้วร้านเรียกไรเดอร์เอง",
      architecture: "Mobile-First UI และ state จัดการตะกร้า ออเดอร์ และสมาชิก",
    },
    quick: {
      problem: "รับออเดอร์ทางแชตด้วยมือ ตกหล่นง่าย ต้องเช็กค่าส่งและคิดเงินเอง",
      architecture: "LINE LIFF แนบสลิป → แจ้งเตือนเว็บแอดมิน + LINE → ตรวจยอดยืนยันสลิปก่อนเข้าคิวเตรียม → Lalamove Sandbox ประเมินค่าส่ง → Supabase",
      proof: "ใช้งานจริงในกิจการ Kradok Matcha · ชุดเทสต์เดโมรวม 3 ระบบ 188 เคส",
    },
    buildDuration: "Not tracked — ไม่มีบันทึกระยะเวลาที่ตรวจสอบได้",
    claudeWorkflow: [
      { phase: "01 · Product discovery", prompt: "แยกเส้นทางลูกค้าและพนักงาน ตั้งแต่เลือกเมนูจนถึงการยืนยันออเดอร์ พร้อมระบุจุดที่ต้องมี human verification", architecture: "กำหนดขอบเขต Customer LIFF/LINE session, staff workflow และ trust boundary ระหว่างข้อมูลลูกค้ากับการปฏิบัติงานร้าน", deliverable: "User journey, state transitions และรายการ acceptance criteria" },
      { phase: "02 · Domain & data design", prompt: "ออกแบบข้อมูลเมนู ตัวเลือกสินค้า ราคา ส่วนลด ค่าจัดส่ง และสถานะคำสั่งซื้อ โดยเก็บเงินเป็นจำนวนเต็มหน่วยสตางค์", architecture: "Next.js App Router + TypeScript, Supabase/PostgreSQL, แยก customer payable ออกจาก provider delivery cost และใช้ RLS กับข้อมูลส่วนตัว", deliverable: "Typed domain model, database migrations และ policy boundaries" },
      { phase: "03 · Build & integration", prompt: "พัฒนา mobile-first ordering flow และเชื่อมเฉพาะ integration ที่มีสัญญา API และ environment configuration ชัดเจน", architecture: "แยก UI, route handlers, LINE identity verification และ server-side data access; slip upload เป็นหลักฐานรอ staff ตรวจ ไม่เปลี่ยนสถานะ PAID อัตโนมัติ", deliverable: "Ordering UI, auth routes, order lifecycle และ integration adapters" },
      { phase: "04 · Verification", prompt: "ทดสอบ validation, permission boundaries, pricing arithmetic และ failure states ก่อนเปิดใช้", architecture: "ตรวจ type/lint/build, database policies และ workflow ที่ต้องมี staff approval; ห้ามใช้ sandbox result แทน production confirmation", deliverable: "QA checklist และรายการข้อจำกัดที่ต้องยืนยันก่อน release" }
    ],
    qaMetrics: {
      lighthouse: [{ name: "Performance", score: null, status: "not-measured" }, { name: "Accessibility", score: null, status: "not-measured" }, { name: "Best Practices", score: null, status: "not-measured" }, { name: "SEO", score: null, status: "not-measured" }],
      testCoverage: { value: null, status: "not-measured", note: "ยังไม่มีรายงาน coverage แยกตามโปรเจกต์" },
      testSuite: { passed: null, total: null, status: "not-verified", note: "ไม่แสดงจำนวน test ของระบบนี้เป็นตัวเลขจนกว่าจะมีผลรันทดสอบที่ผูกกับ release โดยตรง" }
    },
    businessOutcome: "ลดการถาม-ตอบซ้ำและโอกาสออเดอร์ตกหล่น เชื่อมต่อตรงเข้า Kradok POS เพื่อปิดการขายและดูแดชบอร์ดโดยไม่ต้องคีย์ซ้ำ",
    architectureHighlights: ["แยก Customer session และ Staff authentication ออกจากกัน", "ใช้จำนวนเต็มหน่วยสตางค์สำหรับการคำนวณยอด", "RLS และ server-side authorization ปกป้องข้อมูลคำสั่งซื้อ", "การยืนยันสลิปและสถานะชำระเงินต้องผ่านพนักงาน"],
    promptInsights: ["เริ่มจากถามหา state, actor และ approval gate ก่อนสร้างหน้าจอ", "ให้ AI เสนอ schema และ threat boundary ก่อนสร้าง API", "สั่งให้ตรวจ edge cases ของยอดเงินและสิทธิ์เข้าถึงด้วย testable acceptance criteria"],

    stack: ["Next.js", "TypeScript", "LINE LIFF", "Supabase (PostgreSQL)", "React", "Tailwind CSS", "Vercel", "Lalamove Sandbox API"],
  },
  {
    id: "kradok-pos",
    filterGroup: "system",
    title: "Kradok POS",
    subtitle: "ระบบหน้าร้านสำหรับขาย รับชำระ จัดการบิล และรับออเดอร์ออนไลน์จาก LINE",
    category: "POS & Store Operations",
    statusType: "Trial / ทดลองใช้งานจริง",
    role: "วางโครงสร้างหน้าจอการใช้งานหน้าร้าน และออกแบบลำดับข้อมูลปฏิบัติการ",
    context:
      "ระบบ POS ที่เช่ามีค่าใช้จ่ายราว 40 บาทต่อวัน ไม่คุ้มกับช่วงที่เน้นส่งเดลิเวอรีเอง และไม่เชื่อมกับระบบสั่งผ่าน LINE",
    challenge:
      "ออกแบบหน้าจอที่พนักงานหน้าเคาน์เตอร์กดรับออเดอร์ได้ไวในชั่วโมงเร่งด่วน และช่วยให้หน้าบาร์เห็นรายละเอียดสูตรแต่ละแก้วได้ชัดเจน",
    approach:
      "กดขาย คำนวณยอด พิมพ์ใบเสร็จ ตัดสต็อก คำนวณต้นทุน รายงานสรุปยอดขายและสต็อกรายเดือน และรับออเดอร์จาก LINE Direct Ordering เด้งเข้าจอโดยไม่ต้องคีย์ซ้ำ",
    keyDecisions: [
      "เน้นปุ่มขนาดใหญ่และจัดหมวดหมู่เมนูแบบตื้น เพื่อลดการสลับหน้าจอขณะรับออเดอร์",
      "แบ่งสถานะออเดอร์เป็นลำดับชัดเจน (รอทำ → กำลังเตรียม → พร้อมเสิร์ฟ) เพื่อสื่อสารข้ามจุดทำงาน",
      "วางโครงสร้างการเก็บบันทึกข้อมูลเพื่อตรวจสอบย้อนหลังได้โดยไม่รบกวนหน้าขายหน้าร้าน",
    ],
    whatWasBuilt: [
      "หน้าขาย ตะกร้า บิลที่เปิดอยู่ ใบเสร็จ และส่วนเดลิเวอรีสำหรับออเดอร์ออนไลน์",
      "การเดินสถานะออเดอร์ตามลำดับที่ชัดเจนระหว่างจุดขายและหน้าบาร์",
      "ตัดสต็อก คำนวณต้นทุน และรายงานสรุปยอดขายและสต็อกรายเดือน (อยู่ในระบบหลังร้าน)",
    ],
    // Owner, 2026-12-29: trialed for 1–2 days alongside LINE Direct Ordering before Kradok Matcha paused.
    realUse: "ทดลองรับออเดอร์และขายจริงคู่กับ LINE Direct Ordering แล้ว 1–2 วัน ก่อนที่กิจการร้าน Kradok Matcha จะเข้าช่วงพักตัว (เป็นการพักของกิจการร้าน ไม่ใช่ข้อผิดพลาดของระบบ POS) และออกแบบไว้รองรับการใช้งานระยะยาว",
    demoNotice:
      "เดโม่นี้คือหน้าจอหน้าร้านที่ยกโค้ดมาจากระบบจริง (หน้าขาย ชำระเงิน ใบเสร็จ คิวออเดอร์ บิลที่เปิดอยู่ ประวัติใบเสร็จ รอบการขายและเงินเข้า-ออก) ทำงานกับร้านและข้อมูลตัวอย่าง ไม่เชื่อมระบบจริง ไม่มีการขายหรือรับเงินจริง และไม่มีข้อมูลลูกค้า ส่วนเดลิเวอรีและหลังร้านไม่อยู่ในเดโม่",
    demoPath: "/work/kradok-pos",

    brief: {
      problem: "ระบบ POS ที่เช่ามีค่าใช้จ่ายราว 40 บาทต่อวัน ไม่คุ้มกับช่วงที่เน้นส่งเดลิเวอรีเอง และไม่เชื่อมกับระบบสั่งผ่าน LINE",
      solution: "กดขาย คำนวณยอด พิมพ์ใบเสร็จ ตัดสต็อก คำนวณต้นทุน รายงานสรุปยอดขายและสต็อกรายเดือน และรับออเดอร์จาก LINE Direct Ordering เด้งเข้าจอโดยไม่ต้องคีย์ซ้ำ",
      architecture: "Auth Flow และหน้าต่างปรับแต่งออเดอร์แบบโต้ตอบ",
    },
    quick: {
      problem: "POS เช่าราว 40 บาทต่อวัน และไม่เชื่อมกับการสั่งผ่าน LINE",
      architecture: "Next.js + TypeScript + Supabase Realtime",
      proof: "เดโมหน้าร้านจากโค้ดระบบจริง (ข้อมูลตัวอย่าง) · Responsive UI",
    },
    buildDuration: "Not tracked — ไม่มีบันทึกระยะเวลาที่ตรวจสอบได้",
    claudeWorkflow: [
      { phase: "01 · Workflow mapping", prompt: "จำลองงานจริงตั้งแต่รับรายการหน้าเคาน์เตอร์จนถึงส่งเครื่องดื่ม และระบุข้อมูลที่บาร์ต้องเห็น", architecture: "แยก Counter interaction ออกจาก Bar Queue state เพื่อให้แต่ละบทบาทเห็นงานที่จำเป็น", deliverable: "Role map, queue lifecycle และ interaction map" },
      { phase: "02 · Interaction design", prompt: "ออกแบบปุ่มเมนูที่แตะง่าย ลดจำนวนขั้นตอน และทำให้สถานะคิวอ่านได้ในระยะไกล", architecture: "Component-driven responsive UI พร้อมสถานะ waiting, preparing และ ready ที่มี semantic mapping", deliverable: "Counter prototype และ queue board" },
      { phase: "03 · Demo from the real code", prompt: "ยกหน้าจอหน้าร้านจากโค้ดจริงมาทำเดโม่ ใช้ร้านและข้อมูลตัวอย่าง ให้ทุกปุ่มทำงานตามกฎของระบบจริง โดยไม่เชื่อมฐานข้อมูลและไม่รับเงินจริง", architecture: "คัดลอก component จาก repo จริงตาม commit ที่ระบุ เปลี่ยนปลายทาง API เป็น demo server ในเบราว์เซอร์ที่ทำตามกฎของ server และ SQL จริงในหน่วยความจำ จุดที่ต่างจากของจริงมีป้าย DEMO CHANGE และบันทึกใน SOURCE.md; ไม่มีเดลิเวอรีและหลังร้าน", deliverable: "เดโม่หน้าขาย ชำระเงิน คิวออเดอร์ บิล ใบเสร็จ และรอบการขาย พร้อม unit test ของกฎใน demo server" }
    ],
    qaMetrics: {
      lighthouse: [{ name: "Performance", score: null, status: "not-measured" }, { name: "Accessibility", score: null, status: "not-measured" }, { name: "Best Practices", score: null, status: "not-measured" }, { name: "SEO", score: null, status: "not-measured" }],
      testCoverage: { value: null, status: "not-measured", note: "ยังไม่มี automated coverage report สำหรับแนวคิด POS นี้" },
      testSuite: { passed: null, total: null, status: "not-verified", note: "เดโมเป็น simulation; ยังไม่มีผลทดสอบระบบ POS production" }
    },
    businessOutcome: "แนวทางนี้มุ่งลดการสื่อสารซ้ำระหว่างจุดรับออเดอร์กับหน้าบาร์ ทำให้พนักงานเห็นคิวและสถานะเดียวกันได้ชัดขึ้น โดยยังไม่อ้างผลประหยัดเวลาหรือยอดขายที่ไม่มีการวัดจริง",
    architectureHighlights: ["Counter และ Bar Queue เป็นคนละมุมมองของ workflow เดียวกัน", "ในเดโม่ คิวออเดอร์ยืนยันรับเงิน ยกเลิก และพิมพ์ใบเสร็จหรือ KOT ซ้ำได้ ตามกฎและสิทธิ์พนักงานของระบบจริง", "ใช้ sample data เท่านั้น ไม่บันทึกยอดขายจริง"],
    promptInsights: ["กำหนดผู้ใช้งานและข้อมูลที่แต่ละสถานีต้องเห็นก่อนเลือก component", "ใช้ state transition ที่จำกัดค่าแทนข้อความสถานะอิสระ", "แยก clickable simulation ออกจาก production integration"],

    stack: ["Next.js", "TypeScript", "Supabase", "PostgreSQL", "Responsive UI"],
  },
  {
    // Own project, no client and not in production (Owner, 2026-12-28): no realUse.
    id: "lineqoa",
    filterGroup: "system",
    title: "LineQoa",
    subtitle: "จองห้องประชุมร้านกาแฟผ่าน LINE พร้อมหลังร้านสำหรับพนักงาน",
    category: "Meeting Room Booking",
    statusType: "Demo / เปิดให้ลองเล่นจริง",
    role: "ออกแบบระบบและกติกาการทำงาน",
    context:
      "โปรเจกต์ของผมเอง ยังไม่มีลูกค้า และยังไม่ได้ขึ้นใช้งานจริง เป็นระบบจองห้องประชุมสำหรับร้านกาแฟ ลูกค้าจองผ่าน LINE ส่วนพนักงานดูแลจากหลังร้าน",
    challenge:
      "ห้องหนึ่งห้องต้องไม่ถูกจองซ้อนกัน และเวลาที่ลูกค้าใช้ห้องได้ขึ้นกับยอดค่าอาหารและเครื่องดื่ม จึงต้องให้เซิร์ฟเวอร์เป็นผู้ตัดสินกติกาทั้งหมด",
    approach:
      "ลูกค้าเลือกห้อง วัน และเวลา โอนเงินแล้วส่งสลิป พนักงานตรวจยอดเข้าบัญชีก่อนยืนยัน สลิปเป็นเพียงหลักฐาน ระบบไม่ยืนยันเอง",
    keyDecisions: [
      "ห้องที่ถูกจองปิดรับการจองอื่นทั้งวัน การจองที่ข้ามเที่ยงคืนปิดทั้งสองวัน",
      "รอชำระเงินได้ 15 นาที หมดเวลาแล้วห้องว่างให้คนอื่นจอง",
      "ลูกค้ามีรายการที่ยังไม่จ่ายได้ครั้งละหนึ่งรายการ",
    ],
    whatWasBuilt: [
      "หน้าจองห้อง ชำระเงินด้วย PromptPay ส่งสลิป และดูการจองของฉัน ภาษาไทยและอังกฤษ",
      "หลังร้านสำหรับตรวจสลิปและตารางจอง",
      "กติกาเวลาใช้ห้องตามยอดค่าอาหารและเครื่องดื่ม",
    ],
    demoNotice:
      "เดโม่นี้ยกหน้าจอจากโค้ดของระบบมาทำงานกับห้องและข้อมูลตัวอย่าง ไม่เชื่อม LINE หรือฐานข้อมูล ไม่มีการจองหรือรับเงินจริง",
    demoPath: "/work/lineqoa",
    brief: {
      problem: "การจดการจองห้องและเวลาใช้ห้องด้วยมือ ตกหล่นและจองซ้อนได้ง่าย",
      solution: "ลูกค้าจองและส่งสลิปผ่าน LINE พนักงานตรวจสลิปและดูตารางจองในที่เดียว",
      architecture: "เซิร์ฟเวอร์ตรวจกติกา และฐานข้อมูลกันการจองห้องซ้อนในวันเดียวกัน",
    },
    quick: {
      problem: "ลดการจองห้องประชุมซ้อน และรวมการตรวจสลิปไว้ที่เดียว",
      architecture: "Next.js + LINE LIFF + Supabase PostgreSQL",
      proof: "เปิดเดโมพร้อมหลังร้านให้ทดลองจริง",
    },
    buildDuration: "Not tracked — ไม่มีบันทึกระยะเวลาที่ตรวจสอบได้",
    claudeWorkflow: [
      { phase: "01 · Booking rules", prompt: "เขียนกติกาห้อง ราคา เวลา และการชำระเงินให้ชัดก่อนเริ่มเขียนโค้ด", architecture: "เซิร์ฟเวอร์เป็นผู้ตัดสินกติกาทุกข้อ หน้าเว็บไม่ใช่ผู้ตัดสิน", deliverable: "Booking rules document" },
      { phase: "02 · Data & server", prompt: "กันการจองห้องซ้อนแม้มีคำขอพร้อมกัน", architecture: "Supabase/PostgreSQL ใช้ unique index ของห้องและวันที่ปิด และเปิด RLS", deliverable: "Database migrations และ booking API" },
      { phase: "03 · Demo from the real code", prompt: "ยกหน้าจอจองห้องและหลังร้านจากโค้ดของระบบมาทำเดโม่ โดยไม่เชื่อมฐานข้อมูลและไม่รับเงินจริง", architecture: "คัดลอกหน้าจอตาม commit ที่ระบุ แล้วเปลี่ยนปลายทางของ API ไปที่ demo server ในเบราว์เซอร์ จุดที่ต่างมีป้าย DEMO CHANGE", deliverable: "เดโม่ฝั่งลูกค้าและพนักงาน พร้อม unit test ของกฎใน demo server" },
    ],
    qaMetrics: {
      lighthouse: [{ name: "Performance", score: null, status: "not-measured" }, { name: "Accessibility", score: null, status: "not-measured" }, { name: "Best Practices", score: null, status: "not-measured" }, { name: "SEO", score: null, status: "not-measured" }],
      testCoverage: { value: null, status: "not-measured", note: "ยังไม่ได้วัด" },
      testSuite: { passed: null, total: null, status: "not-verified", note: "ยังไม่ได้วัด" },
    },
    businessOutcome: "เป้าหมายคือให้ลูกค้าจองห้องได้เองใน LINE และให้พนักงานเห็นสถานะห้องจากที่เดียว โดยยังไม่มีผลจากการใช้งานจริง",
    architectureHighlights: ["ฐานข้อมูลกันการจองห้องเดียวกันซ้อนในวันเดียวกัน", "สลิปเป็นหลักฐาน พนักงานต้องตรวจเงินก่อนยืนยัน", "เดโม่ใช้ข้อมูลตัวอย่างในหน่วยความจำเท่านั้น"],
    promptInsights: ["เขียนกติกาเงินและเวลาให้ครบก่อนออกแบบหน้าจอ", "ให้เซิร์ฟเวอร์และฐานข้อมูลเป็นผู้บังคับกติกา ไม่เชื่อข้อมูลจากหน้าจอ"],

    stack: ["Next.js", "TypeScript", "React", "Tailwind CSS", "Supabase (PostgreSQL)", "LINE LIFF"],
  },
  {
    id: "tarot-tent",
    filterGroup: "website",
    title: "ซุ้มพ่อหมอ · AI Tarot",
    subtitle: "ดูไพ่ทาโรต์แบบเล่นโต้ตอบ มี AI ช่วยอ่านคำทำนาย",
    category: "Interactive AI Web App",
    statusType: "Demo / เปิดให้ลองเล่นจริง",
    role: "ออกแบบประสบการณ์ใช้งานและระบบ เขียนโค้ดร่วมกับ AI",
    context:
      "โปรเจกต์ของสตูดิโอเอง ไม่ใช่งานลูกค้า ทำขึ้นเพื่อลองเอา AI มาอยู่ในหน้าเว็บที่คนเล่นได้จริง ตั้งแต่ตั้งคำถาม สับไพ่ เลือกไพ่ ไปจนถึงอ่านคำทำนาย",
    challenge:
      "AI ตอบช้าหรือล่มได้ทุกเมื่อ และบางครั้งตอบผิดรูปแบบ แต่คนที่เล่นอยู่ต้องได้คำทำนายครบทุกครั้ง",
    approach:
      "ให้ AI ทำเฉพาะส่วนเรียบเรียงคำทำนาย ส่วนความหมายไพ่และการคำนวณอยู่ในระบบเอง ถ้า AI ใช้ไม่ได้ ระบบจะสลับมาใช้คำทำนายในตัวแทน",
    keyDecisions: [
      "ตรวจคำตอบของ AI ทุกครั้งก่อนแสดงผล ถ้าผิดรูปแบบจะไม่นำมาใช้",
      "จำกัดจำนวนครั้งที่เรียก AI เพื่อคุมค่าใช้จ่าย",
      "แจ้งผู้ใช้ว่าคำถามถูกส่งให้ AI ของ Google และไม่บันทึกคำถามไว้ในล็อกของเซิร์ฟเวอร์",
    ],
    whatWasBuilt: [
      "สำรับไพ่ 78 ใบ แบบพิกเซล อิงสัญลักษณ์คลาสสิกปี 1909",
      "5 หัวข้อคำถาม และการวางไพ่ 5 แบบ",
      "สับไพ่ เลือกไพ่ และเปิดดูทีละใบ",
      "บันทึกคำทำนายเป็นภาพไว้แชร์ โดยไม่ใส่คำถามลงในภาพ",
      "เดินเข้าไปคุยกับพ่อหมอจ๋ายในเมืองได้ หรือเปิดจากลิงก์ตรง",
    ],
    demoNotice:
      "เปิดให้ลองเล่นได้จริง คำทำนายทำขึ้นเพื่อความบันเทิง ไม่ใช่คำแนะนำด้านสุขภาพ กฎหมาย หรือการลงทุน",
    demoPath: "/tarot",
    brief: {
      problem: "อยากให้คนใช้ AI ได้โดยไม่ต้องพิมพ์คำสั่งยาว ๆ และไม่ต้องรู้ว่าเบื้องหลังทำงานอย่างไร",
      solution: "เปลี่ยนการคุยกับ AI ให้เป็นพิธีดูไพ่ ผู้ใช้แค่เลือกหัวข้อ พิมพ์คำถาม แล้วหยิบไพ่",
      architecture: "หน้าเว็บส่งคำถามและไพ่ไปที่เซิร์ฟเวอร์ แล้วเซิร์ฟเวอร์จึงเรียก AI กุญแจของ AI จึงไม่หลุดมาถึงผู้ใช้ · Upstash Redis REST (Per-IP 20/24h · Global Cap 200/24h) · Timeout 30 วิ + คำทำนายสำรอง (structured JSON fallback log) · Prompt-Injection Guard",
    },
    quick: {
      problem: "สร้าง AI Web App ที่ปลอดภัย และยังใช้ได้เมื่อ API ช้า",
      architecture: "Server-side Gemini API Proxy · Upstash Redis REST (Per-IP 20/24h · Global Cap 200/24h) · Timeout 30 วิ + คำทำนายสำรอง (structured JSON fallback log) · Prompt-Injection Guard",
      proof: `124 เคสของไพ่ทาโรต์และ /api/tarot จากชุดรวม ${formattedTestCount} · ตอบราว 3 วิ`,
    },
    buildDuration: "Not tracked — ไม่มีบันทึกระยะเวลาที่ตรวจสอบได้",
    claudeWorkflow: [
      {
        phase: "01. Card engine",
        prompt: "กำหนดกติกาไพ่ การวางไพ่ และการคำนวณ ให้ทดสอบได้โดยไม่ต้องมีหน้าจอ",
        architecture: "แยก logic ของไพ่ออกจาก UI และ AI",
        deliverable: "Tarot engine พร้อมชุดทดสอบ",
      },
      {
        phase: "02. AI with a safety net",
        prompt: "กำหนดรูปแบบคำตอบ ข้อห้าม และสิ่งที่ต้องทำเมื่อ AI ใช้ไม่ได้",
        architecture: "API route ฝั่งเซิร์ฟเวอร์ ตรวจคำตอบก่อนส่งกลับ",
        deliverable: "คำทำนายจาก AI และคำทำนายสำรองในระบบ",
      },
      {
        phase: "03. The tent",
        prompt: "ออกแบบให้ทำทีละขั้น ตั้งแต่ตั้งคำถามจนถึงบันทึกภาพไปแชร์",
        architecture: "หน้าเดียวกันใช้ได้ทั้งในเมืองและจากลิงก์ตรง",
        deliverable: "ซุ้มพ่อหมอที่ /tarot",
      },
    ],
    qaMetrics: {
      lighthouse: [
        { name: "Performance", score: null, status: "not-measured" },
        { name: "Accessibility", score: null, status: "not-measured" },
        { name: "Best Practices", score: null, status: "not-measured" },
        { name: "SEO", score: null, status: "not-measured" },
      ],
      testCoverage: { value: null, status: "not-measured", note: "ยังไม่ได้วัด" },
      testSuite: { passed: null, total: null, status: "not-verified", note: "ยังไม่ได้วัด" },
    },
    businessOutcome:
      "รูปแบบนี้นำไปปรับใช้กับธุรกิจได้ เช่น ควิซแนะนำสินค้า ผู้ช่วยเลือกเมนู หรือกิจกรรมที่ให้ลูกค้าแชร์ผลลัพธ์",
    architectureHighlights: [
      "มีคำทำนายสำรองในระบบเสมอเมื่อ AI ใช้ไม่ได้",
      "กุญแจ API อยู่ฝั่งเซิร์ฟเวอร์เท่านั้น",
    ],
    promptInsights: [
      "กำหนดรูปแบบคำตอบให้ชัด แล้วตรวจซ้ำด้วยโค้ด",
      "แยกคำถามของผู้ใช้ออกจากคำสั่งของระบบ",
    ],
    stack: ["Next.js", "React", "TypeScript", "Gemini API", "Web Audio API", "Node test runner", "Vercel"],
  },
  {
    id: "portfolio-site",
    filterGroup: "website",
    title: "Tiny Bit Web Studio (เว็บนี้)",
    // Owner-approved draft, 2026-12-17 ("ได้เลย"): this site's entry is about the system
    // (no front-end design showcase) and explains how the demos were cloned from the real
    // code. Word for word: do not add, reword or drop anything without the Owner.
    subtitle:
      "เว็บพอร์ตโฟลิโอที่เป็นทั้งเมืองให้เดินสำรวจและหน้ารายการธรรมดา ใช้เนื้อหาชุดเดียวกัน พร้อมเดโม่ที่รันโค้ดซึ่งยกมาจากระบบจริงในเบราว์เซอร์",
    category: "Web App Architecture",
    statusType: "Demo / เว็บพอร์ตนี้",
    role: "วางโครงสร้างระบบของเว็บนี้ทั้งหมด ใช้ AI เขียนโค้ดภายใต้ขั้นตอนที่ผมกำหนด และอนุมัติทุกงานก่อนขึ้นเว็บจริง",
    context:
      "เว็บนี้ต้องเป็นทั้งช่องทางติดต่อและที่รวมเดโม่ของระบบที่ผมทำ เดโม่ต้องทำงานเหมือนของจริง แต่ห้ามแตะฐานข้อมูล เงิน หรือข้อมูลลูกค้าจริง",
    challenge:
      "ทำให้เดโม่ใช้โค้ดของระบบจริงได้ ทั้งที่เว็บนี้ไม่มีเซิร์ฟเวอร์และฐานข้อมูล และให้เนื้อหาทุกส่วนอ่านได้แม้ไม่เล่นเกม",
    approach:
      "แยกเป็นสามชั้น เนื้อหาหลักอยู่ในไฟล์ข้อมูลเดียว เมืองพิกเซลเป็นแค่ทางเข้าที่เปิดหน้าต่างของเนื้อหานั้น และเดโม่เปลี่ยนแค่ปลายทางของคำขอ API ไปที่ demo server ในเบราว์เซอร์ที่ทำตามกฎของระบบจริง",
    // Not shown anywhere on the site (kept from the earlier entry).
    keyDecisions: [
      "ทุกส่วนเข้าถึงได้ด้วยคีย์บอร์ดและไม่ต้องผ่านแคนวาส",
      "กำหนดบทบาทฟอนต์ชัดเจน: ข้อความอ่านยาว หัวข้อ และป้ายพิกเซลสั้น",
      "เกมหยุดเมื่อซ่อนแท็บและเคารพการตั้งค่าลดการเคลื่อนไหว",
    ],
    whatWasBuilt: [
      "เมืองพิกเซลบน Canvas: เดินทีละช่อง ชนสิ่งกีดขวาง หาทางเดินอัตโนมัติ และประตูอาคารเปิดหน้าต่างเนื้อหา (ภาพจาก Starter Village โดย TheTogi และ Puny Characters โดย Shade)",
      "หน้ารายการที่เรนเดอร์ฝั่งเซิร์ฟเวอร์ อ่านได้แม้ปิด JavaScript",
      "จำผู้เข้าชมไว้ในเครื่อง กลับจากหน้าเดโม่แล้วอยู่จุดเดิม",
      "เดโม่ LINE Direct Ordering และ Kradok POS ที่ยกโค้ดจริงมาทำงานกับ demo server ในเบราว์เซอร์",
      "บอร์ดเควสต์สร้างข้อความบรีฟให้คัดลอกไปส่งเอง ไม่มีฟอร์มเก็บข้อมูล",
    ],
    demoNotice:
      "การ์ดนี้สรุปผังระบบของเว็บที่คุณกำลังใช้อยู่ ลองเข้าประตูอาคารหรือเปิดเดโม่ในเว็บนี้เพื่อดูแต่ละส่วนทำงานจริง",

    brief: {
      problem: "พอร์ตโฟลิโอทั่วไปมักเรียงการ์ดแบบเดียวกัน ลูกค้าและ Recruiter จึงจำแบรนด์ไม่ได้ในช่วงแรกที่เปิดดู",
      solution: "สองโหมดคู่กัน: เมืองพิกเซล 8-bit ที่เล่นได้จริง และโหมดอ่านแบบรายการสำหรับลูกค้าและ HR ที่ต้องการดูผลงานและติดต่อทันที",
      architecture: "Canvas 2D engine ที่เขียนเอง เก็บความคืบหน้าใน localStorage พัฒนาด้วย Claude Code แบบ Multi-Model Harness และมีชุดทดสอบอัตโนมัติ",
    },
    quick: {
      problem: "รวมเมือง 8-bit และหน้าแบบรายการด้วยข้อมูลชุดเดียว",
      architecture: "Next.js 15 + React 19 + TypeScript + Canvas 2D + Claude Code Multi-Model Harness",
      proof: `${formattedTestCount}/${formattedTestCount} tests · Lighthouse 100 A11y/BP/SEO · 439 commits / 143 PRs (ณ 29 ธ.ค. 2026)`,
    },
    buildDuration: "Not tracked — ไม่มีบันทึกระยะเวลาที่ตรวจสอบได้",
    claudeWorkflow: [
      { phase: "01 · Content first", prompt: "แยกเนื้อหาทุกส่วนออกจากหน้าจอ ให้เมืองและหน้ารายการอ่านจากข้อมูลชุดเดียวกัน", architecture: "เนื้อหาหลักอยู่ในไฟล์ข้อมูลเดียว ประตูแต่ละอาคารผูกกับเนื้อหาหนึ่งส่วน หน้ารายการเรนเดอร์ฝั่งเซิร์ฟเวอร์และแสดงเองเมื่อปิด JavaScript", deliverable: "Single content source, server-rendered list view และ no-JS fallback" },
      { phase: "02 · Town engine", prompt: "แยกตรรกะเกมออกจาก React เพื่อให้ทดสอบได้โดยไม่ต้องเปิดเบราว์เซอร์", architecture: "การเดิน การชน การหาทาง (breadth-first) เวลาในวันและฤดูกาลจากนาฬิกาของผู้เข้าชม เป็นฟังก์ชันล้วน React วาดภาพบน Canvas ด้วยสเกลจำนวนเต็ม เสียงและเพลงสร้างด้วย Web Audio ไม่มีไฟล์เสียง เกมหยุดวาดเมื่อซ่อนแท็บหรือเปิดหน้าต่าง", deliverable: "Pure game logic, Canvas renderer และ unit test ที่เช็กว่าทุกประตูเดินไปถึงได้" },
      { phase: "03 · Demos from the real code", prompt: "ยกหน้าจอจากระบบจริงมาเป็นเดโม่ โดยไม่เชื่อมฐานข้อมูล ไม่รับเงิน และไม่มีข้อมูลลูกค้า", architecture: "คัดลอกโค้ดจริงตาม commit ที่ระบุ แล้วเปลี่ยนเฉพาะปลายทางของ API ไปที่ demo server ในเบราว์เซอร์ (รายละเอียดอยู่ในหัวข้อ \"วิธียกโค้ดจริงมาทำเดโม่\" ด้านล่าง)", deliverable: "เดโม่ LINE Direct Ordering และ Kradok POS ในกรอบมือถือและแท็บเล็ต" },
      { phase: "04 · Verification & release", prompt: "ตรวจทุกงานก่อนเข้า main และไม่ให้ข้อความใดขึ้นเว็บโดยไม่มีหลักฐาน", architecture: "lint, typecheck และ unit test รันบน commit เดียวกับที่จะ merge แล้ว build บน Vercel คนเขียนกับคนตรวจแยกกัน ทุก merge และทุกข้อความบนหน้าจอผ่านการอนุมัติของผม", deliverable: "Pull request ทีละงาน checklist และไฟล์ส่งต่องาน" },
    ],
    demoCloning: {
      kicker: "HOW THE DEMOS WERE CLONED",
      heading: "วิธียกโค้ดจริงมาทำเดโม่",
      intro:
        "ทั้งสองเดโม่ในกิลด์ไม่ได้วาดหน้าจอขึ้นใหม่ แต่ยกโค้ดจากระบบที่ร้านผมใช้จริงมาทั้งชุด แล้วเปลี่ยนเฉพาะส่วนที่ต้องพึ่งเซิร์ฟเวอร์จริง",
      points: [
        { label: "ต้นทางชัดเจน", text: "ยกจาก repo ของระบบจริงที่ commit 3aad793 เวอร์ชันเดียวกันทั้งสองเดโม่ จึงตรวจย้อนได้ว่าแต่ละไฟล์มาจากไหน", tags: "Pinned source commit" },
        { label: "คัดลอกตามจริง", text: "หน้าจอและโค้ดฝั่งหน้าเว็บ เช่น ตัวคำนวณราคา ตะกร้า และใบเสร็จ คัดลอกมาทั้งไฟล์ แก้แค่ที่อยู่ของ import และแยกไว้ในโฟลเดอร์ของแต่ละเดโม่", tags: "Verbatim copy · Isolated folders" },
        { label: "เปลี่ยนแค่ปลายทางของ API", text: "จุดที่หน้าจอส่งคำขอไปเซิร์ฟเวอร์ ถูกเปลี่ยนให้ไปที่ demo server ที่รันในเบราว์เซอร์ ตอบกลับในรูปแบบเดียวกับของจริง และไม่ส่งอะไรออกอินเทอร์เน็ต", tags: "In-browser mock API · Same response shapes" },
        { label: "กฎเดียวกับของจริง", text: "demo server ใช้โค้ดคำนวณของจริง และเขียนกฎจาก server กับ SQL ของจริงตามแบบ เช่น การเปิดปิดรอบการขาย เงินเข้า-ออก และสิทธิ์ของพนักงาน ออเดอร์อยู่ในหน่วยความจำ รีโหลดแล้วเริ่มใหม่", tags: "Server & SQL rules ported · Memory only" },
        { label: "ทุกจุดที่ต่างมีป้าย", text: "ทุกจุดที่ต่างจากของจริงมีป้าย DEMO CHANGE ในโค้ด และไฟล์ SOURCE.md ของแต่ละเดโม่บอกว่าคัดลอกอะไร เปลี่ยนอะไร และเพราะอะไร", tags: "DEMO CHANGE · SOURCE.md" },
        { label: "สิ่งที่ตั้งใจไม่ยกมา", text: "ข้อมูลร้านจริง โลโก้ ค่าตั้งค่าการเข้าสู่ระบบและฐานข้อมูล เลขพร้อมเพย์ และข้อมูลลูกค้า ไม่ถูกคัดลอก เพื่อไม่ให้มีข้อมูลหรือเงินจริงอยู่ในเดโม่ ไม่มีการล็อกอิน LINE การจ่ายเงินจริง หรือคำขอไป Lalamove และ Google Maps ส่วนเดลิเวอรีและหลังร้านของ POS ไม่อยู่ในเดโม่ ตามขอบเขตที่ผมเลือกให้เน้นหน้าขาย", tags: "No real data · No real money" },
        { label: "เทสต์ยืนยัน", text: "เทสต์เดิมของระบบจริงรันกับโค้ดที่คัดลอกมา เพื่อยืนยันว่ายังทำงานเหมือนเดิม และมีเทสต์ใหม่เช็กว่า demo server ทำตามกฎจริง เช่น คิดราคาถูก ปฏิเสธรายการที่เลือกตัวเลือกไม่ครบ และไม่ให้พนักงานทั่วไปยกเลิกรายการเงิน", tags: "Ported tests · Rule tests" },
      ],
    },
    qaMetrics: {
      lighthouse: [{ name: "Performance", score: null, status: "not-measured" }, { name: "Accessibility", score: null, status: "not-measured" }, { name: "Best Practices", score: null, status: "not-measured" }, { name: "SEO", score: null, status: "not-measured" }],
      testCoverage: { value: null, status: "not-measured", note: "ยังไม่มี coverage report" },
      testSuite: { passed: null, total: null, status: "not-verified", note: "มี unit test ของตรรกะเกมและตัวช่วย แต่ไม่แสดงตัวเลขจนกว่าจะผูกกับ commit ที่ตรวจแล้ว" }
    },
    businessOutcome: "ให้ผู้ว่าจ้างลองระบบที่ผมทำจากโค้ดจริงได้ทันที โดยไม่ต้องสมัครหรือใช้ข้อมูลจริง แล้วติดต่อผ่าน Fastwork",
    architectureHighlights: [
      "เนื้อหาอยู่ที่เดียว เมืองและหน้ารายการเป็นแค่สองทางเข้า",
      "ตรรกะเกมไม่ผูกกับ React ทดสอบด้วย node --test",
      "เดโม่ใช้โค้ดจริง เปลี่ยนแค่ปลายทาง API ไปที่ demo server ในเบราว์เซอร์",
      "ไม่มีฐานข้อมูล API route ตัวติดตาม หรือฟอร์มเก็บข้อมูล การจำผู้เข้าชมใช้ localStorage ในเครื่องเท่านั้น",
      "ปุ่มติดต่อ Fastwork เปิดได้เฉพาะเมื่อตั้งลิงก์โปรไฟล์จริง ไม่มีลิงก์สำรองที่เดาเอง",
    ],
    promptInsights: [
      "ให้ AI อ่านโค้ดของระบบจริงก่อนยกมา และระบุ commit ต้นทาง",
      "ทุกจุดที่เดโม่ต่างจากของจริงต้องมีป้ายและเหตุผล",
      "ไม่ให้ AI แต่งราคา ตัวเลข หรือผลงานที่ไม่มีหลักฐาน",
    ],

    stack: ["Next.js 15", "React 19", "TypeScript", "Tailwind CSS 4", "Canvas 2D", "Web Audio API", "Node test runner", "Vercel"],
  },
];

/**
 * This site's entry, LIVE DEMO tab: a read-only map of the site's system, in place of the old
 * font-roles box (Owner-approved draft, 2026-12-17, "ได้เลย"). Word for word.
 */
export const siteSystemMap: { title: string; badge: string; boxes: AiWorkflowStep[] } = {
  title: "ผังระบบของเว็บนี้",
  badge: "เว็บที่คุณกำลังใช้อยู่",
  boxes: [
    { label: "เนื้อหาชุดเดียว", text: "ผลงาน บริการ ราคาอ้างอิง และข้อความหลักอยู่ที่เดียว", tags: "Single content source" },
    { label: "เมือง → ประตู → หน้าต่าง", text: "เดินไปที่ประตูอาคาร แล้วเปิดเนื้อหาส่วนนั้น", tags: "Canvas engine · Pure logic" },
    { label: "หน้ารายการ", text: "เนื้อหาเดียวกันโดยไม่ต้องเล่นเกม อ่านได้แม้ปิด JavaScript", tags: "Server-rendered · No-JS fallback" },
    { label: "เดโม่จากโค้ดจริง", text: "หน้าจอจากระบบจริงคุยกับ demo server ในเบราว์เซอร์", tags: "Real code · In-browser mock API" },
    { label: "ตรวจก่อนขึ้นเว็บ", text: "เทสต์อัตโนมัติ คนตรวจแยกจากคนเขียน และผมอนุมัติทุกครั้ง", tags: "Automated tests · Merge approval" },
  ],
};

export const services: ServiceCapability[] = [
  {
    id: "business-web",
    tag: "Corporate & Brand Web",
    title: "เว็บไซต์ธุรกิจ",
    idealFor: "ธุรกิจ ร้านค้า และผู้ให้บริการที่ต้องการหน้าบ้านออนไลน์ที่น่าเชื่อถือ",
    summary:
      "ออกแบบและพัฒนาเว็บไซต์แนะนำแบรนด์ บริการ และผลงาน เพื่อให้ลูกค้าเข้าใจสิ่งที่คุณทำได้ง่ายและติดต่อสอบถามได้สะดวก",
    outcomes: [
      "โครงสร้างหน้าเว็บ 3–5 หน้า แยกหมวดหมู่บริการและผลงานชัดเจน",
      "เปิดดูได้สะดวกทั้งบนมือถือ แท็บเล็ต และคอมพิวเตอร์",
      "ตั้งค่าข้อมูลพื้นฐานสำหรับค้นหาและแชร์ลิงก์บนโซเชียลได้เรียบร้อย",
    ],
  },
  {
    id: "landing-page",
    tag: "Focused Conversion Page",
    title: "หน้าเว็บหน้าเดียว / แนะนำบริการ",
    idealFor: "การเปิดตัวบริการเฉพาะทาง หรือใช้เป็นหน้ารับลูกค้าจากโซเชียลมีเดีย",
    summary:
      "เว็บไซต์หน้าเดียวที่รวบข้อมูลสำคัญ จุดเด่น และช่องทางติดต่อไว้ในลำดับการอ่านที่กระชับ ช่วยให้ผู้เข้าชมตัดสินใจทักสอบถามได้เร็วขึ้น",
    outcomes: [
      "จัดลำดับเนื้อหาตั้งแต่หัวข้อแรกจนถึงปุ่มติดต่ออย่างเป็นระบบ",
      "เชื่อมปุ่มติดต่อหลัก เช่น LINE โทรศัพท์ หรืออีเมลตามช่องทางที่ตกลง",
      "โครงสร้างโหลดไวและแก้ไขข้อมูลต่อได้ง่าย",
    ],
  },
  {
    id: "ordering-workflow",
    tag: "F&B Ordering Experience",
    title: "ระบบสั่งอาหารและเครื่องดื่ม",
    idealFor: "ร้านเครื่องดื่ม คาเฟ่ และร้านอาหารที่ต้องการลดภาระการรับออเดอร์ผ่านแชท",
    summary:
      "วางระบบสั่งซื้อผ่าน LINE และหน้าเว็บ โดยออกแบบเมนู ตัวเลือกความหวาน/ท็อปปิ้ง และใบรายการส่งเข้าบาร์ให้เข้ากับการทำงานจริงหน้าร้าน",
    outcomes: [
      "หน้าจอสั่งซื้อง่ายบนมือถือ เหมาะทั้งลูกค้าประจำและลูกค้าใหม่",
      "จัดรูปแบบรายการสั่งซื้อให้พนักงานหน้าบาร์อ่านและทำตามได้ทันที",
      "ประเมินขอบเขตและฟังก์ชันที่จำเป็นจริงก่อนเริ่มพัฒนา",
    ],
  },
  {
    id: "custom-webapp",
    tag: "Operations & Internal Tool",
    title: "เว็บแอปพลิเคชันเฉพาะทาง",
    idealFor: "ทีมหรือธุรกิจที่มีขั้นตอนทำงานเฉพาะและต้องการเครื่องมือช่วยจัดการ",
    summary:
      "พัฒนาหน้าจัดการข้อมูล รายงาน หรือเครื่องมือภายในที่ปรับตามขั้นตอนทำงานของธุรกิจ แทนการฝืนใช้ตารางสเปรดชีตหรือโปรแกรมสำเร็จรูปที่ไม่ตรงงาน",
    outcomes: [
      "สำรวจขั้นตอนทำงานจริงและออกแบบสิทธิ์/หน้าจอให้ตรงผู้ใช้งาน",
      "จัดเก็บข้อมูลในฐานข้อมูลอย่างเป็นระบบ ตรวจสอบย้อนหลังได้",
      "แบ่งส่งมอบงานเป็นระยะเพื่อให้เริ่มใช้งานจริงได้เร็วและปลอดภัย",
    ],
  },
];

export const pricingTiers: PricingTier[] = [
  {
    id: "one-page",
    name: "One-page Website",
    audience: "เหมาะกับหน้าแนะนำตัว แคมเปญ หรือหน้ารับลูกค้าจากโซเชียล",
    price: "2,500",
    priceUnit: "บาท (ราคาเริ่มต้น · สรุปขอบเขตก่อนเริ่มงาน)",
    duration: "ประมาณ 3 วัน (ขึ้นกับความพร้อมข้อมูล)",
    included: [
      "เว็บไซต์ 1 หน้า (เรียงลำดับตั้งแต่แนะนำบริการจนถึงปุ่มติดต่อ)",
      "รองรับมือถือ แท็บเล็ต และคอมพิวเตอร์",
      "เชื่อมช่องทางติดต่อตามที่เจ้าของงานอนุมัติ",
      "นำขึ้นออนไลน์พร้อมใช้งานจริง",
      "ปรับแก้ตามข้อตกลงเบื้องต้น 2 รอบ",
    ],
    excludedNote:
      "ไม่รวมค่าโดเมน/โฮสติ้งที่มีค่าใช้จ่ายเพิ่มเติม และการจัดทำข้อความหรือถ่ายภาพใหม่ทั้งหมด (ราคาและรอบแก้ไขยืนยันเป็นลายลักษณ์อักษรก่อนเริ่มงาน)",
    ctaLabel: "เตรียมบรีฟ One-page",
  },
  {
    id: "business-site",
    name: "Business Website",
    badge: "เหมาะกับธุรกิจทั่วไป",
    audience: "เหมาะกับธุรกิจที่ต้องการความน่าเชื่อถือและมีหลายหน้าข้อมูล",
    price: "5,500",
    priceUnit: "บาท (ราคาเริ่มต้น · สรุปขอบเขตก่อนเริ่มงาน)",
    duration: "ประมาณ 5 วัน (ขึ้นกับความพร้อมข้อมูล)",
    included: [
      "เว็บไซต์ 3–5 หน้า แยกหน้าบริการ ผลงาน และติดต่อ",
      "ออกแบบหน้าตาเว็บไซต์ให้เข้ากับภาพลักษณ์แบรนด์",
      "ส่วนแสดงรายการบริการหรือผลงาน",
      "ตั้งค่าข้อมูลแชร์ลิงก์และ SEO พื้นฐาน",
      "นำขึ้นออนไลน์พร้อมคำแนะนำการใช้งานเบื้องต้น",
      "ปรับแก้ตามข้อตกลงเบื้องต้น 2 รอบ",
    ],
    excludedNote:
      "ระยะเวลาและราคาสุดท้ายขึ้นอยู่กับความพร้อมของเนื้อหา ภาพจากลูกค้า และฟังก์ชันเชื่อมต่อภายนอกที่ต้องการ",
    ctaLabel: "เตรียมบรีฟ Business Website",
  },
  {
    id: "custom-system",
    name: "Custom System / Web App",
    audience: "เหมาะกับระบบสั่งซื้อ LINE, POS, แดชบอร์ด หรือระบบจัดการเฉพาะทาง",
    price: "ประเมินตามขอบเขต",
    priceUnit: "สรุปราคาก่อนเริ่มงาน",
    duration: "ประเมินตามความซับซ้อน",
    included: [
      "พูดคุยและสรุปความต้องการจากขั้นตอนหน้างานจริง",
      "ออกแบบลำดับการใช้งานทั้งฝั่งลูกค้าและผู้ดูแลร้าน",
      "พัฒนาและเชื่อมต่อฐานข้อมูล / LINE Platform ตามตกลง",
      "ทดสอบการใช้งานตามรายการขอบเขตที่กำหนดร่วมกัน",
      "ส่งมอบซอร์สโค้ดและคำแนะนำการดูแลระบบ",
    ],
    excludedNote:
      "ค่าบริการแพลตฟอร์มภายนอก (เช่น แพ็กเกจ LINE OA, Hosting, Database) คิดตามอัตราจริงของผู้ให้บริการ",
    ctaLabel: "เตรียมบรีฟระบบเฉพาะทาง",
  },
];

/*
 * The library's "วิธีทำงานกับ AI ของผม" (Owner-approved draft, 2026-12-17, with
 * the tag lines: "เอาแบบมีป้าย"). Replaces the old three-stage process.
 * Word for word: do not add, reword or drop anything without the Owner.
 */
export const aiWorkflowHeading = "วิธีทำงานกับ AI ของผม";

export const aiWorkflowIntro =
  "ผมใช้ AI เขียนโค้ด แต่ไม่ปล่อยให้ AI ตัดสินใจเอง ผมวางระบบทำงาน (harness) ให้ทุกงานผ่านขั้นตอนเดียวกันทุกครั้ง";

export const aiWorkflowSteps: AiWorkflowStep[] = [
  {
    label: "สำรวจก่อนลงมือ",
    text: "อ่านโค้ดและระบบจริงก่อน แล้วแบ่งงานเป็นชิ้นเล็กที่ตรวจได้",
    tags: "Codebase review · Small PRs",
  },
  {
    label: "หนึ่งงาน หนึ่งเซสชัน",
    text: "จบงานแล้วบันทึกไฟล์ส่งต่อ เซสชันใหม่ทำต่อได้ทันทีโดยบริบทไม่หลุด",
    tags: "Context handoff",
  },
  {
    label: "คนเขียนกับคนตรวจแยกกัน",
    text: "ไม่ผ่านแก้ได้หนึ่งรอบ ถ้าไม่ผ่านซ้ำ งานหยุดและกลับมาที่ผม",
    tags: "Independent code review",
  },
  {
    label: "ไม่เดากฎเงินและธุรกิจ",
    text: "ทุกกฎต้องอ้างอิงโค้ดจริง ถ้าไม่ชัดต้องถามผม",
    tags: "Source-referenced rules",
  },
  {
    label: "ผมตัดสินใจสุดท้าย",
    text: "ทุกข้อความบนหน้าจอผ่านตาผม และไม่มีโค้ดเข้าระบบโดยไม่มีคำอนุมัติจากผม",
    tags: "Human-in-the-loop · Merge approval",
  },
  {
    label: "คุณภาพที่วัดได้",
    text: "มีเทสต์อัตโนมัติ สีผ่านมาตรฐาน WCAG AA และปุ่มกดได้ขนาดอย่างน้อย 44px",
    tags: "Automated tests · WCAG AA",
  },
];

export const aiWorkflowClosing = "เดโม่ POS และไลน์ออเดอร์ในกิลด์สร้างด้วยวิธีนี้ทั้งหมด";

export const aiWorkflowClosingList = "เดโม่ POS และไลน์ออเดอร์ในเว็บนี้สร้างด้วยวิธีนี้ทั้งหมด";

export const verifiedTechStack = [
  "Next.js",
  "React",
  "TypeScript",
  "Supabase",
  "PostgreSQL",
  "LINE Platform",
  "Responsive UI",
];

/**
 * The coffee shop in the town: the Owner's coffee-career history (Owner,
 * 2026-12-17: "เนื้อหาร้านกาแฟจะมาจากเรซูเม่สายงานกาแฟของผม และเพิ่มงาน head
 * barista ที่ผมทำอยู่ตอนนี้" and "เนื้อหานี้แหละที่เราจะใส่ในร้านกาแฟ
 * ร้านกาแฟมีเพื่อการนี้").
 *
 * Source: the Owner's resume image (roles, years, bullets, core skills and
 * training word for word in meaning; company names and role titles in
 * English as on the resume) plus their current Head Barista job at The Decaf
 * from their own notes. Nothing added or inflated. Left out on purpose:
 * phone, email, LINE ID, education and the photo. Every line waits for the
 * Owner's approval before merge.
 */
export interface CareerEntry {
  company: string;
  role: string;
  /** Kind of employment, shown beside the role when given. */
  employment?: string;
  period: string;
  points: readonly string[];
}

export const careerIntro = "งานสายกาแฟของผม เรียงจากงานล่าสุด";

export const careerHistory: readonly CareerEntry[] = [
  {
    company: "The Decaf",
    role: "Head Barista",
    // Owner, 2026-12-17: "ระบุว่า head barista ที่ the decaf เป็นรูปแบบสัญญาจ้างชั่วคราว".
    employment: "สัญญาจ้างชั่วคราว",
    period: "ธ.ค. 2026 – ปัจจุบัน",
    points: [
      "เป็นผู้รับผิดชอบโซนบาร์เครื่องดื่มของร้านเพียงคนเดียว",
      "วางมาตรฐานกาแฟ และทำการ์ดสูตรช็อตประจำวันให้ทีมใช้",
      "ทำระบบประเมินพนักงานที่ผูกกับค่าคอมมิชชันรายเดือน",
      "ดูแลสต็อกวัตถุดิบของบาร์",
    ],
  },
  {
    company: "Kradok Matcha",
    role: "Owner & Operator",
    period: "2025 – ต.ค. 2026",
    points: [
      "พัฒนาสินค้าและสูตรเครื่องดื่ม ปรับรสชาติ และออกเมนูใหม่ต่อเนื่อง",
      "ออกแบบบรรจุภัณฑ์และขั้นตอนแพ็กของสำหรับส่งเดลิเวอรี",
      "วางแผนการตลาด โปรโมชัน และโซเชียลมีเดียของร้าน",
      "ดูแลงานประจำวันและขั้นตอนส่งออเดอร์ด้วยตัวเอง",
      "รับออเดอร์จริงผ่านระบบสั่งซื้อทาง LINE ที่ผมทำเอง",
    ],
  },
  {
    company: "CoffeeCo",
    role: "Branch Manager",
    period: "2024 – 2025",
    points: [
      "ดูแลงานประจำวันของสาขา ทั้งคุณภาพสินค้า บริการ และผลงานของทีม",
      "ประสานงานระหว่างฝ่าย ให้ขั้นตอนงานและการสื่อสารภายในลื่นขึ้น",
      "จัดโปรแกรมพัฒนาทักษะให้ทีม",
      "ทำระบบติดตามเงินเดือนและค่าคอมมิชชันแบบเรียลไทม์ด้วย Google Sheets",
    ],
  },
  {
    company: "Pacamara Coffee Roaster",
    role: "Supervisor",
    period: "2023",
    points: [
      "ดูแลงานประจำวัน คุมสต็อก และสั่งของให้พอใช้",
      "จัดกะพนักงานและส่งคนไปช่วยระหว่างสาขา",
      "ให้ฟีดแบ็กและสอนงานบาริสต้าระหว่างทำงาน",
    ],
  },
  {
    company: "Pacamara Coffee Roaster",
    role: "Bar Support",
    period: "2022",
    points: [
      "ทำงานได้ทั้งบาริสต้า บาร์แบ็ก และแคชเชียร์",
      "ดูแลคุณภาพและการจัดเสิร์ฟให้ได้มาตรฐานทุกออเดอร์",
      "รักษาความสะอาดและการบริการตามมาตรฐานของบริษัท",
    ],
  },
];

/** Core skills, word for word from the resume. */
export const careerSkills: readonly string[] = [
  "Barista Craft & Latte Art",
  "Training & Skill Development",
  "Report & Sales Analysis",
  "Inventory & Cashier Management (POS)",
  "Staff Scheduling & Store Operations",
  "Google Sheets / Excel for Workflow Automation",
  "Customer Service & Team Leadership",
];

/** Training & Workshop, word for word from the resume (6 items). */
export const careerTraining: readonly string[] = [
  "Kokoro Beverage Beginner Barista (Certificate)",
  "Pacamara Basic Knowledge / Brewing / Barista / Latte Art",
  "Pacamara Aeropress Day Workshop",
  "DoiTung Sensory Workshop",
  "Chocoholic Chocolate Taste Workshop",
  "TigerJin 1st Open House",
];

/** Competition, word for word from the Owner's image (2026-12-17, "เพิ่มการแข่งขันตามนี้ไปด้วย"). */
export const careerCompetitions: readonly string[] = [
  "1st Runner Place Pacamara Aeropress Championship 2023",
  "Thailand Aeropress Competition 2023",
  "Cupster Challenge 2023",
  "CBC King of Coffee 2023",
  "Pacamara Brewer Cup 2023",
];

/**
 * The full resume image in the coffee shop, to view and download (Owner,
 * 2026-12-17: "ในร้านกาแฟจะมีให้กดเปิดดูรูปเรซูเม่ฉบับเต็ม และกดดาวโหลดได้").
 * The Owner's own file, as uploaded (2026-12-27, with The Decaf; no EXIF). It shows the Owner's phone, email and LINE ID and
 * their photo; the Owner asked for the full image.
 */
export const careerResumeImage = {
  src: "/resume/sirichok-ponsuwan-coffee-resume.png",
  /** Lossless copy of the same image, for the on-screen viewer only. */
  viewSrc: "/resume/sirichok-ponsuwan-coffee-resume.webp",
  downloadName: "sirichok-ponsuwan-coffee-resume.png",
  width: 1985,
  height: 2807,
  alt: "เรซูเม่สายงานกาแฟของศิริโชค พลสุวรรณ ฉบับเต็ม: ประวัติการทำงาน ทักษะหลัก การศึกษา และการอบรม",
  openLabel: "ดูรูปเรซูเม่ฉบับเต็ม",
  downloadLabel: "ดาวน์โหลดเรซูเม่",
  viewerLabel: "รูปเรซูเม่ฉบับเต็ม",
  closeLabel: "ปิดรูปเรซูเม่",
} as const;

/**
 * The Tech & AI Product CV (Owner, 2026-12-27), the Owner's own PDF, linked
 * from the list view, the post office and the coffee shop. It shows the
 * Owner's phone, email and LINE ID.
 */
export const techCv = {
  src: "/resume/sirichok-ponsuwan-tech-ai-cv.pdf",
  downloadName: "sirichok-ponsuwan-tech-ai-cv.pdf",
} as const;

/** Official contact email (Owner, 2026-12-27, same address as the coffee resume). */
export const contactEmail = "endlesszotk@gmail.com";

export const aboutPrinciples = [
  {
    title: "เริ่มจากขั้นตอนของคนใช้งานจริง",
    description:
      "ไม่ว่าจะเป็นหน้าเว็บแนะนำบริการหรือระบบหน้าร้าน การออกแบบต้องตอบคำถามว่าผู้ใช้ต้องการทำอะไรให้เสร็จเร็วที่สุดและลดจุดที่ทำให้เกิดความผิดพลาด",
  },
  {
    title: "แบ่งขอบเขตชัดเจน ไม่ซับซ้อนเกินจำเป็น",
    description:
      "เริ่มจากส่วนสำคัญที่แก้ปัญหาได้ตรงจุดก่อน แล้วค่อยต่อยอดตามการใช้งานจริง เพื่อคุมงบประมาณและระยะเวลาให้คาดเดาได้",
  },
  {
    title: "สื่อสารตรงไปตรงมาเรื่องสถานะและข้อจำกัด",
    description:
      "ระบุให้ชัดตั้งแต่ต้นว่าส่วนใดพร้อมใช้งาน สิ่งใดเป็นข้อจำกัดของแพลตฟอร์มภายนอก และมีค่าใช้จ่ายด้านระบบใดบ้างที่เกี่ยวข้อง",
  },
];

/**
 * Jai's welcome chat box (Owner, 2026-12-17: "ข้อความจ๋ายให้ขึ้นล่างจอตั้งแต่ตอน
 * เลือกตัวละครเลย อธิบายคอนเซ็ปพอร์ตอันนี้ อธิบายว่าต้องเลือกตัวละคร ปุ่มอะไรใช้
 * ยังไง แล้วที่เหลือก็ตามเนื้อหาที่เราคุยกันไว้").
 *
 * Wording drafted by Claude, approved by the Owner word for word
 * (2026-12-17: "ใช้ตามนี้เลย"). Every line is here so the Owner can change
 * it in one place. It describes only what the
 * site really does (buildings, list view, controls, menu, "กลับเมือง") and
 * makes no claim about work, clients, prices or experience.
 *
 * `picker` shows at the bottom of the hero select, one line per page;
 * `town` shows once the visitor is in town, with the two shortcuts.
 * Shown once per device (`greeted` in `town/townSave.ts`).
 */
export const jaiWelcome = {
  speaker: "จ๋าย",
  picker: [
    "สวัสดีครับ ผมจ๋าย! ที่นี่คือ Tiny Bit Web Studio พอร์ตโฟลิโองานเว็บของผม ทำเป็นเมืองพิกเซลเล็กๆ ให้เดินเที่ยวชม",
    "แต่ละอาคารคือหนึ่งส่วนของพอร์ต โรงเตี๊ยมคือแนะนำตัว กิลด์ช่างฝีมือคือผลงาน ร้านค้าคือบริการและราคา ที่ทำการไปรษณีย์คือช่องทางติดต่อ",
    "ถ้าอยากอ่านแบบหน้าเว็บธรรมดา เข้าเมืองแล้วกดปุ่ม “ดูพอร์ตแบบอ่านไว (HR)” มุมขวาบนของจอได้ทุกเมื่อ เนื้อหาเหมือนกันครับ",
    "ก่อนเข้าเมือง เลือกฮีโร่ก่อน มีนักรบ นักเวท และนักธนู กดเลือกตัวที่ชอบแล้วกด “เริ่มเดินเล่น” เปลี่ยนตัวทีหลังได้ในเมนู",
    "วิธีเดิน: คอมใช้ลูกศรหรือ WASD (กดสองปุ่มเดินเฉียง) มือถือลากจอยซ้ายได้รอบทิศ ยืนหน้าประตูแล้วกด A (Enter หรือ Z) เพื่อเปิดอาคาร หรือมาคุยกับผมก็ได้",
    "ปุ่ม B (X) ปิดกล่องข้อความหรือโจมตี เดินไปตีไปได้เลย ปุ่ม “เมนู” มีผังเมือง (พาไปหรือเปิดทันที) เพลง เสียง เปลี่ยนตัวละคร และเริ่มใหม่",
    "ถ้าเปิดเดโม่ผลงานแบบเต็มจอ กด “กลับเมือง” ก็กลับมาที่จุดเดิมได้เลย พร้อมแล้วเลือกฮีโร่ได้เลยครับ!",
  ],
  town: "มาถึงเมืองแล้ว! อยากเริ่มจากดูผลงานเลยไหมครับ หรือจะดูพอร์ตแบบอ่านไว (HR) ก็ได้",
  /** Buttons. */
  next: "ถัดไป",
  skip: "ข้าม",
  done: "เข้าใจแล้ว",
  works: "ดูผลงาน",
  list: "ดูพอร์ตแบบอ่านไว (HR)",
  close: "ปิด",
} as const;

/**
 * Jai's random lines in the town (one per chat). Drafted by Claude, approved
 * by the Owner word for word (2026-12-17: "ใช้ตามนี้ทุกข้อความ"). The draft's
 * line 8, about building the town pixel by pixel, is cut for good (Owner,
 * 2026-12-17: "ตัดข้อ 8 ทิ้ง"): the town art comes from third-party packs.
 */
export const jaiRandomLines: readonly string[] = [
  "กาแฟแก้วที่สามของวันแล้ว... ยังไม่พอ",
  "ถ้าเห็นผมถือแก้วอยู่ ไม่ต้องตกใจ มันติดมือมาตั้งแต่เกิด",
  "ระบบสั่งของผ่าน LINE ที่กิลด์ ผมใช้รับออเดอร์จริงที่ร้าน Kradok Matcha นะ",
  "มัทฉะก็ชอบ กาแฟก็ชอบ เลือกไม่ได้เลยทำทั้งคู่",
  "เข้าไปดูผลงานที่กิลด์ได้นะ อยู่ตรงนั้นเลย",
  "อยากคุยงานไหม ไปที่ไปรษณีย์ได้เลย",
  "อยากดูแบบเร็วๆ กดดูพอร์ตแบบอ่านไว (HR) ได้นะ ไม่ต้องเดินให้เมื่อย",
  "ไอน้ำจากแก้วนี่ไม่ใช่ควันนะ ร้อนจริง",
  "เดินเล่นให้ทั่วก่อนก็ได้ ไม่รีบ",
];
