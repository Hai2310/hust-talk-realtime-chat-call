# Kiến trúc

Một tiến trình Node phục vụ REST API, Socket.IO và giao diện (Vite middleware khi phát triển, `dist/` khi chạy thật).

```text
Trình duyệt ──REST (Bearer token)──▶ server/api.ts, auth.ts ──▶ server/store.ts ──▶ data/hustmess.db (SQLite)
     │  ▲                                   │
     │  └──────── sự kiện Socket.IO ────────┘   (server/context.ts đẩy theo phòng user:<id>)
     └──── WebRTC trực tiếp giữa các trình duyệt (server/realtime.ts chỉ chuyển tín hiệu)
```

- **Ghi qua REST, nhận qua socket.** Client gửi tin kèm `clientId` để ghép bản hiển thị tạm với tin thật.
- **Server quyết định** quyền thành viên, trạng thái cuộc gọi và lịch sử cuộc gọi.
- Client giữ dữ liệu ở `src/state/store.tsx`, cuộc gọi ở `src/state/calls.tsx`. Kết nối lại sẽ nạp lại `/api/bootstrap`.
- Cuộc gọi đang diễn ra chỉ nằm trong bộ nhớ: khởi động lại server sẽ ngắt chúng.
- Chỉ chạy được **một** instance server.
