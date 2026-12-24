# PocketBridge

**Your other screen is one code away.**

Paste any text or web link on one device, create a transfer, and retrieve it on another phone, tablet or PC through the same website. No account, app installation, or device pairing required.

### Use
1. Open PocketBridge on device A.
2. Paste a link, note or sentence. Choose expiry (15 minutes, 1 hour, 24 hours).
3. Create a transfer. Type the grouped 16-character code on device B, or copy the fragment link.
4. Retrieve and copy the text, or explicitly open the HTTP(S) link. Transfers may be retrieved repeatedly until expiry.

### Privacy and limits
Browser Web Crypto encrypts the content using AES-GCM with a fresh nonce. A random 80-bit code is the access capability; a separate lookup hash is sent to the relay. The code itself is not sent to the API and a link keeps it in the URL fragment. Anyone with the code can retrieve the transfer; this is not a high-security secret vault. Don't use for credentials, one-time codes, or highly sensitive information. A malicious host could replace the web client; Cloudflare can observe connection metadata and storage ciphertext. After expiry reads fail immediately; cleanup runs every 15 minutes, but provider backups/retention can differ. Rate limits are per Cloudflare location, not a guarantee against all abuse. The app uses no third-party scripts or automatic link redirects. Text is limited to 32 KiB.

### Local preview (Node 22+)
```sh
npm ci
npm test
npm run preview
```
Open http://127.0.0.1:8787 in two tabs. The preview is loopback-only and its SQLite database is in memory; it is not a cloud deployment.

### Self-host online (Cloudflare Workers + D1)
Create a new D1 database, copy its ID into `wrangler.toml` (do not overwrite any existing database), and apply the schema:
```sh
npm ci
npx wrangler login
npx wrangler d1 create pocketbridge
# Replace REPLACE_WITH_DATABASE_ID in wrangler.toml with the new database ID
npx wrangler d1 execute DB --remote --file schema.sql
npx wrangler deploy
```
Open the resulting HTTPS origin on both devices. Check your Cloudflare account quotas and any applicable costs before enabling public access. Start with dummy text, verify a round trip and expiration. Cloudflare's rate-limit and asset bindings are documented at https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ and https://developers.cloudflare.com/workers/static-assets/binding/. Never commit credentials. The local preview is not proof of production connectivity. 

### Architecture
- No framework, no tracking scripts, responsive HTML/CSS and native Web Crypto.
- Cloudflare Worker routes only `/api/drop` and `/api/read`; validates JSON, size, origin and rate limits.
- D1 persists the opaque ciphertext, IV, lookup and expiry; INSERT OR IGNORE prevents replacement.
- See [design](docs/design.md).

### Hosted edition
PocketBridge is available at https://pocketbridge.creadv-5463.chatgpt.site. The source repository does not need to be public for the site to be accessible.

The Sites-hosted adapter uses the same browser client and D1 relay with persistent per-minute SQL rate counters. It opportunistically deletes expired records during successful API calls; an expired code is never readable even before physical cleanup. The provider can retain backups or observe connection metadata. No raw IP or transfer code is stored by the application's rate counters. For this deployment only, the cleanup schedule is activity-driven instead of a cron. Tests cover the SQL-backed path and its rate limits. The private hosting project ID and credentials are not committed.

To build the hosted Worker bundle locally, use `npm run build:hosted`. For a separate Sites environment, set its own `.openai/hosting.json` with its project ID and `"d1": "DB"`; the migration in `drizzle/` is included at build time. For ordinary Cloudflare self-hosting, use the original Wrangler instructions above.

## Quick PIN transfer
Keep both screens open. On the sender, paste text or a link and create a six-digit PIN. On the receiver, enter that PIN. Compare the eight-digit verification number on both screens; approve only if they match. The sender sends encrypted data only after confirming the receiver, and the receiver also confirms before plaintext appears. The PIN reserves a single receiver for two minutes. It is not the encryption key: the browsers derive a key from ephemeral P-256 ECDH keys and use AES-GCM. Treat mismatched or unexpected verification numbers as cancellation. The relay can deny service or interfere with pairing and the host must be trusted to serve correct client code. Do not use the tool for high-value secrets. For transfers that need to survive closing the sender, continue using the original longer code.

The optional GitHub Pages interface consists solely of the `public/` assets. The deployed relay explicitly permits requests from `https://bilalmesk.github.io` (the repository Pages origin shares its origin with other Pages projects under that account). It rejects other cross-site origins and never accepts credentials. GitHub Pages cannot run the relay or D1. Keep the hosted relay active. A PIN cannot be used as a short URL; bookmark the homepage on both devices.

### Open on another device once
At the top of PocketBridge, expand **Open on another device** to scan a local, static QR code. It points only to the canonical hosted homepage, never to a personal transfer. Or type the short homepage `https://is.gd/58sRtD`. Add a home-screen shortcut in Android Chrome or iPhone Safari, or bookmark/install the site in your desktop browser (where supported). The app's relative manifest and icons work under both the hosted root and the GitHub Pages subpath. No offline transfer is promised: the relay requires connectivity.
