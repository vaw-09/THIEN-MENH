# Termux — THIÊN MỆNH local server

## Scope

Termux runs the Node API and a separate WebSocket simulation process on Android for local development and trusted private-LAN play. It remains a single-device prototype, not a public MMO host. Android may pause or kill background processes, and mobile uplink or Wi-Fi conditions cannot provide uptime or latency guarantees.

## Install

Install Termux through one official distribution source (F-Droid or Termux GitHub releases). Keep Termux add-ons from the same signing source; do not mix APKs signed by different sources. See https://github.com/termux/termux-app#installation.

## One-command setup

First-time clone (only when the folder does not already exist):

```bash
pkg update && pkg upgrade
pkg install git
git clone https://github.com/vaw-09/THIEN-MENH.git
cd ~/THIEN-MENH
```

For an existing clone, do **not** clone again and do not run project scripts from `~`. Enter the repository and fast-forward it:

```bash
cd ~/THIEN-MENH
git pull --ff-only origin main
bash scripts/termux-install.sh
bash scripts/termux-doctor.sh
bash scripts/termux-start.sh
```

If `~/THIEN-MENH` already exists but is not a Git checkout, do not delete or overwrite it blindly; preserve it and clone into a different, empty directory first.

Default Termux configuration binds only to 127.0.0.1:8787 and 127.0.0.1:8790. Open http://127.0.0.1:8787 in Chrome on the same device.

## Node.js and native addons

The Termux native build requires Node.js >=24.15 and npm >=12. Argon2 and better-sqlite3 are native modules. Termux is Android, not glibc Linux, so desktop prebuilds may not exist. The project explicitly denies third-party install hooks for these two packages using npm's pinned `allowScripts` policy, then `scripts/termux-build-native.mjs` tests for a working prebuilt binary and compiles only missing addons with the project's pinned node-gyp 13.2.0, Termux Node headers, the `llvm` archiver toolchain (`llvm-ar` or `ar`) and `lld`, with a two-job limit. Recent Termux repositories replaced the old `binutils-is-llvm` package with `llvm`/`lld`. It does not use the removed `npm install --build-from-source` CLI flag or deprecated `npm_config_*` environment variables. The installer then verifies SQLite and Argon2id imports. It also validates `BACKUP_ENCRYPTION_KEY`; when the key is absent/placeholder and no encrypted backup exists, it generates a private 256-bit key in `.env` (mode 0600). If encrypted backups already exist, it refuses to rotate an invalid key so those backups are not silently orphaned. Do not remove these security dependencies or substitute insecure authentication/storage if a build fails.

## Operations

- `scripts/termux-doctor.sh`: runtime, toolchain, native module, secret scan, manifest and SQLite checks.
- `scripts/termux-start.sh`: starts a supervisor, API and simulation; the supervisor checks GitHub `main`, applies only fast-forward code/asset updates after encrypted DB backup, secret scan, game verification and tests, then restarts both services. Clients are notified to reload. Updates that change dependencies are deferred for manual installation. It uses the optional Termux wake lock when installed.
- `scripts/termux-backup.sh`: creates an AES-256-GCM encrypted database backup using the key held in private `.env`.
- `scripts/termux-configure-lan.sh`: binds the two services to one private Wi-Fi IPv4 and configures the exact HTTP Origin allowlist.
- `scripts/termux-configure-online.sh`: configures the real HTTPS origin and creates private SSH tunnel settings.
- `scripts/termux-tunnel.sh`: opens SSH reverse forwards from a VPS to the phone's loopback API and simulation ports.
- Database: `data/thien-menh.sqlite`; backups: `backups/`.

## Play with friends on the same Wi-Fi (LAN)

After installing, configure the phone's private Wi-Fi address once:

```bash
bash scripts/termux-configure-lan.sh
# Enter 192.168.1.13 when prompted
bash scripts/termux-doctor.sh
bash scripts/termux-start.sh
```

The configurator binds both API and simulation only to the exact private address entered (not to 0.0.0.0), sets the exact CORS/Origin allowlist and selects development HTTP mode for LAN play. Friends connected to the same trusted Wi-Fi open:

The current portal is `http://192.168.1.13:8787`; the WebSocket connects automatically through the configured simulation port. The GLB/PBR source assets are generated build outputs and are not committed as large binary files. For local 3D asset generation, install the Python toolchain with `python -m pip install -r requirements-3d.txt`, then run `npm run assets:generate` (and `npm run assets:pack` to verify the distributable archive). If the Android/Python toolchain cannot compile a package, use the CI-produced web/asset artifact rather than weakening the renderer or replacing GLB assets with unverified downloads. A bare `http://192.168.1.13` requires TCP port 80. Standard non-root Termux apps cannot bind privileged ports below 1024. To use the bare URL, configure a trusted router/LAN reverse proxy on port 80 to forward to the phone API port, or use a rooted device with a separately hardened port-forward rule. Do not run the full Node game server as root. The start script reports this constraint rather than pretending port 80 is active.

All players need separate accounts and characters. Keep the Termux process running. Router/AP client isolation must be disabled, both devices must be on the same LAN, and the phone's IP must remain stable; reserve 192.168.1.13 in the router's DHCP settings. If the phone receives a different address, rerun the configurator with that address.

**Security boundary:** LAN mode uses HTTP and is intended only for a trusted home/private Wi-Fi network. Do not use it on public Wi-Fi, reuse important passwords, or forward ports 8787/8790 from the router to the Internet. Use the HTTPS VPS reverse tunnel for friends outside the same LAN. Switching to online mode with `bash scripts/termux-configure-online.sh` clears the LAN-mode marker and restores loopback-only server binds.

## Public domain — VPS reverse tunnel

A phone SIM/mobile uplink commonly sits behind carrier NAT/CGNAT. Its reported public IP is not proof that inbound TCP ports are reachable. Do not point a public DNS record at a guessed phone IP or expose the Node ports directly.

Recommended topology:

    Player / APK
       | HTTPS + WSS :443
       v
    game.your-domain.tld -> VPS public IPv4 -> Nginx + TLS
                                          | SSH reverse tunnel
                                          v
                             Termux 127.0.0.1:8787 (API)
                             Termux 127.0.0.1:8790 (WebSocket)

1. Point the domain A record to the VPS public IPv4. Keep 8787/8790 private.
2. On the VPS, install Nginx and Certbot. Allow inbound 80/443 and SSH; allow SSH remote forwarding. Obtain the TLS certificate.
3. On Termux, run `bash scripts/termux-configure-online.sh`. Enter the real domain and VPS SSH target. This sets production cookies, exact CORS/Origin allowlist, one trusted proxy hop and loopback-only binds in private `.env`.
4. Copy `ops/nginx/termux-reverse-tunnel.conf` to the VPS, replace `game.example.com` and certificate paths, run `nginx -t`, then reload Nginx.
5. Open Termux session A: `bash scripts/termux-start.sh`.
6. Open Termux session B: `bash scripts/termux-tunnel.sh`. Verify the VPS SSH host key; prefer SSH public-key authentication.
7. Open `https://your-domain.tld`. The API and WebSocket use the same origin; Nginx forwards `/ws` to the private simulation port.

The reverse tunnel is outbound from the phone and can work even when the carrier blocks inbound connections. It requires a VPS with a public IP; DNS points to that VPS, not to the phone. No Cloudflare integration is used.

## Limitations

Android background management can stop the server. Native addon compilation, performance and memory depend on the device. The simulation process reads the same SQLite session/character database in read-only mode; the API remains the only writer. This prototype is still single-host/single-instance and has no distributed presence, PostgreSQL/Redis, durable world positions, authoritative WebSocket combat/PvP or failover. Thermal throttling, mobile uplink and process scheduling make Termux unsuitable for public 100-player uptime or latency guarantees.

A real-device install, native compilation, multiplayer test with at least two devices and thermal/memory test are required before claiming stability on a particular phone.


## npm 12 / Android native build recovery

The old `npm install --build-from-source` option is not accepted by npm 12. Do not add `npm_config_build_from_source`, `npm_config_nodedir` or `npm_config_python` to your environment. The installer uses npm 12's reviewed `allowScripts` policy and calls the project's native builder directly with explicit `--nodedir` and `--python` arguments. The builder first tries the packaged prebuilds, then compiles only the missing addon, limiting parallel compilation to two jobs to reduce memory and thermal load.

If a previous install stopped with `EUNKNOWNCONFIG`, no Node dependencies were installed by that attempt. Update the existing clone with `git pull --ff-only origin main`, then rerun `bash scripts/termux-install.sh` from inside `~/THIEN-MENH`. Do not delete `.env`, `data/` or `backups/`; the installer preserves existing player data and the backup key. The LAN configurator can be run after installation, but do not repeat it unless the phone's Wi-Fi IP has changed.

Argon2 uses the package's published N-API 8 target during a Termux source build. `better-sqlite3` 13 is compiled with its `force_build=1` GYP variable. Both values are passed through `GYP_DEFINES`; they are not sent as npm or node-gyp command-line flags. The script does not assume `llvm-ar` exists: it selects the Termux LLVM archiver when available and otherwise uses `ar` from the installed toolchain.

## Runtime startup and LAN troubleshooting

The service runner starts `node server.js` and `node simulation-server.js` directly so the PID and exit status refer to the actual Node processes. Before binding LAN ports, it checks that the configured private IPv4 is still assigned to the phone. If the phone received a new DHCP address, reconnect to the intended Wi-Fi and run `bash scripts/termux-configure-lan.sh` with the current address. If startup fails, the runner prints the last 80 lines of the relevant service log:

- API startup: `logs/api.log`
- Simulation startup: `logs/simulation.log`

Do not delete the player database or `.env` to troubleshoot a refused connection. A browser `ERR_CONNECTION_REFUSED` means no process accepted that TCP connection on the selected address/port. The correct LAN portal includes `:8787`; `:8790` is the WebSocket simulation endpoint. The browser's “not secure” notice is expected for private-LAN HTTP and is separate from a refused TCP connection. Use LAN mode only on a trusted private Wi-Fi network; use the HTTPS VPS tunnel for public access.

## Network latency and responsiveness

The simulation remains a 20 Hz authoritative movement loop. Its timer now uses a monotonic deadline to limit cumulative timer drift when Android briefly pauses JavaScript. The renderer sends changed movement input at up to 20 Hz while a character is moving and does not send repeated idle packets. The WebSocket client measures round-trip time with a lightweight application ping every 2.5 seconds and displays the smoothed RTT beside the multiplayer status. The server permits the 20 Hz movement stream plus occasional ping/action messages while retaining per-connection rate limits. World snapshots remain at 10 Hz to avoid doubling bandwidth and heat on a phone-hosted server.

Displayed RTT is the measured network round trip between that browser and the simulation process; it is not a promise of low Internet ping. Code can reduce local scheduling and input delay, but cannot remove Wi-Fi interference, router queueing, ISP/mobile carrier routing, distance to a VPS, Android thermal throttling or background process suspension. For same-LAN play, keep both devices on the same 5 GHz Wi-Fi where available, avoid downloads/streaming during play, keep the phone cool and plugged in, and disable router/AP client isolation. For players outside the home network, host the public endpoint on a VPS geographically close to most players and use HTTPS/WSS; tunnelling from a phone over mobile uplink is not a low-latency public MMO topology.

When investigating high RTT, compare the in-game RTT on two devices on the same Wi-Fi, then compare it with a device on a different network. If only off-LAN players are slow, the uplink/route is the likely bottleneck; moving the simulation to a nearby VPS is the meaningful fix. If same-LAN RTT is also high, inspect Wi-Fi signal/channel congestion, router load and phone thermal/battery restrictions before raising tick or snapshot rates.

## Dùng IPv4 public của VPS không cần mua domain

Có thể dùng URL dạng `https://PUBLIC_VPS_IPV4` thay cho domain, nhưng IPv4 đó phải được cấp cho VPS và nhận được kết nối Internet đến TCP 80/443. Không dùng IP Wi-Fi/cục bộ của điện thoại.

- `192.168.1.13`, `192.168.1.2`, toàn bộ `192.168.0.0/16`, `10.0.0.0/8`, `172.16.0.0/12` là IP private; không thể làm public origin.
- `100.64.0.0/10` là Shared Address Space thường dùng cho CGNAT; cũng không phải endpoint public.
- Một IP xuất hiện trong `ip addr` hoặc `networkInterfaces()` chưa chứng minh bạn sở hữu nó hoặc người ngoài có thể kết nối inbound. IP đó có thể thuộc VPN/interface ảo.
- Điện thoại vẫn tạo SSH reverse tunnel đi ra VPS. VPS mới là cổng public; API và simulation trên điện thoại tiếp tục chỉ bind `127.0.0.1`.

### Cấu hình

1. Chuẩn bị VPS Linux có IPv4 public tĩnh. Mở TCP 80, 443 và SSH ở firewall của nhà cung cấp/VPS. SSH server phải cho phép TCP remote forwarding. Không mở trực tiếp 8787/8790 của điện thoại.
2. Trên VPS cài Nginx và Certbot 5.4 trở lên. Tạo thư mục webroot ACME `/var/www/html/.well-known/acme-challenge`; trước khi cấp certificate, cấu hình tạm Nginx port 80 để phục vụ `/.well-known/acme-challenge/` từ `/var/www/html`.
3. Trên VPS, thử cấp IP certificate tại staging trước:

```bash
sudo certbot certonly --staging --webroot --webroot-path /var/www/html \
  --preferred-profile shortlived --ip-address PUBLIC_VPS_IPV4
```

4. Khi staging thành công, chạy lại không có `--staging`, thêm deploy hook để Nginx nạp certificate mới sau mỗi lần renew:

```bash
sudo certbot certonly --webroot --webroot-path /var/www/html \
  --preferred-profile shortlived --ip-address PUBLIC_VPS_IPV4 \
  --deploy-hook "systemctl reload nginx"
```

Let's Encrypt IP certificates có thời hạn khoảng 6 ngày; cần bật và kiểm tra tự động gia hạn Certbot. Certbot hiện lấy được IP certificate nhưng việc cài vào Nginx phải cấu hình thủ công. File thường nằm ở `/etc/letsencrypt/live/PUBLIC_VPS_IPV4/fullchain.pem` và `privkey.pem`. Xem hướng dẫn chính thức: https://letsencrypt.org/2026/03/11/shorter-certs-certbot

5. Sao chép `ops/nginx/termux-reverse-tunnel-ip.conf` lên VPS; thay mọi chuỗi `PUBLIC_VPS_IPV4` bằng đúng IPv4 public của VPS. Bật cấu hình, chạy `sudo nginx -t` rồi `sudo systemctl reload nginx`.
6. Trên Termux, từ repo `~/THIEN-MENH`, chạy `bash scripts/termux-configure-online.sh`. Ở câu hỏi đầu nhập IPv4 public của VPS (không nhập IP điện thoại); ở SSH target nhập `user@PUBLIC_VPS_IPV4`. Script tự từ chối dải private, CGNAT và dải reserved; nó không thay đổi `.env` cho tới khi kiểm tra endpoint và SSH target xong.
7. Termux phiên A chạy `bash scripts/termux-start.sh`; phiên B chạy `bash scripts/termux-tunnel.sh`. Người chơi ở bất kỳ mạng nào truy cập `https://PUBLIC_VPS_IPV4`.

IP public của VPS có thể thay đổi nếu không phải static/reserved. Khi đổi IP, cần cấp lại certificate, cập nhật Nginx và chạy lại cấu hình online trên điện thoại. Có domain riêng trỏ tới VPS thường thuận tiện hơn cho việc đổi nhà cung cấp.


## Neocities static website + custom domain

For the complete split-hosting deployment (Neocities website, custom apex domain, separate HTTPS API/WSS subdomain, GitHub Actions publishing and Termux reverse SSH tunnel), follow [NEOCITIES_TERMUX.md](NEOCITIES_TERMUX.md). Do not upload the Node server or database to Neocities: only the static `public/` bundle belongs there. The API domain must be a subdomain of the website domain so the production session cookie remains same-site.
