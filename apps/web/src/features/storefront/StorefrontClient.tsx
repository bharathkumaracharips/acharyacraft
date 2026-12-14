"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ArrowUpDown, Flame, SearchX, ShieldCheck, X } from "lucide-react";
import { StoreHeader } from "@/components/layout/StoreHeader";
import { CatalogSidebar } from "@/components/storefront/CatalogSidebar";
import { ProductCard } from "@/components/storefront/ProductCard";
import { WatchlistDrawer } from "@/components/storefront/WatchlistDrawer";
import { ProfileDrawer } from "@/components/storefront/ProfileDrawer";
import { ConsentBanner } from "@/components/compliance/ConsentBanner";
import { CartDrawer } from "@/components/studio/CartDrawer";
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
  CollectionId,
  DeliveryAddress,
  MaterialId,
  MaterialSpec,
  OrderRecord,
  ProfileSettings,
  ScaleOption,
  ScaleOptionId,
  WatchlistEntry,
} from "@/types/store";

type SortMode = "popular" | "price-asc" | "price-desc" | "rating";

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
  const [selectedCollection, setSelectedCollection] = useState<
    CollectionId | "All"
  >("All");
  const [selectedMaterialId, setSelectedMaterialId] =
    useState<MaterialId>(DEFAULT_MATERIAL_ID);
  const [popularOnly, setPopularOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("popular");
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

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

  // Phase 1: Hydrate catalog from SQLite API on mount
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

  // Phase 1: Hydrate authenticated profile, addresses, watchlist, settings & orders from SQLite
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

      // Merge any guest watchlist items into SQLite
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

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedCategory !== "All" ||
    selectedCollection !== "All" ||
    popularOnly;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matches = products.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) {
        return false;
      }
      if (
        selectedCollection !== "All" &&
        item.collection !== selectedCollection
      ) {
        return false;
      }
      if (popularOnly && !item.isPopular) {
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
      if (sortMode === "popular") {
        return a.popularityRank - b.popularityRank;
      }
      if (sortMode === "rating") {
        return b.rating - a.rating || a.popularityRank - b.popularityRank;
      }
      const priceA = calculateConfiguredPrice(a, activeMaterial, defaultScale);
      const priceB = calculateConfiguredPrice(b, activeMaterial, defaultScale);
      return sortMode === "price-asc" ? priceA - priceB : priceB - priceA;
    });
  }, [
    searchQuery,
    selectedCategory,
    selectedCollection,
    popularOnly,
    sortMode,
    activeMaterial,
    defaultScale,
    products,
  ]);

  const popularProducts = useMemo(
    () =>
      products
        .filter((p) => p.isPopular)
        .sort((a, b) => a.popularityRank - b.popularityRank),
    [products],
  );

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
    setIsCartOpen(true);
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
    watchlist.some((w) => w.productId === productId);

  const resetAllFilters = () => {
    setSearchQuery("");
    setSelectedCategory("All");
    setSelectedCollection("All");
    setPopularOnly(false);
    setSortMode("popular");
  };

  return (
    <div id="top" className="min-h-screen bg-zinc-950 text-zinc-100">
      <StoreHeader
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        watchlistCount={isHydrated ? watchlist.length : 0}
        cartCount={isHydrated ? totalBagCount : 0}
        user={isHydrated ? authUser : null}
        onOpenWatchlist={() => setIsWatchlistOpen(true)}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenProfile={() => setIsProfileOpen(true)}
        onToggleMobileFilters={() => setIsMobileFiltersOpen(true)}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex gap-8">
          {/* Left Sidebar: Categories, Collections, Material */}
          <CatalogSidebar
            products={products}
            selectedCategory={selectedCategory}
            selectedCollection={selectedCollection}
            selectedMaterialId={selectedMaterialId}
            popularOnly={popularOnly}
            hasActiveFilters={hasActiveFilters}
            onSelectCategory={(cat) => {
              setSelectedCategory(cat);
              setIsMobileFiltersOpen(false);
            }}
            onSelectCollection={(col) => {
              setSelectedCollection(col);
              setIsMobileFiltersOpen(false);
            }}
            onSelectMaterial={(id) => setSelectedMaterialId(id)}
            onTogglePopularOnly={() => setPopularOnly((prev) => !prev)}
            onResetFilters={resetAllFilters}
            isMobileOpen={isMobileFiltersOpen}
            onCloseMobile={() => setIsMobileFiltersOpen(false)}
          />

          {/* Main Storefront Feed */}
          <div className="min-w-0 flex-1 space-y-8">
            {/* Compact Storefront Status & Sort Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3.5">
              <div>
                <h1 className="text-base font-semibold text-zinc-100 sm:text-lg">
                  {hasActiveFilters
                    ? "Relevant Collectibles"
                    : "Trending & Popular in India"}
                </h1>
                <p className="text-xs text-zinc-400">
                  Idols, home decor, anime &amp; cinema collectibles in{" "}
                  <span className="font-medium text-amber-300">
                    {activeMaterial.name}
                  </span>{" "}
                  · Click <span className="text-zinc-200">3D View</span> to
                  preview materials live
                </p>
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-zinc-400">
                  {filteredProducts.length}{" "}
                  {filteredProducts.length === 1 ? "item" : "items"}
                </span>

                <label className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300">
                  <ArrowUpDown className="h-3.5 w-3.5 text-zinc-500" />
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    aria-label="Sort collectibles"
                    className="bg-transparent text-xs font-medium text-zinc-200 focus:outline-none"
                  >
                    <option value="popular" className="bg-zinc-950">
                      Most Popular
                    </option>
                    <option value="price-asc" className="bg-zinc-950">
                      Price: Low to High
                    </option>
                    <option value="price-desc" className="bg-zinc-950">
                      Price: High to Low
                    </option>
                    <option value="rating" className="bg-zinc-950">
                      Top Rated
                    </option>
                  </select>
                </label>
              </div>
            </div>

            {/* Active Filter Chips */}
            {hasActiveFilters && (
              <div className="flex flex-wrap items-center gap-2">
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs text-zinc-200 hover:border-zinc-600"
                  >
                    <span>Search: &ldquo;{searchQuery.trim()}&rdquo;</span>
                    <X className="h-3 w-3 text-zinc-400" />
                  </button>
                )}
                {selectedCategory !== "All" && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("All")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs text-zinc-200 hover:border-zinc-600"
                  >
                    <span>Category: {selectedCategory}</span>
                    <X className="h-3 w-3 text-zinc-400" />
                  </button>
                )}
                {selectedCollection !== "All" && (
                  <button
                    type="button"
                    onClick={() => setSelectedCollection("All")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs text-amber-200 hover:border-amber-500/60"
                  >
                    <span>Collection: {selectedCollection}</span>
                    <X className="h-3 w-3" />
                  </button>
                )}
                {popularOnly && (
                  <button
                    type="button"
                    onClick={() => setPopularOnly(false)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs text-amber-200"
                  >
                    <span>Popular Only</span>
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}

            {/* First Show: Popular Items (when browsing default homepage) */}
            {!hasActiveFilters && (
              <section aria-labelledby="popular-heading" className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-amber-400" />
                    <h2
                      id="popular-heading"
                      className="text-sm font-semibold tracking-wider text-zinc-200 uppercase"
                    >
                      Popular First · Collector Favorites
                    </h2>
                  </div>
                  <span className="text-xs text-zinc-500">
                    Top commissioned pieces
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
                  {popularProducts.map((product) => (
                    <ProductCard
                      key={`pop-${product.id}`}
                      product={product}
                      globalMaterialId={selectedMaterialId}
                      isWishlisted={isHydrated && isWishlisted(product.id)}
                      onToggleWatchlist={toggleWatchlist}
                      onOpenStudio={(prod, matId) =>
                        setStudioTarget({ product: prod, materialId: matId })
                      }
                      onAddToBag={(prod, matId) => addToBag(prod, matId)}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Main Catalog / Search Results Grid */}
            <section aria-labelledby="catalog-heading" className="space-y-4">
              {!hasActiveFilters && (
                <div className="flex items-center justify-between border-t border-zinc-900 pt-6">
                  <h2
                    id="catalog-heading"
                    className="text-sm font-semibold tracking-wider text-zinc-200 uppercase"
                  >
                    Full Foundry Catalog
                  </h2>
                  <span className="text-xs text-zinc-500">
                    Sorted by{" "}
                    {sortMode === "popular"
                      ? "Popularity"
                      : sortMode === "price-asc"
                        ? "Price (Low → High)"
                        : sortMode === "price-desc"
                          ? "Price (High → Low)"
                          : "Top Rated"}
                  </span>
                </div>
              )}

              {filteredProducts.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/30 px-6 py-16 text-center">
                  <SearchX className="h-10 w-10 text-zinc-600" />
                  <h3 className="mt-4 text-base font-semibold text-zinc-200">
                    No matching collectibles found
                  </h3>
                  <p className="mt-1 max-w-sm text-xs text-zinc-400">
                    Try clearing your search or switching categories and
                    collections in the sidebar.
                  </p>
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="mt-5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
                  >
                    Reset All Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      globalMaterialId={selectedMaterialId}
                      isWishlisted={isHydrated && isWishlisted(product.id)}
                      onToggleWatchlist={toggleWatchlist}
                      onOpenStudio={(prod, matId) =>
                        setStudioTarget({ product: prod, materialId: matId })
                      }
                      onAddToBag={(prod, matId) => addToBag(prod, matId)}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>

      <footer className="mt-12 border-t border-zinc-900 bg-zinc-950 py-8">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-4 px-4 text-xs text-zinc-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-amber-500" />
            <span>
              ACHARYA CRAFT — Self-Branded 3D-Printed &amp; Cast Collectibles
            </span>
          </div>
          <span>Resin Cast · 8K Resin Print · Sterling Silver · Cast Iron</span>
        </div>
      </footer>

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

      {/* Amazon-style Step-by-Step Checkout (Auth Gate -> Address -> Payment -> Review) */}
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
