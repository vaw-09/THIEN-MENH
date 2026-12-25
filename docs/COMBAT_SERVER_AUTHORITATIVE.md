# THIÊN MỆNH — Server-Authoritative Combat V1

## Security boundary
The client sends intent only: bounded move direction/time, attack, skill identifier, dodge or parry. It never sends damage, enemy HP, XP, item definitions, rarity, drop probability, kill count, cooldown completion or final coordinates. Server wall-clock time and server-owned encounter state decide outcomes.

## Encounter lifecycle
1. POST /api/game/encounters with {characterId, enemyId} creates an encounter after character ownership and spawn-cooldown checks.
2. GET /api/game/encounters/:id returns only the owning account's snapshot.
3. POST /api/game/encounters/:id/action sends a strict sequence-numbered action. The server rejects replay/out-of-order sequences, excessive cadence, out-of-range hits, illegal skills, insufficient Qi and cooldown violations.
4. Movement is computed from bounded direction and duration; client coordinates are never accepted as authoritative state.
5. The server resolves enemy attack timers, dodge invulnerability, parry windows and boss phase changes.
6. Victory, defeat, XP, enemy cooldown and loot are written in one database transaction. The previous client-reported /api/game/enemies/:enemyId/defeat endpoint returns 410 and cannot mint rewards.

## V1 server rules
- Server-owned profiles for Huyền Lang, Lang Vương, Mộc Linh, Thiết Giáp Quy, U Minh Hồ, Phi Thiên Xà and Cửu U Ma Long.
- Server-owned HP, attack, defence, range, attack cadence, XP, drop chance and respawn cooldown.
- Skill whitelist: sword_qi (Thiên Mệnh), moonlight_arc (Nguyệt Ly), sword_formation (shared).
- One active encounter per character, ten-minute expiry, owner checks, CSRF on mutations, 120 actions/minute per IP and action sequence validation.
- Gear bonuses are read from server inventory/equipment rows, never from request payloads.

## Production multiplayer extension
This is the first authoritative HTTP action layer, not yet a tick-based MMO simulation. Before PvP or large raids, migrate state from SQLite to PostgreSQL plus Redis, run dedicated simulation workers, add server tick scheduling, latency-compensated hit validation, client prediction/reconciliation, replay logs, anti-cheat telemetry, regional matchmaking and load tests. WebSocket/UDP must remain behind provider-level game DDoS filtering with strict per-message budgets.

## Acceptance tests
- Client-reported kills/rewards are rejected.
- Unknown enemy/skill, out-of-range hit, wrong owner, replayed sequence, early cooldown and expired encounters are rejected.
- XP and loot are awarded once, only after server victory.
- Loot claim remains single-use and character-bound.
