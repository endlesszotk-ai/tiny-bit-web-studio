/**
 * Five named townspeople for the lantern festival story (Owner, 2026-12-26,
 * docs/FESTIVAL_QUEST_PLAN.md, sections 2 and 7). They walk their own small
 * areas, move near lamps at night, are solid, and say one routine line when
 * talked to. Pure: no DOM at import, dice injected as `rand`.
 */
import type { SpriteSet } from "./townCast.ts";
import {
  createWalker,
  makeBlocked,
  occupiedTiles,
  solidTiles,
  stepWander,
  type TimeOfDay,
  type WanderState,
  type WanderZone,
} from "./townLogic.ts";
import { FOLK_ANCHORS } from "./townAnchors.ts";
import type { TilePoint } from "./townMap.ts";

export type FolkId = "mali" | "saeng" | "note" | "song" | "bueng";

export interface FolkLines {
  readonly dawn: string;
  readonly day: string;
  readonly evening: string;
  readonly night: string;
  readonly after: string;
}

export interface FolkDef {
  readonly id: FolkId;
  readonly name: string;
  readonly sheet: string;
  readonly frames: 2 | 4;
  readonly start: TilePoint;
  readonly day: WanderZone;
  readonly night: WanderZone;
  readonly lines: FolkLines;
}

export const FOLK: readonly FolkDef[] = [
  {
    id: "mali",
    name: "ยายซิ่ง",
    sheet: "OldWoman",
    frames: 2,
    ...FOLK_ANCHORS.mali,
    lines: {
      dawn: "ยายตื่นก่อนไก่ ไก่เลยเสียความมั่นใจ",
      day: "รถเข็นคันนี้ไม่มีเบรก เพราะยายไม่เคยใช้",
      evening: "ปิดร้านแล้วจ้ะ ใครช้าก็อด",
      night: "ดึกแล้วยังไม่นอนอีก ยายน่ะรอแข่งอยู่",
      after: "รถเข็นติดโคมแล้วเร็วขึ้น ยายรู้สึกเอง",
    },
  },
  {
    id: "saeng",
    name: "พี่มืด",
    sheet: "Noble",
    frames: 4,
    ...FOLK_ANCHORS.saeng,
    lines: {
      dawn: "อ้าว เห็นพี่ด้วยเหรอ",
      day: "โคมพี่สวยที่สุดในเมือง เสียดายมืดจนไม่มีใครเห็น",
      evening: "ใกล้มืดแล้ว เวลาที่พี่หล่อที่สุด",
      night: "ยืนอยู่ตรงนี้ตั้งนาน คุณเพิ่งเดินชนพี่",
      after: "สว่างแล้วคนเห็นพี่สักที เขินเลย",
    },
  },
  {
    id: "note",
    name: "ลุงเพี้ยน",
    sheet: "OldMan2",
    frames: 4,
    ...FOLK_ANCHORS.note,
    lines: {
      dawn: "เช้าไป เสียงยังไม่มา ปกติก็ไม่ค่อยมา",
      day: "เพลงนี้ลุงแต่งเอง ไก่ยังขอย้ายบ้าน",
      evening: "ได้เวลาซ้อม เพื่อนบ้านได้เวลาออกข้างนอก",
      night: "ลุงเล่นเบาๆ แล้วนะ แต่หมายังหอนตาม",
      after: "มีคนขอเพลงลุงด้วย ขอให้หยุด",
    },
  },
  {
    id: "song",
    name: "น้องหลง",
    sheet: "Child",
    frames: 2,
    ...FOLK_ANCHORS.song,
    lines: {
      dawn: "จดหมายเช้ามาแล้ว ของเมื่อวานซืนนะ",
      day: "หนูไม่ได้หลง เมืองมันย้ายที่เอง",
      evening: "เหลืออีกฉบับเดียว กับอีกสิบบ้านที่ส่งผิด",
      night: "หนูส่งจดหมายให้แมวด้วย มันไม่เคยตอบเลย",
      after: "สว่างแบบนี้หนูไม่หลงแล้ว บ้านหนูอยู่ไหนนะ",
    },
  },
  {
    id: "bueng",
    name: "ลุงแห้ว",
    sheet: "OldMan3",
    frames: 4,
    ...FOLK_ANCHORS.bueng,
    lines: {
      dawn: "เช้าๆ ปลาหิว แต่ไม่เคยหิวของลุง",
      day: "ชู่ว... ปลากำลังหัวเราะลุงอยู่",
      evening: "แสงสวยเนอะ ลุงดูมาทั้งวัน ปลาไม่มีเลย",
      night: "ปลานอน ลุงไม่นอน ปลาชนะอีกแล้ว",
      after: "ปลาขึ้นมาดูโคม ไม่มีตัวไหนดูเบ็ดลุงเลย",
    },
  },
];

export function newFolk(): WanderState[] {
  return FOLK.map((f, i) => ({
    walker: createWalker(f.start, "down"),
    wait: 1 + i * 0.5,
    stepsLeft: 0,
    dir: null,
    paused: false,
  }));
}

export function folkTiles(folk: readonly WanderState[]): TilePoint[] {
  return solidTiles(folk.map((f) => f.walker));
}

export function stepFolk(
  folk: readonly WanderState[],
  dt: number,
  time: TimeOfDay,
  others: readonly TilePoint[],
  rand: () => number,
  talking: number | null = null,
  held: readonly number[] = [],
  near: number | null = null,
): WanderState[] {
  const next = folk.slice();
  for (let i = 0; i < next.length; i += 1) {
    if (held.includes(i)) continue;
    const cur = next[i];
    const def = FOLK[i];
    const zone = time === "night" ? def.night : def.day;
    const otherFolk = next.filter((_, j) => j !== i).flatMap((o) => occupiedTiles(o.walker));
    const blocked = makeBlocked([...others, ...otherFolk]);
    const paused = i === talking || i === near;
    const state = cur.paused === paused ? cur : { ...cur, paused };
    next[i] = stepWander(state, dt, zone, blocked, rand);
  }
  return next;
}

export function folkSprite(i: number): SpriteSet {
  const f = FOLK[i];
  return { kind: "small", sheet: f.sheet, frames: f.frames };
}

export function folkLine(i: number, time: TimeOfDay, lit: boolean): string {
  const lines = FOLK[i].lines;
  return lit ? lines.after : lines[time];
}
