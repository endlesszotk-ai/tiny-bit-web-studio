/**
 * Thai text of the library's mini-game (drafted 2026-12-25 for the Owner's
 * review). A made-up food shop: it says nothing about any real shop or system.
 */
import type { Dish, Step } from "@/town/games/orders/logic";

export const DISH_NAMES: Readonly<Record<Dish, string>> = {
  noodles: "ก๋วยเตี๋ยว",
  rice: "ข้าวไข่ดาว",
  tea: "ชาเย็น",
  chicken: "ไก่ทอด",
  icecream: "ไอติม",
  fish: "ปลา",
};

/** The four steps of an order. */
export const ORDER_STEPS = ["รับ", "เช็ก", "ส่งครัว", "เรียกลูกค้า"] as const;

/** Jai's one line, by what is on the picture. */
export const JAI = {
  cooking: "ครัวกำลังทำ...",
  ready: "เสร็จแล้ว! แตะกระดิ่ง เรียกลูกค้ามารับ",
  thanks: "ลูกค้าได้ของแล้ว!",
  coming: "คนเริ่มมาแล้ว...",
  start: "พร้อมแล้วแตะลูกค้าคนแรกได้เลย",
  rush: "ทำของใครก่อนก็ได้",
  rushMore: "คิวยาวแล้ว ทำเท่าที่ไหว เดี๋ยวมีตัวช่วย",
  back: "ใบยังผิดอยู่ แก้อันที่กะพริบก่อน",
  gone: "มีคนรอไม่ไหว เดินไปแล้ว",
  over: "คนเยอะเกินมือคนเดียวแล้ว เปิดระบบสั่งอาหารกัน",
  switched: "ลูกค้ากดสั่งเองได้แล้ว ดูคิวสิ",
  ask: "คนนี้เปลี่ยนใจ! แตะอันที่ผิดในแถวล่าง",
  coach: "กรุ๊ปทัวร์มาพอดี! เคลียร์คิวให้หมด ใครขึ้น ! แตะอันที่ผิด",
  flow: "ใครขึ้น ! แตะอันที่ผิดในแถวล่าง",
  quick: (n: number) => `ไวมาก! ถูกติดกัน ${n} ใบ`,
  /** What a day brings: said on the card before it and again as it starts. */
  day: (day: number) => (day === 2 ? "บางคนเปลี่ยนใจทั้งสองอย่าง" : day === 3 ? "บางคนเปลี่ยนใจแล้วเปลี่ยนใจอีก" : "กรุ๊ปทัวร์ใหญ่กว่าเดิม คนใจร้อนกว่าเดิม"),
} as const;

/** Jai's guided first orders (town/games/orders/lesson.ts). */
export const ORDERS_GUIDE = {
  take: "ร้านข้าวข้างๆ คนเยอะ ช่วยรับออเดอร์หน่อย แตะลูกค้าเลย",
  takeKeys: "หรือกด Enter",
  fix: "แถวบนคือที่ลูกค้าสั่ง แถวล่างผมจดผิดไปหนึ่งอย่าง แตะอันที่ผิดเลย",
  fixKeys: "ลูกศรเลือกรูป แล้วกด Enter",
  fine: "อันนี้ตรงแล้ว ที่ผิดคืออีกอัน แตะเลย",
  send: "ตรงกันแล้ว ส่งใบเข้าครัวเลย",
  cooking: "ครัวกำลังทำ...",
  bell: "เสร็จแล้ว! แตะกระดิ่ง เรียกลูกค้ามารับ",
  smile: "ลูกค้าได้ของแล้ว!",
  second: "มาอีกคนแล้ว รับออเดอร์ได้เลย",
  right: "ใบนี้ผมจดถูกแล้ว ส่งครัวได้เลย",
  crowd: "ทีนี้ของจริง! ทำมือดูซิว่าไหวกี่คน ทำของใครก่อนก็ได้",
  back: "เดี๋ยว! ใบนี้ยังผิดอยู่ แตะอันที่กะพริบ แล้วส่งใหม่",
  lever: "คนเยอะเกินมือคนเดียวแล้ว เปิดระบบสั่งอาหารกัน",
  ask: "คนนี้เปลี่ยนใจ! แตะอันที่ผิดในแถวล่าง ที่เหลือระบบทำให้",
  gone: "มีคนขึ้น ! แต่ยังไม่ได้แก้ เขาเลยไม่รอ แก้คนที่แถบเหลือน้อยก่อนนะ",
  both: "คนนี้เปลี่ยนใจทั้งสองอย่าง แตะแก้ทั้งสองอันเลย",
  goOn: "ไปต่อ",
} as const;

export const ORDERS_TEXT = {
  byYou: "คุณทำ",
  bySystem: "ระบบทำ",
  together: "คุณช่วย",
  served: "ได้ของแล้ว",
  queue: "คิวรอ",
  gone: "รอไม่ไหว",
  spare: "พลาดได้อีก",
  day: (n: number) => `วันที่ ${n}`,
  take: "รับออเดอร์",
  point: "ขอคำใบ้",
  fix: (dish: string) => `แก้${dish}`,
  send: "ส่งครัว",
  call: "เรียกลูกค้า",
  wait: "รอแป๊บ...",
  lever: "เปิดระบบสั่งอาหาร",
  watch: "ระบบกำลังทำให้",
  changed: "เปลี่ยนใจ!",
  back: "กลับหอสมุด",
  nextDay: (n: number) => `เปิดร้านวันที่ ${n}`,
  retry: "เริ่มใหม่ตั้งแต่ออเดอร์แรก",
  win: "คิวหมดแล้ว ร้านรอดแล้ว!",
  winDay: (n: number) => `ปิดร้านวันที่ ${n} คิวหมดเกลี้ยง!`,
  lose: "ลูกค้ารอไม่ไหวครบสามคน",
  byHand: "ทำมือ",
  withSystem: "มีระบบ",
  perMinute: "คนต่อนาที",
  tomorrow: (day: number, what: string) => `วันที่ ${day}: ${what}`,
  total: (n: number) => `รวมได้ของ ${n} คน`,
  jaiWin: "งานซ้ำๆ ให้ระบบทำ เรื่องที่ต้องใช้คน คุณค่อยดู",
  jaiDay: "คนเยอะแค่ไหนระบบก็ไม่ลืมใบไหน เหลือแค่คุณต้องไว",
  jaiLose: "คนที่ขึ้น ! กำลังรอคุณ แก้คนที่แถบเหลือน้อยก่อน",
  newBest: "สถิติใหม่!",
  people: (n: number) => `${n} คน`,
  stageLabel: "หลังเคาน์เตอร์ร้านข้าว มีลูกค้าสามที่ ใต้ลูกค้าคือที่สั่ง ใบจด และครัว",
  takeFrom: (n: number) => `รับออเดอร์ ที่ ${n}`,
  sendFrom: (n: number) => `ส่งครัว ที่ ${n}`,
  ringFor: (n: number) => `เรียกลูกค้า ที่ ${n}`,
  /** For screen readers: what was asked for and what the slip says. */
  pair: (n: number, want: string, slip: string) => `ที่ ${n} ลูกค้าสั่ง${want} ใบจดเขียน${slip}`,
  pointAt: (n: number) => `ขอคำใบ้ ที่ ${n}`,
} as const;

/** The word on the thing itself. */
export const CAPTIONS: Partial<Record<Step, string>> = { call: "รับ", check: "ส่งครัว", ready: "เรียกลูกค้า" };
