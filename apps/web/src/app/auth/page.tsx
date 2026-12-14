import type { Metadata } from "next";
import { AuthOnboardingClient } from "@/components/auth/AuthOnboardingClient";

export const metadata: Metadata = {
  title: "Sign In or Join — Acharya Craft",
  description:
    "Sign in or create your Acharya Craft collector pass via mobile OTP for 3D foundry orders and live tracking.",
};

export default function AuthPage() {
  return <AuthOnboardingClient />;
}
