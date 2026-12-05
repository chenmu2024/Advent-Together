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
