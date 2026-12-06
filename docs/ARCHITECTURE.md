# Kiến trúc tổng quan

HustMess chạy trong **một tiến trình Node.js** gồm ba phần:

```mermaid
flowchart LR
  Browser["React SPA (Vite)"] -- "REST /api/*" --> Server
  Browser -- "Socket.IO" --> Server
  Browser <-- "WebRTC media (P2P)" --> Peer["Browser của người kia"]
  Server["server.ts (Express + Socket.IO)"] --> Mem[("In-memory store")]
  Server --> Uploads[("uploads/")]
```

## Server (`server.ts`)

- **Express** phục vụ REST API dưới `/api`, tệp tĩnh `/uploads`, và giao diện:
  - Dev: `vite.createServer({ server: { middlewareMode: true } })` gắn vào Express.
  - Production: phục vụ thư mục `dist/` và fallback `index.html` cho SPA.
- **Socket.IO** xử lý: presence, phòng hội thoại, typing, tín hiệu WebRTC 1-1 và phòng họp nhóm.
- **Kho dữ liệu trong bộ nhớ**: các mảng `users`, `conversations`, `messages`, `callRecords`,
  cùng hai map `userSockets` (userId → tập socketId) và `socketToUser`.
- **multer** lưu tệp upload vào `uploads/` với tên duy nhất `timestamp-random.ext`.

## Client (`src/`)

- `App.tsx` giữ state toàn cục (người dùng hiện tại, hội thoại, tin nhắn, cuộc gọi, modal)
  và đăng ký toàn bộ sự kiện socket.
- `services/api.ts` bọc `fetch` cho từng endpoint REST.
- `services/socket.ts` tạo một socket duy nhất (`getSocket`) và các helper join/leave phòng.
- `services/webrtc.ts` đóng gói `RTCPeerConnection` trong lớp `WebRTCManager`.
- Component chia theo khu vực chức năng (`chat`, `calls`, `contacts`, `modals`, ...).

## Luồng một tin nhắn

1. `MessageComposer` gọi `api.sendMessage` → `POST /api/conversations/:id/messages`.
2. Server lưu tin, cập nhật `updatedAt` của hội thoại.
3. Server phát `message:new` tới phòng Socket.IO `<conversationId>` (người đang mở hội thoại) và
   `conversation:updated` tới mọi socket của các **thành viên** hội thoại.
4. `App.tsx` nhận `message:new` để thêm tin vào khung chat; `conversation:updated` cập nhật xem trước, đẩy
   hội thoại lên đầu và tăng huy hiệu chưa đọc nếu hội thoại đó không đang mở.

## Xác thực (phiên bản demo)

Mỗi tab trình duyệt lưu người dùng của mình trong `sessionStorage` và gửi header `x-user-id` trong mọi
request REST (`apiFetch` trong `src/services/api.ts`), nhờ đó nhiều tab có thể chat với tư cách các user khác
nhau cùng lúc. Server chỉ dùng biến toàn cục `currentActiveUserId` làm giá trị dự phòng khi thiếu header.
Token trả về (`jwt-token-<id>`) chỉ mang tính minh hoạ, không được kiểm tra. Xem
[SECURITY.md](SECURITY.md) để biết các giới hạn.
