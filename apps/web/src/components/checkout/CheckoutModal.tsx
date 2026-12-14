"use client";

import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { formatInr } from "@/lib/catalog";
import { addMyAddress, createOrder, validatePromoCode } from "@/lib/api-client";
import type {
  AuthUser,
  CartItem,
  DeliveryAddress,
  OrderRecord,
  PaymentMethodId,
} from "@/types/store";

type CheckoutStep = "auth" | "address" | "payment" | "review" | "confirmed";

interface CheckoutModalProps {
  isOpen: boolean;
  items: CartItem[];
  user: AuthUser | null;
  savedAddresses: DeliveryAddress[];
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
  onAddAddress: (address: DeliveryAddress) => void;
  onOrderComplete: (order: OrderRecord) => void;
}

const INDIAN_STATES = [
  "Maharashtra",
  "Karnataka",
  "Delhi",
  "Tamil Nadu",
  "Telangana",
  "Gujarat",
  "West Bengal",
  "Rajasthan",
  "Uttar Pradesh",
  "Kerala",
];

export function CheckoutModal({
  isOpen,
  items,
  user,
  savedAddresses,
  onClose,
  onAuthenticated,
  onAddAddress,
  onOrderComplete,
}: CheckoutModalProps) {
  const [step, setStep] = useState<CheckoutStep>(user ? "address" : "auth");

  // Auth state
  const [mobileInput, setMobileInput] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [authError, setAuthError] = useState("");
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  // Address state
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    savedAddresses[0]?.id ?? "",
  );
  const [showNewAddressForm, setShowNewAddressForm] = useState(
    savedAddresses.length === 0,
  );
  const [fullName, setFullName] = useState(user?.name ?? "");
  const [addrMobile, setAddrMobile] = useState(user?.mobile ?? "");
  const [pincode, setPincode] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("Karnataka");
  const [addrLabel, setAddrLabel] = useState<"Home" | "Work" | "Other">("Home");
  const [addressError, setAddressError] = useState("");

  // Payment, Promo & B2B state
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>("upi");
  const [upiId, setUpiId] = useState("");
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    title: string;
    discountInr: number;
  } | null>(null);
  const [promoError, setPromoError] = useState("");
  const [b2bGstin, setB2bGstin] = useState("");
  const [b2bCompanyName, setB2bCompanyName] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [orderError, setOrderError] = useState("");
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  if (!isOpen) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + item.unitPriceInr * item.quantity,
    0,
  );
  const discountInr = appliedPromo?.discountInr ?? 0;
  const netSubtotal = Math.max(0, subtotal - discountInr);
  const shippingFee = netSubtotal >= 1999 ? 0 : 99;
  const grandTotal = netSubtotal + shippingFee;

  const activeAddress =
    savedAddresses.find((a) => a.id === selectedAddressId) ?? savedAddresses[0];

  const handleSendOtp = async () => {
    const cleaned = mobileInput.replace(/\D/g, "");
    if (cleaned.length !== 10) {
      setAuthError("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    setAuthError("");
    setIsAuthLoading(true);
    try {
      const resp = await fetch("/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: `+91${cleaned}` }),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        setAuthError(data.error ?? "Failed to send OTP. Please try again.");
        return;
      }
      setOtpSent(true);
    } catch {
      setAuthError("Unable to reach authentication server.");
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleaned = mobileInput.replace(/\D/g, "");
    const otp = otpInput.trim();
    if (otp.length !== 6) {
      setAuthError("Enter the 6-digit OTP sent to your mobile.");
      return;
    }
    setAuthError("");
    setIsAuthLoading(true);
    try {
      const resp = await fetch("/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: `+91${cleaned}`, otp }),
      });
      const data = (await resp.json()) as {
        error?: string;
        access_token?: string;
        user?: { id: string; name: string; mobile: string };
      };
      if (!resp.ok || !data.user || !data.access_token) {
        setAuthError(data.error ?? "Invalid or expired OTP.");
        return;
      }
      try {
        window.localStorage.setItem("ac_access_token", data.access_token);
      } catch {
        // Ignore storage errors
      }
      const loggedIn: AuthUser = {
        id: data.user.id,
        name: data.user.name,
        mobile: data.user.mobile,
        provider: "mobile_otp",
      };
      setAddrMobile(cleaned);
      onAuthenticated(loggedIn);
      setStep("address");
    } catch {
      setAuthError("Unable to reach authentication server.");
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleSaveAddress = async () => {
    const cleanedMobile = addrMobile.replace(/\D/g, "");
    const cleanedPin = pincode.replace(/\D/g, "");
    if (
      !fullName.trim() ||
      cleanedMobile.length !== 10 ||
      cleanedPin.length !== 6 ||
      !addressLine1.trim() ||
      !city.trim()
    ) {
      setAddressError(
        "Please fill name, 10-digit mobile, 6-digit pincode, street address, and city.",
      );
      return;
    }
    setAddressError("");
    try {
      const saved = await addMyAddress({
        label: addrLabel,
        fullName: fullName.trim(),
        mobile: `+91 ${cleanedMobile}`,
        pincode: cleanedPin,
        addressLine1: addressLine1.trim(),
        city: city.trim(),
        state: stateName,
      });
      onAddAddress(saved);
      setSelectedAddressId(saved.id);
      setShowNewAddressForm(false);
      setStep("payment");
    } catch (err) {
      setAddressError(
        err instanceof Error ? err.message : "Failed to save address.",
      );
    }
  };

  const handleApplyPromo = async () => {
    if (!promoInput.trim()) return;
    setPromoError("");
    try {
      const res = await validatePromoCode(promoInput.trim(), subtotal);
      setAppliedPromo({
        code: res.code,
        title: res.title,
        discountInr: res.discountInr,
      });
    } catch (err) {
      setAppliedPromo(null);
      setPromoError(
        err instanceof Error ? err.message : "Invalid promo or gift card code.",
      );
    }
  };

  const handlePlaceOrder = async () => {
    if (!activeAddress) return;
    setOrderError("");
    setIsSubmittingOrder(true);
    try {
      const created = await createOrder({
        addressId: activeAddress.id,
        paymentMethod,
        upiId: upiId.trim() || undefined,
        promoCode: appliedPromo?.code,
        b2bGstin: b2bGstin.trim() || undefined,
        b2bCompanyName: b2bCompanyName.trim() || undefined,
        items: items.map((item) => ({
          productId: item.product.id,
          materialId: item.material.id,
          scaleId: item.scale.id,
          quantity: item.quantity,
        })),
      });
      setOrderNumber(created.orderNumber);
      setStep("confirmed");
      onOrderComplete({
        orderNumber: created.orderNumber,
        createdAt: created.createdAt,
        items: [...items],
        address: activeAddress,
        paymentMethod,
        totalInr: created.totalInr,
        status: created.status,
      });
    } catch (err) {
      setOrderError(
        err instanceof Error ? err.message : "Failed to place order.",
      );
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const stepMeta: { id: CheckoutStep; label: string; num: number }[] = [
    { id: "auth", label: "Sign In", num: 1 },
    { id: "address", label: "Address", num: 2 },
    { id: "payment", label: "Payment", num: 3 },
    { id: "review", label: "Place Order", num: 4 },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-semibold">
              Acharya Craft Secure Checkout
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Amazon-style Stepper */}
        {step !== "confirmed" && (
          <div className="border-b border-zinc-800/80 bg-zinc-900/40 px-6 py-3">
            <div className="flex items-center justify-between gap-2">
              {stepMeta.map((s) => {
                const currentIdx = stepMeta.findIndex((m) => m.id === step);
                const thisIdx = stepMeta.findIndex((m) => m.id === s.id);
                const done = thisIdx < currentIdx || (s.id === "auth" && !!user);
                const active = s.id === step;
                return (
                  <div
                    key={s.id}
                    className="flex flex-1 items-center gap-2 text-xs"
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                        done
                          ? "bg-emerald-500/20 text-emerald-400"
                          : active
                            ? "bg-amber-500 text-zinc-950"
                            : "bg-zinc-800 text-zinc-500"
                      }`}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : s.num}
                    </span>
                    <span
                      className={`hidden font-medium sm:inline ${
                        active ? "text-zinc-100" : "text-zinc-500"
                      }`}
                    >
                      {s.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* STEP 1: MOBILE OTP OR SOCIAL LOGIN */}
          {step === "auth" && (
            <div className="mx-auto max-w-md space-y-6">
              <div>
                <h3 className="text-lg font-semibold text-zinc-100">
                  Sign in or create account to checkout
                </h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Quick verification to track your custom cast &amp; delivery.
                </p>
              </div>

              {/* Mobile + OTP */}
              <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <Smartphone className="h-4 w-4 text-amber-400" />
                  <span>Continue with Mobile Number &amp; OTP</span>
                </div>

                <div className="flex gap-2">
                  <span className="flex items-center rounded-xl border border-zinc-800 bg-zinc-950 px-3 font-mono text-xs text-zinc-400">
                    +91
                  </span>
                  <input
                    type="tel"
                    maxLength={10}
                    value={mobileInput}
                    onChange={(e) => setMobileInput(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="h-10 flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                  />
                </div>

                {otpSent && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      maxLength={6}
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      className="h-10 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 font-mono text-sm tracking-widest text-zinc-100 placeholder:font-sans placeholder:tracking-normal placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                    />
                    <p className="text-[11px] text-emerald-400">
                      OTP sent to +91 {mobileInput}. Check your SMS (or API
                      terminal in mock mode).
                    </p>
                  </div>
                )}

                {authError && (
                  <p className="text-xs text-rose-400">{authError}</p>
                )}

                {!otpSent ? (
                  <button
                    type="button"
                    disabled={isAuthLoading}
                    onClick={handleSendOtp}
                    className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-60"
                  >
                    {isAuthLoading ? "Sending OTP..." : "Send OTP"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isAuthLoading}
                    onClick={handleVerifyOtp}
                    className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-60"
                  >
                    {isAuthLoading ? "Verifying..." : "Verify & Continue"}
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 px-4 py-3 text-center text-[11px] text-zinc-500">
                Social login (Google / Apple OAuth) will be enabled once OAuth
                client credentials are configured.
              </div>
            </div>
          )}

          {/* STEP 2: DELIVERY ADDRESS */}
          {step === "address" && (
            <div className="mx-auto max-w-2xl space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-zinc-100">
                    Select Delivery Address
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Signed in as {user?.name ?? user?.mobile}
                  </p>
                </div>
                {savedAddresses.length > 0 && !showNewAddressForm && (
                  <button
                    type="button"
                    onClick={() => setShowNewAddressForm(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add New Address</span>
                  </button>
                )}
              </div>

              {savedAddresses.length > 0 && !showNewAddressForm && (
                <div className="space-y-3">
                  {savedAddresses.map((addr) => {
                    const selected = addr.id === (activeAddress?.id ?? "");
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => setSelectedAddressId(addr.id)}
                        className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition ${
                          selected
                            ? "border-amber-500/70 bg-amber-500/10"
                            : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                        }`}
                      >
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        <div className="flex-1 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-zinc-100">
                              {addr.fullName}
                            </span>
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                              {addr.label}
                            </span>
                          </div>
                          <p className="mt-1 text-zinc-300">
                            {addr.addressLine1}, {addr.city}, {addr.state} —{" "}
                            <span className="font-mono">{addr.pincode}</span>
                          </p>
                          <p className="mt-1 text-zinc-400">
                            Mobile: {addr.mobile}
                          </p>
                        </div>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setStep("payment")}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
                  >
                    <span>Deliver to this Address</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}

              {showNewAddressForm && (
                <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full Name"
                      className="h-10 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
                    />
                    <input
                      type="tel"
                      maxLength={10}
                      value={addrMobile}
                      onChange={(e) => setAddrMobile(e.target.value)}
                      placeholder="10-digit Mobile Number"
                      className="h-10 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
                    />
                    <input
                      type="text"
                      maxLength={6}
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="6-digit Pincode (e.g. 560001)"
                      className="h-10 rounded-xl border border-zinc-800 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 placeholder:font-sans placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City / Town"
                      className="h-10 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
                    />
                  </div>

                  <input
                    type="text"
                    value={addressLine1}
                    onChange={(e) => setAddressLine1(e.target.value)}
                    placeholder="Flat, House no., Building, Street, Area"
                    className="h-10 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
                  />

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <select
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="h-10 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st} className="bg-zinc-950">
                          {st}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-2">
                      {(["Home", "Work", "Other"] as const).map((lbl) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => setAddrLabel(lbl)}
                          className={`flex-1 rounded-xl border py-2 text-xs font-medium transition ${
                            addrLabel === lbl
                              ? "border-amber-500/70 bg-amber-500/15 text-amber-200"
                              : "border-zinc-800 bg-zinc-950 text-zinc-400"
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {addressError && (
                    <p className="text-xs text-rose-400">{addressError}</p>
                  )}

                  <div className="flex gap-3">
                    {savedAddresses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowNewAddressForm(false)}
                        className="rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveAddress}
                      className="flex-1 rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
                    >
                      Save &amp; Use This Address
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: PAYMENT METHOD */}
          {step === "payment" && (
            <div className="mx-auto max-w-2xl space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-zinc-100">
                  Select Payment Method
                </h3>
                <button
                  type="button"
                  onClick={() => setStep("address")}
                  className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Change Address</span>
                </button>
              </div>

              <div className="space-y-3">
                {[
                  {
                    id: "upi" as const,
                    title: "UPI (GPay, PhonePe, Paytm, BHIM)",
                    desc: "Instant zero-fee payment via UPI ID or QR",
                    icon: Smartphone,
                  },
                  {
                    id: "card" as const,
                    title: "Credit / Debit Card",
                    desc: "Visa, Mastercard, RuPay",
                    icon: CreditCard,
                  },
                  {
                    id: "netbanking" as const,
                    title: "Net Banking",
                    desc: "HDFC, ICICI, SBI, Axis & 40+ Indian banks",
                    icon: Building2,
                  },
                  {
                    id: "cod" as const,
                    title: "Cash on Delivery (Pay on Delivery)",
                    desc: "Available on Resin Cast & 8K Resin Print orders",
                    icon: Banknote,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = paymentMethod === opt.id;
                  return (
                    <div
                      key={opt.id}
                      className={`rounded-2xl border p-4 transition ${
                        active
                          ? "border-amber-500/70 bg-amber-500/10"
                          : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setPaymentMethod(opt.id)}
                        className="flex w-full items-center gap-3 text-left"
                      >
                        <Icon className="h-5 w-5 text-amber-400" />
                        <div className="flex-1">
                          <div className="text-sm font-semibold text-zinc-100">
                            {opt.title}
                          </div>
                          <div className="text-xs text-zinc-400">
                            {opt.desc}
                          </div>
                        </div>
                      </button>

                      {active && opt.id === "upi" && (
                        <div className="mt-3 pl-8">
                          <input
                            type="text"
                            value={upiId}
                            onChange={(e) => setUpiId(e.target.value)}
                            placeholder="Optional UPI ID (e.g. name@okicici)"
                            className="h-9 w-full max-w-xs rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setStep("review")}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
              >
                <span>Review Order</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* STEP 4: REVIEW & PLACE ORDER */}
          {step === "review" && (
            <div className="mx-auto max-w-2xl space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-zinc-100">
                  Review &amp; Place Your Order
                </h3>
                <button
                  type="button"
                  onClick={() => setStep("payment")}
                  className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Change Payment</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 text-xs">
                  <span className="font-semibold text-zinc-400 uppercase">
                    Delivering To
                  </span>
                  {activeAddress && (
                    <div className="mt-2 space-y-1 text-zinc-200">
                      <p className="font-semibold">{activeAddress.fullName}</p>
                      <p className="text-zinc-400">
                        {activeAddress.addressLine1}, {activeAddress.city},{" "}
                        {activeAddress.state} - {activeAddress.pincode}
                      </p>
                      <p className="text-zinc-400">{activeAddress.mobile}</p>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 text-xs">
                  <span className="font-semibold text-zinc-400 uppercase">
                    Payment Method
                  </span>
                  <p className="mt-2 font-semibold text-zinc-100 uppercase">
                    {paymentMethod === "upi"
                      ? `UPI ${upiId ? `(${upiId})` : ""}`
                      : paymentMethod === "cod"
                        ? "Cash on Delivery"
                        : paymentMethod}
                  </p>
                  <p className="mt-1 text-zinc-400">
                    Protected by Acharya Craft Foundry Guarantee
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
                {items.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between border-b border-zinc-800/70 pb-2 text-xs last:border-none last:pb-0"
                  >
                    <div>
                      <p className="font-semibold text-zinc-100">
                        {item.product.name} × {item.quantity}
                      </p>
                      <p className="text-zinc-400">
                        {item.material.name} · {item.scale.ratio} · Dispatch:{" "}
                        {item.material.leadTime}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-zinc-100">
                      {formatInr(item.unitPriceInr * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Promo / Gift Card & Optional B2B GSTIN */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 text-xs">
                  <span className="font-semibold text-zinc-300">
                    Promo Code or Gift Card
                  </span>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="WELCOME10 or AC-GIFT-500"
                      className="h-9 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 font-mono text-xs uppercase text-zinc-100"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 font-semibold text-zinc-100 hover:bg-zinc-700"
                    >
                      Apply
                    </button>
                  </div>
                  {appliedPromo && (
                    <p className="text-[11px] text-emerald-400">
                      {appliedPromo.code}: -{formatInr(appliedPromo.discountInr)}
                    </p>
                  )}
                  {promoError && (
                    <p className="text-[11px] text-rose-400">{promoError}</p>
                  )}
                </div>

                <div className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 text-xs">
                  <span className="font-semibold text-zinc-300">
                    B2B / GST Invoice (Optional)
                  </span>
                  <input
                    type="text"
                    value={b2bCompanyName}
                    onChange={(e) => setB2bCompanyName(e.target.value)}
                    placeholder="Company Name"
                    className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-100"
                  />
                  <input
                    type="text"
                    value={b2bGstin}
                    onChange={(e) => setB2bGstin(e.target.value)}
                    placeholder="15-digit GSTIN"
                    className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 font-mono text-xs uppercase text-zinc-100"
                  />
                </div>
              </div>

              <div className="space-y-1.5 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 text-xs">
                <div className="flex justify-between text-zinc-400">
                  <span>Items Subtotal</span>
                  <span className="font-mono">{formatInr(subtotal)}</span>
                </div>
                {discountInr > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Promo / Gift Card ({appliedPromo?.code})</span>
                    <span className="font-mono">-{formatInr(discountInr)}</span>
                  </div>
                )}
                <div className="flex justify-between text-zinc-400">
                  <span>Insured Pan-India Delivery</span>
                  <span className="font-mono text-emerald-400">
                    {shippingFee === 0 ? "FREE" : formatInr(shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-zinc-800 pt-2 text-sm font-bold text-zinc-100">
                  <span>Order Total</span>
                  <span className="font-mono text-lg text-amber-400">
                    {formatInr(grandTotal)}
                  </span>
                </div>
              </div>

              {orderError && (
                <p className="text-xs text-rose-400">{orderError}</p>
              )}

              <button
                type="button"
                disabled={isSubmittingOrder}
                onClick={handlePlaceOrder}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {isSubmittingOrder
                    ? "Confirming Order..."
                    : `Place Your Order · ${formatInr(grandTotal)}`}
                </span>
              </button>
            </div>
          )}

          {/* STEP 5: CONFIRMED */}
          {step === "confirmed" && (
            <div className="mx-auto max-w-md py-8 text-center">
              <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" />
              <h3 className="mt-4 text-xl font-semibold text-zinc-100">
                Order Confirmed!
              </h3>
              <p className="mt-1 font-mono text-sm text-amber-400">
                Order #{orderNumber}
              </p>
              <p className="mt-3 text-xs leading-relaxed text-zinc-400">
                Thank you, {user?.name}. Our foundry has queued your custom
                collectible order. You&apos;ll receive SMS &amp; email updates
                as casting and finishing progress.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
              >
                Continue Shopping
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
