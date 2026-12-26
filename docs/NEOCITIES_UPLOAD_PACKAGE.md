# THIÊN MỆNH — Manual Neocities upload package and separate game API

## What this package contains

The workflow creates two downloadable artifacts from the same verified build:

- `thien-menh-neocities-<commit>`: the expanded static site directory.
- `THIEN_MENH_NEOCITIES_UPLOAD-<commit>`: a ZIP ready to extract and upload manually, plus `SHA256SUMS.txt`.

The ZIP contains the generated contents of `dist/neocities/` at its root. Upload the *contents* of the extracted folder to the root of the Neocities site `cotatcabeta`; do not upload the ZIP itself as the website.

The site build starts from `public/`, copies browser-delivered files and generated game assets, and writes `runtime/config.js` for the chosen website/API origins. It intentionally does not copy the whole Git repository.

## Upload manually

1. Open the latest successful **THIEN-MENH Platform Build** run in GitHub Actions.
2. Under Artifacts, download `THIEN_MENH_NEOCITIES_UPLOAD-<commit>`.
3. Extract the downloaded artifact ZIP; inside it is `THIEN_MENH_NEOCITIES_UPLOAD.zip` and `SHA256SUMS.txt`.
4. Extract `THIEN_MENH_NEOCITIES_UPLOAD.zip`.
5. Upload every file and subfolder inside that extracted folder to the root of `https://cotatcabeta.neocities.org`, preserving paths such as `runtime/config.js`, `game-v7/`, `assets/`, and `aaa-assets/`.
6. Do not create an extra nested folder around `index.html`; `index.html` must be at the site root.
7. Open the website and hard-refresh/clear its cached service worker if the old build remains visible.

## Which repository files belong on Neocities?

Only browser-facing, generated static files from `public/` belong in the upload package: HTML, CSS, JavaScript modules, JSON manifests/configuration, XML/text metadata, images, fonts, and generated game assets. Neocities' free-site allowlist includes common extensions such as `.html`, `.htm`, `.txt`, `.js`, `.css`, `.md`, `.json`, `.xml`, `.py`, `.mjs`, `.glb`, `.gltf`, `.wasm` is not on the free-site allowlist, and other listed formats. Always check Neocities' current allowed-file-types page before uploading unusual extensions.

A file extension being accepted does not mean Neocities executes it. In particular, `.py`, `.js` used as browser code, and other source files are only static downloads/contents; Neocities does not run Python, Node.js, SQLite, Express, or the game server. This package therefore does **not** publish server source, Python asset-generation scripts, dependency folders, Git metadata, `.env`, databases, backups, private keys, or credentials. Publishing those would expose implementation details and potentially player data/secrets.

## The separate THIÊN MỆNH game API

The game's API is already implemented in the repository's `server.js`; the real-time simulation/WebSocket service is `simulation-server.js`. They run on the Android Termux device, not on Neocities. The browser site calls the API using the generated `runtime/config.js`:

- Website: `https://cotatcabeta.neocities.org`
- API: `https://<YOUR_PUBLIC_API_HOST>`
- WebSocket: `wss://<YOUR_PUBLIC_API_HOST>/ws`

For the current supported production setup, a VPS provides a stable HTTPS hostname/IP and Nginx TLS termination. Termux initiates an outbound SSH reverse tunnel; the app and simulation stay bound to phone loopback:

- VPS `127.0.0.1:18787` → Termux `127.0.0.1:8787` (Express API)
- VPS `127.0.0.1:18790` → Termux `127.0.0.1:8790` (simulation/WebSocket)

Ports 18787 and 18790 must never be publicly exposed. Only HTTPS 443 and the secured SSH ingress should be public. The API origin must be a different origin from the Neocities website origin.

After the public HTTPS API endpoint and reverse proxy are ready:

1. Set GitHub Actions Variable `TM_PUBLIC_API_ORIGIN=https://<YOUR_PUBLIC_API_HOST>`.
2. Set Termux `.env` origins through `bash scripts/termux-configure-online.sh`; keep `CORS_ORIGINS` limited to the exact Neocities and API origins and `AUTH_BRIDGE_REDIRECT_ORIGINS` limited to the Neocities origin.
3. Run `bash scripts/termux-start.sh` in one Termux session.
4. Run `bash scripts/termux-tunnel.sh` in another Termux session.
5. Re-run **THIEN-MENH Platform Build**. The generated ZIP now contains the public API and WSS origins in `runtime/config.js`.
6. Upload the new ZIP contents to Neocities, or configure the `NEOCITIES_API_KEY` GitHub Actions Secret to publish automatically.

## Important limitations

- Neocities is the static frontend host, not the API host. Uploading `server.js` or `.py` does not start a backend.
- The Neocities upload API key is only for managing website files. It is not the THIÊN MỆNH game API key and must never be placed in browser files or Termux game configuration.
- A phone on a private/mobile network is not directly reachable from the public Internet. The current supported tunnel script requires a VPS SSH endpoint. A stable public API needs a reachable HTTPS ingress.
- Do not commit `.env`, `data/`, `backups/`, database files, backup encryption keys, SSH private keys, or Neocities API keys.
