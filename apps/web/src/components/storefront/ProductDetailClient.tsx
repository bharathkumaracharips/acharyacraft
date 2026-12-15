"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Box,
  Brush,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Factory,
  Heart,
  Home,
  MapPin,
  MessageSquarePlus,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import { CheckoutModal } from "@/components/checkout/CheckoutModal";
import { CartDrawer } from "@/components/studio/CartDrawer";
import { CollectibleViewport3D } from "@/components/studio/CollectibleViewport3D";
import { toggleMyWatchlist, apiFetch } from "@/lib/api-client";
import {
  COLLECTIBLES,
  DEFAULT_MATERIAL_ID,
  DEFAULT_SCALE_ID,
  MATERIALS,
  SCALE_OPTIONS,
  calculateConfiguredPrice,
  calculateConfiguredWeight,
  formatInr,
} from "@/lib/catalog";
import { trackEvent } from "@/lib/telemetry";
import type {
  AuthUser,
  CartItem,
  CollectibleProduct,
  DeliveryAddress,
  MaterialId,
  OrderRecord,
  ScaleOptionId,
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

interface ProductDetailPayload {
  requestId: string;
  product: CollectibleProduct;
  disclosures: {
    hsnCode: string;
    countryOfOrigin: string;
    warrantyTerms: string;
    returnPolicyTerms: string;
    prior30DayLowestInr: number;
    stockCount: number;
  };
  similarProducts: { product: CollectibleProduct }[];
}

interface ServiceabilityPayload {
  pincode: string;
  serviceable: boolean;
  city?: string | null;
  state?: string | null;
  codEligible: boolean;
  estimatedDays?: number | null;
  leadTimeLabel?: string | null;
}

interface ProductReview {
  id: string;
  authorName: string;
  rating: number;
  materialId: string;
  title: string;
  comment: string;
  isVerifiedBuyer: boolean;
  createdAt: string;
}

interface ReviewsPayload {
  averageRating: number;
  totalReviews: number;
  reviews: ProductReview[];
}

const PBR_CLASS_MAP: Record<MaterialId, string> = {
  "resin-cast": "pbr-resin-cast",
  "resin-print": "pbr-8k-resin-print",
  "chola-bronze": "pbr-resin-cast",
  "cast-iron": "pbr-cast-iron",
  "sterling-silver": "pbr-sterling-silver-925",
  "gold-18k": "pbr-resin-cast",
  "gold-22k": "pbr-resin-cast",
};

const PRESET_ADDRESSES = [
  {
    id: "blr",
    label: "Home — 12th Main, Indiranagar, Bengaluru 560038",
    pincode: "560038",
  },
  {
    id: "mum",
    label: "Parents — Pali Hill, Bandra West, Mumbai 400050",
    pincode: "400050",
  },
  {
    id: "del",
    label: "Office — DLF Cyber City, Gurugram 122002",
    pincode: "122002",
  },
  {
    id: "hyd",
    label: "Studio — Jubilee Hills, Hyderabad 500033",
    pincode: "500033",
  },
];

const VIEW_THUMBS = [
  { id: "3d", label: "3D View", mode: "3d" as const },
  { id: "front", label: "Front", mode: "photo" as const },
  { id: "detail", label: "Detail", mode: "photo" as const },
  { id: "scale", label: "Scale", mode: "photo" as const },
];

export function ProductDetailClient() {
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const [data, setData] = useState<ProductDetailPayload | null>(null);
  const [reviewsData, setReviewsData] = useState<ReviewsPayload | null>(null);
  const [activeThumb, setActiveThumb] = useState("front");
  const [viewMode, setViewMode] = useState<"photo" | "3d">("photo");
  const [materialId, setMaterialId] = useState<MaterialId>(DEFAULT_MATERIAL_ID);
  const [scaleId, setScaleId] = useState<ScaleOptionId>(DEFAULT_SCALE_ID);
  const [tiltDeg, setTiltDeg] = useState({ x: 0, y: 0 });
  const [sheenKey, setSheenKey] = useState(0);
  const [error, setError] = useState("");

  // Cart, Watchlist, Auth & Checkout state
  const [cartItems, setCartItems] = useState<CartItem[]>(() =>
    readStorage<CartItem[]>("ac_cart", []),
  );
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() =>
    readStorage<WatchlistEntry[]>("ac_watchlist", []),
  );
  const [authUser, setAuthUser] = useState<AuthUser | null>(() =>
    readStorage<AuthUser | null>("ac_user", null),
  );
  const [savedAddresses, setSavedAddresses] = useState<DeliveryAddress[]>(() =>
    readStorage<DeliveryAddress[]>("ac_addresses", []),
  );
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [buyNowItems, setBuyNowItems] = useState<CartItem[] | null>(null);

  // Delivery Address & Serviceability
  const [selectedAddressKey, setSelectedAddressKey] = useState(
    () => savedAddresses[0]?.pincode ?? PRESET_ADDRESSES[0].pincode,
  );
  const [serviceability, setServiceability] =
    useState<ServiceabilityPayload | null>(null);

  // Write Review state
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("ac_cart", JSON.stringify(cartItems));
    } catch {
      // Ignore
    }
  }, [cartItems]);

  useEffect(() => {
    try {
      localStorage.setItem("ac_watchlist", JSON.stringify(watchlist));
    } catch {
      // Ignore
    }
  }, [watchlist]);

  useEffect(() => {
    if (!slug) return;
    let ignore = false;

    Promise.all([
      fetch(`/api/products/${encodeURIComponent(slug)}`).then(async (resp) => {
        const isJson = resp.headers
          .get("content-type")
          ?.includes("application/json");
        if (!isJson) {
          throw new Error(
            resp.ok
              ? "Invalid response from catalog API"
              : `Catalog API unavailable (${resp.status})`,
          );
        }
        const json = (await resp.json()) as ProductDetailPayload & {
          error?: string;
        };
        if (!resp.ok) throw new Error(json.error ?? "Product not found");
        return json;
      }),
      fetch(`/api/products/${encodeURIComponent(slug)}/reviews`)
        .then((r) => (r.ok ? (r.json() as Promise<ReviewsPayload>) : null))
        .catch(() => null),
    ])
      .then(([payload, rev]) => {
        if (ignore) return;
        const fallbackImg =
          COLLECTIBLES.find((c) => c.id === payload.product.id)?.imageUrl ??
          null;
        payload.product.imageUrl = payload.product.imageUrl ?? fallbackImg;
        payload.similarProducts = payload.similarProducts.map((sp) => ({
          ...sp,
          product: {
            ...sp.product,
            imageUrl:
              sp.product.imageUrl ??
              COLLECTIBLES.find((c) => c.id === sp.product.id)?.imageUrl ??
              null,
          },
        }));
        setData(payload);
        if (rev) setReviewsData(rev);
        if (!payload.product.imageUrl) {
          setViewMode("3d");
          setActiveThumb("3d");
        }
        void trackEvent("product_view", {
          sku: payload.product.sku,
          category_path: payload.product.category,
          price: payload.product.basePriceInr,
          in_stock: payload.disclosures.stockCount > 0,
          referrer_request_id: payload.requestId,
        });
      })
      .catch((err) => {
        if (ignore) return;
        const fallbackProduct = COLLECTIBLES.find((c) => c.slug === slug);
        if (fallbackProduct) {
          const similar = COLLECTIBLES.filter(
            (c) => c.slug !== slug && c.category === fallbackProduct.category,
          )
            .slice(0, 4)
            .map((p) => ({ product: p }));
          setData({
            requestId: "offline-fallback",
            product: fallbackProduct,
            disclosures: {
              hsnCode: "97039090",
              countryOfOrigin: "India",
              warrantyTerms: "12-month foundry finish & structural warranty",
              returnPolicyTerms: "7-day damage-protected replacement",
              prior30DayLowestInr: fallbackProduct.basePriceInr,
              stockCount: 12,
            },
            similarProducts: similar,
          });
          setError("");
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load");
      });

    return () => {
      ignore = true;
    };
  }, [slug]);

  useEffect(() => {
    const cleaned = selectedAddressKey.replace(/\D/g, "");
    if (cleaned.length !== 6) return;
    let ignore = false;
    fetch(
      `/api/shipping/serviceability?pincode=${cleaned}&materialId=${encodeURIComponent(materialId)}`,
    )
      .then((r) => (r.ok ? (r.json() as Promise<ServiceabilityPayload>) : null))
      .then((res) => {
        if (!ignore && res) {
          setServiceability(res);
        }
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [selectedAddressKey, materialId]);

  if (error) {
    return (
      <div className="min-h-screen bg-light-surface p-10 text-center text-light-on-surface">
        <p className="text-sm text-light-error">{error}</p>
        <Link
          href="/"
          className="mt-4 inline-block text-xs font-semibold text-light-primary underline"
        >
          Back to Storefront
        </Link>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-light-surface p-10 text-center text-xs text-light-on-surface-variant">
        Loading collectible...
      </div>
    );
  }

  const material =
    MATERIALS.find((m) => m.id === materialId) ?? MATERIALS[0];
  const scale = SCALE_OPTIONS.find((s) => s.id === scaleId) ?? SCALE_OPTIONS[0];
  const unitPriceInr = calculateConfiguredPrice(data.product, material, scale);
  const weightGrams = calculateConfiguredWeight(data.product, material, scale);
  const isWishlisted =
    isHydrated && watchlist.some((w) => w.productId === data.product.id);
  const bagCount = isHydrated
    ? cartItems.reduce((sum, i) => sum + i.quantity, 0)
    : 0;
  const watchlistCount = isHydrated ? watchlist.length : 0;

  const buildConfiguredItem = (): CartItem => ({
    key: `${data.product.id}__${material.id}__${scale.id}`,
    product: data.product,
    material,
    scale,
    unitPriceInr,
    quantity: 1,
  });

  const handleAddToBag = () => {
    const newItem = buildConfiguredItem();
    setCartItems((prev) => {
      const existing = prev.find((i) => i.key === newItem.key);
      if (existing) {
        return prev.map((i) =>
          i.key === newItem.key ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [...prev, newItem];
    });
    void trackEvent("cart_action", {
      action_type: "add_to_cart",
      sku: data.product.sku,
      variant_size: scale.id,
      quantity: 1,
      cart_total_value: unitPriceInr,
    });
  };

  const handleBuyNow = () => {
    setBuyNowItems([buildConfiguredItem()]);
    setIsCheckoutOpen(true);
  };

  const handleToggleWatchlist = () => {
    if (authUser) {
      void toggleMyWatchlist(data.product.id, material.id)
        .then((updated) => setWatchlist(updated))
        .catch(() => {});
      return;
    }
    setWatchlist((prev) => {
      const exists = prev.some((w) => w.productId === data.product.id);
      if (exists) {
        return prev.filter((w) => w.productId !== data.product.id);
      }
      return [
        ...prev,
        {
          productId: data.product.id,
          preferredMaterialId: material.id,
          addedAt: new Date().toISOString(),
        },
      ];
    });
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      setReviewStatus(
        "Please sign in from the Profile drawer or Checkout to submit a review.",
      );
      return;
    }
    setReviewStatus("");
    try {
      const created = await apiFetch<ProductReview>(
        `/api/products/${encodeURIComponent(slug)}/reviews`,
        {
          method: "POST",
          body: JSON.stringify({
            rating: reviewRating,
            materialId,
            title: reviewTitle,
            comment: reviewComment,
          }),
        },
        true,
      );
      setReviewsData((prev) => ({
        averageRating: prev?.averageRating ?? reviewRating,
        totalReviews: (prev?.totalReviews ?? 0) + 1,
        reviews: [created, ...(prev?.reviews ?? [])],
      }));
      setReviewTitle("");
      setReviewComment("");
      setReviewStatus("Review submitted! Thank you.");
      setShowReviewForm(false);
    } catch (err) {
      setReviewStatus(
        err instanceof Error ? err.message : "Failed to submit review.",
      );
    }
  };

  const isSilver = materialId === "sterling-silver";
  const avgRating =
    reviewsData && reviewsData.totalReviews > 0
      ? reviewsData.averageRating
      : data.product.rating;
  const totalReviews =
    reviewsData && reviewsData.totalReviews > 0
      ? reviewsData.totalReviews
      : data.product.reviewCount;

  return (
    <div
      id="top"
      className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body"
    >
      {/* Shared Top Navigation */}
      <header className="sticky top-0 z-40 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant">
        {/* Mobile Contextual Header */}
        <div className="md:hidden px-4 h-16 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span className="font-label text-xs font-semibold">Back</span>
          </Link>
          <span className="font-headline text-sm font-semibold text-light-on-surface truncate">
            {data.product.name}
          </span>
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold shrink-0"
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Bag ({bagCount})</span>
          </button>
        </div>

        {/* Desktop Navigation */}
        <div className="hidden md:flex max-w-7xl mx-auto px-4 sm:px-6 h-20 items-center justify-between gap-4">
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

          <nav aria-label="Primary" className="hidden lg:flex items-center gap-6">
            <Link
              href="/products"
              className="font-label text-sm font-semibold text-light-primary transition-colors"
            >
              All Sculptures
            </Link>
            <Link
              href="/#catalog"
              className="font-label text-sm font-semibold text-light-on-surface-variant hover:text-light-primary transition-colors"
            >
              Trending
            </Link>
            <Link
              href="/#ai-studio"
              className="font-label text-sm font-semibold text-light-on-surface-variant hover:text-light-primary transition-colors"
            >
              Custom AI Studio
            </Link>
            <Link
              href="/track"
              className="font-label text-sm font-semibold text-light-on-surface-variant hover:text-light-primary transition-colors"
            >
              Track Order
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/products"
              aria-label="Watchlist"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              <Heart
                className={`h-4 w-4 ${
                  watchlistCount > 0
                    ? "fill-light-primary text-light-primary"
                    : "text-light-primary"
                }`}
                aria-hidden="true"
              />
              <span className="font-mono text-[11px] font-bold tabular-nums">
                {watchlistCount}
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold transition-transform duration-150 hover:bg-light-primary-container active:scale-95"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>
                Bag (<span className="tabular-nums">{bagCount}</span>)
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* DEDICATED MOBILE PRODUCT DETAIL (Stitch Mobile) */}
      <main className="md:hidden px-4 py-4 flex flex-col gap-5">
        {/* 3D PBR Viewport Card */}
        <div className="rounded-xl bg-dark-surface-container-low text-dark-on-surface border border-dark-outline-variant p-3 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold text-dark-primary">
              3D PBR VIEWPORT
            </span>
            <Link
              href={`/products/${data.product.slug}/gallery`}
              className="px-3 py-1 rounded-full bg-dark-surface-container-high border border-dark-outline-variant font-mono text-[11px] font-bold text-dark-on-surface"
            >
              Open 3D / AR
            </Link>
          </div>
          <Link
            href={`/products/${data.product.slug}/gallery`}
            className="relative h-64 rounded-lg bg-dark-surface-container-lowest flex items-center justify-center overflow-hidden"
          >
            <Image
              src={
                data.product.imageUrl ??
                "/images/products/vighnaharta-ganesha.jpg"
              }
              alt={data.product.name}
              fill
              sizes="100vw"
              className={`object-contain p-3 transition-all duration-300 ${PBR_CLASS_MAP[materialId]}`}
            />
          </Link>
          <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-dark-surface-container border border-dark-outline-variant">
            <span className="font-mono text-[11px] font-bold text-dark-on-surface truncate">
              {material.name}
            </span>
            <span className="font-mono text-[11px] text-dark-on-surface-variant shrink-0">
              {scale.ratio} • {weightGrams.toLocaleString("en-IN")} g
            </span>
          </div>
        </div>

        {/* Title & Price */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-bold text-light-primary uppercase truncate">
              {data.product.category} • {data.product.sku}
            </span>
            <span className="font-label text-xs font-semibold text-light-on-surface shrink-0">
              {avgRating.toFixed(1)} ★ ({totalReviews})
            </span>
          </div>
          <h1 className="font-headline text-[28px] leading-[34px] font-bold text-light-on-surface">
            {data.product.name}
          </h1>
          <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-2">
            <div>
              <span className="font-headline text-[26px] leading-none font-semibold text-light-on-surface tabular-nums block">
                {formatInr(unitPriceInr)}
              </span>
              <span className="font-body text-xs text-light-on-surface-variant mt-1 block">
                Incl. GST • 30d low{" "}
                {formatInr(data.disclosures.prior30DayLowestInr)}
              </span>
            </div>
            <span className="font-mono text-[11px] font-bold text-success shrink-0">
              Ships in {material.leadTime}
            </span>
          </div>
        </div>

        {/* Scale & Material Finish (Compact Industrial Chips) */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant">
                Scale
              </span>
              <span className="font-mono text-[10px] text-light-on-surface-variant">
                {scale.label} • {scale.ratio}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {SCALE_OPTIONS.map((sc) => {
                const active = sc.id === scaleId;
                const shortInches = sc.ratio.split(" ")[0] + " in";
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setScaleId(sc.id)}
                    className={`py-1.5 px-2 rounded-lg text-center transition-colors ${
                      active
                        ? "bg-light-primary text-light-on-primary"
                        : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"
                    }`}
                  >
                    <span className="font-mono text-[11px] font-bold block">
                      {shortInches}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant">
                Material Finish
              </span>
              <span className="font-mono text-[10px] text-light-primary font-bold">
                {material.name}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MATERIALS.map((mat) => {
                const active = mat.id === materialId;
                return (
                  <button
                    key={mat.id}
                    type="button"
                    onClick={() => setMaterialId(mat.id)}
                    className={`px-2.5 py-1.5 rounded-full font-label text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      active
                        ? "bg-light-primary text-light-on-primary"
                        : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                      style={{ backgroundColor: mat.swatchHex }}
                    />
                    <span>{mat.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Delivery Address & COD (Clean Styled Select) */}
        <div className="p-2.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="mobile-address-select"
              className="font-label text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant"
            >
              Deliver To
            </label>
            <Link
              href="/addresses/new"
              className="font-label text-[11px] font-semibold text-light-primary"
            >
              + New Address
            </Link>
          </div>
          <div className="relative">
            <select
              id="mobile-address-select"
              value={selectedAddressKey}
              onChange={(e) => setSelectedAddressKey(e.target.value)}
              className="w-full appearance-none pl-3 pr-8 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-body text-xs text-light-on-surface focus:outline-none focus:border-light-primary"
            >
              {savedAddresses.map((addr) => (
                <option key={addr.id} value={addr.pincode}>
                  {addr.label} — {addr.city} {addr.pincode}
                </option>
              ))}
              {PRESET_ADDRESSES.map((p) => (
                <option key={p.id} value={p.pincode}>
                  {p.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="h-4 w-4 text-light-on-surface-variant pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] pt-0.5">
            <span
              className={`font-label font-semibold ${
                isSilver ? "text-light-on-surface-variant" : "text-success"
              }`}
            >
              {isSilver ? "Prepaid UPI / Card Only" : "COD & UPI Available"}
            </span>
            <span className="text-light-on-surface-variant font-mono">
              {serviceability?.estimatedDays
                ? `ETA ${serviceability.estimatedDays} days`
                : `Ships in ${material.leadTime}`}
            </span>
          </div>
        </div>

        {/* Primary Buy Actions: Add to Bag + Buy Now */}
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleAddToBag}
              className="py-2.5 px-3 rounded-full border border-light-primary bg-light-surface-container-lowest text-light-primary font-label text-xs font-semibold text-center"
            >
              Add to Bag
            </button>
            <button
              type="button"
              onClick={handleBuyNow}
              className="py-2.5 px-3 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold text-center"
            >
              Buy Now • {formatInr(unitPriceInr)}
            </button>
          </div>
          <Link
            href={`/studio?product=${data.product.slug}`}
            className="w-full py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-center font-label text-[11px] font-semibold text-light-on-surface"
          >
            Remix in AI Studio
          </Link>
        </div>

        {/* Collector Reviews */}
        <section className="pt-4 border-t border-light-outline-variant flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-lg font-semibold text-light-on-surface">
              Collector Reviews
            </h2>
            <span className="font-mono text-[11px] font-bold text-light-primary">
              {avgRating.toFixed(1)} ★ ({totalReviews})
            </span>
          </div>
          {(reviewsData?.reviews ?? []).slice(0, 2).map((rev) => (
            <article
              key={rev.id}
              className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-3 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-title text-sm font-semibold text-light-on-surface">
                  {rev.authorName}
                </span>
                <span className="font-mono text-[11px] text-light-on-surface-variant">
                  {rev.rating.toFixed(1)} ★
                </span>
              </div>
              <p className="font-body text-xs text-light-on-surface-variant">
                {rev.comment}
              </p>
            </article>
          ))}
        </section>
      </main>

      <main className="hidden md:block flex-1">
        {/* Breadcrumb */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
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
            <Link
              href="/products"
              className="hover:text-light-primary transition-colors"
            >
              {data.product.category}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-light-on-surface font-medium">
              {data.product.name}
            </span>
          </nav>
        </div>

        {/* PRODUCT DETAIL HERO */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6 lg:py-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Card: 3D PBR Viewport, View Thumbnails, Scale & Material Selection */}
            <div className="lg:col-span-6 h-full rounded-xl bg-light-surface-container-low border border-light-outline-variant p-6 flex flex-col justify-between gap-6 studio-perspective">
              <div className="flex flex-col gap-4">
                {/* Dark 3D PBR Studio Viewport */}
                <div
                  onMouseMove={(e) => {
                    if (viewMode === "3d") return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = (e.clientX - rect.left) / rect.width - 0.5;
                    const y = (e.clientY - rect.top) / rect.height - 0.5;
                    setTiltDeg({
                      x: Number((-y * 9).toFixed(2)),
                      y: Number((x * 14).toFixed(2)),
                    });
                  }}
                  onMouseLeave={() => setTiltDeg({ x: 0, y: 0 })}
                  className="relative rounded-lg bg-dark-surface-container-low text-dark-on-surface border border-dark-outline-variant p-4 overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-dark-outline-variant">
                    <div className="flex items-center gap-2">
                      <Box
                        className="h-4 w-4 text-dark-primary"
                        aria-hidden="true"
                      />
                      <span className="font-mono text-[11px] font-bold text-dark-on-surface">
                        3D PBR VIEWPORT
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setTiltDeg({ x: 0, y: 0 });
                        setViewMode((m) => (m === "3d" ? "photo" : "3d"));
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-dark-surface-container-high border border-dark-outline-variant font-mono text-[11px] font-bold text-dark-on-surface hover:border-dark-primary transition-colors"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {viewMode === "3d" ? "Studio Photo" : "Live 3D"}
                      </span>
                    </button>
                  </div>

                  <div className="relative my-3 h-72 rounded bg-dark-surface-container-lowest overflow-hidden flex items-center justify-center">
                    {viewMode === "3d" ? (
                      <CollectibleViewport3D
                        modelType={data.product.modelType}
                        modelAssetUrl={data.product.modelAssetUrl}
                        productName={data.product.name}
                        material={material}
                      />
                    ) : (
                      <>
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20">
                          <div className="w-64 h-64 rounded-full border border-dashed border-dark-outline animate-orbit-slow" />
                        </div>
                        <div
                          style={{
                            transform: `rotateX(${tiltDeg.x}deg) rotateY(${tiltDeg.y}deg)`,
                            transition:
                              "transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
                            transformStyle: "preserve-3d",
                          }}
                          className="relative z-10 flex items-center justify-center"
                        >
                          <Link
                            href={`/products/${slug}/gallery`}
                            aria-label={`Open ${data.product.name} Gallery & 3D/AR View`}
                            className="group/img relative block cursor-zoom-in"
                          >
                            <Image
                              src={
                                data.product.imageUrl ??
                                "/images/products/vighnaharta-ganesha.jpg"
                              }
                              alt={`${data.product.name} 3D sculpture preview`}
                              width={220}
                              height={260}
                              className={`h-64 w-52 object-cover rounded animate-float-sculpture transition-all duration-300 ${PBR_CLASS_MAP[materialId]}`}
                            />
                            <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-dark-surface/85 border border-dark-outline-variant px-2.5 py-0.5 font-mono text-[10px] font-bold text-dark-on-surface opacity-0 group-hover/img:opacity-100 transition-opacity">
                              Click for Gallery &amp; AR
                            </span>
                          </Link>
                          {sheenKey > 0 && (
                            <div
                              key={sheenKey}
                              className="animate-sheen-active pointer-events-none absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                            />
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-dark-surface-container border border-dark-outline-variant">
                    <span className="font-mono text-[11px] font-bold text-dark-on-surface">
                      {material.name} • {material.shortName}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-dark-on-surface-variant tabular-nums">
                      {scale.ratio} • {weightGrams.toLocaleString("en-IN")} g •
                      Manifold Verified
                    </span>
                  </div>
                </div>

                {/* 4 View Thumbnails */}
                <div className="grid grid-cols-4 gap-2">
                  {VIEW_THUMBS.map((thumb) => {
                    const active = activeThumb === thumb.id;
                    return (
                      <button
                        key={thumb.id}
                        type="button"
                        onClick={() => {
                          setActiveThumb(thumb.id);
                          setViewMode(thumb.mode);
                        }}
                        className={`p-2 rounded bg-light-surface-container-lowest text-left transition-colors ${
                          active
                            ? "border-2 border-light-primary"
                            : "border border-light-outline-variant hover:border-light-primary"
                        }`}
                      >
                        <span className="font-label text-xs font-semibold text-light-on-surface block">
                          {thumb.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scale & Material Selection Inside Left Product Card */}
              <div className="flex flex-col gap-4 pt-4 border-t border-light-outline-variant">
                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-xs font-semibold text-light-on-surface">
                    Select Scale
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {SCALE_OPTIONS.map((sc) => {
                      const active = sc.id === scaleId;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => setScaleId(sc.id)}
                          aria-pressed={active}
                          className={`px-3 py-2.5 rounded text-left transition-colors ${
                            active
                              ? "bg-light-primary text-light-on-primary"
                              : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary"
                          }`}
                        >
                          <span className="font-label text-xs font-semibold block">
                            {sc.label} ({sc.ratio})
                          </span>
                          <span
                            className={`font-mono text-[11px] ${
                              active
                                ? "opacity-90"
                                : "text-light-on-surface-variant"
                            }`}
                          >
                            {sc.id === "collector"
                              ? "25.4 cm display"
                              : "15.2 cm desk"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-xs font-semibold text-light-on-surface">
                    Select Material Finish
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {MATERIALS.map((mat) => {
                      const active = mat.id === materialId;
                      return (
                        <button
                          key={mat.id}
                          type="button"
                          onClick={() => {
                            setMaterialId(mat.id);
                            setSheenKey((k) => k + 1);
                          }}
                          aria-pressed={active}
                          className={`px-3 py-2.5 rounded text-left transition-colors ${
                            active
                              ? "bg-light-primary text-light-on-primary"
                              : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary"
                          }`}
                        >
                          <span className="font-label text-xs font-semibold block">
                            {mat.name}
                          </span>
                          <span
                            className={`font-mono text-[11px] ${
                              active
                                ? "opacity-90"
                                : "text-light-on-surface-variant"
                            }`}
                          >
                            {mat.isDefault ? "Default • Matte" : mat.shortName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Card: Name, Price, Address Dropdown, COD & ETA, Add to Bag & Watchlist */}
            <div className="lg:col-span-6 h-full rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col justify-between gap-6">
              <div className="flex flex-col gap-5">
                {/* Name, SKU & Rating */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold uppercase text-light-primary">
                      {data.product.category} • SKU {data.product.sku}
                    </span>
                    <span className="font-label text-xs font-semibold text-light-on-surface">
                      {avgRating.toFixed(1)} ★ ({totalReviews} Reviews)
                    </span>
                  </div>
                  <h1 className="font-headline text-[clamp(1.75rem,3.5vw,2.5rem)] leading-[1.15] tracking-[-0.02em] font-bold text-light-on-surface">
                    {data.product.name}
                  </h1>
                  <p className="font-body text-[15px] leading-6 text-light-on-surface-variant text-pretty">
                    {data.product.description}
                  </p>
                </div>

                {/* Dynamic Price + 30-Day Prior Lowest Price */}
                <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-4">
                  <div className="flex flex-col">
                    <span className="font-headline text-[clamp(1.75rem,3vw,2.5rem)] leading-tight font-bold text-light-on-surface tabular-nums">
                      {formatInr(unitPriceInr)}
                    </span>
                    <span className="font-body text-[13px] text-light-on-surface-variant">
                      Inclusive of all taxes (GST)
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-[11px] font-bold text-success block tabular-nums">
                      30-day lowest:{" "}
                      {formatInr(data.disclosures.prior30DayLowestInr)}
                    </span>
                    <span className="font-body text-[13px] text-light-on-surface-variant">
                      {material.leadTime}
                    </span>
                  </div>
                </div>

                {/* Default Selected Address Dropdown + COD & Estimated Delivery */}
                <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="address-select"
                      className="font-label text-xs font-semibold text-light-on-surface flex items-center gap-1.5"
                    >
                      <MapPin
                        className="h-4 w-4 text-light-primary"
                        aria-hidden="true"
                      />
                      <span>Deliver To (Default Address)</span>
                    </label>
                    <select
                      id="address-select"
                      value={selectedAddressKey}
                      onChange={(e) => setSelectedAddressKey(e.target.value)}
                      className="w-full px-3 py-2.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-[13px] text-light-on-surface focus:outline-none focus:border-light-primary"
                    >
                      {savedAddresses.map((addr) => (
                        <option key={addr.id} value={addr.pincode}>
                          {addr.label} — {addr.addressLine1}, {addr.city}{" "}
                          {addr.pincode}
                        </option>
                      ))}
                      {PRESET_ADDRESSES.map((addr) => (
                        <option key={addr.id} value={addr.pincode}>
                          {addr.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* COD Availability & Estimated Delivery */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-light-outline-variant">
                    <div className="flex items-start gap-2">
                      <Truck
                        className="h-4 w-4 text-success shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="flex flex-col">
                        <span className="font-label text-xs font-semibold text-light-on-surface">
                          Estimated Delivery
                        </span>
                        <span className="font-body text-[13px] text-light-on-surface-variant">
                          {serviceability?.serviceable
                            ? `${serviceability.estimatedDays ?? 4} days to ${serviceability.city ?? selectedAddressKey} (Free Insured)`
                            : isSilver
                              ? "5–7 business days (Insured)"
                              : "3–5 business days (Free Insured)"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <CreditCard
                        className={`h-4 w-4 shrink-0 mt-0.5 ${
                          isSilver ? "text-light-primary" : "text-success"
                        }`}
                        aria-hidden="true"
                      />
                      <div className="flex flex-col">
                        <span className="font-label text-xs font-semibold text-light-on-surface">
                          COD &amp; Payment
                        </span>
                        <span
                          className={`font-body text-[13px] ${
                            isSilver
                              ? "text-light-on-surface-variant"
                              : "text-success"
                          }`}
                        >
                          {isSilver || serviceability?.codEligible === false
                            ? "Prepaid UPI / Card Only (High-Value)"
                            : "Cash on Delivery & UPI Available"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Primary Buy Actions: Add to Bag, Watchlist, Buy Now & Remix */}
              <div className="flex flex-col gap-2.5 pt-4 border-t border-light-outline-variant">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleAddToBag}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold hover:bg-light-primary-container transition-transform active:scale-95"
                  >
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    <span>Add to Bag — {formatInr(unitPriceInr)}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleWatchlist}
                    aria-label="Save to Watchlist"
                    className={`inline-flex items-center gap-1.5 px-4 py-3.5 rounded-full border font-label text-xs font-semibold transition-colors ${
                      isWishlisted
                        ? "border-light-primary bg-light-surface-variant/40 text-light-primary"
                        : "bg-light-surface-container-low border-light-outline-variant text-light-on-surface hover:border-light-primary hover:text-light-primary"
                    }`}
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        isWishlisted ? "fill-light-primary" : ""
                      }`}
                      aria-hidden="true"
                    />
                    <span>{isWishlisted ? "Saved" : "Watchlist"}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleBuyNow}
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-dark-surface text-dark-on-surface font-label text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    <span>Buy Now (Express)</span>
                  </button>

                  <Link
                    href="/studio"
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-xs font-semibold hover:border-light-primary transition-colors"
                  >
                    <Sparkles
                      className="h-4 w-4 text-light-primary"
                      aria-hidden="true"
                    />
                    <span>Remix in AI Studio</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* RULE 7 DISCLOSURES & 5-STAGE FOUNDRY TIMELINE */}
        <section className="bg-light-surface-container-low border-y border-light-outline-variant py-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Specifications & Rule 7 Compliance */}
            <div className="lg:col-span-6 flex flex-col gap-4">
              <h2 className="font-headline text-2xl sm:text-[28px] font-semibold text-light-on-surface">
                Specifications &amp; Disclosures
              </h2>
              <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant">
                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <span className="font-body text-[13px] text-light-on-surface-variant">
                    Manufacturer &amp; Foundry
                  </span>
                  <span className="font-body text-[13px] text-light-on-surface">
                    Acharya Craft Studios, Bengaluru
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <span className="font-body text-[13px] text-light-on-surface-variant">
                    Country of Origin
                  </span>
                  <span className="font-body text-[13px] text-light-on-surface">
                    {data.disclosures.countryOfOrigin}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <span className="font-body text-[13px] text-light-on-surface-variant">
                    HSN Code &amp; Box Contents
                  </span>
                  <span className="font-body text-[13px] text-light-on-surface">
                    HSN {data.disclosures.hsnCode} • 1 Sculpture + Authenticity
                    Card
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <span className="font-body text-[13px] text-light-on-surface-variant">
                    Return &amp; Grievance
                  </span>
                  <span className="font-body text-[13px] text-light-on-surface">
                    {data.disclosures.returnPolicyTerms}
                  </span>
                </div>
              </div>
            </div>

            {/* 5-Stage Foundry Tracking Preview */}
            <div className="lg:col-span-6 flex flex-col gap-4">
              <h2 className="font-headline text-2xl sm:text-[28px] font-semibold text-light-on-surface">
                How Your Piece Is Crafted
              </h2>
              <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <div className="p-2.5 rounded bg-light-primary text-light-on-primary text-center flex flex-col items-center gap-1">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span className="font-label text-xs font-semibold">
                      Confirmed
                    </span>
                  </div>
                  <div className="p-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-center flex flex-col items-center gap-1">
                    <Factory
                      className="h-4 w-4 text-light-primary"
                      aria-hidden="true"
                    />
                    <span className="font-label text-xs font-semibold text-light-on-surface">
                      Casting
                    </span>
                  </div>
                  <div className="p-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-center flex flex-col items-center gap-1">
                    <Brush
                      className="h-4 w-4 text-light-primary"
                      aria-hidden="true"
                    />
                    <span className="font-label text-xs font-semibold text-light-on-surface">
                      Finishing
                    </span>
                  </div>
                  <div className="p-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-center flex flex-col items-center gap-1">
                    <Truck
                      className="h-4 w-4 text-light-primary"
                      aria-hidden="true"
                    />
                    <span className="font-label text-xs font-semibold text-light-on-surface">
                      Shipped
                    </span>
                  </div>
                  <div className="p-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-center flex flex-col items-center gap-1">
                    <Home
                      className="h-4 w-4 text-light-primary"
                      aria-hidden="true"
                    />
                    <span className="font-label text-xs font-semibold text-light-on-surface">
                      Delivered
                    </span>
                  </div>
                </div>
                <p className="font-body text-[13px] text-light-on-surface-variant">
                  Every order includes live 5-stage foundry tracking from mold
                  pour and artisan patination to insured Shiprocket / Delhivery
                  delivery.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* RELATED COLLECTIBLES */}
        {data.similarProducts.length > 0 && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
            <div className="flex flex-col gap-6">
              <h2 className="font-headline text-2xl sm:text-[28px] font-semibold text-light-on-surface">
                More From the Foundry
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-stretch">
                {data.similarProducts.slice(0, 3).map(({ product: sim }) => (
                  <article
                    key={sim.id}
                    className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col justify-between gap-4 transition-transform duration-300 hover:-translate-y-1 hover:shadow-md"
                  >
                    <div className="flex flex-col gap-2.5">
                      <Link
                        href={`/products/${sim.slug}`}
                        className="relative w-full h-52 rounded-lg overflow-hidden bg-light-surface-container block"
                      >
                        <Image
                          src={
                            sim.imageUrl ??
                            "/images/products/vighnaharta-ganesha.jpg"
                          }
                          alt={sim.name}
                          fill
                          sizes="(max-width: 640px) 100vw, 33vw"
                          className="object-cover"
                        />
                      </Link>
                      <span className="font-mono text-[11px] font-bold uppercase text-light-primary">
                        {sim.category}
                      </span>
                      <Link
                        href={`/products/${sim.slug}`}
                        className="font-title text-lg font-semibold text-light-on-surface hover:text-light-primary transition-colors"
                      >
                        {sim.name}
                      </Link>
                    </div>
                    <div className="pt-3 border-t border-light-outline-variant flex items-center justify-between">
                      <span className="font-headline text-base font-semibold text-light-on-surface tabular-nums">
                        {formatInr(sim.basePriceInr)}
                      </span>
                      <Link
                        href={`/products/${sim.slug}`}
                        className="font-label text-xs font-semibold text-light-primary hover:underline"
                      >
                        View in 3D →
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* COLLECTOR REVIEWS */}
        <section
          id="reviews"
          className="border-t border-light-outline-variant py-12 lg:py-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div className="flex flex-col gap-1">
                <h2 className="font-headline text-2xl sm:text-[28px] font-semibold text-light-on-surface">
                  Collector Reviews
                </h2>
                <p className="font-body text-[13px] text-light-on-surface-variant">
                  {totalReviews} verified buyers • Average{" "}
                  {avgRating.toFixed(1)} out of 5 stars across all foundry
                  finishes
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] font-bold text-light-primary">
                  100% VERIFIED ORDER REVIEWS
                </span>
                <button
                  type="button"
                  onClick={() => setShowReviewForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface hover:border-light-primary"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5 text-light-primary" />
                  <span>Write Review</span>
                </button>
              </div>
            </div>

            {showReviewForm && (
              <form
                onSubmit={handleSubmitReview}
                className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-5 flex flex-col gap-3"
              >
                <div className="flex items-center gap-3">
                  <label className="font-label text-xs font-semibold text-light-on-surface">
                    Rating:
                  </label>
                  <select
                    value={reviewRating}
                    onChange={(e) => setReviewRating(Number(e.target.value))}
                    className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1 text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} Stars
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Review headline..."
                  className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-xs"
                />
                <textarea
                  required
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share how the finish, weight, and detailing look in person..."
                  className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-xs"
                />
                <div className="flex items-center justify-between gap-2">
                  {reviewStatus && (
                    <span className="text-xs text-light-primary">
                      {reviewStatus}
                    </span>
                  )}
                  <button
                    type="submit"
                    className="ml-auto px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold"
                  >
                    Submit Review
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Rating Summary Card */}
              <div className="lg:col-span-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-headline text-4xl font-bold text-light-on-surface tabular-nums">
                      {avgRating.toFixed(1)}
                    </span>
                    <span className="font-body text-[13px] text-light-on-surface-variant">
                      out of 5.0
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-light-primary">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className="h-4 w-4 fill-light-primary text-light-primary"
                      />
                    ))}
                  </div>
                  <p className="font-body text-[13px] text-light-on-surface-variant">
                    98% of collectors report the finished sculpture matches the
                    live 3D PBR preview.
                  </p>
                </div>

                <div className="flex flex-col gap-2 pt-3 border-t border-light-outline-variant">
                  {[
                    { label: "5★", pct: "88%", width: "w-11/12" },
                    { label: "4★", pct: "9%", width: "w-1/12" },
                    { label: "3★", pct: "2%", width: "w-0" },
                    { label: "2★", pct: "1%", width: "w-0" },
                    { label: "1★", pct: "0%", width: "w-0" },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-light-on-surface w-6">
                        {row.label}
                      </span>
                      <div className="flex-1 h-2 rounded-sm bg-light-surface-container overflow-hidden">
                        <div
                          className={`h-full bg-light-primary rounded-sm ${row.width}`}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-light-on-surface-variant w-8 text-right tabular-nums">
                        {row.pct}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-light-outline-variant flex items-center justify-between">
                  <span className="font-label text-xs font-semibold text-light-on-surface">
                    Top Reviewed Finish
                  </span>
                  <span className="font-mono text-[11px] font-bold text-light-primary">
                    Resin Cast (68%)
                  </span>
                </div>
              </div>

              {/* Individual Verified Reviews */}
              <div className="lg:col-span-8 flex flex-col gap-4 justify-between">
                {reviewsData && reviewsData.reviews.length > 0 ? (
                  reviewsData.reviews.slice(0, 3).map((rev) => (
                    <article
                      key={rev.id}
                      className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-title text-base font-semibold text-light-on-surface">
                            {rev.authorName}
                          </span>
                          {rev.isVerifiedBuyer && (
                            <span className="font-mono text-[10px] font-bold text-light-primary bg-light-surface-container-low border border-light-outline-variant px-2 py-0.5 rounded-sm">
                              Verified Buyer
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          {new Date(rev.createdAt).toLocaleDateString("en-IN")}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-light-primary">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star
                            key={idx}
                            className="h-3.5 w-3.5 fill-light-primary text-light-primary"
                          />
                        ))}
                        <span className="font-mono text-[11px] text-light-on-surface-variant ml-2">
                          {rev.title}
                        </span>
                      </div>
                      <p className="font-body text-[13px] text-light-on-surface-variant">
                        {rev.comment}
                      </p>
                    </article>
                  ))
                ) : (
                  <>
                    <article className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-title text-base font-semibold text-light-on-surface">
                            Raghavendra Rao
                          </span>
                          <span className="font-mono text-[10px] font-bold text-light-primary bg-light-surface-container-low border border-light-outline-variant px-2 py-0.5 rounded-sm">
                            Verified Buyer
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          Bengaluru • 12 Nov 2026
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-0.5 text-light-primary">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className="h-3.5 w-3.5 fill-light-primary text-light-primary"
                            />
                          ))}
                        </div>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          Resin Cast • Desk (6 in)
                        </span>
                      </div>
                      <p className="font-body text-[13px] text-light-on-surface-variant">
                        Ordered the 6-inch Matte Terracotta Resin Cast for our
                        home altar. The crown filigree and ankle bells look
                        identical to the 3D viewport, and the foam-lined box
                        arrived in 3 days with zero transit marks.
                      </p>
                    </article>

                    <article className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-title text-base font-semibold text-light-on-surface">
                            Ananya Deshmukh
                          </span>
                          <span className="font-mono text-[10px] font-bold text-light-primary bg-light-surface-container-low border border-light-outline-variant px-2 py-0.5 rounded-sm">
                            Verified Buyer
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          Pune • 28 Oct 2026
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-0.5 text-light-primary">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className="h-3.5 w-3.5 fill-light-primary text-light-primary"
                            />
                          ))}
                        </div>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          Sterling Silver 925 • Desk (6 in)
                        </span>
                      </div>
                      <p className="font-body text-[13px] text-light-on-surface-variant">
                        Comparing Sterling Silver against Resin Cast in 3D
                        convinced me to upgrade for a housewarming gift. Came
                        with the 925 hallmark card, weight certificate, and live
                        casting updates at every stage.
                      </p>
                    </article>

                    <article className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-title text-base font-semibold text-light-on-surface">
                            Vikramaditya Nair
                          </span>
                          <span className="font-mono text-[10px] font-bold text-light-primary bg-light-surface-container-low border border-light-outline-variant px-2 py-0.5 rounded-sm">
                            Verified Buyer
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          Kochi • 15 Oct 2026
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-0.5 text-light-primary">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className="h-3.5 w-3.5 fill-light-primary text-light-primary"
                            />
                          ))}
                        </div>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          Cast Iron • Display (10 in)
                        </span>
                      </div>
                      <p className="font-body text-[13px] text-light-on-surface-variant">
                        The 10-inch Cast Iron edition has serious heft and a rich
                        brushed patina. Checking COD availability for my Kochi
                        pincode upfront made checkout effortless without forced
                        account creation.
                      </p>
                    </article>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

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
                href="/track"
                className="font-body text-[13px] text-light-on-surface-variant hover:text-light-primary"
              >
                Track Order
              </Link>
              <Link
                href="/#ai-studio"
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

      {/* Cart Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        items={cartItems}
        onClose={() => setIsCartOpen(false)}
        onUpdateQty={(key, delta) => {
          setCartItems((prev) =>
            prev
              .map((i) =>
                i.key === key ? { ...i, quantity: i.quantity + delta } : i,
              )
              .filter((i) => i.quantity > 0),
          );
        }}
        onRemoveItem={(key) =>
          setCartItems((prev) => prev.filter((i) => i.key !== key))
        }
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          setBuyNowItems(null);
          setIsCheckoutOpen(true);
        }}
      />

      {/* Checkout Modal */}
      <CheckoutModal
        key={`pdp-checkout-${authUser?.id ?? "guest"}`}
        isOpen={isCheckoutOpen}
        items={buyNowItems ?? cartItems}
        user={authUser}
        savedAddresses={savedAddresses}
        onClose={() => {
          setIsCheckoutOpen(false);
          setBuyNowItems(null);
        }}
        onAuthenticated={(usr) => setAuthUser(usr)}
        onAddAddress={(addr) => setSavedAddresses((prev) => [addr, ...prev])}
        onOrderComplete={(order: OrderRecord) => {
          if (!buyNowItems) {
            setCartItems([]);
          }
          setBuyNowItems(null);
          void order;
        }}
      />
    </div>
  );
}
