PRAGMA foreign_keys = ON;

-- 1. Enrich products with inventory, unit margin, velocity, and India Rule 7 disclosures
ALTER TABLE products ADD COLUMN unit_margin_inr INTEGER NOT NULL DEFAULT 450;
ALTER TABLE products ADD COLUMN stock_count INTEGER NOT NULL DEFAULT 25;
ALTER TABLE products ADD COLUMN abc_velocity TEXT NOT NULL DEFAULT 'A' CHECK (abc_velocity IN ('A', 'B', 'C'));
ALTER TABLE products ADD COLUMN return_rate_pct REAL NOT NULL DEFAULT 1.5;
ALTER TABLE products ADD COLUMN hsn_code TEXT NOT NULL DEFAULT '97039090';
ALTER TABLE products ADD COLUMN country_of_origin TEXT NOT NULL DEFAULT 'India';
ALTER TABLE products ADD COLUMN warranty_terms TEXT NOT NULL DEFAULT '6-month studio craftsmanship & breakage replacement warranty';
ALTER TABLE products ADD COLUMN return_policy_terms TEXT NOT NULL DEFAULT '7-day replacement for transit damage or manufacturing defects';

-- 2. Immutable 30-Day Prior-Price Ledger (India E-Commerce Rule 4(13), effective Jan 1, 2027)
CREATE TABLE IF NOT EXISTS sku_price_history (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    material_id TEXT NOT NULL REFERENCES materials(id),
    scale_id TEXT NOT NULL REFERENCES scale_options(id),
    price_inr INTEGER NOT NULL CHECK (price_inr > 0),
    recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sku_price_history_lookup
    ON sku_price_history (product_id, material_id, scale_id, recorded_at DESC);

-- Seed initial baseline prior-price entries for all 8 products in default Resin Cast
INSERT OR IGNORE INTO sku_price_history (id, product_id, material_id, scale_id, price_inr)
SELECT id || '-resin-cast-std-init', id, 'resin-cast', 'standard', base_price_inr
FROM products;

-- 3. Pincode Serviceability & COD Eligibility
CREATE TABLE IF NOT EXISTS serviceable_pincodes (
    pincode TEXT PRIMARY KEY,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    cod_eligible INTEGER NOT NULL DEFAULT 1 CHECK (cod_eligible IN (0, 1)),
    estimated_days INTEGER NOT NULL DEFAULT 4
);

INSERT OR IGNORE INTO serviceable_pincodes (pincode, city, state, cod_eligible, estimated_days) VALUES
('560001', 'Bengaluru', 'Karnataka', 1, 3),
('400001', 'Mumbai', 'Maharashtra', 1, 3),
('110001', 'New Delhi', 'Delhi', 1, 4),
('500001', 'Hyderabad', 'Telangana', 1, 3),
('600001', 'Chennai', 'Tamil Nadu', 1, 4),
('411001', 'Pune', 'Maharashtra', 1, 3),
('700001', 'Kolkata', 'West Bengal', 1, 5),
('302001', 'Jaipur', 'Rajasthan', 1, 4);

-- 4. SQLite FTS5 Virtual Table for BM25 Hybrid Search
CREATE VIRTUAL TABLE IF NOT EXISTS products_fts USING fts5(
    product_id UNINDEXED,
    name,
    subtitle,
    description,
    category_name,
    collection_name,
    tags_text,
    tokenize = 'unicode61'
);

INSERT INTO products_fts (product_id, name, subtitle, description, category_name, collection_name, tags_text)
SELECT
    p.id,
    p.name,
    p.subtitle,
    p.description,
    c.name,
    col.name,
    COALESCE((SELECT GROUP_CONCAT(pt.tag, ' ') FROM product_tags pt WHERE pt.product_id = p.id), '')
FROM products p
JOIN categories c ON c.id = p.category_id
JOIN collections col ON col.id = p.collection_id
WHERE NOT EXISTS (SELECT 1 FROM products_fts f WHERE f.product_id = p.id);
