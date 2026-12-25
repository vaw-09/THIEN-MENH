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
- [x] V7 renderer movement input, server snapshot reconciliation, procedural fallback attack/skill/dodge events and AnimationMixer hooks are connected in the renderer prototype.\n- [ ] Browser E2E tests, real rigged GLB animation review and network fault tests.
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
- [x] V7 renderer adapter connects the Three.js scene/player transform to the six-region loader, movement snapshots and server-authoritative region teleport prototype.
- [ ] Add terrain/foliage LOD, occlusion, navigation, collision and real-device memory tests.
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

The repository now contains a dedicated 20 Hz WebSocket simulation prototype, a patched V7 Three.js renderer adapter for movement/snapshots/animation events, server-authoritative six-region travel, GLB region streaming, adaptive graphics profiles, Android 1K texture packaging, and a Blender artist-delivery validator. These are functional engineering foundations, not evidence of professional AAA sculpt quality, real performer mocap, MMO-scale throughput or a fully server-authoritative combat system. The online APK still requires the real HTTPS server origin and physical-device verification.

## Domain and APK build gate

- [x] Nginx HTTPS/WSS example and repository variable instructions are available in `docs/ANDROID_BUILD.md` and `ops/nginx/example-game-server.conf`.
- [ ] A real controlled domain, DNS A/AAAA records, provider VPS, TLS certificate, firewall rules and `TM_ANDROID_SERVER_URL` Actions variable have been supplied and verified.
- [ ] A rebuilt remote-origin APK has passed login, session-cookie, API, WSS movement and reconnect QA on a physical Android device.
