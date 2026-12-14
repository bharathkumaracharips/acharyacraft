PRAGMA foreign_keys = ON;

-- 1. Store CAD / STL 3D mesh binaries directly inside SQLite
CREATE TABLE IF NOT EXISTS cad_assets (
    product_id TEXT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    cad_format TEXT NOT NULL DEFAULT 'stl' CHECK (cad_format IN ('stl', 'glb', 'gltf', 'obj')),
    mime_type TEXT NOT NULL DEFAULT 'model/stl',
    file_size_bytes INTEGER NOT NULL DEFAULT 0,
    stl_blob BLOB NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

ALTER TABLE products ADD COLUMN cad_format TEXT NOT NULL DEFAULT 'procedural';

-- 2. Seed Shri Krishna Muralidhara product (backed by shrikrishna.stl in cad_assets)
INSERT OR IGNORE INTO products (
    id,
    slug,
    sku,
    name,
    subtitle,
    description,
    category_id,
    collection_id,
    edition_label,
    is_popular,
    is_trending,
    popularity_rank,
    rating,
    review_count,
    base_price_inr,
    base_weight_grams,
    width_mm,
    depth_mm,
    height_mm,
    model_type,
    model_asset_url,
    image_url,
    cad_format,
    default_material_id,
    unit_margin_inr,
    stock_count,
    abc_velocity,
    return_rate_pct
) VALUES (
    'shri-krishna-muralidhara',
    'shri-krishna-muralidhara',
    'AC-IND-09',
    'Shri Krishna Muralidhara',
    'Flute-playing Krishna on carved lotus plinth',
    'Finely sculpted Shri Krishna Muralidhara playing the bansuri flute on a traditional lotus pedestal. Backed by the high-resolution Shri Krishna CAD mesh and cast to order in Resin Cast, 8K Resin Print, Sterling Silver 925, or Cast Iron.',
    'idols-sacred',
    'sacred-temple-art',
    'Temple Heritage Edition',
    1,
    1,
    2,
    4.9,
    194,
    2199,
    340,
    96,
    92,
    158,
    'krishna-idol',
    '/api/products/shri-krishna-muralidhara/cad',
    '/images/products/shri-krishna.jpg',
    'stl',
    'resin-cast',
    620,
    30,
    'A',
    1.1
);

INSERT OR IGNORE INTO product_tags (product_id, tag) VALUES
('shri-krishna-muralidhara', 'krishna'),
('shri-krishna-muralidhara', 'shri krishna'),
('shri-krishna-muralidhara', 'kanha'),
('shri-krishna-muralidhara', 'bansuri'),
('shri-krishna-muralidhara', 'muralidhara'),
('shri-krishna-muralidhara', 'murti'),
('shri-krishna-muralidhara', 'idol'),
('shri-krishna-muralidhara', 'mandir');

INSERT OR IGNORE INTO sku_price_history (id, product_id, material_id, scale_id, price_inr)
VALUES ('shri-krishna-muralidhara-resin-cast-std-init', 'shri-krishna-muralidhara', 'resin-cast', 'standard', 2199);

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
WHERE p.id = 'shri-krishna-muralidhara'
  AND NOT EXISTS (SELECT 1 FROM products_fts f WHERE f.product_id = p.id);
