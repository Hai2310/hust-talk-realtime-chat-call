# Bảo mật

## Đã có

- Mật khẩu băm scrypt; token phiên ngẫu nhiên, chỉ lưu bản băm SHA-256.
- REST và socket đều xác thực bằng token; kiểm tra thành viên trước khi đọc, ghi, gọi.
- Tệp tải lên được đổi tên, phục vụ kèm `nosniff` và CSP `sandbox`.
- Đăng xuất và đổi mật khẩu thu hồi phiên, ngắt luôn socket đang mở.
- Giới hạn tần suất theo **tài khoản** (không theo IP chung, để sinh viên cùng wifi trường không chặn nhau): mỗi tài khoản
  tối đa 300 request mỗi phút, 30 tin mỗi 10 giây, 30 tệp tải lên mỗi giờ. Quá hạn mức trả `429 { error: 'rate_limited' }`
  kèm `Retry-After`. Đăng ký, chưa có tài khoản, đếm theo IP với ngưỡng rộng (60 lần mỗi giờ).
- `trust proxy` chỉ tin kết nối từ chính máy này (cloudflared, Nginx, Caddy), nên `req.ip` là IP thật của người dùng và
  header `X-Forwarded-For` tự giả không có tác dụng. Đặt `TRUST_PROXY=false` nếu máy chủ mở thẳng ra Internet.
- Phản hồi `/api` không được lưu đệm; Vite khi phát triển không phục vụ `.env*`, `data/`.
- ID token Firebase được kiểm tra chữ ký và dự án. Đăng nhập Google vào email đã đăng ký bằng mật khẩu
  (chưa xác minh) sẽ xóa mật khẩu đó và các phiên cũ.

## Còn thiếu trước khi mở công khai

- Đăng nhập giới hạn 8 lần sai mỗi 10 phút theo IP và tài khoản. Bộ đếm nằm trong bộ nhớ, mất khi khởi động lại.
- Chưa giới hạn sự kiện Socket.IO (đang nhập, báo hiệu).
- Xác minh email; ai cũng đăng ký được với MSSV bất kỳ chưa dùng.
- Phiên không hết hạn.
- Tệp trong `/uploads` ai có link đều tải được.
- HTTPS (đặt sau reverse proxy) và sao lưu `data/`, `uploads/`.
- Đặt `SEED_DEMO=false`, nếu không tài khoản mẫu mật khẩu `123456` sẽ tồn tại.
