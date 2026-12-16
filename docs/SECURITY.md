# Bảo mật

## Đã có

- Mật khẩu băm scrypt; token phiên ngẫu nhiên, chỉ lưu bản băm SHA-256.
- REST và socket đều xác thực bằng token; kiểm tra thành viên trước khi đọc, ghi, gọi.
- Tệp tải lên được đổi tên, phục vụ kèm `nosniff` và CSP `sandbox`.
- Đăng xuất và đổi mật khẩu thu hồi phiên, ngắt luôn socket đang mở.
- Phản hồi `/api` không được lưu đệm; Vite khi phát triển không phục vụ `.env*`, `data/`.
- ID token Firebase được kiểm tra chữ ký và dự án. Đăng nhập Google vào email đã đăng ký bằng mật khẩu
  (chưa xác minh) sẽ xóa mật khẩu đó và các phiên cũ.

## Còn thiếu trước khi mở công khai

- Giới hạn đăng ký (đăng nhập đã giới hạn 8 lần sai mỗi 10 phút theo địa chỉ và tài khoản; sau reverse proxy cần `trust proxy`).
- Xác minh email; ai cũng đăng ký được với MSSV bất kỳ chưa dùng.
- Phiên không hết hạn.
- Tệp trong `/uploads` ai có link đều tải được.
- HTTPS (đặt sau reverse proxy) và sao lưu `data/`, `uploads/`.
- Đặt `SEED_DEMO=false`, nếu không tài khoản mẫu mật khẩu `123456` sẽ tồn tại.
