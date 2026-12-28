import { pick, type Language } from "../i18n/language.ts";
import type { ShopInfo } from "../../types/ordering.ts";

import type { PublicBanner } from "./types.ts";

/** Built-in main description, shown until the shop writes its own. */
export const DEFAULT_BANNER_DESCRIPTION = {
  th: "สั่งเครื่องดื่มมัทฉะและชาเขียวผ่านหน้าจอสำหรับลูกค้าใน LINE เลือกปรับระดับความหวาน ประเภทนม และท็อปปิ้งตามความต้องการ",
  en: "Order matcha and green tea drinks right here in LINE. Choose your sweetness, milk and toppings.",
} as const;

export type ResolvedBanner = { subtitle: string; description: string; info: string; imageUrl: string };

/**
 * One text: the shop's own Thai text replaces the default pair. A shop Thai text
 * with no English version shows in Thai for English readers (never the old
 * default English, which would describe something else).
 */
function pair(customTh: string | null | undefined, customEn: string | null | undefined, defTh: string, defEn: string) {
  const th = customTh ?? defTh;
  const en = customEn ?? (customTh ? "" : defEn);
  return { th, en };
}

/** Merges the shop's saved banner over the built-in defaults for one language. */
export function resolveBanner(shop: ShopInfo, banner: PublicBanner | null | undefined, lang: Language): ResolvedBanner {
  const subtitle = pair(banner?.subtitle, banner?.subtitle_en, shop.subtitle, shop.subtitle);
  const description = pair(banner?.description, banner?.description_en, DEFAULT_BANNER_DESCRIPTION.th, DEFAULT_BANNER_DESCRIPTION.en);
  const info = pair(banner?.info, banner?.info_en, shop.prepTimeText, shop.prepTimeTextEn ?? shop.prepTimeText);
  return {
    subtitle: pick(lang, subtitle.th, subtitle.en),
    description: pick(lang, description.th, description.en),
    info: pick(lang, info.th, info.en),
    imageUrl: banner?.image_url || shop.heroImageUrl,
  };
}
