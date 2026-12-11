# REST API

Các API nhận và trả JSON. Tải tệp dùng multipart/form-data. Đăng ký, đăng nhập và kiểm tra sức khỏe là các API công khai. Các API nghiệp vụ nhận header `Authorization: Bearer <token>`.

| Phương thức | Đường dẫn | Dữ liệu và mục đích |
| --- | --- | --- |
| GET | `/api/health` | Kiểm tra tiến trình đang chạy |
| POST | `/api/auth/register` | `{ name, email, mssv, password }`, tạo tài khoản và trả 201 |
| POST | `/api/auth/login` | `{ email, password }`, trả thông tin tài khoản và JWT |
| GET | `/api/auth/me` | Lấy tài khoản từ JWT |
| GET | `/api/users` | Danh bạ |
| PUT | `/api/users/profile` | Cập nhật `name`, `bio`, `statusMessage`, `status` hoặc `faculty` |
| GET | `/api/conversations` | Phòng của người đang đăng nhập và tin mới nhất |
| POST | `/api/conversations/direct` | `{ targetUserId }`, mở hoặc tạo phòng chat riêng |
| POST | `/api/conversations/group` | `{ name, description?, memberIds }`, tạo nhóm |
| POST | `/api/conversations/:id/members` | `{ userId }`, chủ nhóm thêm thành viên |
| DELETE | `/api/conversations/:id/members/:memberId` | Chủ nhóm xóa thành viên |
| GET | `/api/conversations/:id/messages` | `limit` từ 1 tới 50, mặc định 20. Truyền `before` bằng `nextBefore` để lấy trang trước |
| POST | `/api/conversations/:id/messages` | `{ content, type?, attachments?, replyTo? }`, lưu và phát sự kiện tin mới |
| POST | `/api/messages/:id/reaction` | `{ emoji }`, bật/tắt cảm xúc của người đang đăng nhập |
| POST | `/api/messages/:id/pin` | Thành viên bật/tắt ghim |
| DELETE | `/api/messages/:id` | Người gửi xóa tin |
| POST | `/api/upload` | Trường `file` tối đa 50 MB. Phản hồi chứa `attachment` dùng trong API gửi tin |
| GET | `/api/rtc-config` | Cấu hình ICE, có thông tin TURN tạm thời khi server đã cấu hình TURN |
| GET | `/api/calls/history` | Lịch sử cuộc gọi của tài khoản hiện tại |

Các lỗi trả về dạng `{ "error": "thông điệp" }`. Ví dụ, JWT sai nhận 401, thao tác ngoài quyền nhận 403 và dữ liệu không hợp lệ nhận 400.
