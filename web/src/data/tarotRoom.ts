/**
 * Copy for the tarot tent walk-in room (jai-house). Pure (no React, no DOM).
 */
import type { RoomTalkConfig } from "@/town/roomTalk";

export const TAROT_ROOM_COPY: { title: string; talk: RoomTalkConfig } = {
  title: "ซุ้มพ่อหมอ",
  talk: {
    name: "พ่อหมอจ๋าย",
    intro: [],
    playLabel: "เปิดไพ่",
    hello: "สวัสดีครับ ซุ้มพ่อหมอเปิดแล้ว ไฟสลัวหน่อยนะครับ ได้บรรยากาศ... จริงๆ ผมหาสวิตช์ไฟไม่เจอ",
    lines: [
      "ลูกแก้วดูอนาคตไม่ได้ครับ แต่ส่องทรงผมได้ดีมาก",
      "แก้วนี้ไม่ใช่น้ำมนต์นะครับ กาแฟล้วน",
      "เจอไพ่ Death ไม่ต้องตกใจครับ ส่วนใหญ่แปลว่าเปลี่ยนแปลง ที่น่ากลัวจริงคือเดดไลน์",
      "ไพ่แค่ชวนให้คิดครับ คนตัดสินใจคือคุณ ผมแค่ถือเทียนให้",
    ],
    items: {
      crystal: {
        name: "ลูกแก้ว",
        text: "มองเข้าไปแล้ว เห็นแต่หน้าตัวเอง",
      },
      incense: {
        name: "กระถางกำยาน",
        text: "ควันหอมดีครับ หอมจนลืมถามเรื่องที่จะถาม",
      },
    },
  },
};
