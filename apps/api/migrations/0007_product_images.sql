PRAGMA foreign_keys = ON;

ALTER TABLE products ADD COLUMN image_url TEXT;

UPDATE products SET image_url = '/images/products/vighnaharta-ganesha.jpg' WHERE id = 'vighnaharta-ganesha';
UPDATE products SET image_url = '/images/products/adiyogi-shiva.jpg' WHERE id = 'adiyogi-shiva-bust';
UPDATE products SET image_url = '/images/products/crimson-ronin.jpg' WHERE id = 'crimson-ronin-anime';
UPDATE products SET image_url = '/images/products/vigilante-cowl.jpg' WHERE id = 'dark-knight-cowl';
UPDATE products SET image_url = '/images/products/lotus-mandala.jpg' WHERE id = 'lotus-mandala-decor';
UPDATE products SET image_url = '/images/products/dhyana-buddha.jpg' WHERE id = 'dhyana-buddha-statue';
UPDATE products SET image_url = '/images/products/mecha-unit.jpg' WHERE id = 'mecha-unit-head';
UPDATE products SET image_url = '/images/products/jaipur-jali.jpg' WHERE id = 'jali-architectural-lantern';
