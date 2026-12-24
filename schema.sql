CREATE TABLE IF NOT EXISTS drops (
 lookup TEXT PRIMARY KEY, iv TEXT NOT NULL, ciphertext TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS drops_expiry ON drops(expires);

CREATE TABLE IF NOT EXISTS live_transfers (
 id TEXT PRIMARY KEY, pin TEXT NOT NULL UNIQUE, sender_hash TEXT NOT NULL, sender_pub TEXT NOT NULL,
 receiver_hash TEXT, receiver_pub TEXT, ciphertext TEXT, iv TEXT, expires INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS live_expires ON live_transfers(expires);
