PRAGMA foreign_keys = ON;

-- 1. Materials (Resin Cast default, 8K Resin Print, Sterling Silver 925, Cast Iron)
CREATE TABLE IF NOT EXISTS materials (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    short_name TEXT NOT NULL,
    badge TEXT,
    is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
    tagline TEXT NOT NULL,
    description TEXT NOT NULL,
    process TEXT NOT NULL,
    price_multiplier REAL NOT NULL CHECK (price_multiplier > 0),
    weight_multiplier REAL NOT NULL CHECK (weight_multiplier > 0),
    lead_time_label TEXT NOT NULL,
    swatch_hex TEXT NOT NULL,
    swatch_accent_hex TEXT NOT NULL,
    pbr_color TEXT NOT NULL,
    pbr_metalness REAL NOT NULL CHECK (pbr_metalness >= 0 AND pbr_metalness <= 1),
    pbr_roughness REAL NOT NULL CHECK (pbr_roughness >= 0 AND pbr_roughness <= 1),
    pbr_clearcoat REAL NOT NULL CHECK (pbr_clearcoat >= 0 AND pbr_clearcoat <= 1),
    pbr_clearcoat_roughness REAL NOT NULL CHECK (pbr_clearcoat_roughness >= 0 AND pbr_clearcoat_roughness <= 1),
    pbr_env_map_intensity REAL NOT NULL CHECK (pbr_env_map_intensity >= 0),
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
);

-- Enforce at most one default material
CREATE UNIQUE INDEX IF NOT EXISTS idx_materials_single_default
    ON materials (is_default)
    WHERE is_default = 1;

-- 2. Scale / Size Options
CREATE TABLE IF NOT EXISTS scale_options (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    ratio_label TEXT NOT NULL,
    price_multiplier REAL NOT NULL CHECK (price_multiplier > 0),
    dimension_multiplier REAL NOT NULL CHECK (dimension_multiplier > 0),
    weight_multiplier REAL NOT NULL CHECK (weight_multiplier > 0),
    sort_order INTEGER NOT NULL DEFAULT 0
);

-- 3. Categories & Collections
CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS collections (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

-- 4. Collectible Products
CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    sku TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    description TEXT NOT NULL,
    category_id TEXT NOT NULL REFERENCES categories(id) ON UPDATE CASCADE,
    collection_id TEXT NOT NULL REFERENCES collections(id) ON UPDATE CASCADE,
    edition_label TEXT NOT NULL,
    is_popular INTEGER NOT NULL DEFAULT 0 CHECK (is_popular IN (0, 1)),
    is_trending INTEGER NOT NULL DEFAULT 0 CHECK (is_trending IN (0, 1)),
    popularity_rank INTEGER NOT NULL DEFAULT 100,
    rating REAL NOT NULL DEFAULT 5.0 CHECK (rating >= 0 AND rating <= 5),
    review_count INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0),
    base_price_inr INTEGER NOT NULL CHECK (base_price_inr > 0),
    base_weight_grams INTEGER NOT NULL CHECK (base_weight_grams > 0),
    width_mm INTEGER NOT NULL CHECK (width_mm > 0),
    depth_mm INTEGER NOT NULL CHECK (depth_mm > 0),
    height_mm INTEGER NOT NULL CHECK (height_mm > 0),
    model_type TEXT NOT NULL,
    model_asset_url TEXT,
    default_material_id TEXT NOT NULL DEFAULT 'resin-cast' REFERENCES materials(id),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_products_popular
    ON products (is_popular, popularity_rank)
    WHERE is_active = 1;

CREATE INDEX IF NOT EXISTS idx_products_category
    ON products (category_id)
    WHERE is_active = 1;

CREATE INDEX IF NOT EXISTS idx_products_collection
    ON products (collection_id)
    WHERE is_active = 1;

-- 5. Product Search Tags
CREATE TABLE IF NOT EXISTS product_tags (
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    tag TEXT NOT NULL,
    PRIMARY KEY (product_id, tag)
);

CREATE INDEX IF NOT EXISTS idx_product_tags_tag ON product_tags (tag);

-- 6. Optional Per-Product Material Overrides
CREATE TABLE IF NOT EXISTS product_material_overrides (
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    material_id TEXT NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1)),
    custom_price_inr INTEGER CHECK (custom_price_inr IS NULL OR custom_price_inr > 0),
    PRIMARY KEY (product_id, material_id)
);

-- 7. Customers
CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 8. Orders & Order Items (with price/material snapshots)
CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    order_number TEXT NOT NULL UNIQUE,
    customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    shipping_address_line1 TEXT NOT NULL,
    shipping_city TEXT NOT NULL,
    shipping_state TEXT NOT NULL,
    shipping_pincode TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'confirmed', 'casting', 'finishing', 'shipped', 'delivered', 'cancelled')
    ),
    subtotal_inr INTEGER NOT NULL CHECK (subtotal_inr >= 0),
    shipping_inr INTEGER NOT NULL DEFAULT 0 CHECK (shipping_inr >= 0),
    total_inr INTEGER NOT NULL CHECK (total_inr >= 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer_email ON orders (customer_email);

CREATE TABLE IF NOT EXISTS order_items (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id),
    material_id TEXT NOT NULL REFERENCES materials(id),
    scale_id TEXT NOT NULL REFERENCES scale_options(id),
    product_name_snapshot TEXT NOT NULL,
    material_name_snapshot TEXT NOT NULL,
    scale_label_snapshot TEXT NOT NULL,
    unit_price_inr INTEGER NOT NULL CHECK (unit_price_inr > 0),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    line_total_inr INTEGER NOT NULL CHECK (line_total_inr > 0)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id);

-- Auto-update timestamps
CREATE TRIGGER IF NOT EXISTS trg_products_updated_at
AFTER UPDATE ON products
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE products SET updated_at = datetime('now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_orders_updated_at
AFTER UPDATE ON orders
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE orders SET updated_at = datetime('now') WHERE id = NEW.id;
END;
