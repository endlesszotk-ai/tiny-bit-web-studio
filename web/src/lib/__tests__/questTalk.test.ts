import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptChoices, lanternCopy, questCopy } from "../../data/lanternQuest.ts";
import { FOLK, folkLine, type FolkId } from "../../town/folk.ts";
import {
  FLOWER_SPOTS,
  INVITE_SPOTS,
  NEW_QUEST,
  QUEST_IDS,
  acceptQuest,
  canLight,
  finishQuest,
  landQuestFish,
  lightLanterns,
  parseQuest,
  pickFlower,
  questForReview,
  questStatus,
  questValue,
  takeInvite,
  type QuestId,
  type QuestSave,
} from "../../town/lanternQuest.ts";
import {
  FLOWER_AT,
  FOLK_QUEST,
  answerNo,
  answerYes,
  hintLine,
  questGoal,
  storyPages,
  talkWith,
} from "../../town/questTalk.ts";
import type { TimeOfDay } from "../../town/townLogic.ts";
import { FLOWER_ANCHORS, PAW_ANCHORS } from "../../town/townAnchors.ts";
import { TOWN_PROPS, TOWN_SPAWN, reachableFrom } from "../../town/townMap.ts";

const TIMES: readonly TimeOfDay[] = ["dawn", "day", "evening", "night"];

function ownerOf(id: QuestId): FolkId {
  return FOLK.find((f) => FOLK_QUEST[f.id] === id)!.id;
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += 1) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const p of permutations(rest)) out.push([items[i], ...p]);
  }
  return out;
}

function makeAllDone(lit = false): QuestSave {
  let q = NEW_QUEST;
  for (const id of QUEST_IDS) {
    q = acceptQuest(q, id);
    if (id === "flowers") {
      for (const s of FLOWER_SPOTS) q = pickFlower(q, s);
    } else if (id === "invites") {
      for (const s of INVITE_SPOTS) q = takeInvite(q, s);
    } else if (id === "fish") {
      for (let i = 0; i < 3; i += 1) q = landQuestFish(q);
    }
    q = finishQuest(q, id);
  }
  return lit ? lightLanterns(q) : q;
}

test("questTalk: constants and copy match approved lines", () => {
  assert.deepEqual(FOLK_QUEST, {
    mali: "flowers",
    song: "invites",
    bueng: "fish",
  });

  assert.equal(questCopy.mali.m1, "ยายรดกาแฟแทนปุ๋ย ดอกไม้ซุ้มโคมงอกขา หนีไป 3 ดอก");
  assert.equal(questCopy.mali.m2, "ยายจับเองก็ได้ แต่สงสารคนวิ่งช้า เลยแบ่งให้ทำ");
  assert.deepEqual(questCopy.mali.m3, { yes: "จับให้เอง", no: "ขาไม่ว่าง" });
  assert.equal(questCopy.mali.m4, "ไม่เป็นไรลูก ดูทรงแล้วก็วิ่งไม่ทันอยู่ดี");
  assert.equal(questCopy.mali.m5(2), "ยังหนีอยู่ 2 ดอก เร็วหน่อย ยายจะบานเองแล้ว");
  assert.equal(questCopy.mali.m6, "ครบแล้ว! คราวนี้ยายล่ามโซ่กระถาง ดูซิจะไปไหน");
  assert.equal(questCopy.mali.m7, "คนอื่นก็เดือดร้อนอยู่ ไปให้เขาใช้ฟรีบ้าง");

  assert.equal(questCopy.song.p1, "แมวขโมยบัตรเชิญหนูไป 3 ใบ! หนูตามไปสุดเมือง แล้วเจอบ้านตัวเอง");
  assert.equal(questCopy.song.p2, "มันทิ้งรอยเท้าไว้ ตามให้หน่อย หนูไม่ถนัดทาง ทุกทาง");
  assert.deepEqual(questCopy.song.p3, { yes: "ตามรอยแมว", no: "แพ้ขนแมว" });
  assert.equal(questCopy.song.p4, "รอยเริ่มข้างหนูนี่แหละ ถ้าหลงก็เรียก เดี๋ยวหลงเป็นเพื่อน");
  assert.equal(questCopy.song.p5, "งั้นหนูไปเอง เจอกันปีหน้านะ");
  assert.equal(questCopy.song.p6(2), "เหลืออีก 2 ใบ ตามรอยเท้านะ อย่าตามหนู");
  assert.equal(questCopy.song.p7, "ครบแล้ว! หนูไปส่งเลย ทางนี้ชัวร์... โอ๊ย กำแพง");

  assert.equal(questCopy.bueng.b1, "บ่อนี้โดนสาป ลุงนั่งทั้งวัน ปลาไม่กินเบ็ดเลย");
  assert.equal(questCopy.bueng.b2, "กลัวปลาโคมไม่ขึ้นคืนนี้ ช่วยตกให้ดู 3 ตัวสิ");
  assert.deepEqual(questCopy.bueng.b3, { yes: "ขอเบ็ดเลย", no: "กลัวโดนสาป" });
  assert.equal(questCopy.bueng.b4(0), "ยังไม่ได้สักตัว ไม่ต้องอาย ลุงทำมาก่อนแล้ว");
  assert.equal(questCopy.bueng.b4(2), "ได้ 2 ตัวแล้ว ลุงไม่ได้อิจฉานะ แค่มองนานๆ");
  assert.notEqual(questCopy.bueng.b4(0), questCopy.bueng.b4(1));
  assert.equal(questCopy.bueng.b5, "ไม่ได้โดนสาปเหรอ... อ้าว ลุงลืมเกี่ยวเหยื่อ");
  assert.equal(questCopy.bueng.b6, "ในบ่อมีตัวหายากอยู่นะ มันรู้จักลุงดี เลยไม่เคยกลัว");
  assert.equal(questCopy.bueng.b7, "ดีแล้ว ลุงโดนคนเดียวพอ ประหยัดคำสาป");
  assert.equal(questCopy.bueng.b8, "งั้นดูลุงบ้าง เหวี่ยงแล้วนะ... นั่นหมวกลุง!");

  assert.deepEqual(questCopy.story.saeng, [
    [
      "พี่ถือสวิตช์โคมทั้งเมือง แต่ไม่กล้าสับ",
      "ดอกไม้หนี บัตรเชิญหาย บ่อปลาก็ป่วน ใครจะกล้า",
    ],
    ["เหลืออีกสองเรื่อง พี่ขอยืนกลัวต่อก่อน"],
    ["เหลือเรื่องเดียว มือแตะสวิตช์แล้วนะ แตะเฉยๆ"],
    ["ครบแล้ว ไปบอกยายซิ่งเลย พี่ขอซ้อมหลับตาก่อน"],
  ]);
  assert.deepEqual(questCopy.story.note, [
    ["มีตาวาวๆ ในพุ่มไม้ ลุงนึกว่าแฟนเพลง"],
    ["เห็นหูแล้ว หูดีขนาดนั้น ทำไมไม่หนีเพลงลุง"],
    ["หางมันแกว่งตรงจังหวะ จ้างมาตีกลองดีไหม"],
    ["มันโผล่มาทั้งหัว มองลุงแบบสงสาร ลุงชินแล้ว"],
  ]);
  assert.equal(lanternCopy.openingSeconds, 2.5);
  assert.deepEqual(lanternCopy.opening, [
    [0, "พี่มืด: ครบแล้ว! พี่หลับตาสับสวิตช์ละนะ"],
    [1.5, "พี่มืด: เฮ้ย ติดจริงด้วย!"],
  ]);

  assert.equal(questCopy.hint.flowersNew, "ยายซิ่งหาคนวิ่งเร็วอยู่ แต่คุณไปแทนก็ได้");
  assert.equal(questCopy.hint.west, "ดอกฝั่งซ้ายขี้ตกใจ ต้อนเข้ามุมสิ อย่าไล่เหมือนทวงหนี้");
  assert.equal(questCopy.hint.east, "ดอกฝั่งขวาปลอมตัวอยู่ในแปลง ดอกไหนสั่น ดอกนั้นมีพิรุธ");
  assert.equal(questCopy.hint.south, "ดอกข้างล่างชอบตามคน แกล้งเดินหนี แล้วหันขวับเลย");
  assert.equal(questCopy.hint.flowersDone, "เก่งนี่ พี่ยืนดูอยู่ตลอด แค่ไม่มีใครเห็นพี่");
  assert.equal(questCopy.hint.invitesNew, "น้องหลงร้องไห้อยู่ทางขวา ร้องตรงคีย์กว่าลุงอีก");
  assert.equal(questCopy.hint.bush, "มีเสียงกรอบแกรบในพุ่มไม้ใต้น้องหลง ไม่ใช่ท้องลุงนะ");
  assert.equal(questCopy.hint.crate, "มีเสียงเมี้ยวแถวลังฝั่งซ้าย คีย์ตรงกว่าลุงซะงั้น");
  assert.equal(questCopy.hint.bag, "มันเผ่นลงไปข้างล่างเมือง จังหวะขาดีกว่าวงลุงทั้งวง");
  assert.equal(questCopy.hint.invitesDone, "ได้ข่าวว่าแมวหนีคุณไม่ทัน ลุงแต่งเพลงล้อไว้แล้ว");

  assert.equal(questCopy.end.e1, "พร้อมแล้ว รอคุณคนเดียว มาสายอย่างกับพระเอก จุดโคมเลยไหม");
  assert.deepEqual(questCopy.end.e1Choice, { yes: "จุดโคม", no: "รอก่อน" });
  assert.equal(questCopy.end.e2, "ยายซิ่ง: โคมดวงแรกเป็นของคุณนะ");
  assert.equal(questCopy.end.e3, "น้องหลง: โห สว่างทั้งเมืองเลย!");
  assert.equal(questCopy.end.e4, "จ๋าย: เมืองเล็กๆ ของผม สว่างขึ้นเพราะคุณเลย");

  assert.equal(questCopy.ui.x1, "ครบ 3 ใบแล้ว เอาไปคืนน้องหลงกัน");
  assert.equal(questCopy.ui.x2(2), "เก็บบัตรเชิญได้แล้ว เหลืออีก 2 ใบ");
  assert.equal(questCopy.ui.x3(2), "จับได้แล้ว เหลืออีก 2 ดอก");
  assert.equal(questCopy.ui.x4, "ครบ 3 ดอกแล้ว เอาไปคืนยายซิ่งกัน");
  assert.equal(questCopy.ui.x5, "สมุดเควส");
  assert.deepEqual(questCopy.ui.x6, {
    flowers: "ดอกไม้หนีของยายซิ่ง",
    invites: "บัตรเชิญหายของน้องหลง",
    fish: "ปลาของลุงแห้ว",
  });
  assert.deepEqual(questCopy.ui.x7, {
    flowers: "จับดอกไม้ที่วิ่งหนี",
    invites: "ตามรอยเท้าแมว",
    fish: "ตกปลากับลุงแห้ว",
  });
  assert.equal(questCopy.ui.x8.turnIn("ยายซิ่ง"), "เสร็จแล้ว กลับไปหายายซิ่ง");
  assert.equal(questCopy.ui.x8.done, "จบแล้ว");
  assert.equal(questCopy.ui.x8.allDone, "ครบทุกคนแล้ว ไปหายายซิ่งที่ลานน้ำพุ");
  assert.equal(questCopy.ui.x9, "ตกปลา");
  assert.deepEqual(questCopy.ui.x9Choice, { yes: "ตกปลา", no: "ไว้ก่อน" });
  assert.equal(questCopy.ui.x10, "ดอกนี้ของจริง ยืนงงว่าทำอะไรผิด");
  assert.equal(questCopy.ui.x11, "เมี้ยว (แปลว่า เก็บได้พอดี กำลังจะเอาไปคืน)");
  assert.equal(questCopy.ui.x12, "มันคืนบัตรให้ แล้วทำหน้าเหมือนเป็นผู้เสียหาย");
  assert.equal(questCopy.ui.x13, `ในถุงมีโน้ตรูปแมวแลบลิ้น เขียนว่า "ช้าจัง"`);
  assert.deepEqual(questCopy.rod, {
    spot: "บึงน้ำ",
    ask: "อยากตกปลาตรงนี้ไหม",
    lines: [
      "ไอ้หนุ่ม อยากตกปลาตรงนี้หรอ",
      "เอาไปสิ ลุงให้ยืมเบ็ดนำโชค",
      "ไม่รู้โชคใคร ใครใช้ก็ไม่เคยตกได้ปลาเลย",
    ],
    take: "รับเบ็ด",
    gotTitle: "คุณได้รับไอเทม",
    got: "เบ็ดตกปลานำโชคของลุงแห้ว",
    go: "ไปตกปลา",
  });
  assert.deepEqual(acceptChoices.bueng, questCopy.bueng.b3);
  assert.deepEqual(acceptChoices.mali, questCopy.mali.m3);
  assert.deepEqual(acceptChoices.song, questCopy.song.p3);
});

test("questTalk: hintLine covers every state for saeng and note", () => {
  const saengIdx = FOLK.findIndex((f) => f.id === "saeng");
  const noteIdx = FOLK.findIndex((f) => f.id === "note");

  // Flowers new: hintLine unchanged, talkWith alternates story (even) and hint (odd).
  assert.equal(hintLine(NEW_QUEST, "saeng", "day", 0), questCopy.hint.flowersNew);
  assert.deepEqual(talkWith(NEW_QUEST, "saeng", "day", 0), {
    pages: questCopy.story.saeng[0],
    ask: null,
    next: NEW_QUEST,
  });
  assert.deepEqual(talkWith(NEW_QUEST, "saeng", "day", 1), {
    pages: [questCopy.hint.flowersNew],
    ask: null,
    next: NEW_QUEST,
  });

  // Flowers active: west, east, south
  let fQ = acceptQuest(NEW_QUEST, "flowers");
  assert.equal(hintLine(fQ, "saeng", "day", 0), questCopy.hint.west);
  fQ = pickFlower(fQ, "west");
  assert.equal(hintLine(fQ, "saeng", "day", 0), questCopy.hint.east);
  fQ = pickFlower(fQ, "east");
  assert.equal(hintLine(fQ, "saeng", "day", 0), questCopy.hint.south);

  // Flowers ready / done alternates on turn
  const fReady = pickFlower(fQ, "south");
  assert.equal(hintLine(fReady, "saeng", "day", 0), questCopy.hint.flowersDone);
  assert.equal(hintLine(fReady, "saeng", "night", 1), folkLine(saengIdx, "night", false));
  const fDone = finishQuest(fReady, "flowers");
  assert.equal(hintLine(fDone, "saeng", "day", 2), questCopy.hint.flowersDone);
  assert.equal(hintLine(fDone, "saeng", "evening", 3), folkLine(saengIdx, "evening", false));

  // Invites new: hintLine unchanged, talkWith alternates story (even) and hint (odd).
  assert.equal(hintLine(NEW_QUEST, "note", "day", 0), questCopy.hint.invitesNew);
  assert.deepEqual(talkWith(NEW_QUEST, "note", "day", 0), {
    pages: questCopy.story.note[0],
    ask: null,
    next: NEW_QUEST,
  });
  assert.deepEqual(talkWith(NEW_QUEST, "note", "day", 1), {
    pages: [questCopy.hint.invitesNew],
    ask: null,
    next: NEW_QUEST,
  });

  // Invites active: bush, crate, bag
  let pQ = acceptQuest(NEW_QUEST, "invites");
  assert.equal(hintLine(pQ, "note", "day", 0), questCopy.hint.bush);
  pQ = takeInvite(pQ, "bush");
  assert.equal(hintLine(pQ, "note", "day", 0), questCopy.hint.crate);
  pQ = takeInvite(pQ, "crate");
  assert.equal(hintLine(pQ, "note", "day", 0), questCopy.hint.bag);

  // Invites ready / done alternates on turn
  const pReady = takeInvite(pQ, "bag");
  assert.equal(hintLine(pReady, "note", "day", 0), questCopy.hint.invitesDone);
  assert.equal(hintLine(pReady, "note", "dawn", 1), folkLine(noteIdx, "dawn", false));
  const pDone = finishQuest(pReady, "invites");
  assert.equal(hintLine(pDone, "note", "day", 2), questCopy.hint.invitesDone);
  assert.equal(hintLine(pDone, "note", "night", 3), folkLine(noteIdx, "night", false));

  // After lit: always uses after line regardless of turn
  const lit = makeAllDone(true);
  for (const turn of [0, 1, 2, 3]) {
    assert.equal(hintLine(lit, "saeng", "day", turn), FOLK[saengIdx].lines.after);
    assert.equal(hintLine(lit, "note", "night", turn), FOLK[noteIdx].lines.after);
  }
});

test("questTalk: state table for mali, song and bueng", () => {
  // Bueng new -> B1, B2, ask accept.
  const buengIdx = FOLK.findIndex((f) => f.id === "bueng");
  assert.deepEqual(talkWith(NEW_QUEST, "bueng", "day"), {
    pages: [questCopy.bueng.b1, questCopy.bueng.b2],
    ask: "accept",
    next: NEW_QUEST,
  });
  assert.deepEqual(answerNo("bueng"), [questCopy.bueng.b7]);

  // Bueng accept -> no pages, ask fish immediately.
  const bYes = answerYes(NEW_QUEST, "bueng");
  assert.deepEqual(bYes.pages, []);
  assert.equal(bYes.ask, "fish");
  assert.equal(questStatus(bYes.next, "fish"), "active");

  // Bueng active -> B4(n), ask fish.
  let bQ = bYes.next;
  for (let n = 0; n < 3; n += 1) {
    assert.deepEqual(talkWith(bQ, "bueng", "day"), {
      pages: [questCopy.bueng.b4(n)],
      ask: "fish",
      next: bQ,
    });
    bQ = landQuestFish(bQ);
  }

  // Bueng ready -> B5, B8, finishes quest, no ask.
  const bDone = talkWith(bQ, "bueng", "day");
  assert.deepEqual(bDone.pages, [questCopy.bueng.b5, questCopy.bueng.b8]);
  assert.equal(bDone.ask, null);
  assert.equal(questStatus(bDone.next, "fish"), "done");

  // Bueng done -> even turn B6, odd turn routine line; always ask fish.
  for (const t of TIMES) {
    assert.deepEqual(talkWith(bDone.next, "bueng", t, 0), {
      pages: [questCopy.bueng.b6],
      ask: "fish",
      next: bDone.next,
    });
    assert.deepEqual(talkWith(bDone.next, "bueng", t, 1), {
      pages: [folkLine(buengIdx, t, false)],
      ask: "fish",
      next: bDone.next,
    });
    assert.deepEqual(talkWith(bDone.next, "bueng", t, 2), {
      pages: [questCopy.bueng.b6],
      ask: "fish",
      next: bDone.next,
    });
  }

  // New -> ask accept (same q object returned).
  assert.deepEqual(talkWith(NEW_QUEST, "mali", "day"), {
    pages: [questCopy.mali.m1, questCopy.mali.m2],
    ask: "accept",
    next: NEW_QUEST,
  });
  assert.equal(talkWith(NEW_QUEST, "mali", "day").next, NEW_QUEST);
  assert.deepEqual(talkWith(NEW_QUEST, "song", "day"), {
    pages: [questCopy.song.p1, questCopy.song.p2],
    ask: "accept",
    next: NEW_QUEST,
  });

  // answerNo
  assert.deepEqual(answerNo("mali"), [questCopy.mali.m4]);
  assert.deepEqual(answerNo("song"), [questCopy.song.p5]);
  assert.deepEqual(answerNo("bueng"), [questCopy.bueng.b7]);
  assert.deepEqual(answerNo("saeng"), []);
  assert.deepEqual(answerNo("note"), []);

  // answerYes
  const mYes = answerYes(NEW_QUEST, "mali");
  assert.deepEqual(mYes.pages, [questCopy.mali.m5(3)]);
  assert.equal(mYes.ask, null);
  assert.deepEqual(mYes.next.accepted, ["flowers"]);

  const pYes = answerYes(NEW_QUEST, "song");
  assert.deepEqual(pYes.pages, [questCopy.song.p4]);
  assert.equal(pYes.ask, null);
  assert.equal(questStatus(pYes.next, "invites"), "active");

  // Active remaining counts for mali (M5) and song (P6).
  let fQ = mYes.next;
  assert.deepEqual(talkWith(fQ, "mali", "day").pages, [questCopy.mali.m5(3)]);
  fQ = pickFlower(fQ, "west");
  assert.deepEqual(talkWith(fQ, "mali", "day").pages, [questCopy.mali.m5(2)]);
  fQ = pickFlower(fQ, "east");
  assert.deepEqual(talkWith(fQ, "mali", "day").pages, [questCopy.mali.m5(1)]);
  assert.equal(talkWith(fQ, "mali", "day").next, fQ);

  let pQ = pYes.next;
  assert.deepEqual(talkWith(pQ, "song", "day").pages, [questCopy.song.p6(3)]);
  pQ = takeInvite(pQ, "bush");
  assert.deepEqual(talkWith(pQ, "song", "day").pages, [questCopy.song.p6(2)]);
  pQ = takeInvite(pQ, "crate");
  assert.deepEqual(talkWith(pQ, "song", "day").pages, [questCopy.song.p6(1)]);

  // Ready -> finishes quest and returns completion lines.
  const fReady = pickFlower(fQ, "south");
  const fDone = talkWith(fReady, "mali", "day");
  assert.deepEqual(fDone.pages, [questCopy.mali.m6, questCopy.mali.m7]);
  assert.equal(questStatus(fDone.next, "flowers"), "done");
  assert.equal(NEW_QUEST.done.length, 0);

  const pReady = takeInvite(pQ, "bag");
  const pDone = talkWith(pReady, "song", "day");
  assert.deepEqual(pDone.pages, [questCopy.song.p7]);
  assert.equal(questStatus(pDone.next, "invites"), "done");

  // When flowers is the LAST quest finished, mali says M6 only (no M7).
  let almostAll = makeAllDone(false);
  almostAll = {
    ...almostAll,
    done: QUEST_IDS.filter((id) => id !== "flowers"),
  };
  const lastMali = talkWith(almostAll, "mali", "day");
  assert.deepEqual(lastMali.pages, [questCopy.mali.m6]);
  assert.equal(canLight(lastMali.next), true);

  // All three done, not lit -> mali asks E1 with ask: "light".
  const allDone = makeAllDone(false);
  const lightAsk = talkWith(allDone, "mali", "night");
  assert.deepEqual(lightAsk.pages, [questCopy.end.e1]);
  assert.equal(lightAsk.ask, "light");
  assert.equal(lightAsk.next, allDone);

  // After lit -> everyone says their after-festival line (bueng also offers fish).
  const lit = lightLanterns(allDone);
  for (let i = 0; i < FOLK.length; i += 1) {
    const res = talkWith(lit, FOLK[i].id, "night", 1);
    assert.deepEqual(res.pages, [FOLK[i].lines.after]);
    assert.equal(res.ask, FOLK[i].id === "bueng" ? "fish" : null);
    assert.equal(res.next, lit);
  }
});

test("questTalk: storyPages and talkWith turns for saeng and note (0-3 done, lit)", () => {
  const finishOne = (q: QuestSave, id: QuestId): QuestSave => {
    let s = acceptQuest(q, id);
    if (id === "flowers") {
      for (const spot of FLOWER_SPOTS) s = pickFlower(s, spot);
    } else if (id === "invites") {
      for (const spot of INVITE_SPOTS) s = takeInvite(s, spot);
    } else {
      for (let i = 0; i < 3; i += 1) s = landQuestFish(s);
    }
    return finishQuest(s, id);
  };

  for (const who of ["saeng", "note"] as const) {
    const own: QuestId = who === "saeng" ? "flowers" : "invites";
    const otherIds = QUEST_IDS.filter((id) => id !== own);

    // 0 done: own is new -> even story, odd hint.
    assert.deepEqual(storyPages(NEW_QUEST, who), questCopy.story[who][0]);
    assert.deepEqual(talkWith(NEW_QUEST, who, "day", 0).pages, questCopy.story[who][0]);
    assert.deepEqual(talkWith(NEW_QUEST, who, "day", 1).pages, [hintLine(NEW_QUEST, who, "day", 1)]);
    assert.deepEqual(talkWith(NEW_QUEST, who, "day", 2).pages, questCopy.story[who][0]);

    // 1 and 2 done (own still new) -> story index follows q.done.length.
    const d1New = finishOne(NEW_QUEST, otherIds[0]);
    assert.deepEqual(storyPages(d1New, who), questCopy.story[who][1]);
    assert.deepEqual(talkWith(d1New, who, "day", 0).pages, questCopy.story[who][1]);
    assert.deepEqual(talkWith(d1New, who, "day", 1).pages, [hintLine(d1New, who, "day", 1)]);

    const d2New = finishOne(d1New, otherIds[1]);
    assert.deepEqual(storyPages(d2New, who), questCopy.story[who][2]);
    assert.deepEqual(talkWith(d2New, who, "day", 0).pages, questCopy.story[who][2]);
    assert.deepEqual(talkWith(d2New, who, "day", 1).pages, [hintLine(d2New, who, "day", 1)]);

    // Own active -> even hint (stuck player gets hint first), odd story.
    const active0 = acceptQuest(NEW_QUEST, own);
    assert.deepEqual(talkWith(active0, who, "day", 0).pages, [hintLine(active0, who, "day", 0)]);
    assert.deepEqual(talkWith(active0, who, "day", 1).pages, questCopy.story[who][0]);
    assert.deepEqual(talkWith(active0, who, "day", 2).pages, [hintLine(active0, who, "day", 2)]);

    // Own ready -> mod 3: 0 story, 1 hint(0), 2 hint(1).
    let ready = acceptQuest(NEW_QUEST, own);
    if (own === "flowers") for (const s of FLOWER_SPOTS) ready = pickFlower(ready, s);
    else for (const s of INVITE_SPOTS) ready = takeInvite(ready, s);
    assert.deepEqual(talkWith(ready, who, "day", 0).pages, questCopy.story[who][0]);
    assert.deepEqual(talkWith(ready, who, "day", 1).pages, [hintLine(ready, who, "day", 0)]);
    assert.deepEqual(talkWith(ready, who, "day", 2).pages, [hintLine(ready, who, "day", 1)]);
    assert.deepEqual(talkWith(ready, who, "day", 3).pages, questCopy.story[who][0]);

    // Own done with 1, 2, 3 done -> mod 3: 0 story[n], 1 hint(0), 2 hint(1).
    const done1 = finishOne(NEW_QUEST, own);
    const done2 = finishOne(done1, otherIds[0]);
    const done3 = finishOne(done2, otherIds[1]);
    for (const [n, q] of [
      [1, done1],
      [2, done2],
      [3, done3],
    ] as const) {
      assert.deepEqual(storyPages(q, who), questCopy.story[who][n]);
      assert.deepEqual(talkWith(q, who, "evening", 0).pages, questCopy.story[who][n]);
      assert.deepEqual(talkWith(q, who, "evening", 1).pages, [hintLine(q, who, "evening", 0)]);
      assert.deepEqual(talkWith(q, who, "evening", 2).pages, [hintLine(q, who, "evening", 1)]);
      assert.deepEqual(talkWith(q, who, "evening", 3).pages, questCopy.story[who][n]);
    }

    // Lit -> always hintLine regardless of turn.
    const lit = lightLanterns(done3);
    for (const turn of [0, 1, 2, 3]) {
      assert.deepEqual(talkWith(lit, who, "night", turn).pages, [hintLine(lit, who, "night", turn)]);
    }
  }
});

test("questTalk: FLOWER_AT matches flowers props and is reachable from TOWN_SPAWN", () => {
  assert.deepEqual(FLOWER_AT, FLOWER_ANCHORS);
  const reachable = reachableFrom(TOWN_SPAWN);
  for (const spot of FLOWER_SPOTS) {
    const at: { readonly x: number; readonly y: number } = FLOWER_AT[spot];
    const hasProp = TOWN_PROPS.some((p) => p.kind === "flowers" && p.x === at.x && p.y === at.y);
    assert.equal(hasProp, true, `no flowers prop at ${spot} (${at.x},${at.y})`);
    assert.equal(reachable.has(`${at.x},${at.y}`), true, `${spot} (${at.x},${at.y}) unreachable`);
  }
});

test("questTalk: questGoal across all states", () => {
  assert.deepEqual(questGoal(NEW_QUEST, "flowers"), { kind: "folk", who: "mali" });
  let q = acceptQuest(NEW_QUEST, "flowers");
  assert.deepEqual(questGoal(q, "flowers"), { kind: "tile", at: FLOWER_AT.west });
  q = pickFlower(q, "west");
  assert.deepEqual(questGoal(q, "flowers"), { kind: "tile", at: FLOWER_AT.east });
  q = pickFlower(q, "east");
  assert.deepEqual(questGoal(q, "flowers"), { kind: "tile", at: FLOWER_AT.south });
  q = pickFlower(q, "south");
  assert.deepEqual(questGoal(q, "flowers"), { kind: "folk", who: "mali" });
  q = finishQuest(q, "flowers");
  assert.equal(questGoal(q, "flowers"), null);

  let pQ = acceptQuest(NEW_QUEST, "invites");
  assert.deepEqual(questGoal(pQ, "invites"), { kind: "tile", at: PAW_ANCHORS.bush });
  pQ = takeInvite(pQ, "bush");
  assert.deepEqual(questGoal(pQ, "invites"), { kind: "tile", at: PAW_ANCHORS.crate });
  pQ = takeInvite(pQ, "crate");
  assert.deepEqual(questGoal(pQ, "invites"), { kind: "tile", at: PAW_ANCHORS.bag });
  pQ = takeInvite(pQ, "bag");
  assert.deepEqual(questGoal(pQ, "invites"), { kind: "folk", who: "song" });
  pQ = finishQuest(pQ, "invites");
  assert.equal(questGoal(pQ, "invites"), null);

  const bQ = acceptQuest(NEW_QUEST, "fish");
  assert.deepEqual(questGoal(bQ, "fish"), { kind: "folk", who: "bueng" });
});

test("questForReview handles new, ready, lit, and ignores other queries", () => {
  assert.deepEqual(questForReview("?quest=new"), NEW_QUEST);

  const ready = questForReview("?quest=ready");
  assert.ok(ready);
  assert.equal(canLight(ready), true);
  assert.equal(ready.lit, false);
  assert.equal(ready.outfit, false);
  assert.deepEqual(parseQuest(questValue(ready)), ready);

  const lit = questForReview("?quest=lit");
  assert.ok(lit);
  assert.equal(canLight(lit), false);
  assert.equal(lit.lit, true);
  // The reward reveal puts the outfit on, and only if the player says so (W-31 1B).
  assert.equal(lit.outfit, false);
  assert.equal(lit.revealed, false);
  assert.deepEqual(parseQuest(questValue(lit)), lit);

  for (const s of ["", "?quest=", "?quest=other", "?quest=0", "?stamps=8"]) {
    assert.equal(questForReview(s), null);
  }
});

test("questTalk: all 6 permutations of the 3 quests complete", () => {
  const orders = permutations(QUEST_IDS);
  assert.equal(orders.length, 6);

  for (const order of orders) {
    let q = NEW_QUEST;

    for (const id of order) {
      const who = ownerOf(id);
      const intro = talkWith(q, who, "day");
      assert.equal(intro.ask, "accept");
      assert.equal(intro.next, q);

      const accepted = answerYes(q, who);
      q = accepted.next;

      if (id === "flowers") {
        for (const spot of FLOWER_SPOTS) {
          assert.deepEqual(questGoal(q, "flowers"), { kind: "tile", at: FLOWER_AT[spot] });
          q = pickFlower(q, spot);
        }
        assert.deepEqual(questGoal(q, "flowers"), { kind: "folk", who: "mali" });
        q = talkWith(q, "mali", "day").next;
      } else if (id === "invites") {
        for (const spot of INVITE_SPOTS) {
          assert.deepEqual(questGoal(q, "invites"), { kind: "tile", at: PAW_ANCHORS[spot] });
          q = takeInvite(q, spot);
        }
        assert.deepEqual(questGoal(q, "invites"), { kind: "folk", who: "song" });
        q = talkWith(q, "song", "day").next;
      } else if (id === "fish") {
        assert.equal(accepted.ask, "fish");
        assert.deepEqual(questGoal(q, "fish"), { kind: "folk", who: "bueng" });
        for (let i = 0; i < 3; i += 1) q = landQuestFish(q);
        q = talkWith(q, "bueng", "day").next;
      }

      assert.equal(questStatus(q, id), "done");
      assert.equal(questGoal(q, id), null);
    }

    assert.deepEqual(q.done, [...QUEST_IDS]);
    assert.equal(canLight(q), true);
  }
});
