PRAGMA foreign_keys = ON;

-- 1. Customer Preferences & Settings
CREATE TABLE IF NOT EXISTS customer_settings (
    customer_id TEXT PRIMARY KEY REFERENCES customers(id) ON DELETE CASCADE,
    preferred_material_id TEXT NOT NULL DEFAULT 'resin-cast' REFERENCES materials(id),
    sms_updates INTEGER NOT NULL DEFAULT 1 CHECK (sms_updates IN (0, 1)),
    email_updates INTEGER NOT NULL DEFAULT 1 CHECK (email_updates IN (0, 1)),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Payment Transactions (decoupled from orders for retries, refunds & gateway refs)
CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    method TEXT NOT NULL CHECK (method IN ('upi', 'card', 'netbanking', 'cod')),
    upi_id TEXT,
    gateway_ref TEXT,
    amount_inr INTEGER NOT NULL CHECK (amount_inr >= 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'authorized', 'captured', 'failed', 'refunded')
    ),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments (order_id);

-- 3. Order Status Audit Trail (powers live foundry tracking stepper)
CREATE TABLE IF NOT EXISTS order_status_history (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (
        status IN ('pending', 'confirmed', 'casting', 'finishing', 'shipped', 'delivered', 'cancelled')
    ),
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON order_status_history (order_id, created_at ASC);

CREATE TRIGGER IF NOT EXISTS trg_customer_settings_updated_at
AFTER UPDATE ON customer_settings
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE customer_settings SET updated_at = datetime('now') WHERE customer_id = NEW.customer_id;
END;
