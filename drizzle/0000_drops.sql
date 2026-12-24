CREATE TABLE IF NOT EXISTS drops (lookup TEXT PRIMARY KEY, iv TEXT NOT NULL, ciphertext TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS drops_expiry ON drops(expires);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS rate_windows (window INTEGER NOT NULL, key TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(window,key));
