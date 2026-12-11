# HustMess — Hust Talk Realtime Chat & Call

Nền tảng giao tiếp thời gian thực dành cho sinh viên Đại học Bách khoa Hà Nội (HUST):
nhắn tin, chia sẻ tệp, tin nhắn thoại, gọi thoại/video 1-1 bằng WebRTC và phòng họp nhóm.

Ứng dụng là một dự án full-stack TypeScript: một server Express + Socket.IO phục vụ cả REST API,
tín hiệu (signaling) WebRTC và giao diện React (Vite) trong cùng một tiến trình.

> Ứng dụng khởi tạo từ Google AI Studio: https://ai.studio/apps/41f91cc7-d640-44c2-8147-4a32fde81af9

## Tính năng

- **Nhắn tin thời gian thực**: hội thoại 1-1 và nhóm, chỉ báo "đang nhập", trạng thái tin nhắn.
- **Tương tác với tin nhắn**: trả lời (reply), thả cảm xúc (reaction), ghim, xóa tin nhắn.
- **Đính kèm & tin nhắn thoại**: tải ảnh/video/tài liệu lên (tối đa 50MB), ghi âm và gửi voice message.
- **Emoji, sticker & trạng thái nhanh** trong khung soạn tin.
- **Gọi thoại / video 1-1** bằng WebRTC: bật/tắt mic, camera, chia sẻ màn hình, đo mức âm thanh.
- **Giao diện phòng họp nhóm** ở mức minh họa.
- **Lịch sử cuộc gọi** và **danh bạ** (tìm và thêm liên hệ).
- **Hiện diện (presence)**: online / away / busy / offline cập nhật theo thời gian thực.
- **Hồ sơ & cài đặt**: chỉnh sửa tên, khoa, tiểu sử và trạng thái.
- **Đa ngôn ngữ**: Tiếng Việt và English, lưu lựa chọn trong `localStorage`.
- **Âm thanh sự kiện**: chuông cuộc gọi và âm báo tin nhắn tạo bằng Web Audio API.

## Tích hợp backend với giao diện

Tài khoản dùng bcrypt và JWT. Backend lưu người dùng, hội thoại, tin nhắn và lịch sử gọi vào bản lưu JSON. Hội thoại riêng và hội thoại nhóm cập nhật qua Socket.IO. Chủ nhóm quản lý thành viên và lịch sử tin nhắn được tải theo trang.

Cuộc gọi thoại/video 1–1 dùng WebRTC và STUN, với tùy chọn cấu hình TURN. Phòng họp nhóm đang ở mức giao diện minh họa.

## Chạy dự án

```bash
npm ci
cp .env.example .env
openssl rand -hex 32
npm run dev
```

Trước khi chạy server, gán chuỗi vừa sinh vào `JWT_SECRET` trong `.env`. Mở `http://localhost:3000` và dùng form đăng ký để tạo tài khoản thử.

- [Triển khai và biến môi trường](docs/DEPLOY.md)
- [REST API](docs/API.md)
- [Sự kiện Socket.IO](docs/SOCKET_EVENTS.md)
- [Luồng gọi WebRTC](docs/WEBRTC_CALL_FLOW.md)
- [Kết quả kiểm thử](docs/TESTING.md)
