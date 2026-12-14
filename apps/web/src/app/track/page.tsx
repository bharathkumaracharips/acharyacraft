import { Suspense } from "react";
import { TrackOrderClient } from "@/components/storefront/TrackOrderClient";

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-light-surface p-10 text-center text-xs text-light-on-surface-variant">
          Loading order tracker...
        </div>
      }
    >
      <TrackOrderClient />
    </Suspense>
  );
}
