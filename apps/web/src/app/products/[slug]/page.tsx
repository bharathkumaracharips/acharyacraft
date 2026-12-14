import { Suspense } from "react";
import { ProductDetailClient } from "@/components/storefront/ProductDetailClient";

export default function ProductDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 p-10 text-center text-xs text-zinc-400">
          Loading collectible...
        </div>
      }
    >
      <ProductDetailClient />
    </Suspense>
  );
}
