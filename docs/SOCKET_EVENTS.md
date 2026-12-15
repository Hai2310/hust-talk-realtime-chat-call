# Socket.IO

Client gửi JWT ở `handshake.auth.token`. Server xác định người dùng từ JWT khi kết nối. Giao diện vào lại phòng đang mở sau khi Socket.IO kết nối lại.

| Sự kiện client gửi | Dữ liệu |
| --- | --- |
| `conversation:join` / `conversation:leave` | ID hội thoại. Khi vào phòng server xác nhận qua callback |
| `typing:start` / `typing:stop` | `{ conversationId }` |
| `call:invite` | `{ callId, targetUserId, conversationId, callType }` |
| `call:accept` / `call:reject` / `call:end` | `{ callId }` |
| `webrtc:offer` / `webrtc:answer` | `{ callId, sdp }` |
| `webrtc:ice-candidate` | `{ callId, candidate }` |

Server gửi `user:registered` để cập nhật danh bạ và `presence:update` để cập nhật hiện diện.
`conversation:new`, `conversation:changed` và `conversation:removed` đồng bộ danh sách hội thoại.
Phòng đang mở nhận `message:new` và các sự kiện cập nhật tin nhắn. Tất cả thành viên nhận `conversation:updated` để cập nhật tin xem trước.
Server gửi các sự kiện `call:incoming`, `call:accepted`, `call:rejected`, `call:ended`, `call:failed` và `call:history-changed` cho các bên liên quan. Sau khi cuộc gọi được chấp nhận, SDP và ICE chuyển tiếp giữa hai socket tham gia cuộc gọi.
