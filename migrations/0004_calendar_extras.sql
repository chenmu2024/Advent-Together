-- Safe to apply more than once. Existing calendars and orders remain unchanged.
CREATE TABLE IF NOT EXISTS calendar_extras(
 calendar_id TEXT PRIMARY KEY REFERENCES calendars(id),
 welcome TEXT NOT NULL CHECK(length(welcome)<=160),
 updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS orders_calendar_gift_reservations ON orders(calendar_id,payment_state,created_at);
CREATE INDEX IF NOT EXISTS messages_calendar_sender_door ON messages(calendar_id,sender_id,door,deleted_at);
