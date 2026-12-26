# Neocities website + Android Termux game server

This deployment separates static hosting from the live game services.

- **Website:** Neocities hosts the static files from `public/`; your custom apex domain points to the Neocities site.
- **Game API/WebSocket:** Android Termux runs Node.js, SQLite and the simulation. A public VPS is the ingress point and maintains an outbound SSH reverse tunnel to the phone.
- **Recommended origins:** `https://your-domain.tld` for Neocities and `https://game.your-domain.tld` for the API + WebSocket. The second origin must be a subdomain of the first so the production `__Host-` cookie with `SameSite=Strict` remains same-site. The browser connects to `wss://game.your-domain.tld/ws`.

Neocities is static hosting: it does not execute Node.js, host SQLite, run the MMO simulation, or proxy a dynamic API. The VPS is required if the phone is behind carrier NAT/CGNAT. Never point public DNS to a private phone address such as `192.168.1.13`.

## 1. Prepare Neocities and the custom domain

1. Create or select the Neocities site and activate the plan that includes custom-domain support.
2. In the Neocities site settings, add the exact custom apex domain you own (for example, `your-domain.tld`). Follow the DNS records shown by the Neocities dashboard exactly; do not guess A/AAAA values. Preserve MX/TXT records used by email and domain verification.
3. Wait for Neocities to verify DNS and issue HTTPS. Confirm that `https://your-domain.tld` serves the site before enabling game login.
4. In Neocities Settings, create/copy the site's API key. Store it only as the GitHub Actions secret `NEOCITIES_API_KEY`; never commit it, put it in a public JavaScript file, or paste it in chat.
5. Note the Neocities site slug (the `sitename` returned by `/api/info`).

Custom domain support is a Neocities Supporter feature. DNS values are account/site-specific and must come from your Neocities settings.

## 2. Configure the game API subdomain and VPS

1. Choose `game.your-domain.tld` for the API and WebSocket origin.
2. Create an A record for `game` pointing to the VPS's static public IPv4. Do not point it to the Android handset, a LAN IP, or a guessed carrier address.
3. On the VPS, allow inbound TCP 80, 443 and SSH. Keep TCP 18787/18790 closed to the Internet.
4. Install Nginx and Certbot on the VPS. Obtain a certificate for `game.your-domain.tld`.
5. Copy `ops/nginx/termux-reverse-tunnel.conf` to the VPS and replace every `game.example.com` and certificate path with `game.your-domain.tld`. It forwards `/` to VPS loopback port 18787 and `/ws` to loopback port 18790.
6. Configure sshd to allow remote TCP forwarding while keeping the requested remote bind on `127.0.0.1`. Prefer SSH public-key authentication and verify the host key on the phone. Do not enable unrestricted public remote forwarding.
7. Run `sudo nginx -t` and reload Nginx.

The reverse tunnel is outbound from Termux. Its remote forwards bind only to VPS loopback:
- VPS `127.0.0.1:18787` -> phone `127.0.0.1:8787` (API)
- VPS `127.0.0.1:18790` -> phone `127.0.0.1:8790` (simulation)

Nginx must pass WebSocket Upgrade headers for `/ws` and set `X-Forwarded-Proto https` for the API. The application trusts exactly one reverse proxy hop and refuses production HTTP.

## 3. Configure GitHub Actions

In repository Settings -> Secrets and variables -> Actions, add:

**Secret**
- `NEOCITIES_API_KEY`: the Neocities site API key.

**Variables**
- `NEOCITIES_EXPECTED_SITE`: your Neocities site slug (required; the deployer refuses to upload if it is missing or does not match the API key).
- `TM_WEBSITE_ORIGIN`: `https://your-domain.tld` (no path or trailing custom route).
- `TM_PUBLIC_API_ORIGIN`: `https://game.your-domain.tld`.

Do not place secrets in repository variables or source files. The API key belongs in Secrets.

On each successful push to `main`, Platform Build:
1. Runs the security/game verification and test suite.
2. Packages `public/` into `dist/neocities/`.
3. Generates `runtime/config.js` containing only the public API origin and WSS endpoint.
4. If `NEOCITIES_API_KEY` exists, compares SHA-1 hashes and uploads only changed files through the Neocities API. It never deletes remote files.
5. If the secret is not set, publishes a downloadable artifact but skips the live upload.

Neocities asks API clients to publish only changed files and keep recurring updates to no more than once per ten minutes. Avoid repeatedly dispatching the workflow for unchanged content. The deployer requires a Supporter site (custom domains and unrestricted file types require Supporter), uses the hash endpoint to skip unchanged files, validates the expected site slug and batches uploads below 100 MiB per request. If Neocities reports a site update within the previous ten minutes, the deployer safely defers the upload; rerun the workflow manually after the cooldown.

## 4. Configure Termux

Update the existing checkout. Do not reclone, and do not delete `.env`, `data/`, `backups/`, or the backup encryption key.

```bash
cd ~/THIEN-MENH
git pull --ff-only origin main
bash scripts/termux-doctor.sh
bash scripts/termux-configure-online.sh
```

When prompted, enter:
- API domain: `game.your-domain.tld`
- Website origin: `https://your-domain.tld`
- SSH target: your VPS account, e.g. `ubuntu@VPS_PUBLIC_IPV4`
- SSH port: normally `22`

The configurator sets exact CORS to the Neocities website origin, sets the API and simulation binds to loopback, sets production secure cookies, and stores SSH target details in the private ignored file `.termux-tunnel.env`. It does not put secrets in Git.

Open Termux session A:

```bash
bash scripts/termux-start.sh
```

Open Termux session B:

```bash
bash scripts/termux-tunnel.sh
```

The tunnel script requests a Termux wake lock when the Termux:API command is installed and reconnects with bounded backoff when SSH/network drops. Keep Android battery optimization disabled for Termux and keep the phone cool; a wake lock does not prevent Android from force-stopping the app.

Check from the VPS:

```bash
curl -fsS http://127.0.0.1:18787/api/health
curl -fsS http://127.0.0.1:18790/healthz
```

Check from a device outside your Wi-Fi:

```bash
curl -fsS https://game.your-domain.tld/api/health
```

Finally open `https://your-domain.tld`, create an account and test login, character creation, gameplay and WebSocket reconnect. The browser should connect to `wss://game.your-domain.tld/ws`.

## 5. Operational limits

- Termux on a phone is not a guaranteed-uptime public MMO host. Android can kill background processes; battery saving, thermal throttling, charging heat, mobile coverage, uplink quality and carrier NAT affect uptime and latency.
- Install the Termux:Boot add-on from the same signing source only if you deliberately want boot automation; validate restart and backup behaviour first. Keep the device cool and on reliable power/network.
- Keep an encrypted backup and test restore before opening registration to players.
- A tunnel fixes inbound reachability, not latency. The round-trip time still includes player-to-VPS routing, VPS-to-phone uplink and Android scheduling.
- The current simulation is single-device/single-instance. Do not advertise public 100-player capacity or production MMO availability without realistic two-or-more-device soak tests, load tests, recovery tests and resource/thermal measurements.
- For growing populations, move the authoritative API/simulation and database to a regional VPS or dedicated host; Neocities can continue serving the static website.
