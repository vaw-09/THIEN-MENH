# THIÊN MỆNH — Immortal Path V7

V7 nâng cấp backend dữ liệu người chơi, xác thực phiên, lưu tiến trình cloud và chống sửa vật phẩm/phần thưởng. Frontend Three.js có điều khiển PC/mobile, bản đồ khu vực, nhiệm vụ, quái, boss, kỹ năng và túi đồ; đây vẫn là vertical slice, chưa phải game AAA production.

Source game đầy đủ có trong gói ZIP tại `src/game-v7.html`; repository GitHub lưu source nén gzip+base64 thành 5 mảnh trong `public/game-v7/`. Loader ghép, giải nén và xác minh kích thước cùng SHA-256 trước khi chạy. CI kiểm tra tính toàn vẹn này và cú pháp các script inline.

## Điểm mới V7

### Bảo mật tài khoản và dữ liệu
- Argon2id cho mật khẩu mới (19 MiB memory, 2 iterations, parallelism 1). Tài khoản V6 dùng bcrypt được tự động rehash sang Argon2id sau lần đăng nhập thành công.
- Session opaque ngẫu nhiên, chỉ lưu hash ở SQLite; cookie HttpOnly/SameSite=Strict, Secure và `__Host-` ở production. Token không còn lưu trong localStorage.
- Logout phiên hiện tại, logout toàn bộ thiết bị, liệt kê/thu hồi phiên, đổi mật khẩu và thu hồi các phiên cũ. Giới hạn tối đa 10 phiên đang hoạt động/tài khoản.
- Role `user/moderator/admin`; tài khoản đăng ký công khai luôn là `user`. API quản trị yêu cầu role admin.
- Các API nhân vật và gameplay giới hạn theo user ID phía máy chủ, ngăn truy cập nhân vật người khác.
- Loot do server tạo, gắn với nhân vật, hết hạn sau 1 giờ và chỉ claim một lần. Inventory/equipment lưu ở SQLite, server xác minh item ownership và slot.
- Enemy IDs nằm trong catalog server; XP, loot, rarity và stats không nhận từ client. Có cooldown từng loại, quota 10 sự kiện/phút và 250/ngày/nhân vật.
- HTTPS bắt buộc ở production, exact-origin allowlist, kiểm tra Origin và CSRF token theo phiên ở mutation, CSP nonce, Helmet, giới hạn body 32 KiB và rate limit riêng cho auth/gameplay.
- Backup SQLite nhất quán, gzip + AES-256-GCM và restore có kiểm tra integrity.
- GitHub Actions kiểm tra secret, tính toàn vẹn source game, cú pháp, test bảo mật và `npm audit`.

### Gameplay cloud
- XP, cảnh giới, số hạ quái, boss đã đánh bại, số loot nhận, túi đồ và trang bị được lưu phía server.
- Khi nhân vật đăng nhập, game tải state server; khi hạ quái, server cấp XP và tạo drop; khi nhặt đồ, server đánh dấu claim một lần; khi trang bị, server xác nhận quyền sở hữu.
- LocalStorage chỉ còn là cache giao diện/offline, không có API nào tin dữ liệu túi đồ client để cấp thưởng.

### Giới hạn chống gian lận
V7 chưa mô phỏng real-time combat hoàn toàn trên dedicated authoritative game server. Client vẫn gửi sự kiện hạ quái, server giới hạn loại quái, cooldown và quota rồi tự tạo phần thưởng. Cách này ngăn sửa trực tiếp item/XP/rarity và giới hạn spam, nhưng chưa chứng minh được từng cú đánh là hợp lệ, chưa kiểm tra chính xác vị trí, aim, damage và skill cooldown ở server. Đọc `docs/SECURITY.md` trước khi mở server công khai.

## Chạy local

Khuyến nghị Node.js 26 LTS (Node 24 LTS cũng tương thích). Cần compiler/build tools nếu platform không có binary phù hợp cho better-sqlite3/argon2.


yarn/pnpm cũng được, nhưng dự án chuẩn hóa bằng npm:

```bash
npm install
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Dán chuỗi 64 ký tự hex vào `BACKUP_ENCRYPTION_KEY` trong `.env`. Khi chạy local, đổi `NODE_ENV=development`, `CORS_ORIGINS=http://localhost:8787`, `TRUST_PROXY_HOPS=0`, đặt `JWT_SECRET` không còn cần ở V7; V7 không dùng JWT. Sau đó:

```bash
npm start
```

Mở http://localhost:8787. API health: `/api/health`.

## Backup / restore

```bash
npm run backup
# Dừng server trước khi restore
npm run restore -- ./backups/thien-menh-<timestamp>.tmbackup
```

Bảo quản `BACKUP_ENCRYPTION_KEY` trong secret manager tách biệt với máy chủ và repository. Không đưa backup vào `public/` hoặc GitHub.

## Kiểm thử

```bash
npm test
npm run verify:game
npm run security:scan
npm audit --audit-level=high
```

GitHub Actions tự chạy các bước này khi push/PR vào `main`. Để chặn secret trước khi commit/push từ máy local, bật hook bằng `git config core.hooksPath .githooks`. Trong môi trường dựng file hiện tại, không tải được npm dependencies do lệnh cài đặt bị timeout; vì vậy kiểm thử end-to-end cần được chạy lại trên GitHub Actions hoặc máy Node 26 có kết nối npm.

## Run in production

- Dùng Node 26 LTS; set `NODE_ENV=production`.
- Đặt `CORS_ORIGINS` thành đúng HTTPS origin, không dùng `*`.
- `TRUST_PROXY_HOPS=1` chỉ khi đúng một reverse proxy đáng tin cậy kết thúc TLS; sửa theo topology thật.
- Bật HTTPS/HSTS, mã hóa volume chứa SQLite, hạn chế filesystem access, bảo vệ biến môi trường bằng secret manager.
- Cấu hình backup hằng ngày sang storage riêng và diễn tập restore.
- Khi chạy nhiều instance, cần shared Redis rate-limit store; memory store hiện chỉ phù hợp một process.
- Bổ sung email verification, password reset, MFA, privacy/retention policy, monitoring, incident response và security review trước khi phát hành công khai.

## Đồ họa và nội dung AAA

Frontend vẫn là vertical slice, chưa phải bản game AAA production. Thiên Mệnh, Nguyệt Ly, quái và Cửu U Ma Long vẫn còn procedural/blockout art nếu chưa có GLB production. Repository chưa chứa sculpt chuyên nghiệp, bộ PBR 2K/4K authoring, facial blendshape hoàn chỉnh, hair/cloth physics hay mocap/animation do animator sản xuất. Đọc `docs/ART_PIPELINE.md` và `docs/AAA_ROADMAP.md`.

Bản Canva art direction/concept board được tạo riêng để biên tập và duyệt ý tưởng; không phải model GLB và không tự sinh file 3D dùng trực tiếp trong runtime.
