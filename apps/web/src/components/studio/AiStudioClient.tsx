"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  BookmarkPlus,
  ExternalLink,
  Heart,
  ImagePlus,
  Plus,
  ShoppingBag,
  Sparkles,
  Truck,
  User,
  UserCheck,
  X,
} from "lucide-react";
import { CartDrawer } from "@/components/studio/CartDrawer";
import { CheckoutModal } from "@/components/checkout/CheckoutModal";
import { COLLECTIBLES } from "@/lib/catalog";
import type {
  AuthUser,
  CartItem,
  DeliveryAddress,
  OrderRecord,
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

interface SourceItem {
  id: string;
  name: string;
  meta: string;
  image: string;
  checked: boolean;
}

interface ConceptCard {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  image: string;
  slug: string;
}

const INITIAL_SOURCES: SourceItem[] = [
  {
    id: "src-1",
    name: "Chola Bronze Patina Swatch",
    meta: "IMAGE • 2.4 MB",
    image: "/images/products/vighnaharta-ganesha.jpg",
    checked: true,
  },
  {
    id: "src-2",
    name: "Lotus Pedestal Relief Motif",
    meta: "IMAGE • 1.8 MB",
    image: "/images/products/lotus-mandala.jpg",
    checked: true,
  },
  {
    id: "src-3",
    name: "Cyber-Ornament Armor Sketch",
    meta: "IMAGE • 3.1 MB",
    image: "/images/products/crimson-ronin.jpg",
    checked: false,
  },
];

const INITIAL_CONCEPTS: ConceptCard[] = [
  {
    id: "c-1",
    badge: "#01 • FREE",
    title: "Ganesha — Deep Lotus Relief",
    subtitle: "Chola Bronze • Main model + 2 sources",
    image: "/images/products/vighnaharta-ganesha.jpg",
    slug: "vighnaharta-ganesha",
  },
  {
    id: "c-2",
    badge: "#02 • FREE",
    title: "Adi Yogi — Matte Cast Study",
    subtitle: "Matte Cast Iron • Lotus Pedestal Motif",
    image: "/images/products/adiyogi-shiva.jpg",
    slug: "adiyogi-shiva",
  },
];

const FINISH_OPTIONS = [
  { id: "Chola Bronze", label: "Chola Bronze" },
  { id: "8K Resin Print", label: "8K Resin" },
  { id: "Sterling Silver 925", label: "Silver 925" },
  { id: "Matte Cast Iron", label: "Cast Iron" },
];

export function AiStudioClient() {
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const [authUser, setAuthUser] = useState<AuthUser | null>(() =>
    readStorage<AuthUser | null>("ac_user", null),
  );
  const [savedAddresses, setSavedAddresses] = useState<DeliveryAddress[]>(() =>
    readStorage<DeliveryAddress[]>("ac_addresses", []),
  );
  const watchlistCount = isHydrated
    ? readStorage<WatchlistEntry[]>("ac_watchlist", []).length
    : 0;
  const [cartItems, setCartItems] = useState<CartItem[]>(() =>
    readStorage<CartItem[]>("ac_cart", []),
  );
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const bagCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);

  // AI Studio State
  const [freeLeft, setFreeLeft] = useState(3);
  const [walletBalance, setWalletBalance] = useState(450);
  const [mainRefActive, setMainRefActive] = useState(true);
  const [selectedModelId, setSelectedModelId] = useState(COLLECTIBLES[0].id);
  const [sources, setSources] = useState<SourceItem[]>(INITIAL_SOURCES);
  const [concepts, setConcepts] = useState<ConceptCard[]>(INITIAL_CONCEPTS);
  const [selectedFinish, setSelectedFinish] = useState("Chola Bronze");
  const [prompt, setPrompt] = useState(
    "Keep Vighnaharta Ganesha as the main model, deepen the lotus pedestal carving, and render in warm aged Chola bronze.",
  );

  // Modals
  const [addSourceOpen, setAddSourceOpen] = useState(false);
  const [newSourceTitle, setNewSourceTitle] = useState("");
  const [geminiModalOpen, setGeminiModalOpen] = useState(false);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const mainProduct = useMemo(
    () => COLLECTIBLES.find((c) => c.id === selectedModelId) ?? COLLECTIBLES[0],
    [selectedModelId],
  );

  const checkedSources = sources.filter((s) => s.checked);

  const handleToggleSource = (id: string) => {
    setSources((prev) =>
      prev.map((s) => (s.id === id ? { ...s, checked: !s.checked } : s)),
    );
  };

  const handleSelectAllSources = () => {
    setSources((prev) => prev.map((s) => ({ ...s, checked: true })));
  };

  const handleAddSource = () => {
    const title = newSourceTitle.trim() || "Temple Pillar Engraving";
    setSources((prev) => [
      ...prev,
      {
        id: `src-${Date.now()}`,
        name: title,
        meta: "IMAGE • ADDED",
        image: "/images/products/jaipur-jali.jpg",
        checked: true,
      },
    ]);
    setNewSourceTitle("");
    setAddSourceOpen(false);
  };

  const handleGenerate = () => {
    let costLabel = "FREE";
    if (freeLeft > 0) {
      setFreeLeft((n) => n - 1);
    } else if (walletBalance >= 25) {
      setWalletBalance((b) => b - 25);
      costLabel = "₹25 PAID";
    }

    const nextNum = concepts.length + 1;
    const newConcept: ConceptCard = {
      id: `c-${Date.now()}`,
      badge: `CONCEPT #0${nextNum} • ${costLabel}`,
      title: `${mainProduct.name} — Custom Study`,
      subtitle: `${selectedFinish} • ${
        mainRefActive ? "Main model + " : ""
      }${checkedSources.length} sources`,
      image:
        mainProduct.imageUrl ?? "/images/products/vighnaharta-ganesha.jpg",
      slug: mainProduct.slug,
    };
    setConcepts((prev) => [newConcept, ...prev]);
  };

  const geminiDraft = `ACHARYA CRAFT — DRAFTED 3D SCULPTURE BRIEF
Main Model Reference: ${
    mainRefActive ? `${mainProduct.name} (6 in • Resin Cast)` : "None"
  }
Attached Sources: ${
    checkedSources.length > 0
      ? checkedSources.map((s) => s.name).join(", ")
      : "None"
  }
Target Foundry Finish: ${selectedFinish}
Prompt: ${prompt.trim()}`;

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
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              <Truck className="h-4 w-4 text-light-primary" />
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              {isHydrated && authUser ? (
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

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold hover:bg-light-primary-container transition-colors active:scale-95"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>
                Bag (
                <span className="tabular-nums">
                  {isHydrated ? bagCount : 0}
                </span>
                )
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Compact Studio Sub-Header */}
        <section className="border-b border-light-outline-variant py-4 bg-light-surface">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <nav
                aria-label="Breadcrumb"
                className="flex items-center gap-2 text-[13px] text-light-on-surface-variant"
              >
                <Link href="/" className="hover:text-light-primary">
                  Home
                </Link>
                <span aria-hidden="true">/</span>
                <Link
                  href={`/products/${mainProduct.slug}`}
                  className="hover:text-light-primary"
                >
                  {mainProduct.name}
                </Link>
                <span aria-hidden="true">/</span>
                <span className="text-light-on-surface font-medium">
                  AI Studio
                </span>
              </nav>
              <h1 className="font-headline text-2xl sm:text-[28px] leading-[34px] font-semibold text-light-on-surface">
                AI Co-Creation Studio
              </h1>
            </div>

            {/* Quota & Wallet Pill */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-light-surface-container-lowest border border-light-outline-variant">
                <Sparkles
                  className="h-4 w-4 text-light-primary"
                  aria-hidden="true"
                />
                <span className="font-label text-xs font-semibold text-light-on-surface tabular-nums">
                  {freeLeft} / 3 Free Left
                </span>
                <span className="text-light-outline-variant" aria-hidden="true">
                  |
                </span>
                <span className="font-mono text-[11px] font-bold text-light-on-surface-variant tabular-nums">
                  ₹{walletBalance.toFixed(2)} (₹25/gen after)
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Mobile Collapsible Sources & Main Model Panel (< lg) */}
        <section className="lg:hidden px-4 py-3 border-b border-light-outline-variant bg-light-surface-container-low/50">
          <details className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
            <summary className="p-3 flex items-center justify-between gap-2 cursor-pointer list-none">
              <div className="flex items-center gap-2 min-w-0">
                <BookmarkPlus
                  className="h-4 w-4 text-light-primary shrink-0"
                  aria-hidden="true"
                />
                <span className="font-headline text-sm font-semibold text-light-on-surface truncate">
                  Sources &amp; Main Model
                </span>
              </div>
              <span className="font-mono text-[11px] font-bold text-light-primary shrink-0">
                {mainRefActive ? "MAIN + " : ""}
                {sources.filter((s) => s.checked).length}
              </span>
            </summary>
            <div className="p-3 border-t border-light-outline-variant flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold text-light-primary">
                  MAIN MODEL REFERENCE
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={mainRefActive}
                    onChange={(e) => setMainRefActive(e.target.checked)}
                    className="w-4 h-4 rounded border-light-outline accent-light-primary"
                  />
                  <span className="font-label text-xs font-semibold">
                    Active
                  </span>
                </label>
              </div>
              <select
                aria-label="Select main product reference on mobile"
                value={selectedModelId}
                onChange={(e) => setSelectedModelId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface"
              >
                {COLLECTIBLES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.category})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setAddSourceOpen(true)}
                className="w-full py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-primary"
              >
                + Add Reference Image ({sources.length})
              </button>
            </div>
          </details>
        </section>

        {/* Main 12-Column Studio Workspace */}
        <section className="py-4 sm:py-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* LEFT COLUMN (4 cols): Desktop NotebookLM-style Sources Panel */}
            <aside className="hidden lg:flex lg:col-span-4 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden flex-col">
              <div className="p-4 border-b border-light-outline-variant flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookmarkPlus
                    className="h-4 w-4 text-light-primary"
                    aria-hidden="true"
                  />
                  <h2 className="font-headline text-base font-semibold text-light-on-surface">
                    Sources
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setAddSourceOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-xs font-semibold hover:border-light-primary transition-colors"
                >
                  <Plus
                    className="h-3.5 w-3.5 text-light-primary"
                    aria-hidden="true"
                  />
                  <span>Add Image</span>
                </button>
              </div>

              {/* Pinned Main Product Reference */}
              <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low/60 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-light-primary">
                    MAIN MODEL REFERENCE
                  </span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={mainRefActive}
                      onChange={(e) => setMainRefActive(e.target.checked)}
                      className="w-4 h-4 rounded border-light-outline accent-light-primary"
                    />
                    <span className="font-label text-xs font-semibold text-light-on-surface">
                      Active
                    </span>
                  </label>
                </div>

                <div
                  className={`p-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant flex items-center gap-2.5 transition-opacity ${
                    mainRefActive ? "opacity-100" : "opacity-45"
                  }`}
                >
                  <div className="relative w-14 h-14 rounded-md overflow-hidden border border-light-outline-variant shrink-0">
                    <Image
                      src={
                        mainProduct.imageUrl ??
                        "/images/products/vighnaharta-ganesha.jpg"
                      }
                      alt={`${mainProduct.name} main model reference`}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="font-headline text-sm font-semibold text-light-on-surface truncate">
                      {mainProduct.name}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                      {mainProduct.category} • {mainProduct.sku}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-body text-[13px] text-light-on-surface-variant">
                    Model:
                  </span>
                  <select
                    aria-label="Select main product reference"
                    value={selectedModelId}
                    onChange={(e) => setSelectedModelId(e.target.value)}
                    className="px-2.5 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface focus:outline-none focus:border-light-primary"
                  >
                    {COLLECTIBLES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* NotebookLM-style Source List */}
              <div className="p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-label text-xs font-semibold text-light-on-surface-variant">
                    Reference Images (
                    <span className="tabular-nums">{sources.length}</span>)
                  </span>
                  <button
                    type="button"
                    onClick={handleSelectAllSources}
                    className="font-label text-xs font-semibold text-light-primary hover:underline"
                  >
                    Select all
                  </button>
                </div>

                <div className="divide-y divide-light-outline-variant rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
                  {sources.map((src) => (
                    <label
                      key={src.id}
                      className="p-3 flex items-center gap-2.5 cursor-pointer hover:bg-light-surface-container-low transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={src.checked}
                        onChange={() => handleToggleSource(src.id)}
                        className="w-4 h-4 rounded border-light-outline accent-light-primary shrink-0"
                      />
                      <div className="relative w-10 h-10 rounded overflow-hidden border border-light-outline-variant shrink-0">
                        <Image
                          src={src.image}
                          alt={src.name}
                          fill
                          sizes="40px"
                          className="object-cover"
                        />
                      </div>
                      <div className="flex flex-col min-w-0 flex-1">
                        <span className="font-label text-xs font-semibold text-light-on-surface truncate">
                          {src.name}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-light-on-surface-variant">
                          {src.meta}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </aside>

            {/* RIGHT COLUMN (8 cols): Generated Concepts ON TOP, Prompt Composer BELOW */}
            <div className="order-1 lg:order-2 lg:col-span-8 flex flex-col gap-6">
              {/* 1. TOP: Generated Concepts Stage */}
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline text-xl font-semibold text-light-on-surface">
                    Generated Concepts
                  </h2>
                  <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                    {concepts.length} CONCEPTS IN SESSION
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
                  {concepts.map((card) => (
                    <article
                      key={card.id}
                      className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden flex flex-col h-full"
                    >
                      <div className="relative h-60 bg-light-surface-container">
                        <Image
                          src={card.image}
                          alt={card.title}
                          fill
                          sizes="(max-width: 640px) 100vw, 400px"
                          className="object-cover"
                        />
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-mono text-[11px] font-bold text-light-on-surface">
                          {card.badge}
                        </span>
                      </div>
                      <div className="p-4 flex flex-col gap-3 flex-1 justify-between">
                        <div className="flex flex-col gap-0.5">
                          <h3 className="font-headline text-base font-semibold text-light-on-surface">
                            {card.title}
                          </h3>
                          <p className="font-body text-[13px] text-light-on-surface-variant">
                            {card.subtitle}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 pt-2 border-t border-light-outline-variant">
                          <Link
                            href={`/products/${card.slug}/gallery`}
                            className="flex-1 text-center px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface hover:border-light-primary transition-colors"
                          >
                            Preview 3D
                          </Link>
                          <Link
                            href={`/products/${card.slug}`}
                            className="flex-1 text-center px-3 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold hover:bg-light-primary-container transition-colors"
                          >
                            Order Foundry
                          </Link>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>

              {/* 2. BOTTOM: Clean Chat / Prompt Composer Dock */}
              <div
                id="studio-prompt-dock"
                className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-xs font-semibold text-light-on-surface">
                    Describe your next variation
                  </span>
                  <span className="font-mono text-[11px] font-bold text-light-primary">
                    {mainRefActive ? "MAIN MODEL + " : ""}
                    {checkedSources.length} SOURCES ACTIVE
                  </span>
                </div>

                <textarea
                  rows={2}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe pose adjustments, crown details, lotus base engravings, or lighting..."
                  className="w-full p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-[15px] text-light-on-surface placeholder:text-light-on-surface-variant focus:bg-light-surface-container-lowest focus:outline-none focus:border-light-primary"
                />

                {/* Finish Pills + Action Buttons */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {FINISH_OPTIONS.map((fin) => {
                      const active = selectedFinish === fin.id;
                      return (
                        <button
                          key={fin.id}
                          type="button"
                          onClick={() => setSelectedFinish(fin.id)}
                          aria-pressed={active}
                          className={`px-3 py-1.5 rounded-full font-label text-xs font-semibold transition-colors ${
                            active
                              ? "bg-light-primary text-light-on-primary"
                              : "bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary"
                          }`}
                        >
                          {fin.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setCopiedDraft(false);
                        setGeminiModalOpen(true);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-label text-xs font-semibold hover:border-light-primary active:scale-95 transition-colors"
                    >
                      <ExternalLink
                        className="h-3.5 w-3.5 text-light-tertiary"
                        aria-hidden="true"
                      />
                      <span>Take Me to My AI</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerate}
                      className="inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold hover:bg-light-primary-container active:scale-95 transition-transform"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {freeLeft > 0
                          ? `Generate (Free • ${freeLeft})`
                          : "Generate (₹25 Wallet)"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Add Source Modal */}
      {addSourceOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add Image Reference"
          className="fixed inset-0 z-50 bg-light-inverse-surface/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <h3 className="font-headline text-xl font-semibold text-light-on-surface">
                Add Image Reference
              </h3>
              <button
                type="button"
                onClick={() => setAddSourceOpen(false)}
                aria-label="Close add source modal"
                className="w-9 h-9 rounded-full bg-light-surface-container-low flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-high"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="new-source-title"
                className="font-label text-xs font-semibold text-light-on-surface"
              >
                Reference Title
              </label>
              <input
                id="new-source-title"
                type="text"
                value={newSourceTitle}
                onChange={(e) => setNewSourceTitle(e.target.value)}
                placeholder="e.g., Temple Pillar Engraving"
                className="w-full px-3.5 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-[15px] text-light-on-surface focus:bg-light-surface-container-lowest focus:outline-none focus:border-light-primary"
              />
            </div>

            <div className="p-4 rounded-lg border border-dashed border-light-outline bg-light-surface-container-low flex flex-col items-center gap-2 text-center">
              <ImagePlus
                className="h-7 w-7 text-light-primary"
                aria-hidden="true"
              />
              <span className="font-label text-xs font-semibold text-light-on-surface">
                Upload PNG, JPG, or Sketch
              </span>
              <span className="font-body text-[13px] text-light-on-surface-variant">
                Or click Add to attach a sample foundry texture
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setAddSourceOpen(false)}
                className="px-4 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddSource}
                className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold hover:bg-light-primary-container"
              >
                Add to References
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gemini App Handoff Modal */}
      {geminiModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Drafted for Your Gemini App"
          className="fixed inset-0 z-50 bg-light-inverse-surface/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-xl rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <div className="flex items-center gap-2">
                <Sparkles
                  className="h-5 w-5 text-light-tertiary"
                  aria-hidden="true"
                />
                <h3 className="font-headline text-xl font-semibold text-light-on-surface">
                  Drafted for Your Gemini App
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGeminiModalOpen(false)}
                aria-label="Close Gemini handoff modal"
                className="w-9 h-9 rounded-full bg-light-surface-container-low flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-high"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="font-body text-[13px] text-light-on-surface-variant">
              We drafted your main product model, checked notebook sources, and
              material spec below. Copy the draft or launch the Gemini app
              directly on your device.
            </p>

            <textarea
              rows={6}
              readOnly
              value={geminiDraft}
              className="w-full p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-mono text-[13px] text-light-on-surface"
            />

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => {
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(geminiDraft);
                  }
                  setCopiedDraft(true);
                }}
                className="px-4 py-2.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface hover:border-light-primary"
              >
                {copiedDraft ? "Copied Draft!" : "Copy Drafted Reference"}
              </button>
              <a
                href="https://gemini.google.com/app"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold hover:bg-light-primary-container"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Open Gemini App</span>
              </a>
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
                href="/track"
                className="font-body text-[13px] text-light-on-surface-variant hover:text-light-primary"
              >
                Track Order
              </Link>
              <Link
                href="/support"
                className="font-body text-[13px] text-light-on-surface-variant hover:text-light-primary"
              >
                Help &amp; Support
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

      <CartDrawer
        isOpen={isCartOpen}
        items={cartItems}
        onClose={() => setIsCartOpen(false)}
        onUpdateQty={(key, delta) => {
          const next = cartItems
            .map((i) =>
              i.key === key ? { ...i, quantity: i.quantity + delta } : i,
            )
            .filter((i) => i.quantity > 0);
          setCartItems(next);
          try {
            localStorage.setItem("ac_cart", JSON.stringify(next));
          } catch {
            // Ignore
          }
        }}
        onRemoveItem={(key) => {
          const next = cartItems.filter((i) => i.key !== key);
          setCartItems(next);
          try {
            localStorage.setItem("ac_cart", JSON.stringify(next));
          } catch {
            // Ignore
          }
        }}
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          setIsCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        key={`studio-checkout-${authUser?.id ?? "guest"}`}
        isOpen={isCheckoutOpen}
        items={cartItems}
        user={authUser}
        savedAddresses={savedAddresses}
        onClose={() => setIsCheckoutOpen(false)}
        onAuthenticated={(usr) => setAuthUser(usr)}
        onAddAddress={(addr) => setSavedAddresses((prev) => [addr, ...prev])}
        onOrderComplete={(order: OrderRecord) => {
          setCartItems([]);
          try {
            localStorage.setItem("ac_cart", JSON.stringify([]));
          } catch {
            // Ignore
          }
          void order;
        }}
      />
    </div>
  );
}
