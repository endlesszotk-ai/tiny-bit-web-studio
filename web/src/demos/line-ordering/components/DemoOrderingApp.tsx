"use client";

/**
 * Demo controller for the LINE Direct Ordering customer screens.
 *
 * The real app's `components/OrderingApp.tsx` (1,166 lines) wires sign-in,
 * checkout, payment, orders and membership to the real server. This version
 * keeps every customer screen (menu, item options, cart, checkout with address
 * and map pin, delivery fee and the total to confirm, payment and order status,
 * "My orders" and membership), copied from the real controller, and talks to the
 * in-browser demo server through the same client functions. LINE sign-in, the
 * LINE chat message and the policy record on the server are left out. Changes
 * from the real code are marked DEMO CHANGE.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { BottomNav } from "@/demos/line-ordering/components/BottomNav";
import { CartView } from "@/demos/line-ordering/components/CartView";
import { CheckoutView } from "@/demos/line-ordering/components/CheckoutView";
import { PaymentView } from "@/demos/line-ordering/components/PaymentView";
import { FeeRequestStatusView, QuoteReviewView } from "@/demos/line-ordering/components/QuoteReviewViews";
import { MenuStorefront } from "@/demos/line-ordering/components/MenuStorefront";
import { OrdersView } from "@/demos/line-ordering/components/OrdersView";
import { MemberView } from "@/demos/line-ordering/components/MemberView";
import { deepLinkView } from "@/demos/line-ordering/lib/deep-link";
import { ProductDetailView } from "@/demos/line-ordering/components/ProductDetailView";
import { StoreHeader } from "@/demos/line-ordering/components/StoreHeader";
import { SHOP_INFO } from "@/demos/line-ordering/data/sampleShop";
import { loadCart, saveCart } from "@/demos/line-ordering/lib/cart-storage";
import {
  buildCartPricingRequest,
  fetchStorefrontCatalog,
  requestCartPricing,
} from "@/demos/line-ordering/lib/catalog/client";
import {
  applyKeptAddress,
  applySavedDetails,
  deleteSavedAddress,
  detailsToSave,
  fetchSavedCheckoutDetails,
  saveCheckoutDetails,
  updateSavedAddress,
} from "@/demos/line-ordering/lib/customer-checkout-details/client";
import { pickAddress, type SavedAddress } from "@/demos/line-ordering/lib/customer-checkout-details/saved-addresses";
import type { SavedCheckoutDetails } from "@/demos/line-ordering/lib/customer-checkout-details/types";
import {
  cancelFeeRequest,
  createOrder,
  describeOrderError,
  fetchFeeRequest,
  mustRequote,
  newIdempotencyKey,
  requestQuote,
  type CustomerOrderView,
  type FeeRequestView,
  type QuoteResponse,
} from "@/demos/line-ordering/lib/customer-orders/client";
import { describePin } from "@/demos/line-ordering/lib/customer-orders/pin";
import { demoServer, type DemoAvailability } from "@/demos/line-ordering/lib/demo-server/server";
import { canPopTo, isPageView, restorableView } from "@/demos/line-ordering/lib/view-history";
import { calculateTotalQuantity } from "@/demos/line-ordering/lib/format";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";
import { displayName } from "@/demos/line-ordering/lib/i18n/language";
import {
  addOrMergeCartItem,
  cartLineSignature,
  MAX_CART_ITEM_QUANTITY,
  rebuildCartFromOrder,
  removeCartItem,
  updateCartItemQuantity,
} from "@/demos/line-ordering/lib/orderingLogic";
import type {
  AppView,
  CartItem,
  CheckoutFormState,
  Product,
  PromoState,
  SelectedOptionSnapshot,
  ServerCartPricing,
  StorefrontCatalogData,
} from "@/demos/line-ordering/types/ordering";

type CatalogState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; catalog: StorefrontCatalogData };

type KeyedPricing = { key: string; value: ServerCartPricing };
type KeyedPromo = { key: string; value: PromoState };

const INITIAL_CHECKOUT_FORM: CheckoutFormState = {
  fulfillment: "DELIVERY",
  recipientName: "",
  phone: "",
  pinInput: "",
  pin: null,
  address: "",
  handoffMethod: "LEAVE_AT_LOCATION",
  deliveryInstructions: "",
  promoCodeInput: "",
  appliedPromoCode: null,
};

export function DemoOrderingApp() {
  const { tr, lang } = useLanguage();
  const [catalogState, setCatalogState] = useState<CatalogState>({ status: "loading" });
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [availability, setAvailability] = useState<DemoAvailability | null>(null);
  const [pricingResult, setPricingResult] = useState<KeyedPricing | null>(null);
  const [pricingAttempt, setPricingAttempt] = useState(0);
  const [promoResult, setPromoResult] = useState<KeyedPromo | null>(null);
  const [view, setView] = useState<AppView>("store");
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [editingCartItemId, setEditingCartItemId] = useState<string | null>(null);
  // The product detail is a sheet over the page it was opened from (the menu,
  // or the cart when editing a line); `pageView` is the screen behind it.
  const pageView: AppView = view === "product" ? (editingCartItemId ? "cart" : "store") : view;
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  // The cart survives a reload (kept on this device; the demo server re-prices it).
  const [cartRestored, setCartRestored] = useState(false);
  useEffect(() => {
    const saved = loadCart();
    if (saved.length > 0) setCartItems((current) => (current.length === 0 ? saved : current));
    setCartRestored(true);
  }, []);
  useEffect(() => {
    if (cartRestored) saveCart(cartItems);
  }, [cartItems, cartRestored]);
  const undoTimer = useRef<number | null>(null);
  const [removedItem, setRemovedItem] = useState<{ item: CartItem; index: number } | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [checkoutForm, setCheckoutForm] = useState<CheckoutFormState>(
    INITIAL_CHECKOUT_FORM
  );
  // Details saved from an earlier order (F-SAVED): pre-fill the form once after sign-in.
  const savedDetailsRef = useRef<SavedCheckoutDetails | null>(null);
  // Kept delivery addresses (F-ADDR): up to 5, one may be the default.
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [defaultAddressId, setDefaultAddressId] = useState<string | null>(null);
  // DEMO CHANGE: there is no LINE sign-in in the demo; the visitor counts as signed in.
  const signedInForDetails = true;
  useEffect(() => {
    if (!signedInForDetails) return;
    let cancelled = false;
    void fetchSavedCheckoutDetails().then((saved) => {
      if (cancelled || !saved) return;
      savedDetailsRef.current = saved.details;
      setSavedAddresses(saved.addresses);
      setDefaultAddressId(saved.defaultAddressId);
      // The customer's default address first, else the latest details (F-ADDR).
      const first = pickAddress(saved.addresses, saved.defaultAddressId);
      const prefill = saved.defaultAddressId && first ? first : (saved.details ?? first);
      if (prefill) setCheckoutForm((current) => applySavedDetails(current, prefill, describePin));
    });
    return () => {
      cancelled = true;
    };
  }, [signedInForDetails]);
  // Rich Menu buttons open the LIFF with ?view=orders ("ตรวจสอบสถานะการจัดส่ง") or ?view=member: land there once after sign-in.
  const deepLinkHandled = useRef(false);
  useEffect(() => {
    if (!signedInForDetails || deepLinkHandled.current) return;
    deepLinkHandled.current = true;
    const target = deepLinkView(window.location.search);
    if (target) void Promise.resolve().then(() => setView(target));
  }, [signedInForDetails]);
  // A-PDPA: the privacy notice + terms must be accepted once per version before ordering.
  // DEMO CHANGE: the acceptance is kept in this page's memory only (the real app records it on the server).
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [policyChecked, setPolicyChecked] = useState(false);
  // Checkout flow state. Every amount shown comes from the server's quote / fee
  // request / order; the browser only keeps identifiers and the attempt key.
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [feeRequest, setFeeRequest] = useState<FeeRequestView | null>(null);
  const [feeRefreshFailed, setFeeRefreshFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [orderKey, setOrderKey] = useState<string>("");
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [view, activeProductId]);

  // Back button / LINE back / Android swipe-back step through the pages the customer
  // visited instead of leaving the app. The product sheet is not a history entry.
  const replaceHistoryNext = useRef(false);
  const historyHave = useRef({ quote: false, feeRequest: false, order: false, cart: false });
  useEffect(() => {
    historyHave.current = { quote: quote !== null, feeRequest: feeRequest !== null, order: placedOrderId !== null, cart: cartItems.length > 0 };
  }, [quote, feeRequest, placedOrderId, cartItems.length]);
  useEffect(() => {
    const state = window.history.state as { view?: unknown; sheet?: boolean } | null;
    if (view === "product") {
      // The product sheet gets its own entry so "back" closes the sheet first.
      if (!state?.sheet) window.history.pushState({ view: pageView, sheet: true }, "");
      return;
    }
    if (state?.sheet) {
      // The sheet closed from the screen: drop its entry, or reuse it when the next page differs.
      if (state.view === view) window.history.back();
      else window.history.replaceState({ view }, "");
      return;
    }
    if (state?.view === view) return;
    if (replaceHistoryNext.current) {
      // In-app Back with no earlier entry for the parent page: swap this entry, do not add one.
      replaceHistoryNext.current = false;
      window.history.replaceState({ view }, "");
      return;
    }
    if (isPageView(state?.view)) window.history.pushState({ view, prev: state?.view }, "");
    else window.history.replaceState({ ...(state ?? {}), view }, "");
  }, [view, pageView]);
  useEffect(() => {
    function onPopState(event: PopStateEvent) {
      const target: unknown = event.state?.view;
      if (!isPageView(target)) return;
      const next = restorableView(target, historyHave.current);
      if (next !== target) window.history.replaceState({ ...(window.history.state ?? {}), view: next }, "");
      setEditingCartItemId(null);
      setView(next);
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchStorefrontCatalog()
      .then((catalog) => {
        if (!cancelled) setCatalogState({ status: "ready", catalog });
      })
      .catch(() => {
        if (!cancelled) setCatalogState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [catalogAttempt]);

  useEffect(() => {
    // DEMO CHANGE: the real app reads GET /api/storefront/availability.
    const timer = window.setTimeout(() => setAvailability(demoServer.getAvailability()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Cart validation and pricing by the (demo) server, as in the real app. Re-runs
  // whenever the cart changes and each time the customer enters the cart; a
  // result for an older request is ignored because its key differs.
  const pricingPhase = pageView === "cart" || pageView === "checkout" ? "review" : "browse";
  const pricingKey = useMemo(
    () => `${pricingPhase}:${pricingAttempt}:${JSON.stringify(buildCartPricingRequest(cartItems))}`,
    [cartItems, pricingAttempt, pricingPhase],
  );

  useEffect(() => {
    if (cartItems.length === 0) return;
    const controller = new AbortController();
    const itemsAtRequest = cartItems;
    const key = pricingKey;
    const timer = window.setTimeout(() => {
      requestCartPricing(itemsAtRequest, controller.signal)
        .then((result) => {
          let value: ServerCartPricing;
          if (result.kind === "ok") {
            const lineTotalsByItemId: Record<string, number> = {};
            const unitPricesByItemId: Record<string, number> = {};
            itemsAtRequest.forEach((item, index) => {
              const line = result.cart.lines[index];
              if (!line) return;
              lineTotalsByItemId[item.id] = line.line_total_satang;
              unitPricesByItemId[item.id] = line.unit_price_satang;
            });
            value = {
              status: "ok",
              itemSubtotalSatang: result.cart.item_subtotal_satang,
              lineTotalsByItemId,
              unitPricesByItemId,
            };
          } else if (result.kind === "invalid") {
            const issuesByItemId: Record<string, string[]> = {};
            for (const issue of result.issues) {
              const item = itemsAtRequest[issue.line_index];
              if (!item) continue;
              const list = issuesByItemId[item.id] ?? [];
              if (!list.includes(issue.code)) list.push(issue.code);
              issuesByItemId[item.id] = list;
            }
            value = { status: "invalid", issuesByItemId };
          } else {
            value = { status: "error" };
          }
          setPricingResult({ key, value });
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setPricingResult({ key, value: { status: "error" } });
          }
        });
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [cartItems, pricingKey]);

  const serverPricing: ServerCartPricing =
    cartItems.length === 0
      ? { status: "idle" }
      : pricingResult?.key === pricingKey
        ? pricingResult.value
        : { status: "loading" };

  // The previous confirmed prices, shown faded in the cart while a new check runs.
  const stalePricing: ServerCartPricing | null =
    serverPricing.status === "loading" && pricingResult?.value.status === "ok" ? pricingResult.value : null;

  // Promo code (server-validated against the current cart). Re-evaluated
  // whenever the cart or the applied code changes; the discount always comes
  // from the server and applies to the item subtotal only.
  const appliedPromoCode = checkoutForm.appliedPromoCode;
  // Codes are only checked for a signed-in customer, so signing in re-runs the check.
  const promoSignedIn = signedInForDetails;
  const promoKey = appliedPromoCode
    ? `${appliedPromoCode}|${promoSignedIn}|${JSON.stringify(buildCartPricingRequest(cartItems))}`
    : "";
  useEffect(() => {
    if (!appliedPromoCode || cartItems.length === 0) return;
    const controller = new AbortController();
    const key = promoKey;
    const code = appliedPromoCode;
    requestCartPricing(cartItems, controller.signal, code)
      .then((result) => {
        let value: PromoState;
        if (result.kind !== "ok" || !result.cart.promo) {
          value = { status: "error", code };
        } else if (result.cart.promo.status === "VALID") {
          value = { status: "applied", code: result.cart.promo.code ?? code, discountSatang: result.cart.discount_satang };
        } else {
          value = {
            status: "rejected",
            code,
            reason: result.cart.promo.status as Extract<PromoState, { status: "rejected" }>["reason"],
          };
        }
        setPromoResult({ key, value });
      })
      .catch(() => {
        if (!controller.signal.aborted) setPromoResult({ key, value: { status: "error", code } });
      });
    return () => controller.abort();
  }, [appliedPromoCode, cartItems, promoKey]);

  const promo: PromoState = !appliedPromoCode
    ? { status: "none" }
    : promoResult?.key === promoKey
      ? promoResult.value
      : { status: "checking", code: appliedPromoCode };

  // DEMO CHANGE: the sample shop is always open, so the only block is "still checking"
  // (the real app also blocks checkout while the shop is closed or paused).
  const checkoutBlock: {
    title: string;
    detail: string | null;
    onRetry?: () => void;
  } | null = !availability
    ? { title: tr("กำลังตรวจสอบสถานะร้าน…", "Checking the shop status…"), detail: null }
    : null;

  // While the shop prices a delivery fee request, follow its status.
  const feeRequestId = feeRequest?.request_id ?? null;
  const feeRequestOpen = feeRequest?.status === "AWAITING_FEE" || feeRequest?.status === "FEE_OFFERED";
  useEffect(() => {
    if (view !== "fee_request" || !feeRequestId || !feeRequestOpen) return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      fetchFeeRequest(feeRequestId).then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setFeeRequest(result.data);
          setFeeRefreshFailed(false);
        } else {
          setFeeRefreshFailed(true);
        }
      });
    }, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [view, feeRequestId, feeRequestOpen]);

  const catalog = catalogState.status === "ready" ? catalogState.catalog : null;

  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = window.setTimeout(() => setFeedbackMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [feedbackMessage]);

  const activeProduct = useMemo(
    () => catalog?.products.find((p) => p.id === activeProductId) ?? null,
    [activeProductId, catalog],
  );
  const editingCartItem = useMemo(
    () => cartItems.find((item) => item.id === editingCartItemId) ?? null,
    [cartItems, editingCartItemId],
  );
  const totalQuantity = calculateTotalQuantity(cartItems);

  function handleRetryCatalog() {
    setCatalogState({ status: "loading" });
    setCatalogAttempt((n) => n + 1);
  }

  function handleSelectProduct(product: Product) {
    setEditingCartItemId(null);
    setActiveProductId(product.id);
    setView("product");
  }

  function handleEditCartItem(item: CartItem) {
    setEditingCartItemId(item.id);
    setActiveProductId(item.productId);
    setView("product");
  }

  function handleAddOrUpdateCart(params: {
    product: Product;
    selectedOptions: SelectedOptionSnapshot[];
    quantity: number;
    note?: string;
  }) {
    const { product, selectedOptions, quantity, note } = params;
    const lineSignature = cartLineSignature(product.id, selectedOptions, note?.trim() || undefined);
    const existingMatchingItem = cartItems.find(
      (item) =>
        item.id !== editingCartItemId &&
        cartLineSignature(item.productId, item.selectedOptions, item.note) === lineSignature,
    );
    const quantityWouldBeCapped = (existingMatchingItem?.quantity ?? 0) + quantity > MAX_CART_ITEM_QUANTITY;

    setCartItems((prev) => addOrMergeCartItem(prev, { product, selectedOptions, quantity, note, editingCartItemId }));

    if (editingCartItemId) {
      setEditingCartItemId(null);
      setActiveProductId(null);
      setView("cart");
      setFeedbackMessage(
        quantityWouldBeCapped
          ? tr(`อัปเดตแล้ว (สูงสุด ${MAX_CART_ITEM_QUANTITY} แก้วต่อรายการ)`, `Updated (maximum ${MAX_CART_ITEM_QUANTITY} per item)`)
          : tr(`อัปเดต ${product.name} ในตะกร้าแล้ว`, `Updated ${displayName(product.name, product.englishName)} in your cart`),
      );
      return;
    }

    setActiveProductId(null);
    setView("store");
    setFeedbackMessage(
      quantityWouldBeCapped
        ? tr(`เพิ่มแล้ว (สูงสุด ${MAX_CART_ITEM_QUANTITY} แก้วต่อรายการ)`, `Added (maximum ${MAX_CART_ITEM_QUANTITY} per item)`)
        : tr(`เพิ่ม ${product.name} ลงตะกร้าแล้ว`, `Added ${displayName(product.name, product.englishName)} to your cart`),
    );
  }

  function handleUpdateQuantity(itemId: string, nextQuantity: number) {
    setCartItems((prev) => updateCartItemQuantity(prev, itemId, nextQuantity));
  }

  function handleRemoveItem(itemId: string) {
    const index = cartItems.findIndex((item) => item.id === itemId);
    const item = cartItems[index];
    setCartItems((prev) => removeCartItem(prev, itemId));
    if (!item) return;
    if (undoTimer.current !== null) window.clearTimeout(undoTimer.current);
    setRemovedItem({ item, index });
    undoTimer.current = window.setTimeout(() => setRemovedItem(null), 5000);
  }

  function handleUndoRemove() {
    if (!removedItem) return;
    const { item, index } = removedItem;
    setCartItems((prev) => (prev.some((p) => p.id === item.id) ? prev : [...prev.slice(0, index), item, ...prev.slice(index)]));
    if (undoTimer.current !== null) window.clearTimeout(undoTimer.current);
    setRemovedItem(null);
  }

  function handleReorder(order: CustomerOrderView) {
    if (catalogState.status !== "ready") {
      setFeedbackMessage(tr("เมนูยังโหลดไม่เสร็จ ลองอีกครั้งในอึดใจ", "The menu is still loading. Please try again in a moment."));
      return;
    }
    const { items, skipped } = rebuildCartFromOrder(
      cartItems,
      order.lines.map((line) => ({
        productId: line.product_id ?? null,
        quantity: line.quantity,
        note: line.customer_note,
        optionValueIds: line.options.map((o) => o.option_value_id ?? null),
      })),
      catalogState.catalog.products
    );
    if (items === cartItems) {
      setFeedbackMessage(tr("ตอนนี้สั่งรายการเดิมไม่ได้ (เมนูเปลี่ยนหรือหมด)", "These items can't be ordered right now (menu changed or unavailable)."));
      return;
    }
    setCartItems(items);
    setView("cart");
    setFeedbackMessage(
      skipped > 0
        ? tr(`ใส่ตะกร้าแล้ว ข้าม ${skipped} รายการที่สั่งไม่ได้ในตอนนี้`, `Added to your cart. ${skipped} item(s) are no longer available and were skipped.`)
        : tr("ใส่รายการเดิมในตะกร้าแล้ว ตรวจราคาก่อนสั่ง", "Added to your cart. Please check the prices before ordering."),
    );
  }

  function adoptAddressBook(book: { addresses: SavedAddress[]; defaultAddressId: string | null } | null): boolean {
    if (!book) return false;
    setSavedAddresses(book.addresses);
    setDefaultAddressId(book.defaultAddressId);
    return true;
  }

  function backToCheckoutWith(message: string | null) {
    setQuote(null);
    setFeeRequest(null);
    setSubmitError(message);
    setView("checkout");
  }

  async function handleRequestQuote() {
    const pickup = checkoutForm.fulfillment === "PICKUP";
    if (cartItems.length === 0) return;
    if (!pickup && (!checkoutForm.handoffMethod || !checkoutForm.pin)) return;
    if (serverPricing.status !== "ok" || checkoutBlock || promo.status === "checking") return;
    setSubmitting(true);
    setSubmitError(null);
    if (!policyAccepted) {
      // DEMO CHANGE: the real app records the acceptance on the server (acceptPolicy); here it stays in memory.
      if (!policyChecked) {
        setSubmitting(false);
        setSubmitError(tr("บันทึกการรับทราบนโยบายไม่สำเร็จ กรุณาลองใหม่", "Could not record your acceptance. Please try again."));
        return;
      }
      setPolicyAccepted(true);
    }
    const result = await requestQuote(cartItems, {
      // A pickup sends no destination: the server uses the shop's own address and pin.
      fulfillment: pickup ? "PICKUP" : "DELIVERY",
      recipientName: checkoutForm.recipientName,
      phone: checkoutForm.phone,
      addressText: checkoutForm.address,
      lat: checkoutForm.pin?.lat ?? 0,
      lng: checkoutForm.pin?.lng ?? 0,
      handoffMethod: checkoutForm.handoffMethod || "HAND_TO_RECIPIENT",
      deliveryInstructions: checkoutForm.deliveryInstructions,
      promoCode: promo.status === "applied" ? promo.code : null,
    });
    setSubmitting(false);
    if (!result.ok) {
      setSubmitError(describeOrderError(result.error, lang));
      return;
    }
    setOrderKey(newIdempotencyKey());
    if (result.data.kind === "QUOTE") {
      setQuote(result.data);
      setView("quote");
    } else {
      setFeeRequest(result.data.request);
      setFeeRefreshFailed(false);
      setView("fee_request");
    }
  }

  async function placeOrder(
    source: { kind: "quote" | "fee_request"; id: string },
    totalSatang: number,
  ) {
    setSubmitting(true);
    setSubmitError(null);
    const result = await createOrder(source, totalSatang, orderKey);
    setSubmitting(false);
    if (!result.ok) {
      const text = describeOrderError(result.error, lang);
      if (mustRequote(result.error.code)) backToCheckoutWith(text);
      else setSubmitError(text);
      return;
    }
    setPlacedOrderId(result.data.order.order_id);
    // Best effort: remember the details for the next order (F-SAVED).
    const toSave = detailsToSave(checkoutForm, savedDetailsRef.current);
    savedDetailsRef.current = toSave;
    void saveCheckoutDetails(toSave, checkoutForm.fulfillment === "DELIVERY").then(() =>
      fetchSavedCheckoutDetails().then((saved) => {
        if (!saved) return;
        setSavedAddresses(saved.addresses);
        setDefaultAddressId(saved.defaultAddressId);
      }),
    );
    // DEMO CHANGE: the real app also posts the order into the shop's LINE chat here (LIFF); the demo has no LINE.
    setCartItems([]);
    setQuote(null);
    setFeeRequest(null);
    setCheckoutForm((prev) => ({ ...prev, promoCodeInput: "", appliedPromoCode: null }));
    setView("payment");
  }

  function handleConfirmQuote() {
    if (quote) void placeOrder({ kind: "quote", id: quote.quote_id }, quote.total_satang);
  }

  function handleConfirmFeeRequest() {
    // In the demo no shop staff set a fee, so a fee request never reaches this (kept as the real code).
    if (feeRequest && feeRequest.total_satang !== null) {
      void placeOrder({ kind: "fee_request", id: feeRequest.request_id }, feeRequest.total_satang);
    }
  }

  async function handleCancelFeeRequest() {
    if (!feeRequest) return;
    setSubmitting(true);
    setSubmitError(null);
    const result = await cancelFeeRequest(feeRequest.request_id);
    setSubmitting(false);
    if (!result.ok && result.error.code !== "INVALID_STATE") {
      setSubmitError(describeOrderError(result.error, lang));
      return;
    }
    backToCheckoutWith(null);
  }

  function getHeaderTitle(): string {
    switch (pageView) {
      case "product":
      case "store":
        return SHOP_INFO.name;
      case "cart":
        return tr("ตะกร้าสินค้า", "Cart");
      case "checkout":
        return tr("ข้อมูลจัดส่งและสรุปยอด", "Delivery details and summary");
      case "quote":
        return tr("ตรวจสอบยอดก่อนสั่งซื้อ", "Review before ordering");
      case "fee_request":
        return tr("ค่าจัดส่งจากร้าน", "Delivery fee from the shop");
      case "payment":
        return tr("ชำระเงินและสถานะคำสั่งซื้อ", "Payment and order status");
      case "orders":
        return tr("คำสั่งซื้อของฉัน", "My orders");
      case "member":
        return tr("สมาชิกและแต้มสะสม", "Membership and points");
    }
  }

  /** In-app Back: pop the browser history when the parent page is the previous entry, else swap this entry. */
  function goToParent(parent: AppView) {
    if (canPopTo(window.history.state, parent)) {
      window.history.back();
      return;
    }
    replaceHistoryNext.current = true;
    setView(parent);
  }

  function handleBackNavigation() {
    if (view === "product") {
      if (editingCartItemId) {
        setEditingCartItemId(null);
        setView("cart");
      } else {
        setView("store");
      }
      return;
    }
    if (view === "cart") {
      goToParent("store");
      return;
    }
    if (view === "checkout") {
      goToParent("cart");
      return;
    }
    if (view === "quote" || view === "fee_request") {
      // An open fee request stays with the shop; the same checkout reuses it.
      setQuote(null);
      setFeeRequest(null);
      setSubmitError(null);
      goToParent("checkout");
      return;
    }
    if (view === "payment") {
      goToParent("orders");
      return;
    }
    if (view === "orders" || view === "member") {
      goToParent("store");
    }
  }

  /** A redeemed coupon is a private promo code: put it in the checkout and go there (or to the menu if the cart is empty). */
  function useCoupon(code: string) {
    setCheckoutForm((prev) => ({ ...prev, promoCodeInput: code, appliedPromoCode: code }));
    setView(cartItems.length > 0 ? "checkout" : "store");
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <StoreHeader
        currentView={pageView}
        pageTitle={getHeaderTitle()}
        cartItemCount={totalQuantity}
        onBack={handleBackNavigation}
        onOpenCart={() => setView("cart")}
        onGoStore={() => setView("store")}
        onOpenOrders={() => setView("orders")}
        onOpenMember={() => setView("member")}
      />

      {feedbackMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-40 w-max max-w-[calc(100vw-2rem)] text-center px-4 py-2.5 rounded-xl bg-foreground text-white text-sm font-medium shadow-md"
        >
          {feedbackMessage}
        </div>
      ) : null}

      {removedItem && pageView === "cart" ? (
        <div className="fixed inset-x-4 bottom-20 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-foreground px-4 py-2 text-sm text-white shadow-lg animate-sheet-up md:bottom-6">
          <span role="status" className="min-w-0 truncate">
            {tr(`ลบ ${removedItem.item.productName} แล้ว`, `Removed ${displayName(removedItem.item.productName, removedItem.item.productNameEn)}`)}
          </span>
          <button type="button" onClick={handleUndoRemove} className="min-h-[44px] shrink-0 px-2 font-semibold underline cursor-pointer">
            {tr("เลิกทำ", "Undo")}
          </button>
        </div>
      ) : null}

      <main className={`flex-1 flex flex-col ${pageView === "store" || pageView === "orders" || pageView === "member" ? "pb-16 md:pb-0" : ""}`}>
        {pageView === "store" && catalogState.status === "loading" ? (
          <div role="status" aria-live="polite" className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-16 text-center text-sm text-muted-foreground">
            <span className="sr-only">{tr("กำลังโหลดเมนู…", "Loading the menu…")}</span>
            <div aria-hidden="true" className="grid grid-cols-1 gap-3 text-left sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex animate-pulse overflow-hidden rounded-2xl border border-border-subtle bg-white sm:flex-col">
                  <div className="h-32 w-28 shrink-0 bg-divider sm:h-40 sm:w-full" />
                  <div className="flex-1 space-y-2.5 p-3.5">
                    <div className="h-4 w-2/3 rounded bg-divider" />
                    <div className="h-3 w-full rounded bg-surface-muted" />
                    <div className="h-3 w-1/2 rounded bg-surface-muted" />
                    <div className="h-6 w-16 rounded bg-divider" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {pageView === "store" && catalogState.status === "error" ? (
          <div className="max-w-md mx-auto w-full px-4 sm:px-6 py-16 text-center">
            <p role="alert" className="text-sm sm:text-base text-danger-strong mb-4">
              {tr("ไม่สามารถโหลดเมนูได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง", "The menu cannot be loaded right now. Please try again.")}
            </p>
            <button
              type="button"
              onClick={handleRetryCatalog}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand"
            >
              {tr("ลองโหลดเมนูอีกครั้ง", "Reload the menu")}
            </button>
          </div>
        ) : null}

        {pageView === "store" && catalog && catalog.products.length > 0 ? (
          <MenuStorefront
            shop={catalog.shop}
            categories={catalog.categories}
            products={catalog.products}
            availabilityStatus={availability?.status ?? null}
            todayHours={availability?.today_hours ?? null}
            banner={null}
            onSelectProduct={handleSelectProduct}
            onQuickAdd={(product) => handleAddOrUpdateCart({ product, selectedOptions: [], quantity: 1 })}
          />
        ) : null}

        {view === "product" && activeProduct ? (
          <ProductDetailView
            key={editingCartItem ? editingCartItem.id : activeProduct.id}
            product={activeProduct}
            initialSelectedOptions={editingCartItem?.selectedOptions}
            initialQuantity={editingCartItem?.quantity ?? 1}
            initialNote={editingCartItem?.note ?? ""}
            isEditing={Boolean(editingCartItem)}
            onAddToCart={handleAddOrUpdateCart}
            onCancel={handleBackNavigation}
          />
        ) : null}

        {pageView === "cart" ? (
          <CartView
            items={cartItems}
            pricing={serverPricing}
            stalePricing={stalePricing}
            onRetryPricing={() => setPricingAttempt((n) => n + 1)}
            checkoutBlock={checkoutBlock}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveItem}
            onEditItem={handleEditCartItem}
            onContinueShopping={() => setView("store")}
            onProceedToCheckout={() => setView("checkout")}
          />
        ) : null}

        {view === "checkout" ? (
          cartItems.length > 0 &&
          serverPricing.status === "ok" &&
          checkoutBlock === null ? (
            <CheckoutView
              items={cartItems}
              itemSubtotalSatang={serverPricing.itemSubtotalSatang}
              lineTotalsByItemId={serverPricing.lineTotalsByItemId}
              formState={checkoutForm}
              onChangeForm={setCheckoutForm}
              savedAddresses={savedAddresses}
              defaultAddressId={defaultAddressId}
              onUseSavedAddress={(address) => setCheckoutForm((current) => applyKeptAddress(current, address, describePin))}
              onSetDefaultAddress={async (id, makeDefault) => adoptAddressBook(await updateSavedAddress(id, { is_default: makeDefault }))}
              onRenameAddress={async (id, label) => adoptAddressBook(await updateSavedAddress(id, { label }))}
              onDeleteAddress={async (id) => adoptAddressBook(await deleteSavedAddress(id))}
              promo={promo}
              onBackToCart={() => setView("cart")}
              onSubmitOrder={() => void handleRequestQuote()}
              submitting={submitting}
              submitError={submitError}
              policyAccepted={policyAccepted}
              policyChecked={policyChecked}
              onPolicyCheckedChange={setPolicyChecked}
              shopLocation={availability?.shop_location ?? null}
            />
          ) : (
            <CartView
              items={cartItems}
              pricing={serverPricing}
              onRetryPricing={() => setPricingAttempt((n) => n + 1)}
              checkoutBlock={checkoutBlock}
              onUpdateQuantity={handleUpdateQuantity}
              onRemoveItem={handleRemoveItem}
              onEditItem={handleEditCartItem}
              onContinueShopping={() => setView("store")}
              onProceedToCheckout={() => setView("checkout")}
            />
          )
        ) : null}

        {view === "quote" && quote ? (
          <QuoteReviewView
            quote={quote}
            submitting={submitting}
            error={submitError}
            onConfirm={handleConfirmQuote}
            onEdit={() => backToCheckoutWith(null)}
            onRequote={() => void handleRequestQuote()}
          />
        ) : null}

        {view === "fee_request" && feeRequest ? (
          <FeeRequestStatusView
            request={feeRequest}
            refreshFailed={feeRefreshFailed}
            submitting={submitting}
            error={submitError}
            onConfirm={handleConfirmFeeRequest}
            onCancel={() => void handleCancelFeeRequest()}
            onEdit={() => backToCheckoutWith(null)}
          />
        ) : null}

        {view === "payment" && placedOrderId ? (
          <PaymentView orderId={placedOrderId} onReorder={handleReorder} onReturnToStore={() => setView("store")} onOpenMember={() => setView("member")} />
        ) : null}

        {view === "member" ? (
          // DEMO CHANGE: no LINE sign-in; the visitor counts as signed in.
          <MemberView signedIn={signedInForDetails} onUseCoupon={useCoupon} />
        ) : null}

        {view === "orders" ? (
          <OrdersView
            signedIn={signedInForDetails}
            onOpenOrder={(id) => {
              setPlacedOrderId(id);
              setView("payment");
            }}
            onReturnToStore={() => setView("store")}
          />
        ) : null}
      </main>

      {/* Mobile bottom navigation; the cart page keeps its own checkout bar. */}
      {pageView === "store" || pageView === "orders" || pageView === "member" ? (
        <BottomNav
          currentView={pageView}
          cartItemCount={totalQuantity}
          onGoStore={() => setView("store")}
          onOpenCart={() => setView("cart")}
          onOpenOrders={() => setView("orders")}
          onOpenMember={() => setView("member")}
        />
      ) : null}

      {/* Shop address and phone only on the browsing pages; the order pages stay uncluttered. */}
      {pageView === "store" || pageView === "orders" || pageView === "member" ? (
        // DEMO CHANGE: the real footer shows the shop's address, phone, LINE OA link and the privacy
        // and terms pages; the sample shop has none of these, so the line says it is sample data.
        <footer className="border-t border-border-subtle bg-linen/60 mt-auto">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm text-muted-foreground">
            <p>
              {SHOP_INFO.name} ({SHOP_INFO.thaiName}) ·{" "}
              {tr("ร้านตัวอย่างสำหรับเดโม่ เมนูและราคาเป็นข้อมูลจำลอง รูปเครื่องดื่มส่วนใหญ่ถ่ายจากร้าน Kradok Matcha", "A sample shop for this demo. The menu and prices are sample data. Most drink photos are from the Kradok Matcha shop.")}
            </p>
            <p>
              {tr("ชำระเงินให้ร้านโดยตรงผ่าน PromptPay · ร้านยืนยันเมื่อเงินเข้าแล้ว", "Pay the shop directly by PromptPay · the shop confirms once the money arrives")}
            </p>
          </div>
        </footer>
      ) : null}
    </div>
  );
}
