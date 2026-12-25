# Termux — THIÊN MỆNH local server

## Scope

Termux runs the Node API and a separate WebSocket simulation prototype on Android for local development/private testing. It remains a single-device development setup, not a public MMO host. It is not a production MMO host. Android may pause or kill background processes, and a mobile uplink is not a reliable public game-server network.

## Install

Install Termux through one official distribution source (F-Droid or Termux GitHub releases). Keep Termux add-ons from the same signing source; do not mix APKs signed by different sources. See https://github.com/termux/termux-app#installation.

## One-command setup

\`\`\`bash
pkg update && pkg upgrade
pkg install git
git clone https://github.com/vaw-09/THIEN-MENH.git
cd THIEN-MENH
bash scripts/termux-install.sh
bash scripts/termux-doctor.sh
bash scripts/termux-start.sh
\`\`\`

The Termux profile binds only to `127.0.0.1:8787` by default. Open http://127.0.0.1:8787 in Chrome on the same device.

## Node.js LTS

The current Termux nodejs-lts package recipe pins Node 24.24.0. Termux installs npm separately. The project accepts Node >=24. Node.js 26 is Active LTS upstream, but Termux's packaged LTS may lag the upstream release train; use the supported package from the official Termux repository rather than downloading desktop Linux binaries.

## Native addons

Argon2 and better-sqlite3 are native modules. Termux is Android, not glibc Linux, so desktop prebuilds may not exist. The installer installs Python, clang, make, pkg-config, SQLite/OpenSSL, configures GYP_DEFINES="android_ndk_path=''" and points node-gyp to Termux Node headers/Python. It forces a source build and tests actual imports. Do not remove these security dependencies or substitute insecure authentication/storage if a build fails.

## Operations

- scripts/termux-doctor.sh: runtime, toolchain, native module, secret scan, manifest and SQLite checks.
- scripts/termux-start.sh: starts the API and 20 Hz simulation process, waits for both health checks, writes separate logs and stops both with Ctrl+C. It uses the optional Termux wake lock when installed.
- scripts/termux-backup.sh: creates an AES-256-GCM encrypted database backup using the key held in private .env.
- Database: data/thien-menh.sqlite.
- Backups: backups/.
- Local portal: http://127.0.0.1:8787.\n- Local simulation health: http://127.0.0.1:8790/healthz; WebSocket: ws://127.0.0.1:8790/ws.

For LAN access only when needed, explicitly set `HOST=0.0.0.0` and set `CORS_ORIGINS` to the exact origin such as `http://192.168.1.23:8787`; this exposes the local development server to the Wi-Fi network, so use only a trusted private network and stop it afterward. Never expose the development HTTP server to the internet. Public use needs HTTPS, firewall, reverse proxy and provider-level DDoS protection. No Cloudflare integration is required.

## Limitations

Android background management can stop the server. Native addon compilation, performance and memory depend on the device. The simulation process reads the same SQLite session/character database in read-only mode; the API remains the only writer. This prototype is still single-host/single-instance and has no distributed presence, PostgreSQL/Redis, durable world positions, authoritative WS combat or failover. Thermal throttling, mobile uplink and process scheduling make Termux unsuitable for public 100-player uptime or latency guarantees.

## Start and diagnostics

`termux-doctor.sh` now checks Node/Python/compiler availability, local-only bind settings, encrypted-backup key format, SQLite/Argon2/WebSocket native/runtime dependencies and source integrity. It reports whether the API/simulation health endpoints are currently reachable without treating an intentionally stopped service as an install failure.

`termux-start.sh` starts both processes in the foreground, waits for their local health endpoints and saves output to `logs/api.log` and `logs/simulation.log`. Optional `termux-wake-lock` reduces (but cannot eliminate) Android background suspension. A real-device install, native compilation and thermal/memory test are still required before this can be called verified on a specific phone.
