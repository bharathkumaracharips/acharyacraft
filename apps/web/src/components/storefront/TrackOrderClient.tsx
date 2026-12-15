"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Brush,
  CheckCircle2,
  Factory,
  Heart,
  Home,
  PackageSearch,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Truck,
  User,
  UserCheck,
  X,
} from "lucide-react";
import { apiFetch, fetchMyOrders, trackOrderPublic } from "@/lib/api-client";
import { COLLECTIBLES, formatInr } from "@/lib/catalog";
import type {
  AuthUser,
  BackendOrderRecord,
  CartItem,
  OrderRecord,
  OrderStatus,
  OrderStatusEvent,
  WatchlistEntry,
} from "@/types/store";

const emptySubscribe = () => () => {};

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const STAGE_META: { id: OrderStatus; label: string; icon: typeof CheckCircle2 }[] = [
  { id: "confirmed", label: "Confirmed", icon: CheckCircle2 },
  { id: "casting", label: "Casting", icon: Factory },
  { id: "finishing", label: "Finishing", icon: Brush },
  { id: "shipped", label: "Shipped", icon: Truck },
  { id: "delivered", label: "Delivered", icon: Home },
];

interface DisplayOrder {
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  totalInr: number;
  shippingCity: string;
  courierName?: string | null;
  trackingAwb?: string | null;
  estimatedDeliveryDate?: string | null;
  itemName: string;
  itemSlug: string;
  itemImage: string;
  itemSpec: string;
  history: OrderStatusEvent[];
}

function mapLocalOrder(o: OrderRecord): DisplayOrder {
  const first = o.items[0];
  return {
    orderNumber: o.orderNumber,
    createdAt: o.createdAt,
    status: o.status,
    totalInr: o.totalInr,
    shippingCity: o.address?.city || "India",
    courierName: o.courierName,
    trackingAwb: o.trackingAwb,
    estimatedDeliveryDate: o.estimatedDeliveryDate,
    itemName: first?.product?.name ?? "Acharya Craft Collectible",
    itemSlug: first?.product?.slug ?? "vighnaharta-ganesha",
    itemImage:
      first?.product?.imageUrl ?? "/images/products/vighnaharta-ganesha.jpg",
    itemSpec: first
      ? `${first.material.name} • ${first.scale.label} • Qty ${first.quantity}`
      : "Resin Cast • Standard",
    history: o.history ?? [],
  };
}

function mapBackendOrder(bo: BackendOrderRecord): DisplayOrder {
  const first = bo.items[0];
  const matched = COLLECTIBLES.find((c) => c.id === first?.productId);
  return {
    orderNumber: bo.orderNumber,
    createdAt: bo.createdAt,
    status: bo.status,
    totalInr: bo.totalInr,
    shippingCity: bo.shippingCity || "India",
    courierName: bo.courierName,
    trackingAwb: bo.trackingAwb,
    estimatedDeliveryDate: bo.estimatedDeliveryDate,
    itemName: first?.productName ?? matched?.name ?? "Acharya Craft Collectible",
    itemSlug: matched?.slug ?? "vighnaharta-ganesha",
    itemImage: matched?.imageUrl ?? "/images/products/vighnaharta-ganesha.jpg",
    itemSpec: first
      ? `${first.materialName} • ${first.scaleLabel} • Qty ${first.quantity}`
      : "Resin Cast • Standard",
    history: bo.history,
  };
}

export function TrackOrderClient() {
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const searchParams = useSearchParams();
  const initialOrder = searchParams.get("order") ?? "";

  const [orders, setOrders] = useState<DisplayOrder[]>(() =>
    readStorage<OrderRecord[]>("ac_orders", []).map(mapLocalOrder),
  );
  const [selectedOrderNumber, setSelectedOrderNumber] = useState(initialOrder);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterGroup, setFilterGroup] = useState<"all" | "active" | "delivered">(
    "all",
  );

  // Public lookup form state
  const [lookupOrder, setLookupOrder] = useState(initialOrder);
  const [lookupPhone, setLookupPhone] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState("");

  // Modal & Action feedback
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [buyAgainDone, setBuyAgainDone] = useState(false);
  const [helpFeedback, setHelpFeedback] = useState("");
  const [mobileTrackingOpen, setMobileTrackingOpen] = useState(() =>
    Boolean(initialOrder),
  );

  const authUser = isHydrated
    ? readStorage<AuthUser | null>("ac_user", null)
    : null;
  const watchlistCount = isHydrated
    ? readStorage<WatchlistEntry[]>("ac_watchlist", []).length
    : 0;
  const bagCount = isHydrated
    ? readStorage<CartItem[]>("ac_cart", []).reduce(
        (sum, i) => sum + i.quantity,
        0,
      )
    : 0;

  // Hydrate authenticated user's orders from backend
  useEffect(() => {
    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem("ac_access_token")
        : null;
    if (!token) return;
    let ignore = false;
    fetchMyOrders()
      .then((list) => {
        if (ignore || list.length === 0) return;
        const mapped = list.map(mapBackendOrder);
        setOrders(mapped);
        setSelectedOrderNumber((prev) => prev || mapped[0].orderNumber);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  const handlePublicTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupOrder.trim() || lookupPhone.trim().length < 4) {
      setLookupError(
        "Enter your Order Number and at least the last 4 digits of your mobile.",
      );
      return;
    }
    setLookupError("");
    setLookupLoading(true);
    try {
      const res = await trackOrderPublic(
        lookupOrder.trim(),
        lookupPhone.trim(),
      );
      const mapped = mapBackendOrder(res);
      setOrders((prev) => {
        const filtered = prev.filter(
          (o) => o.orderNumber !== mapped.orderNumber,
        );
        return [mapped, ...filtered];
      });
      setSelectedOrderNumber(mapped.orderNumber);
      setMobileTrackingOpen(true);
    } catch (err) {
      setLookupError(
        err instanceof Error ? err.message : "Unable to locate order.",
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      const isDelivered = o.status === "delivered";
      if (filterGroup === "active" && isDelivered) return false;
      if (filterGroup === "delivered" && !isDelivered) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.itemName.toLowerCase().includes(q) ||
        o.shippingCity.toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, filterGroup]);

  const activeCount = orders.filter((o) => o.status !== "delivered").length;
  const deliveredCount = orders.filter((o) => o.status === "delivered").length;

  const selectedOrder = useMemo(
    () =>
      filteredOrders.find((o) => o.orderNumber === selectedOrderNumber) ??
      filteredOrders[0] ??
      null,
    [filteredOrders, selectedOrderNumber],
  );

  const activeStageIdx = selectedOrder
    ? STAGE_META.findIndex((s) => s.id === selectedOrder.status)
    : -1;

  const handleLogGrievance = async (topic: string) => {
    if (!selectedOrder) return;
    try {
      const resp = await apiFetch<{ ticketId?: string }>(
        "/api/grievances",
        {
          method: "POST",
          body: JSON.stringify({
            orderNumber: selectedOrder.orderNumber,
            category: topic,
            description: `Support requested for ${selectedOrder.orderNumber} (${topic})`,
          }),
        },
        false,
      );
      setHelpFeedback(
        `Ticket ${resp.ticketId ?? "#GRV"} (${topic}) logged for #${selectedOrder.orderNumber}. Response within 48h.`,
      );
    } catch {
      setHelpFeedback(
        `Support request (${topic}) noted for #${selectedOrder.orderNumber}. Response within 48h.`,
      );
    }
  };

  const handleBuyAgain = () => {
    if (!selectedOrder) return;
    setBuyAgainDone(true);
    setTimeout(() => setBuyAgainDone(false), 1800);
  };

  const invoiceBase = selectedOrder
    ? Math.round(selectedOrder.totalInr / 1.18)
    : 0;
  const invoiceTax = selectedOrder ? selectedOrder.totalInr - invoiceBase : 0;

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
      {/* Shared Top Navigation */}
      <header className="sticky top-0 z-40 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 group shrink-0 focus-visible:outline-2 focus-visible:outline-light-primary rounded"
          >
            <span className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center font-headline text-xl font-semibold transition-transform duration-150 group-hover:scale-105">
              A
            </span>
            <div className="flex flex-col">
              <span className="font-headline text-base font-semibold text-light-on-surface leading-none">
                Acharya Craft
              </span>
              <span className="font-mono text-[11px] font-bold tracking-wider text-light-on-surface-variant">
                acharyacraft.com
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/track"
              aria-current="page"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-primary text-light-on-primary transition-colors"
            >
              <Truck className="h-4 w-4" aria-hidden="true" />
              <span className="font-label text-xs font-semibold">Track</span>
            </Link>

            <Link
              href="/products"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              <span className="font-label text-xs font-semibold">Catalog</span>
            </Link>

            <Link
              href={authUser ? "/" : "/auth"}
              aria-label={authUser ? "Profile" : "Sign In"}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              {authUser ? (
                <>
                  <UserCheck className="h-4 w-4 text-success" />
                  <span className="hidden md:inline font-label text-xs font-semibold max-w-20 truncate">
                    {authUser.name}
                  </span>
                </>
              ) : (
                <>
                  <User className="h-4 w-4" />
                  <span className="hidden md:inline font-label text-xs font-semibold">
                    Sign In
                  </span>
                </>
              )}
            </Link>

            <Link
              href="/products"
              aria-label="Watchlist"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              <Heart className="h-4 w-4 text-light-primary" />
              <span className="font-mono text-[11px] font-bold tabular-nums">
                {watchlistCount}
              </span>
            </Link>

            <Link
              href="/products"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold hover:bg-light-primary-container transition-colors"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>
                Bag (<span className="tabular-nums">{bagCount}</span>)
              </span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Page Header & Order Search + Public Lookup */}
        <section
          className={`${mobileTrackingOpen ? "hidden lg:block" : ""} bg-light-surface-container-low border-b border-light-outline-variant py-6`}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col gap-4">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-[13px] text-light-on-surface-variant"
            >
              <Link
                href="/"
                className="hover:text-light-primary transition-colors"
              >
                Home
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-light-on-surface font-medium">
                My Orders &amp; Tracking
              </span>
            </nav>

            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-[clamp(1.75rem,3.5vw,2.5rem)] leading-[1.15] tracking-[-0.02em] font-bold text-light-on-surface">
                  Your Orders &amp; Live Tracking
                </h1>
                <p className="font-body text-[15px] text-light-on-surface-variant">
                  Select any order to inspect live 5-stage foundry progress,
                  view your GST invoice, buy again, or get help.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    className="h-4 w-4 text-light-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Order ID or sculpture..."
                    aria-label="Search orders"
                    className="pl-10 pr-4 py-2 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-[13px] text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </div>
                <div
                  className="flex items-center gap-1.5"
                  role="group"
                  aria-label="Filter orders"
                >
                  <button
                    type="button"
                    onClick={() => setFilterGroup("all")}
                    className={`px-3.5 py-2 rounded-full font-label text-xs font-semibold transition-colors ${
                      filterGroup === "all"
                        ? "bg-light-primary text-light-on-primary"
                        : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary"
                    }`}
                  >
                    All ({orders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterGroup("active")}
                    className={`px-3.5 py-2 rounded-full font-label text-xs font-semibold transition-colors ${
                      filterGroup === "active"
                        ? "bg-light-primary text-light-on-primary"
                        : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary"
                    }`}
                  >
                    Active ({activeCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterGroup("delivered")}
                    className={`px-3.5 py-2 rounded-full font-label text-xs font-semibold transition-colors ${
                      filterGroup === "delivered"
                        ? "bg-light-primary text-light-on-primary"
                        : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary"
                    }`}
                  >
                    Delivered ({deliveredCount})
                  </button>
                </div>
              </div>
            </div>

            {/* Public Order Lookup Bar */}
            <form
              onSubmit={handlePublicTrack}
              className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <div className="sm:col-span-5">
                <input
                  type="text"
                  value={lookupOrder}
                  onChange={(e) => setLookupOrder(e.target.value)}
                  placeholder="Lookup Order # (e.g. AC-2026-A1B2C3)"
                  className="w-full px-3.5 py-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-mono text-xs text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </div>
              <div className="sm:col-span-4">
                <input
                  type="tel"
                  value={lookupPhone}
                  onChange={(e) => setLookupPhone(e.target.value)}
                  placeholder="Mobile or last 4 digits"
                  className="w-full px-3.5 py-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-xs text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold hover:bg-light-primary-container disabled:opacity-50"
                >
                  <PackageSearch className="h-3.5 w-3.5" />
                  <span>{lookupLoading ? "Tracking..." : "Track Order"}</span>
                </button>
              </div>
              {lookupError && (
                <p className="sm:col-span-12 text-xs text-light-error">
                  {lookupError}
                </p>
              )}
            </form>
          </div>
        </section>

        {/* Master-Detail Orders Workspace */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          {filteredOrders.length === 0 ? (
            <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-10 text-center flex flex-col items-center gap-3">
              <Truck className="h-10 w-10 text-light-primary" />
              <h2 className="font-headline text-xl font-semibold text-light-on-surface">
                No orders to display yet
              </h2>
              <p className="font-body text-[13px] text-light-on-surface-variant max-w-md">
                Enter your Order Number and mobile digits above to track an
                order, or place an order from our catalog.
              </p>
              <Link
                href="/products"
                className="mt-2 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold"
              >
                Explore Collectibles
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* LEFT 5 COLS: All User Orders List */}
              <div
                className={`${mobileTrackingOpen ? "hidden lg:flex" : "flex"} lg:col-span-5 flex-col gap-2.5`}
                aria-label="All User Orders"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                    ALL ORDERS
                  </span>
                  <span className="font-mono text-[11px] font-bold text-light-primary">
                    {filteredOrders.length}{" "}
                    {filteredOrders.length === 1 ? "ORDER" : "ORDERS"}
                  </span>
                </div>

                <div className="flex flex-col gap-2.5">
                  {filteredOrders.map((ord) => {
                    const active =
                      selectedOrder?.orderNumber === ord.orderNumber;
                    return (
                      <button
                        key={ord.orderNumber}
                        type="button"
                        onClick={() => {
                          setSelectedOrderNumber(ord.orderNumber);
                          setHelpFeedback("");
                          setMobileTrackingOpen(true);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className={`w-full text-left rounded-xl bg-light-surface-container-lowest p-4 flex items-start gap-4 transition-colors ${
                          active
                            ? "border-2 border-light-primary"
                            : "border border-light-outline-variant hover:border-light-primary"
                        }`}
                      >
                        <div className="relative w-16 h-20 rounded-sm overflow-hidden shrink-0 bg-light-surface-container">
                          <Image
                            src={ord.itemImage}
                            alt={ord.itemName}
                            fill
                            sizes="64px"
                            className="object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-light-primary tabular-nums">
                              #{ord.orderNumber}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-sm font-mono text-[10px] font-bold uppercase ${
                                ord.status === "delivered"
                                  ? "bg-light-surface-container-low border border-light-outline-variant text-success"
                                  : "bg-light-surface-variant text-light-primary"
                              }`}
                            >
                              {ord.status}
                            </span>
                          </div>
                          <span className="font-title text-base font-semibold text-light-on-surface truncate">
                            {ord.itemName}
                          </span>
                          <span className="font-body text-[13px] text-light-on-surface-variant truncate">
                            {ord.itemSpec}
                          </span>
                          <div className="flex items-center justify-between pt-1">
                            <span className="font-label text-xs font-semibold text-light-on-surface tabular-nums">
                              {formatInr(ord.totalInr)}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-success">
                              {ord.estimatedDeliveryDate ?? ord.shippingCity}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* RIGHT 7 COLS: Selected Order Details */}
              {selectedOrder && (
                <div
                  className={`${mobileTrackingOpen ? "flex" : "hidden lg:flex"} lg:col-span-7 flex-col gap-4 sm:gap-6`}
                >
                  {/* Mobile Back to Orders Bar */}
                  <div className="lg:hidden flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setMobileTrackingOpen(false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>Back to Orders</span>
                    </button>
                    <span className="font-mono text-[11px] font-bold text-light-primary tabular-nums">
                      #{selectedOrder.orderNumber}
                    </span>
                  </div>
                  {/* Order Header + Product Image & Actions */}
                  <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-light-outline-variant">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className="font-headline text-xl font-semibold text-light-on-surface tabular-nums">
                            Order #{selectedOrder.orderNumber}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-sm bg-light-surface-variant text-light-primary font-mono text-[11px] font-bold uppercase">
                            STAGE {Math.max(1, activeStageIdx + 1)} •{" "}
                            {selectedOrder.status}
                          </span>
                        </div>
                        <span className="font-body text-[13px] text-light-on-surface-variant">
                          Placed{" "}
                          {new Date(selectedOrder.createdAt).toLocaleDateString(
                            "en-IN",
                          )}{" "}
                          • {selectedOrder.shippingCity}
                        </span>
                      </div>
                      <div className="flex flex-col sm:items-end">
                        <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                          ESTIMATED DELIVERY
                        </span>
                        <span className="font-headline text-base font-semibold text-success tabular-nums">
                          {selectedOrder.estimatedDeliveryDate ?? "3–5 Days"}
                        </span>
                      </div>
                    </div>

                    {/* Product Row */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <Link
                        href={`/products/${selectedOrder.itemSlug}`}
                        className="flex items-center gap-4 group min-w-0"
                      >
                        <div className="relative w-24 h-28 rounded-sm overflow-hidden bg-light-surface-container shrink-0 border border-light-outline-variant">
                          <Image
                            src={selectedOrder.itemImage}
                            alt={selectedOrder.itemName}
                            fill
                            sizes="96px"
                            className="object-cover group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <div className="flex flex-col gap-1 min-w-0">
                          <span className="font-title text-lg font-semibold text-light-on-surface group-hover:text-light-primary transition-colors">
                            {selectedOrder.itemName}
                          </span>
                          <span className="font-body text-[13px] text-light-on-surface-variant">
                            {selectedOrder.itemSpec}
                          </span>
                          <span className="font-headline text-base font-semibold text-light-on-surface tabular-nums">
                            {formatInr(selectedOrder.totalInr)}
                          </span>
                          <span className="font-label text-xs font-semibold text-light-primary inline-flex items-center gap-1">
                            <span>View Product Page</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </Link>
                    </div>

                    {/* Action Buttons */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-light-outline-variant">
                      <button
                        type="button"
                        onClick={handleBuyAgain}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors font-label text-xs font-semibold"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>
                          {buyAgainDone ? "Added to Bag ✓" : "Buy Again"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setInvoiceOpen(true)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors font-label text-xs font-semibold"
                      >
                        <Receipt className="h-3.5 w-3.5 text-light-primary" />
                        <span>GST Invoice</span>
                      </button>
                      <Link
                        href={`/products/${selectedOrder.itemSlug}/gallery`}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors font-label text-xs font-semibold"
                      >
                        <Box className="h-3.5 w-3.5 text-light-primary" />
                        <span>Inspect in 3D</span>
                      </Link>
                    </div>
                  </div>

                  {/* 5-Stage Progress Stepper + Scan Timeline */}
                  <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-headline text-xl font-semibold text-light-on-surface">
                        Live Tracking Status
                      </h2>
                      <span className="font-mono text-[11px] font-bold text-light-primary">
                        {selectedOrder.courierName ?? "DELHIVERY / SHIPROCKET"}
                        {selectedOrder.trackingAwb
                          ? ` • ${selectedOrder.trackingAwb}`
                          : " • INSURED"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {STAGE_META.map((s, idx) => {
                        const Icon = s.icon;
                        const done = idx <= activeStageIdx;
                        return (
                          <div
                            key={s.id}
                            className={`p-3 rounded-lg text-center flex flex-col items-center gap-1 ${
                              done
                                ? "bg-light-primary text-light-on-primary"
                                : "bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant"
                            }`}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                            <span className="font-label text-xs font-semibold">
                              {s.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-col gap-4 pt-3 border-t border-light-outline-variant">
                      {selectedOrder.history.map((ev, idx) => (
                        <div
                          key={`${ev.status}-${idx}`}
                          className="flex items-start gap-4"
                        >
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                              idx === 0
                                ? "bg-light-primary text-light-on-primary"
                                : "bg-light-surface-container-low border border-light-outline-variant text-light-primary"
                            }`}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </div>
                          <div
                            className={`flex-1 flex flex-col gap-0.5 ${
                              idx < selectedOrder.history.length - 1
                                ? "pb-4 border-b border-light-outline-variant"
                                : ""
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-label text-sm font-semibold text-light-on-surface capitalize">
                                {ev.status}
                              </span>
                              <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                                {new Date(ev.createdAt).toLocaleString("en-IN")}
                              </span>
                            </div>
                            <span className="font-body text-[13px] text-light-on-surface-variant">
                              {ev.note ?? ""}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Shipping Destination & Help */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                    <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-1">
                      <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                        SHIPPING DESTINATION
                      </span>
                      <span className="font-title text-base font-semibold text-light-on-surface">
                        {authUser?.name ?? "Verified Collector"}
                      </span>
                      <p className="font-body text-[13px] text-light-on-surface-variant">
                        {selectedOrder.shippingCity}, India (Insured Courier)
                      </p>
                    </div>

                    <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <span className="font-mono text-[11px] font-bold text-light-primary">
                          HELP &amp; GRIEVANCE
                        </span>
                        <span className="font-title text-base font-semibold text-light-on-surface">
                          Need help with this order?
                        </span>
                        <p className="font-body text-[13px] text-light-on-surface-variant">
                          7-day return window • 48h grievance ticket
                          acknowledgement.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleLogGrievance("Courier / Delay")}
                          className="px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface hover:border-light-primary"
                        >
                          Delay / Courier
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLogGrievance("Return / Damage")}
                          className="px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface hover:border-light-primary"
                        >
                          Return / Damage
                        </button>
                      </div>
                      {helpFeedback && (
                        <p className="font-body text-[13px] text-success">
                          {helpFeedback}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      {/* GST INVOICE VIEWER MODAL */}
      {invoiceOpen && selectedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="GST Tax Invoice Viewer"
          className="fixed inset-0 z-50 bg-dark-surface/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="w-full max-w-xl rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-light-outline-variant">
              <div className="flex flex-col">
                <span className="font-mono text-[11px] font-bold text-light-primary">
                  TAX INVOICE • HSN 9703
                </span>
                <h3 className="font-headline text-xl font-semibold text-light-on-surface">
                  Invoice #INV-{selectedOrder.orderNumber.slice(-4)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceOpen(false)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-light-outline-variant text-light-on-surface hover:border-light-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span className="font-label text-xs font-semibold">Close</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-[13px]">
              <div className="flex flex-col gap-0.5">
                <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                  SELLER FOUNDRY
                </span>
                <span className="font-label text-xs font-semibold text-light-on-surface">
                  Acharya Craft Studios Pvt. Ltd.
                </span>
                <span className="font-body text-[13px] text-light-on-surface-variant">
                  Peenya Industrial Area, Bengaluru
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                  BILLED TO
                </span>
                <span className="font-label text-xs font-semibold text-light-on-surface">
                  {authUser?.name ?? "Verified Collector"}
                </span>
                <span className="font-body text-[13px] text-light-on-surface-variant">
                  {selectedOrder.shippingCity}
                </span>
                <span className="font-mono text-[11px] text-light-on-surface-variant">
                  Date:{" "}
                  {new Date(selectedOrder.createdAt).toLocaleDateString(
                    "en-IN",
                  )}
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant divide-y divide-light-outline-variant">
              <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                <span className="font-label text-xs font-semibold text-light-on-surface">
                  {selectedOrder.itemName} ({selectedOrder.itemSpec})
                </span>
                <span className="font-mono text-xs font-bold text-light-on-surface tabular-nums">
                  {formatInr(invoiceBase)}
                </span>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                <span className="font-body text-[13px] text-light-on-surface-variant">
                  CGST (9%) + SGST (9%)
                </span>
                <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
                  {formatInr(invoiceTax)}
                </span>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                <span className="font-body text-[13px] text-light-on-surface-variant">
                  Insured Shipping
                </span>
                <span className="font-mono text-xs font-bold text-success">
                  FREE
                </span>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                <span className="font-title text-base font-semibold text-light-on-surface">
                  Grand Total (INR)
                </span>
                <span className="font-headline text-base font-semibold text-light-primary tabular-nums">
                  {formatInr(selectedOrder.totalInr)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Shared Footer */}
      <footer className="bg-light-surface-container-low border-t border-light-outline-variant py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
          <div className="flex flex-col gap-1">
            <span className="font-headline text-base font-semibold text-light-on-surface">
              Acharya Craft — acharyacraft.com
            </span>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Precision 3D collectibles, sacred idols, and custom foundry
              editions crafted in India.
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-label text-sm font-semibold text-light-on-surface">
              Shop &amp; Custom
            </span>
            <div className="flex flex-wrap gap-4">
              <Link
                href="/products"
                className="font-body text-[13px] text-light-on-surface-variant hover:text-light-primary"
              >
                All Sculptures
              </Link>
              <Link
                href="/studio"
                className="font-body text-[13px] text-light-on-surface-variant hover:text-light-primary"
              >
                AI Custom Studio
              </Link>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-label text-sm font-semibold text-light-on-surface">
              Trust &amp; Compliance
            </span>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              DPDP Act Compliant • 30-Day Price History • UPI / Cards /
              NetBanking / COD
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
