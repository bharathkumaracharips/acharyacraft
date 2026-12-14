"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Heart,
  Hexagon,
  Search,
  ShoppingBag,
  SlidersHorizontal,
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
  onToggleMobileFilters: () => void;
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
  onToggleMobileFilters,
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

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/90 bg-zinc-950/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <a href="#top" className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-400">
            <Hexagon className="h-5 w-5" />
          </div>
          <div className="hidden leading-tight sm:block">
            <span className="block text-sm font-semibold tracking-[0.16em] text-zinc-100">
              ACHARYA CRAFT
            </span>
            <span className="block text-[10px] tracking-[0.2em] text-zinc-400 uppercase">
              Studio India
            </span>
          </div>
        </a>

        {/* Global Search + Prefix/Hinglish Autocomplete */}
        <div className="relative mx-auto flex-1 max-w-2xl">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            value={searchQuery}
            onFocus={() => setShowSuggest(true)}
            onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setShowSuggest(true);
            }}
            placeholder="Search Ganesha, ganpati, mahadev, anime, movie busts, or silver..."
            aria-label="Search collectibles"
            className="h-10 w-full rounded-xl border border-zinc-800 bg-zinc-900/90 pr-9 pl-10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:ring-1 focus:ring-amber-500/40 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                onSearchChange("");
                setSuggestions([]);
              }}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {showSuggest && searchQuery.trim().length >= 2 && suggestions.length > 0 && (
            <div className="absolute inset-x-0 top-11 z-50 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 shadow-2xl">
              {suggestions.map((item) => (
                <Link
                  key={item.text}
                  href={item.slug ? `/products/${item.slug}` : "/"}
                  className="flex items-center justify-between px-4 py-2.5 text-xs text-zinc-200 transition hover:bg-zinc-900"
                >
                  <span>{item.text}</span>
                  <span className="text-[10px] uppercase text-zinc-500">
                    {item.kind}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleMobileFilters}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4 text-zinc-400" />
            <span>Filters</span>
          </button>

          <button
            type="button"
            onClick={onOpenWatchlist}
            aria-label="Open watchlist"
            className="relative inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-100 transition hover:border-zinc-700 hover:bg-zinc-800"
          >
            <Heart
              className={`h-4 w-4 ${
                watchlistCount > 0
                  ? "fill-rose-500 text-rose-500"
                  : "text-zinc-400"
              }`}
            />
            <span className="hidden sm:inline text-xs">Watchlist</span>
            {watchlistCount > 0 && (
              <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                {watchlistCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-100 transition hover:border-zinc-700 hover:bg-zinc-800"
          >
            <ShoppingBag className="h-4 w-4 text-amber-400" />
            <span className="hidden sm:inline">Bag</span>
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-[11px] font-bold text-zinc-950">
              {cartCount}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label={user ? "Open account profile" : "Sign in"}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              user
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                : "border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800"
            }`}
          >
            {user ? (
              <>
                <UserCheck className="h-4 w-4" />
                <span className="hidden max-w-20 truncate sm:inline">
                  {user.name}
                </span>
              </>
            ) : (
              <>
                <User className="h-4 w-4 text-zinc-400" />
                <span className="hidden sm:inline">Sign In</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
