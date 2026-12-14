PRAGMA foreign_keys = ON;

-- 1. Purpose-Specific Consent Flags & Under-18 Kill-Switch (DPDP Act Sec 6 & Sec 9)
CREATE TABLE IF NOT EXISTS user_consents (
    actor_id TEXT PRIMARY KEY,
    customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
    consent_version TEXT NOT NULL DEFAULT 'v1.0',
    behavioral_profiling INTEGER NOT NULL DEFAULT 0 CHECK (behavioral_profiling IN (0, 1)),
    personalized_feeds INTEGER NOT NULL DEFAULT 0 CHECK (personalized_feeds IN (0, 1)),
    marketing INTEGER NOT NULL DEFAULT 0 CHECK (marketing IN (0, 1)),
    is_minor INTEGER NOT NULL DEFAULT 0 CHECK (is_minor IN (0, 1)),
    parental_consent_verified INTEGER NOT NULL DEFAULT 0 CHECK (parental_consent_verified IN (0, 1)),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Consent-Gated Behavioral Event Log (for offline training & position debiasing)
CREATE TABLE IF NOT EXISTS behavioral_events (
    id TEXT PRIMARY KEY,
    event_name TEXT NOT NULL CHECK (
        event_name IN (
            'product_list_view',
            'product_list_click',
            'site_search',
            'product_view',
            'page_ping',
            'cart_action',
            'transaction'
        )
    ),
    actor_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    request_id TEXT,
    sku TEXT,
    rank_pos INTEGER,
    surface TEXT,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_behavioral_events_actor ON behavioral_events (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_behavioral_events_req ON behavioral_events (request_id);

-- 3. Dead-Letter Queue for Malformed Event Payloads
CREATE TABLE IF NOT EXISTS dead_letter_events (
    id TEXT PRIMARY KEY,
    raw_payload TEXT NOT NULL,
    validation_error TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. Inventory-Entity Grievance Redressal Tickets (Rule 7: 48h ack, 1-month redressal)
CREATE TABLE IF NOT EXISTS grievance_tickets (
    id TEXT PRIMARY KEY,
    ticket_number TEXT NOT NULL UNIQUE,
    customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'in_review', 'resolved')),
    ack_due_at TEXT NOT NULL DEFAULT (datetime('now', '+48 hours')),
    redressal_due_at TEXT NOT NULL DEFAULT (datetime('now', '+30 days')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
