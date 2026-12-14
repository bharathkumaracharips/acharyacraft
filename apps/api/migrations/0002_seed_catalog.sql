-- Seed Materials (Resin Cast is default)
INSERT OR IGNORE INTO materials (
    id, name, short_name, badge, is_default, tagline, description, process,
    price_multiplier, weight_multiplier, lead_time_label,
    swatch_hex, swatch_accent_hex,
    pbr_color, pbr_metalness, pbr_roughness, pbr_clearcoat, pbr_clearcoat_roughness, pbr_env_map_intensity,
    sort_order
) VALUES
(
    'resin-cast', 'Resin Cast', 'Resin Cast', 'Default', 1,
    'Smooth hand-poured studio resin',
    'Vacuum-degassed polyurethane resin cast from master molds. Warm alabaster-matte finish ideal for idols, decor, and display busts.',
    'Master Mold + Vacuum Resin Cast',
    1.0, 1.0, '4–6 days',
    '#e6dfd3', '#c9bfb0',
    '#e6dfd3', 0.04, 0.34, 0.24, 0.28, 0.90, 1
),
(
    'resin-print', '8K Resin Print', 'Resin Print', 'Sharp Detail', 0,
    'Direct 8K MSLA photopolymer print',
    'Printed at 22-micron resolution in slate photopolymer, UV-cured and hand-finished for ultra-crisp anime and cinema details.',
    '8K MSLA Photopolymer + UV Cure',
    0.85, 0.9, '3–4 days',
    '#7b8494', '#555d6b',
    '#8690a0', 0.06, 0.42, 0.14, 0.36, 0.85, 2
),
(
    'sterling-silver', 'Sterling Silver (925)', 'Silver 925', 'Precious Metal', 0,
    'Hallmarked 925 sterling silver cast',
    'Lost-wax cast in solid 925 sterling silver and hand-burnished—treasured for pooja idols, gifting, and collector centerpieces.',
    'Lost-Wax Investment Cast (925 Ag)',
    4.5, 4.8, '10–14 days',
    '#e3e8ee', '#adb7c4',
    '#e8edf2', 0.98, 0.15, 0.10, 0.12, 1.35, 3
),
(
    'cast-iron', 'Cast Iron', 'Cast Iron', 'Heavy Metal', 0,
    'Dark forged iron with oiled patina',
    'Investment-cast dark iron sealed with protective wax & oil. Heavy heirloom feel for living room decor, busts, and desk icons.',
    'Investment Cast Iron + Oiled Patina',
    2.2, 3.6, '8–12 days',
    '#42464d', '#25282d',
    '#434850', 0.86, 0.46, 0.06, 0.50, 1.15, 4
);

-- Seed Scale Options
INSERT OR IGNORE INTO scale_options (id, label, ratio_label, price_multiplier, dimension_multiplier, weight_multiplier, sort_order) VALUES
('standard', 'Desk / Mandir Size', '6 inch (15 cm)', 1.0, 1.0, 1.0, 1),
('collector', 'Display Centerpiece', '10 inch (25 cm)', 1.85, 1.6, 2.5, 2);

-- Seed Categories
INSERT OR IGNORE INTO categories (id, name, sort_order) VALUES
('idols-sacred', 'Idols & Sacred', 1),
('home-decor', 'Home Decor', 2),
('anime-manga', 'Anime & Manga', 3),
('movie-pop-culture', 'Movie & Pop Culture', 4);

-- Seed Collections
INSERT OR IGNORE INTO collections (id, name, sort_order) VALUES
('trending-in-india', 'Trending in India', 1),
('sacred-temple-art', 'Sacred & Temple Art', 2),
('anime-otaku', 'Anime & Otaku', 3),
('cinema-pop-culture', 'Cinema & Pop Culture', 4),
('modern-home-decor', 'Modern Home Decor', 5);

-- Seed Products
INSERT OR IGNORE INTO products (
    id, slug, sku, name, subtitle, description,
    category_id, collection_id, edition_label,
    is_popular, is_trending, popularity_rank, rating, review_count,
    base_price_inr, base_weight_grams, width_mm, depth_mm, height_mm,
    model_type, default_material_id
) VALUES
(
    'vighnaharta-ganesha', 'vighnaharta-ganesha-idol', 'AF-IND-01',
    'Vighnaharta Ganesha Idol', 'Seated lotus-throne modern temple sculpture',
    'A contemporary sculptural interpretation of Lord Ganesha seated on a stepped lotus pedestal, crafted for home mandirs, work desks, and festive gifting.',
    'idols-sacred', 'trending-in-india', 'Trending #1',
    1, 1, 1, 4.9, 318,
    1699, 260, 110, 105, 155,
    'ganesha-idol', 'resin-cast'
),
(
    'adiyogi-shiva-bust', 'adiyogi-shiva-bust', 'AF-IND-02',
    'Adiyogi Dhyana Shiva Bust', 'Serene crescent-crowned meditative bust',
    'Clean geometric planes capture the iconic meditative presence of Adiyogi with a crescent crown and weighted studio plinth.',
    'idols-sacred', 'sacred-temple-art', 'Best Seller',
    1, 1, 2, 4.9, 274,
    1899, 310, 120, 100, 165,
    'shiva-bust', 'resin-cast'
),
(
    'crimson-ronin-anime', 'crimson-ronin-samurai-bust', 'AF-ANM-03',
    'Crimson Ronin Anime Bust', 'Horned oni-mask samurai warrior figure',
    'Inspired by classic dark-fantasy anime arcs—featuring sharp kabuto horns, layered pauldrons, and a fierce menpo mask.',
    'anime-manga', 'anime-otaku', 'Trending Drop',
    1, 1, 3, 4.9, 215,
    2199, 290, 125, 115, 170,
    'anime-ronin', 'resin-cast'
),
(
    'dark-knight-cowl', 'vigilante-cowl-collector-bust', 'AF-MOV-04',
    'Vigilante Cowl Collector Bust', 'Iconic cinema-grade armored cowl',
    'Dramatic brow ridges and sculpted jawline built for shelf lighting—especially striking in dark Cast Iron or Resin Cast.',
    'movie-pop-culture', 'cinema-pop-culture', 'Fan Favorite',
    1, 1, 4, 4.8, 189,
    2299, 330, 118, 115, 175,
    'cinema-cowl', 'resin-cast'
),
(
    'lotus-mandala-decor', 'padma-lotus-table-sculpture', 'AF-DEC-05',
    'Padma Lotus Mandala Decor', 'Layered blooming lotus centerpiece',
    'Twelve interlocking sculptural petals radiating from a central bud, designed for coffee tables, consoles, and housewarming gifts.',
    'home-decor', 'modern-home-decor', 'Living Room Pick',
    0, 1, 5, 4.8, 146,
    1399, 220, 140, 140, 115,
    'lotus-decor', 'resin-cast'
),
(
    'dhyana-buddha-statue', 'bodhi-dhyana-buddha-statue', 'AF-IND-06',
    'Bodhi Dhyana Buddha', 'Minimalist zen meditation statue',
    'Calm, balanced proportions ideal for study corners, foyer consoles, and peaceful gifting.',
    'idols-sacred', 'sacred-temple-art', 'Studio Classic',
    0, 0, 6, 4.9, 162,
    1599, 275, 110, 95, 160,
    'buddha-statue', 'resin-cast'
),
(
    'mecha-unit-head', 'eva-mecha-unit-bust', 'AF-ANM-07',
    'Mecha Unit-01 Anime Bust', 'Angular bio-mech anime head sculpture',
    'Sharp swept-back fins, central horn crest, and armored jawline engineered for 8K Resin Print precision.',
    'anime-manga', 'anime-otaku', 'Limited Run',
    0, 1, 7, 4.8, 118,
    2399, 300, 110, 135, 180,
    'mecha-head', 'resin-cast'
),
(
    'jali-architectural-lantern', 'jaipur-jali-geometric-decor', 'AF-DEC-08',
    'Jaipur Jali Table Monolith', 'Architectural lattice home decor spire',
    'Inspired by Rajasthani sandstone jali geometry—four-pillar structural frame housing a faceted architectural core.',
    'home-decor', 'modern-home-decor', 'Heritage Series',
    0, 0, 8, 4.7, 92,
    1499, 205, 95, 95, 185,
    'jali-lantern', 'resin-cast'
);

-- Seed Search Tags
INSERT OR IGNORE INTO product_tags (product_id, tag) VALUES
('vighnaharta-ganesha', 'ganesha'), ('vighnaharta-ganesha', 'ganpati'), ('vighnaharta-ganesha', 'idol'), ('vighnaharta-ganesha', 'murti'), ('vighnaharta-ganesha', 'diwali'), ('vighnaharta-ganesha', 'pooja'),
('adiyogi-shiva-bust', 'shiva'), ('adiyogi-shiva-bust', 'adiyogi'), ('adiyogi-shiva-bust', 'mahadev'), ('adiyogi-shiva-bust', 'idol'), ('adiyogi-shiva-bust', 'meditation'),
('crimson-ronin-anime', 'anime'), ('crimson-ronin-anime', 'samurai'), ('crimson-ronin-anime', 'ronin'), ('crimson-ronin-anime', 'otaku'), ('crimson-ronin-anime', 'manga'),
('dark-knight-cowl', 'movie'), ('dark-knight-cowl', 'batman'), ('dark-knight-cowl', 'cowl'), ('dark-knight-cowl', 'superhero'), ('dark-knight-cowl', 'cinema'),
('lotus-mandala-decor', 'home decor'), ('lotus-mandala-decor', 'lotus'), ('lotus-mandala-decor', 'mandala'), ('lotus-mandala-decor', 'housewarming'),
('dhyana-buddha-statue', 'buddha'), ('dhyana-buddha-statue', 'zen'), ('dhyana-buddha-statue', 'vastu'), ('dhyana-buddha-statue', 'idol'),
('mecha-unit-head', 'anime'), ('mecha-unit-head', 'mecha'), ('mecha-unit-head', 'evangelion'), ('mecha-unit-head', 'gundam'),
('jali-architectural-lantern', 'home decor'), ('jali-architectural-lantern', 'jali'), ('jali-architectural-lantern', 'jaipur'), ('jali-architectural-lantern', 'architecture');
