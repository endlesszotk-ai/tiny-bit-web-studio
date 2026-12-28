/**
 * Sample shop and menu for the LINE Direct Ordering demo.
 *
 * Everything here is invented for the demo: the shop, its name, the menu and
 * the prices. It is NOT the real shop's data (the real repo's
 * `data/mockStoreData.ts` holds real shop details and is never copied).
 * DEMO CHANGE (2026-12-17): seven menu pictures are the Owner's own photos of
 * drinks from their shop Kradok Matcha (`public/demos/line-ordering/menu/*.webp`),
 * matched to the sample drinks by look; names, prices and options stay sample data.
 * "นมสตรอว์เบอร์รี" keeps its drawn picture (no photo fits).
 *
 * The menu is written as database rows (the same `CatalogRows` shape the real
 * server reads), so the real catalog builder and the real price engine run on it.
 */
import type { CatalogRows, OptionGroupRow, OptionValueRow } from "../lib/catalog/types.ts";
import type { ShopInfo } from "../types/ordering.ts";

export const SHOP_INFO: ShopInfo = {
  name: "Demo Tea Bar",
  englishName: "Demo Tea Bar",
  thaiName: "ร้านชาตัวอย่าง",
  subtitle: "ร้านตัวอย่าง · ข้อมูลจำลอง",
  branch: "สาขาตัวอย่าง",
  address: "ที่อยู่ตัวอย่าง (ไม่มีอยู่จริง)",
  phone: "",
  lineOaUrl: "",
  openHours: "10:00–20:00",
  prepTimeText: "เดโม่: ร้าน เมนู และราคาเป็นข้อมูลจำลอง รูปเครื่องดื่มส่วนใหญ่ถ่ายจากร้าน Kradok Matcha ไม่มีการสั่งซื้อหรือชำระเงินจริง",
  prepTimeTextEn: "Demo: the shop, menu and prices are sample data. Most drink photos are from the Kradok Matcha shop. Nothing is really ordered or paid.",
  freeDeliveryThresholdKm: 2,
  heroImageUrl: "/demos/line-ordering/hero.svg",
  isMockData: true,
};

/** Sample opening hours shown on the shop box. */
export const SAMPLE_TODAY_HOURS = { opens_at: "10:00", closes_at: "20:00" } as const;

const baht = (amount: number) => amount * 100;

const categories: CatalogRows["categories"] = [
  { id: "cat-matcha", name: "มัทฉะ", name_en: "Matcha", sort_order: 1, is_active: true },
  { id: "cat-tea", name: "ชา", name_en: "Tea", sort_order: 2, is_active: true },
  { id: "cat-other", name: "เมนูอื่น", name_en: "Others", sort_order: 3, is_active: true },
];

type SampleProduct = {
  id: string;
  category: string;
  name: string;
  nameEn: string;
  description: string;
  price: number;
  image: string;
  /** Which shared option sets this drink offers. */
  options: Array<"sweet" | "milk" | "topping" | "fruit">;
};

const sampleProducts: SampleProduct[] = [
  { id: "p-matcha-latte", category: "cat-matcha", name: "มัทฉะลาเต้", nameEn: "Matcha Latte", description: "มัทฉะตีฟองกับนมสด หอมนุ่ม (ตัวอย่าง)", price: 65, image: "matcha-latte.webp", options: ["sweet", "milk", "topping"] },
  { id: "p-matcha-straight", category: "cat-matcha", name: "มัทฉะเพียว", nameEn: "Straight Matcha", description: "มัทฉะกับน้ำ ไม่ใส่นม (ตัวอย่าง)", price: 60, image: "matcha-straight.webp", options: ["sweet"] },
  { id: "p-matcha-coconut", category: "cat-matcha", name: "มัทฉะน้ำมะพร้าว", nameEn: "Matcha Coconut", description: "มัทฉะบนน้ำมะพร้าว สดชื่น (ตัวอย่าง)", price: 75, image: "matcha-coconut.webp", options: ["sweet", "topping"] },
  { id: "p-hojicha-latte", category: "cat-tea", name: "โฮจิฉะลาเต้", nameEn: "Hojicha Latte", description: "ชาเขียวคั่วกับนม กลิ่นหอมคั่ว (ตัวอย่าง)", price: 65, image: "hojicha-latte.webp", options: ["sweet", "milk", "topping"] },
  { id: "p-thai-tea", category: "cat-tea", name: "ชาไทย", nameEn: "Thai Tea", description: "ชาไทยกับนม (ตัวอย่าง)", price: 50, image: "thai-tea.webp", options: ["sweet", "milk"] },
  { id: "p-lemon-tea", category: "cat-tea", name: "ชามะนาว", nameEn: "Lemon Tea", description: "ชามะนาว ไม่มีตัวเลือก กดเพิ่มได้ทันที (ตัวอย่าง)", price: 45, image: "lemon-tea.webp", options: [] },
  { id: "p-cocoa", category: "cat-other", name: "โกโก้", nameEn: "Cocoa", description: "โกโก้เข้มกับนม (ตัวอย่าง)", price: 55, image: "cocoa.webp", options: ["sweet", "milk"] },
  // Shows how the real menu marks a drink that cannot be ordered right now: its required
  // fruit choice has no value switched on, so the catalog builder makes it not orderable.
  { id: "p-strawberry-milk", category: "cat-other", name: "นมสตรอว์เบอร์รี", nameEn: "Strawberry Milk", description: "ตัวอย่างเมนูที่หมดชั่วคราว", price: 55, image: "strawberry-milk.svg", options: ["fruit", "sweet"] },
];

type SampleOptionSet = {
  name: string;
  nameEn: string;
  description: string | null;
  required: boolean;
  min: number;
  max: number;
  values: Array<{ key: string; name: string; nameEn: string; price: number; active?: boolean }>;
};

const optionSets: Record<SampleProduct["options"][number], SampleOptionSet> = {
  sweet: {
    name: "ระดับความหวาน",
    nameEn: "Sweetness",
    description: null,
    required: true,
    min: 1,
    max: 1,
    values: [
      { key: "0", name: "ไม่หวาน", nameEn: "No sugar", price: 0 },
      { key: "25", name: "หวานน้อย", nameEn: "Less sweet", price: 0 },
      { key: "50", name: "หวานปกติ", nameEn: "Regular", price: 0 },
      { key: "100", name: "หวานมาก", nameEn: "Extra sweet", price: 0 },
    ],
  },
  milk: {
    name: "ประเภทนม",
    nameEn: "Milk",
    description: null,
    required: true,
    min: 1,
    max: 1,
    values: [
      { key: "fresh", name: "นมสด", nameEn: "Fresh milk", price: 0 },
      { key: "oat", name: "นมโอ๊ต", nameEn: "Oat milk", price: baht(15) },
      { key: "almond", name: "นมอัลมอนด์", nameEn: "Almond milk", price: baht(15) },
    ],
  },
  topping: {
    name: "ท็อปปิ้ง",
    nameEn: "Toppings",
    description: "เลือกได้สูงสุด 2 อย่าง",
    required: false,
    min: 0,
    max: 2,
    values: [
      { key: "cream", name: "ครีมชีส", nameEn: "Cream cheese foam", price: baht(20) },
      { key: "jelly", name: "เจลลี่บุก", nameEn: "Konjac jelly", price: baht(10) },
      { key: "shot", name: "เพิ่มมัทฉะ 1 ช็อต", nameEn: "Extra matcha shot", price: baht(25) },
    ],
  },
  fruit: {
    name: "ผลไม้",
    nameEn: "Fruit",
    description: null,
    required: true,
    min: 1,
    max: 1,
    values: [{ key: "strawberry", name: "สตรอว์เบอร์รีสด", nameEn: "Fresh strawberry", price: 0, active: false }],
  },
};

const optionGroups: OptionGroupRow[] = [];
const optionValues: OptionValueRow[] = [];
for (const product of sampleProducts) {
  product.options.forEach((setKey, groupIndex) => {
    const set = optionSets[setKey];
    const groupId = `${product.id}--${setKey}`;
    optionGroups.push({
      id: groupId,
      product_id: product.id,
      name: set.name,
      name_en: set.nameEn,
      description: set.description,
      is_required: set.required,
      min_selections: set.min,
      max_selections: set.max,
      sort_order: groupIndex + 1,
      is_active: true,
    });
    set.values.forEach((value, valueIndex) => {
      optionValues.push({
        id: `${groupId}--${value.key}`,
        group_id: groupId,
        name: value.name,
        name_en: value.nameEn,
        description: null,
        additional_price_satang: value.price,
        sort_order: valueIndex + 1,
        is_active: value.active ?? true,
      });
    });
  });
}

/** The sample menu as database rows. */
export const SAMPLE_CATALOG_ROWS: CatalogRows = {
  categories,
  products: sampleProducts.map((product, index) => ({
    id: product.id,
    category_id: product.category,
    name: product.name,
    name_en: product.nameEn,
    description: product.description,
    base_price_satang: baht(product.price),
    image_path: product.image,
    is_active: true,
    sort_order: index + 1,
  })),
  optionGroups,
  optionValues,
};
