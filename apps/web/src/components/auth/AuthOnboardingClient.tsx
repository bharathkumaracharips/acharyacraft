"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, MessageSquare, ShieldCheck } from "lucide-react";
import { apiFetch, updateMySettings } from "@/lib/api-client";
import type { AuthUser } from "@/types/store";

type AuthTab = "login" | "signup";

export function AuthOnboardingClient() {
  const router = useRouter();
  const [authMode, setAuthMode] = useState<AuthTab>("login");
  const [step, setStep] = useState<"mobile" | "otp">("mobile");

  const [fullName, setFullName] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [mobileNumber, setMobileNumber] = useState("");
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const cleanDigits = mobileNumber.replace(/\D/g, "");
  const formattedPhone = `${countryCode}${cleanDigits}`;

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (cleanDigits.length < 10) {
      setErrorMsg(
        "Enter a valid 10-digit mobile number to receive your OTP.",
      );
      return;
    }
    setErrorMsg("");
    setStatusMsg("");
    setSubmitting(true);
    try {
      const resp = await apiFetch<{
        cooldownSeconds?: number;
        expiresInSeconds?: number;
      }>("/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ phone: formattedPhone }),
      });
      setStep("otp");
      setResendCooldown(resp.cooldownSeconds ?? 60);
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to send OTP. Please retry.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const otp = otpDigits.join("");
    if (otp.length !== 6) {
      setErrorMsg("Enter all 6 digits of your OTP.");
      return;
    }
    setErrorMsg("");
    setSubmitting(true);
    try {
      const resp = await apiFetch<{
        access_token?: string;
        accessToken?: string;
        user: AuthUser;
      }>("/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          phone: formattedPhone,
          otp,
        }),
      });
      const token = resp.access_token ?? resp.accessToken ?? "";
      const signedInUser: AuthUser = {
        ...resp.user,
        name:
          authMode === "signup" && fullName.trim()
            ? fullName.trim()
            : resp.user.name,
      };
      try {
        if (token) {
          localStorage.setItem("ac_access_token", token);
        }
        localStorage.setItem("ac_user", JSON.stringify(signedInUser));
      } catch {
        // Ignore storage errors
      }
      if (token && authMode === "signup" && fullName.trim()) {
        await updateMySettings({
          name: fullName.trim(),
          preferredMaterialId: "resin-cast",
          smsUpdates: true,
          emailUpdates: true,
        }).catch(() => {});
      }
      setStatusMsg("Verified — Entering Acharya Craft Studio");
      setTimeout(() => {
        router.push("/");
        router.refresh();
      }, 500);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Invalid or expired OTP.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpChange = (idx: number, rawVal: string) => {
    const val = rawVal.replace(/\D/g, "").slice(0, 1);
    setOtpDigits((prev) => {
      const next = [...prev];
      next[idx] = val;
      return next;
    });
    if (val && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !otpDigits[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden flex flex-col justify-between px-4 sm:px-6 py-6 bg-light-surface text-light-on-surface font-body">
      {/* Ambient Ancient Vishwakarma / Shilpa Shastra Sacred Geometry Backdrop */}
      <div
        className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden"
        aria-hidden="true"
      >
        <svg
          className="w-[460px] h-[460px] sm:w-[760px] sm:h-[760px] text-light-outline-variant opacity-40"
          viewBox="0 0 600 600"
          fill="none"
        >
          <g
            className="animate-mandala-cw"
            style={{ transformBox: "fill-box", transformOrigin: "center" }}
          >
            <circle
              cx="300"
              cy="300"
              r="276"
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray="4 6"
            />
            <circle
              cx="300"
              cy="300"
              r="248"
              stroke="currentColor"
              strokeWidth="0.75"
            />
            <line
              x1="300"
              y1="16"
              x2="300"
              y2="52"
              stroke="currentColor"
              strokeWidth="1"
            />
            <line
              x1="300"
              y1="548"
              x2="300"
              y2="584"
              stroke="currentColor"
              strokeWidth="1"
            />
            <line
              x1="16"
              y1="300"
              x2="52"
              y2="300"
              stroke="currentColor"
              strokeWidth="1"
            />
            <line
              x1="548"
              y1="300"
              x2="584"
              y2="300"
              stroke="currentColor"
              strokeWidth="1"
            />
            <rect
              x="105"
              y="105"
              width="390"
              height="390"
              stroke="currentColor"
              strokeWidth="0.75"
              transform="rotate(45 300 300)"
            />
          </g>

          <g
            className="animate-mandala-ccw"
            style={{ transformBox: "fill-box", transformOrigin: "center" }}
          >
            <circle
              cx="300"
              cy="300"
              r="210"
              stroke="currentColor"
              strokeWidth="0.75"
              strokeDasharray="2 8"
            />
            <polygon
              points="300,96 476,402 124,402"
              stroke="currentColor"
              strokeWidth="0.75"
            />
            <polygon
              points="300,504 124,198 476,198"
              stroke="currentColor"
              strokeWidth="0.75"
            />
          </g>
        </svg>
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-10 max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center font-headline text-xl font-semibold transition-transform duration-150 group-hover:scale-105">
            A
          </span>
          <div className="flex flex-col">
            <span className="font-headline text-base font-semibold text-light-on-surface leading-none">
              Acharya Craft
            </span>
            <span className="font-mono text-[11px] font-bold tracking-wider text-light-on-surface-variant">
              acharyacraft.com
            </span>
          </div>
        </Link>

        <Link
          href="/products"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
        >
          <span className="font-label text-xs font-semibold">
            Continue as Guest
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-light-primary" />
        </Link>
      </header>

      {/* CENTERED ONBOARDING & AUTH CARD */}
      <section className="relative z-10 my-auto py-6 flex items-center justify-center">
        <div className="w-full max-w-md rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant p-6 sm:p-8 flex flex-col gap-6 animate-card-reveal shadow-xl">
          {/* Crest Emblem + Title */}
          <div className="flex flex-col items-center text-center gap-2.5">
            <div className="w-14 h-14 rounded-full bg-light-surface-container-low border border-light-outline-variant flex items-center justify-center animate-crest">
              <svg
                className="w-8 h-8 text-light-primary"
                viewBox="0 0 36 36"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  stroke="currentColor"
                  strokeWidth="1.25"
                  strokeDasharray="2 2.5"
                />
                <polygon
                  points="18,6 28,24 8,24"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <polygon
                  points="18,30 8,12 28,12"
                  stroke="currentColor"
                  strokeWidth="1.1"
                  strokeLinejoin="round"
                  opacity="0.65"
                />
                <circle cx="18" cy="18" r="2.5" fill="currentColor" />
              </svg>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[11px] font-bold tracking-wider text-light-primary">
                SHILPA SHASTRA • EST. BENGALURU
              </span>
              <h1 className="font-headline text-[28px] leading-[34px] font-semibold text-light-on-surface">
                {authMode === "signup"
                  ? "Create Collector Pass"
                  : "Welcome to Acharya Craft"}
              </h1>
              <p className="font-body text-[13px] text-light-on-surface-variant">
                Sign in or create your collector pass for 3D foundry orders.
              </p>
            </div>
          </div>

          {/* Log In / Sign Up Segmented Switcher */}
          <div
            className="grid grid-cols-2 p-1 rounded-full bg-light-surface-container-low border border-light-outline-variant"
            role="tablist"
            aria-label="Authentication Mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authMode === "login"}
              onClick={() => {
                setAuthMode("login");
                setErrorMsg("");
              }}
              className={`py-2 rounded-full font-label text-sm font-semibold transition-colors ${
                authMode === "login"
                  ? "bg-light-primary text-light-on-primary"
                  : "text-light-on-surface hover:bg-light-surface-container"
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === "signup"}
              onClick={() => {
                setAuthMode("signup");
                setErrorMsg("");
              }}
              className={`py-2 rounded-full font-label text-sm font-semibold transition-colors ${
                authMode === "signup"
                  ? "bg-light-primary text-light-on-primary"
                  : "text-light-on-surface hover:bg-light-surface-container"
              }`}
            >
              Sign Up
            </button>
          </div>

          {/* STEP 1: MOBILE ENTRY FORM */}
          {step === "mobile" ? (
            <form
              onSubmit={handleRequestOtp}
              className="flex flex-col gap-4 animate-step-reveal"
            >
              {authMode === "signup" && (
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="full-name-input"
                    className="font-label text-xs font-semibold text-light-on-surface"
                  >
                    Full Name
                  </label>
                  <input
                    id="full-name-input"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3.5 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-[15px] text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="mobile-number-input"
                  className="font-label text-xs font-semibold text-light-on-surface"
                >
                  Mobile Number
                </label>
                <div className="flex items-stretch gap-2">
                  <select
                    aria-label="Country code"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-28 shrink-0 px-3 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[13px] text-light-on-surface focus:outline-none focus:border-light-primary"
                  >
                    <option value="+91">IN +91</option>
                    <option value="+1">US +1</option>
                    <option value="+44">UK +44</option>
                    <option value="+971">AE +971</option>
                    <option value="+65">SG +65</option>
                  </select>
                  <input
                    id="mobile-number-input"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[13px] text-light-on-surface focus:outline-none focus:border-light-primary tabular-nums"
                  />
                </div>
                {errorMsg && (
                  <span className="font-body text-xs text-light-error mt-1">
                    {errorMsg}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold hover:bg-light-primary-container transition-all active:scale-95 disabled:opacity-50"
              >
                <span>
                  {submitting
                    ? "Sending OTP..."
                    : authMode === "signup"
                      ? "Create Account via OTP"
                      : "Send 6-Digit OTP"}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            /* STEP 2: 6-DIGIT OTP VERIFICATION */
            <form
              onSubmit={handleVerifyOtp}
              className="flex flex-col gap-4 animate-step-reveal"
            >
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant">
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare
                    className="h-4 w-4 text-light-primary shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[11px] font-bold text-light-on-surface truncate">
                    OTP sent to {countryCode} {cleanDigits}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStep("mobile");
                    setErrorMsg("");
                  }}
                  className="font-label text-xs font-semibold text-light-primary hover:underline shrink-0"
                >
                  Edit
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-label text-xs font-semibold text-light-on-surface">
                  Enter 6-Digit OTP
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      aria-label={`OTP digit ${idx + 1}`}
                      className="h-11 text-center rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-base font-bold text-light-on-surface focus:outline-none focus:border-light-primary tabular-nums"
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                    Valid 5 min
                  </span>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || submitting}
                    onClick={() => void handleRequestOtp()}
                    className="font-label text-xs font-semibold text-light-primary hover:underline disabled:opacity-50"
                  >
                    {resendCooldown > 0
                      ? `Resend OTP (${resendCooldown}s)`
                      : "Resend OTP"}
                  </button>
                </div>
                {errorMsg && (
                  <span className="font-body text-xs text-light-error">
                    {errorMsg}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold hover:bg-light-primary-container transition-all active:scale-95 disabled:opacity-50"
              >
                <span>{submitting ? "Verifying..." : "Verify & Continue"}</span>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          )}

          {/* Divider */}
          <div className="flex items-center gap-4">
            <div className="flex-1 h-px bg-light-outline-variant" />
            <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
              OR CONTINUE WITH
            </span>
            <div className="flex-1 h-px bg-light-outline-variant" />
          </div>

          {/* Social Logins */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() =>
                setStatusMsg("Google OAuth coming soon — use +91 Mobile OTP")
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-all active:scale-95"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span className="font-label text-sm font-semibold">Google</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setStatusMsg("Apple Sign-In coming soon — use +91 Mobile OTP")
              }
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-all active:scale-95"
            >
              <svg
                className="w-4 h-4 shrink-0 fill-current"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
              </svg>
              <span className="font-label text-sm font-semibold">Apple</span>
            </button>
          </div>

          {/* Status Toast / Compliance */}
          <div className="pt-2 border-t border-light-outline-variant text-center flex flex-col gap-1">
            <span className="font-body text-[13px] text-light-on-surface-variant">
              DPDP Act Compliant • OTP &amp; order updates only
            </span>
            {statusMsg && (
              <span className="font-mono text-[11px] font-bold text-success">
                {statusMsg}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Subtle Bottom Craft Line */}
      <footer className="relative z-10 text-center">
        <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
          ACHARYA CRAFT • MASTER CRAFTSMANSHIP MEETS PRECISION 3D
        </span>
      </footer>
    </main>
  );
}
