"use client";

import React, { useEffect, useRef, useState } from "react";
import { CustomerSheet } from "@/demos/line-ordering/components/CustomerSheet";
import { PaymentSteps } from "@/demos/line-ordering/components/PaymentSteps";
import { SavedAddressPicker } from "@/demos/line-ordering/components/SavedAddressPicker";
import type { SavedAddress } from "@/demos/line-ordering/lib/customer-checkout-details/saved-addresses";
import { AlertCircleIcon, CheckIcon, MapPinIcon } from "@/demos/line-ordering/components/Icons";
// DEMO CHANGE: the sample shop instead of the real shop's data/mockStoreData.
import { SHOP_INFO } from "@/demos/line-ordering/data/sampleShop";
import { SAMPLE_CURRENT_LOCATION } from "@/demos/line-ordering/data/sampleMap";
import dynamic from "next/dynamic";
import { demoDelay, demoServer } from "@/demos/line-ordering/lib/demo-server/server";
import { fetchDeliveryEstimate, type DeliveryEstimate } from "@/demos/line-ordering/lib/customer-orders/client";
import { describePin, parsePin } from "@/demos/line-ordering/lib/customer-orders/pin";
import { calculateTotalQuantity, formatBaht } from "@/demos/line-ordering/lib/format";
import { useLanguage } from "@/demos/line-ordering/lib/i18n/LanguageProvider";
import { displayName } from "@/demos/line-ordering/lib/i18n/language";
import type {
  CartItem,
  CheckoutFormState,
  HandoffMethod,
  PromoState,
} from "@/demos/line-ordering/types/ordering";

/** DEMO CHANGE: new text for a pin outside the drawn sample map. */
const DEMO_OUTSIDE_MAP_TEXT: [string, string] = [
  "เดโม่ส่งได้เฉพาะจุดบนแผนที่ตัวอย่าง กรุณาเลื่อนแผนที่หรือใช้ปุ่มตำแหน่งปัจจุบัน",
  "The demo delivers only to spots on its sample map. Please move the map or use the current-location button.",
];

const SHORT_MAPS_LINK = /^https:\/\/(?:maps\.app\.goo\.gl\/|goo\.gl\/maps\/)\S+$/i;

const PROMO_REJECTION_TEXT: Record<Extract<PromoState, { status: "rejected" }>["reason"], [string, string]> = {
  NOT_FOUND: ["ไม่พบโค้ดส่วนลดนี้", "This discount code was not found"],
  INACTIVE: ["โค้ดส่วนลดนี้ปิดใช้งานแล้ว", "This discount code is no longer active"],
  NOT_STARTED: ["โค้ดส่วนลดนี้ยังไม่เริ่มใช้งาน", "This discount code is not active yet"],
  EXPIRED: ["โค้ดส่วนลดนี้หมดอายุแล้ว", "This discount code has expired"],
  LIMIT_REACHED: ["โค้ดส่วนลดนี้ใช้ครบสิทธิ์แล้ว", "This discount code has reached its usage limit"],
  UNAVAILABLE: ["ตรวจสอบโค้ดส่วนลดไม่ได้ในขณะนี้ กรุณาลองใหม่", "The discount code cannot be checked right now. Please try again."],
  RATE_LIMITED: ["ลองใส่โค้ดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่", "Too many attempts. Please wait a moment and try again."],
};

interface CheckoutViewProps {
  items: CartItem[];
  /** Server-validated item subtotal from POST /api/cart/price. */
  itemSubtotalSatang: number;
  /** Server-validated line totals keyed by cart item id. */
  lineTotalsByItemId: Record<string, number>;
  formState: CheckoutFormState;
  onChangeForm: (next: CheckoutFormState) => void;
  /** Kept delivery addresses (F-ADDR); empty = the picker is hidden. */
  savedAddresses?: SavedAddress[];
  defaultAddressId?: string | null;
  onUseSavedAddress?: (address: SavedAddress) => void;
  onSetDefaultAddress?: (id: string, makeDefault: boolean) => Promise<boolean>;
  onRenameAddress?: (id: string, label: string | null) => Promise<boolean>;
  onDeleteAddress?: (id: string) => Promise<boolean>;
  /** Server-validated promo state (discount applies to the item subtotal only). */
  promo: PromoState;
  onBackToCart: () => void;
  /** Asks the server for the delivery fee and total (nothing is ordered yet). */
  onSubmitOrder: () => void;
  submitting: boolean;
  /** Customer-facing message for the last failed attempt. */
  submitError: string | null;
  /** A-PDPA: the customer already accepted the current privacy notice and terms (no tick needed). */
  policyAccepted: boolean;
  policyChecked: boolean;
  onPolicyCheckedChange: (checked: boolean) => void;
  /** Shop pin from the public availability call; the map opens here when the customer has no pin yet. */
  shopLocation?: { lat: number; lng: number } | null;
}

interface FormErrors {
  recipientName?: string;
  phone?: string;
  address?: string;
  pin?: string;
  handoffMethod?: string;
  policy?: string;
}

// DEMO CHANGE: the drawn sample map instead of the real Leaflet + OpenStreetMap PinMap.
const PinMap = dynamic(() => import("@/demos/line-ordering/components/DemoPinMap"), {
  ssr: false,
  loading: () => <div className="h-64 w-full animate-pulse rounded-xl bg-surface-muted" />,
});

export function CheckoutView({
  items,
  itemSubtotalSatang,
  lineTotalsByItemId,
  formState,
  onChangeForm,
  savedAddresses = [],
  defaultAddressId = null,
  onUseSavedAddress,
  onSetDefaultAddress,
  onRenameAddress,
  onDeleteAddress,
  promo,
  onBackToCart,
  onSubmitOrder,
  submitting,
  submitError,
  policyAccepted,
  policyChecked,
  onPolicyCheckedChange,
  shopLocation,
}: CheckoutViewProps) {
  const { tr } = useLanguage();
  const [errors, setErrors] = useState<FormErrors>({});
  const [promoError, setPromoError] = useState<string | null>(null);

  const nameRef = useRef<HTMLInputElement | null>(null);
  const phoneRef = useRef<HTMLInputElement | null>(null);
  const addressRef = useRef<HTMLTextAreaElement | null>(null);
  const handoffRef = useRef<HTMLElement | null>(null);
  const policyRef = useRef<HTMLDivElement | null>(null);
  const policyRefMobile = useRef<HTMLDivElement | null>(null);
  const pinRef = useRef<HTMLButtonElement | null>(null);
  const [pinSheetOpen, setPinSheetOpen] = useState(false);
  // The paste box (link / coordinates / Plus Code) stays folded away: most customers just move the map.
  const [pasteOpen, setPasteOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [pinNote, setPinNote] = useState<string | null>(null);

  const isPickup = formState.fulfillment === "PICKUP";
  const totalQty = calculateTotalQuantity(items);
  const discountSatang = promo.status === "applied" ? promo.discountSatang : 0;

  const latestForm = useRef(formState);
  useEffect(() => {
    latestForm.current = formState;
  });

  // The pin pre-fills the address (PR 4): only while the address is empty or still the text
  // we filled in ourselves, so the customer's own typing is never overwritten.
  const autoAddress = useRef<string | null>(null);
  const [addressNote, setAddressNote] = useState<string | null>(null);
  const pinLat = formState.pin?.lat;
  const pinLng = formState.pin?.lng;

  // Delivery-fee ESTIMATE (read-only; the quote on the next step is the binding price). Asked once
  // the pin has settled and the pin sheet is closed, so dragging the map does not call providers.
  const [estimate, setEstimate] = useState<
    { status: "idle" } | { status: "loading" } | { status: "ok"; value: DeliveryEstimate } | { status: "none" }
  >({ status: "idle" });
  useEffect(() => {
    if (isPickup || pinLat === undefined || pinLng === undefined || pinSheetOpen) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setEstimate({ status: "loading" });
      const result = await fetchDeliveryEstimate({ lat: pinLat, lng: pinLng }, "");
      if (cancelled) return;
      setEstimate(result.ok ? { status: "ok", value: result.data } : { status: "none" });
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pinLat, pinLng, isPickup, pinSheetOpen]);
  useEffect(() => {
    if (isPickup || pinLat === undefined || pinLng === undefined) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const typed = latestForm.current.address.trim();
      if (typed && typed !== autoAddress.current) return;
      try {
        // DEMO CHANGE: the in-browser demo server makes up a sample address for the pin, instead of
        // POST /api/me/reverse-geocode (OpenStreetMap Nominatim) in the real app.
        await demoDelay();
        if (cancelled) return;
        const address = (demoServer.reverseGeocode({ lat: pinLat, lng: pinLng }) ?? "").trim();
        const now = latestForm.current;
        // Drop the answer if the pin moved or the customer typed their own address meanwhile.
        if (!address || now.pin?.lat !== pinLat || now.pin?.lng !== pinLng) return;
        if (now.address.trim() && now.address.trim() !== autoAddress.current) return;
        autoAddress.current = address;
        onChangeForm({ ...now, address });
        // DEMO CHANGE: no OpenStreetMap credit (no map data is used); says the address is a sample.
        setAddressNote(tr("เติมที่อยู่จากหมุดให้แล้ว (เป็นที่อยู่จำลองของเดโม่) กรุณาตรวจและแก้ไขให้ถูกต้อง เพิ่มเลขที่/ชั้น/ห้อง", "Address filled in from your pin (a sample address for the demo). Please check it and add the house number, floor or room."));
        setErrors((prev) => ({ ...prev, address: undefined }));
      } catch {
        // Best effort: the customer types the address.
      }
    }, 700);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinLat, pinLng, isPickup]);

  // Explicit button: replaces the address with the one found for the pin (the automatic fill
  // above never overwrites the customer's own typing).
  const [fillingAddress, setFillingAddress] = useState(false);
  async function fillAddressFromPin() {
    const pin = latestForm.current.pin;
    if (!pin) return;
    setFillingAddress(true);
    try {
      // DEMO CHANGE: the demo server's sample address instead of POST /api/me/reverse-geocode.
      await demoDelay();
      const address = (demoServer.reverseGeocode(pin) ?? "").trim();
      const now = latestForm.current;
      if (address && now.pin?.lat === pin.lat && now.pin?.lng === pin.lng) {
        autoAddress.current = address;
        onChangeForm({ ...now, address });
        setAddressNote(tr("ใช้ที่อยู่จากหมุดแล้ว กรุณาตรวจและเพิ่มเลขที่/ชั้น/ห้อง", "Address taken from your pin. Please check it and add the house number, floor or room."));
        setErrors((prev) => ({ ...prev, address: undefined }));
      } else {
        setAddressNote(tr("หาที่อยู่จากหมุดนี้ไม่ได้ กรุณาพิมพ์ที่อยู่เอง", "No address was found for this pin. Please type the address yourself."));
      }
    } catch {
      setAddressNote(tr("หาที่อยู่จากหมุดไม่ได้ในขณะนี้ กรุณาพิมพ์ที่อยู่เอง", "The address could not be looked up right now. Please type it yourself."));
    } finally {
      setFillingAddress(false);
    }
  }

  function handlePinInput(text: string) {
    setPinNote(null);
    const parsed = parsePin(text);
    // DEMO CHANGE: the demo can only deliver on its drawn map, so a pin outside it is not used.
    const pin = parsed && demoServer.isInDeliveryArea(parsed) ? parsed : null;
    if (parsed && !pin) setPinNote(tr(DEMO_OUTSIDE_MAP_TEXT[0], DEMO_OUTSIDE_MAP_TEXT[1]));
    onChangeForm({ ...formState, pinInput: text, pin });
    if (errors.pin) setErrors((prev) => ({ ...prev, pin: undefined }));
    if (!pin && SHORT_MAPS_LINK.test(text.trim())) void resolveShortLink(text);
  }

  /** Short Google Maps links carry no coordinates; the server reads them (A-UX). */
  async function resolveShortLink(text: string) {
    // DEMO CHANGE: the real app asks its server (POST /api/me/map-link), which opens the short link.
    // The demo makes no network calls, so it gives the real "could not read" answer.
    setPinNote(tr("กำลังอ่านลิงก์แผนที่…", "Reading the map link…"));
    await demoDelay();
    if (latestForm.current.pinInput !== text) return;
    setPinNote(tr("อ่านลิงก์ย่อนี้ไม่ได้ กรุณาเปิดลิงก์แล้วคัดลอกลิงก์เต็มหรือพิกัด หรือใช้ตำแหน่งปัจจุบัน", "This short link could not be read. Please open it and copy the full link or the coordinates, or use your current location."));
  }

  function handleUseMyLocation() {
    // DEMO CHANGE: the real app asks the phone for its location (navigator.geolocation). The demo
    // does not read the visitor's location: it puts the pin on a sample spot on the drawn map.
    setLocating(true);
    setPinNote(null);
    void demoDelay(undefined, 600).then(() => {
      const pin = { ...SAMPLE_CURRENT_LOCATION };
      setLocating(false);
      // Read the latest form: the answer can arrive seconds after the tap.
      onChangeForm({ ...latestForm.current, pin, pinInput: describePin(pin) });
      setErrors((prev) => ({ ...prev, pin: undefined }));
      setPinNote(tr("เดโม่: ใช้ตำแหน่งตัวอย่างบนแผนที่ ไม่ได้อ่านตำแหน่งจริงของเครื่อง", "Demo: a sample spot on the map is used; your device's location is not read."));
    });
  }

  function handleApplyPromo() {
    const code = formState.promoCodeInput.trim().toUpperCase();
    if (!code) {
      setPromoError(tr("กรุณากรอกรหัสส่วนลด", "Please enter a discount code"));
      return;
    }
    setPromoError(null);
    // The server validates the code; see the promo state passed back in.
    onChangeForm({ ...formState, promoCodeInput: code, appliedPromoCode: code });
  }

  function handleRemovePromo() {
    setPromoError(null);
    onChangeForm({
      ...formState,
      promoCodeInput: "",
      appliedPromoCode: null,
    });
  }

  function validateForm(): FormErrors {
    const nextErrors: FormErrors = {};
    if (!formState.recipientName.trim()) {
      nextErrors.recipientName = tr("กรุณากรอกชื่อผู้รับสินค้า", "Please enter the recipient’s name");
    }
    const normalizedPhone = formState.phone.replace(/[\s-]/g, "");
    if (!normalizedPhone) {
      nextErrors.phone = tr("กรุณากรอกเบอร์โทรศัพท์ติดต่อ", "Please enter a contact phone number");
    } else if (!/^0\d{8,9}$/.test(normalizedPhone)) {
      nextErrors.phone = tr(
        "กรุณากรอกเบอร์โทรศัพท์ไทย 9–10 หลักให้ถูกต้อง (เช่น 0812345678)",
        "Please enter a valid Thai phone number of 9–10 digits (e.g. 0812345678)",
      );
    }
    if (!policyAccepted && !policyChecked) {
      nextErrors.policy = tr("กรุณาติ๊กรับทราบนโยบายความเป็นส่วนตัวและเงื่อนไขก่อนสั่ง", "Please tick to accept the privacy notice and terms before ordering");
    }
    if (isPickup) return nextErrors;
    if (!formState.address.trim()) {
      nextErrors.address = tr("กรุณากรอกที่อยู่สำหรับจัดส่ง", "Please enter the delivery address");
    }
    if (!formState.pin) {
      const parsedPin = parsePin(formState.pinInput);
      nextErrors.pin = parsedPin && !demoServer.isInDeliveryArea(parsedPin)
        ? tr(DEMO_OUTSIDE_MAP_TEXT[0], DEMO_OUTSIDE_MAP_TEXT[1]) // DEMO CHANGE: see handlePinInput
        : formState.pinInput.trim()
        ? tr("อ่านพิกัดจากข้อความนี้ไม่ได้ กรุณาวางพิกัด (เช่น 13.7563, 100.5018), Plus Code หรือลิงก์ Google Maps แบบเต็ม", "Cannot read coordinates from this text. Please paste coordinates (e.g. 13.7563, 100.5018), a Plus Code or a full Google Maps link.")
        : tr("กรุณาปักหมุดจุดส่ง", "Please set the delivery pin");
    }
    if (!formState.handoffMethod) {
      nextErrors.handoffMethod = tr("กรุณาเลือกรูปแบบการส่งมอบสินค้า", "Please choose how the order is handed over");
    }
    return nextErrors;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors = validateForm();
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.recipientName && nameRef.current) {
        nameRef.current.focus();
      } else if (nextErrors.phone && phoneRef.current) {
        phoneRef.current.focus();
      } else if (nextErrors.address && addressRef.current) {
        addressRef.current.focus();
      } else if (nextErrors.pin && pinRef.current) {
        pinRef.current.focus();
      } else if (nextErrors.handoffMethod && handoffRef.current) {
        handoffRef.current.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      } else if (nextErrors.policy) {
        // The tick box sits by the bottom button (phone) or in the summary (desktop): focus the visible one.
        const box = [policyRefMobile.current, policyRef.current].find((el) => el && el.getClientRects().length > 0);
        box?.scrollIntoView({ behavior: "smooth", block: "center" });
        box?.querySelector("input")?.focus({ preventScroll: true });
      }
      return;
    }

    if (submitting) return;
    onSubmitOrder();
  }

  const hasErrors = Object.values(errors).some(Boolean);

  const detailsComplete = Object.keys(validateForm()).filter((key) => key !== "policy").length === 0;
  // DEMO CHANGE: the privacy notice and terms are the real shop's pages (/privacy, /terms), which
  // the demo does not have, so their names are plain text here. The tick box works as in the real app.
  const policyBlock = (ref: React.RefObject<HTMLDivElement | null>) => (
    <div ref={ref} className="text-sm text-muted-foreground leading-relaxed">
              {policyAccepted ? (
                <p>
                  {tr("คุณรับทราบ", "You have accepted the ")}{" "}
                  <span className="underline">{tr("นโยบายความเป็นส่วนตัว", "privacy notice")}</span>
                  {" "}{tr("และ", "and")}{" "}
                  <span className="underline">{tr("เงื่อนไข", "terms")}</span>
                  {" "}{tr("แล้ว", "already.")}
                </p>
              ) : (
                <label className={`flex items-start gap-2 min-h-[44px] cursor-pointer rounded-xl ${errors.policy ? "ring-2 ring-danger ring-offset-2 p-2" : ""}`}>
                  <input
                    type="checkbox"
                    checked={policyChecked}
                    onChange={(e) => {
                      onPolicyCheckedChange(e.target.checked);
                      if (e.target.checked && errors.policy) setErrors((prev) => ({ ...prev, policy: undefined }));
                    }}
                    aria-invalid={errors.policy ? true : undefined}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
                  />
                  <span>
                    {tr("ฉันรับทราบ", "I have read and accept the ")}{" "}
                    <span className="underline">{tr("นโยบายความเป็นส่วนตัว", "privacy notice")}</span>
                    {" "}{tr("และ", "and")}{" "}
                    <span className="underline">{tr("เงื่อนไขการใช้บริการ", "terms of service")}</span>
                  </span>
                </label>
              )}
              {errors.policy ? <p role="alert" className="mt-1 text-danger">{errors.policy}</p> : null}
    </div>
  );

  const [editDetails, setEditDetails] = useState(false);
  const detailsBlock = (
    <>
          {/* Section 1: Recipient */}
          <section className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-4">
            <h2 className="font-display text-lg font-semibold text-foreground pb-2 border-b border-divider">
              {tr("ข้อมูลผู้รับสินค้า", "Recipient details")}
            </h2>

            <div>
              <label
                htmlFor="recipient-name"
                className="block text-sm font-medium text-foreground mb-1.5"
              >
                {tr("ชื่อผู้รับ", "Recipient name")} <span className="text-danger">*</span>
              </label>
              <input
                ref={nameRef}
                id="recipient-name"
                type="text"
                value={formState.recipientName}
                onChange={(e) => {
                  onChangeForm({ ...formState, recipientName: e.target.value });
                  if (errors.recipientName) {
                    setErrors((prev) => ({
                      ...prev,
                      recipientName: undefined,
                    }));
                  }
                }}
                placeholder={tr("เช่น คุณปวีณา ใจดี", "e.g. Mr. Somchai Jaidee")}
                aria-invalid={Boolean(errors.recipientName)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl border text-sm sm:text-base text-foreground placeholder:text-placeholder focus:outline-none focus:ring-2 ${
                  errors.recipientName
                    ? "border-danger-vivid focus:ring-danger-vivid/20"
                    : "border-border-stronger focus:border-brand focus:ring-brand/20"
                }`}
              />
              {errors.recipientName ? (
                <p className="mt-1.5 text-sm text-danger" role="alert">
                  {errors.recipientName}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="recipient-phone"
                className="block text-sm font-medium text-foreground mb-1.5"
              >
                {tr("เบอร์โทรศัพท์", "Phone number")} <span className="text-danger">*</span>
              </label>
              <input
                ref={phoneRef}
                id="recipient-phone"
                type="tel"
                inputMode="tel"
                value={formState.phone}
                onChange={(e) => {
                  onChangeForm({ ...formState, phone: e.target.value });
                  if (errors.phone) {
                    setErrors((prev) => ({ ...prev, phone: undefined }));
                  }
                }}
                placeholder={tr("เช่น 0812345678", "e.g. 0812345678")}
                aria-invalid={Boolean(errors.phone)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl border text-sm sm:text-base tabular-nums text-foreground placeholder:font-sans placeholder:text-placeholder focus:outline-none focus:ring-2 ${
                  errors.phone
                    ? "border-danger-vivid focus:ring-danger-vivid/20"
                    : "border-border-stronger focus:border-brand focus:ring-brand/20"
                }`}
              />
              {errors.phone ? (
                <p className="mt-1.5 text-sm text-danger" role="alert">
                  {errors.phone}
                </p>
              ) : null}
            </div>
          </section>

      {isPickup ? null : (
        <>
          {/* Section 2: Map pin + address */}
          <section className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-4">
            <div className="pb-2 border-b border-divider">
              <h2 className="font-display text-lg font-semibold text-foreground">
                {tr("จุดปักหมุดและที่อยู่จัดส่ง", "Delivery pin and address")}
              </h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                {tr(
                  "ร้านใช้หมุดนี้คำนวณระยะทางถนนและค่าจัดส่ง กดใช้ตำแหน่งปัจจุบัน หรือวางพิกัด/Plus Code/ลิงก์ Google Maps ของจุดส่ง",
                  "The shop uses this pin to work out the road distance and delivery fee. Use your current location or paste coordinates, a Plus Code or a Google Maps link.",
                )}
              </p>
            </div>

            {savedAddresses.length > 0 && onUseSavedAddress && onSetDefaultAddress && onRenameAddress && onDeleteAddress ? (
              <SavedAddressPicker
                addresses={savedAddresses}
                defaultId={defaultAddressId}
                currentAddressText={formState.address}
                onUse={onUseSavedAddress}
                onSetDefault={onSetDefaultAddress}
                onRename={onRenameAddress}
                onDelete={onDeleteAddress}
              />
            ) : null}

            <div className="rounded-xl border border-border-strong bg-background p-3.5 flex items-center justify-between gap-3">
              <p id="pin-summary" className="text-sm min-w-0" aria-live="polite">
                {formState.pin ? (
                  <span className="inline-flex items-center gap-1 text-brand font-medium">
                    <CheckIcon className="w-4 h-4 shrink-0" />
                    {tr("ปักหมุดแล้ว", "Pin set")}
                  </span>
                ) : (
                  <span className="text-muted-foreground">{tr("ยังไม่ได้ปักหมุด", "No pin set yet")} <span className="text-danger">*</span></span>
                )}
              </p>
              <button
                ref={pinRef}
                type="button"
                onClick={() => setPinSheetOpen(true)}
                aria-describedby="pin-summary"
                className="shrink-0 min-h-[44px] px-4 rounded-xl border border-brand text-brand bg-white hover:bg-brand-faint text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <MapPinIcon className="w-4 h-4 shrink-0" />
                {formState.pin ? tr("เปลี่ยนจุดส่ง", "Change pin") : tr("เลือกพิกัด", "Choose location")}
              </button>
            </div>
            {errors.pin ? (
              <p className="-mt-2 text-sm text-danger" role="alert">
                {errors.pin}
              </p>
            ) : null}


            <div>
              <label
                htmlFor="delivery-address"
                className="block text-sm font-medium text-foreground mb-1.5"
              >
                {tr("ที่อยู่จัดส่ง", "Delivery address")} <span className="text-danger">*</span>
              </label>
              <textarea
                ref={addressRef}
                id="delivery-address"
                rows={3}
                value={formState.address}
                onChange={(e) => {
                  onChangeForm({ ...formState, address: e.target.value });
                  if (errors.address) {
                    setErrors((prev) => ({ ...prev, address: undefined }));
                  }
                }}
                placeholder={tr("บ้านเลขที่ อาคาร ชั้น ซอย ถนน เขต/แขวง", "House no., building, floor, soi, road, district")}
                aria-invalid={Boolean(errors.address)}
                className={`w-full p-3.5 rounded-xl border text-sm sm:text-base text-foreground placeholder:text-placeholder focus:outline-none focus:ring-2 ${
                  errors.address
                    ? "border-danger-vivid focus:ring-danger-vivid/20"
                    : "border-border-stronger focus:border-brand focus:ring-brand/20"
                }`}
              />
              {addressNote && !errors.address ? <p className="mt-1.5 text-sm text-muted-foreground">{addressNote}</p> : null}
              {formState.pin ? (
                <button
                  type="button"
                  onClick={() => void fillAddressFromPin()}
                  disabled={fillingAddress}
                  className="mt-2 min-h-[44px] px-3 rounded-xl border border-brand text-brand bg-white hover:bg-brand-faint text-sm font-medium cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                >
                  {fillingAddress ? tr("กำลังหาที่อยู่…", "Looking up the address…") : tr("ใช้ที่อยู่จากหมุด", "Use address from pin")}
                </button>
              ) : null}
              {errors.address ? (
                <p className="mt-1.5 text-sm text-danger" role="alert">
                  {errors.address}
                </p>
              ) : null}
            </div>
          </section>

          {/* Section 3: Required Handoff Choice */}
          <section
            ref={(el) => {
              handoffRef.current = el;
            }}
            className={`bg-white rounded-2xl border p-5 space-y-4 transition-colors ${
              errors.handoffMethod
                ? "border-danger-vivid ring-2 ring-danger-vivid/15"
                : "border-border-subtle"
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-divider">
              <h2 className="font-display text-lg font-semibold text-foreground">
                {tr("รูปแบบการรับสินค้า", "Handoff method")} <span className="text-danger">*</span>
              </h2>
              <span className="text-sm font-medium text-brand">
                {tr("จำเป็นต้องเลือก 1 รูปแบบ", "Choose 1 option")}
              </span>
            </div>

            {errors.handoffMethod ? (
              <p
                role="alert"
                className="text-sm font-medium text-danger flex items-center gap-1.5"
              >
                <AlertCircleIcon className="w-4 h-4 shrink-0" />
                <span>{errors.handoffMethod}</span>
              </p>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    value: "HAND_TO_RECIPIENT" as HandoffMethod,
                    title: tr("ส่งถึงมือผู้รับโดยตรง", "Hand to the recipient"),
                    code: "HAND_TO_RECIPIENT",
                    description: tr(
                      "ผู้ส่งโทรแจ้งเมื่อถึงจุดนัดหมายและส่งมอบถึงมือผู้รับ",
                      "The rider calls when arriving and hands the order to the recipient.",
                    ),
                  },
                  {
                    value: "LEAVE_AT_LOCATION" as HandoffMethod,
                    title: tr("วางไว้ตามจุดที่ระบุ", "Leave at the location"),
                    code: "LEAVE_AT_LOCATION",
                    description: tr(
                      "วางไว้ที่ล็อบบี้ โต๊ะรับฝาก หรือหน้าประตูตามหมายเหตุ",
                      "Left at the lobby, reception desk or door as noted.",
                    ),
                  },
                ] as const
              ).map((option) => {
                const isSelected = formState.handoffMethod === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      onChangeForm({
                        ...formState,
                        handoffMethod: option.value,
                      });
                      if (errors.handoffMethod) {
                        setErrors((prev) => ({
                          ...prev,
                          handoffMethod: undefined,
                        }));
                      }
                    }}
                    className={`min-h-[84px] p-4 rounded-xl border text-left flex items-start gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? "border-brand bg-brand-faint"
                        : "border-border-strong bg-white hover:bg-background"
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-full border shrink-0 flex items-center justify-center ${
                        isSelected
                          ? "border-brand bg-brand"
                          : "border-border-stronger bg-white"
                      }`}
                      aria-hidden="true"
                    >
                      {isSelected ? (
                        <span className="w-2 h-2 rounded-full bg-white" />
                      ) : null}
                    </span>

                    <div>
                      <p className="font-display text-sm sm:text-base font-semibold text-foreground">
                        {option.title}
                      </p>
                      <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                        {option.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div>
              <label
                htmlFor="delivery-instructions"
                className="block text-sm font-medium text-foreground mb-1.5"
              >
                {tr("คำแนะนำเพิ่มเติมสำหรับผู้ส่ง (ไม่บังคับ)", "Extra instructions for the rider (optional)")}
              </label>
              <textarea
                id="delivery-instructions"
                rows={2}
                value={formState.deliveryInstructions}
                onChange={(e) =>
                  onChangeForm({
                    ...formState,
                    deliveryInstructions: e.target.value,
                  })
                }
                placeholder={tr("เช่น วางไว้ที่โต๊ะ รปภ. อาคาร A แล้วโทรแจ้งได้เลย", "e.g. Leave it at the Building A security desk and call me")}
                className="w-full p-3.5 rounded-xl border border-border-stronger text-sm text-foreground placeholder:text-placeholder focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
              />
            </div>
          </section>
        </>
      )}
    </>
  );


  const estimateText = (() => {
    if (!formState.pin) return tr("ปักหมุดเพื่อดูค่าส่งโดยประมาณ", "Set your pin to see an estimated fee");
    if (estimate.status === "loading") return tr("กำลังประมาณค่าส่ง…", "Estimating the fee…");
    if (estimate.status === "ok") {
      const v = estimate.value;
      if (v.delivery_fee_satang === 0) return tr("ฟรี (ประมาณ)", "Free (estimate)");
      if (v.delivery_fee_satang !== null) return `≈ ${formatBaht(v.delivery_fee_satang)}`;
      return tr("ร้านจะแจ้งค่าส่งให้ในขั้นตอนถัดไป", "The shop will set the fee on the next step");
    }
    return tr("ร้านคำนวณจากหมุดของคุณในขั้นตอนถัดไป", "Calculated from your pin on the next step");
  })();

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-8 pb-32 lg:pb-12"
    >
      <div className="mb-5 max-w-xl mx-auto">
        <PaymentSteps current={1} />
      </div>
      {hasErrors ? (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-danger-line bg-danger-soft p-4 flex items-start gap-3 text-sm text-danger-strong"
        >
          <AlertCircleIcon className="w-5 h-5 shrink-0 mt-0.5 text-danger" />
          <div>
            <p className="font-semibold">
              {tr("กรุณาตรวจสอบข้อมูลจัดส่งที่จำเป็นให้ครบถ้วน", "Please complete the required delivery details")}
            </p>
            <p className="text-sm mt-0.5 text-danger">
              {tr("ช่องที่มีข้อความสีแดงจำเป็นต้องกรอกหรือเลือกก่อนตรวจสอบค่าส่งและยอดรวม", "Fields with red messages must be filled in before the delivery fee and total can be checked")}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left Column: Customer & Delivery Form */}
        <div className="lg:col-span-7 space-y-5">
          {/* How the customer receives the order (F-PICK) */}
          <section
            aria-labelledby="fulfillment-title"
            className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-3"
          >
            <h2 id="fulfillment-title" className="font-display text-lg font-semibold text-foreground">
              {tr("รับออเดอร์แบบไหน", "How would you like your order?")}
            </h2>
            <div role="radiogroup" aria-labelledby="fulfillment-title" className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: "DELIVERY", label: tr("จัดส่งให้", "Delivery"), hint: tr("ส่งถึงที่อยู่ของคุณ", "Sent to your address") },
                  { value: "PICKUP", label: tr("รับที่ร้าน", "Pickup"), hint: tr("ไม่มีค่าจัดส่ง", "No delivery fee") },
                ] as const
              ).map((option) => {
                const selected = formState.fulfillment === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setErrors({});
                      onChangeForm({ ...formState, fulfillment: option.value });
                    }}
                    className={`min-h-[56px] rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                      selected
                        ? "border-brand bg-brand-faint ring-2 ring-brand/15"
                        : "border-border-strong bg-white hover:bg-background"
                    }`}
                  >
                    <span className="block text-sm font-semibold text-foreground">
                      {selected ? "✓ " : ""}
                      {option.label}
                    </span>
                    <span className="block text-sm text-muted-foreground">{option.hint}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {isPickup ? (
            <section className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-2">
              <h2 className="font-display text-lg font-semibold text-foreground pb-2 border-b border-divider">
                {tr("รับที่ร้าน", "Pickup at the shop")}
              </h2>
              <p className="text-sm text-foreground">
                {SHOP_INFO.name} ({SHOP_INFO.thaiName})
              </p>
              <p className="text-sm text-muted-foreground">{SHOP_INFO.address}</p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {tr(
                  // DEMO CHANGE: the sample shop's prepTimeText holds the demo notice, so the real wording's time is written out.
                  `ไม่ต้องนัดเวลา ชงสด 10–15 นาที มารับได้เมื่อร้านแจ้งว่าพร้อม ชำระเงินผ่าน PromptPay ก่อนเช่นเดียวกับการสั่งแบบจัดส่ง ปุ่มดูหมุดร้านใน Google Maps จะแสดงในขั้นตอนถัดไป`,
                  "No appointment needed. Drinks are made fresh in 10–15 minutes; collect when the shop says it is ready. You pay by PromptPay first, as with delivery. The Google Maps button for the shop appears on the next step.",
                )}
              </p>
            </section>
          ) : null}
          {/* Details: a summary card with an edit pop-up once complete, the plain form until then */}
          {editDetails || !detailsComplete ? null : (
            <section aria-labelledby="details-summary-title" className="bg-white rounded-2xl border border-border-subtle p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-3 pb-2 border-b border-divider">
                <h2 id="details-summary-title" className="font-display text-lg font-semibold text-foreground">
                  {isPickup ? tr("ข้อมูลผู้รับ", "Contact details") : tr("ข้อมูลผู้รับและจุดส่ง", "Recipient and delivery details")}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditDetails(true)}
                  className="min-h-[44px] rounded-xl border border-brand bg-white px-4 text-sm font-semibold text-brand hover:bg-brand-faint cursor-pointer"
                >
                  {tr("แก้ไข", "Edit")}
                </button>
              </div>
              <p className="text-sm font-medium text-foreground">
                {formState.recipientName.trim()} · {formState.phone.trim()}
              </p>
              {isPickup ? null : (
                <>
                  <p className="text-sm text-body-foreground whitespace-pre-line break-words">{formState.address.trim()}</p>
                  {formState.pin ? <p className="text-sm text-subtle-foreground">{tr("ปักหมุดแล้ว", "Pin set")}</p> : null}
                  <p className="text-sm text-muted-foreground">
                    {formState.handoffMethod === "LEAVE_AT_LOCATION"
                      ? tr("วางสินค้าไว้ที่จุดส่ง", "Leave at the location")
                      : tr("ส่งให้ผู้รับโดยตรง", "Hand to the recipient")}
                  </p>
                </>
              )}
            </section>
          )}
          {editDetails || detailsComplete ? null : detailsBlock}
          <CustomerSheet
            open={editDetails}
            title={isPickup ? tr("แก้ไขข้อมูลผู้รับ", "Edit contact details") : tr("แก้ไขข้อมูลผู้รับและจุดส่ง", "Edit recipient and delivery details")}
            onClose={() => {
              // The pin pop-up sits on top: Escape/close there must not also close this one.
              if (!pinSheetOpen) setEditDetails(false);
            }}
            footer={
              <button
                type="button"
                onClick={() => setEditDetails(false)}
                className="w-full min-h-[48px] rounded-xl bg-brand text-white text-sm font-semibold cursor-pointer"
              >
                {tr("เสร็จสิ้น", "Done")}
              </button>
            }
          >
            <div className="space-y-5">{editDetails ? detailsBlock : null}</div>
          </CustomerSheet>

          <CustomerSheet
              open={pinSheetOpen}
              title={tr("เลือกพิกัดจุดส่ง", "Choose the delivery pin")}
              onClose={() => setPinSheetOpen(false)}
              footer={
                <button
                  type="button"
                  disabled={!formState.pin}
                  onClick={() => setPinSheetOpen(false)}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm sm:text-base font-semibold cursor-pointer"
                >
                  {tr("ใช้พิกัดนี้", "Use this pin")}
                </button>
              }
            >
              <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {tr("เลื่อนแผนที่ให้หมุดอยู่ตรงจุดส่ง", "Move the map so the pin sits on the delivery spot.")}
            </p>
            {pinSheetOpen ? (
              <PinMap
                pin={formState.pin}
                startAt={shopLocation}
                label={tr("แผนที่เลือกจุดส่ง", "Delivery pin map")}
                onPick={(pin) => {
                  setPinNote(null);
                  onChangeForm({ ...latestForm.current, pin, pinInput: describePin(pin) });
                  setErrors((prev) => ({ ...prev, pin: undefined }));
                }}
              />
            ) : null}
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating}
              className="w-full min-h-[48px] px-4 rounded-xl border border-brand text-brand bg-white hover:bg-brand-faint text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
            >
              <MapPinIcon className="w-4 h-4 shrink-0" />
              <span>{locating ? tr("กำลังระบุตำแหน่ง…", "Finding your location…") : tr("ใช้ตำแหน่งปัจจุบันของฉัน", "Use my current location")}</span>
            </button>

            {!(pasteOpen || pinNote) ? (
              <button
                type="button"
                onClick={() => setPasteOpen(true)}
                className="w-full min-h-[44px] text-sm font-medium text-muted-foreground underline cursor-pointer"
              >
                {tr("วางลิงก์หรือพิกัดแทน", "Paste a link or coordinates instead")}
              </button>
            ) : (
            <div>
              <label
                htmlFor="pin-input"
                className="block text-sm font-medium text-foreground mb-1.5"
              >
                {tr("ลิงก์ Google Maps หรือพิกัดของจุดส่ง", "Google Maps link or coordinates of the drop-off point")} <span className="text-danger">*</span>
              </label>
              <input
                id="pin-input"
                type="text"
                inputMode="text"
                autoComplete="off"
                value={formState.pinInput}
                onChange={(e) => handlePinInput(e.target.value)}
                placeholder={tr("เช่น 13.7563, 100.5018 หรือ Plus Code เช่น PRMV+JM กรุงเทพ", "e.g. 13.7563, 100.5018 or a Plus Code such as PRMV+JM Bangkok")}
                aria-invalid={Boolean(errors.pin)}
                aria-describedby="pin-status"
                className={`w-full min-h-[44px] px-3.5 rounded-xl border text-sm sm:text-base text-foreground placeholder:text-placeholder focus:outline-none focus:ring-2 ${
                  errors.pin
                    ? "border-danger-vivid focus:ring-danger-vivid/20"
                    : "border-border-stronger focus:border-brand focus:ring-brand/20"
                }`}
              />
              <p id="pin-status" className="mt-1.5 text-sm text-muted-foreground" aria-live="polite">
                {formState.pin ? (
                  <span className="inline-flex items-center gap-1 text-brand font-medium">
                    <CheckIcon className="w-3.5 h-3.5" />
                    {tr("ปักหมุดแล้ว", "Pin set")}
                  </span>
                ) : (
                  tr("วางพิกัด รหัส Plus Code หรือลิงก์ Google Maps (ลิงก์ย่อ maps.app.goo.gl ก็ได้) แล้วระบบจะปักหมุดให้", "Paste coordinates, a Plus Code or a Google Maps link (a short maps.app.goo.gl link works too) and the pin is set for you.")
                )}
              </p>
              {pinNote ? (
                <p className="mt-1.5 text-sm text-warning" role="status">
                  {pinNote}
                </p>
              ) : null}
            </div>
            )}

              </div>
            </CustomerSheet>

        </div>

        {/* Right Column: Promo + Mock Order Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
          <section className="bg-white rounded-2xl border border-border-subtle p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-foreground pb-2 border-b border-divider">
              {tr("สรุปคำสั่งซื้อ", "Order summary")}
            </h2>

            <ul className="space-y-2.5 text-sm border-b border-divider pb-4">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">
                      {displayName(item.productName, item.productNameEn)} × {item.quantity}
                    </p>
                    {item.note ? (
                      <p className="text-sm text-body-foreground break-words">
                        {tr("หมายเหตุ", "Note")}: {item.note}
                      </p>
                    ) : null}
                    {item.selectedOptions.length > 0 ? (
                      <p className="text-sm text-subtle-foreground truncate">
                        {item.selectedOptions.map((o) => displayName(o.label, o.labelEn)).join(" · ")}
                      </p>
                    ) : null}
                  </div>
                  <span className="tabular-nums text-foreground shrink-0">
                    {lineTotalsByItemId[item.id] !== undefined
                      ? formatBaht(lineTotalsByItemId[item.id])
                      : "—"}
                  </span>
                </li>
              ))}
            </ul>

            {/* Promo code input */}
            <div className="space-y-2 pb-4 border-b border-divider">
              <label
                htmlFor="promo-code"
                className="block text-sm font-medium text-muted-foreground"
              >
                {tr("โค้ดส่วนลด (ถ้ามี)", "Discount code (optional)")}
              </label>
              {promo.status === "checking" ? (
                <p role="status" className="text-sm text-muted-foreground">
                  {tr(`กำลังตรวจสอบโค้ด ${promo.code}…`, `Checking code ${promo.code}…`)}
                </p>
              ) : promo.status === "applied" ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-brand-faint border border-brand-border px-3.5 py-2.5 text-sm">
                  <div className="flex items-center gap-2 text-brand font-medium">
                    <CheckIcon className="w-4 h-4 shrink-0" />
                    <span>
                      {tr(`ใช้โค้ด ${promo.code} (ลด ${formatBaht(discountSatang)})`, `Code ${promo.code} applied (${formatBaht(discountSatang)} off)`)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemovePromo}
                    className="text-sm text-muted-foreground hover:text-danger underline underline-offset-2 cursor-pointer"
                  >
                    {tr("ยกเลิก", "Remove")}
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <input
                      id="promo-code"
                      type="text"
                      value={formState.promoCodeInput}
                      onChange={(e) => {
                        setPromoError(null);
                        onChangeForm({
                          ...formState,
                          promoCodeInput: e.target.value,
                        });
                      }}
                      placeholder={tr("กรอกโค้ดส่วนลด", "Enter discount code")}
                      className="flex-1 min-h-[44px] px-3 rounded-xl border border-border-stronger text-sm uppercase placeholder:normal-case focus:outline-none focus:border-brand"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="min-h-[44px] px-4 rounded-xl border border-border-strong bg-background hover:bg-divider text-sm font-medium text-foreground transition-colors shrink-0 cursor-pointer"
                    >
                      {tr("ใช้โค้ด", "Apply")}
                    </button>
                  </div>
                  {promo.status === "rejected" || promo.status === "error" ? (
                    <p className="text-sm text-danger" role="alert">
                      {promo.status === "rejected"
                        ? `${tr(PROMO_REJECTION_TEXT[promo.reason][0], PROMO_REJECTION_TEXT[promo.reason][1])} (${promo.code})`
                        : tr("ตรวจสอบโค้ดส่วนลดไม่ได้ในขณะนี้ กรุณาลองใหม่", "The discount code cannot be checked right now. Please try again.")}
                    </p>
                  ) : null}
                  {promoError ? (
                    <p className="text-sm text-danger" role="alert">
                      {promoError}
                    </p>
                  ) : null}
                </>
              )}
            </div>

            {/* Financial breakdown: the delivery fee and total come from the server on the next step. */}
            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">
                  {tr(`ยอดรวมสินค้า (${totalQty} แก้ว)`, `Items subtotal (${totalQty})`)}
                </span>
                <span className="tabular-nums text-foreground">
                  {formatBaht(itemSubtotalSatang)}
                </span>
              </div>

              {discountSatang > 0 ? (
                <div className="flex items-center justify-between gap-4 text-brand">
                  <span>{tr("ส่วนลด", "Discount")} ({promo.status === "applied" ? promo.code : ""})</span>
                  <span className="tabular-nums">
                    -{formatBaht(discountSatang)}
                  </span>
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">{tr("ค่าจัดส่ง", "Delivery fee")}</span>
                <span className="text-sm text-muted-foreground text-right">
                  {isPickup
                    ? tr("฿0 (รับที่ร้าน ไม่มีค่าจัดส่ง)", "฿0 (pickup, no delivery fee)")
                    : estimateText}
                </span>
              </div>
              {!isPickup && estimate.status === "ok" && estimate.value.delivery_fee_satang !== null ? (
                <p className="text-sm text-muted-foreground">
                  {tr("เป็นราคาโดยประมาณ ราคาจริงจะแสดงและยืนยันในขั้นตอนถัดไป", "This is only an estimate. The real price is shown and confirmed on the next step.")}
                </p>
              ) : null}
            </div>

            <div className="rounded-xl bg-background border border-border-subtle p-3 text-sm text-muted-foreground leading-relaxed space-y-1">
              <p>
                {tr(
                  "ลูกค้าชำระยอดรวม (สินค้า + ค่าจัดส่ง − ส่วนลด) ให้ร้านโดยตรงผ่าน PromptPay ในครั้งเดียว ยังไม่มีการตัดเงินในขั้นตอนนี้",
                  "You pay the total (items + delivery fee − discount) directly to the shop by PromptPay in one payment. You are not charged at this step.",
                )}
              </p>
            </div>

            <div className="hidden lg:block">{policyBlock(policyRef)}</div>

            {submitError ? (
              <p role="alert" className="text-sm text-danger flex items-start gap-1.5">
                <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </p>
            ) : null}

            <div className="hidden lg:flex flex-col gap-2.5 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-6 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-60 disabled:cursor-wait text-white text-base font-semibold transition-colors active:scale-[0.99] cursor-pointer"
              >
                {submitting ? tr("กำลังตรวจสอบ…", "Checking…") : isPickup ? tr("ตรวจสอบยอดรวม", "Check total") : tr("ตรวจสอบค่าส่งและยอดรวม", "Check delivery fee and total")}
              </button>
              <button
                type="button"
                onClick={onBackToCart}
                className="w-full min-h-[44px] px-4 rounded-xl border border-border-strong bg-white hover:bg-surface-muted text-sm font-medium text-body-foreground transition-colors cursor-pointer"
              >
                {tr("กลับไปแก้ไขตะกร้า", "Back to cart")}
              </button>
            </div>
          </section>
        </aside>
      </div>

      {/* Mobile Sticky Bottom CTA */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-background/95 backdrop-blur-md border-t border-border-subtle px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom)+0.5rem)]">
        <div className="max-w-5xl mx-auto">
          <div className="mb-2">{policyBlock(policyRefMobile)}</div>
          {!isPickup ? (
            <p className="mb-2 flex items-baseline justify-between gap-3 text-sm">
              <span className="text-muted-foreground">{tr("ค่าส่งโดยประมาณ", "Estimated delivery fee")}</span>
              <span className="font-semibold text-foreground">{estimateText}</span>
            </p>
          ) : null}
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] px-5 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-60 disabled:cursor-wait text-white text-sm sm:text-base font-semibold transition-colors active:scale-[0.99] cursor-pointer"
          >
            {submitting ? tr("กำลังตรวจสอบ…", "Checking…") : isPickup ? tr("ตรวจสอบยอดรวม", "Check total") : tr("ตรวจสอบค่าส่งและยอดรวม", "Check delivery fee and total")}
          </button>
        </div>
      </div>
    </form>
  );
}
