import type { Metadata } from "next";
import { AddAddressClient } from "@/components/addresses/AddAddressClient";

export const metadata: Metadata = {
  title: "Add Delivery Address — Acharya Craft",
  description:
    "Pin your delivery drop point on the live map and save your address for Acharya Craft foundry orders.",
};

export default function NewAddressPage() {
  return <AddAddressClient />;
}
