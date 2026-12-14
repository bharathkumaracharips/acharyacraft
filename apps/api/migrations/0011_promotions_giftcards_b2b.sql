PRAGMA foreign_keys = ON;

-- 1. Promotions & Coupon Codes
CREATE TABLE IF NOT EXISTS promotions (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'fixed_inr')),
    discount_value INTEGER NOT NULL CHECK (discount_value > 0),
    min_order_inr INTEGER NOT NULL DEFAULT 0 CHECK (min_order_inr >= 0),
    max_discount_inr INTEGER,
    usage_limit INTEGER,
    used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    expires_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Gift Cards
CREATE TABLE IF NOT EXISTS gift_cards (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    initial_balance_inr INTEGER NOT NULL CHECK (initial_balance_inr > 0),
    remaining_balance_inr INTEGER NOT NULL CHECK (remaining_balance_inr >= 0),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    expires_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Extend orders with promo/gift-card discount & B2B GSTIN fields
ALTER TABLE orders ADD COLUMN promo_code TEXT;
ALTER TABLE orders ADD COLUMN discount_inr INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN b2b_gstin TEXT;
ALTER TABLE orders ADD COLUMN b2b_company_name TEXT;

-- Seed initial launch promotions & sample gift card
INSERT OR IGNORE INTO promotions (
    id, code, title, discount_type, discount_value, min_order_inr, max_discount_inr
) VALUES
(
    'promo-welcome10', 'WELCOME10', 'Welcome Collector — 10% Off First Order',
    'percent', 10, 999, 1000
),
(
    'promo-festive250', 'FESTIVE250', 'Festive Flat ₹250 Off Above ₹1,499',
    'fixed_inr', 250, 1499, 250
),
(
    'promo-b2b15', 'B2B15', 'B2B Studio & Corporate Gifting — 15% Off',
    'percent', 15, 4999, 5000
);

INSERT OR IGNORE INTO gift_cards (
    id, code, initial_balance_inr, remaining_balance_inr
) VALUES
(
    'gc-launch-500', 'AC-GIFT-500', 500, 500
);
