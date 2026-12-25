# Deployment without Cloudflare

## What GitHub can and cannot host

GitHub is the source-of-truth, CI/CD, artifact and container registry platform. GitHub Actions runners are temporary jobs, not an always-on game server. GitHub-hosted jobs have a six-hour execution limit and runners are provisioned for jobs. Official references:
- https://docs.github.com/en/actions/reference/limits
- https://docs.github.com/en/actions/reference/runners/github-hosted-runners

This repository:
1. Runs tests and packages the website in GitHub Actions.
2. Builds a debug Android APK from the same web client using Capacitor and publishes it as an Actions artifact.
3. Builds and publishes the API container to GitHub Container Registry (GHCR).
4. Requires a continuously running Linux host/VPS or managed container host to pull and run the API image.

No Cloudflare integration, DNS proxy or Cloudflare secret is used.

## Server deployment

Run the published image on a host with persistent storage mounted at /app/data and /app/backups. Provide runtime environment variables using the host's secret manager, not Git:
- NODE_ENV=production
- PORT=8787
- CORS_ORIGINS=https://your-real-game-domain.example
- TRUST_PROXY_HOPS=1 only if exactly one trusted reverse proxy terminates TLS; otherwise 0.
- BACKUP_ENCRYPTION_KEY: 32 random bytes encoded as 64 hex characters.
- DB_FILE=/app/data/thien-menh.sqlite

Terminate TLS at a trusted reverse proxy/load balancer and restrict origin ingress to the proxy/host ingress rules. Without a Cloudflare edge, DDoS resilience depends on the hosting provider's network-level mitigation, firewall, reverse proxy, and capacity. Application rate limits cannot absorb volumetric network floods. Select a host that explicitly includes network DDoS mitigation; do not expose the origin database or management ports.

## Database and scaling

V7 uses SQLite. It is appropriate for a single-process prototype/vertical slice with persistent disk and tested backups, not a horizontally scaled MMO. Before multiple API instances or real-time multiplayer, migrate users, sessions, characters, inventory, quests and economy to PostgreSQL; use Redis for shared sessions, rate limits and ephemeral matchmaking. Use migrations, transaction boundaries, point-in-time recovery and off-host encrypted backups.

## Session and key design

Use high-entropy opaque per-login session tokens in HttpOnly Secure SameSite cookies, storing only token hashes. Each login creates a fresh independent random session; logout and account security events revoke it. This is preferable to rotating a single JWT signing secret on every server start: doing that would invalidate all outstanding JWTs and create inconsistent authentication across instances. If JWT is later needed for service-to-service identity, keep signing keys in the host secret manager, use key IDs and overlapping rotation windows.

## DDoS and abuse controls without Cloudflare

- Provider/network DDoS mitigation and upstream filtering.
- Host firewall; expose only HTTPS and necessary health/operations ports.
- Reverse proxy request body, header, connection and timeout limits.
- Per-IP, per-account and per-session rate limits; use a shared Redis store when horizontally scaled.
- Strict JSON schema validation, bounded payload sizes, query timeouts and bounded WebSocket message rates.
- Separate login, registration, gameplay, inventory and leaderboard quotas.
- Alerts for CPU, memory, bandwidth, request rate, 4xx/5xx, DB lock contention and queue depth.
- Incident playbook: disable expensive public endpoints, preserve logs, rotate compromised credentials and restore from tested backups.

## Secrets

Never commit production secrets, .env, database files, player personal data, raw sessions, backup encryption keys, APK signing keys or signing passwords. Use GitHub Actions secrets only for CI credentials and host secret storage for runtime credentials. Restrict GITHUB_TOKEN permissions to the minimum required.

## Release artifacts

The workflow .github/workflows/platform-build.yml publishes:
- thien-menh-web-<commit> website bundle artifact.
- thien-menh-android-debug-<commit> debug APK artifact.
- ghcr.io/vaw-09/thien-menh-server:<commit> API container image.

Debug APKs are for device testing. A production release needs a signing keystore stored as an encrypted secret/file secret, Play App Signing configuration, versioning, signing verification and a release workflow. The repository must not contain the keystore.


## Edge and host hardening checklist (no Cloudflare)
- Confirm the hosting provider performs upstream L3/L4 mitigation before traffic reaches the VPS and explicitly supports game/UDP filtering if UDP is introduced.
- For game protocols, prefer protocol-aware game DDoS profiles over assuming a generic web WAF protects a game socket.
- Keep origin addresses private where the provider architecture allows; restrict origin ingress to protected ingress/gateway addresses.
- Firewall default-deny; expose only protected HTTPS and the exact game transport ports. Never expose database or management ports.
- Terminate TLS at the trusted ingress; configure exact trusted proxy hops and exact CORS origins.
- Enforce connection caps, header/body limits, request/idle timeouts and per-route quotas.
- WebSocket/UDP must use authenticated session binding, message size/schema checks, sequence numbers, heartbeat deadlines and per-account/per-IP message budgets.
- Alert on bandwidth saturation, packet drops, connection churn, latency, CPU, memory, queue depth, 4xx/5xx and database lock contention.
- Run a DDoS incident drill with the hosting provider before public launch.

Application rate limits cannot stop volumetric attacks when the upstream link is saturated. No mitigation provider can promise immunity from every attack; verify scope, capacity, regional coverage and escalation response contract before production.
