"use client";

import { useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import { getOrCreateActorId, type ConsentState } from "@/lib/telemetry";

interface ConsentBannerProps {
  onConsentSaved: (consent: ConsentState) => void;
}

export function ConsentBanner({ onConsentSaved }: ConsentBannerProps) {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      return window.localStorage.getItem("ac_consent_decided") === "1";
    } catch {
      return false;
    }
  });

  // DPDP Rule 3: Never pre-check consent boxes
  const [behavioralProfiling, setBehavioralProfiling] = useState(false);
  const [personalizedFeeds, setPersonalizedFeeds] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [isMinor, setIsMinor] = useState(false);
  const [saving, setSaving] = useState(false);

  if (dismissed) return null;

  const savePreferences = async (overrides?: {
    behavioralProfiling: boolean;
    personalizedFeeds: boolean;
    marketing: boolean;
    isMinor: boolean;
  }) => {
    setSaving(true);
    const body = {
      actorId: getOrCreateActorId(),
      behavioralProfiling:
        overrides?.behavioralProfiling ?? behavioralProfiling,
      personalizedFeeds: overrides?.personalizedFeeds ?? personalizedFeeds,
      marketing: overrides?.marketing ?? marketing,
      isMinor: overrides?.isMinor ?? isMinor,
      parentalConsentVerified: false,
    };
    try {
      const resp = await fetch("/api/consent", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (resp.ok) {
        const saved = (await resp.json()) as ConsentState;
        onConsentSaved(saved);
      }
      window.localStorage.setItem("ac_consent_decided", "1");
    } catch {
      // Ignore
    } finally {
      setSaving(false);
      setDismissed(true);
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-4 z-40 mx-auto max-w-3xl px-4">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/95 p-5 shadow-2xl backdrop-blur-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <ShieldCheck className="h-4 w-4 text-amber-400" />
            <span>Privacy &amp; Personalization Preferences (DPDP Act)</span>
          </div>
          <button
            type="button"
            onClick={() =>
              void savePreferences({
                behavioralProfiling: false,
                personalizedFeeds: false,
                marketing: false,
                isMinor,
              })
            }
            aria-label="Decline optional tracking"
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 text-xs text-zinc-400">
          Order fulfillment works without optional tracking. Choose whether to
          enable personalized product discovery. Users under 18 are strictly
          protected from behavioral profiling.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
          <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-2">
            <input
              type="checkbox"
              checked={behavioralProfiling}
              disabled={isMinor}
              onChange={(e) => setBehavioralProfiling(e.target.checked)}
              className="accent-amber-500"
            />
            <span className="text-zinc-200">
              Behavioral Profiling (Session History)
            </span>
          </label>

          <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-2">
            <input
              type="checkbox"
              checked={personalizedFeeds}
              disabled={isMinor}
              onChange={(e) => setPersonalizedFeeds(e.target.checked)}
              className="accent-amber-500"
            />
            <span className="text-zinc-200">Personalized Discovery Feeds</span>
          </label>

          <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-2">
            <input
              type="checkbox"
              checked={marketing}
              onChange={(e) => setMarketing(e.target.checked)}
              className="accent-amber-500"
            />
            <span className="text-zinc-200">New Drop &amp; Restock Alerts</span>
          </label>

          <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-2">
            <input
              type="checkbox"
              checked={isMinor}
              onChange={(e) => {
                const checked = e.target.checked;
                setIsMinor(checked);
                if (checked) {
                  setBehavioralProfiling(false);
                  setPersonalizedFeeds(false);
                }
              }}
              className="accent-amber-500"
            />
            <span className="text-zinc-200">I am under 18 years old</span>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void savePreferences({
                behavioralProfiling: false,
                personalizedFeeds: false,
                marketing: false,
                isMinor,
              })
            }
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            Essential Only
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void savePreferences()}
            className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
          >
            Save Preferences
          </button>
        </div>
      </div>
    </div>
  );
}
