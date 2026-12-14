# AGENTS.md — Acharya Craft

Workspace guidelines for AI agents and developers working in `/Users/psbharathkumarachari/cadproject`.

## 1. Project Overview
**Acharya Craft** (`acharyacraft.com`) is a self-branded Indian e-commerce platform for 3D-printed and cast collectibles (Idols & Sacred, Home Decor, Anime & Manga, Movie & Pop Culture) with live interactive Three.js PBR material previews (`Resin Cast` [Default], `8K Resin Print`, `Sterling Silver 925`, `Cast Iron`) and INR (`₹`) pricing.

## 2. Monorepo Structure
- `apps/api/` — Rust backend (`axum`, `tokio`, `sqlx` + SQLite, `redis`, `phonenumber`, `jsonwebtoken`).
  - `src/api/` — HTTP handlers, JWT `AuthenticatedUser` extractor (`middleware/mod.rs`), router (`routes.rs`), dev DB inspector (`dev_db.rs`).
  - `src/application/` — Business services (`auth_service.rs`, `AppState`).
  - `src/domain/` — Pure domain models (`models.rs`) and repository ports (`repositories.rs`).
  - `src/infrastructure/` — Concrete adapters (`db/` SQLite WAL repositories, `sms/` Mock/Fast2SMS/MSG91 providers).
  - `migrations/` — Ordered SQLite migrations (`0001`–`0004`).
- `apps/web/` — Next.js 16 (App Router, TypeScript, Tailwind CSS v4, Three.js).
  - `src/features/storefront/` — Main e-commerce feed (`StorefrontClient.tsx`).
  - `src/components/studio/` — Three.js PBR viewport (`CollectibleViewport3D.tsx`), `MaterialSelector.tsx`, `Product3DStudioModal.tsx`, `CartDrawer.tsx`.
  - `src/components/checkout/` — Amazon-style step-by-step checkout (`CheckoutModal.tsx`).
  - `src/app/admin/db/` — Read-only SQLite web inspector (`/admin/db`).
- `docs/` — Architecture, DBMS schema (`database-schema.md`), and implementation plan (`implementation-plan.md`).

## 3. Non-Negotiable Engineering Rules
1. **Zero Hardcoding**: Never hardcode secrets, OTPs, demo users, or environment URLs. All secrets and thresholds live in `.env` (documented in `.env.example`) and are loaded via `AppConfig::from_env()`.
2. **No Docker Locally**: Local development uses native **SQLite** (WAL mode) and native **Redis** (`brew services start redis`).
3. **OTP & Auth Security**:
   - Enforce Indian (`+91`) E.164 normalization via `phonenumber`.
   - Enforce Redis IP rate limits, resend cooldown, daily phone cap, brute-force attempt lockout (`subtle::ConstantTimeEq`), and burn-on-use pipelines.
   - Never log secrets or JWTs; `MockSmsProvider` is for dev (`SMS_PROVIDER=mock`) only.
4. **Server-Side Pricing Authority**: Order totals, material multipliers, scale multipliers, and shipping fees must always be computed server-side in `SqliteOrderRepository`.
5. **Next.js Hydration & Proxy**:
   - Use `next.config.ts` rewrites (`/api/*`, `/auth/*` → `NEXT_PUBLIC_API_URL`) for same-origin browser calls.
   - Gate `localStorage`-backed UI state behind `useSyncExternalStore` (`isHydrated`) to prevent SSR hydration mismatches.
   - Never use `setState` synchronously inside `useEffect` (breaks `react-hooks/set-state-in-effect`).

## 4. Verification Commands
Always run before finishing a task:
- **Backend**: `cargo fmt --all && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace`
- **Frontend**: `cd apps/web && npm run lint && npm run build`
