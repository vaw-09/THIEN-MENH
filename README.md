# THIEN-MENH — The Immortal Path

Engineering release V10: Canvas login portal, authenticated lobby, Termux tooling, beta admission, anti-cheat and asset pipeline.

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

On Termux, run `pkg update && pkg upgrade`, install Git, clone the repository, then run `bash scripts/termux-install.sh`, `bash scripts/termux-doctor.sh` and `bash scripts/termux-start.sh`. Open `http://127.0.0.1:8787` locally. See `docs/TERMUX.md` for Node LTS, native module build and backup notes. Termux is for local/single-process testing, not a reliable 24/7 public MMO host.
