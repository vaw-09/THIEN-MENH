# THIÊN MỆNH — Neocities website + Android Termux game server

This is the deployment profile for the supplied Neocities address:

- **Website:** `https://cotatcabeta.neocities.org`
- **Game API:** a separate HTTPS hostname or a static public VPS IPv4 (must have a valid TLS certificate)
- **Game WebSocket:** `wss://<API_HOST>/ws`
- **Runtime:** Node.js + SQLite + the authoritative simulation on Android Termux
- **Public ingress:** Nginx on a VPS, reached through an outbound SSH reverse tunnel from Termux

## Important hosting boundary

Neocities is static hosting. It serves HTML, CSS, JavaScript and game assets. It does not run Node.js, host SQLite, execute game logic, or proxy `/api` and `/ws` to the phone.

The default `*.neocities.org` subdomain does **not** require a custom domain or a Supporter plan. Supporter is required only when attaching a separate custom domain or using other Supporter-only features. The deployer verifies the site slug returned by the API and accepts the default subdomain without requiring Supporter.

The Neocities API key is a site-management credential. It belongs only in GitHub Actions Secrets, never in browser JavaScript, `.env` committed to Git, or a public file.

## How cross-origin login works

A Neocities site and a public VPS API are different sites. Browser third-party cookies are not a dependable way to authenticate this setup.

THIÊN MỆNH therefore uses a first-party login bridge:

1. The browser creates a PKCE verifier/challenge and random state, then navigates to the API origin.
2. The API origin displays a login/register page. Credentials are sent only over HTTPS to this first-party API page; the server sets an HttpOnly, Secure, host-only `SameSite=Lax` session cookie.
3. A top-level return to `/auth/bridge` checks the first-party session, creates a one-use authorization code bound to the Neocities origin and PKCE challenge, then redirects to the Neocities page using a URL fragment.
4. The Neocities page exchanges the one-use code for a four-hour bearer access token. The token stays in JavaScript memory and is not written to localStorage or sessionStorage.
5. HTTPS API calls use the explicit Authorization header. WSS uses a short-lived bearer token in `Sec-WebSocket-Protocol`, not in the query string.
6. Access tokens are tied to the original server session. Logout/session revocation invalidates them; WebSocket heartbeats also check session and access-token validity.

Refreshing the page starts the short redirect bridge again. This avoids depending on third-party cookies. If a bearer token expires while the page remains open, reload the page to renew through the first-party bridge.

## 1. GitHub Actions configuration

The workflow defaults the website URL and expected site slug to the values supplied in chat:

- `TM_WEBSITE_ORIGIN`: `https://cotatcabeta.neocities.org`
- `NEOCITIES_EXPECTED_SITE`: `cotatcabeta`

The two variables may be overridden in repository Settings -> Secrets and variables -> Actions -> Variables.

Add this **Secret** after creating/copying the API key in Neocities Settings:

- `NEOCITIES_API_KEY`: the API key for the exact `cotatcabeta` site.

Add this **Variable** after the public API endpoint is ready:

- `TM_PUBLIC_API_ORIGIN`: for example `https://game.your-domain.tld` or `https://YOUR_STATIC_PUBLIC_VPS_IPV4` (HTTPS only, no path, query or fragment).

The website build and Neocities artifact can be produced before the public API endpoint exists. In that state the static website explains that the game server has not yet been configured and does not try to send login requests to Neocities. Once `TM_PUBLIC_API_ORIGIN` is set, the next main build adds the API and WSS URLs to the generated `runtime/config.js`.

The live upload step skips safely while `NEOCITIES_API_KEY` is missing. When configured, the publisher:
- calls `/api/info` and verifies both site slug and website host before upload;
- permits the default `cotatcabeta.neocities.org` host on a free site;
- requires Supporter only for a separate custom domain;
- compares file hashes and uploads only changed files;
- respects Neocities' ten-minute update guidance and 100 MB per-request cap;
- never deletes remote site files.

Neocities documentation: [API](https://neocities.org/api), [CLI](https://neocities.org/cli), [Supporter](https://neocities.org/supporter).

## 2. Public API ingress

You need a VPS with either a stable public hostname or a static public IPv4. Do not use `192.168.1.13`, localhost, private IPv4 or a mobile carrier/CGNAT address as the public endpoint.

Choose an API endpoint, for example `game.your-domain.tld`:
1. Point its DNS A record to the VPS public IPv4, or use the supported static public IPv4 HTTPS setup.
2. Allow inbound TCP 80, 443 and SSH on the VPS.
3. Install Nginx and Certbot. Issue a TLS certificate for the exact API hostname.
4. Copy `ops/nginx/termux-reverse-tunnel.conf` to the VPS and replace `game.example.com` and certificate paths with the API hostname.
5. Keep VPS TCP 18787 and 18790 closed to public Internet access. Nginx must reach them only through loopback.
6. Configure SSH remote forwarding to bind to `127.0.0.1`; prefer SSH key authentication and verify the host key.

The reverse tunnel forwards:
- VPS `127.0.0.1:18787` -> phone `127.0.0.1:8787` (API)
- VPS `127.0.0.1:18790` -> phone `127.0.0.1:8790` (simulation)

Nginx must proxy `/ws` with WebSocket Upgrade headers and set `X-Forwarded-Proto https` on API requests. The application trusts exactly one proxy hop and refuses production HTTP.

## 3. Configure the phone

Update the existing checkout; do not reclone. Preserve `.env`, `data/`, `backups/` and the backup-encryption key.

```bash
cd ~/THIEN-MENH
git pull --ff-only origin main
bash scripts/termux-doctor.sh
bash scripts/termux-configure-online.sh
```

When prompted:

- **API domain/public IP:** the public VPS hostname or static public IPv4 that has HTTPS configured.
- **Website origin:** `https://cotatcabeta.neocities.org`
- **SSH target:** your VPS account, for example `ubuntu@VPS_PUBLIC_IPV4`
- **SSH port:** normally `22`

The configurator sets:
- `HOST=127.0.0.1` and `SIM_HOST=127.0.0.1`;
- production HTTPS, secure HttpOnly session cookies and one trusted proxy hop;
- `CORS_ORIGINS` limited to the Neocities website origin plus the exact public API origin;
- `AUTH_BRIDGE_REDIRECT_ORIGINS` limited to the Neocities website origin only;
- private SSH tunnel settings in ignored file `.termux-tunnel.env`.

It does not store the Neocities API key in Termux or Git.

Open Termux session A:

```bash
bash scripts/termux-start.sh
```

Open Termux session B:

```bash
bash scripts/termux-tunnel.sh
```

The tunnel requests a Termux wake lock when available and reconnects with bounded backoff. Disable Android battery optimization for Termux and keep the phone cool; a wake lock cannot prevent force-stop or thermal shutdown.

Check from the VPS:

```bash
curl -fsS http://127.0.0.1:18787/api/health
curl -fsS http://127.0.0.1:18790/healthz
```

Check from an outside network:

```bash
curl -fsS https://YOUR_PUBLIC_API_HOST/api/health
```

Then open `https://cotatcabeta.neocities.org`. The browser should briefly visit the API-hosted login page, return to Neocities, and connect to `wss://YOUR_PUBLIC_API_HOST/ws`.

## 4. Operational and performance limits

- Android Termux is not guaranteed-uptime public hosting. Battery policy, heat, mobile coverage, uplink and Android process management affect availability and latency.
- SSH tunnelling fixes inbound reachability, not latency. Game RTT still includes player-to-VPS and VPS-to-phone network legs.
- The current simulation is a single instance/device process. Do not advertise production MMO scale or a proven 100-player capacity without multi-device soak/load tests, restore tests and thermal measurements.
- Keep encrypted database backups and regularly test restore.
- For a growing player base, move the authoritative API, simulation and database to a dedicated regional server while Neocities remains the static frontend host.
