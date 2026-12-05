-- RUN ONLY ON THE NEW EMPTY advent-together-test D1 database 9d309650-843e-4590-b0d1-2840481c44a5
-- Run once; 0002 ALTER TABLE statements are not idempotent.
-- 0001_initial.sql
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS guests (id TEXT PRIMARY KEY, recovery_hash TEXT UNIQUE NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, guest_id TEXT NOT NULL REFERENCES guests(id), expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_guest ON sessions(guest_id);
CREATE TABLE IF NOT EXISTS calendars (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES guests(id), name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 60),
 theme TEXT NOT NULL, mode TEXT NOT NULL, timezone TEXT NOT NULL, start_date TEXT NOT NULL, days INTEGER NOT NULL CHECK(days BETWEEN 1 AND 31),
 relationship TEXT NOT NULL, per_guest INTEGER NOT NULL CHECK(per_guest BETWEEN 1 AND 31), multi INTEGER NOT NULL CHECK(multi IN(0,1)),
 created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, deleted_at INTEGER);
CREATE INDEX IF NOT EXISTS calendars_owner ON calendars(owner_id,created_at DESC);
CREATE TABLE IF NOT EXISTS messages (
 id TEXT PRIMARY KEY, calendar_id TEXT NOT NULL REFERENCES calendars(id), sender_id TEXT NOT NULL REFERENCES guests(id), door INTEGER NOT NULL,
 sender_name TEXT NOT NULL, body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 500), wrapping TEXT NOT NULL DEFAULT 'classic', paper TEXT NOT NULL DEFAULT 'ivory', sticker TEXT NOT NULL DEFAULT 'star',
 created_at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0 CHECK(hidden IN(0,1)), deleted_at INTEGER);
CREATE INDEX IF NOT EXISTS messages_calendar_door ON messages(calendar_id,door,deleted_at);
CREATE INDEX IF NOT EXISTS messages_sender ON messages(calendar_id,sender_id,deleted_at);
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, calendar_id TEXT NOT NULL, reporter_id TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'open');
CREATE TABLE IF NOT EXISTS rate_limits (subject TEXT NOT NULL, bucket INTEGER NOT NULL, action TEXT NOT NULL, hits INTEGER NOT NULL, PRIMARY KEY(subject,bucket,action));
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, buyer_id TEXT NOT NULL, calendar_id TEXT NOT NULL, sku TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents>0), currency TEXT NOT NULL DEFAULT 'USD', payment_state TEXT NOT NULL DEFAULT 'pending', fulfillment_state TEXT NOT NULL DEFAULT 'pending', provider_session TEXT UNIQUE, provider_payment TEXT UNIQUE, target_json TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS orders_buyer ON orders(buyer_id,created_at DESC);
CREATE TABLE IF NOT EXISTS webhook_events(id TEXT PRIMARY KEY, environment TEXT NOT NULL, received_at INTEGER NOT NULL, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fulfillment_jobs(order_id TEXT PRIMARY KEY REFERENCES orders(id), attempts INTEGER NOT NULL DEFAULT 0, next_attempt INTEGER NOT NULL, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS entitlements(id TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE REFERENCES orders(id), calendar_id TEXT NOT NULL, sku TEXT NOT NULL, revoked_at INTEGER);
CREATE TABLE IF NOT EXISTS refunds(id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), amount_cents INTEGER NOT NULL, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS wallet_ledger(id TEXT PRIMARY KEY, guest_id TEXT NOT NULL, source TEXT NOT NULL, amount INTEGER NOT NULL, reference TEXT UNIQUE NOT NULL, created_at INTEGER NOT NULL);


-- 0002_sandbox_orders.sql
ALTER TABLE orders ADD COLUMN request_key TEXT;
ALTER TABLE orders ADD COLUMN provider_order TEXT;
ALTER TABLE orders ADD COLUMN provider_product TEXT;
ALTER TABLE orders ADD COLUMN recovery_hash TEXT;
ALTER TABLE orders ADD COLUMN charged_cents INTEGER;
ALTER TABLE orders ADD COLUMN environment TEXT NOT NULL DEFAULT 'test';
CREATE UNIQUE INDEX orders_request_key ON orders(buyer_id,request_key);
CREATE UNIQUE INDEX orders_recovery_hash ON orders(recovery_hash);
CREATE UNIQUE INDEX orders_provider_order ON orders(provider_order);
CREATE INDEX entitlements_calendar ON entitlements(calendar_id,sku,revoked_at);


-- 0003_metrics.sql
-- Optional privacy-preserving counters. Does not change the existing calendar or payment tables.
CREATE TABLE IF NOT EXISTS metric_events (
 event_key TEXT NOT NULL, event_type TEXT NOT NULL, day TEXT NOT NULL,
 source TEXT NOT NULL DEFAULT 'direct',
 PRIMARY KEY(event_type,event_key)
);
CREATE INDEX IF NOT EXISTS metric_events_day ON metric_events(day,event_type);
CREATE INDEX IF NOT EXISTS calendars_expiry ON calendars(expires_at,deleted_at);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS orders_states ON orders(payment_state,fulfillment_state,created_at);
CREATE INDEX IF NOT EXISTS rate_limits_bucket ON rate_limits(bucket);


-- 0004_calendar_extras.sql
-- Safe to apply more than once. Existing calendars and orders remain unchanged.
CREATE TABLE IF NOT EXISTS calendar_extras(
 calendar_id TEXT PRIMARY KEY REFERENCES calendars(id),
 welcome TEXT NOT NULL CHECK(length(welcome)<=160),
 updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS orders_calendar_gift_reservations ON orders(calendar_id,payment_state,created_at);
CREATE INDEX IF NOT EXISTS messages_calendar_sender_door ON messages(calendar_id,sender_id,door,deleted_at);

CREATE TABLE IF NOT EXISTS payment_test_identity (id TEXT PRIMARY KEY);
INSERT OR IGNORE INTO payment_test_identity(id) VALUES('9d309650-843e-4590-b0d1-2840481c44a5');
