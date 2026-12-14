"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Box, Eye, Flame, Heart, Plus, Star } from "lucide-react";
import {
  MATERIALS,
  calculateConfiguredPrice,
  formatInr,
  getMaterialById,
  getScaleById,
  DEFAULT_SCALE_ID,
} from "@/lib/catalog";
import type { CollectibleProduct, MaterialId } from "@/types/store";

interface ProductCardProps {
  product: CollectibleProduct;
  globalMaterialId: MaterialId;
  isWishlisted: boolean;
  onToggleWatchlist: (productId: string, materialId: MaterialId) => void;
  onOpenStudio: (product: CollectibleProduct, materialId: MaterialId) => void;
  onAddToBag: (product: CollectibleProduct, materialId: MaterialId) => void;
}

export function ProductCard({
  product,
  globalMaterialId,
  isWishlisted,
  onToggleWatchlist,
  onOpenStudio,
  onAddToBag,
}: ProductCardProps) {
  const [localMaterialOverride, setLocalMaterialOverride] =
    useState<MaterialId | null>(null);

  const activeMaterialId = localMaterialOverride ?? globalMaterialId;
  const activeMaterial = getMaterialById(activeMaterialId);
  const defaultScale = getScaleById(DEFAULT_SCALE_ID);
  const price = calculateConfiguredPrice(product, activeMaterial, defaultScale);

  return (
    <article className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-800/90 bg-zinc-900/45 transition hover:border-zinc-700 hover:bg-zinc-900/80">
      {/* Visual / Product Image Header */}
      <div className="relative flex h-56 flex-col justify-between overflow-hidden border-b border-zinc-800/80 bg-[#111216] p-3.5">
        {product.imageUrl ? (
          <Link
            href={`/products/${product.slug}`}
            className="absolute inset-0 block"
          >
            <Image
              src={product.imageUrl}
              alt={product.name}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 25vw"
              className="object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/15 to-zinc-950/60" />
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => onOpenStudio(product, activeMaterialId)}
            aria-label={`Open 3D preview for ${product.name}`}
            className="mx-auto my-auto flex flex-col items-center gap-2 transition-transform duration-300 group-hover:scale-105"
          >
            <div
              className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 shadow-lg"
              style={{
                background: `radial-gradient(circle at 30% 25%, ${activeMaterial.swatchHex}, ${activeMaterial.swatchAccentHex})`,
              }}
            >
              <Box className="h-7 w-7 text-zinc-950/70" />
            </div>
          </button>
        )}

        <div className="relative z-10 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {product.isPopular && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300 backdrop-blur-sm">
                <Flame className="h-3 w-3" />
                Popular
              </span>
            )}
            <span className="rounded-md border border-zinc-700/70 bg-zinc-950/75 px-2 py-0.5 text-[10px] font-medium text-zinc-300 backdrop-blur-sm">
              {product.collection}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleWatchlist(product.id, activeMaterialId)}
              aria-label={
                isWishlisted ? "Remove from watchlist" : "Save to watchlist"
              }
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700/80 bg-zinc-950/85 text-zinc-300 backdrop-blur-sm transition hover:border-rose-500/60"
            >
              <Heart
                className={`h-3.5 w-3.5 ${
                  isWishlisted ? "fill-rose-500 text-rose-500" : "text-zinc-300"
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => onOpenStudio(product, activeMaterialId)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-700/80 bg-zinc-950/85 px-2.5 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur-sm transition hover:border-amber-500/60 hover:text-amber-300"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>3D View</span>
            </button>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-[11px] text-zinc-300">
          <span className="font-mono">{product.sku}</span>
          <span>{product.category}</span>
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <Link
              href={`/products/${product.slug}`}
              className="truncate text-base font-semibold text-zinc-100 hover:text-amber-300"
            >
              {product.name}
            </Link>
            <div className="flex shrink-0 items-center gap-1 text-xs text-zinc-300">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <span className="font-mono font-medium">{product.rating}</span>
              <span className="text-zinc-500">({product.reviewCount})</span>
            </div>
          </div>

          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">
            {product.subtitle}
          </p>

          {/* Inline Material Swatch Selector */}
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-zinc-400">
                Finish:{" "}
                <span className="font-medium text-zinc-200">
                  {activeMaterial.name}
                </span>
              </span>
              {activeMaterial.isDefault && (
                <span className="text-[10px] font-semibold text-amber-400">
                  Default
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {MATERIALS.map((mat) => {
                const selected = mat.id === activeMaterialId;
                return (
                  <button
                    key={mat.id}
                    type="button"
                    title={`${mat.name} (${formatInr(calculateConfiguredPrice(product, mat, defaultScale))})`}
                    onClick={() => setLocalMaterialOverride(mat.id)}
                    className={`h-6 w-6 rounded-full border transition ${
                      selected
                        ? "scale-110 border-amber-400 ring-2 ring-amber-500/40"
                        : "border-white/20 opacity-75 hover:opacity-100"
                    }`}
                    style={{
                      background: `radial-gradient(circle at 30% 30%, ${mat.swatchHex}, ${mat.swatchAccentHex})`,
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="mt-5 flex items-center justify-between gap-3 border-t border-zinc-800/80 pt-3.5">
          <div>
            <span className="block text-[10px] uppercase tracking-wider text-zinc-500">
              {activeMaterial.shortName}
            </span>
            <span className="font-mono text-lg font-bold text-zinc-100">
              {formatInr(price)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenStudio(product, activeMaterialId)}
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800"
            >
              Preview 3D
            </button>
            <button
              type="button"
              onClick={() => onAddToBag(product, activeMaterialId)}
              className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>Add</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
