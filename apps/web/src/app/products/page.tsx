import type { Metadata } from "next";
import { ProductsCatalogClient } from "@/features/products/ProductsCatalogClient";

export const metadata: Metadata = {
  title: "All Products — Acharya Craft",
  description:
    "Browse all 3D-printed and cast collectibles on Acharya Craft. Filter by category, material finish, scale, and price in INR.",
};

export default function ProductsPage() {
  return <ProductsCatalogClient />;
}
