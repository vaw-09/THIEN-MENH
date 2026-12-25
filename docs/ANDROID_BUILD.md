# Android debug build and server connection

## CI output

The platform workflow builds a mobile-specific web root first. It resizes procedural 4K source maps into 1K WebP (or PNG fallback), excludes source 4K maps from the APK bundle, records the bundle manifest and uploads a debug APK plus SHA-256 checksum. Capacitor Android/CLI/Core are pinned to 9.2.1; Java 21 and Node 26 are used in CI.

## Connect the APK to a live game server

The APK does not embed the Node API or MMO simulation process. Set this GitHub repository Actions variable before building:

- Name: `TM_ANDROID_SERVER_URL`
- Value: your public HTTPS portal origin, e.g. `https://game.your-domain.example` (replace with a domain you actually control)

The build writes this HTTPS origin into Capacitor's `server.url`. The website and API then run at the remote origin, and `/ws` must be forwarded as WSS to the private simulation service using the provided Nginx snippet. The server's `CORS_ORIGINS` must contain that exact HTTPS origin. Do not put credentials, query strings or tokens in the URL.

When the variable is empty, the APK is a bundled preview shell. It can display bundled static UI, but login, cloud saves and multiplayer cannot work without a reachable API server. This fallback is intentional; the pipeline does not silently invent a production domain.

## Install

Download the artifact from the successful GitHub Actions Platform Build run, extract it, run `sha256sum -c SHA256SUMS.txt` from the extracted folder, then install `THIEN_MENH_DEBUG.apk` on an Android test device. Enable Android's per-app permission to install unknown apps only for the installer you use; disable it again afterward.

The debug APK is not a Play signing release. Before Play distribution, configure protected upload/signing keys, release build type, privacy/data-safety disclosures, target SDK policy, app links, crash reporting, billing if any and a signed release review.

The bundled MOBILE_BUILD_INFO.json records whether the APK uses `remote-origin` or `bundled-offline-shell`. The APK package does not embed the backend binary in either mode.
