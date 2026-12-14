"use client";

import { Flame, Layers, RotateCcw, Tag, X } from "lucide-react";
import { CATEGORIES, COLLECTIONS, MATERIALS } from "@/lib/catalog";
import type {
  CategoryId,
  CollectibleProduct,
  CollectionId,
  MaterialId,
} from "@/types/store";

interface CatalogSidebarProps {
  products: CollectibleProduct[];
  selectedCategory: CategoryId | "All";
  selectedCollection: CollectionId | "All";
  selectedMaterialId: MaterialId;
  popularOnly: boolean;
  hasActiveFilters: boolean;
  onSelectCategory: (cat: CategoryId | "All") => void;
  onSelectCollection: (col: CollectionId | "All") => void;
  onSelectMaterial: (id: MaterialId) => void;
  onTogglePopularOnly: () => void;
  onResetFilters: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function CatalogSidebar({
  products,
  selectedCategory,
  selectedCollection,
  selectedMaterialId,
  popularOnly,
  hasActiveFilters,
  onSelectCategory,
  onSelectCollection,
  onSelectMaterial,
  onTogglePopularOnly,
  onResetFilters,
  isMobileOpen = false,
  onCloseMobile,
}: CatalogSidebarProps) {
  const categoryCount = (cat: CategoryId | "All") =>
    cat === "All"
      ? products.length
      : products.filter((p) => p.category === cat).length;

  const collectionCount = (col: CollectionId | "All") =>
    col === "All"
      ? products.length
      : products.filter((p) => p.collection === col).length;

  const sidebarBody = (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
          Browse &amp; Filter
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Popular Toggle */}
      <button
        type="button"
        onClick={onTogglePopularOnly}
        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition ${
          popularOnly
            ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
            : "border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700"
        }`}
      >
        <span className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-400" />
          <span>Popular Items Only</span>
        </span>
        <span className="font-mono text-[11px] text-zinc-400">
          {products.filter((p) => p.isPopular).length}
        </span>
      </button>

      {/* Categories */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
          <Tag className="h-3.5 w-3.5" />
          <span>Categories</span>
        </div>
        <div className="space-y-1">
          {(["All", ...CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? "bg-zinc-100 text-zinc-950"
                    : "text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
              >
                <span>{cat === "All" ? "All Categories" : cat}</span>
                <span
                  className={`font-mono text-[11px] ${
                    active ? "text-zinc-700" : "text-zinc-500"
                  }`}
                >
                  {categoryCount(cat)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Collections */}
      <div className="space-y-2 border-t border-zinc-800/80 pt-5">
        <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-zinc-400 uppercase">
          <Layers className="h-3.5 w-3.5" />
          <span>Collections</span>
        </div>
        <div className="space-y-1">
          {(["All", ...COLLECTIONS] as const).map((col) => {
            const active = selectedCollection === col;
            return (
              <button
                key={col}
                type="button"
                onClick={() => onSelectCollection(col)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? "border border-amber-500/50 bg-amber-500/15 text-amber-200"
                    : "text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
              >
                <span className="truncate">
                  {col === "All" ? "All Collections" : col}
                </span>
                <span className="font-mono text-[11px] text-zinc-500">
                  {collectionCount(col)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Default / Active Material Preview */}
      <div className="space-y-2.5 border-t border-zinc-800/80 pt-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
            Preview Material
          </span>
          <span className="text-[10px] text-zinc-500">Catalog-wide</span>
        </div>
        <div className="space-y-1.5">
          {MATERIALS.map((mat) => {
            const active = selectedMaterialId === mat.id;
            return (
              <button
                key={mat.id}
                type="button"
                onClick={() => onSelectMaterial(mat.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition ${
                  active
                    ? "border-amber-500/60 bg-amber-500/10 text-zinc-100"
                    : "border-zinc-800/80 bg-zinc-900/40 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                }`}
              >
                <span
                  className="h-4 w-4 shrink-0 rounded-full border border-white/25"
                  style={{
                    background: `radial-gradient(circle at 30% 30%, ${mat.swatchHex}, ${mat.swatchAccentHex})`,
                  }}
                />
                <span className="flex-1 truncate font-medium">
                  {mat.name}
                </span>
                {mat.isDefault && (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-amber-300">
                    Default
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-22 rounded-2xl border border-zinc-800/80 bg-zinc-950/80 p-5">
          {sidebarBody}
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 flex bg-black/75 backdrop-blur-sm lg:hidden">
          <div className="h-full w-80 max-w-[85vw] overflow-y-auto border-r border-zinc-800 bg-zinc-950 p-5">
            <div className="mb-4 flex items-center justify-between border-b border-zinc-800 pb-3">
              <span className="text-sm font-semibold text-zinc-100">
                Categories &amp; Collections
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close filters"
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sidebarBody}
          </div>
          <div className="flex-1" onClick={onCloseMobile} />
        </div>
      )}
    </>
  );
}
