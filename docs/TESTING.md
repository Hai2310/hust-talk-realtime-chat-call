# Danh sách kiểm thử thủ công

Dự án chưa có test tự động; dùng danh sách này trước khi phát hành. Mở **hai** cửa sổ trình duyệt
(một ẩn danh) với hai người dùng khác nhau.

## Xác thực & hồ sơ
- [ ] Đăng nhập bằng email mẫu (ví dụ `dung.nv@hust.edu.vn`).
- [ ] Đăng ký thiếu tên hoặc MSSV bị từ chối với thông báo lỗi.
- [ ] Đăng ký hợp lệ: user mới xuất hiện trong danh bạ và các nhóm mặc định.
- [ ] Sửa hồ sơ/trạng thái, người kia thấy `presence` thay đổi.

## Nhắn tin
- [ ] Gửi tin 1-1 và trong nhóm, người kia nhận ngay không cần tải lại.
- [ ] Chỉ báo "đang nhập" xuất hiện rồi biến mất.
- [ ] Reply, reaction (bật/tắt), ghim, xóa đồng bộ giữa hai cửa sổ.
- [ ] Tải ảnh, tài liệu (< 50MB) lên và mở được từ `/uploads/...`.
- [ ] Ghi âm voice message, nghe lại bằng trình phát.

## Cuộc gọi
- [ ] Gọi thoại: người nhận thấy modal cuộc gọi đến và nghe chuông.
- [ ] Chấp nhận → hai bên kết nối, có tiếng và/hoặc hình.
- [ ] Bật/tắt mic, camera; chia sẻ màn hình rồi dừng.
- [ ] Từ chối cuộc gọi; kết thúc cuộc gọi từ cả hai phía.
- [ ] Gọi người đang offline nhận thông báo thất bại.
- [ ] Lịch sử cuộc gọi hiển thị cuộc vừa xong.

## Giao diện
- [ ] Đổi ngôn ngữ vi ↔ en và giữ nguyên sau khi tải lại.
- [ ] Bố cục hiển thị đúng trên màn hình hẹp và rộng.
