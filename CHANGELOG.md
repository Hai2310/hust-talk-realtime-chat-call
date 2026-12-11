# Changelog

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/).

## [Chưa phát hành]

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
