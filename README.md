# HustMess — Hust Talk Realtime Chat & Call

Nền tảng giao tiếp thời gian thực dành cho sinh viên Đại học Bách khoa Hà Nội (HUST):
nhắn tin, chia sẻ tệp, tin nhắn thoại, gọi thoại/video 1-1 bằng WebRTC và phòng họp nhóm.

Ứng dụng là một dự án full-stack TypeScript: một server Express + Socket.IO phục vụ cả REST API,
tín hiệu (signaling) WebRTC và giao diện React (Vite) trong cùng một tiến trình.

## Tính năng

- **Nhắn tin 1-1 và nhóm**: đang nhập, đã xem, tin chưa đọc, trả lời, một cảm xúc mỗi người, sửa, thu hồi,
  ghim, chuyển tiếp, nhắc tên `@Tên`.
- **Tệp và thoại**: ảnh, video, tài liệu (tối đa 25MB, kéo thả hoặc dán), tin nhắn thoại.
- **Tìm kiếm**: người, hội thoại và nội dung tin nhắn.
- **Nhóm**: tạo, đổi tên và ảnh, thêm/xóa thành viên, phó nhóm, rời nhóm, ghim và tắt thông báo hội thoại.
- **Gọi thoại / video 1-1** (WebRTC): mic, camera, chia sẻ màn hình, thu nhỏ để vừa gọi vừa nhắn.
- **Họp nhóm** tối đa 8 người (mesh).
- **Lịch sử cuộc gọi, thông báo, danh bạ**, trạng thái trực tuyến.
- **Tài khoản**: đăng ký, đăng nhập bằng email hoặc MSSV, đổi mật khẩu; Google qua Firebase khi có `FIREBASE_*`.
- Tiếng Việt và English, dùng được trên điện thoại.

## Công nghệ

React 19, TypeScript, Tailwind CSS 4, `lucide-react`, Vite 8 · Express 4, Socket.IO 4, `multer`, `tsx` ·
WebRTC · dữ liệu lưu trong `data/db.json`, tệp tải lên trong `uploads/`.

## Cấu trúc

```text
server.ts            Khởi động Express + Socket.IO + Vite
server/              store (JSON), seed, auth, api (REST), realtime (socket, cuộc gọi)
src/App.tsx          Khung ứng dụng và điều hướng
src/state/           store (dữ liệu realtime), calls (cuộc gọi, họp)
src/components/      chat/, calls/, và các trang
src/services/        api, socket, webrtc, âm báo
src/i18n/            vi/en
src/types/           kiểu dùng chung cho server và client
DESIGN.md            Quy tắc giao diện "Cổng Bách khoa"
```

## Chạy trên máy

Cần Node.js 22+.

```bash
npm install
npm run dev        # http://localhost:3000
```

Để thử nhắn và gọi giữa hai người, mở hai tab và chọn hai tài khoản mẫu khác nhau trên màn đăng nhập.

## Tài khoản mẫu

Mật khẩu chung `123456`: `20235678` (Minh Hải), `20221456` (Thu Trang), `20233112` (Đức Anh),
`20214980` (Lê Hoàng), `GV201088` (Nguyễn Văn Dũng, giảng viên).

> Khi chạy thật, đặt `SEED_DEMO=false` trước lần khởi động đầu tiên để không tạo tài khoản mẫu.

## Triển khai

```bash
npm run build
SEED_DEMO=false npm start
```

- Biến môi trường: xem [`.env.example`](.env.example).
- Giữ bền hai thư mục `data/` và `uploads/`.
- Camera/micro chỉ hoạt động trên `localhost` hoặc HTTPS.
- Gọi giữa hai mạng khác nhau thường cần TURN server.

## Tài liệu

Xem [`docs/`](docs/README.md).
