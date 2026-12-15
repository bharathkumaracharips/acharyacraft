"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Eye,
  Heart,
  Search,
  SearchX,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Truck,
  User,
  UserCheck,
  X,
} from "lucide-react";
import { WatchlistDrawer } from "@/components/storefront/WatchlistDrawer";
import { ProfileDrawer } from "@/components/storefront/ProfileDrawer";
import { ConsentBanner } from "@/components/compliance/ConsentBanner";
import { CartDrawer } from "@/components/studio/CartDrawer";
import { Product3DStudioModal } from "@/components/studio/Product3DStudioModal";
import { CheckoutModal } from "@/components/checkout/CheckoutModal";
import { trackEvent } from "@/lib/telemetry";
import {
  COLLECTIBLES,
  DEFAULT_MATERIAL_ID,
  DEFAULT_SCALE_ID,
  MATERIALS,
  SCALE_OPTIONS,
  calculateConfiguredPrice,
  formatInr,
} from "@/lib/catalog";
import {
  deleteMyAddress,
  fetchCatalog,
  fetchMyOrders,
  fetchMyProfile,
  toggleMyWatchlist,
  updateMySettings,
} from "@/lib/api-client";
import type {
  AuthUser,
  CartItem,
  CategoryId,
  CollectibleProduct,
  DeliveryAddress,
  MaterialId,
  MaterialSpec,
  OrderRecord,
  ProfileSettings,
  ScaleOption,
  ScaleOptionId,
  WatchlistEntry,
} from "@/types/store";

type SortMode = "featured" | "price-asc" | "price-desc" | "rating";
type PriceFilter = "all" | "under-3000" | "3000-5000" | "above-5000";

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

export function ProductsCatalogClient() {
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const [products, setProducts] = useState<CollectibleProduct[]>(COLLECTIBLES);
  const [materials, setMaterials] = useState<MaterialSpec[]>(MATERIALS);
  const [scales, setScales] = useState<ScaleOption[]>(SCALE_OPTIONS);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | "All">(
    "All",
  );
  const [selectedMaterials, setSelectedMaterials] = useState<MaterialId[]>([]);
  const [selectedScales, setSelectedScales] = useState<ScaleOptionId[]>([]);
  const [priceFilter, setPriceFilter] = useState<PriceFilter>("all");
  const [codOnly, setCodOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("featured");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [selectedMaterialId, setSelectedMaterialId] =
    useState<MaterialId>(DEFAULT_MATERIAL_ID);

  const [studioTarget, setStudioTarget] = useState<{
    product: CollectibleProduct;
    materialId: MaterialId;
  } | null>(null);

  const [cartItems, setCartItems] = useState<CartItem[]>(() =>
    readStorage<CartItem[]>("ac_cart", []),
  );
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() =>
    readStorage<WatchlistEntry[]>("ac_watchlist", []),
  );
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isWatchlistOpen, setIsWatchlistOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  const [authUser, setAuthUser] = useState<AuthUser | null>(() =>
    readStorage<AuthUser | null>("ac_user", null),
  );
  const [savedAddresses, setSavedAddresses] = useState<DeliveryAddress[]>(() =>
    readStorage<DeliveryAddress[]>("ac_addresses", []),
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    readStorage<OrderRecord[]>("ac_orders", []),
  );
  const [profileSettings, setProfileSettings] = useState<ProfileSettings>(() =>
    readStorage<ProfileSettings>("ac_settings", {
      smsUpdates: true,
      emailUpdates: true,
    }),
  );

  useEffect(() => {
    try {
      localStorage.setItem("ac_user", JSON.stringify(authUser));
    } catch {
      // Ignore
    }
  }, [authUser]);

  useEffect(() => {
    try {
      localStorage.setItem("ac_addresses", JSON.stringify(savedAddresses));
    } catch {
      // Ignore
    }
  }, [savedAddresses]);

  useEffect(() => {
    try {
      localStorage.setItem("ac_orders", JSON.stringify(orders));
    } catch {
      // Ignore
    }
  }, [orders]);

  useEffect(() => {
    try {
      localStorage.setItem("ac_settings", JSON.stringify(profileSettings));
    } catch {
      // Ignore
    }
  }, [profileSettings]);

  useEffect(() => {
    try {
      localStorage.setItem("ac_watchlist", JSON.stringify(watchlist));
    } catch {
      // Ignore
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem("ac_cart", JSON.stringify(cartItems));
    } catch {
      // Ignore
    }
  }, [cartItems]);

  useEffect(() => {
    let ignore = false;
    fetchCatalog()
      .then((snapshot) => {
        if (ignore) return;
        if (snapshot.products.length > 0) {
          setProducts(
            snapshot.products.map((p) => ({
              ...p,
              imageUrl:
                p.imageUrl ??
                COLLECTIBLES.find((c) => c.id === p.id)?.imageUrl ??
                null,
            })),
          );
        }
        if (snapshot.materials.length > 0) setMaterials(snapshot.materials);
        if (snapshot.scales.length > 0) setScales(snapshot.scales);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  const syncAuthenticatedAccount = async () => {
    try {
      const [profile, backendOrders] = await Promise.all([
        fetchMyProfile(),
        fetchMyOrders(),
      ]);
      setAuthUser({
        id: profile.id,
        name: profile.name,
        mobile: profile.mobile ?? undefined,
        email: profile.email,
        provider: "mobile_otp",
      });
      setSavedAddresses(profile.addresses);
      setProfileSettings({
        preferredMaterialId: profile.settings.preferredMaterialId,
        smsUpdates: profile.settings.smsUpdates,
        emailUpdates: profile.settings.emailUpdates,
      });
      setSelectedMaterialId(profile.settings.preferredMaterialId);

      const guestWatchlist = readStorage<WatchlistEntry[]>("ac_watchlist", []);
      let finalWatchlist = profile.watchlist;
      for (const gw of guestWatchlist) {
        if (!finalWatchlist.some((w) => w.productId === gw.productId)) {
          finalWatchlist = await toggleMyWatchlist(
            gw.productId,
            gw.preferredMaterialId,
          );
        }
      }
      setWatchlist(finalWatchlist);

      const mappedOrders: OrderRecord[] = backendOrders.map((bo) => ({
        orderNumber: bo.orderNumber,
        createdAt: bo.createdAt,
        items: bo.items.map((line, idx) => ({
          key: `${bo.id}-${idx}`,
          product:
            products.find((p) => p.id === line.productId) ?? products[0],
          material:
            materials.find((m) => m.name === line.materialName) ?? materials[0],
          scale:
            scales.find((s) => s.ratio === line.scaleLabel) ?? scales[0],
          unitPriceInr: line.unitPriceInr,
          quantity: line.quantity,
        })),
        address: profile.addresses[0] ?? {
          id: "saved",
          label: "Home",
          fullName: profile.name,
          mobile: profile.mobile ?? "",
          pincode: "",
          addressLine1: "",
          city: bo.shippingCity,
          state: "",
        },
        paymentMethod: "upi",
        totalInr: bo.totalInr,
        status: bo.status,
        courierName: bo.courierName,
        trackingAwb: bo.trackingAwb,
        estimatedDeliveryDate: bo.estimatedDeliveryDate,
        history: bo.history,
      }));
      setOrders(mappedOrders);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem("ac_access_token")
        : null;
    if (!token) return;

    let ignore = false;
    Promise.resolve().then(() => {
      if (!ignore) {
        void syncAuthenticatedAccount();
      }
    });
    return () => {
      ignore = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const previewMaterialId =
    selectedMaterials.length === 1 ? selectedMaterials[0] : selectedMaterialId;
  const activeMaterial = useMemo(
    () => materials.find((m) => m.id === previewMaterialId) ?? materials[0],
    [materials, previewMaterialId],
  );
  const activeScaleId =
    selectedScales.length === 1 ? selectedScales[0] : DEFAULT_SCALE_ID;
  const activeScale = useMemo(
    () => scales.find((s) => s.id === activeScaleId) ?? scales[0],
    [scales, activeScaleId],
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: products.length };
    for (const p of products) {
      counts[p.category] = (counts[p.category] ?? 0) + 1;
    }
    return counts;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matches = products.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) {
        return false;
      }

      const itemPrice = calculateConfiguredPrice(
        item,
        activeMaterial,
        activeScale,
      );
      if (priceFilter === "under-3000" && itemPrice >= 3000) return false;
      if (
        priceFilter === "3000-5000" &&
        (itemPrice < 3000 || itemPrice > 5000)
      ) {
        return false;
      }
      if (priceFilter === "above-5000" && itemPrice <= 5000) return false;

      if (codOnly && activeMaterial.id === "sterling-silver") {
        return false;
      }

      if (!q) return true;

      const hinglishExpanded = q
        .replace(/\bganpati\b|\bbappa\b/g, "ganesha")
        .replace(/\bmahadev\b|\bbholenath\b/g, "shiva")
        .replace(/\bmurti\b|\bmoorti\b/g, "idol")
        .replace(/\bsajawat\b|\bghar\b/g, "decor")
        .replace(/\bsasta\b/g, "idol");

      const haystack = [
        item.name,
        item.subtitle,
        item.sku,
        item.category,
        item.collection,
        item.edition,
        ...item.tags,
        "resin cast",
        "resin print",
        "sterling silver",
        "cast iron",
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(q) || haystack.includes(hinglishExpanded);
    });

    return [...matches].sort((a, b) => {
      if (sortMode === "featured") {
        return a.popularityRank - b.popularityRank;
      }
      if (sortMode === "rating") {
        return b.rating - a.rating || a.popularityRank - b.popularityRank;
      }
      const priceA = calculateConfiguredPrice(a, activeMaterial, activeScale);
      const priceB = calculateConfiguredPrice(b, activeMaterial, activeScale);
      return sortMode === "price-asc" ? priceA - priceB : priceB - priceA;
    });
  }, [
    products,
    searchQuery,
    selectedCategory,
    priceFilter,
    codOnly,
    sortMode,
    activeMaterial,
    activeScale,
  ]);

  const totalBagCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const addToBag = (
    product: CollectibleProduct,
    materialId: MaterialId = activeMaterial.id,
    scaleId: ScaleOptionId = activeScale.id,
  ) => {
    const material =
      materials.find((m) => m.id === materialId) ?? materials[0];
    const scale = scales.find((s) => s.id === scaleId) ?? scales[0];
    const unitPriceInr = calculateConfiguredPrice(product, material, scale);
    const key = `${product.id}__${material.id}__${scale.id}`;

    void trackEvent("cart_action", {
      action_type: "add_to_cart",
      sku: product.sku,
      variant_size: scale.id,
      quantity: 1,
      cart_total_value: unitPriceInr,
    });

    setCartItems((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + 1 } : item,
        );
      }
      return [
        ...prev,
        { key, product, material, scale, unitPriceInr, quantity: 1 },
      ];
    });
  };

  const handleUpdateQty = (key: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.key === key
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handleRemoveItem = (key: string) => {
    setCartItems((prev) => prev.filter((item) => item.key !== key));
  };

  const toggleWatchlist = (productId: string, materialId: MaterialId) => {
    if (authUser) {
      void toggleMyWatchlist(productId, materialId)
        .then((updated) => setWatchlist(updated))
        .catch(() => {});
      return;
    }
    setWatchlist((prev) => {
      const exists = prev.some((w) => w.productId === productId);
      if (exists) {
        return prev.filter((w) => w.productId !== productId);
      }
      return [
        ...prev,
        {
          productId,
          preferredMaterialId: materialId,
          addedAt: new Date().toISOString(),
        },
      ];
    });
  };

  const isWishlisted = (productId: string) =>
    isHydrated && watchlist.some((w) => w.productId === productId);

  const toggleMaterialFilter = (id: MaterialId) => {
    setSelectedMaterials((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id],
    );
  };

  const toggleScaleFilter = (id: ScaleOptionId) => {
    setSelectedScales((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id],
    );
  };

  const resetAllFilters = () => {
    setSearchQuery("");
    setSelectedCategory("All");
    setSelectedMaterials([]);
    setSelectedScales([]);
    setPriceFilter("all");
    setCodOnly(false);
    setSortMode("featured");
  };

  const categoryOptions: Array<{ label: string; value: CategoryId | "All" }> = [
    { label: "All Categories", value: "All" },
    { label: "Sacred Idols", value: "Idols & Sacred" },
    { label: "Modern Home Decor", value: "Home Decor" },
    { label: "Anime & Manga", value: "Anime & Manga" },
    { label: "Cinema & Pop Culture", value: "Movie & Pop Culture" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
      {/* DEDICATED MOBILE EXPLORE / ALL PRODUCTS VIEW (Stitch Mobile) */}
      <div className="md:hidden flex-1 flex flex-col">
        <header className="sticky top-0 z-40 bg-light-surface border-b border-light-outline-variant">
          <div className="px-4 h-16 flex items-center justify-between gap-2">
            <Link href="/" className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded bg-light-primary text-light-on-primary flex items-center justify-center font-headline text-base font-bold shrink-0">
                A
              </span>
              <span className="font-headline text-base font-semibold text-light-on-surface truncate">
                All Sculptures
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold shrink-0"
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Bag (
                <span className="tabular-nums">
                  {isHydrated ? totalBagCount : 0}
                </span>
                )
              </span>
            </button>
          </div>
        </header>

        <main className="px-4 py-4 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h1 className="font-headline text-[28px] leading-[34px] font-bold text-light-on-surface">
              All Collectibles &amp; Idols
            </h1>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="h-4 w-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Ganpati, Shiva, Ronin..."
                  aria-label="Search sculptures on mobile"
                  className="w-full pl-9 pr-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-xs text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface shrink-0"
              >
                <SlidersHorizontal
                  className="h-3.5 w-3.5 text-light-primary"
                  aria-hidden="true"
                />
                <span>Filter</span>
              </button>
            </div>
          </div>

          {mobileFiltersOpen && (
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-headline text-sm font-semibold text-light-on-surface">
                  Category
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory("All");
                    setSearchQuery("");
                  }}
                  className="font-label text-xs font-semibold text-light-primary"
                >
                  Reset
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    "All",
                    "Idols & Sacred",
                    "Home Decor",
                    "Anime & Manga",
                    "Movie & Pop Culture",
                  ] as const
                ).map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1.5 rounded-full font-label text-xs font-semibold ${
                        active
                          ? "bg-light-primary text-light-on-primary"
                          : "bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="font-body text-xs text-light-on-surface-variant">
              Showing {filteredProducts.length} sculptures
            </span>
            <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
              30d Price Guarantee
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 items-stretch">
            {filteredProducts.map((p) => {
              const price = calculateConfiguredPrice(
                p,
                activeMaterial,
                scales.find((s) => s.id === DEFAULT_SCALE_ID) ?? scales[0],
              );
              return (
                <article
                  key={p.id}
                  className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-2.5 flex flex-col justify-between gap-2"
                >
                  <div className="flex flex-col gap-1.5">
                    <Link
                      href={`/products/${p.slug}`}
                      className="relative block h-32 rounded-sm overflow-hidden bg-light-surface-container"
                    >
                      <Image
                        src={
                          p.imageUrl ??
                          "/images/products/vighnaharta-ganesha.jpg"
                        }
                        alt={p.name}
                        fill
                        sizes="45vw"
                        className="object-cover"
                      />
                    </Link>
                    <span className="font-mono text-[10px] font-bold text-light-primary uppercase truncate">
                      {p.category}
                    </span>
                    <h2 className="font-title text-sm font-semibold text-light-on-surface leading-tight line-clamp-2">
                      {p.name}
                    </h2>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-light-outline-variant gap-1">
                    <span className="font-headline text-sm font-bold text-light-on-surface tabular-nums">
                      {formatInr(price)}
                    </span>
                    <button
                      type="button"
                      onClick={() => addToBag(p, activeMaterial.id)}
                      className="px-2.5 py-1 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold shrink-0"
                    >
                      Add
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </main>
      </div>

      {/* DESKTOP CATALOG VIEW (md+) */}
      <div className="hidden md:flex flex-col flex-1">
      {/* Sticky E-Commerce Header */}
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
              aria-label="Track Order"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              <Truck
                className="h-4 w-4 text-light-primary"
                aria-hidden="true"
              />
              <span className="font-label text-xs font-semibold">Track</span>
            </Link>

            {isHydrated && authUser ? (
              <button
                type="button"
                onClick={() => setIsProfileOpen(true)}
                aria-label="Open profile"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-success/40 bg-success/10 text-success transition-colors"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span className="hidden md:inline font-label text-xs font-semibold max-w-24 truncate">
                  {authUser.name}
                </span>
              </button>
            ) : (
              <Link
                href="/auth"
                aria-label="Sign in"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
              >
                <User className="h-4 w-4" aria-hidden="true" />
                <span className="hidden md:inline font-label text-xs font-semibold">
                  Sign In
                </span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setIsWatchlistOpen(true)}
              aria-label="Open Watchlist"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              <Heart
                className={`h-4 w-4 ${
                  isHydrated && watchlist.length > 0
                    ? "fill-light-primary text-light-primary"
                    : "text-light-primary"
                }`}
                aria-hidden="true"
              />
              <span className="font-mono text-[11px] font-bold tabular-nums">
                {isHydrated ? watchlist.length : 0}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold transition-transform duration-150 hover:bg-light-primary-container active:scale-95"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>
                Bag (
                <span className="tabular-nums">
                  {isHydrated ? totalBagCount : 0}
                </span>
                )
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Page Title, Search Bar & Sort Header */}
        <section className="bg-light-surface-container-low border-b border-light-outline-variant py-8">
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
                All Sculptures &amp; Collectibles
              </span>
            </nav>

            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-[clamp(1.75rem,3.5vw,2.5rem)] leading-[1.15] tracking-[-0.02em] font-bold text-light-on-surface">
                  All Collectibles &amp; Idols
                </h1>
                <p className="font-body text-[15px] text-light-on-surface-variant">
                  Filter by category, 3D material finish, scale, or search in
                  English and Hinglish (&ldquo;ganpati&rdquo;,
                  &ldquo;mahadev&rdquo;, &ldquo;murti&rdquo;).
                </p>
              </div>

              {/* Catalog Search + Sort Controls */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                <div className="relative w-full sm:w-auto sm:min-w-64">
                  <Search
                    className="h-4 w-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="catalog-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search sculptures, materials..."
                    aria-label="Filter catalog by keyword"
                    className="w-full pl-10 pr-8 py-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-body text-[13px] text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary focus:ring-2 focus:ring-light-primary/20"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-light-on-surface-variant hover:text-light-on-surface"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen((v) => !v)}
                    className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface"
                  >
                    <SlidersHorizontal className="h-4 w-4 text-light-primary" />
                    <span>Filters</span>
                  </button>

                  <label htmlFor="sort-select" className="sr-only">
                    Sort products
                  </label>
                  <select
                    id="sort-select"
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className="px-3.5 py-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-2 focus:ring-light-primary/20"
                  >
                    <option value="featured">Sort: Featured</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="rating">Top Rated</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* MAIN CATALOG LAYOUT: LEFT SIDEBAR FILTERS + RIGHT PRODUCT GRID */}
        <section
          id="catalog-grid"
          className="max-w-7xl mx-auto px-4 sm:px-6 py-8"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT SIDEBAR: CATEGORIES, MATERIALS, SCALE, PRICE & AVAILABILITY */}
            <aside
              aria-label="Catalog Filters"
              className={`${
                mobileFiltersOpen ? "flex" : "hidden lg:flex"
              } lg:col-span-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant p-6 flex-col gap-6`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-light-outline-variant">
                <span className="font-headline text-base font-semibold text-light-on-surface">
                  Filters
                </span>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="font-label text-xs font-semibold text-light-primary hover:underline"
                >
                  Clear All
                </button>
              </div>

              {/* Category Filter */}
              <div className="flex flex-col gap-2.5">
                <span className="font-label text-sm font-semibold text-light-on-surface">
                  Category
                </span>
                <div className="flex flex-col gap-2">
                  {categoryOptions.map((cat) => (
                    <label
                      key={cat.value}
                      className="flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="cat-filter"
                          checked={selectedCategory === cat.value}
                          onChange={() => setSelectedCategory(cat.value)}
                          className="accent-light-primary"
                        />
                        <span className="font-body text-[13px] text-light-on-surface">
                          {cat.label}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                        {categoryCounts[cat.value] ?? 0}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Material Finish Filter */}
              <div className="flex flex-col gap-2.5 pt-4 border-t border-light-outline-variant">
                <span className="font-label text-sm font-semibold text-light-on-surface">
                  Material Finish
                </span>
                <div className="flex flex-col gap-2">
                  {materials.map((mat) => (
                    <label
                      key={mat.id}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedMaterials.includes(mat.id)}
                        onChange={() => toggleMaterialFilter(mat.id)}
                        className="rounded accent-light-primary"
                      />
                      <span className="font-body text-[13px] text-light-on-surface">
                        {mat.name}
                        {mat.isDefault ? " (Default)" : ""}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Scale Filter */}
              <div className="flex flex-col gap-2.5 pt-4 border-t border-light-outline-variant">
                <span className="font-label text-sm font-semibold text-light-on-surface">
                  Scale
                </span>
                <div className="flex flex-col gap-2">
                  {scales.map((sc) => (
                    <label
                      key={sc.id}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedScales.includes(sc.id)}
                        onChange={() => toggleScaleFilter(sc.id)}
                        className="rounded accent-light-primary"
                      />
                      <span className="font-body text-[13px] text-light-on-surface">
                        {sc.label} ({sc.ratio})
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Price Range Filter */}
              <div className="flex flex-col gap-2.5 pt-4 border-t border-light-outline-variant">
                <span className="font-label text-sm font-semibold text-light-on-surface">
                  Price Range (INR)
                </span>
                <div className="flex flex-col gap-2">
                  {(
                    [
                      { value: "all", label: "Any Price" },
                      { value: "under-3000", label: "Under ₹3,000" },
                      { value: "3000-5000", label: "₹3,000 – ₹5,000" },
                      {
                        value: "above-5000",
                        label: "₹5,000+ (Silver & Large)",
                      },
                    ] as const
                  ).map((opt) => (
                    <label
                      key={opt.value}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <input
                        type="radio"
                        name="price-filter"
                        checked={priceFilter === opt.value}
                        onChange={() => setPriceFilter(opt.value)}
                        className="accent-light-primary"
                      />
                      <span className="font-body text-[13px] text-light-on-surface">
                        {opt.label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Delivery */}
              <div className="flex flex-col gap-2.5 pt-4 border-t border-light-outline-variant">
                <span className="font-label text-sm font-semibold text-light-on-surface">
                  Delivery
                </span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={codOnly}
                    onChange={(e) => setCodOnly(e.target.checked)}
                    className="rounded accent-light-primary"
                  />
                  <span className="font-body text-[13px] text-light-on-surface">
                    COD Eligible Only
                  </span>
                </label>
              </div>
            </aside>

            {/* RIGHT MAIN: RESULTS BAR + 3-COLUMN PRODUCT GRID */}
            <div className="lg:col-span-9 flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-body text-[13px] text-light-on-surface-variant tabular-nums">
                  Showing {filteredProducts.length} of {products.length}{" "}
                  sculptures ({activeMaterial.name} • {activeScale.label})
                </span>
                <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                  Guest-First • 30-Day Price Guarantee
                </span>
              </div>

              {filteredProducts.length === 0 ? (
                <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-8 text-center flex flex-col items-center gap-4">
                  <SearchX
                    className="h-10 w-10 text-light-on-surface-variant"
                    aria-hidden="true"
                  />
                  <h2 className="font-headline text-xl font-semibold text-light-on-surface">
                    No sculptures match those filters
                  </h2>
                  <p className="font-body text-[13px] text-light-on-surface-variant max-w-md">
                    Try clearing your material or price filters, or search for
                    &ldquo;ganpati&rdquo;, &ldquo;shiva&rdquo;,
                    &ldquo;buddha&rdquo;, or &ldquo;ronin&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold"
                  >
                    Reset All Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6 items-stretch">
                  {filteredProducts.map((product) => {
                    const priceInr = calculateConfiguredPrice(
                      product,
                      activeMaterial,
                      activeScale,
                    );
                    const wishlisted = isWishlisted(product.id);
                    return (
                      <article
                        key={product.id}
                        className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col justify-between gap-4 transition-transform duration-300 hover:-translate-y-1 hover:shadow-md"
                      >
                        <div className="flex flex-col gap-2.5">
                          <div className="relative w-full h-56 rounded-lg overflow-hidden bg-light-surface-container">
                            <Link
                              href={`/products/${product.slug}`}
                              className="block w-full h-full"
                            >
                              <Image
                                src={
                                  product.imageUrl ??
                                  "/images/products/vighnaharta-ganesha.jpg"
                                }
                                alt={product.name}
                                fill
                                sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                                className="object-cover transition-transform duration-500 hover:scale-105"
                              />
                            </Link>
                            <button
                              type="button"
                              aria-label={
                                wishlisted
                                  ? `Remove ${product.name} from Watchlist`
                                  : `Save ${product.name} to Watchlist`
                              }
                              onClick={() =>
                                toggleWatchlist(product.id, activeMaterial.id)
                              }
                              className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-light-surface-container-lowest/90 text-light-on-surface flex items-center justify-center hover:text-light-primary transition-colors"
                            >
                              <Heart
                                className={`h-4 w-4 ${
                                  wishlisted
                                    ? "fill-light-primary text-light-primary"
                                    : ""
                                }`}
                                aria-hidden="true"
                              />
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setStudioTarget({
                                  product,
                                  materialId: activeMaterial.id,
                                })
                              }
                              className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-dark-surface/85 text-dark-on-surface font-mono text-[10px] font-bold hover:bg-dark-surface transition-colors"
                            >
                              <Eye className="h-3 w-3 text-dark-primary" />
                              <span>3D</span>
                            </button>
                          </div>

                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[11px] font-bold uppercase text-light-primary">
                              {product.category}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-light-on-surface-variant">
                              <Star className="h-3 w-3 fill-accent text-accent" />
                              {product.rating.toFixed(1)}
                            </span>
                          </div>

                          <Link
                            href={`/products/${product.slug}`}
                            className="hover:text-light-primary transition-colors"
                          >
                            <h2 className="font-title text-lg font-semibold text-light-on-surface leading-snug">
                              {product.name}
                            </h2>
                          </Link>

                          <p className="font-body text-[13px] text-light-on-surface-variant line-clamp-1">
                            {product.subtitle}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-light-outline-variant flex items-center justify-between gap-2">
                          <div>
                            <span className="font-headline text-xl font-semibold text-light-on-surface tabular-nums block">
                              {formatInr(priceInr)}
                            </span>
                            <span className="font-mono text-[10px] font-bold text-light-on-surface-variant">
                              {activeMaterial.shortName} •{" "}
                              {activeMaterial.id === "sterling-silver"
                                ? "Prepaid Insured"
                                : "COD Eligible"}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              addToBag(
                                product,
                                activeMaterial.id,
                                activeScale.id,
                              )
                            }
                            className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold hover:bg-light-primary-container transition-colors active:scale-95"
                          >
                            Add to Bag
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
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
                href="/"
                className="font-body text-[13px] text-light-on-surface-variant hover:text-light-primary"
              >
                Home Studio
              </Link>
              <Link
                href="/track"
                className="font-body text-[13px] text-light-on-surface-variant hover:text-light-primary"
              >
                Track Order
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

      {/* 3D Material Studio Modal */}
      {studioTarget && (
        <Product3DStudioModal
          key={`${studioTarget.product.id}-${studioTarget.materialId}`}
          product={studioTarget.product}
          initialMaterialId={studioTarget.materialId}
          onClose={() => setStudioTarget(null)}
          onAddToBag={addToBag}
        />
      )}

      {/* Saved Watchlist Drawer */}
      <WatchlistDrawer
        isOpen={isWatchlistOpen}
        entries={watchlist}
        onClose={() => setIsWatchlistOpen(false)}
        onRemove={(productId) =>
          setWatchlist((prev) => prev.filter((w) => w.productId !== productId))
        }
        onMoveToBag={(prod, matId) => addToBag(prod, matId)}
        onOpenStudio={(prod, matId) =>
          setStudioTarget({ product: prod, materialId: matId })
        }
      />

      {/* Collector Bag Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        items={cartItems}
        onClose={() => setIsCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          setIsCheckoutOpen(true);
        }}
      />

      {/* Profile Drawer */}
      <ProfileDrawer
        key={`profile-${authUser?.id ?? "guest"}`}
        isOpen={isProfileOpen}
        user={authUser}
        orders={orders}
        addresses={savedAddresses}
        preferredMaterialId={selectedMaterialId}
        settings={profileSettings}
        onClose={() => setIsProfileOpen(false)}
        onAuthenticated={(usr) => {
          setAuthUser(usr);
          void syncAuthenticatedAccount();
        }}
        onLogout={() => {
          setAuthUser(null);
          setOrders([]);
          setSavedAddresses([]);
          try {
            localStorage.removeItem("ac_access_token");
          } catch {
            // Ignore
          }
        }}
        onUpdateUserName={(name) => {
          setAuthUser((prev) => (prev ? { ...prev, name } : prev));
          if (authUser) {
            void updateMySettings({
              name,
              preferredMaterialId: selectedMaterialId,
              smsUpdates: profileSettings.smsUpdates,
              emailUpdates: profileSettings.emailUpdates,
            }).catch(() => {});
          }
        }}
        onChangePreferredMaterial={(id) => {
          setSelectedMaterialId(id);
          if (authUser) {
            void updateMySettings({
              preferredMaterialId: id,
              smsUpdates: profileSettings.smsUpdates,
              emailUpdates: profileSettings.emailUpdates,
            }).catch(() => {});
          }
        }}
        onUpdateSettings={(next) => {
          setProfileSettings(next);
          if (authUser) {
            void updateMySettings({
              preferredMaterialId: selectedMaterialId,
              smsUpdates: next.smsUpdates,
              emailUpdates: next.emailUpdates,
            }).catch(() => {});
          }
        }}
        onRemoveAddress={(id) => {
          setSavedAddresses((prev) => prev.filter((a) => a.id !== id));
          if (authUser) {
            void deleteMyAddress(id).catch(() => {});
          }
        }}
      />

      {/* Checkout Modal */}
      <CheckoutModal
        key={`checkout-${authUser?.id ?? "guest"}`}
        isOpen={isCheckoutOpen}
        items={cartItems}
        user={authUser}
        savedAddresses={savedAddresses}
        onClose={() => setIsCheckoutOpen(false)}
        onAuthenticated={(usr) => {
          setAuthUser(usr);
          void syncAuthenticatedAccount();
        }}
        onAddAddress={(addr) => setSavedAddresses((prev) => [addr, ...prev])}
        onOrderComplete={(order) => {
          setOrders((prev) => [order, ...prev]);
          setCartItems([]);
        }}
      />

      <ConsentBanner onConsentSaved={() => {}} />
    </div>
  );
}
