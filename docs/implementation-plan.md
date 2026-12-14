# Acharya Craft — Personalization, Search, Discovery & Compliance Implementation Plan

This plan adapts the **Single-Seller E-Commerce Personalization, Search & Discovery Blueprint** directly onto our existing monorepo (`apps/api` Rust/Axum/SQLite/Redis + `apps/web` Next.js 16/Three.js), preserving zero hardcoding and no local Docker.

---

## 0. Current Baseline vs. Blueprint Mapping

| Capability | Current State in Repo | Target Blueprint State |
|---|---|---|
| **Storefront & 3D** | `apps/web` (Storefront, 3D PBR Material Studio, `.glb`/Draco loader, Watchlist, Bag, Profile, Checkout) | Add PDP (`/products/[slug]`), viewport impression tracker, consent banner, preference quiz, and dynamic shelves |
| **Backend & DB** | `apps/api` (Axum, SQLite WAL `0001`–`0004`, Redis OTP auth, `CatalogRepository`, `CustomerRepository`, `OrderRepository`) | Add Compliance & Ledger tables (`0005`–`0006`), Consent-Gated Event Collector, Hybrid Search, Affinity Scorer, Circuit Breaker |
| **Scale Path** | Native SQLite WAL + Native Redis | PostgreSQL 16 + `pgvector` (HNSW, 0.90–0.93 recall) + optional FastAPI/LightGBM ML microservice when >50K impressions |

---

## Phase 1: Catalog Enrichment, India Compliance & Consent-Gated Telemetry (Pre-Payment)

### 1.1 Catalog Margin, Stock & 30-Day Prior-Price Ledger (`0005_catalog_margin_compliance.sql`)
- **Extend `products` table**:
  - Business & Inventory: `unit_margin_inr`, `stock_count`, `abc_velocity` (`A` | `B` | `C`), `return_rate_pct`.
  - Rule 7 Disclosures: `hsn_code`, `country_of_origin`, `importer_details`, `warranty_terms`, `return_policy_terms`.
- **Immutable 30-Day Prior-Price Ledger (`sku_price_history`)**:
  - Append-only daily `(product_id, material_id, scale_id, price_inr, recorded_date)` ledger (Rule 4(13), effective Jan 1, 2027).
  - Query `MIN(price_inr)` over the prior 30 days whenever displaying any discount/strike-through price.
- **Pincode Serviceability (`serviceable_pincodes`)**:
  - `pincode`, `city`, `state`, `cod_eligible`, `estimated_days` for real-time delivery & COD filtering.

### 1.2 India DPDP & Dark-Pattern Compliance (`0006_consent_and_grievance.sql`)
- **Purpose-Specific Consent (`user_consents`)**:
  - Versioned `consent_flags` (`behavioral_profiling`, `personalized_feeds`, `marketing`) + `is_minor` boolean, stored per `customer_id` or `anonymous_id`.
  - Separate, itemized, affirmative toggles (never pre-checked; equally easy to withdraw).
- **Under-18 Kill-Switch (DPDP Sec 9 & Rule 10)**:
  - If `is_minor = true` or `behavioral_profiling = false`, the event collector drops behavioral writes and the discovery API serves non-personalized trending products.
- **Complaint & Grievance Redressal (`grievance_tickets`)**:
  - Ticket number generation (`AC-GRV-XXXX`), 48-hour acknowledgement SLA, 1-month redressal SLA (Rule 7).
- **No Dark Patterns (Rule 4(15))**:
  - Enforce zero fake scarcity badges, zero auto-added cart upsells, and single itemized total before payment.

### 1.3 Consent-Gated Event Collector (`POST /api/events`)
- **Strict JSON Schema Validation** in `apps/api` (malformed payloads routed to `dead_letter_events` table):
  - Global context on every event: `user_id` / `anonymous_id`, `session_id`, `consent_flags`, `is_minor`, `device_type`, `geo_city`, `utm_source`, `utc_timestamp`, `request_id`.
  - **6 Pre-Payment Events**:
    1. `product_list_view` (card >=50% in viewport for >=500 ms; logs `list_id`, `surface`, `request_id`, `items[{sku, rank_pos, score, source_channel}]` for negative labels & position debiasing)
    2. `product_list_click` (`request_id`, `sku`, `rank_pos`, `list_id`)
    3. `site_search` (`raw_query`, `normalized_query`, `is_autosuggest`, `result_count`, `filters_applied`)
    4. `product_view` (`sku`, `category_path`, `attributes`, `price`, `mrp`, `in_stock`, `referrer_request_id`)
    5. `page_ping` (10–15s heartbeat: `page_url`, `active_dwell_ms`, `max_scroll_depth_pct`)
    6. `cart_action` (`action_type`, `sku`, `variant_size`, `quantity`, `cart_total_value`)
  - **Post-Payment Hook**: `transaction` (`order_id`, `items[{sku, qty, net_price, unit_margin}]`, `payment_mode`, `pincode`).
- **Dual Storage**:
  - Persist raw validated events to SQLite `behavioral_events` (future Postgres).
  - Push latest 30 actions per actor into Redis sorted set (`sess:events:{actor_id}`, 30-min TTL) for <15–30s session freshness.

**Phase 1 Exit Gate**: 100% event schema validation; >98% `request_id` impression-to-click join accuracy; verified zero behavioral writes when `consent` is declined or `is_minor = true`.

---

## Phase 2: Hybrid Search, Autocomplete & Day-1 Personalization (Ready Before Payments)

### 2.1 Prefix Autocomplete & Hinglish/Typo Dictionary
- **Prefix Trie in Redis**: Seeded from product titles, categories, collections, material names, and top converting queries, with edit-distance typo tolerance.
- **Hinglish & Synonym Map**: Curated Indian catalog synonyms (`ganpati` -> `ganesha`, `murti` -> `idol`, `mahadev` -> `shiva`, `ghar sajawat` -> `home decor`, `sasta` -> low-price intent) alongside multilingual text embeddings.

### 2.2 Hybrid Retrieval (BM25 + Dense Vector + RRF `k = 60`)
- Run keyword BM25 (SQLite FTS5 now / Postgres `tsvector` at scale) in parallel with 768d dense vector similarity (`pgvector` HNSW at 0.90–0.93 recall when migrated to Postgres).
- Merge candidate lists using Reciprocal Rank Fusion:
  $$\text{Score}_{\text{RRF}}(d) = \sum_{r \in \{\text{BM25}, \text{Vector}\}} \frac{1}{60 + \text{rank}_r(d)}$$
- Generate unique `request_id` per search/recommendation response and echo it in `product_list_view` / `product_list_click` to prevent training-serving skew.

### 2.3 Dual-Horizon Affinity & Cold-Start
- **Time-Decayed Affinity** (weights: `impression=0`, `click=1`, `deep_view>15s=2`, `wishlist=3`, `cart=5`, `purchase=10`):
  - **Fast $\lambda$** (30–60 min half-life, computed from Redis session events) for instant in-session shelf re-ranking.
  - **Slow $\lambda$** (30–90 day half-life, nightly batch job in SQLite/Postgres) for stable category, material, and price-band affinity.
- **New-User Cold-Start**:
  - Context priors (`geo_city`, `device_type`, `utm_source`) + optional 2–3 question preference picker (category interest, preferred material, budget band) + 1–3 click session boost.

### 2.4 Storefront Surfaces, Stock Guardrails & Circuit Breaker
- **Homepage Shelves**: Personalized Picks, Recently Viewed, New Arrivals, Trending Bestsellers.
- **PDP (`/products/[slug]`)**: Three.js 3D Material Studio, Rule 7 disclosures, 30-day lowest price badge (when discounted), and embedding-based "Similar Products".
- **Guardrails & 120 ms Circuit Breaker**:
  - Drop out-of-stock variants and unserviceable pincodes post-retrieval.
  - Subcategory diversity cap (max 3 items from same subcategory per 8-slot viewport) + ~10% discovery exploration slots.
  - 5–15 min Redis response cache + fallback circuit breaker serving cached category bestsellers if API exceeds **120 ms** (target **<200 ms p99**).

**Phase 2 Exit Gate**: Search & homepage p99 <150 ms at 2x launch load; zero-result rate <10% across 250 test queries (including typos & Hinglish).

---

## Phase 3: Payments, Logistics, Collaborative Filtering & Profit ML Ranker (Post-Payment)

### 3.1 Indian Payments & Logistics
- **Razorpay / Cashfree**: `POST /api/payments/order` + HMAC-SHA256 webhook verification (`POST /api/payments/webhook`) updating `payments.status` and emitting `transaction` events. Disable COD on high-value `Sterling Silver 925` custom casts.
- **Shiprocket / Delhivery**: Pincode serviceability check, AWB tracking sync into `order_status_history`, and GST tax invoice generation.

### 3.2 Item-to-Item CF, LightGBM & Profit Re-Ranking
- **Nightly Co-View / Co-Purchase Matrices**: Power `"Customers Also Viewed"` and `"Frequently Bought Together"` bundles in PDP & CartDrawer.
- **LightGBM Ranker + Utility Score** (once 50K+ logged impressions & steady orders accumulate):
  $$\text{Score}(u, i) = w_1 \cdot pCTR(u, i) + w_2 \cdot \left(pCTR(u, i) \times pCVR(u, i) \times \text{NetMargin}(i)\right) + w_3 \cdot \text{InvHealth}(i) - w_4 \cdot \text{ReturnRisk}(i)$$
  - `InvHealth(i)` bounded to ±10–15% so relevance remains primary while gently clearing slow-moving inventory.

### 3.3 Post-Purchase Retention & Experimentation
- **72-Hour Post-Order Sequence**: (1) pre-dispatch add-on, (2) material care guide (Resin Cast / Silver 925 / Cast Iron patina care) to cut returns, (3) complementary accessory offer on delivery.
- **A/B Experimentation (GrowthBook)**: Evaluate offline (`Recall@20`, `NDCG@10`, `MRR`, `IPS-NDCG@10`) and online (`CTR`, `CVR`, `AOV`, net contribution margin/session, return rate).

---

## Pre-Payment Sign-Off Checklist
- [ ] `products` enforces structured attributes, `unit_margin_inr`, `stock_count`, Rule 7 disclosures, and immutable `sku_price_history` (30-day ledger).
- [ ] All 6 pre-payment events are schema-validated with end-to-end `request_id` propagation and DPDP `consent_flags` / `is_minor` gates.
- [ ] Hybrid BM25 + vector search (RRF, $k = 60$) and prefix autocomplete run <150 ms p99 with Hinglish & typo tolerance.
- [ ] Real-time stock/pincode filtering, subcategory diversity caps, Redis session caching, and the 120 ms bestseller circuit breaker are load-tested.
- [ ] Experimentation & `transaction` event hooks are wired so orders immediately feed analytics once payments launch.
