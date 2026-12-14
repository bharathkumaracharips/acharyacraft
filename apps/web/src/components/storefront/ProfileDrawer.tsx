"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  LifeBuoy,
  LogOut,
  MapPin,
  Package,
  Settings,
  Smartphone,
  Trash2,
  Truck,
  User,
  X,
} from "lucide-react";
import { MATERIALS, formatInr } from "@/lib/catalog";
import type {
  AuthUser,
  DeliveryAddress,
  MaterialId,
  OrderRecord,
  OrderStatus,
  ProfileSettings,
} from "@/types/store";

type ProfileTab = "orders" | "addresses" | "settings";

interface ProfileDrawerProps {
  isOpen: boolean;
  user: AuthUser | null;
  orders: OrderRecord[];
  addresses: DeliveryAddress[];
  preferredMaterialId: MaterialId;
  settings: ProfileSettings;
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
  onLogout: () => void;
  onUpdateUserName: (name: string) => void;
  onChangePreferredMaterial: (id: MaterialId) => void;
  onUpdateSettings: (settings: ProfileSettings) => void;
  onRemoveAddress: (id: string) => void;
}

const TRACKING_STEPS: { id: OrderStatus; label: string }[] = [
  { id: "confirmed", label: "Confirmed" },
  { id: "casting", label: "Casting" },
  { id: "finishing", label: "Finishing" },
  { id: "shipped", label: "Shipped" },
  { id: "delivered", label: "Delivered" },
];

export function ProfileDrawer({
  isOpen,
  user,
  orders,
  addresses,
  preferredMaterialId,
  settings,
  onClose,
  onAuthenticated,
  onLogout,
  onUpdateUserName,
  onChangePreferredMaterial,
  onUpdateSettings,
  onRemoveAddress,
}: ProfileDrawerProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>("orders");
  const [mobileInput, setMobileInput] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [authError, setAuthError] = useState("");
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [nameDraft, setNameDraft] = useState(user?.name ?? "");

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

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
        setAuthError(data.error ?? "Failed to send OTP.");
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
        // Ignore
      }
      setNameDraft(data.user.name);
      onAuthenticated({
        id: data.user.id,
        name: data.user.name,
        mobile: data.user.mobile,
        provider: "mobile_otp",
      });
      setOtpSent(false);
      setOtpInput("");
    } catch {
      setAuthError("Unable to reach authentication server.");
    } finally {
      setIsAuthLoading(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md min-w-0 flex-col overflow-x-hidden border-l border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-800 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <User className="h-5 w-5 shrink-0 text-amber-400" />
            <h2 className="truncate text-base font-semibold">
              {user ? "Collector Account" : "Sign In / Account"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile drawer"
            className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        {!user ? (
          <div className="flex-1 overflow-y-auto p-5">
            <div className="space-y-5">
              <div>
                <h3 className="text-base font-semibold text-zinc-100">
                  Sign in to Acharya Craft
                </h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Access order history, live foundry tracking, saved addresses,
                  and faster checkout.
                </p>
              </div>

              <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <Smartphone className="h-4 w-4 text-amber-400" />
                  <span>Mobile Number &amp; OTP</span>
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
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      maxLength={6}
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      className="h-10 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 font-mono text-sm tracking-widest text-zinc-100 placeholder:font-sans placeholder:tracking-normal placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                    />
                    <p className="text-[11px] text-emerald-400">
                      OTP sent to +91 {mobileInput}.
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
                    {isAuthLoading ? "Verifying..." : "Verify & Sign In"}
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Signed-in User Summary */}
            <div className="flex items-center justify-between border-b border-zinc-800/80 bg-zinc-900/40 px-5 py-3.5">
              <div>
                <p className="text-sm font-semibold text-zinc-100">
                  {user.name}
                </p>
                <p className="font-mono text-xs text-zinc-400">
                  {user.mobile ?? user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-rose-500/50 hover:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Log Out</span>
              </button>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-3 border-b border-zinc-800 bg-zinc-950 px-3 pt-2 text-xs font-medium">
              {[
                { id: "orders" as const, label: "Orders", icon: Package },
                { id: "addresses" as const, label: "Addresses", icon: MapPin },
                { id: "settings" as const, label: "Settings", icon: Settings },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 transition ${
                      active
                        ? "border-amber-500 text-amber-300"
                        : "border-transparent text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-5">
              {activeTab === "orders" && (
                <div className="space-y-4">
                  {orders.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <Package className="h-10 w-10 text-zinc-600" />
                      <p className="mt-3 text-sm font-medium text-zinc-300">
                        No orders placed yet
                      </p>
                      <p className="mt-1 max-w-xs text-xs text-zinc-500">
                        Your commissioned collectibles and live foundry casting
                        status will appear here once you place an order.
                      </p>
                    </div>
                  ) : (
                    orders.map((order) => {
                      const currentStepIdx = TRACKING_STEPS.findIndex(
                        (s) => s.id === order.status,
                      );
                      return (
                        <div
                          key={order.orderNumber}
                          className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono font-semibold text-amber-400">
                              #{order.orderNumber}
                            </span>
                            <span className="text-zinc-500">
                              {new Date(order.createdAt).toLocaleDateString(
                                "en-IN",
                                {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                },
                              )}
                            </span>
                          </div>

                          <div className="space-y-1 text-xs">
                            {order.items.map((item) => (
                              <div
                                key={item.key}
                                className="flex justify-between text-zinc-300"
                              >
                                <span className="truncate pr-2">
                                  {item.product.name} ({item.material.shortName}
                                  ) × {item.quantity}
                                </span>
                                <span className="font-mono text-zinc-200">
                                  {formatInr(item.unitPriceInr * item.quantity)}
                                </span>
                              </div>
                            ))}
                          </div>

                          {/* Foundry Tracking Stepper */}
                          <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3">
                            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                              <Truck className="h-3.5 w-3.5" />
                              <span className="capitalize">
                                Status: {order.status}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              {TRACKING_STEPS.map((st, idx) => {
                                const done = idx <= currentStepIdx;
                                return (
                                  <div
                                    key={st.id}
                                    className="flex flex-1 flex-col items-center gap-1"
                                  >
                                    <div
                                      className={`h-1.5 w-full rounded-full ${
                                        done ? "bg-amber-500" : "bg-zinc-800"
                                      }`}
                                    />
                                    <span
                                      className={`text-[9px] ${
                                        done ? "text-zinc-200" : "text-zinc-600"
                                      }`}
                                    >
                                      {st.label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="flex items-center justify-between border-t border-zinc-800/80 pt-2 text-xs">
                            <span className="text-zinc-400">
                              Delivering to {order.address.city}
                            </span>
                            <div className="flex items-center gap-3">
                              <Link
                                href={`/track?order=${encodeURIComponent(order.orderNumber)}`}
                                className="text-[11px] font-medium text-amber-400 hover:underline"
                              >
                                Full Tracking →
                              </Link>
                              <span className="font-mono text-sm font-bold text-zinc-100">
                                {formatInr(order.totalInr)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {activeTab === "addresses" && (
                <div className="space-y-3">
                  <Link
                    href="/addresses/new"
                    onClick={onClose}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 py-2.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>+ Add New Delivery Address</span>
                  </Link>
                  {addresses.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <MapPin className="h-10 w-10 text-zinc-600" />
                      <p className="mt-3 text-sm font-medium text-zinc-300">
                        No saved addresses yet
                      </p>
                      <p className="mt-1 max-w-xs text-xs text-zinc-500">
                        Addresses added during checkout will be saved here for
                        one-tap reuse.
                      </p>
                    </div>
                  ) : (
                    addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 text-xs"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-zinc-100">
                              {addr.fullName}
                            </span>
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                              {addr.label}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveAddress(addr.id)}
                            aria-label="Delete address"
                            className="text-zinc-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-1.5 text-zinc-300">
                          {addr.addressLine1}, {addr.city}, {addr.state} —{" "}
                          <span className="font-mono">{addr.pincode}</span>
                        </p>
                        <p className="mt-1 text-zinc-400">{addr.mobile}</p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === "settings" && (
                <div className="space-y-5 text-xs">
                  <div className="space-y-2">
                    <label className="block font-semibold text-zinc-300">
                      Display Name
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        className="h-9 flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (nameDraft.trim()) {
                            onUpdateUserName(nameDraft.trim());
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 font-semibold text-zinc-950 hover:bg-amber-400"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block font-semibold text-zinc-300">
                      Default Preview Material
                    </label>
                    <select
                      value={preferredMaterialId}
                      onChange={(e) =>
                        onChangePreferredMaterial(e.target.value as MaterialId)
                      }
                      className="h-9 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                    >
                      {MATERIALS.map((m) => (
                        <option key={m.id} value={m.id} className="bg-zinc-950">
                          {m.name} {m.isDefault ? "(Default)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2.5 border-t border-zinc-800 pt-4">
                    <span className="block font-semibold text-zinc-300">
                      Order &amp; Foundry Notifications
                    </span>
                    <label className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-2.5">
                      <span className="text-zinc-300">
                        SMS Casting &amp; Dispatch Alerts
                      </span>
                      <input
                        type="checkbox"
                        checked={settings.smsUpdates}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            smsUpdates: e.target.checked,
                          })
                        }
                        className="accent-amber-500"
                      />
                    </label>
                    <label className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-2.5">
                      <span className="text-zinc-300">
                        Email Invoices &amp; New Drops
                      </span>
                      <input
                        type="checkbox"
                        checked={settings.emailUpdates}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            emailUpdates: e.target.checked,
                          })
                        }
                        className="accent-amber-500"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Help & Support Footer Link */}
            <div className="border-t border-zinc-800 bg-zinc-950 px-5 py-3.5">
              <Link
                href="/support"
                onClick={onClose}
                className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-amber-500/50 hover:text-amber-300"
              >
                <span className="inline-flex items-center gap-2">
                  <LifeBuoy className="h-4 w-4 text-amber-400" />
                  <span>Help &amp; Support (Tickets, Chat &amp; FAQs)</span>
                </span>
                <span className="text-[11px] text-zinc-400">Open →</span>
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
