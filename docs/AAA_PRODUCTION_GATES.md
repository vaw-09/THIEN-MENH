# AAA production gates — THIÊN MỆNH

This checklist separates code already present from deliverables that require artists, infrastructure and device testing. A roadmap item is not complete merely because it is documented.

## Gate A — playable vertical slice
- [x] Browser loader matches the gzip+base64 manifest and validates SHA-256 before execution.
- [x] PWA shell and static chunk caching; never cache `/api/*`.
- [x] Session-aware combat transport bridge with CSRF and server sequence numbers.
- [x] CI security/source checks and combat ownership tests.
- [ ] Wire all combat controls, enemy telegraphs, animations and HUD to `window.THIEN_MENH_COMBAT`.
- [ ] Browser E2E tests for login, character selection, combat, loot and reconnect.

## Gate B — authoritative multiplayer
- [ ] Move user/session/character/inventory data from SQLite to PostgreSQL.
- [ ] Add Redis for distributed rate limits, presence and ephemeral queues.
- [ ] Dedicated simulation workers with fixed server tick, authoritative movement and collision.
- [ ] WebSocket gateway with authenticated session binding, message schema limits, replay windows and heartbeat.
- [ ] Client prediction/reconciliation and latency-aware hit validation.
- [ ] Replay logs, anti-cheat telemetry, abuse review and load tests.
- [ ] Multi-region matchmaking, failover and recovery drills.

## Gate C — AAA character and creature production
For each hero, creature and boss:
- [ ] Approved front/side/back/three-quarter concept sheet and silhouette review.
- [ ] High-poly sculpt and approved art review.
- [ ] Retopologized deformation mesh, UVs and baked maps.
- [ ] PBR 4K hero/boss source materials; optimized 1K/2K mobile variants.
- [ ] Full body rig, facial blendshapes, corrective shapes and hair/cloth secondary motion.
- [ ] Mocap or keyframe animation library, retarget cleanup and combat contact polish.
- [ ] GLB/glTF exports, LOD chain, collision proxy and real-device validation.

Required cast: Thiên Mệnh, Nguyệt Ly, Huyền Lang, Lang Vương, Mộc Linh, Thiết Giáp Quy, U Minh Hồ, Phi Thiên Xà and Cửu U Ma Long. Required weapons: Thiên Mệnh Kiếm and Nguyệt Ảnh Kiếm.

## Gate D — open world
- [ ] Approved macro map and region blockouts.
- [ ] Traversal, world streaming, terrain/foliage LOD and occlusion.
- [ ] Dungeon instances, quest/NPC state and server-owned spawn boundaries.
- [ ] Day/night, weather, ambient audio and region-specific VFX.
- [ ] PC high tier and at least two mobile quality tiers measured on real hardware.

## Gate E — operations and DDoS resilience (no Cloudflare)
- [ ] Provider contract confirms upstream L3/L4 mitigation and game protocol coverage where required.
- [ ] Default-deny firewall, protected origin, TLS ingress and no public database/management ports.
- [ ] Shared rate limits, connection caps, message budgets and observability.
- [ ] Off-host encrypted backups, tested restore, incident runbook and DDoS drill.
- [ ] Security review, privacy/retention policy, MFA and account recovery.

## Release rule
Do not label the game AAA, MMO-ready or production-ready until the corresponding gate has evidence: source/build artifacts, asset files, performance captures, security tests and operational drills.
