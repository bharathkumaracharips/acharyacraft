"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Box, ArrowUpRight } from "lucide-react";
import { CATEGORIES, formatInr } from "@/lib/catalog";
import type { CollectibleProduct } from "@/types/store";

interface HeroShowcaseDeckProps {
  products: CollectibleProduct[];
  onOpenStudio: (product: CollectibleProduct) => void;
}

export function HeroShowcaseDeck({
  products,
  onOpenStudio,
}: HeroShowcaseDeckProps) {
  // Pick 1 flagship collectible from each category
  const categorySpotlight = useMemo(() => {
    const picks: CollectibleProduct[] = [];
    for (const cat of CATEGORIES) {
      const match = products.find((p) => p.category === cat);
      if (match) picks.push(match);
    }
    return picks;
  }, [products]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (categorySpotlight.length <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % categorySpotlight.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [categorySpotlight.length, isPaused]);

  if (categorySpotlight.length === 0) return null;

  const activeProduct =
    categorySpotlight[activeIndex % categorySpotlight.length];

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="space-y-3"
    >
      {/* Main Spotlight Card */}
      <div className="group relative overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/60 p-3.5 shadow-2xl backdrop-blur-md">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-zinc-800/80 bg-zinc-950">
          {categorySpotlight.map((item, idx) => {
            const visible = idx === activeIndex % categorySpotlight.length;
            if (!item.imageUrl) return null;
            return (
              <Image
                key={item.id}
                src={item.imageUrl}
                alt={item.name}
                fill
                priority={idx === 0}
                sizes="(max-width: 1024px) 100vw, 40vw"
                className={`object-cover transition-all duration-700 ${
                  visible
                    ? "scale-100 opacity-100 group-hover:scale-105"
                    : "pointer-events-none scale-105 opacity-0"
                }`}
              />
            );
          })}

          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/95 via-zinc-950/20 to-transparent" />

          {/* Top Category Pill */}
          <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
            <span className="rounded-full border border-amber-500/40 bg-zinc-950/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-300 backdrop-blur-md">
              {activeProduct.category}
            </span>
          </div>

          <Link
            href={`/products/${activeProduct.slug}`}
            aria-label={`View ${activeProduct.name}`}
            className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-full border border-zinc-700/80 bg-zinc-950/80 text-zinc-200 backdrop-blur-md transition hover:border-amber-400 hover:text-amber-300"
          >
            <ArrowUpRight className="h-4 w-4" />
          </Link>

          {/* Bottom Info + 3D Trigger */}
          <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <Link
                href={`/products/${activeProduct.slug}`}
                className="block truncate text-lg font-semibold text-zinc-50 hover:text-amber-300"
              >
                {activeProduct.name}
              </Link>
              <p className="mt-0.5 font-mono text-xs text-zinc-300">
                From {formatInr(activeProduct.basePriceInr)} · Resin Cast
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenStudio(activeProduct)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-zinc-600/80 bg-zinc-950/85 px-3.5 py-1.5 text-xs font-semibold text-zinc-100 backdrop-blur-md transition hover:border-amber-400 hover:text-amber-300"
            >
              <Box className="h-3.5 w-3.5 text-amber-400" />
              <span>3D View</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Mini Category Cards (1 from each category) */}
      <div className="grid grid-cols-4 gap-2">
        {categorySpotlight.map((item, idx) => {
          const isActive = idx === activeIndex % categorySpotlight.length;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`group overflow-hidden rounded-xl border p-1.5 text-left transition ${
                isActive
                  ? "border-amber-500/70 bg-amber-500/10"
                  : "border-zinc-800/80 bg-zinc-900/40 opacity-75 hover:border-zinc-700 hover:opacity-100"
              }`}
            >
              {item.imageUrl && (
                <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-zinc-950">
                  <Image
                    src={item.imageUrl}
                    alt={item.category}
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                </div>
              )}
              <span className="mt-1.5 block truncate px-0.5 text-[10px] font-medium text-zinc-300">
                {item.category.split(" ")[0]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
