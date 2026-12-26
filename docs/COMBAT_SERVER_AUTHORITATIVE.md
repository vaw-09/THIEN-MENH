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

## Dedicated simulation prototype (V2 addition)

A separate `simulation-server.js` process now provides a first real-time transport prototype:
- WebSocket upgrade is limited to `/ws`, bounded frames, explicit Origin allowlist and existing HttpOnly session-cookie authentication.
- The character must belong to the authenticated session owner. Revoked/expired sessions are checked again by the heartbeat and the connection is closed.
- Movement packets carry sequence + direction only. The server validates sequence progression, normalizes diagonal vectors and calculates displacement on a capped 20 Hz tick; client coordinates are ignored.
- Server snapshots use a 72 m area-of-interest radius. Idle input expires, connections and messages are bounded, slow consumers are disconnected and the service exposes a small `/healthz` endpoint.
- The WebSocket client is injected into V7 with the CSP nonce and exposes `window.THIEN_MENH_MMO`. The engine's exact movement/animation callbacks still need to be connected to `move(x,z)`.

Recent renderer integration now carries server-derived facing and idle/walk/run state in AOI snapshots, clones skinned remote avatars with Three.js SkeletonUtils, interpolates remote heading/position, and plays available rig clips. The existing HTTP encounter API also emits only server-confirmed combat animation/feedback events to the 3D bridge; the client still cannot author damage or rewards.\n\nImportant limits: this is one simulation process with in-memory positions and SQLite-backed session checks. It is not yet an MMO production backend: combat/skills/HP/loot are still on the existing HTTP encounter layer, and there is no PostgreSQL/Redis, multi-worker sharding, durable position recovery, rollback, predictive reconciliation, PvP, matchmaking or stress-tested player cap. Do not publish the raw simulation TCP port; place WSS behind the TLS reverse proxy and upstream game-aware DDoS protection.

## V11 renderer and region integration

- The portal now decodes and verifies the V7 gzip payload, then runs a deterministic source patcher before writing the game document. The patcher imports the official Three.js GLTFLoader add-on and exposes a narrow `window.THIEN_MENH_RENDERER` adapter rather than reaching into module-scope variables from an unrelated script.
- The runtime bridge connects the renderer's bounded movement intent to the authenticated WebSocket client, reconciles authoritative snapshots, creates nearby remote-avatar stand-ins and routes combat state events to an AnimationMixer when a genuinely rigged/animated GLB is supplied.
- V7 fallback procedural movement, attack, skill and dodge poses remain available while the imported character is a static proxy. The currently generated GLBs are not rigged or animated.
- World tiles are local-coordinate GLBs. The runtime translates each tile by the region manifest origin relative to the initial server spawn, streams six 32 m regions around the player and releases distant region resources.
- Teleports are server-authoritative region IDs; clients cannot submit arbitrary world coordinates. The server enforces the six allowlisted destinations and a cooldown.
