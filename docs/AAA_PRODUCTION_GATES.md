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
- [x] Single-process simulation prototype: fixed 20 Hz server tick, bounded authoritative movement and world bounds (no collision solver or multi-worker sharding yet).
- [x] WebSocket gateway prototype: HttpOnly session + character ownership authentication, Origin allowlist, strict frame/sequence validation, rate budget and heartbeat.
- [ ] Production simulation workers, collision/navmesh, persistence, horizontal scaling and multi-region failover.
- [ ] Wire the V7 player movement/animation controller to window.THIEN_MENH_MMO; browser E2E and network fault tests.
- [ ] Client prediction/reconciliation and latency-aware hit validation.
- [ ] Replay logs, anti-cheat telemetry, abuse review and load tests.
- [ ] Multi-region matchmaking, failover and recovery drills.

## Gate C — AAA character and creature production
- [x] Artist handoff specification, performer consent/licensing checklist, Blender structural validator and export path are in docs/ARTIST_MOCAP_DELIVERY.md.
- [ ] Real artist sculpt projects, actor-captured/licensed mocap takes, final rigs and signed visual review evidence.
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
- [x] Six-region world manifest and GLTF streaming/unload manager prototype.
- [ ] Connect streaming manager to the real V7 Three.js scene/player transform; add terrain/foliage LOD, occlusion, navigation and real-device memory tests.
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

## Current V11 engineering evidence

The repository now contains a bounded WebSocket simulation prototype and its deterministic core tests, a six-region manifest/streaming module, adaptive quality profile API, Android 1K texture packaging, and a Blender artist-delivery validator. These are engineering foundations, not evidence of final art quality, working in-engine streaming, MMO-scale throughput or production combat. The mobile APK needs a configured HTTPS server origin to log into the cloud backend.
