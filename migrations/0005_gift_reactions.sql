-- Additive, optional. No changes to existing calendar or order records.
CREATE TABLE IF NOT EXISTS gift_reactions (
 message_id TEXT PRIMARY KEY REFERENCES messages(id),
 reaction TEXT NOT NULL CHECK(reaction IN ('heart','sparkle','hug','thanks')),
 updated_at INTEGER NOT NULL
);
