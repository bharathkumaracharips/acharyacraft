PRAGMA foreign_keys = ON;

ALTER TABLE orders ADD COLUMN courier_name TEXT;
ALTER TABLE orders ADD COLUMN tracking_awb TEXT;
ALTER TABLE orders ADD COLUMN estimated_delivery_date TEXT;
