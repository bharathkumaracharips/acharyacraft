import type { Metadata } from "next";
import { HelpSupportClient } from "@/components/support/HelpSupportClient";

export const metadata: Metadata = {
  title: "Help & Support — Acharya Craft",
  description:
    "Reach the Acharya Craft Bengaluru foundry desk, view support tickets, or browse quick answers.",
};

export default function SupportPage() {
  return <HelpSupportClient />;
}
