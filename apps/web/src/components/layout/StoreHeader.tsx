"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Heart,
  Search,
  ShoppingBag,
  Truck,
  User,
  UserCheck,
  X,
} from "lucide-react";
import type { AuthUser } from "@/types/store";

interface AutocompleteItem {
  text: string;
  kind: string;
  slug?: string | null;
}

interface StoreHeaderProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  watchlistCount: number;
  cartCount: number;
  user: AuthUser | null;
  onOpenWatchlist: () => void;
  onOpenCart: () => void;
  onOpenProfile: () => void;
  onSelectCategory?: (category: string) => void;
}

export function StoreHeader({
  searchQuery,
  onSearchChange,
  watchlistCount,
  cartCount,
  user,
  onOpenWatchlist,
  onOpenCart,
  onOpenProfile,
  onSelectCategory,
}: StoreHeaderProps) {
  const [suggestions, setSuggestions] = useState<AutocompleteItem[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) return;
    let ignore = false;
    const timer = setTimeout(() => {
      fetch(`/api/search/suggest?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : []))
        .then((list: AutocompleteItem[]) => {
          if (!ignore) setSuggestions(list);
        })
        .catch(() => {});
    }, 150);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const handleNavCategory = (cat: string) => {
    if (onSelectCategory) {
      onSelectCategory(cat);
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand */}
        <a
          href="#top"
          className="flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0 focus-visible:outline-2 focus-visible:outline-light-primary rounded"
        >
          <span className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-lg overflow-hidden bg-[#141414] border border-amber-500/40 shrink-0">
            <Image
              src="/images/brand/acharya-craft-logo.jpg"
              alt="Acharya Craft Logo"
              fill
              sizes="40px"
              className="object-cover"
            />
          </span>
          <div className="flex flex-col min-w-0">
            <span className="font-headline text-sm sm:text-base font-semibold text-light-on-surface leading-none truncate">
              Acharya Craft
            </span>
            <span className="hidden min-[380px]:block font-mono text-[10px] sm:text-[11px] font-bold tracking-wider text-light-on-surface-variant truncate">
              acharyacraft.com
            </span>
          </div>
        </a>

        {/* Primary Nav */}
        <nav aria-label="Primary" className="hidden xl:flex items-center gap-6">
          <a
            href="#catalog"
            onClick={() => handleNavCategory("Idols & Sacred")}
            className="font-label text-sm font-semibold text-light-on-surface-variant hover:text-light-primary transition-colors duration-150"
          >
            Sacred Idols
          </a>
          <a
            href="#catalog"
            onClick={() => handleNavCategory("Home Decor")}
            className="font-label text-sm font-semibold text-light-on-surface-variant hover:text-light-primary transition-colors duration-150"
          >
            Home Decor
          </a>
          <a
            href="#catalog"
            onClick={() => handleNavCategory("Anime & Manga")}
            className="font-label text-sm font-semibold text-light-on-surface-variant hover:text-light-primary transition-colors duration-150"
          >
            Anime &amp; Cinema
          </a>
          <Link
            href="/studio"
            className="font-label text-sm font-semibold text-light-on-surface-variant hover:text-light-primary transition-colors duration-150"
          >
            Custom AI Studio
          </Link>
          <Link
            href="/track"
            className="inline-flex items-center gap-1 font-label text-sm font-semibold text-light-on-surface-variant hover:text-light-primary transition-colors duration-150"
          >
            <Truck className="h-3.5 w-3.5" />
            <span>Track</span>
          </Link>
        </nav>

        {/* E-Commerce Search + Prefix/Hinglish Autocomplete */}
        <div className="hidden md:flex items-center flex-1 max-w-xs relative">
          <Search
            className="h-4 w-4 text-light-on-surface-variant absolute left-3.5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="store-search"
            type="search"
            value={searchQuery}
            onFocus={() => setShowSuggest(true)}
            onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setShowSuggest(true);
            }}
            placeholder="Search Ganpati, Shiva, Ronin..."
            aria-label="Search collectibles"
            className="w-full pl-10 pr-8 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant font-body text-[13px] text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary focus:ring-2 focus:ring-light-primary/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                onSearchChange("");
                setSuggestions([]);
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-light-on-surface"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {showSuggest &&
            searchQuery.trim().length >= 2 &&
            suggestions.length > 0 && (
              <div className="absolute inset-x-0 top-11 z-50 overflow-hidden rounded-xl border border-light-outline-variant bg-light-surface-container-lowest shadow-xl">
                {suggestions.map((item) => (
                  <Link
                    key={item.text}
                    href={item.slug ? `/products/${item.slug}` : "/"}
                    className="flex items-center justify-between px-4 py-2.5 text-xs text-light-on-surface transition hover:bg-light-surface-container-low"
                  >
                    <span className="font-medium">{item.text}</span>
                    <span className="font-mono text-[10px] uppercase text-light-on-surface-variant">
                      {item.kind}
                    </span>
                  </Link>
                ))}
              </div>
            )}
        </div>

        {/* Watchlist, Bag & Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenWatchlist}
            aria-label="Open watchlist"
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors duration-150"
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
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center justify-center gap-1 sm:gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs sm:text-sm font-semibold transition-transform duration-150 hover:bg-light-primary-container active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary"
          >
            <ShoppingBag className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            <span>
              Bag (<span className="tabular-nums">{cartCount}</span>)
            </span>
          </button>

          {user ? (
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Open account profile"
              className="inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-success/10 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-success transition hover:bg-success/15"
            >
              <UserCheck className="h-4 w-4" />
              <span className="hidden max-w-20 truncate sm:inline">
                {user.name}
              </span>
            </button>
          ) : (
            <Link
              href="/auth"
              aria-label="Sign in"
              className="inline-flex items-center gap-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-low px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-light-on-surface transition hover:border-light-primary"
            >
              <User className="h-4 w-4 text-light-on-surface-variant" />
              <span className="hidden sm:inline">Sign In</span>
            </Link>
          )}
        </div>
      </div>

      {/* Mobile Search Bar */}
      <div className="md:hidden border-t border-light-outline-variant/60 px-4 py-2 bg-light-surface">
        <div className="relative flex items-center">
          <Search
            className="h-4 w-4 text-light-on-surface-variant absolute left-3.5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search Ganpati, Shiva, Ronin..."
            aria-label="Search collectibles on mobile"
            className="w-full pl-10 pr-8 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-body text-xs text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                onSearchChange("");
                setSuggestions([]);
              }}
              aria-label="Clear mobile search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-light-on-surface-variant"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
