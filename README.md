# THIÊN MỆNH — Immortal Path

Game web 3D tiên hiệp dành cho PC và mobile. Repository này chứa vertical slice V6, backend tài khoản/nhân vật và tài liệu pipeline để chuyển sang asset nhân vật production.

## Chạy game và backend

Yêu cầu Node.js 20+.

```bash
npm install
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
# Đặt chuỗi vừa tạo vào JWT_SECRET trong .env
npm start
```

Mở http://localhost:8787. API health: http://localhost:8787/api/health.

Frontend V6 được đóng gói gzip+base64 thành các mảnh trong `public/game-v6/`; `public/index.html` ghép và giải nén tại trình duyệt. Đây vẫn là source game V6, không phải ảnh hay video. Cần trình duyệt hiện đại hỗ trợ DecompressionStream. Three.js/fonts được tải từ CDN nên cần internet.

## Gameplay V6

- PC: WASD, Shift, chuột, Q/E/R/T, F, B, P.
- Mobile: joystick, vuốt camera, nút chiến đấu và kỹ năng cảm ứng.
- Hai nhân vật lựa chọn: Thiên Mệnh (kiếm tu) và Nguyệt Ly (kiếm tiên).
- Khu vực: Cổ Linh Sơn, U Minh Cốc, Long Uyên, Linh Tuyền.
- Quái, Cửu U Ma Long, chuỗi nhiệm vụ, vật phẩm rơi, túi đồ/trang bị, map node và dịch chuyển.
- Lưu inventory/nhiệm vụ trên localStorage; backend hiện lưu tài khoản và nhân vật, chưa đồng bộ save gameplay giữa nhiều thiết bị.

## Tình trạng chất lượng 3D — đọc trước khi phát hành

**Repository hiện chưa phải game AAA.** Hai nhân vật hiện tại vẫn có phần hình ảnh procedural placeholder. Repo chưa chứa sculpt chuyên nghiệp, texture PBR 2K/4K được author, facial blendshape hoàn chỉnh, tóc/cloth physics, mocap hay animation chiến đấu do animator sản xuất. Không được giới thiệu các placeholder đó như model AAA đã hoàn thiện.

Xem:
- [Art pipeline và checklist nhân vật](docs/ART_PIPELINE.md)
- [Lộ trình nâng cấp AAA và tiêu chí nghiệm thu](docs/AAA_ROADMAP.md)

Đường dẫn asset khi được tạo và cấp phép:
- `public/assets/characters/thien-menh/character.glb`
- `public/assets/characters/nguyet-ly/character.glb`

## Bảo mật và kiểm thử

Không commit `.env`, token hoặc file SQLite. Trước khi mở public cần HTTPS, CORS origin chính xác, backup, xác minh email, khôi phục mật khẩu và monitoring. Code đã được kiểm tra cú pháp JavaScript/Node trong môi trường dựng, nhưng chưa có kiểm thử end-to-end trên thiết bị thật; cần chạy `npm install` rồi test lại trên máy/hosting.

Đây là vertical slice có gameplay, chưa phải bản phát hành thương mại hoặc game AAA.
