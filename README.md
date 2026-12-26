# THIEN-MENH — The Immortal Path

Engineering release V11: Canvas portal, authenticated lobby, 20 Hz dedicated simulation prototype, region-streaming hooks, adaptive mobile profiles, artist validation and optimized Android build pipeline.

## Implemented

- Beta admission is atomically capped at 100 registered accounts by default. GET /api/beta/status publishes capacity and available seats. Existing accounts can still log in when beta registration is full.
- Anti-cheat telemetry records forged combat payloads, sequence replays and action flooding. Repeated severe signals can trigger a temporary 60-second combat restriction, not an irreversible account ban. Players can review their own events at /api/account/security; admins can inspect /api/admin/anti-cheat.
- Movement displacement is calculated from server elapsed time and a fixed speed cap; client-provided durationMs cannot grant extra movement.
- Safe self-healing checks SQLite integrity at startup and performs bounded maintenance every five minutes. It expires stale encounters, prunes expired loot and stale sessions, retains 90 days of anti-cheat events and checkpoints WAL. If integrity check fails, the server refuses to rewrite player data.
- Run npm run self-heal -- --check for a health check or npm run self-heal for safe cleanup.
- Run npm run load-test:100 for 100 concurrent virtual-user probes. To test authenticated player reads, supply a protected JSON file containing 100 distinct session-cookie strings through BETA_LOAD_TEST_COOKIES_FILE. Without those cookies, the test probes public health/beta endpoints only; it does not prove 100 concurrent in-game players.
- CI creates a binary TPAK archive with a unique 4096-byte-aligned offset, length, exclusive end offset and SHA-256 for every model and texture.
- Original procedural generator creates 14 stylized GLB review proxies and two 4096×4096 procedural PBR texture sets. Open /aaa-assets/preview.html to inspect models.
- The third-party provenance and license ledger is docs/ASSET_PROVENANCE_AND_LICENSES.md.

## Honest asset status

Generated GLBs are original procedural blockout meshes, and the 4K maps are procedural source textures. They are not professional high-poly sculpting, final deformation topology, facial/body rigs, real performer mocap, final hand-authored surfacing or a streamed AAA open world. Quaternius provides CC0 humanoid base models and CC0 retargetable animation libraries; those external files must be acquired and recorded with exact licenses before integration.

## Generate local art review pack

Requires Python 3.12:

pip install -r requirements-3d.txt
python scripts/generate_aaa_assets.py
python scripts/build_asset_pack.py
python scripts/verify_asset_pack.py

## Beta deployment

The application cap is 100 registered accounts, not a guarantee of 100 simultaneous stable players on an unmeasured VPS. Deploy to staging with persistent storage, prepare 100 distinct sessions, run the authenticated load test, then inspect CPU, RAM, disk IOPS, bandwidth, p95 latency, errors and SQLite lock contention. For larger multiplayer service, migrate to PostgreSQL/Redis and dedicated simulation workers.

No Cloudflare integration is used.


## Canvas login portal and lobby

The home page now includes a responsive HTML Canvas 2D scene, secure login/registration, account-backed character selection, XP/realm/kill stats and a verified world-entry flow. The scene is procedural code rather than a supplied image; it draws moonlight, mountain layers, a sect gate, sword-light and embers. Credentials remain in the form only; sessions use the server's HttpOnly cookie.

## Android Termux

On Termux, run `pkg update && pkg upgrade`, install Git, clone the repository, then run `bash scripts/termux-install.sh`, `bash scripts/termux-doctor.sh` and `bash scripts/termux-start.sh`. Open `http://127.0.0.1:8787` locally. See `docs/TERMUX.md` for Node LTS, native module build and backup notes. Termux can run the API and simulation prototype for local/private testing. For a public domain, use the documented VPS SSH reverse tunnel in docs/TERMUX.md; the phone itself is still not a reliable 24/7 MMO host.

## Real-time simulation prototype

The dedicated WebSocket process is now available as `npm run start:simulation`. It authenticates existing HttpOnly sessions and verifies character ownership against the same SQLite database as the API, runs a 20 Hz server movement tick, validates monotonic input sequence numbers, caps message rates, and only sends snapshots to nearby players. The world is still a bounded 3×2 greybox region prototype; this is not a production MMO cluster. It does not yet persist positions, simulate authoritative multiplayer combat/PvP, use PostgreSQL/Redis, or support multi-region failover.

For local development, run `npm start` and `npm run start:simulation` in two Termux sessions, or use `bash scripts/termux-start.sh` to start both. Production should run both processes in private containers behind a TLS reverse proxy; expose only HTTPS and WSS, never the raw simulation port.

## Streaming and graphics runtime

The game loader now injects the adaptive quality selector, a GLTF region-streaming manager and the MMO WebSocket client with the server CSP nonce. `window.THIEN_MENH_WORLD_STREAM` accepts the active Three.js scene and GLTFLoader; it streams the six manifest regions around the player and unloads distant chunks. The V7 patcher now exposes the Three.js scene, player, camera, renderer and GLTFLoader to the bridge. The bridge streams region chunks, sends movement intent, reconciles authoritative snapshots, maintains remote avatar stand-ins and drives AnimationMixer when imported GLBs contain named clips. A Canvas minimap and world-content panel are injected with the CSP nonce. The quality profiles remain device-adaptive.

Generated GLBs remain procedural greybox/review models, not final sculpted art. See `docs/ARTIST_MOCAP_DELIVERY.md` and `assets/production/README.md` for the high-poly, retopology, face/hair/cloth rig, performer consent, mocap cleanup and export gates. Real artist sculpts and actor performance takes are not fabricated or claimed as complete.

## Android debug APK

The Android workflow now generates a 1K WebP mobile bundle, excluding desktop 4K source textures, then builds and verifies a Capacitor 9.2.1 debug APK. Set the repository Actions variable `TM_ANDROID_SERVER_URL` to the public HTTPS origin (for example your own game domain) to bind the APK to the live portal/API. Without this variable, the artifact is a bundled preview shell and cannot authenticate to a backend that is not running inside the phone. Debug APK is for testing, not a Play Store release; signing/release hardening is a separate release task.

## Production server

Use `docker compose -f ops/compose.yml up --build` after preparing a production `.env`, joining the TLS reverse proxy to the same Docker network and applying `ops/nginx/thien-menh-server-snippet.conf`. The API and simulation share persistent SQLite data for the current prototype. Keep port 8790 private; the proxy forwards only `/ws` to the simulation container.

## Renderer V11 — 3D runtime bridge

The verified V7 HTML game is now patched at load time (after GZIP and SHA-256 verification) by `public/runtime/v7-patcher.js`. The patcher adds the shared GLTFLoader, correct generated GLB paths, six-region Canvas map, server-authoritative region travel, a compact `window.THIEN_MENH_RENDERER` adapter and animation-state events. `renderer-bridge.js` connects the Three.js scene/player to the world-stream manager and WebSocket movement/snapshot protocol.

Client world coordinates are translated to server coordinates by an offset of 16 metres in X and Z. The six allowed server region centres are Thanh Vân (16,16), Vân Hải (16,48), Thượng Cổ (48,16), U Minh (48,48), Long Uyên (80,16) and Huyền Thiết (80,48). Region GLBs are chunk-local meshes positioned by the manifest origin, so their tile bounds match the renderer coordinate system.

The generated GLBs are still detailed procedural review/blockout assets. They are not high-poly artist sculpts, do not contain final deform skeletons or facial blendshapes, and do not contain real performer motion-capture clips. A rigged GLB with named clips can be loaded into the AnimationMixer bridge after it passes the Blender artist validator and human art review.

## Domain and online APK

See [docs/ANDROID_BUILD.md](./docs/ANDROID_BUILD.md) and [ops/nginx/example-game-server.conf](./ops/nginx/example-game-server.conf). Use one controlled HTTPS origin for the web portal and APK; Nginx forwards `/` to the API/web process and `/ws` to the private simulation process. Set `TM_ANDROID_SERVER_URL` in GitHub Actions Variables and rebuild. No real DNS domain or VPS endpoint is hardcoded in this project.


## World content catalogue and minimap

`public/data/world-content-v1.json` defines six region identities, bosses, enemy families, NPCs, quest concepts, sword skills, pets, mounts, shop categories and event concepts. `public/runtime/content-hud.js` draws a live Canvas minimap in the upper-left corner and exposes the catalogue panel. These are content definitions and UI, not a claim that the shop, quest rewards, pet ownership or timed events are already implemented as secure server transactions. Those systems must be made authoritative and tested before virtual currency or purchases are enabled.

## Termux public online mode

Run `bash scripts/termux-configure-online.sh` after installation to set the real HTTPS domain and VPS SSH target. On the VPS, configure `ops/nginx/termux-reverse-tunnel.conf`; in one Termux session run `bash scripts/termux-start.sh`, and in another run `bash scripts/termux-tunnel.sh`. DNS points to the VPS public IPv4, not the phone: mobile carrier CGNAT usually prevents inbound access to the handset. The tunnel keeps API and simulation bound to loopback. Do not publish raw ports 8787/8790.


## V12 — verified Termux updates and client synchronization

The Termux start command now launches a supervisor and a GitHub-main watcher. The watcher only fast-forwards a clean checkout, refuses dependency/lockfile changes that would need native Termux rebuilds, creates an encrypted SQLite backup when a database exists, and runs the secret scan, game-source verification and full test suite before asking the supervisor to restart API + simulation. A failed test rolls the source tree back to the prior commit. The API exposes a no-cache build identifier; connected browser clients poll it and show a reload prompt after a verified server update. The service worker cache key is versioned for this release.

This is a controlled code/asset update path, not an automatic production deployment for every possible dependency migration. Updates that change package dependencies are deliberately deferred for a manual Termux install/rebuild. The watcher requires a clean Git clone on the `main` branch and a valid encrypted-backup key.

**Single-address LAN note:** the existing Android Termux services use API port 8787 and simulation port 8790. A bare `http://192.168.1.13` requires a TCP port-80 reverse proxy. Standard non-root Termux cannot bind ports below 1024; configure a router/LAN proxy or a hardened root-level redirect. The private IP is reachable only from the same routed private network, not from arbitrary Internet connections.

## V13 — multiplayer presentation and Termux reliability

The V13 branch extends the 20 Hz server snapshots with server-derived facing and idle/walk/run states. The Three.js bridge interpolates remote rotation and position, uses SkeletonUtils for rig-safe avatar cloning, and reuses available GLB animation clips. The combat controls now forward only server-confirmed action results to the renderer's animation/feedback bridge. Region streaming limits concurrent GLB loads and applies a device texture-anisotropy budget. Renderer initialization uses ACES filmic tone mapping and sRGB output.

Termux Doctor now skips .env checks that cannot run before node_modules exists, avoiding misleading cascaded dotenv failures. The installer validates or generates a private 256-bit backup key, preserves a valid existing key, and refuses to rotate an invalid key when encrypted backups exist. See docs/AAA_ASSET_PIPELINE.md for the artist-owned AAA asset intake/export gates. The generated models remain procedural review proxies until production artist deliveries are reviewed and accepted.

## V14 — npm 12 and Android native-addon recovery

The Termux installer now targets Node.js 24.15+ and npm 12+, explicitly denies third-party install hooks for the pinned Argon2/better-sqlite3 versions, and runs a tracked native builder. It probes the packaged binaries first, builds only missing Android/Termux addons with the pinned node-gyp 13.2.0 and local Node headers, uses no more than two compiler jobs, and verifies SQLite plus Argon2id before setup passes. The obsolete `--build-from-source` npm flag and deprecated `npm_config_*` build variables have been removed. See `docs/TERMUX.md` for recovery commands; run them from the existing `~/THIEN-MENH` checkout rather than cloning over it.


## Neocities website and Termux game hosting

The project includes a static Neocities publishing workflow and a first-party PKCE login bridge for the Android Termux game server. See [docs/NEOCITIES_TERMUX.md](docs/NEOCITIES_TERMUX.md) for the current `cotatcabeta.neocities.org` deployment profile, VPS reverse tunnel and required GitHub Actions settings.


## Neocities manual upload package and separate API

See [docs/NEOCITIES_UPLOAD_PACKAGE.md](./docs/NEOCITIES_UPLOAD_PACKAGE.md) for the downloadable ZIP workflow, exact manual upload steps for `cotatcabeta.neocities.org`, the static-file boundary, and how the separate Node.js API + WebSocket simulation run on Termux behind a public HTTPS reverse tunnel. The Platform Build now publishes a `THIEN_MENH_NEOCITIES_UPLOAD-<commit>` artifact containing a ready-to-extract website ZIP and SHA-256 checksum.
