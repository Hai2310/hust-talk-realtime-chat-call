# Bảo mật & giới hạn hiện tại

HustMess hiện là bản **demo/giáo dục**. Không triển khai công khai với dữ liệu thật trước khi xử lý các mục dưới đây.

| Vấn đề | Hiện trạng | Hướng khắc phục |
| --- | --- | --- |
| Xác thực | Token `jwt-token-<id>` / `google-jwt-<id>` chỉ minh hoạ, không được kiểm tra | Dùng JWT ký bằng secret, kiểm tra ở middleware và ở `io.use` |
| Danh tính người dùng | Client tự khai báo qua header `x-user-id` (dự phòng: biến toàn cục `currentActiveUserId`), không có xác thực | Gắn user vào từng request/socket từ token đã ký |
| Đăng nhập Google | `AuthPage` chỉ mở URL OAuth; server tin `email` do client gửi tại `/api/auth/google` | Xác minh ID token Google phía server |
| Đăng nhập email | Không có mật khẩu; email lạ rơi về user đầu tiên | Thêm mật khẩu/OTP, trả `401` khi sai |
| CORS Socket.IO | `origin: '*'` | Giới hạn theo domain triển khai |
| Upload | Giới hạn 50MB nhưng không lọc loại tệp; phục vụ tĩnh | Whitelist MIME, quét virus, đặt `Content-Disposition` |
| Phân quyền hội thoại | Ai cũng đọc/gửi vào hội thoại biết `id` | Kiểm tra thành viên trước khi đọc/ghi/join phòng |
| Lưu trữ | Trong bộ nhớ, mất khi khởi động lại | Dùng cơ sở dữ liệu |
| Tín hiệu WebRTC | Chuyển tiếp tới mọi socket của `targetUserId` mà không kiểm tra quan hệ | Chỉ cho phép khi đang trong cuộc gọi hợp lệ |

> [!WARNING]
> Không đưa khoá bí mật vào repo. `.env*` đã được `.gitignore` (trừ `.env.example`).
