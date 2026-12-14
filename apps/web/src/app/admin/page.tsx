"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BadgePercent,
  Box,
  Database,
  Gift,
  IndianRupee,
  PackageCheck,
  Plus,
  RefreshCw,
  Truck,
  Users,
} from "lucide-react";
import { formatInr } from "@/lib/catalog";

interface AdminOrderSummary {
  orderNumber: string;
  customerName: string;
  shippingCity: string;
  status: string;
  totalInr: number;
  courierName?: string | null;
  trackingAwb?: string | null;
  createdAt: string;
}

interface AdminPromotion {
  id: string;
  code: string;
  title: string;
  discountType: string;
  discountValue: number;
  minOrderInr: number;
  usedCount: number;
  isActive: boolean;
}

interface AdminGiftCard {
  id: string;
  code: string;
  initialBalanceInr: number;
  remainingBalanceInr: number;
  isActive: boolean;
}

interface AdminOverview {
  totalRevenueInr: number;
  totalOrders: number;
  activeProducts: number;
  totalCustomers: number;
  orders: AdminOrderSummary[];
  promotions: AdminPromotion[];
  giftCards: AdminGiftCard[];
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  // Promo form
  const [promoCode, setPromoCode] = useState("");
  const [promoTitle, setPromoTitle] = useState("");
  const [promoType, setPromoType] = useState<"percent" | "fixed_inr">(
    "percent",
  );
  const [promoValue, setPromoValue] = useState("10");
  const [promoMinOrder, setPromoMinOrder] = useState("999");

  // Gift card form
  const [gcCode, setGcCode] = useState("");
  const [gcBalance, setGcBalance] = useState("1000");

  // Order status update modal state
  const [editingOrder, setEditingOrder] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState("casting");
  const [courierName, setCourierName] = useState("BlueDart");
  const [trackingAwb, setTrackingAwb] = useState("");
  const [statusNote, setStatusNote] = useState("");

  useEffect(() => {
    let ignore = false;
    fetch("/api/dev/admin/overview")
      .then(async (resp) => {
        const json = (await resp.json()) as AdminOverview & { error?: string };
        if (!resp.ok) throw new Error(json.error ?? "Failed to load admin");
        return json;
      })
      .then((overview) => {
        if (!ignore) {
          setError("");
          setData(overview);
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(
            err instanceof Error
              ? err.message
              : "Cannot reach Rust API (`make dev-api`).",
          );
        }
      });
    return () => {
      ignore = true;
    };
  }, [refreshTick]);

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage("");
    try {
      const resp = await fetch("/api/dev/promotions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: promoCode,
          title: promoTitle,
          discountType: promoType,
          discountValue: Number(promoValue),
          minOrderInr: Number(promoMinOrder),
        }),
      });
      if (!resp.ok) throw new Error("Failed to create promotion");
      setPromoCode("");
      setPromoTitle("");
      setStatusMessage("Promotion created.");
      setRefreshTick((t) => t + 1);
    } catch {
      setStatusMessage("Could not create promotion (check unique code).");
    }
  };

  const handleCreateGiftCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage("");
    try {
      const resp = await fetch("/api/dev/gift-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: gcCode,
          balanceInr: Number(gcBalance),
        }),
      });
      if (!resp.ok) throw new Error("Failed to issue gift card");
      setGcCode("");
      setStatusMessage("Gift card issued.");
      setRefreshTick((t) => t + 1);
    } catch {
      setStatusMessage("Could not issue gift card.");
    }
  };

  const handleUpdateOrderStatus = async (orderNumber: string) => {
    setStatusMessage("");
    try {
      const resp = await fetch(
        `/api/dev/orders/${encodeURIComponent(orderNumber)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: nextStatus,
            note: statusNote || `Order moved to ${nextStatus}`,
            courierName: nextStatus === "shipped" ? courierName : undefined,
            trackingAwb:
              nextStatus === "shipped" && trackingAwb.trim()
                ? trackingAwb.trim()
                : undefined,
          }),
        },
      );
      if (!resp.ok) throw new Error("Update failed");
      setEditingOrder(null);
      setTrackingAwb("");
      setStatusNote("");
      setStatusMessage(`Updated #${orderNumber} → ${nextStatus}`);
      setRefreshTick((t) => t + 1);
    } catch {
      setStatusMessage(`Failed to update #${orderNumber}.`);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Storefront</span>
            </Link>
            <h1 className="text-sm font-semibold tracking-wide text-zinc-100">
              ACHARYA CRAFT · Admin Console
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/admin/db"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            >
              <Database className="h-3.5 w-3.5 text-amber-400" />
              <span>DB Inspector</span>
            </Link>
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-300">
            {error}
          </div>
        )}
        {statusMessage && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            {statusMessage}
          </div>
        )}

        {data && (
          <>
            {/* KPIs */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <IndianRupee className="h-4 w-4 text-amber-400" />
                  <span>Total Revenue</span>
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-zinc-50">
                  {formatInr(data.totalRevenueInr)}
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <PackageCheck className="h-4 w-4 text-emerald-400" />
                  <span>Total Orders</span>
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-zinc-50">
                  {data.totalOrders}
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <Box className="h-4 w-4 text-sky-400" />
                  <span>Active SKUs</span>
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-zinc-50">
                  {data.activeProducts}
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <Users className="h-4 w-4 text-purple-400" />
                  <span>Verified Collectors</span>
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-zinc-50">
                  {data.totalCustomers}
                </div>
              </div>
            </div>

            {/* Orders & Fulfillment Board */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                <Truck className="h-4 w-4 text-amber-400" />
                <span>Orders &amp; Foundry Fulfillment</span>
              </div>

              {data.orders.length === 0 ? (
                <p className="mt-4 text-xs text-zinc-500">
                  No orders placed yet. Place an order from the storefront to
                  manage casting and shipping here.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-zinc-800 text-zinc-400">
                        <th className="py-2.5 pr-4">Order #</th>
                        <th className="py-2.5 pr-4">Customer</th>
                        <th className="py-2.5 pr-4">City</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 pr-4">Total</th>
                        <th className="py-2.5">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70">
                      {data.orders.map((ord) => (
                        <tr key={ord.orderNumber}>
                          <td className="py-3 pr-4 font-mono font-semibold text-amber-400">
                            {ord.orderNumber}
                          </td>
                          <td className="py-3 pr-4">{ord.customerName}</td>
                          <td className="py-3 pr-4 text-zinc-400">
                            {ord.shippingCity}
                          </td>
                          <td className="py-3 pr-4">
                            <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-medium uppercase text-zinc-200">
                              {ord.status}
                            </span>
                          </td>
                          <td className="py-3 pr-4 font-mono font-semibold">
                            {formatInr(ord.totalInr)}
                          </td>
                          <td className="py-3">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingOrder(
                                  editingOrder === ord.orderNumber
                                    ? null
                                    : ord.orderNumber,
                                )
                              }
                              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
                            >
                              Update Status
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {editingOrder && (
                <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-amber-500/40 bg-zinc-950 p-4 text-xs sm:grid-cols-4">
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                    className="h-9 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 text-zinc-100"
                  >
                    <option value="confirmed">confirmed</option>
                    <option value="casting">casting</option>
                    <option value="finishing">finishing</option>
                    <option value="shipped">shipped</option>
                    <option value="delivered">delivered</option>
                  </select>
                  <input
                    type="text"
                    value={courierName}
                    onChange={(e) => setCourierName(e.target.value)}
                    placeholder="Courier (e.g. BlueDart)"
                    className="h-9 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-zinc-100"
                  />
                  <input
                    type="text"
                    value={trackingAwb}
                    onChange={(e) => setTrackingAwb(e.target.value)}
                    placeholder="AWB Tracking # (optional)"
                    className="h-9 rounded-lg border border-zinc-800 bg-zinc-900 px-3 font-mono text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={() => void handleUpdateOrderStatus(editingOrder)}
                    className="h-9 rounded-lg bg-amber-500 font-semibold text-zinc-950 hover:bg-amber-400"
                  >
                    Save #{editingOrder}
                  </button>
                </div>
              )}
            </section>

            {/* Promotions & Gift Cards */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Promotions */}
              <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                  <BadgePercent className="h-4 w-4 text-amber-400" />
                  <span>Promotions &amp; Discount Codes</span>
                </div>

                <div className="space-y-2">
                  {data.promotions.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-amber-400">
                          {p.code}
                        </span>
                        <p className="text-zinc-400">{p.title}</p>
                      </div>
                      <div className="text-right font-mono text-zinc-200">
                        {p.discountType === "percent"
                          ? `${p.discountValue}%`
                          : formatInr(p.discountValue)}
                        <div className="text-[10px] text-zinc-500">
                          Used: {p.usedCount}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleCreatePromo}
                  className="grid grid-cols-2 gap-2 border-t border-zinc-800 pt-4 text-xs"
                >
                  <input
                    type="text"
                    required
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder="Code (e.g. DIWALI20)"
                    className="h-9 rounded-lg border border-zinc-800 bg-zinc-950 px-3 font-mono uppercase text-zinc-100"
                  />
                  <input
                    type="text"
                    required
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                    placeholder="Title"
                    className="h-9 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-zinc-100"
                  />
                  <select
                    value={promoType}
                    onChange={(e) =>
                      setPromoType(e.target.value as "percent" | "fixed_inr")
                    }
                    className="h-9 rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-zinc-100"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="fixed_inr">Fixed (₹)</option>
                  </select>
                  <input
                    type="number"
                    required
                    value={promoValue}
                    onChange={(e) => setPromoValue(e.target.value)}
                    placeholder="Value"
                    className="h-9 rounded-lg border border-zinc-800 bg-zinc-950 px-3 font-mono text-zinc-100"
                  />
                  <input
                    type="number"
                    value={promoMinOrder}
                    onChange={(e) => setPromoMinOrder(e.target.value)}
                    placeholder="Min Order ₹"
                    className="h-9 rounded-lg border border-zinc-800 bg-zinc-950 px-3 font-mono text-zinc-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-amber-500 font-semibold text-zinc-950 hover:bg-amber-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Promo</span>
                  </button>
                </form>
              </section>

              {/* Gift Cards */}
              <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                  <Gift className="h-4 w-4 text-amber-400" />
                  <span>Gift Cards</span>
                </div>

                <div className="space-y-2">
                  {data.giftCards.map((gc) => (
                    <div
                      key={gc.id}
                      className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-mono font-bold text-amber-400">
                        {gc.code}
                      </span>
                      <span className="font-mono text-zinc-200">
                        {formatInr(gc.remainingBalanceInr)} /{" "}
                        {formatInr(gc.initialBalanceInr)}
                      </span>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleCreateGiftCard}
                  className="grid grid-cols-3 gap-2 border-t border-zinc-800 pt-4 text-xs"
                >
                  <input
                    type="text"
                    required
                    value={gcCode}
                    onChange={(e) => setGcCode(e.target.value)}
                    placeholder="Code (e.g. AC-GIFT-1000)"
                    className="col-span-1 h-9 rounded-lg border border-zinc-800 bg-zinc-950 px-3 font-mono uppercase text-zinc-100"
                  />
                  <input
                    type="number"
                    required
                    value={gcBalance}
                    onChange={(e) => setGcBalance(e.target.value)}
                    placeholder="Balance ₹"
                    className="col-span-1 h-9 rounded-lg border border-zinc-800 bg-zinc-950 px-3 font-mono text-zinc-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-amber-500 font-semibold text-zinc-950 hover:bg-amber-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Issue Card</span>
                  </button>
                </form>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
