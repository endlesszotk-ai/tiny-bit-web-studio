import { menuImageUrl } from "../menu-images/url.ts";
import { pick, type Language } from "../i18n/language.ts";
import { SHOP_INFO } from "../../data/sampleShop.ts";
import type { PublicCatalog } from "./types.ts";
import type { PricedCart } from "../pricing/engine.ts";
import type { CartItem, StorefrontCatalogData } from "../../types/ordering.ts";
import { demoDelay, demoServer } from "../demo-server/server.ts";

/**
 * DEMO CHANGE: the two network calls below (GET /api/catalog and
 * POST /api/cart/price) go to the in-browser demo server instead of fetch.
 * Everything else in this file is as in the real app.
 *
 * Browser-side helpers for the storefront. Amounts returned by the server are
 * authoritative; this module only maps shapes and never computes money.
 */

const FALLBACK_GRADIENTS = [
  "from-linen via-background to-linen",
  "from-background via-linen to-beige/40",
  "from-linen via-white to-linen",
];

export const ALL_CATEGORY_ID = "all";

/**
 * Shop identity (name, branch, hours) is not yet stored server-side; it is
 * introduced with store settings (M4). Until then the header uses placeholder
 * shop details, clearly labelled, while the menu itself is live.
 */
const STOREFRONT_SHOP = {
  ...SHOP_INFO,
};

export function mapPublicCatalogToStorefront(catalog: PublicCatalog): StorefrontCatalogData {
  return {
    shop: STOREFRONT_SHOP,
    categories: [
      { id: ALL_CATEGORY_ID, name: "เมนูทั้งหมด", nameEn: "All menu", description: "" },
      ...catalog.categories.map((category) => ({
        id: category.id,
        name: category.name,
        nameEn: category.name_en ?? null,
        description: "",
      })),
    ],
    products: catalog.products.map((product, index) => ({
      id: product.id,
      categoryId: product.category_id,
      name: product.name,
      englishName: product.name_en ?? "",
      description: product.description ?? "",
      priceSatang: product.base_price_satang,
      imageUrl: menuImageUrl(product.image_path),
      fallbackGradient: FALLBACK_GRADIENTS[index % FALLBACK_GRADIENTS.length],
      isAvailable: product.is_orderable,
      optionGroups: product.option_groups.map((group) => ({
        id: group.id,
        name: group.name,
        nameEn: group.name_en ?? null,
        description: group.description ?? undefined,
        required: group.is_required,
        minSelect: group.min_selections,
        maxSelect: group.max_selections,
        values: group.values.map((value) => ({
          id: value.id,
          label: value.name,
          labelEn: value.name_en ?? null,
          description: value.description ?? undefined,
          priceDeltaSatang: value.additional_price_satang,
        })),
      })),
    })),
  };
}

export async function fetchStorefrontCatalog(): Promise<StorefrontCatalogData> {
  await demoDelay();
  return mapPublicCatalogToStorefront(demoServer.getCatalog());
}

export type CartPricingIssue = {
  code: string;
  line_index: number;
  group_id?: string;
  option_value_id?: string;
};

export type CartPriceResponse = PricedCart & {
  discount_satang: number;
  promo: { status: string; code: string | null } | null;
};

export type CartPricingResult =
  | { kind: "ok"; cart: CartPriceResponse }
  | { kind: "invalid"; issues: CartPricingIssue[] }
  | { kind: "error" };

export function buildCartPricingRequest(items: CartItem[], promoCode?: string | null) {
  return {
    ...(promoCode ? { promo_code: promoCode } : {}),
    lines: items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      options: item.selectedOptions.map((option) => ({
        option_value_id: option.valueId,
        count: 1,
      })),
      ...(item.note ? { note: item.note } : {}),
    })),
  };
}

export async function requestCartPricing(
  items: CartItem[],
  signal?: AbortSignal,
  promoCode?: string | null,
): Promise<CartPricingResult> {
  await demoDelay(signal);
  const response = demoServer.priceCart(buildCartPricingRequest(items, promoCode));
  if (response.status === 422) {
    return { kind: "invalid", issues: response.body.error.details.issues };
  }
  return { kind: "ok", cart: response.body };
}

const ISSUE_TEXT: Record<string, [string, string]> = {
  PRODUCT_UNAVAILABLE: ["เมนูนี้ไม่พร้อมจำหน่ายแล้ว กรุณานำออกจากตะกร้า", "This item is no longer available. Please remove it from your cart."],
  OPTION_UNAVAILABLE: ["ตัวเลือกบางรายการไม่พร้อมจำหน่ายแล้ว กรุณาแก้ไขรายการ", "Some options are no longer available. Please edit the item."],
  OPTION_NOT_FOR_PRODUCT: ["ตัวเลือกไม่ตรงกับเมนูนี้ กรุณาแก้ไขรายการ", "An option does not match this item. Please edit the item."],
  OPTION_DUPLICATE: ["เลือกตัวเลือกซ้ำ กรุณาแก้ไขรายการ", "An option was selected twice. Please edit the item."],
  OPTION_COUNT_UNSUPPORTED: ["เลือกตัวเลือกซ้ำ กรุณาแก้ไขรายการ", "An option was selected twice. Please edit the item."],
  OPTION_SELECTION_TOO_FEW: ["ยังเลือกตัวเลือกที่จำเป็นไม่ครบ กรุณาแก้ไขรายการ", "Required options are not all selected. Please edit the item."],
  OPTION_SELECTION_TOO_MANY: ["เลือกตัวเลือกเกินจำนวนที่กำหนด กรุณาแก้ไขรายการ", "Too many options selected. Please edit the item."],
  QUANTITY_INVALID: ["จำนวนไม่ถูกต้อง", "The quantity is not valid."],
  AMOUNT_OUT_OF_RANGE: ["ยอดเงินเกินขอบเขตที่ระบบรองรับ", "The amount is outside the supported range."],
};

export function describeCartIssue(code: string, lang: Language = "th"): string {
  const found = ISSUE_TEXT[code];
  return found
    ? pick(lang, found[0], found[1])
    : pick(lang, "รายการนี้ไม่สามารถสั่งได้ กรุณาแก้ไขหรือนำออก", "This item cannot be ordered. Please edit or remove it.");
}
