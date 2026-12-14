import { Suspense } from "react";
import { ProductGalleryClient } from "@/components/storefront/ProductGalleryClient";

export default function ProductGalleryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-light-surface p-10 text-center text-xs text-light-on-surface-variant">
          Loading gallery...
        </div>
      }
    >
      <ProductGalleryClient />
    </Suspense>
  );
}
