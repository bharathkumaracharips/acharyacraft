import { Suspense } from "react";
import { ProductDetailClient } from "@/components/storefront/ProductDetailClient";

export default function ProductDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-light-surface p-10 text-center text-xs text-light-on-surface-variant">
          Loading collectible...
        </div>
      }
    >
      <ProductDetailClient />
    </Suspense>
  );
}
