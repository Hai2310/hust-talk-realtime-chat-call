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
- **Phòng họp nhóm** cho các nhóm học tập (giao diện lưới người tham gia).
- **Lịch sử cuộc gọi** và **danh bạ** (tìm và thêm liên hệ).
- **Hiện diện (presence)**: online / away / busy / offline cập nhật theo thời gian thực.
- **Hồ sơ & cài đặt**: chỉnh sửa tên, MSSV, khoa, tiểu sử, trạng thái.
- **Đa ngôn ngữ**: Tiếng Việt và English, lưu lựa chọn trong `localStorage`.
- **Âm thanh sự kiện**: chuông cuộc gọi và âm báo tin nhắn tạo bằng Web Audio API.

## Công nghệ sử dụng

| Lớp | Công nghệ |
| --- | --- |
| Giao diện | React 19, TypeScript, Tailwind CSS 4, `lucide-react`, `motion` |
| Build/dev | Vite 8 (chạy ở middleware mode bên trong Express) |
| Server | Node.js, Express 4, `multer` (upload), `tsx` |
| Realtime | Socket.IO 4 (tin nhắn, presence, signaling) |
| Gọi thoại/video | WebRTC (`RTCPeerConnection`) với STUN của Google |
| Lưu trữ | Bộ nhớ trong tiến trình (dữ liệu mẫu HUST) + thư mục `uploads/` |

## Cấu trúc thư mục

```text
.
├── server.ts                 # Express + Socket.IO + REST API + Vite middleware
├── index.html                # Trang HTML gốc (font Be Vietnam Pro, meta SEO)
├── vite.config.ts            # Vite + React + Tailwind
├── src/
│   ├── main.tsx              # Điểm vào React
│   ├── App.tsx               # Shell ứng dụng, state toàn cục, socket listeners
│   ├── index.css             # Tailwind + design tokens màu HUST
│   ├── types/                # Kiểu dữ liệu dùng chung (User, Message, Conversation...)
│   ├── i18n/                 # Từ điển vi/en và LanguageProvider
│   ├── services/
│   │   ├── api.ts            # Client REST (fetch)
│   │   ├── socket.ts         # Socket.IO client singleton
│   │   ├── webrtc.ts         # WebRTCManager (peer connection, media, screen share)
│   │   └── soundEffects.ts   # Âm thanh bằng Web Audio API
│   └── components/
│       ├── auth/             # Đăng nhập / đăng ký
│       ├── layout/           # Thanh điều hướng trái
│       ├── chat/             # Sidebar, header, danh sách tin, composer, info panel
│       ├── calls/            # Cuộc gọi đến/đang gọi, họp nhóm, lịch sử
│       ├── contacts/         # Danh bạ
│       ├── modals/           # Chat mới, nhóm mới, hồ sơ, cài đặt
│       └── common/           # Logo HUST, chọn ngôn ngữ, chuyển user demo
└── docs/                     # Tài liệu kỹ thuật
```

## Chạy trên máy cá nhân

**Yêu cầu:** Node.js 22+ (hoặc Bun) và trình duyệt hỗ trợ WebRTC.

```bash
# 1. Cài dependencies
npm install

# 2. (Tuỳ chọn) tạo file môi trường
cp .env.example .env.local

# 3. Chạy server phát triển (API + Socket.IO + Vite)
npm run dev
```

Mở http://localhost:3000. Để thử gọi thoại/video giữa hai người, mở hai cửa sổ trình duyệt
(một cửa sổ ẩn danh) và đăng nhập bằng hai tài khoản khác nhau — trình duyệt cần cấp quyền
camera/micro.

## Tài khoản demo

Server nạp sẵn 5 người dùng mẫu (đăng nhập bằng email, hoặc dùng bộ chuyển user demo trong giao diện):

| ID | Tên | Email | Vai trò |
| --- | --- | --- | --- |
| `user-1` | Minh Hải | minhhaiit1k68@gmail.com | Sinh viên (mặc định) |
| `user-2` | Thu Trang | trang.nt221456@sis.hust.edu.vn | Sinh viên |
| `user-3` | Đức Anh | anh.nd233112@sis.hust.edu.vn | Sinh viên |
| `user-4` | Lê Hoàng | hoang.lv214980@sis.hust.edu.vn | Sinh viên |
| `user-5` | PGS. TS. Nguyễn Văn Dũng | dung.nv@hust.edu.vn | Giảng viên |

Đăng ký mới yêu cầu **họ tên** và **MSSV/ID**; người dùng mới được tự động thêm vào các nhóm mặc định.

## Scripts & biến môi trường

| Script | Mô tả |
| --- | --- |
| `npm run dev` | Chạy `server.ts` bằng `tsx`, Vite chạy ở middleware mode |
| `npm run build` | Build giao diện vào thư mục `dist/` |
| `npm start` | Chạy server ở chế độ production (phục vụ `dist/`) |
| `npm run preview` | Xem trước bản build bằng Vite |
| `npm run lint` | Kiểm tra kiểu bằng `tsc --noEmit` |
| `npm run clean` | Xóa `dist/` và `server.js` |

| Biến | Mặc định | Mô tả |
| --- | --- | --- |
| `PORT` | `3000` | Cổng HTTP của server |
| `NODE_ENV` | — | `production` để phục vụ `dist/` thay vì Vite dev middleware |
| `DISABLE_HMR` | — | `true` để tắt HMR và file watching của Vite |

## Triển khai

```bash
npm run build   # tạo dist/
npm start       # NODE_ENV=production tsx server.ts
```

Lưu ý khi triển khai:

- Dữ liệu (người dùng, tin nhắn, cuộc gọi) nằm trong bộ nhớ nên **mất khi server khởi động lại**.
- Tệp tải lên lưu ở `uploads/` trên đĩa cục bộ; cần volume bền vững nếu muốn giữ lại.
- Gọi video qua mạng khác NAT nghiêm ngặt cần thêm TURN server (hiện chỉ cấu hình STUN).
- Trình duyệt chỉ cho phép camera/micro trên `localhost` hoặc HTTPS.


## Tài liệu chi tiết

Xem thư mục [`docs/`](docs/README.md): kiến trúc, mô hình dữ liệu, REST API, sự kiện Socket.IO,
luồng WebRTC, i18n, hướng dẫn phát triển và xử lý sự cố.
