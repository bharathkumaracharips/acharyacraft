"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ShieldCheck, Truck } from "lucide-react";
import { CollectibleViewport3D } from "@/components/studio/CollectibleViewport3D";
import { MaterialSelector } from "@/components/studio/MaterialSelector";
import {
  DEFAULT_MATERIAL_ID,
  DEFAULT_SCALE_ID,
  MATERIALS,
  SCALE_OPTIONS,
  calculateConfiguredPrice,
  formatInr,
} from "@/lib/catalog";
import { trackEvent } from "@/lib/telemetry";
import type {
  CollectibleProduct,
  MaterialId,
  ScaleOptionId,
} from "@/types/store";

interface ProductDetailPayload {
  requestId: string;
  product: CollectibleProduct;
  disclosures: {
    hsnCode: string;
    countryOfOrigin: string;
    warrantyTerms: string;
    returnPolicyTerms: string;
    prior30DayLowestInr: number;
    stockCount: number;
  };
  similarProducts: { product: CollectibleProduct }[];
}

export function ProductDetailClient() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const [data, setData] = useState<ProductDetailPayload | null>(null);
  const [materialId, setMaterialId] = useState<MaterialId>(DEFAULT_MATERIAL_ID);
  const [scaleId, setScaleId] = useState<ScaleOptionId>(DEFAULT_SCALE_ID);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!slug) return;
    let ignore = false;
    fetch(`/api/products/${encodeURIComponent(slug)}`)
      .then(async (resp) => {
        const json = (await resp.json()) as ProductDetailPayload & {
          error?: string;
        };
        if (!resp.ok) throw new Error(json.error ?? "Product not found");
        return json;
      })
      .then((payload) => {
        if (ignore) return;
        setData(payload);
        void trackEvent("product_view", {
          sku: payload.product.sku,
          category_path: payload.product.category,
          price: payload.product.basePriceInr,
          in_stock: payload.disclosures.stockCount > 0,
          referrer_request_id: payload.requestId,
        });
      })
      .catch((err) => {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Failed to load");
        }
      });
    return () => {
      ignore = true;
    };
  }, [slug]);

  if (error) {
    return (
      <div className="min-h-screen bg-zinc-950 p-8 text-center text-zinc-200">
        <p className="text-sm text-rose-400">{error}</p>
        <Link
          href="/"
          className="mt-4 inline-block text-xs text-amber-400 underline"
        >
          Back to Storefront
        </Link>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-zinc-950 p-10 text-center text-xs text-zinc-400">
        Loading collectible &amp; 3D studio...
      </div>
    );
  }

  const material =
    MATERIALS.find((m) => m.id === materialId) ?? MATERIALS[0];
  const scale = SCALE_OPTIONS.find((s) => s.id === scaleId) ?? SCALE_OPTIONS[0];
  const price = calculateConfiguredPrice(data.product, material, scale);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Storefront</span>
        </Link>

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="min-h-[460px] lg:col-span-7">
            <CollectibleViewport3D
              modelType={data.product.modelType}
              modelAssetUrl={data.product.modelAssetUrl}
              productName={data.product.name}
              material={material}
            />
          </div>

          <div className="space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 lg:col-span-5">
            <div>
              <span className="font-mono text-xs text-amber-400">
                {data.product.sku} · {data.product.category}
              </span>
              <h1 className="mt-1 text-2xl font-semibold text-zinc-50">
                {data.product.name}
              </h1>
              <p className="mt-2 text-sm text-zinc-400">
                {data.product.description}
              </p>
            </div>

            <MaterialSelector
              materials={MATERIALS}
              selectedMaterialId={materialId}
              product={data.product}
              scale={scale}
              onSelect={setMaterialId}
            />

            <div className="grid grid-cols-2 gap-2.5">
              {SCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScaleId(opt.id)}
                  className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                    opt.id === scaleId
                      ? "border-amber-500/70 bg-amber-500/10 text-zinc-100"
                      : "border-zinc-800 bg-zinc-900/60 text-zinc-400"
                  }`}
                >
                  <div className="font-semibold">{opt.label}</div>
                  <div className="text-[11px] text-zinc-500">{opt.ratio}</div>
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-zinc-400">Total Price</span>
                <span className="font-mono text-2xl font-bold text-zinc-50">
                  {formatInr(price)}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                30-Day Prior Lowest Price (Resin Cast):{" "}
                <span className="font-mono text-zinc-300">
                  {formatInr(data.disclosures.prior30DayLowestInr)}
                </span>
              </p>
            </div>

            {/* India Rule 7 Disclosures */}
            <div className="space-y-1.5 rounded-xl border border-zinc-800/80 bg-zinc-950/50 p-4 text-xs text-zinc-400">
              <div className="flex items-center gap-1.5 font-semibold text-zinc-200">
                <ShieldCheck className="h-4 w-4 text-amber-400" />
                <span>Product &amp; Compliance Disclosures</span>
              </div>
              <p>
                Country of Origin:{" "}
                <span className="text-zinc-200">
                  {data.disclosures.countryOfOrigin}
                </span>{" "}
                · HSN:{" "}
                <span className="font-mono text-zinc-200">
                  {data.disclosures.hsnCode}
                </span>
              </p>
              <p>Warranty: {data.disclosures.warrantyTerms}</p>
              <p>Returns: {data.disclosures.returnPolicyTerms}</p>
            </div>
          </div>
        </div>

        {/* Similar Products */}
        {data.similarProducts.length > 0 && (
          <section className="mt-12 border-t border-zinc-900 pt-8">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <Truck className="h-4 w-4 text-amber-400" />
              <span>Similar Collectibles</span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {data.similarProducts.map((item) => (
                <Link
                  key={item.product.id}
                  href={`/products/${item.product.slug}`}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 transition hover:border-amber-500/50"
                >
                  <div className="font-mono text-[11px] text-zinc-500">
                    {item.product.sku}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-zinc-100">
                    {item.product.name}
                  </div>
                  <div className="mt-2 font-mono text-sm font-bold text-amber-400">
                    {formatInr(item.product.basePriceInr)}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
