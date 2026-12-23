# Changelog

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/).

## [Chưa phát hành]

### Bảo mật
- Giới hạn tần suất theo tài khoản (300 request mỗi phút, 30 tin mỗi 10 giây, 30 tệp mỗi giờ); đăng ký giới hạn theo IP với ngưỡng rộng.
- Bật `trust proxy` cho loopback để nhận đúng IP người dùng phía sau Cloudflare Tunnel.

### Cuộc gọi
- Video không còn bị cắt khung; tăng tốc độ khởi đầu và tối đa của video, chia băng thông theo số người khi họp nhóm.
- Ưu tiên âm thanh, thu mic mono 48 kHz; chia sẻ màn hình ưu tiên độ nét.

### Thay đổi lớn
- Giao diện mới "Cổng Parabol" (sáng, trắng và đỏ), dùng được trên điện thoại.
- Server tách thành `server/`; dữ liệu lưu bền trong `data/db.json`.
- Đăng nhập có mật khẩu và token phiên; bỏ header `x-user-id` và CORS `*`.
- Họp nhóm là WebRTC thật; bỏ camera giả, đăng nhập Google giả, "quên mật khẩu" giả, sticker và tab Nhóm riêng
  (nay là bộ lọc).

### Thêm
- Thu hồi phiên ngắt luôn Socket.IO; mật khẩu đổi mới từ 8 ký tự; chỉ trưởng và phó nhóm quản lý nhóm.
- Lưu dữ liệu bằng SQLite (`data/hustmess.db`): tin nhắn có chỉ mục, phân trang và tìm kiếm FTS5 không quét toàn bộ; tự nhập `db.json` cũ ở lần chạy đầu.
- Sửa, thu hồi, chuyển tiếp, đã xem, nhắc tên, tìm trong tin nhắn, quản lý nhóm, thông báo, đổi mật khẩu.
- Biến `DATA_DIR`, `UPLOADS_DIR`, `SEED_DEMO`, `STUN_URL`, `TURN_*`.
- Đăng nhập Google qua Firebase Authentication (`FIREBASE_*`).
- Trạng thái "Đã nhận" cho tin nhắn (sự kiện `message:delivered`), kể cả tin gửi lúc người nhận offline.
- Tải lịch sử theo trang (`limit`, `before`) và nút "Xem tin cũ hơn".
- Đăng ký báo lỗi theo từng ô; mật khẩu tối thiểu 8 ký tự.
- `npm test` và thư mục `shared/` dùng chung giữa client và server.
- `render.yaml` và `docs/DEPLOY.md` để chạy trên Render hoặc qua Cloudflare Tunnel.

### Thêm
- Dịch vụ client: Socket.IO singleton, `WebRTCManager`, hiệu ứng âm thanh Web Audio.
- Đa ngôn ngữ vi/en với `LanguageProvider`.
- Giao diện chat: thanh điều hướng, danh sách hội thoại, header, danh sách tin nhắn,
  khung soạn tin (emoji, sticker, ghi âm), trình phát voice, panel thông tin.
- Giao diện cuộc gọi: cuộc gọi đến/đang diễn ra, phòng họp nhóm, lịch sử cuộc gọi.
- Modal: chat mới, nhóm mới, hồ sơ, cài đặt.
- Endpoint `GET /api/health` để kiểm tra tình trạng server.
- Tài liệu kỹ thuật trong `docs/`, mẫu issue/PR, `.editorconfig`, `.nvmrc`.

### Sửa lỗi
- Mỗi tab giữ user riêng (`x-user-id`), tránh gửi tin nhầm danh tính khi mở nhiều tab.
- Sự kiện `conversation:updated`/`conversation:new` chỉ gửi cho thành viên; có huy hiệu chưa đọc và sắp xếp lại danh sách.
- Huỷ/từ chối/không trả lời cuộc gọi được xử lý đúng; cuộc gọi chưa kết nối ghi là nhỡ.
- Đăng xuất thật sự và không tự đăng nhập lại; tải tin nhắn không còn chớp nội dung cũ khi đổi hội thoại.
- Nâng `esbuild` lên ^0.28 để `npm install` không lỗi xung đột peer với Vite 8.

### Thay đổi
- Tắt header `X-Powered-By` của Express.
- `.gitignore` bỏ qua `uploads/` và tệp cấu hình editor; `.env.example` mô tả `PORT`.
- Thêm script `typecheck` và mô tả cho `package.json`.

## Trước đó
- Khởi tạo dự án, đăng nhập/đăng ký, logo HUST, chuyển ngôn ngữ, danh bạ, cấu hình triển khai Render.
