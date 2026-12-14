PRAGMA foreign_keys = ON;

-- Add Chola Bronze, 18K Yellow Gold, and 22K Sovereign Gold materials
INSERT OR IGNORE INTO materials (
    id, name, short_name, badge, is_default, tagline, description, process,
    price_multiplier, weight_multiplier, lead_time_label,
    swatch_hex, swatch_accent_hex,
    pbr_color, pbr_metalness, pbr_roughness, pbr_clearcoat, pbr_clearcoat_roughness, pbr_env_map_intensity,
    sort_order
) VALUES
(
    'chola-bronze', 'Chola Bronze', 'Bronze', 'Heritage Metal', 0,
    'Traditional Panchaloha-inspired bronze cast',
    'Lost-wax bronze cast with warm antique temple patina and hand-burnished highlights.',
    'Lost-Wax Bronze Cast + Patina',
    1.9, 3.4, '7–10 days',
    '#b87333', '#7c4718',
    '#c47e3c', 0.90, 0.26, 0.14, 0.22, 1.25, 5
),
(
    'gold-18k', '18K Yellow Gold', '18K Gold', '750 Hallmarked', 0,
    'BIS hallmarked 18K (750) solid gold cast',
    'Investment-cast in 18K yellow gold with satin-mirror finish, certified for heirloom mandir collections.',
    'Lost-Wax 18K Gold Cast (750)',
    14.5, 6.2, '14–21 days',
    '#e6be53', '#b3871c',
    '#ecc455', 0.98, 0.16, 0.12, 0.14, 1.45, 6
),
(
    'gold-22k', '22K Sovereign Gold', '22K Gold', '916 Hallmarked', 0,
    'BIS hallmarked 22K (916) pure temple gold',
    'Master-artisan lost-wax cast in 22K sovereign gold with deep ceremonial luster and insured armored delivery.',
    'Lost-Wax 22K Gold Cast (916)',
    18.5, 6.8, '18–24 days',
    '#f5c542', '#c4910e',
    '#f7ca48', 1.0, 0.12, 0.15, 0.10, 1.55, 7
);

-- Add 4-inch Pocket and 14-inch Temple scale options
INSERT OR IGNORE INTO scale_options (id, label, ratio_label, price_multiplier, dimension_multiplier, weight_multiplier, sort_order) VALUES
('mini', 'Pocket / Car', '4 inch (10 cm)', 0.72, 0.68, 0.45, 0),
('museum', 'Temple Grand', '14 inch (35 cm)', 2.8, 2.2, 4.2, 3);
