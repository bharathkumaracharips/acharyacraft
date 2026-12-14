PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS product_reviews (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    material_id TEXT NOT NULL REFERENCES materials(id),
    title TEXT NOT NULL,
    comment TEXT NOT NULL,
    is_verified_buyer INTEGER NOT NULL DEFAULT 0 CHECK (is_verified_buyer IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_product_reviews_product
    ON product_reviews (product_id, created_at DESC);

INSERT OR IGNORE INTO product_reviews (
    id, product_id, author_name, rating, material_id, title, comment, is_verified_buyer
) VALUES
(
    'rev-ganesha-1', 'vighnaharta-ganesha', 'Karthik N.', 5, 'resin-cast',
    'Zero layer lines, looks like carved alabaster',
    'Ordered the 6-inch Resin Cast for our home mandir in Bengaluru. The lotus pedestal crispness and matte finish are way better than market POP idols.',
    1
),
(
    'rev-ganesha-2', 'vighnaharta-ganesha', 'Sneha R.', 5, 'sterling-silver',
    'Heirloom 925 silver finish',
    'Gifted the Sterling Silver edition for Diwali. Heavy, hallmarked, and the 3D preview matched the final piece accurately.',
    1
),
(
    'rev-shiva-1', 'adiyogi-shiva-bust', 'Vikram S.', 5, 'cast-iron',
    'Incredible weight in Cast Iron',
    'The oiled patina on Cast Iron catches warm desk lighting beautifully. Feels solid and architectural.',
    1
),
(
    'rev-ronin-1', 'crimson-ronin-anime', 'Arjun M.', 5, 'resin-print',
    'Razor sharp 8K details on the horns',
    'Went with 8K Resin Print for the kabuto horns and menpo mask. Zero warping and arrived well packed.',
    1
),
(
    'rev-cowl-1', 'dark-knight-cowl', 'Dev P.', 5, 'cast-iron',
    'Museum-grade shelf centerpiece',
    'The brow ridges and jawline in dark Cast Iron look straight out of a studio prop archive.',
    1
);
