CREATE TABLE IF NOT EXISTS drops (
 lookup TEXT PRIMARY KEY, iv TEXT NOT NULL, ciphertext TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS drops_expiry ON drops(expires);
