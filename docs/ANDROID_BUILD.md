# THIÊN MỆNH — Domain, HTTPS/WSS and Android debug APK

## One public origin for web and APK

The web portal, account API and multiplayer gateway share one domain, for example `https://game.example.com`.

- Browser login and API requests use `https://game.example.com/api/*`.
- The MMO client derives the WebSocket URL from the page origin and connects to `wss://game.example.com/ws`.
- Nginx forwards ordinary HTTP traffic to the API on loopback port 8787 and upgrades `/ws` to the simulation process on loopback port 8790.
- Capacitor uses the same HTTPS origin as its remote `server.url`; Android therefore uses the website's login cookie and the same WSS route. The APK does not embed or host the server binaries.

## DNS and VPS preparation

Use a domain and VPS that you control. Replace `game.example.com` and `203.0.113.10` below with the actual values you own.

1. Create an A record `game` pointing to the VPS public IPv4 address. Create an AAAA record only when the VPS has working public IPv6 and the firewall allows it.
2. Permit inbound TCP 80 and 443 on the VPS firewall. Do not expose TCP 8787, 8790, SQLite or SSH management to the public internet.
3. Run the API and simulation containers using `ops/compose.yml`. They bind to loopback host ports, so the Nginx host can reach them while the public network cannot.
4. Install Nginx and Certbot. Before the TLS certificate exists, enable a temporary HTTP-only vhost for `game.example.com` with `/.well-known/acme-challenge/` rooted at `/var/www/letsencrypt`. Create the webroot and reload Nginx using this temporary port-80-only config. Do not activate the full TLS vhost while its certificate files are missing.
5. Request a certificate with HTTP-01 webroot validation:
   ```bash
   sudo mkdir -p /var/www/letsencrypt
   sudo certbot certonly --webroot -w /var/www/letsencrypt -d game.example.com
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot renew --dry-run
   ```
   HTTP-01 validation requires inbound port 80 to reach the challenge webroot. Keep automatic certificate renewal enabled.
6. In the private server `.env`, configure:
   ```dotenv
   NODE_ENV=production
   CORS_ORIGINS=https://game.example.com
   TRUST_PROXY_HOPS=1
   DB_FILE=/app/data/thien-menh.sqlite
   SIM_TICK_HZ=20
   SIM_MAX_CONNECTIONS=100
   ```
   Keep `BACKUP_ENCRYPTION_KEY` private and generated as 64 hex characters. Do not put a trailing slash or multiple unrelated sites in the Android URL.
7. Verify `https://game.example.com/api/health`, sign in through the website, and check that the Nginx access log shows a successful WebSocket upgrade on `/ws`.

## Build an online-connected APK

In GitHub, open **Settings → Secrets and variables → Actions → Variables**, create:

- Variable name: `TM_ANDROID_SERVER_URL`
- Value: `https://game.example.com`

Then start the **THIEN-MENH Platform Build** workflow again. The Capacitor build script writes the domain into `capacitor.config.json`, runs `cap sync android`, builds the APK, verifies its Android v2 signature and uploads the APK with a SHA-256 checksum.

The platform workflow reads the variable as a build-time value. It is not baked into the source repository and must be set before the APK job starts. The API's `CORS_ORIGINS` must match the same HTTPS origin exactly.

If the variable is empty, CI deliberately produces `bundled-offline-shell`. That preview shell is not an online game client. The build metadata declares the mode so testers do not mistake it for a connected release.

## Security and launch boundary

- Keep the simulation port private; only Nginx may route public `/ws` upgrades.
- Use HTTPS and WSS only. Do not enable mixed content or put auth tokens in query strings.
- Use a hosting provider with upstream network DDoS mitigation; Cloudflare is not part of this architecture.
- A debug APK is signed for testing, not a Play Store release. A production app still needs a protected release-signing process, app-link verification, privacy disclosures, crash monitoring and real-device QA.
- No domain, DNS record, VPS access, TLS certificate or GitHub Actions variable is configured by this repository template. Those values must come from the domain owner and hosting account.
