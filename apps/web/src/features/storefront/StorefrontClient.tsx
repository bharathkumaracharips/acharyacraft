"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BookmarkPlus,
  Box,
  CheckCircle2,
  CreditCard,
  Eye,
  Heart,
  MousePointerClick,
  Pause,
  Play,
  RotateCw,
  SearchX,
  ShieldCheck,
  ShoppingBag,
  Sidebar,
  Sparkles,
  Star,
  Store,
  Truck,
  UserCheck,
  X,
} from "lucide-react";
import { StoreHeader } from "@/components/layout/StoreHeader";
import {
  LifecycleThreeStage,
  type LifecycleSceneSpec,
} from "@/components/storefront/LifecycleThreeStage";
import { WatchlistDrawer } from "@/components/storefront/WatchlistDrawer";
import { MobileStorefrontShell } from "@/components/storefront/MobileStorefrontShell";
import { ProfileDrawer } from "@/components/storefront/ProfileDrawer";
import { ConsentBanner } from "@/components/compliance/ConsentBanner";
import { CartDrawer } from "@/components/studio/CartDrawer";
import { CollectibleViewport3D } from "@/components/studio/CollectibleViewport3D";
import { trackEvent } from "@/lib/telemetry";
import { Product3DStudioModal } from "@/components/studio/Product3DStudioModal";
import { CheckoutModal } from "@/components/checkout/CheckoutModal";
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

const LIFECYCLE_SCENES: Array<{
  num: number;
  badge: string;
  stepLabel: string;
  title: string;
  caption: string;
  icon: typeof Store;
  three: LifecycleSceneSpec;
}> = [
  {
    num: 1,
    badge: "SCENE 01 / 05",
    stepLabel: "Explore Products",
    title: "Explore Sacred Idols & Collectibles",
    caption: "Browse sacred idols, decor, and anime collectibles in 3D.",
    icon: Store,
    three: {
      color: 0x9a3412,
      wireframe: false,
      metalness: 0.25,
      roughness: 0.65,
      speed: 0.006,
      ringColor: 0x8b716a,
    },
  },
  {
    num: 2,
    badge: "SCENE 02 / 05",
    stepLabel: 'Click "Remix in AI"',
    title: 'Click "Remix in AI" on Any Product',
    caption: "Tap Remix in AI to lock the product mesh as your Main Reference.",
    icon: MousePointerClick,
    three: {
      color: 0xffb59f,
      wireframe: true,
      metalness: 0.4,
      roughness: 0.4,
      speed: 0.012,
      ringColor: 0xffb59f,
    },
  },
  {
    num: 3,
    badge: "SCENE 03 / 05",
    stepLabel: "Open AI Studio Interface",
    title: "AI Co-Creation Studio Opens",
    caption: "Your product loads into the Studio with NotebookLM-style Sources.",
    icon: Sidebar,
    three: {
      color: 0xa0caff,
      wireframe: true,
      metalness: 0.5,
      roughness: 0.35,
      speed: 0.009,
      ringColor: 0xa0caff,
    },
  },
  {
    num: 4,
    badge: "SCENE 04 / 05",
    stepLabel: "Edit, Add Reference & Generate",
    title: "Edit, Add Reference & Generate",
    caption:
      "Attach new references, refine the prompt, and generate in Chola Bronze.",
    icon: Sparkles,
    three: {
      color: 0xd97706,
      wireframe: false,
      metalness: 0.85,
      roughness: 0.25,
      speed: 0.016,
      ringColor: 0xfd8a42,
    },
  },
  {
    num: 5,
    badge: "SCENE 05 / 05",
    stepLabel: "Place Order & Confirmed",
    title: "Order Placed & Confirmed",
    caption: "Place your custom foundry order and track casting to delivery.",
    icon: CheckCircle2,
    three: {
      color: 0x15803d,
      wireframe: false,
      metalness: 0.65,
      roughness: 0.3,
      speed: 0.008,
      ringColor: 0x15803d,
    },
  },
];

const PBR_CLASS_MAP: Record<MaterialId, string> = {
  "resin-cast": "pbr-resin-cast",
  "resin-print": "pbr-8k-resin-print",
  "chola-bronze": "pbr-resin-cast",
  "cast-iron": "pbr-cast-iron",
  "sterling-silver": "pbr-sterling-silver-925",
  "gold-18k": "pbr-resin-cast",
  "gold-22k": "pbr-resin-cast",
};

const MATERIAL_SWATCH_MAP: Record<MaterialId, string> = {
  "resin-cast": "bg-amber-600",
  "resin-print": "bg-slate-400",
  "chola-bronze": "bg-amber-700",
  "cast-iron": "bg-zinc-700",
  "sterling-silver": "bg-zinc-200",
  "gold-18k": "bg-yellow-400",
  "gold-22k": "bg-amber-400",
};

export function StorefrontClient() {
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
  const [selectedMaterialId, setSelectedMaterialId] =
    useState<MaterialId>(DEFAULT_MATERIAL_ID);
  const [heroScaleId, setHeroScaleId] =
    useState<ScaleOptionId>(DEFAULT_SCALE_ID);
  const [heroUseLive3D, setHeroUseLive3D] = useState(false);
  const [tiltDeg, setTiltDeg] = useState({ x: 0, y: 0 });
  const [sheenKey, setSheenKey] = useState(0);
  const [activeScene, setActiveScene] = useState(1);
  const [isTourPlaying, setIsTourPlaying] = useState(true);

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

  const activeMaterial = useMemo(
    () => materials.find((m) => m.id === selectedMaterialId) ?? materials[0],
    [materials, selectedMaterialId],
  );
  const defaultScale = useMemo(
    () => scales.find((s) => s.id === DEFAULT_SCALE_ID) ?? scales[0],
    [scales],
  );
  const heroScale = useMemo(
    () => scales.find((s) => s.id === heroScaleId) ?? defaultScale,
    [scales, heroScaleId, defaultScale],
  );

  // Hydrate catalog from SQLite API on mount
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
      .catch(() => {
        // Keep initial catalog if API is offline
      });
    return () => {
      ignore = true;
    };
  }, []);

  // Hydrate authenticated profile, addresses, watchlist, settings & orders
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
      // Ignore if token is absent/expired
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

  const heroProduct = useMemo(
    () =>
      products.find((p) => p.slug === "vighnaharta-ganesha") ?? products[0],
    [products],
  );

  const heroPriceInr = useMemo(
    () => calculateConfiguredPrice(heroProduct, activeMaterial, heroScale),
    [heroProduct, activeMaterial, heroScale],
  );

  const heroWeightGrams = useMemo(() => {
    const baseGrams = heroScale.id === "collector" ? 780 : 320;
    const densityFactor =
      selectedMaterialId === "sterling-silver"
        ? 1.55
        : selectedMaterialId === "cast-iron"
          ? 1.85
          : selectedMaterialId === "resin-print"
            ? 0.92
            : 1.0;
    return Math.round(baseGrams * densityFactor);
  }, [heroScale.id, selectedMaterialId]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matches = products.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) {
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

    return [...matches].sort((a, b) => a.popularityRank - b.popularityRank);
  }, [searchQuery, selectedCategory, products]);

  // Page ping heartbeat (15s) for dwell-time signal
  useEffect(() => {
    const start = Date.now();
    const interval = setInterval(() => {
      void trackEvent("page_ping", {
        page_url: window.location.pathname,
        active_dwell_ms: Date.now() - start,
        max_scroll_depth_pct: Math.min(
          100,
          Math.round(
            ((window.scrollY + window.innerHeight) /
              Math.max(1, document.body.scrollHeight)) *
              100,
          ),
        ),
      });
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const totalBagCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const addToBag = (
    product: CollectibleProduct,
    materialId: MaterialId = selectedMaterialId,
    scaleId: ScaleOptionId = DEFAULT_SCALE_ID,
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

  const handleSelectMaterial = (matId: MaterialId) => {
    setSelectedMaterialId(matId);
    setSheenKey((k) => k + 1);
  };

  useEffect(() => {
    if (!isTourPlaying) return;
    const timer = setInterval(() => {
      setActiveScene((s) => (s >= 5 ? 1 : s + 1));
    }, 3600);
    return () => clearInterval(timer);
  }, [isTourPlaying]);

  const currentSceneMeta =
    LIFECYCLE_SCENES.find((s) => s.num === activeScene) ?? LIFECYCLE_SCENES[0];

  return (
    <div
      id="top"
      className="min-h-screen bg-light-surface text-light-on-surface font-body"
    >
      {/* Dedicated Zero-Vertical-Scroll Mobile App Shell (< md) */}
      <MobileStorefrontShell
        products={products}
        materials={MATERIALS}
        selectedMaterialId={selectedMaterialId}
        onSelectMaterial={handleSelectMaterial}
        onOpenWatchlist={() => setIsWatchlistOpen(true)}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenProfile={() => setIsProfileOpen(true)}
        watchlistCount={isHydrated ? watchlist.length : 0}
        cartCount={isHydrated ? totalBagCount : 0}
        user={isHydrated ? authUser : null}
      />

      {/* Desktop Storefront (md+) */}
      <div className="hidden md:block">
        <StoreHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          watchlistCount={isHydrated ? watchlist.length : 0}
          cartCount={isHydrated ? totalBagCount : 0}
          user={isHydrated ? authUser : null}
          onOpenWatchlist={() => setIsWatchlistOpen(true)}
          onOpenCart={() => setIsCartOpen(true)}
          onOpenProfile={() => setIsProfileOpen(true)}
          onSelectCategory={(cat) => setSelectedCategory(cat as CategoryId)}
        />

        <main className="w-full overflow-x-clip">
        {/* HERO + SHOPPABLE 3D MATERIAL CUSTOMIZER */}
        <section
          id="studio"
          className="max-w-7xl mx-auto px-4 sm:px-6 min-h-[calc(100dvh-5rem)] flex items-center py-6 sm:py-8 lg:py-10"
        >
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            {/* Left Column: Storefront Hero & CTAs */}
            <div className="lg:col-span-6 flex flex-col gap-4 sm:gap-5">
              <div className="animate-hero-in flex flex-wrap items-center gap-2">
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success text-on-success font-label text-xs font-semibold"
                >
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hand-Cast in India</span>
                </span>
                <span className="font-mono text-[11px] font-bold tracking-wider text-light-on-surface-variant">
                  Idols • Home Decor • Anime Collectibles
                </span>
              </div>

              <h1 className="animate-hero-delay-1 font-headline text-[clamp(2rem,4vw,3.5rem)] leading-[1.08] tracking-[-0.03em] font-bold text-light-on-surface text-balance">
                Sculptures Cast in Your Choice of Material.
              </h1>

              <p className="animate-hero-delay-2 font-body text-[clamp(0.95rem,1.2vw,1.125rem)] leading-relaxed text-light-on-surface-variant max-w-prose text-pretty">
                Preview any sacred idol, modern decor vessel, or anime
                collectible in 3D. Choose{" "}
                <strong className="font-semibold text-light-on-surface">
                  Resin Cast
                </strong>
                ,{" "}
                <strong className="font-semibold text-light-on-surface">
                  8K Resin Print
                </strong>
                ,{" "}
                <strong className="font-semibold text-light-on-surface">
                  Sterling Silver 925
                </strong>
                , or{" "}
                <strong className="font-semibold text-light-on-surface">
                  Cast Iron
                </strong>
                —or design a custom piece with AI.
              </p>

              {/* Primary Storefront Actions */}
              <div className="animate-hero-delay-2 flex flex-col gap-4 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href="#catalog"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold transition-transform duration-150 hover:bg-light-primary-container active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary"
                  >
                    <span>Shop Collection</span>
                  </a>

                  <Link
                    href="/studio"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-sm font-semibold transition-colors duration-150 hover:bg-light-surface-container active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary"
                  >
                    <Sparkles
                      className="h-4 w-4 text-light-primary"
                      aria-hidden="true"
                    />
                    <span>Design Custom Piece</span>
                  </Link>
                </div>

                {/* Shopper Promise Strip */}
                <div className="grid grid-cols-3 gap-4 pt-4 border-t border-light-outline-variant">
                  <div className="flex flex-col">
                    <span className="font-headline text-lg sm:text-xl font-semibold text-light-on-surface">
                      Zero Signup
                    </span>
                    <span className="font-body text-[13px] text-light-on-surface-variant">
                      Browse &amp; add as guest
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-headline text-lg sm:text-xl font-semibold text-light-on-surface">
                      UPI &amp; COD
                    </span>
                    <span className="font-body text-[13px] text-light-on-surface-variant">
                      Insured India delivery
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-headline text-lg sm:text-xl font-semibold text-light-on-surface">
                      7-Day Return
                    </span>
                    <span className="font-body text-[13px] text-light-on-surface-variant">
                      30-day price guarantee
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Shoppable 3D Product Customizer */}
            <div className="lg:col-span-6 studio-perspective">
              <div className="relative rounded-2xl bg-dark-surface-container-low text-dark-on-surface border border-dark-outline-variant p-4 sm:p-5 lg:p-6 overflow-hidden shadow-2xl">
                {/* Top Product Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-dark-outline-variant">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-dark-primary" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-dark-primary" />
                    </span>
                    <span className="font-mono text-[11px] font-bold tracking-wider text-dark-on-surface">
                      LIVE 3D PREVIEW • {heroProduct.name.toUpperCase()}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Live 3D Toggle */}
                    <button
                      type="button"
                      onClick={() => setHeroUseLive3D((v) => !v)}
                      aria-pressed={heroUseLive3D}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-mono text-[11px] font-bold border transition-colors ${
                        heroUseLive3D
                          ? "border-dark-primary bg-dark-primary/15 text-dark-primary"
                          : "border-dark-outline-variant bg-dark-surface-container-high text-dark-on-surface-variant hover:text-dark-on-surface"
                      }`}
                    >
                      <RotateCw className="h-3 w-3" />
                      <span>{heroUseLive3D ? "Studio Photo" : "3D Orbit"}</span>
                    </button>

                    {/* Scale Toggle (6 in vs 10 in) */}
                    <div className="flex items-center gap-1 bg-dark-surface-container-high p-1 rounded-full">
                      <button
                        type="button"
                        onClick={() => setHeroScaleId("standard")}
                        aria-pressed={heroScaleId === "standard"}
                        className={`px-3 py-1 rounded-full font-mono text-[11px] font-bold transition-colors ${
                          heroScaleId === "standard"
                            ? "bg-dark-primary text-dark-on-primary"
                            : "text-dark-on-surface-variant hover:text-dark-on-surface"
                        }`}
                      >
                        6 in Desk
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroScaleId("collector")}
                        aria-pressed={heroScaleId === "collector"}
                        className={`px-3 py-1 rounded-full font-mono text-[11px] font-bold transition-colors ${
                          heroScaleId === "collector"
                            ? "bg-dark-primary text-dark-on-primary"
                            : "text-dark-on-surface-variant hover:text-dark-on-surface"
                        }`}
                      >
                        10 in Display
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3D Viewport Stage */}
                <div
                  onMouseMove={(e) => {
                    if (heroUseLive3D) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const xPct = (e.clientX - rect.left) / rect.width - 0.5;
                    const yPct = (e.clientY - rect.top) / rect.height - 0.5;
                    setTiltDeg({
                      x: Number((-yPct * 12).toFixed(2)),
                      y: Number((xPct * 14).toFixed(2)),
                    });
                  }}
                  onMouseLeave={() => setTiltDeg({ x: 0, y: 0 })}
                  className="relative my-3 sm:my-4 h-[clamp(13.5rem,33dvh,21rem)] rounded-xl bg-dark-surface-container-lowest overflow-hidden flex items-center justify-center"
                >
                  {heroUseLive3D ? (
                    <CollectibleViewport3D
                      modelType={heroProduct.modelType}
                      modelAssetUrl={heroProduct.modelAssetUrl}
                      productName={heroProduct.name}
                      material={activeMaterial}
                    />
                  ) : (
                    <>
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-25">
                        <div className="w-64 h-64 rounded-full border border-dashed border-dark-outline animate-orbit-slow" />
                      </div>

                      <div
                        style={{
                          transform: `rotateX(${tiltDeg.x}deg) rotateY(${tiltDeg.y}deg)`,
                          transition: "transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
                          transformStyle: "preserve-3d",
                        }}
                        className="relative w-full h-full flex items-center justify-center p-4"
                      >
                        <Image
                          src={
                            heroProduct.imageUrl ??
                            "/images/products/vighnaharta-ganesha.jpg"
                          }
                          alt={`${heroProduct.name} 3D Collectible Sculpture`}
                          width={320}
                          height={320}
                          className={`animate-float-sculpture max-h-[clamp(11rem,28dvh,18rem)] w-auto object-contain rounded-lg transition-all duration-300 ${PBR_CLASS_MAP[selectedMaterialId]}`}
                        />
                      </div>

                      {sheenKey > 0 && (
                        <div
                          key={sheenKey}
                          className="animate-sheen-active pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                        />
                      )}
                    </>
                  )}

                  {/* Floating Quick Specs */}
                  <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded bg-dark-surface/85 border border-dark-outline-variant font-mono text-[11px] font-bold text-dark-on-surface">
                      MATERIAL:{" "}
                      <span className="text-dark-primary">
                        {activeMaterial.name}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setStudioTarget({
                          product: heroProduct,
                          materialId: selectedMaterialId,
                        })
                      }
                      className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded bg-dark-surface/85 border border-dark-outline-variant font-mono text-[11px] font-bold text-dark-on-surface-variant hover:text-dark-primary transition-colors"
                    >
                      <Box className="h-3 w-3" />
                      <span>Full 3D Studio</span>
                    </button>
                  </div>
                </div>

                {/* Live Price & Weight Bar */}
                <div className="flex items-end justify-between gap-4 pb-4">
                  <div>
                    <span className="font-mono text-[11px] font-bold text-dark-on-surface-variant block">
                      Selected Material &amp; Weight
                    </span>
                    <span className="font-headline text-base font-semibold text-dark-on-surface">
                      {activeMaterial.name} • {heroWeightGrams}g
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-[11px] font-bold text-dark-on-surface-variant block">
                      Price (incl. GST)
                    </span>
                    <span className="font-headline text-[28px] leading-[34px] font-semibold text-dark-primary tabular-nums">
                      {formatInr(heroPriceInr)}
                    </span>
                  </div>
                </div>

                {/* 4 Material Selector Chips */}
                <div
                  className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4"
                  role="group"
                  aria-label="Select casting material"
                >
                  {materials.map((mat) => {
                    const isActive = mat.id === selectedMaterialId;
                    return (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => handleSelectMaterial(mat.id)}
                        aria-pressed={isActive}
                        className={`flex flex-col items-start p-2.5 rounded-lg border text-left transition-all duration-150 ${
                          isActive
                            ? "border-dark-primary bg-dark-surface-container-highest"
                            : "border-dark-outline-variant bg-dark-surface-container hover:border-dark-primary"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 w-full">
                          <span
                            className={`w-3 h-3 rounded-full shrink-0 border border-white/25 ${MATERIAL_SWATCH_MAP[mat.id]}`}
                          />
                          <span className="font-label text-xs font-semibold text-dark-on-surface truncate">
                            {mat.name}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] font-bold text-dark-on-surface-variant mt-1">
                          {mat.id === "resin-cast"
                            ? "Default (1.0x)"
                            : `${mat.priceMultiplier.toFixed(1)}x`}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Instant Add to Bag CTA */}
                <button
                  type="button"
                  onClick={() =>
                    addToBag(heroProduct, selectedMaterialId, heroScaleId)
                  }
                  className="w-full py-3.5 px-6 rounded-full bg-dark-primary text-dark-on-primary font-label text-sm font-semibold flex items-center justify-center gap-2 transition-transform duration-150 hover:opacity-95 active:scale-[0.98]"
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Add {activeMaterial.name} to Bag —{" "}
                    {formatInr(heroPriceInr)}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* MOST SELLING & TOP TRENDING COLLECTIBLES */}
        <section
          id="catalog"
          className="bg-light-surface-container-low border-y border-light-outline-variant min-h-[calc(100dvh-5rem)] py-10 sm:py-14 lg:py-16 flex flex-col justify-center"
        >
          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
              <div>
                <span className="font-mono text-[11px] font-bold tracking-wider uppercase text-light-primary block mb-1.5">
                  Top Trending • Most Selling Designs
                </span>
                <h2 className="font-headline text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.15] tracking-[-0.02em] font-bold text-light-on-surface">
                  Most Selling Sculptures
                </h2>
                <p className="font-body text-[15px] text-light-on-surface-variant mt-1">
                  Hand-picked collector favorites across Sacred Idols, Home
                  Decor, and Anime &amp; Cinema.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
                {selectedCategory !== "All" && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("All")}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-xs font-semibold text-light-primary hover:border-light-primary transition-colors"
                  >
                    <span>{selectedCategory}</span>
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <Link
                  href="/products"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold hover:bg-light-primary-container transition-colors active:scale-95"
                >
                  <span>Explore More</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {searchQuery.trim() && (
              <div className="mb-6 flex items-center justify-between rounded-xl border border-light-outline-variant bg-light-surface-container-lowest px-4 py-2.5 text-sm">
                <span>
                  Showing <strong>{filteredProducts.length}</strong> results for{" "}
                  <span className="font-mono font-bold text-light-primary">
                    &ldquo;{searchQuery}&rdquo;
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="inline-flex items-center gap-1 font-label text-xs font-semibold text-light-primary hover:underline"
                >
                  <X className="h-3.5 w-3.5" />
                  Clear search
                </button>
              </div>
            )}

            {/* Product Grid */}
            {filteredProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest py-16 text-center">
                <SearchX className="h-10 w-10 text-light-on-surface-variant mb-3" />
                <p className="font-headline text-lg font-semibold text-light-on-surface">
                  No matching collectibles found
                </p>
                <p className="font-body text-sm text-light-on-surface-variant mt-1">
                  Try searching for Ganesha, Shiva, Buddha, Ronin, or switch
                  category filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCategory("All");
                  }}
                  className="mt-4 px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {filteredProducts.map((product) => {
                  const displayPrice = calculateConfiguredPrice(
                    product,
                    activeMaterial,
                    defaultScale,
                  );
                  const wishlisted = isWishlisted(product.id);
                  return (
                    <article
                      key={product.id}
                      className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden flex flex-col group transition-shadow hover:shadow-lg"
                    >
                      <div className="relative aspect-square bg-light-surface-container overflow-hidden">
                        <Link
                          href={`/products/${product.slug}`}
                          onClick={() =>
                            void trackEvent("product_list_click", {
                              sku: product.sku,
                              list_id: "storefront_catalog",
                              rank_pos: product.popularityRank,
                            })
                          }
                          className="block w-full h-full"
                        >
                          <Image
                            src={
                              product.imageUrl ??
                              "/images/products/vighnaharta-ganesha.jpg"
                            }
                            alt={product.name}
                            fill
                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                            className="object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        </Link>
                        {product.isPopular ? (
                          <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary font-mono text-[11px] font-bold">
                            Popular
                          </span>
                        ) : (
                          <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-dark-surface/85 text-dark-on-surface font-mono text-[11px] font-bold">
                            {product.collection}
                          </span>
                        )}

                        <button
                          type="button"
                          aria-label={
                            wishlisted
                              ? `Remove ${product.name} from watchlist`
                              : `Save ${product.name} to watchlist`
                          }
                          onClick={() =>
                            toggleWatchlist(product.id, selectedMaterialId)
                          }
                          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-light-surface/90 text-light-on-surface flex items-center justify-center hover:text-light-primary transition-colors shadow-sm"
                        >
                          <Heart
                            className={`h-4 w-4 ${
                              wishlisted
                                ? "fill-light-primary text-light-primary"
                                : ""
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setStudioTarget({
                              product,
                              materialId: selectedMaterialId,
                            })
                          }
                          className="absolute bottom-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-dark-surface/85 text-dark-on-surface font-mono text-[11px] font-bold hover:bg-dark-surface transition-colors"
                        >
                          <Eye className="h-3 w-3 text-dark-primary" />
                          <span>3D Studio</span>
                        </button>
                      </div>

                      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                              {product.category}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-accent">
                              <Star className="h-3 w-3 fill-accent text-accent" />
                              {product.rating.toFixed(1)}
                            </span>
                          </div>
                          <Link
                            href={`/products/${product.slug}`}
                            className="block font-headline text-base font-semibold text-light-on-surface mt-1 hover:text-light-primary transition-colors"
                          >
                            {product.name}
                          </Link>
                          <p className="font-body text-[13px] text-light-on-surface-variant line-clamp-1">
                            {product.subtitle}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-light-outline-variant">
                          <div>
                            <span className="font-mono text-[10px] font-bold text-light-on-surface-variant block">
                              {activeMaterial.name}
                            </span>
                            <span className="font-headline text-xl font-semibold text-light-primary tabular-nums">
                              {formatInr(displayPrice)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              addToBag(
                                product,
                                selectedMaterialId,
                                DEFAULT_SCALE_ID,
                              )
                            }
                            className="px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold hover:bg-light-primary-container transition-colors active:scale-95"
                          >
                            Add to Bag
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* CUSTOM AI CO-CREATION STUDIO: 5-SCENE 3D LIFECYCLE TUTORIAL */}
        <section
          id="ai-studio"
          className="bg-dark-surface text-dark-on-surface min-h-[min(82dvh,48rem)] py-12 sm:py-16 flex items-center border-b border-dark-outline-variant"
        >
          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left (5 cols): Story & Interactive 5-Scene Tutorial Stepper */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <span className="font-mono text-[11px] font-bold tracking-wider text-dark-primary">
                INTERACTIVE 3D LIFECYCLE • AI CO-CREATION
              </span>
              <h2 className="font-headline text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.15] tracking-[-0.02em] font-bold text-dark-on-surface text-balance">
                Imagine It. Preview in 3D. We Cast &amp; Ship It.
              </h2>
              <p className="font-body text-[15px] leading-6 text-dark-on-surface-variant text-pretty">
                Watch the 5-step journey from browsing our catalog to remixing
                in AI Studio, adding references, and placing your custom foundry
                order.
              </p>

              {/* 5-Scene Stepper */}
              <div className="rounded-xl bg-dark-surface-container-low border border-dark-outline-variant divide-y divide-dark-outline-variant overflow-hidden">
                {LIFECYCLE_SCENES.map((sc) => {
                  const Icon = sc.icon;
                  const isCurrent = sc.num === activeScene;
                  return (
                    <button
                      key={sc.num}
                      type="button"
                      onClick={() => setActiveScene(sc.num)}
                      className={`w-full px-4 py-3 flex items-center justify-between gap-2 text-left transition-colors ${
                        isCurrent
                          ? "bg-dark-surface-container-high"
                          : "hover:bg-dark-surface-container"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`font-mono text-[11px] font-bold shrink-0 ${
                            isCurrent
                              ? "text-dark-primary"
                              : "text-dark-on-surface-variant"
                          }`}
                        >
                          0{sc.num}
                        </span>
                        <span
                          className={`font-label text-xs font-semibold truncate ${
                            isCurrent
                              ? "text-dark-on-surface"
                              : "text-dark-on-surface-variant"
                          }`}
                        >
                          {sc.stepLabel}
                        </span>
                      </div>
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isCurrent
                            ? "text-dark-primary"
                            : "text-dark-on-surface-variant"
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Link
                  href="/studio"
                  className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-dark-primary text-dark-on-primary font-label text-sm font-semibold hover:opacity-95 transition-opacity"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Open AI Studio</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setIsTourPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-xs font-semibold hover:border-dark-primary transition-colors"
                >
                  {isTourPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pause Tour</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Play Tour</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right (7 cols): Three.js 3D Interactive Lifecycle Stage */}
            <div className="lg:col-span-7 rounded-xl bg-dark-surface-container-low border border-dark-outline-variant overflow-hidden flex flex-col">
              {/* Top Scene Status Bar */}
              <div className="px-4 py-3 border-b border-dark-outline-variant bg-dark-surface-container flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2.5 py-1 rounded-full bg-dark-primary text-dark-on-primary font-mono text-[11px] font-bold shrink-0">
                    {currentSceneMeta.badge}
                  </span>
                  <span className="font-label text-sm font-semibold text-dark-on-surface truncate">
                    {currentSceneMeta.title}
                  </span>
                </div>
                <span className="font-mono text-[11px] font-bold text-dark-tertiary shrink-0">
                  THREE.JS PBR STAGE
                </span>
              </div>

              {/* Three.js WebGL 3D Viewport + Synchronized Tutorial Overlay */}
              <div className="relative h-96 bg-dark-surface-container-lowest overflow-hidden">
                <LifecycleThreeStage sceneSpec={currentSceneMeta.three} />

                {activeScene === 1 && (
                  <div className="absolute inset-x-4 bottom-4 rounded-lg bg-dark-surface-container/95 border border-dark-outline-variant p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative w-12 h-12 rounded overflow-hidden border border-dark-outline-variant shrink-0">
                        <Image
                          src={
                            heroProduct.imageUrl ??
                            "/images/products/vighnaharta-ganesha.jpg"
                          }
                          alt={heroProduct.name}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-headline text-sm font-semibold text-dark-on-surface truncate">
                          {heroProduct.name}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-dark-on-surface-variant">
                          6 in • Resin Cast • ₹2,499
                        </span>
                      </div>
                    </div>
                    <span className="px-3 py-1.5 rounded-full bg-dark-surface-container-high border border-dark-outline-variant font-label text-xs font-semibold text-dark-on-surface shrink-0">
                      Browsing Catalog
                    </span>
                  </div>
                )}

                {activeScene === 2 && (
                  <div className="absolute inset-x-4 bottom-4 rounded-lg bg-dark-surface-container/95 border border-dark-primary p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative w-12 h-12 rounded overflow-hidden border border-dark-primary shrink-0">
                        <Image
                          src={
                            heroProduct.imageUrl ??
                            "/images/products/vighnaharta-ganesha.jpg"
                          }
                          alt={heroProduct.name}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-headline text-sm font-semibold text-dark-on-surface truncate">
                          Product Selected
                        </span>
                        <span className="font-body text-xs text-dark-on-surface-variant">
                          Locking base geometry as Main Reference...
                        </span>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-dark-primary text-dark-on-primary font-label text-xs font-semibold shrink-0">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remix in AI</span>
                    </span>
                  </div>
                )}

                {activeScene === 3 && (
                  <div className="absolute inset-x-4 bottom-4 rounded-lg bg-dark-surface-container/95 border border-dark-outline-variant p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <BookmarkPlus
                        className="h-5 w-5 text-dark-primary shrink-0"
                        aria-hidden="true"
                      />
                      <div className="flex flex-col">
                        <span className="font-label text-sm font-semibold text-dark-on-surface">
                          AI Studio • Sources Loaded
                        </span>
                        <span className="font-mono text-[11px] font-bold text-dark-on-surface-variant">
                          MAIN MODEL: {heroProduct.name} (Locked)
                        </span>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-dark-surface-container-high font-mono text-[11px] font-bold text-dark-tertiary self-start sm:self-center">
                      3 FREE GENS LEFT
                    </span>
                  </div>
                )}

                {activeScene === 4 && (
                  <div className="absolute inset-x-4 bottom-4 rounded-lg bg-dark-surface-container/95 border border-dark-secondary p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-dark-secondary">
                        + ADDED REF: Lotus Pedestal Relief
                      </span>
                      <span className="font-mono text-[11px] font-bold text-dark-primary">
                        CHOLA BRONZE PBR
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-body text-[13px] text-dark-on-surface truncate">
                        &ldquo;Deepen lotus relief &amp; cast in aged Chola
                        bronze...&rdquo;
                      </span>
                      <span className="px-3 py-1 rounded-full bg-dark-primary text-dark-on-primary font-label text-xs font-semibold shrink-0">
                        Generated ✓
                      </span>
                    </div>
                  </div>
                )}

                {activeScene === 5 && (
                  <div className="absolute inset-x-4 bottom-4 rounded-lg bg-dark-surface-container/95 border border-success p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <CheckCircle2
                        className="h-6 w-6 text-success shrink-0"
                        aria-hidden="true"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="font-headline text-sm font-semibold text-dark-on-surface truncate">
                          Order #AC-2026-8419 Successful!
                        </span>
                        <span className="font-body text-xs text-dark-on-surface-variant">
                          Foundry casting queued • Ships in 3–4 days
                        </span>
                      </div>
                    </div>
                    <span className="px-3 py-1.5 rounded-full bg-success text-on-success font-label text-xs font-semibold shrink-0">
                      Confirmed ✓
                    </span>
                  </div>
                )}
              </div>

              {/* Bottom Caption & Scene Progress Dots */}
              <div className="px-4 py-3 border-t border-dark-outline-variant bg-dark-surface-container flex items-center justify-between gap-4">
                <p className="font-body text-[13px] text-dark-on-surface-variant truncate">
                  {currentSceneMeta.caption}
                </p>
                <div
                  className="flex items-center gap-1.5 shrink-0"
                  aria-label="Tutorial progress"
                >
                  {LIFECYCLE_SCENES.map((sc) => (
                    <button
                      key={sc.num}
                      type="button"
                      aria-label={`Scene ${sc.num}`}
                      onClick={() => setActiveScene(sc.num)}
                      className={`h-1.5 rounded-full transition-all ${
                        sc.num === activeScene
                          ? "w-5 bg-dark-primary"
                          : "w-2 bg-dark-outline-variant"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SHOPPER TRUST & ORDER TRACKING HIGHLIGHTS */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 lg:py-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="p-6 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2">
              <UserCheck
                className="h-6 w-6 text-light-primary"
                aria-hidden="true"
              />
              <h3 className="font-headline text-base font-semibold text-light-on-surface">
                Guest-First Shopping
              </h3>
              <p className="font-body text-[13px] text-light-on-surface-variant">
                Add to bag and watchlist freely. Verify via mobile OTP only when
                checking out.
              </p>
            </div>

            <Link
              href="/track"
              className="p-6 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2 hover:border-light-primary transition-colors group"
            >
              <Truck
                className="h-6 w-6 text-light-primary group-hover:translate-x-0.5 transition-transform"
                aria-hidden="true"
              />
              <h3 className="font-headline text-base font-semibold text-light-on-surface">
                5-Stage Live Tracking
              </h3>
              <p className="font-body text-[13px] text-light-on-surface-variant">
                Follow your piece from 3D printing and casting through curing
                and courier dispatch.
              </p>
            </Link>

            <div className="p-6 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2">
              <CreditCard
                className="h-6 w-6 text-light-primary"
                aria-hidden="true"
              />
              <h3 className="font-headline text-base font-semibold text-light-on-surface">
                UPI, Cards &amp; COD
              </h3>
              <p className="font-body text-[13px] text-light-on-surface-variant">
                Instant UPI checkout or Cash on Delivery across 19,000+ Indian
                pincodes.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2">
              <ShieldCheck
                className="h-6 w-6 text-light-primary"
                aria-hidden="true"
              />
              <h3 className="font-headline text-base font-semibold text-light-on-surface">
                Transparent Pricing
              </h3>
              <p className="font-body text-[13px] text-light-on-surface-variant">
                Server-verified INR pricing with 30-day lowest price disclosure
                and zero hidden fees.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* E-COMMERCE FOOTER */}
      <footer className="bg-light-surface-container border-t border-light-outline-variant py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <span className="font-headline text-base font-semibold text-light-on-surface block">
              Acharya Craft — acharyacraft.com
            </span>
            <p className="font-body text-[13px] text-light-on-surface-variant mt-1">
              Precision 3D-printed and cast collectibles handcrafted in India.
              Resin Cast · 8K Resin Print · Sterling Silver 925 · Cast Iron.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-label text-xs font-semibold text-light-on-surface-variant">
            <a href="#catalog" className="hover:text-light-primary">
              Catalog
            </a>
            <Link href="/track" className="hover:text-light-primary">
              Track Order
            </Link>
            <Link href="/support" className="hover:text-light-primary">
              Help &amp; Support
            </Link>
            <Link href="/admin" className="hover:text-light-primary">
              Admin
            </Link>
            <Link href="/admin/db" className="hover:text-light-primary">
              DB Inspector
            </Link>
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

      {/* Profile, Login, Orders & Settings Drawer */}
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

      {/* Amazon-style Step-by-Step Checkout */}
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

      {/* DPDP Consent Preferences Banner */}
      <ConsentBanner onConsentSaved={() => {}} />
    </div>
  );
}
