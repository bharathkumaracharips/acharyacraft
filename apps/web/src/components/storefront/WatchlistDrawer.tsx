"use client";

import { Eye, Heart, Plus, Trash2, X } from "lucide-react";
import {
  COLLECTIBLES,
  DEFAULT_SCALE_ID,
  calculateConfiguredPrice,
  formatInr,
  getMaterialById,
  getScaleById,
} from "@/lib/catalog";
import type {
  CollectibleProduct,
  MaterialId,
  WatchlistEntry,
} from "@/types/store";

interface WatchlistDrawerProps {
  isOpen: boolean;
  entries: WatchlistEntry[];
  onClose: () => void;
  onRemove: (productId: string) => void;
  onMoveToBag: (product: CollectibleProduct, materialId: MaterialId) => void;
  onOpenStudio: (product: CollectibleProduct, materialId: MaterialId) => void;
}

export function WatchlistDrawer({
  isOpen,
  entries,
  onClose,
  onRemove,
  onMoveToBag,
  onOpenStudio,
}: WatchlistDrawerProps) {
  if (!isOpen) return null;

  const defaultScale = getScaleById(DEFAULT_SCALE_ID);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md min-w-0 flex-col overflow-x-hidden border-l border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Heart className="h-5 w-5 fill-rose-500 text-rose-500" />
            <h2 className="text-base font-semibold">Saved Watchlist</h2>
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-xs text-zinc-300">
              {entries.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close watchlist"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {entries.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900 text-zinc-500">
                <Heart className="h-6 w-6" />
              </div>
              <p className="mt-4 text-sm font-medium text-zinc-300">
                Your watchlist is empty
              </p>
              <p className="mt-1 max-w-xs text-xs text-zinc-500">
                Tap the heart icon on any collectible to save it here—no login
                required while browsing.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {entries.map((entry) => {
                const product = COLLECTIBLES.find(
                  (p) => p.id === entry.productId,
                );
                if (!product) return null;
                const material = getMaterialById(entry.preferredMaterialId);
                const price = calculateConfiguredPrice(
                  product,
                  material,
                  defaultScale,
                );

                return (
                  <div
                    key={entry.productId}
                    className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-zinc-100">
                          {product.name}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-400">
                          {product.category} · {material.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemove(product.id)}
                        aria-label={`Remove ${product.name} from watchlist`}
                        className="text-zinc-500 transition hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
                      <span className="font-mono text-base font-bold text-zinc-100">
                        {formatInr(price)}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenStudio(product, material.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>3D</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onMoveToBag(product, material.id);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                        >
                          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                          <span>Move to Bag</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
