# Lộ trình

## Gần
- [ ] Lưu trữ bền vững (SQLite/PostgreSQL) cho người dùng, tin nhắn, lịch sử cuộc gọi.
- [ ] Xác thực thật bằng JWT + gắn danh tính theo từng socket/request.
- [ ] Đếm tin chưa đọc (`unreadCount`) và cập nhật trạng thái `delivered`/`read`.
- [ ] Sửa tin nhắn (`isEdited`) và phân trang lịch sử tin nhắn.

## Trung hạn
- [ ] Họp nhóm thật sự bằng kết nối mesh qua các sự kiện `group-room:*` có sẵn ở server.
- [ ] Thêm TURN server để gọi ổn định qua NAT.
- [ ] Thông báo đẩy (Web Push) và tab "Thông báo".
- [ ] Ghi nhận cuộc gọi nhỡ/bị từ chối vào `CallRecord`.
- [ ] Kiểm thử tự động (Vitest cho client, supertest cho API).

## Xa hơn
- [ ] Tìm kiếm toàn văn trong tin nhắn.
- [ ] Mã hoá đầu cuối cho hội thoại 1-1.
- [ ] Ứng dụng di động (React Native/PWA).
