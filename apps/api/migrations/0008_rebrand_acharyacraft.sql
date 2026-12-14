PRAGMA foreign_keys = ON;

UPDATE products SET sku = REPLACE(sku, 'AF-', 'AC-') WHERE sku LIKE 'AF-%';
UPDATE customers SET email = REPLACE(email, '@mobile.aetherforge.local', '@mobile.acharyacraft.local')
WHERE email LIKE '%@mobile.aetherforge.local';
