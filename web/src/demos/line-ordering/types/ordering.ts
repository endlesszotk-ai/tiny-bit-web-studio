export type HandoffMethod = "HAND_TO_RECIPIENT" | "LEAVE_AT_LOCATION";

export type AppView =
  | "store"
  | "product"
  | "cart"
  | "checkout"
  | "quote"
  | "fee_request"
  | "payment"
  | "orders"
  | "member";

export interface Category {
  id: string;
  name: string;
  nameEn?: string | null;
  description: string;
  isVisible?: boolean;
}

export interface ShopInfo {
  name: string;
  englishName: string;
  thaiName: string;
  subtitle: string;
  branch: string;
  address: string;
  phone: string;
  lineOaUrl: string;
  openHours: string;
  prepTimeText: string;
  prepTimeTextEn?: string;
  freeDeliveryThresholdKm: number;
  heroImageUrl: string;
  isMockData: boolean;
}

export interface StorefrontCatalogData {
  shop: ShopInfo;
  categories: Category[];
  products: Product[];
}

export interface OptionValue {
  id: string;
  label: string;
  labelEn?: string | null;
  description?: string;
  priceDeltaSatang: number;
  isAvailable?: boolean;
  isVisible?: boolean;
}

export interface OptionGroup {
  id: string;
  name: string;
  nameEn?: string | null;
  description?: string;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  values: OptionValue[];
  isAvailable?: boolean;
  isVisible?: boolean;
}

export interface Product {
  id: string;
  categoryId: string;
  name: string;
  englishName: string;
  description: string;
  priceSatang: number;
  imageUrl: string;
  fallbackGradient: string;
  highlightNote?: string;
  isAvailable: boolean;
  isVisible?: boolean;
  optionGroups: OptionGroup[];
}

export interface SelectedOptionSnapshot {
  groupId: string;
  groupName: string;
  groupNameEn?: string | null;
  valueId: string;
  label: string;
  labelEn?: string | null;
  priceDeltaSatang: number;
}

export interface CartItem {
  id: string;
  productId: string;
  productName: string;
  productNameEn?: string | null;
  productImageUrl: string;
  fallbackGradient: string;
  basePriceSatang: number;
  selectedOptions: SelectedOptionSnapshot[];
  quantity: number;
  /** Optional note for the shop on this line (at most 140 characters); never affects the price. */
  note?: string;
  unitTotalSatang: number;
  lineTotalSatang: number;
}

export interface CheckoutFormState {
  /** DELIVERY (default) or PICKUP at the shop (F-PICK): no address, pin, handoff or delivery fee. */
  fulfillment: "DELIVERY" | "PICKUP";
  recipientName: string;
  phone: string;
  /** Text the customer typed/pasted for the map pin (coordinates or a Google Maps link). */
  pinInput: string;
  /** The pin parsed from `pinInput` or the device location; the server validates it. */
  pin: { lat: number; lng: number } | null;
  address: string;
  handoffMethod: HandoffMethod | "";
  deliveryInstructions: string;
  promoCodeInput: string;
  appliedPromoCode: string | null;
}

/**
 * Server-validated cart pricing as shown in the cart and checkout. Amounts come
 * from POST /api/cart/price; the browser never computes authoritative totals.
 */
export type ServerCartPricing =
  | { status: "idle" }
  | { status: "loading" }
  | {
      status: "ok";
      itemSubtotalSatang: number;
      lineTotalsByItemId: Record<string, number>;
      unitPricesByItemId: Record<string, number>;
    }
  | { status: "invalid"; /** Issue codes per cart item; screens translate them at render. */ issuesByItemId: Record<string, string[]> }
  | { status: "error" };

/** Promo code state at checkout. The discount comes only from the server. */
export type PromoState =
  | { status: "none" }
  | { status: "checking"; code: string }
  | { status: "applied"; code: string; discountSatang: number }
  | {
      status: "rejected";
      code: string;
      reason: "NOT_FOUND" | "INACTIVE" | "NOT_STARTED" | "EXPIRED" | "LIMIT_REACHED" | "UNAVAILABLE" | "RATE_LIMITED";
    }
  | { status: "error"; code: string };
