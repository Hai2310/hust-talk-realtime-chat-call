# REST API

Trừ `health`, `config`, `auth/login|register|google`, mọi route cần header `Authorization: Bearer <token>`.
Lỗi trả về `{ "error": "<mã>" }`. Vượt giới hạn tần suất trả `429 { "error": "rate_limited" }` kèm `Retry-After` (giây); hạn mức tính theo tài khoản, xem [SECURITY.md](SECURITY.md). Người không phải thành viên nhận `404`.

| Method | Đường dẫn | Việc |
| --- | --- | --- |
| GET | `/api/health`, `/api/config` | Tình trạng; ICE server, cấu hình Firebase, có tài khoản mẫu không |
| POST | `/api/auth/login` | `{ identifier, password }` (email hoặc MSSV) |
| POST | `/api/auth/register` | `{ name, mssv, email, password, faculty }`. Mật khẩu từ 8 ký tự. Sai thì `400 { error: 'validation', fields: { <trường>: <mã lỗi> } }` (ví dụ `emailInUse`, `passwordTooShort`) |
| POST | `/api/auth/google` | `{ credential }`: ID token của Firebase |
| POST | `/api/auth/logout` | Hủy phiên |
| GET | `/api/bootstrap` | Tôi, người dùng, hội thoại, thông báo, cuộc gọi |
| PATCH | `/api/me` | Hồ sơ và tùy chọn |
| POST | `/api/me/password` | `{ current, next }`; mật khẩu mới từ 8 ký tự, tối đa 72 byte; đăng xuất các thiết bị khác |
| POST | `/api/notifications/read` | Đánh dấu đã đọc |
| POST | `/api/conversations/direct`, `/group` | Mở chat riêng, tạo nhóm |
| PATCH | `/api/conversations/:id` | Tên, mô tả, ảnh (trưởng/phó nhóm) |
| PATCH | `/api/conversations/:id/prefs` | `pinned`, `muted` của riêng tôi |
| POST | `/api/conversations/:id/members` | Thêm thành viên |
| PATCH | `/api/conversations/:id/members/:userId` | Đổi vai trò (chỉ trưởng nhóm) |
| DELETE | `/api/conversations/:id/members/:userId` | Xóa thành viên hoặc tự rời |
| GET | `/api/conversations/:id/messages` | Lịch sử: trang mới nhất, xếp từ cũ đến mới. `?limit=` (1–100, mặc định 40) và `?before=<id tin>` để lấy trang cũ hơn; trả `{ messages, hasMore }` |
| POST | `/api/conversations/:id/messages` | `content`, `attachments`, `replyToId`, `forwardOfId`, `clientId`, `type` |
| POST | `/api/conversations/:id/read` | Đã xem |
| PATCH | `/api/messages/:id` | Sửa tin chữ của mình |
| DELETE | `/api/messages/:id` | Thu hồi tin của mình |
| POST | `/api/messages/:id/reaction`, `/pin` | Cảm xúc, ghim |
| GET | `/api/search?q=` | Tìm tin nhắn (từ 2 ký tự, tối đa 30 kết quả) |
| POST | `/api/upload` | multipart `file`, tối đa 25MB |
