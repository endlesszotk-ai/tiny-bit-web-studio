/**
 * Thai text of the shop's mini-game (drafted 2026-12-25 for the Owner's
 * review). Its shopkeepers are characters of the game, not clients; it names
 * no prices and promises nothing about real shops or websites.
 */
import type { CardId, ClientId, Part } from "@/town/games/shopfront/clients";
import type { Reason } from "@/town/games/shopfront/logic";

export const CARD_NAMES: Readonly<Record<CardId, string>> = {
  breadshop: "ร้านขนมปัง",
  scissors: "ร้านตัดผม",
  flowershop: "ร้านดอกไม้",
  mower: "ร้านตัดหญ้า",
  shirt: "ร้านตัดเสื้อ",
  food: "ร้านของกิน",
  soap: "ร้านสบู่",
  shoe: "ร้านรองเท้า",
  toyshop: "ร้านของเล่น",
  weather: "กันแดดกันฝน",
  veg: "ร้านผักสด",
  laundry: "ร้านซักผ้า",
  fish: "ร้านปลาทอด",
  catcare: "รับฝากแมว",
  fruitshop: "ร้านผลไม้",
  fanshop: "พัดกับโคมไฟ",
  loaf: "ขนมปังร้อนๆ",
  cake: "เค้ก",
  catnap: "แมวหลับ",
  burnt: "ขนมปังไหม้",
  neat: "ทรงผมเท่ๆ",
  messy: "หัวยุ่งฟู",
  comb: "หวีหัก",
  ice: "น้ำแข็งไส",
  soup: "ซุปร้อน",
  bowl: "ชามเปล่า",
  bear: "ตุ๊กตาหมี",
  kite: "ว่าว",
  ball: "ลูกบอล",
  shades: "แว่นกันแดด",
  raincoat: "เสื้อกันฝน",
  torncoat: "เสื้อขาด",
  bouquet: "ช่อดอกไม้",
  wilt: "ดอกไม้เหี่ยว",
  cactus: "กระบองเพชร",
  fan: "พัด",
  lantern: "โคมไฟ",
  candle: "เทียนดับ",
  catangry: "แมวโมโห",
  catwet: "แมวเปียก",
  apple: "แอปเปิล",
  banana: "กล้วย",
  melon: "แตงโม",
  buy: "ซื้อเลย",
  order: "สั่งเลย",
  queue: "จองคิว",
  dont: "ห้ามเข้า",
  walkin: "เข้ามาเลย",
  deliver: "ส่งถึงบ้าน",
  // Drawn in hands and bubbles only.
  boxes: "กล่อง",
  heart: "หัวใจ",
  flower: "ดอกไม้",
  catface: "แมว",
};

/** A piece of what the shopkeeper says, and the part of the front it speaks of. */
type Said = readonly [text: string, part?: Part];

export interface ClientText {
  name: string;
  ask: readonly Said[];
  /** What they shout when the first and when the second truth starts to hold. */
  news?: readonly [string, string];
  /** What a passer-by says at a wrong card. */
  wrong: Readonly<Partial<Record<CardId, string>>>;
}

export const CLIENT_TEXT: Readonly<Record<ClientId, ClientText>> = {
  baker: {
    name: "ป้าขนมปัง",
    ask: [["ช่วยจัดหน้าร้านให้ป้าหน่อย "], ["ป้าขายขนมปัง", "sign"], [" "], ["เพิ่งอบเสร็จร้อนๆ", "pic"], [" "], ["ใครผ่านมาก็ซื้อกลับบ้านได้เลย", "btn"]],
    news: ["เค้กหมดแล้ว! มีแต่ขนมปัง", "ขนมปังหมดแล้ว! เหลือแต่เค้ก"],
    wrong: {
      scissors: "จะหาขนมปัง ไม่ได้จะตัดผม",
      flowershop: "ดอกไม้กินไม่ได้นี่นา",
      burnt: "ไหม้ขนาดนี้ ไม่กล้ากิน",
      catnap: "แมวน่ารักจัง... ลืมไปเลยว่าจะซื้ออะไร",
      loaf: "อ้าว ขนมปังหมดแล้วเหรอ",
      cake: "อ้าว ไม่มีเค้กเหรอ",
      queue: "ซื้อขนมปังก้อนเดียว ต้องรอคิวด้วยเหรอ",
    },
  },
  barber: {
    name: "ช่างตัดผม",
    ask: [["ผมเป็นช่างตัดผม", "sign"], [" "], ["ตัดเสร็จหล่อทุกคน", "pic"], [" แต่"], ["ตอนนี้คนเต็มร้าน ใครจะตัดต้องนัดเวลาก่อน", "btn"]],
    news: ["คนเต็มร้านแล้ว! ต้องจองก่อน", "ร้านว่างแล้ว! ไม่ต้องจอง"],
    wrong: {
      mower: "หัวผมไม่ใช่สนามหญ้านะ!",
      shirt: "ผมยาว ไม่ใช่เสื้อยาว",
      messy: "ตัดแล้วได้ทรงนี้เหรอ",
      comb: "หวียังหัก จะตัดผมให้ไหวเหรอ",
      queue: "ร้านว่างอยู่แท้ๆ ทำไมต้องจองล่ะ",
      walkin: "บอกให้เข้า แต่ข้างในไม่มีที่ยืนเลย",
    },
  },
  cook: {
    name: "พ่อครัวสองหม้อ",
    ask: [["ผมขายของกิน", "sign"], [" "], ["แดดออกขายน้ำแข็งไส หิมะตกขายซุปร้อน", "pic"], [" "], ["สั่งแล้วได้กินเลย", "btn"]],
    news: ["แดดออกแล้ว ร้อนมาก!", "หิมะตกแล้ว หนาวมาก!"],
    wrong: {
      soap: "หิวข้าว ไม่ได้จะอาบน้ำ",
      shoe: "รองเท้าเคี้ยวไม่ไหวหรอก",
      ice: "หนาวจะแย่ ยังจะให้กินน้ำแข็งอีก",
      soup: "ร้อนจนจะละลายแล้ว ซุปไม่ไหว",
      bowl: "จะให้กินชามเหรอ",
      queue: "หิวจะแย่ รอคิวไม่ไหว",
    },
  },
  toys: {
    name: "เจ๊ของเล่น",
    ask: [["ฉันขายของเล่น", "sign"], [" "], ["ใครนึกถึงชิ้นไหน โชว์ชิ้นนั้นให้เขาเห็น", "pic"], [" "], ["ถูกใจก็ซื้อไปเลย", "btn"]],
    wrong: { food: "ของเล่นไม่ได้เอาไว้กินนะ", laundry: "ไม่มีผ้ามาซักนี่", queue: "อยากเล่นเดี๋ยวนี้ ไม่อยากรอคิว" },
  },
  coats: {
    name: "ลุงสองอากาศ",
    ask: [["ลุงขายของกันแดดกันฝน", "sign"], [" "], ["แดดจ้าคนหาแว่นกันแดด ฝนตกคนหาเสื้อกันฝน", "pic"], [" "], ["ซื้อแล้วใส่ได้เลย", "btn"]],
    news: ["แดดมาแล้ว แสบตาเลย!", "ฝนมาแล้ว!"],
    wrong: {
      laundry: "ไม่ได้เอาผ้ามาซัก",
      fish: "ปลาทอดกันแดดไม่ได้นะ",
      shades: "ฝนตกขนาดนี้ ใส่แว่นก็เปียกอยู่ดี",
      raincoat: "แดดเปรี้ยง ใส่เสื้อกันฝนก็อบตายสิ",
      torncoat: "ขาดเป็นรู ใส่แล้วเปียกกว่าเดิม",
      queue: "จะใส่เดี๋ยวนี้ รอคิวไม่ได้",
    },
  },
  florist: {
    name: "สาวร้านดอกไม้",
    ask: [["ฉันขายดอกไม้", "sign"], [" "], ["จัดเป็นช่อสวยๆ", "pic"], [" "], ["คนมือว่างซื้อถือไปเลย คนของเต็มมือฉันไปส่งให้", "btn"]],
    wrong: {
      veg: "จะเอาไปให้แฟน ไม่ได้จะผัดผัก",
      mower: "อย่าตัดดอกไม้ทิ้งนะ!",
      wilt: "เหี่ยวแบบนี้ ให้ใครก็โกรธ",
      cactus: "โอ๊ย! ตำมือ",
      buy: "ของเต็มมือแล้ว ถือไม่ไหว!",
      deliver: "มือว่างอยู่ อยากถือไปให้เขาเดี๋ยวนี้เลย",
    },
  },
  cats: {
    name: "พี่เลี้ยงแมว",
    ask: [["ฉันรับฝากแมว", "sign"], [" "], ["กินอิ่มนอนหลับสบาย", "pic"], [" แต่"], ["ตอนนี้ที่นอนเต็ม ใครจะฝากต้องจองก่อน", "btn"]],
    news: ["ที่นอนเต็มแล้ว! ต้องจองก่อน", "ที่นอนว่างแล้ว! ไม่ต้องจอง"],
    wrong: {
      fish: "แมวอยากกิน แต่ฉันจะฝากแมว",
      scissors: "แมวฉันไม่อยากตัดผม",
      catangry: "ดุขนาดนี้ ไม่กล้าฝาก",
      catwet: "โธ่ แมวใครเปียกโชกเลย",
      queue: "ที่นอนว่างอยู่ ทำไมต้องจองล่ะ",
      walkin: "พามาแล้ว ไม่มีที่ให้นอนเลย",
    },
  },
  fruit: {
    name: "ตาสวนผลไม้",
    ask: [["ตาขายผลไม้", "sign"], [" "], ["ใครนึกอยากกินลูกไหน โชว์ลูกนั้นเลย", "pic"], [" "], ["ซื้อกลับไปกินได้เลย", "btn"]],
    wrong: { shoe: "จะกินผลไม้ ไม่ได้จะกินรองเท้า", soap: "อันนี้กินแล้วฟองออกปาก", queue: "ซื้อลูกเดียว ไม่อยากรอคิว" },
  },
  fans: {
    name: "ยายสองเวลา",
    ask: [["ยายขายพัดกับโคมไฟ", "sign"], [" "], ["กลางวันร้อน คนหาพัด กลางคืนมืด คนหาโคมไฟ", "pic"], [" "], ["ซื้อติดมือไปได้เลย", "btn"]],
    news: ["เช้าแล้ว ร้อนเชียว!", "มืดแล้ว มองไม่เห็นทางเลย!"],
    wrong: {
      fish: "ยายไม่ได้ขายปลานี่",
      shirt: "ไม่ได้จะตัดเสื้อ",
      fan: "มืดจะแย่ พัดส่องทางไม่ได้นะ",
      lantern: "สว่างอยู่แล้ว จุดโคมไฟก็ยิ่งร้อน",
      candle: "ดับไปแล้วนี่",
      queue: "ซื้ออันเดียว ไม่อยากรอคิว",
    },
  },
};

/** What every wrong card falls back on. */
export const wrongText = (client: ClientId, part: Reason, card: CardId | null, want: CardId): string => {
  if (part === "closed") return "ร้านยังไม่เปิดเหรอ ไปก่อนนะ";
  if (part === "sign" && card === null) return "ไม่มีป้าย ไม่รู้ว่าร้านอะไร";
  if (card === "dont") return "เขาห้ามเข้า งั้นไม่เข้า";
  const own = card && CLIENT_TEXT[client].wrong[card];
  return own || `อยากได้${CARD_NAMES[want]} ไม่ใช่${card ? CARD_NAMES[card] : ""}`;
};

/** The third part is the button of a web page; on a shop it is the board by the door. */
const PART_NAMES: Readonly<Record<Part, string>> = { sign: "ป้ายร้าน", pic: "รูป", btn: "ป้ายประตู" };

export const SHOPFRONT_TEXT = {
  partNames: PART_NAMES,
  /** The line over the cards while dressing. */
  choose: {
    sign: "เลือกป้ายร้าน ให้คนรู้ว่าเป็นร้านอะไร",
    pic: "เลือกรูป ให้คนเห็นแล้วอยากเข้า",
    btn: "เลือกป้ายประตู บอกลูกค้าว่าต้องทำยังไง",
  } satisfies Record<Part, string>,
  ready: "ครบแล้ว เปิดร้านได้เลย หรือแตะตรงที่อยากเปลี่ยน",
  mainChoose: { sign: "เลือกป้ายร้านก่อน", pic: "เลือกรูปก่อน", btn: "เลือกป้ายประตูก่อน" } satisfies Record<Part, string>,
  mainHang: (card: string) => `เลือก “${card}”`,
  mainOpen: "เปิดร้าน",
  mainLive: "ร้านเปิดอยู่",
  slowOff: "ให้คนเดินช้าลง",
  slowOn: "ให้คนเดินช้าลง ✓",
  mainHeld: "ทุกคนรออยู่ ไม่ต้องรีบ",
  waiting: (seconds: number) => `มีคนรอหน้าร้านแล้ว เขารอได้อีก ${seconds} วิ`,
  watch: "คอยดูนะ ว่าเขาจะเข้าร้านไหม",
  live: "ตอนร้านเปิดอยู่ก็เปลี่ยนได้ตลอด",
  stale: (part: Part) => `${PART_NAMES[part]}ไม่ตรงกับตอนนี้แล้ว เปลี่ยนเลย`,
  staleWant: "คนต่อไปอยากได้อย่างอื่น เปลี่ยนรูปเลย",
  staleHands: "ดูมือคนต่อไป ป้ายประตูยังไม่ตรงนะ",
  count: (n: number, need: number, left: number) => (n >= need ? `เข้าร้านแล้ว ${n} คน ถึงเป้าแล้ว!${left > 0 ? ` เหลืออีก ${left} คน` : ""}` : `เข้าร้านแล้ว ${n} คน เป้าหมาย ${need} คน`),
  wind: "ลมพัดป้ายร้านหลุด! แขวนกลับเร็ว",
  welcome: "ยินดีต้อนรับ!",
  save: "ทันพอดี!",
  row: "คนแห่กันมาแล้ว!",
  full: (n: number) => `ร้านแน่น! เข้าครบทั้ง ${n} คน`,
  enough: (n: number) => `ใช้ได้เลย เข้าร้าน ${n} คน`,
  quiet: (n: number, need: number) => `ร้านเงียบไปหน่อย เข้าแค่ ${n} คน เป้าหมาย ${need} คน`,
  /** Said when a card was wrong from the start. */
  redress: "ยังไม่ตรงใจลูกค้า เอาลงมาจัดใหม่ทั้งร้านนะ",
  /** The shopkeeper, after a good opening. */
  thanks: "ขอบใจนะ หน้าร้านสวยถูกใจเลย!",
  nextShop: "ร้านต่อไป",
  endDay: "ดูผลงานวันนี้",
  redo: "จัดใหม่ทั้งร้าน",
  seeResult: "ดูผล",
  jai: "จ๋าย",
  /** One hint after a quiet shop: where to look, not what to pick. */
  hint: {
    sign: "คนเดินผ่านตั้งแต่เห็นป้ายร้าน ฟังอีกทีว่าเขาขายอะไร",
    pic: "คนหยุดดูรูปแล้วไม่อยากได้ รูปต้องตรงกับตอนนั้นพอดี",
    btn: "คนอ่านป้ายประตูแล้วไม่เข้า ดูว่าตอนนั้นลูกค้าต้องทำยังไง",
    closed: "คนมารอแล้วร้านยังไม่เปิด เลือกให้ไวขึ้นอีกนิด",
  } satisfies Record<Reason, string>,
  /** The same after a card that was wrong from the start. */
  redoHint: {
    sign: "คนเดินผ่านตั้งแต่เห็นป้ายร้าน ฟังอีกทีว่าเขาขายอะไร",
    pic: "คนดูรูปแล้วไม่อยากได้ ฟังอีกทีว่าของที่ขายเป็นแบบไหน",
    btn: "คนอ่านป้ายประตูแล้วไม่เข้า ฟังอีกทีว่าลูกค้าต้องทำยังไง",
  } satisfies Record<Part, string>,
  dayTitle: "ถนนนี้ฝีมือคุณทั้งนั้น",
  overTitle: "วันนี้ร้านเงียบ",
  total: (n: number) => `คนเข้าร้านรวม ${n} คน`,
  newBest: "สถิติใหม่!",
  toBest: (n: number) => `อีก ${n} คนก็เท่าสถิติ`,
  jaiWin: "รู้ไหม หน้าเว็บก็เหมือนหน้าร้านแหละ บอกให้ชัดว่าขายอะไร โชว์ของ ส่วนป้ายประตูก็คือปุ่มให้กด",
  tomorrow: ["พรุ่งนี้ลมแรง ระวังป้ายปลิว", "พรุ่งนี้คนเดินเร็วขึ้นอีก"],
  nextDay: (day: number) => `เปิดวันที่ ${day}`,
  again: "เปิดร้านใหม่",
  back: "กลับไปหาจ๋าย",
  day: "วัน",
  shop: "ร้าน",
  stageLabel: "ถนนหน้าร้าน มีป้ายร้าน รูป ป้ายประตู และของให้เลือก",
  partLabel: (part: Part, card: string | null) => `${PART_NAMES[part]}: ${card ?? "ยังว่าง"}`,
  cardLabel: (part: Part, card: string) => `${PART_NAMES[part]} ${card}`,
} as const;

/** Jai's guided first play. */
export const SHOPFRONT_GUIDE = {
  sign: "ฟังป้าก่อน แล้วแตะป้ายร้านที่ใช่ ให้คนไกลๆ รู้ว่าขายอะไร",
  signKeys: "ใช้คีย์บอร์ด: กดลูกศร ← → เลือกก่อน แล้วกด Enter",
  pic: "ต่อไปรูป แตะรูปที่คนเห็นแล้วอยากซื้อ",
  btn: "สุดท้ายป้ายประตู แตะใบที่บอกลูกค้าว่าต้องทำยังไง",
  open: "ครบแล้ว กดเปิดร้าน มาลุ้นกันว่าเขาจะเข้าไหม",
  watch: "เขาดูป้ายร้าน ดูรูป แล้วอ่านป้ายประตู ถ้าตรงใจก็เข้าเลย",
  news: "ร้านว่างแล้ว แต่ป้ายประตูยังบอกให้จอง เปลี่ยนป้ายได้เลย",
  sky: "หิมะตกแล้ว ตอนนี้คนอยากกินอะไร เปลี่ยนรูปเลย",
  want: "ดูคนแรกสิ เขานึกถึงอะไรอยู่ โชว์รูปนั้น",
  wantNext: "คนต่อไปนึกถึงอย่างอื่น เปลี่ยนรูปก่อนเขาเดินถึง",
  hands: "ดูมือเขาสิ ว่างหรือถือของเต็มมือ แล้วเลือกป้ายประตูให้ตรง",
  early: "วันนี้มีคนมารอหน้าร้าน อ่านก่อนได้ พอเลือกป้ายแรก เขาถึงเริ่มจับเวลา",
  wind: "ลมพัดป้ายร้านหลุด! แตะป้ายของร้านนี้ แขวนกลับที่เดิม",
} as const;
