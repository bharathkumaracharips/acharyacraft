import type { Metadata } from "next";
import { AiStudioClient } from "@/components/studio/AiStudioClient";

export const metadata: Metadata = {
  title: "AI Co-Creation Studio — Acharya Craft",
  description:
    "Remix existing sculptures or generate custom 3D collectibles with AI, preview PBR materials live, and optionally earn creator royalties.",
};

export default function AiStudioPage() {
  return <AiStudioClient />;
}
