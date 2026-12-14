"use client";

import { Check } from "lucide-react";
import type {
  CollectibleProduct,
  MaterialId,
  MaterialSpec,
  ScaleOption,
} from "@/types/store";
import { calculateConfiguredPrice, formatInr } from "@/lib/catalog";

interface MaterialSelectorProps {
  materials: MaterialSpec[];
  selectedMaterialId: MaterialId;
  product: CollectibleProduct;
  scale: ScaleOption;
  onSelect: (id: MaterialId) => void;
}

export function MaterialSelector({
  materials,
  selectedMaterialId,
  product,
  scale,
  onSelect,
}: MaterialSelectorProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-zinc-300 uppercase">
          Select Material
        </span>
        <span className="text-xs text-zinc-500">
          Updates 3D preview &amp; price live
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {materials.map((mat) => {
          const isSelected = mat.id === selectedMaterialId;
          const price = calculateConfiguredPrice(product, mat, scale);

          return (
            <button
              key={mat.id}
              type="button"
              onClick={() => onSelect(mat.id)}
              className={`group relative flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                isSelected
                  ? "border-amber-500/70 bg-amber-500/10 shadow-[0_0_0_1px_rgba(245,158,11,0.25)]"
                  : "border-zinc-800 bg-zinc-900/70 hover:border-zinc-700 hover:bg-zinc-900"
              }`}
            >
              {/* Material Swatch */}
              <div
                className="relative mt-0.5 h-9 w-9 shrink-0 rounded-full border border-white/20 shadow-inner"
                style={{
                  background: `radial-gradient(circle at 30% 30%, ${mat.swatchHex}, ${mat.swatchAccentHex})`,
                }}
              >
                {isSelected && (
                  <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-zinc-950">
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="truncate text-sm font-semibold text-zinc-100">
                    {mat.name}
                  </span>
                  <span className="font-mono text-xs font-semibold text-zinc-200">
                    {formatInr(price)}
                  </span>
                </div>

                <div className="mt-0.5 flex items-center gap-1.5">
                  {mat.badge && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        mat.isDefault
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {mat.badge}
                    </span>
                  )}
                  <span className="truncate text-[11px] text-zinc-400">
                    {mat.leadTime}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
