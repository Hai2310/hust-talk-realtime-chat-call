# REST API

Mọi endpoint nằm dưới `/api`, nhận/trả JSON (trừ upload dùng `multipart/form-data`).
Người dùng hiện tại được xác định bằng header `x-user-id` (do client gửi); nếu thiếu hoặc không hợp lệ,
server dùng biến toàn cục `currentActiveUserId` làm dự phòng.

## Xác thực

| Method | Đường dẫn | Body | Mô tả |
| --- | --- | --- | --- |
| GET | `/api/auth/me` | — | Người dùng đang hoạt động |
| POST | `/api/auth/login` | `{ email }` | Đăng nhập; email lạ rơi về user đầu tiên |
| POST | `/api/auth/google` | `{ email, name?, avatar? }` | Đăng nhập/tạo tài khoản từ hồ sơ Google (`400` nếu thiếu email) |
| POST | `/api/auth/register` | `{ name, mssv, email?, faculty?, id? }` | Đăng ký; `400` nếu thiếu tên hoặc MSSV |
| POST | `/api/auth/switch-demo` | `{ userId }` | Chuyển nhanh sang user mẫu (`404` nếu không có) |

## Người dùng & danh bạ

| Method | Đường dẫn | Body | Mô tả |
| --- | --- | --- | --- |
| GET | `/api/users` | — | Danh sách toàn bộ người dùng |
| PUT | `/api/users/profile` | `{ name?, bio?, statusMessage?, status?, faculty? }` | Cập nhật hồ sơ, phát `presence:update` |
| POST | `/api/contacts/add` | `{ userId }` | Thêm liên hệ (`404` nếu không tồn tại) |

## Hội thoại & tin nhắn

| Method | Đường dẫn | Body | Mô tả |
| --- | --- | --- | --- |
| GET | `/api/conversations?userId=` | — | Hội thoại của user, kèm `lastMessage`, `otherUser` |
| POST | `/api/conversations/direct` | `{ targetUserId }` | Tạo hoặc lấy hội thoại 1-1 |
| POST | `/api/conversations/group` | `{ name?, description?, memberIds? }` | Tạo nhóm, gửi tin hệ thống chào mừng |
| GET | `/api/conversations/:id/messages` | — | Toàn bộ tin nhắn của hội thoại |
| POST | `/api/conversations/:id/messages` | `{ content, type?, attachments?, replyTo? }` | Gửi tin, phát `message:new` |
| POST | `/api/messages/:id/reaction` | `{ emoji }` | Bật/tắt reaction |
| POST | `/api/messages/:id/pin` | — | Bật/tắt ghim |
| DELETE | `/api/messages/:id` | — | Xóa tin nhắn |

## Tệp & cuộc gọi

| Method | Đường dẫn | Body | Mô tả |
| --- | --- | --- | --- |
| POST | `/api/upload` | form-data field `file` (≤ 50MB) | Trả về `attachment`; tệp phục vụ tại `/uploads/<tên>` |
| GET | `/api/calls/history` | — | Lịch sử cuộc gọi kèm `caller`, `receiver` |

Các lỗi trả dạng `{ "error": "<thông điệp>" }` với mã `400` hoặc `404`.
