"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Box,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  RotateCw,
  ShoppingBag,
  Smartphone,
  X,
} from "lucide-react";
import {
  CollectibleViewport3D,
  type StudioTransform,
} from "@/components/studio/CollectibleViewport3D";
import {
  COLLECTIBLES,
  MATERIALS,
  SCALE_OPTIONS,
  formatInr,
} from "@/lib/catalog";
import type {
  CartItem,
  CollectibleProduct,
  MaterialId,
  MaterialSpec,
  ScaleOption,
  ScaleOptionId,
} from "@/types/store";

interface ConfiguredProductResponse {
  productSlug: string;
  material: MaterialSpec;
  scale: ScaleOption;
  unitPriceInr: number;
  estimatedWeightGrams: number;
  scaledDimensionsMm: {
    width: number;
    depth: number;
    height: number;
  };
  studioTransform: StudioTransform;
}

type GalleryMode = "2d" | "3d" | "ar";

const PBR_CLASS_MAP: Record<MaterialId, string> = {
  "resin-cast": "pbr-resin-cast",
  "resin-print": "pbr-8k-resin-print",
  "chola-bronze": "pbr-resin-cast",
  "cast-iron": "pbr-cast-iron",
  "sterling-silver": "pbr-sterling-silver-925",
  "gold-18k": "pbr-resin-cast",
  "gold-22k": "pbr-resin-cast",
};

const MAT_STEP_DEG = 24;
const SCALE_STEP_DEG = 34;

export function ProductGalleryClient() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const fallbackProduct = useMemo(
    () => COLLECTIBLES.find((c) => c.slug === slug) ?? COLLECTIBLES[0],
    [slug],
  );
  const [product, setProduct] = useState<CollectibleProduct>(fallbackProduct);
  const [mode, setMode] = useState<GalleryMode>("2d");
  const [activeIndex, setActiveIndex] = useState(0);

  // Fullscreen 3D Concentric Wheel State
  const [matIndex, setMatIndex] = useState(0);
  const [scaleIndex, setScaleIndex] = useState(1); // default 6 inch ('standard')
  const [useThreeMesh, setUseThreeMesh] = useState(true);
  const [addedToBag, setAddedToBag] = useState(false);

  // Manual drag-to-rotate PBR Photo fallback state
  const [dragging, setDragging] = useState(false);
  const [dragOrigin, setDragOrigin] = useState({ x: 0, y: 0 });
  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [configured, setConfigured] = useState<ConfiguredProductResponse | null>(
    null,
  );

  useEffect(() => {
    if (!slug) return;
    let ignore = false;
    fetch(`/api/products/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((payload: { product?: CollectibleProduct } | null) => {
        if (ignore || !payload?.product) return;
        const p = payload.product;
        const matched = COLLECTIBLES.find((c) => c.id === p.id);
        setProduct({
          ...p,
          modelAssetUrl: p.modelAssetUrl ?? matched?.modelAssetUrl ?? null,
          imageUrl: p.imageUrl ?? matched?.imageUrl ?? null,
        });
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [slug]);

  const selectedMaterial = MATERIALS[matIndex] ?? MATERIALS[0];
  const selectedScale = SCALE_OPTIONS[scaleIndex] ?? SCALE_OPTIONS[1];

  useEffect(() => {
    const productSlug = product.slug || slug;
    if (!productSlug) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      material: selectedMaterial.id,
      scale: selectedScale.id,
    });
    fetch(
      `/api/products/${encodeURIComponent(productSlug)}/configure?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((payload: ConfiguredProductResponse | null) => {
        if (payload) {
          setConfigured(payload);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [product.slug, slug, selectedMaterial.id, selectedScale.id]);

  const imgSrc =
    product.imageUrl ?? "/images/products/vighnaharta-ganesha.jpg";

  const activeMaterial = configured?.material ?? selectedMaterial;
  const activeScale = configured?.scale ?? selectedScale;
  const configuredPrice = configured?.unitPriceInr ?? product.basePriceInr;
  const configuredWeight =
    configured?.estimatedWeightGrams ?? product.baseWeightGrams;
  const studioTransform = configured?.studioTransform;
  const photoScale = studioTransform?.photoScaleMultiplier ?? 1;

  const stepMaterial = (delta: number) => {
    setMatIndex((prev) =>
      Math.max(0, Math.min(MATERIALS.length - 1, prev + delta)),
    );
  };

  const stepScale = (delta: number) => {
    setScaleIndex((prev) =>
      Math.max(0, Math.min(SCALE_OPTIONS.length - 1, prev + delta)),
    );
  };

  const handleAddConfiguredToBag = () => {
    const key = `${product.id}__${activeMaterial.id}__${activeScale.id as ScaleOptionId}`;
    try {
      const raw = window.localStorage.getItem("ac_cart");
      const prev: CartItem[] = raw ? (JSON.parse(raw) as CartItem[]) : [];
      const existing = prev.find((i) => i.key === key);
      const next = existing
        ? prev.map((i) =>
            i.key === key ? { ...i, quantity: i.quantity + 1 } : i,
          )
        : [
            ...prev,
            {
              key,
              product,
              material: activeMaterial,
              scale: activeScale,
              unitPriceInr: configuredPrice,
              quantity: 1,
            },
          ];
      window.localStorage.setItem("ac_cart", JSON.stringify(next));
    } catch {
      // Ignore
    }
    setAddedToBag(true);
    setTimeout(() => setAddedToBag(false), 1800);
  };

  const photos = useMemo(
    () => [
      {
        label: "01 Front",
        badge: "01 / 05 • STUDIO FRONT",
        imgClass: "object-center pbr-resin-cast",
        thumbClass: "object-cover object-center pbr-resin-cast",
        caption: `Full front elevation of ${product.name} in Matte Resin Cast under diffused gallery lighting.`,
      },
      {
        label: "02 Crown",
        badge: "02 / 05 • UPPER RELIEF",
        imgClass: "object-top scale-110 pbr-resin-cast",
        thumbClass: "object-cover object-top scale-125 pbr-resin-cast",
        caption: `Close-up of the upper silhouette, sculpted relief, and fine surface chamfers.`,
      },
      {
        label: "03 Base",
        badge: "03 / 05 • PLINTH & BASE",
        imgClass: "object-bottom scale-110 pbr-resin-cast",
        thumbClass: "object-cover object-bottom scale-125 pbr-resin-cast",
        caption: `Weighted pedestal base with hand-finished edges and felt-padded bottom.`,
      },
      {
        label: "04 8K Detail",
        badge: "04 / 05 • 8K RESIN PRINT",
        imgClass: "object-center pbr-8k-resin-print",
        thumbClass: "object-cover object-center pbr-8k-resin-print",
        caption: `22 µm photopolymer cure showing crisp micro-chamfers prior to patination.`,
      },
      {
        label: "05 Silver 925",
        badge: "05 / 05 • STERLING SILVER 925",
        imgClass: "object-center pbr-sterling-silver-925",
        thumbClass: "object-cover object-center pbr-sterling-silver-925",
        caption: `Hallmarked 925 sterling silver foundry edition with satin specular highlights.`,
      },
    ],
    [product.name],
  );

  const activePhoto = photos[activeIndex] ?? photos[0];

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body">
      {/* TOP BAR ONLY */}
      <header className="sticky top-0 z-40 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={`/products/${slug}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span className="font-label text-xs font-semibold">Product</span>
            </Link>
            <div className="hidden sm:flex items-center gap-2 min-w-0">
              <span className="font-title text-base font-semibold text-light-on-surface truncate">
                {product.name}
              </span>
              <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                {product.sku}
              </span>
            </div>
          </div>

          {/* 2D Images | 3D View | AR View Switcher */}
          <div
            className="flex items-center gap-1 p-1 rounded-full bg-light-surface-container-low border border-light-outline-variant"
            role="tablist"
            aria-label="Gallery View Mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "2d"}
              onClick={() => setMode("2d")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-xs font-semibold transition-colors ${
                mode === "2d"
                  ? "bg-light-primary text-light-on-primary"
                  : "text-light-on-surface hover:bg-light-surface-container"
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>2D Images</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "3d"}
              onClick={() => setMode("3d")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-xs font-semibold transition-colors ${
                mode === "3d"
                  ? "bg-light-primary text-light-on-primary"
                  : "text-light-on-surface hover:bg-light-surface-container"
              }`}
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              <span>3D View</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "ar"}
              onClick={() => setMode("ar")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-xs font-semibold transition-colors ${
                mode === "ar"
                  ? "bg-light-primary text-light-on-primary"
                  : "text-light-on-surface hover:bg-light-surface-container"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>AR View</span>
            </button>
          </div>

          <Link
            href={`/products/${slug}`}
            aria-label="Close Gallery"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span className="font-label text-xs font-semibold hidden sm:inline">
              Close
            </span>
          </Link>
        </div>
      </header>

      {/* MAIN 2D IMAGE GALLERY */}
      <main className="h-[calc(100dvh-4rem)] sm:h-auto sm:min-h-[calc(100dvh-4rem)] overflow-hidden sm:overflow-visible max-w-6xl mx-auto px-3 sm:px-6 py-3 sm:py-6 flex flex-col justify-between sm:justify-center gap-3 sm:gap-4">
        <div className="flex-1 min-h-0 sm:flex-initial rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-3 sm:p-4 lg:p-6 flex flex-col gap-3 sm:gap-4">
          <div className="relative flex-1 min-h-0 sm:flex-initial rounded-lg bg-light-surface-container-low overflow-hidden flex items-center justify-center sm:h-[clamp(20rem,55dvh,34rem)]">
            <Image
              src={imgSrc}
              alt={`${product.name} — ${activePhoto.label}`}
              fill
              sizes="(max-width: 1024px) 100vw, 1100px"
              className={`object-contain p-4 transition-all duration-300 ${activePhoto.imgClass}`}
            />
            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-sm bg-light-surface/90 border border-light-outline-variant font-mono text-[11px] font-bold text-light-on-surface">
              {activePhoto.badge}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-light-outline-variant">
            <p className="font-body text-[13px] text-light-on-surface-variant">
              {activePhoto.caption}
            </p>
            <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
              {(product.dimensionsMm.height / 10).toFixed(1)} cm • Resin Cast
            </span>
          </div>
        </div>

        {/* Bottom Horizontal 2D Thumbnail Strip */}
        <div
          className="shrink-0 flex overflow-x-auto sm:grid sm:grid-cols-5 gap-2 sm:gap-2.5 pb-1 sm:pb-0"
          aria-label="2D Product Images"
        >
          {photos.map((photo, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={photo.label}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`shrink-0 w-24 sm:w-auto rounded-lg bg-light-surface-container-lowest p-1.5 sm:p-2 text-left transition-colors ${
                  active
                    ? "border-2 border-light-primary"
                    : "border border-light-outline-variant hover:border-light-primary"
                }`}
              >
                <div className="relative w-full h-16 sm:h-24 rounded-sm overflow-hidden bg-light-surface-container">
                  <Image
                    src={imgSrc}
                    alt={photo.label}
                    fill
                    sizes="200px"
                    className={photo.thumbClass}
                  />
                </div>
                <span
                  className={`font-mono text-[11px] font-bold block mt-1.5 ${
                    active
                      ? "text-light-on-surface"
                      : "text-light-on-surface-variant"
                  }`}
                >
                  {photo.label}
                </span>
              </button>
            );
          })}
        </div>
      </main>

      {/* FULLSCREEN 3D VIEW WITH DUAL CONCENTRIC HALF-CIRCLE ROTATING WHEELS */}
      {mode === "3d" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen 3D Sculpture Customizer"
          className="fixed inset-0 z-50 h-dvh w-screen bg-dark-surface text-dark-on-surface flex flex-col overflow-hidden"
        >
          {/* Compact Top Bar */}
          <div className="shrink-0 z-30 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-dark-outline-variant bg-dark-surface-container-low/95 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <Box className="h-4 w-4 text-dark-primary" aria-hidden="true" />
              <span className="font-mono text-[11px] font-bold text-dark-on-surface">
                3D STUDIO • {product.name.toUpperCase()}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUseThreeMesh((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-dark-surface-container-high border border-dark-outline-variant font-mono text-[11px] font-bold text-dark-primary hover:border-dark-primary transition-colors"
              >
                <RotateCw className="h-3 w-3" />
                <span>{useThreeMesh ? "PBR Photo" : "Live 3D Mesh"}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("2d")}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface hover:border-dark-primary transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span className="font-label text-xs font-semibold">Close</span>
              </button>
            </div>
          </div>

          {/* Fullscreen 3D Canvas + Left Half-Circle Wheels */}
          <div
            onPointerDown={(e) => {
              if (useThreeMesh) return;
              setDragging(true);
              setDragOrigin({ x: e.clientX, y: e.clientY });
            }}
            onPointerMove={(e) => {
              if (!dragging || useThreeMesh) return;
              const dx = e.clientX - dragOrigin.x;
              const dy = e.clientY - dragOrigin.y;
              setDragOrigin({ x: e.clientX, y: e.clientY });
              setYaw((prev) => prev + dx * 0.45);
              setPitch((prev) =>
                Math.max(-35, Math.min(35, prev - dy * 0.35)),
              );
            }}
            onPointerUp={() => setDragging(false)}
            onPointerLeave={() => setDragging(false)}
            className="relative flex-1 min-h-0 w-full bg-[radial-gradient(ellipse_at_55%_42%,#2e1d15_0%,#171311_48%,#09090a_100%)] overflow-hidden flex items-center justify-center select-none"
          >
            {useThreeMesh ? (
              <CollectibleViewport3D
                modelType={product.modelType}
                modelAssetUrl={product.modelAssetUrl}
                productName={product.name}
                material={activeMaterial}
                studioTransform={studioTransform}
              />
            ) : (
              <div
                style={{
                  transform: `scale(${(zoom * photoScale).toFixed(2)}) rotateY(${yaw.toFixed(1)}deg) rotateX(${pitch.toFixed(1)}deg)`,
                  transformStyle: "preserve-3d",
                  transition: dragging ? "none" : "transform 180ms ease-out",
                }}
                className="relative z-10 flex items-center justify-center"
              >
                <Image
                  src={imgSrc}
                  alt={`${product.name} 3D Model`}
                  width={340}
                  height={420}
                  draggable={false}
                  className={`h-[55dvh] w-auto object-contain rounded transition-all duration-300 ${PBR_CLASS_MAP[activeMaterial.id]}`}
                />
              </div>
            )}

            {/* LEFT SIDE DUAL CONCENTRIC HALF-CIRCLE ROTATING WHEELS (Half Off-Screen Left, Half Inside Display) */}
            <div className="pointer-events-none fixed left-0 top-1/2 -translate-y-1/2 z-20 hidden sm:block">
              {/* Outer Half-Circle Wheel: Materials & Metals (Resin, 8K, Bronze, Iron, Silver, 18K, 22K) */}
              <div
                className="relative rounded-full border border-dark-outline-variant/60 bg-dark-surface/65 backdrop-blur-md shadow-2xl"
                style={{
                  width: 470,
                  height: 470,
                  marginLeft: -235,
                }}
              >
                {/* Rotating Outer Ring */}
                <div
                  className="absolute inset-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ transform: `rotate(${-matIndex * MAT_STEP_DEG}deg)` }}
                >
                  {MATERIALS.map((mat, idx) => {
                    const angleDeg = idx * MAT_STEP_DEG;
                    const rad = (angleDeg * Math.PI) / 180;
                    const r = 200;
                    const cx = 235 + r * Math.cos(rad);
                    const cy = 235 + r * Math.sin(rad);
                    const isActive = idx === matIndex;

                    return (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => setMatIndex(idx)}
                        style={{
                          left: cx,
                          top: cy,
                          transform: `translate(-50%, -50%) rotate(${matIndex * MAT_STEP_DEG}deg)`,
                        }}
                        className={`pointer-events-auto absolute inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap transition-all duration-300 ${
                          isActive
                            ? "bg-dark-primary text-dark-on-primary border-dark-primary shadow-lg scale-105"
                            : "bg-dark-surface-container-high/90 text-dark-on-surface border-dark-outline-variant hover:border-dark-primary"
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: mat.swatchHex }}
                        />
                        <span>{mat.shortName}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Step Up / Down Buttons for Outer Material Wheel */}
                <button
                  type="button"
                  aria-label="Previous Material"
                  disabled={matIndex === 0}
                  onClick={() => stepMaterial(-1)}
                  style={{ left: 325, top: 34 }}
                  className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface flex items-center justify-center hover:border-dark-primary disabled:opacity-30"
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next Material"
                  disabled={matIndex === MATERIALS.length - 1}
                  onClick={() => stepMaterial(1)}
                  style={{ left: 325, top: 436 }}
                  className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface flex items-center justify-center hover:border-dark-primary disabled:opacity-30"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
              </div>

              {/* Inner Half-Circle Wheel: Size / Scale (4 in, 6 in, 10 in, 14 in) */}
              <div
                className="absolute top-1/2 -translate-y-1/2 rounded-full border border-dark-primary/40 bg-dark-surface-container-low/85 backdrop-blur-md shadow-xl"
                style={{
                  width: 240,
                  height: 240,
                  left: -120,
                }}
              >
                <div
                  className="absolute inset-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    transform: `rotate(${-scaleIndex * SCALE_STEP_DEG}deg)`,
                  }}
                >
                  {SCALE_OPTIONS.map((sc, idx) => {
                    const angleDeg = idx * SCALE_STEP_DEG;
                    const rad = (angleDeg * Math.PI) / 180;
                    const r = 92;
                    const cx = 120 + r * Math.cos(rad);
                    const cy = 120 + r * Math.sin(rad);
                    const isActive = idx === scaleIndex;
                    const shortInches = sc.ratio.split(" ")[0] + " in";

                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => setScaleIndex(idx)}
                        style={{
                          left: cx,
                          top: cy,
                          transform: `translate(-50%, -50%) rotate(${scaleIndex * SCALE_STEP_DEG}deg)`,
                        }}
                        className={`pointer-events-auto absolute px-2.5 py-1 rounded-full border font-mono text-[11px] font-bold whitespace-nowrap transition-all duration-300 ${
                          isActive
                            ? "bg-dark-primary text-dark-on-primary border-dark-primary shadow-md scale-110"
                            : "bg-dark-surface-container-high text-dark-on-surface-variant border-dark-outline-variant hover:text-dark-on-surface"
                        }`}
                      >
                        {shortInches}
                      </button>
                    );
                  })}
                </div>

                {/* Inner Wheel Step Controls */}
                <button
                  type="button"
                  aria-label="Smaller Size"
                  disabled={scaleIndex === 0}
                  onClick={() => stepScale(-1)}
                  style={{ left: 168, top: 20 }}
                  className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface flex items-center justify-center hover:border-dark-primary disabled:opacity-30"
                >
                  <ChevronUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label="Larger Size"
                  disabled={scaleIndex === SCALE_OPTIONS.length - 1}
                  onClick={() => stepScale(1)}
                  style={{ left: 168, top: 220 }}
                  className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface flex items-center justify-center hover:border-dark-primary disabled:opacity-30"
                >
                  <ChevronDown className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Mobile Fallback Bar (< sm) */}
            <div className="sm:hidden absolute inset-x-3 bottom-40 z-20 flex flex-col gap-2">
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {MATERIALS.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMatIndex(idx)}
                    className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold border ${
                      idx === matIndex
                        ? "bg-dark-primary text-dark-on-primary border-dark-primary"
                        : "bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant"
                    }`}
                  >
                    {m.shortName}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                {SCALE_OPTIONS.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setScaleIndex(idx)}
                    className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-bold border ${
                      idx === scaleIndex
                        ? "bg-dark-primary text-dark-on-primary border-dark-primary"
                        : "bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant"
                    }`}
                  >
                    {s.ratio.split(" ")[0]} in
                  </button>
                ))}
              </div>
            </div>

            {/* Bottom-Right Live Spec, Price & Add to Bag Card */}
            <div className="absolute inset-x-3 bottom-3 sm:inset-x-auto sm:right-4 sm:bottom-4 z-20 rounded-2xl bg-dark-surface-container-low/90 backdrop-blur-md border border-dark-outline-variant p-3 sm:p-4 flex flex-col gap-2.5 sm:gap-3 sm:min-w-64 shadow-2xl">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="font-mono text-[10px] font-bold text-dark-on-surface-variant block">
                    {activeMaterial.name} • {activeScale.ratio}
                  </span>
                  <span className="font-headline text-2xl font-bold text-dark-primary tabular-nums">
                    {formatInr(configuredPrice)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-mono text-[10px] font-bold text-dark-on-surface-variant block">
                    EST. WEIGHT
                  </span>
                  <span className="font-mono text-xs font-bold text-dark-on-surface tabular-nums">
                    {configuredWeight.toLocaleString("en-IN")} g
                  </span>
                </div>
              </div>

              {!useThreeMesh && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-dark-outline-variant">
                  <span className="font-mono text-[10px] text-dark-on-surface-variant">
                    Zoom {Math.round(zoom * 100)}%
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))}
                      className="px-2.5 py-0.5 rounded-full bg-dark-surface-container-high border border-dark-outline-variant font-mono text-xs"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(1.5, z + 0.15))}
                      className="px-2.5 py-0.5 rounded-full bg-dark-surface-container-high border border-dark-outline-variant font-mono text-xs"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setYaw(0);
                        setPitch(0);
                        setZoom(1);
                      }}
                      className="px-2.5 py-0.5 rounded-full bg-dark-surface-container-high border border-dark-outline-variant font-label text-[11px]"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleAddConfiguredToBag}
                className="w-full py-2.5 px-5 rounded-full bg-dark-primary text-dark-on-primary font-label text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-95 transition-transform"
              >
                <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {addedToBag
                    ? "Added to Bag ✓"
                    : `Add ${activeMaterial.shortName} to Bag`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AR VIEW OVERLAY */}
      {mode === "ar" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Augmented Reality Room Placement"
          className="fixed inset-0 z-50 bg-dark-surface/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-light-outline-variant">
              <div className="flex items-center gap-2">
                <Smartphone
                  className="h-4 w-4 text-light-primary"
                  aria-hidden="true"
                />
                <span className="font-title text-base font-semibold text-light-on-surface">
                  True-Scale AR View
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMode("2d")}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-light-outline-variant text-light-on-surface hover:border-light-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span className="font-label text-xs font-semibold">Close</span>
              </button>
            </div>
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-5 flex flex-col items-center text-center gap-3">
              <span className="font-mono text-xs font-bold text-light-primary">
                WebXR / USDZ ROOM PLACEMENT
              </span>
              <p className="font-body text-[13px] text-light-on-surface-variant">
                Scan with your phone camera to place{" "}
                <strong className="text-light-on-surface">
                  {product.name} (
                  {(product.dimensionsMm.height / 10).toFixed(1)} cm)
                </strong>{" "}
                on your desk or home altar.
              </p>
              <span className="font-mono text-[11px] font-bold text-light-primary">
                {(product.dimensionsMm.width / 10).toFixed(1)} ×{" "}
                {(product.dimensionsMm.depth / 10).toFixed(1)} cm footprint
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
