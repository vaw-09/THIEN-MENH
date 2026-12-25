# THIÊN MỆNH — The Immortal Path

**Current release: V8 platform foundation (web loader, PWA shell and combat transport bridge).**

THIÊN MỆNH is an original Vietnamese-inspired xianxia action RPG project targeting browser, Android and PC. The repository is the source of truth for game code, server code, security controls, production specifications and CI.

## Current implemented foundation

- V7 Three.js game payload is stored as gzip+base64 chunks in `public/game-v7/`; `public/index.html` now reads the actual manifest format, decompresses the chunks, checks byte counts and SHA-256, then boots the game.
- PWA manifest, SVG app icon and service worker cache only static shell/game chunks. API responses, sessions and player data are never cached by the service worker.
- `public/combat-client.js` exposes `window.THIEN_MENH_COMBAT` for session-aware combat API calls. It uses HttpOnly session cookies and obtains CSRF tokens from the authenticated API; it never stores session tokens in localStorage.
- Server-authoritative HTTP encounters own enemy/player combat state, action sequence, damage, cooldowns, dodge/parry windows, boss phase, XP and loot. The client submits intent only.
- Argon2id password hashing, opaque revocable sessions, role checks, ownership checks, CSRF/Origin protection, rate limits, encrypted backup/restore and secret scanning remain in place.
- GitHub Actions verifies source integrity and security tests, packages the web client, builds an Android debug APK and publishes a server container image.

## Honest production status

This repository is **not yet an AAA finished game or a production MMO**. The current game payload is a vertical slice. The combat bridge is available, but the existing gameplay UI still needs to be wired to its actions and tested in-browser. HTTP action resolution is not a dedicated server tick simulation. The repository does not contain completed professional hero/creature sculpts, facial rigs, mocap libraries, authored 4K PBR sets or a streamed AAA open world.

See:
- `docs/AAA_ART_BIBLE.md` — hero, creature, weapon, boss and world visual direction.
- `docs/AAA_PRODUCTION_ROADMAP.md` — asset and world production milestones.
- `docs/COMBAT_SERVER_AUTHORITATIVE.md` — combat API and multiplayer extension.
- `docs/DEPLOYMENT_AND_SECURITY.md` — deployment and DDoS design without Cloudflare.
- `docs/AAA_PRODUCTION_GATES.md` — measurable acceptance gates.

## Local run

Requires Node.js 26 LTS and build tools for native `argon2` and `better-sqlite3` modules.

```bash
npm install
cp .env.example .env
# Generate a 32-byte backup key and set BACKUP_ENCRYPTION_KEY in .env:
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npm start
```

Open `http://localhost:8787`. Health endpoint: `/api/health`.

## Tests

```bash
npm run security:scan
npm run verify:game
npm test
npm audit --audit-level=high
```

Enable local Git hooks with `git config core.hooksPath .githooks`.

## Deployment

GitHub Actions and GHCR are build/release infrastructure, not a 24/7 game host. Deploy the container to a Linux VPS or managed container service with persistent storage and a provider that offers upstream network DDoS mitigation. No Cloudflare integration is used. SQLite remains single-process only; move to PostgreSQL and Redis before multi-instance service or a large MMO launch.

Never commit secrets, player data, session tokens, backups or signing keys.
