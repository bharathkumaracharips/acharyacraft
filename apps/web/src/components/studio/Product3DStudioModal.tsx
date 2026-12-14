"use client";

import { useState } from "react";
import { ArrowRight, Clock, Ruler, Scale, X } from "lucide-react";
import { CollectibleViewport3D } from "@/components/studio/CollectibleViewport3D";
import { MaterialSelector } from "@/components/studio/MaterialSelector";
import {
  DEFAULT_SCALE_ID,
  MATERIALS,
  SCALE_OPTIONS,
  calculateConfiguredPrice,
  calculateConfiguredWeight,
  formatInr,
  getMaterialById,
  getScaleById,
} from "@/lib/catalog";
import type {
  CollectibleProduct,
  MaterialId,
  ScaleOptionId,
} from "@/types/store";

interface Product3DStudioModalProps {
  product: CollectibleProduct | null;
  initialMaterialId: MaterialId;
  onClose: () => void;
  onAddToBag: (
    product: CollectibleProduct,
    materialId: MaterialId,
    scaleId: ScaleOptionId,
  ) => void;
}

export function Product3DStudioModal({
  product,
  initialMaterialId,
  onClose,
  onAddToBag,
}: Product3DStudioModalProps) {
  const [materialId, setMaterialId] = useState<MaterialId>(initialMaterialId);
  const [scaleId, setScaleId] = useState<ScaleOptionId>(DEFAULT_SCALE_ID);

  if (!product) return null;

  const material = getMaterialById(materialId);
  const scale = getScaleById(scaleId);
  const price = calculateConfiguredPrice(product, material, scale);
  const weight = calculateConfiguredWeight(product, material, scale);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6">
      <div className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-amber-400">
              {product.sku}
            </span>
            <span className="text-zinc-600">/</span>
            <h2 className="text-sm font-semibold text-zinc-100 sm:text-base">
              {product.name} — 3D Material Studio
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close 3D preview"
            className="rounded-xl p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-5 lg:grid-cols-12">
          <div className="min-h-[380px] lg:col-span-7">
            <CollectibleViewport3D
              modelType={product.modelType}
              modelAssetUrl={product.modelAssetUrl}
              productName={product.name}
              material={material}
            />
          </div>

          <div className="flex flex-col justify-between space-y-5 lg:col-span-5">
            <div className="space-y-5">
              <div>
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <span>{product.collection}</span>
                  <span>·</span>
                  <span>{product.category}</span>
                  <span>·</span>
                  <span className="text-amber-300">{product.edition}</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  {product.description}
                </p>
              </div>

              <MaterialSelector
                materials={MATERIALS}
                selectedMaterialId={materialId}
                product={product}
                scale={scale}
                onSelect={setMaterialId}
              />

              <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-400">
                <span className="font-semibold text-zinc-200">
                  {material.name}:{" "}
                </span>
                {material.description}
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold tracking-wider text-zinc-300 uppercase">
                  Scale
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {SCALE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setScaleId(opt.id)}
                      className={`rounded-xl border px-3 py-2 text-left transition ${
                        opt.id === scaleId
                          ? "border-amber-500/70 bg-amber-500/10 text-zinc-100"
                          : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700"
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[11px] text-zinc-500">
                        {opt.ratio}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 text-center">
                <div>
                  <Scale className="mx-auto h-3.5 w-3.5 text-zinc-500" />
                  <div className="mt-1 font-mono text-xs font-semibold text-zinc-200">
                    {weight}g
                  </div>
                  <div className="text-[10px] text-zinc-500">Weight</div>
                </div>
                <div>
                  <Ruler className="mx-auto h-3.5 w-3.5 text-zinc-500" />
                  <div className="mt-1 font-mono text-xs font-semibold text-zinc-200">
                    {Math.round(
                      product.dimensionsMm.height * scale.dimensionMultiplier,
                    )}
                    mm
                  </div>
                  <div className="text-[10px] text-zinc-500">Height</div>
                </div>
                <div>
                  <Clock className="mx-auto h-3.5 w-3.5 text-zinc-500" />
                  <div className="mt-1 font-mono text-xs font-semibold text-zinc-200">
                    {material.leadTime}
                  </div>
                  <div className="text-[10px] text-zinc-500">Lead Time</div>
                </div>
              </div>
            </div>

            <div className="border-t border-zinc-800 pt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-zinc-400">Configured Price</span>
                <span className="font-mono text-2xl font-bold text-zinc-50">
                  {formatInr(price)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onAddToBag(product, materialId, scaleId);
                  onClose();
                }}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
              >
                <span>
                  Add {material.shortName} to Bag · {formatInr(price)}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
