# DBMS Schema (SQLite)

The database is designed for **SQLite** (via `sqlx` in `apps/api`) with zero Docker/daemon overhead for local development and `:memory:` isolation for `cargo test`, while keeping standard SQL types and foreign-key constraints for a clean future migration to PostgreSQL.

## Entity Relationship Diagram

```mermaid
erDiagram
    CATEGORIES ||--o{ PRODUCTS : classifies
    COLLECTIONS ||--o{ PRODUCTS : groups
    MATERIALS ||--o{ PRODUCTS : default_material
    PRODUCTS ||--o{ PRODUCT_TAGS : tagged_with
    PRODUCTS ||--o{ PRODUCT_MATERIAL_OVERRIDES : customizes
    MATERIALS ||--o{ PRODUCT_MATERIAL_OVERRIDES : available_for
    CUSTOMERS ||--o{ ORDERS : places
    CUSTOMERS ||--o| CUSTOMER_SETTINGS : configures
    CUSTOMERS ||--o{ CUSTOMER_ADDRESSES : saves
    CUSTOMERS ||--o{ WATCHLIST_ITEMS : saves
    CUSTOMERS ||--o{ AUTH_IDENTITIES : authenticates_via
    ORDERS ||--|{ ORDER_ITEMS : contains
    ORDERS ||--o{ PAYMENTS : paid_via
    ORDERS ||--|{ ORDER_STATUS_HISTORY : tracks
    PRODUCTS ||--o{ ORDER_ITEMS : references
    MATERIALS ||--o{ ORDER_ITEMS : cast_in
    SCALE_OPTIONS ||--o{ ORDER_ITEMS : sized_as
```

## Tables Summary

| Table | Purpose | Key Design Notes |
|---|---|---|
| `materials` | Material catalog (`resin-cast`, `resin-print`, `sterling-silver`, `cast-iron`) | Partial unique index guarantees only one default (`resin-cast`). Stores PBR parameters for the Three.js previewer. |
| `scale_options` | Size tiers (`standard`, `collector`) | Price, dimension, and weight multipliers. |
| `categories` | Top-level storefront categories | `Idols & Sacred`, `Home Decor`, `Anime & Manga`, `Movie & Pop Culture`. |
| `collections` | Curated groupings | `Trending in India`, `Sacred & Temple Art`, `Anime & Otaku`, etc. |
| `products` | Collectible catalog | Base price in whole INR (`base_price_inr`), popularity ranking (`is_popular`, `popularity_rank`), 3D `model_type`. |
| `product_tags` | Searchable keywords | Supports fast search across regional & pop-culture terms (`ganpati`, `adiyogi`, `anime`, `cowl`). |
| `product_material_overrides` | Per-product material overrides | Allows disabling a material or setting a fixed custom INR price per product. |
| `customers` | Customer records | Linked to verified mobile/social identities. |
| `auth_identities` | Auth providers (`mobile_otp`, `google`, `apple`) | Unique `(provider, provider_subject)` index. |
| `customer_settings` | User preferences | Stores `preferred_material_id`, `sms_updates`, `email_updates`. |
| `customer_addresses` | Saved Indian delivery addresses | Stores `pincode`, `state`, `label` (`Home` / `Work` / `Other`). |
| `watchlist_items` | Saved wishlist items | Composite PK `(customer_id, product_id)`. |
| `orders` | Order header & Indian shipping | Tracks foundry status (`pending` -> `confirmed` -> `casting` -> `finishing` -> `shipped` -> `delivered`). |
| `order_items` | Immutable line items | Snapshots product name, material name, scale, and `unit_price_inr` at purchase time. |
| `payments` | Payment transactions | Decoupled from `orders` for UPI/Card/NetBanking/COD status & gateway refs. |
| `order_status_history` | Tracking audit trail | Powers the live foundry tracking stepper in Profile -> Orders. |

## Price & Weight Formula

$$\text{Configured Price (INR)} = \text{round}(\text{base\_price\_inr} \times \text{material.price\_multiplier} \times \text{scale.price\_multiplier})$$

## Migration Files
- [0001_init_schema.sql](file:///Users/psbharathkumarachari/cadproject/apps/api/migrations/0001_init_schema.sql) — Core catalog, materials, customers, and orders
- [0002_seed_catalog.sql](file:///Users/psbharathkumarachari/cadproject/apps/api/migrations/0002_seed_catalog.sql) — Seeded Indian collectibles, materials, and tags
- [0003_auth_watchlist_addresses.sql](file:///Users/psbharathkumarachari/cadproject/apps/api/migrations/0003_auth_watchlist_addresses.sql) — Mobile OTP / social auth identities, saved addresses, and synced watchlist
- [0004_industrial_payments_settings_tracking.sql](file:///Users/psbharathkumarachari/cadproject/apps/api/migrations/0004_industrial_payments_settings_tracking.sql) — Customer settings, payment transactions, and order tracking history
