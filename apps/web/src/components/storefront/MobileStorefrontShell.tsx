"use client";

import Image from "next/image";
import Link from "next/link";
import {
  Box,
  Compass,
  Heart,
  Home,
  Search,
  ShoppingBag,
  Sparkles,
  Truck,
  User,
  UserCheck,
} from "lucide-react";
import { formatInr } from "@/lib/catalog";
import type {
  AuthUser,
  CollectibleProduct,
  MaterialId,
  MaterialSpec,
} from "@/types/store";

interface MobileStorefrontShellProps {
  products: CollectibleProduct[];
  materials: MaterialSpec[];
  selectedMaterialId: MaterialId;
  onSelectMaterial: (id: MaterialId) => void;
  onOpenWatchlist: () => void;
  onOpenCart: () => void;
  onOpenProfile: () => void;
  watchlistCount: number;
  cartCount: number;
  user: AuthUser | null;
}

export function MobileStorefrontShell({
  products,
  materials,
  selectedMaterialId,
  onSelectMaterial,
  onOpenWatchlist,
  onOpenCart,
  onOpenProfile,
  watchlistCount,
  cartCount,
  user,
}: MobileStorefrontShellProps) {
  const activeMaterial =
    materials.find((m) => m.id === selectedMaterialId) ?? materials[0];

  const featuredProduct = products[0];

  return (
    <div className="md:hidden h-dvh w-screen overflow-hidden flex flex-col bg-light-surface text-light-on-surface select-none">
      {/* Compact Top App Bar */}
      <header className="shrink-0 h-14 px-3 border-b border-light-outline-variant bg-light-surface/95 backdrop-blur-md flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative w-9 h-9 rounded-lg overflow-hidden bg-[#141414] border border-amber-500/40 shrink-0">
            <Image
              src="/images/brand/acharya-craft-logo.jpg"
              alt="Acharya Craft Logo"
              fill
              sizes="36px"
              className="object-cover"
            />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-headline text-sm font-bold leading-none truncate">
              Acharya Craft
            </span>
            <span className="font-mono text-[10px] text-light-on-surface-variant truncate">
              3D Foundry Studio
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href="/products"
            aria-label="Search collectibles"
            className="p-2 rounded-full border border-light-outline-variant bg-light-surface-container-low text-light-on-surface"
          >
            <Search className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={onOpenWatchlist}
            aria-label="Open watchlist"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-low text-xs font-mono font-bold"
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                watchlistCount > 0
                  ? "fill-light-primary text-light-primary"
                  : "text-light-primary"
              }`}
            />
            <span>{watchlistCount}</span>
          </button>
          <button
            type="button"
            onClick={onOpenCart}
            aria-label="Open bag"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary text-xs font-semibold"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>{cartCount}</span>
          </button>
          {user ? (
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Open profile"
              className="p-2 rounded-full border border-success/40 bg-success/10 text-success"
            >
              <UserCheck className="h-4 w-4" />
            </button>
          ) : (
            <Link
              href="/auth"
              aria-label="Sign in"
              className="p-2 rounded-full border border-light-outline-variant bg-light-surface-container-low text-light-on-surface"
            >
              <User className="h-4 w-4" />
            </Link>
          )}
        </div>
      </header>

      {/* Single-Screen Home Stage (Zero Vertical Scroll) */}
      <main className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {featuredProduct && (
          <div className="flex-1 min-h-0 flex flex-col justify-between p-3 gap-2.5">
            {/* Hero Featured Card */}
            <div className="flex-1 min-h-0 rounded-2xl bg-dark-surface text-dark-on-surface border border-dark-outline-variant p-3.5 flex flex-col justify-between overflow-hidden relative">
              <div className="flex items-start justify-between gap-2 z-10">
                <div className="min-w-0">
                  <span className="inline-block px-2 py-0.5 rounded bg-dark-primary/15 text-dark-primary font-mono text-[10px] font-bold">
                    SIGNATURE EDITION
                  </span>
                  <h1 className="font-headline text-lg font-bold leading-tight mt-1 truncate">
                    {featuredProduct.name}
                  </h1>
                  <p className="font-body text-[11px] text-dark-on-surface-variant truncate">
                    {activeMaterial?.name} •{" "}
                    {formatInr(
                      Math.round(
                        featuredProduct.basePriceInr *
                          (activeMaterial?.priceMultiplier ?? 1),
                      ),
                    )}
                  </p>
                </div>
                <Link
                  href={`/products/${featuredProduct.slug}/gallery`}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-dark-primary text-dark-on-primary font-mono text-[10px] font-bold"
                >
                  <Box className="h-3 w-3" />
                  <span>3D Studio</span>
                </Link>
              </div>

              {/* Center Visual */}
              <Link
                href={`/products/${featuredProduct.slug}`}
                className="relative flex-1 min-h-0 my-2 flex items-center justify-center"
              >
                <Image
                  src={
                    featuredProduct.imageUrl ??
                    "/images/products/vighnaharta-ganesha.jpg"
                  }
                  alt={featuredProduct.name}
                  fill
                  sizes="100vw"
                  className="object-contain"
                />
              </Link>

              {/* Quick Material Switcher */}
              <div className="shrink-0 flex gap-1.5 overflow-x-auto pb-0.5">
                {materials.slice(0, 5).map((mat) => {
                  const selected = mat.id === selectedMaterialId;
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() => onSelectMaterial(mat.id)}
                      className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                        selected
                          ? "bg-dark-primary text-dark-on-primary border-dark-primary"
                          : "bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant"
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/30"
                        style={{ backgroundColor: mat.swatchHex }}
                      />
                      <span>{mat.shortName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Horizontal Swipe Strip */}
            <div className="shrink-0 flex flex-col gap-1.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-light-on-surface-variant">
                  Swipe Sculptures
                </span>
                <Link
                  href="/products"
                  className="font-label text-xs font-semibold text-light-primary"
                >
                  Explore All →
                </Link>
              </div>
              <div className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory pb-0.5">
                {products.slice(0, 6).map((p) => (
                  <Link
                    key={p.id}
                    href={`/products/${p.slug}`}
                    className="snap-start shrink-0 w-40 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-2 flex items-center gap-2"
                  >
                    <div className="relative w-12 h-12 rounded-lg bg-light-surface-container overflow-hidden shrink-0">
                      <Image
                        src={
                          p.imageUrl ?? "/images/products/vighnaharta-ganesha.jpg"
                        }
                        alt={p.name}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-headline text-xs font-semibold truncate">
                        {p.name}
                      </p>
                      <p className="font-mono text-[11px] font-bold text-light-primary">
                        {formatInr(p.basePriceInr)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Fixed Bottom Navigation Bar (Direct Routes — No Placeholder Tabs) */}
      <nav
        aria-label="Mobile Navigation"
        className="shrink-0 h-16 px-2 border-t border-light-outline-variant bg-light-surface-container-lowest grid grid-cols-4 items-center"
      >
        <Link
          href="/"
          className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-light-primary font-semibold"
        >
          <Home className="h-5 w-5" />
          <span className="font-label text-[11px]">Home</span>
        </Link>
        <Link
          href="/products"
          className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-light-on-surface-variant"
        >
          <Compass className="h-5 w-5" />
          <span className="font-label text-[11px]">Explore</span>
        </Link>
        <Link
          href="/studio"
          className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-light-on-surface-variant"
        >
          <Sparkles className="h-5 w-5" />
          <span className="font-label text-[11px]">Studio</span>
        </Link>
        <Link
          href="/track"
          className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-light-on-surface-variant"
        >
          <Truck className="h-5 w-5" />
          <span className="font-label text-[11px]">Track</span>
        </Link>
      </nav>
    </div>
  );
}
