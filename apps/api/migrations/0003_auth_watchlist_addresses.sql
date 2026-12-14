PRAGMA foreign_keys = ON;

-- 1. Social / Mobile Auth Identities linked to customers
CREATE TABLE IF NOT EXISTS auth_identities (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    provider TEXT NOT NULL CHECK (provider IN ('mobile_otp', 'google', 'apple')),
    provider_subject TEXT NOT NULL, -- e.g. "+919876543210" or OAuth sub
    verified_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (provider, provider_subject)
);

CREATE INDEX IF NOT EXISTS idx_auth_identities_customer ON auth_identities (customer_id);

-- 2. Mobile OTP Verification Challenges
CREATE TABLE IF NOT EXISTS otp_challenges (
    id TEXT PRIMARY KEY,
    mobile_number TEXT NOT NULL,
    otp_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    consumed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_otp_mobile_active ON otp_challenges (mobile_number, expires_at);

-- 3. Saved Customer Delivery Addresses (India)
CREATE TABLE IF NOT EXISTS customer_addresses (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    label TEXT NOT NULL DEFAULT 'Home' CHECK (label IN ('Home', 'Work', 'Other')),
    full_name TEXT NOT NULL,
    mobile_number TEXT NOT NULL,
    pincode TEXT NOT NULL,
    address_line1 TEXT NOT NULL,
    address_line2 TEXT,
    landmark TEXT,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer ON customer_addresses (customer_id);

-- 4. Watchlist / Wishlist (synced on login; guest watchlist lives in browser storage)
CREATE TABLE IF NOT EXISTS watchlist_items (
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    preferred_material_id TEXT NOT NULL DEFAULT 'resin-cast' REFERENCES materials(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (customer_id, product_id)
);
