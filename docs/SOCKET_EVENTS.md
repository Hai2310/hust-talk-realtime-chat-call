# Socket.IO

Client gửi JWT ở `handshake.auth.token`. Server xác định người dùng từ JWT khi kết nối. Giao diện vào lại phòng đang mở sau khi Socket.IO kết nối lại.

| Sự kiện client gửi | Dữ liệu |
| --- | --- |
| `conversation:join` / `conversation:leave` | ID hội thoại. Khi vào phòng server xác nhận qua callback |
| `message:receipt` | `{ conversationId, messageIds, kind }` với tối đa 50 ID. `kind` nhận `delivered` hoặc `read`. |
| `typing:start` / `typing:stop` | `{ conversationId }` |
| `call:invite` | `{ callId, targetUserId, conversationId, callType }` |
| `call:accept` / `call:reject` / `call:end` | `{ callId }` |
| `webrtc:offer` / `webrtc:answer` | `{ callId, sdp }` |
| `webrtc:ice-candidate` | `{ callId, candidate }` |

Server gửi `user:registered` để cập nhật danh bạ và `presence:update` để cập nhật hiện diện.
`conversation:new`, `conversation:changed` và `conversation:removed` đồng bộ danh sách hội thoại.
Phòng đang mở nhận `message:new` và các sự kiện cập nhật tin nhắn. Tất cả thành viên nhận `conversation:updated` để cập nhật tin xem trước.
Server gửi các sự kiện `call:incoming`, `call:accepted`, `call:rejected`, `call:ended`, `call:failed` và `call:history-changed` cho các bên liên quan. Sau khi cuộc gọi được chấp nhận, SDP và ICE chuyển tiếp giữa hai socket tham gia cuộc gọi.

## Xác nhận nhận và xem tin

1. Khi danh sách hội thoại nhận bản xem trước hoặc khung chat tải tin, ứng dụng gửi `delivered` cho các tin chưa xác nhận.
2. `IntersectionObserver` theo dõi tin trong vùng nhìn thấy của khung chat. Ứng dụng chỉ gửi `read` khi tab hiện, cửa sổ có tiêu điểm và tin nằm trong vùng đó. Đây là dấu hiệu tin đã hiển thị trên màn hình.
3. Máy chủ lấy ID tài khoản từ JWT và kiểm tra tư cách thành viên. Để gửi `read`, socket còn phải tham gia phòng đó. Máy chủ bỏ qua tin tự gửi và xác nhận lặp.
4. Sau khi lưu thành công, máy chủ phát `message:receipts` với `{ conversationId, messageIds, userId, kind }` cho các thành viên. Mọi tab của người xem nhận `conversation:unread` với `{ conversationId, unreadCount }`.

Khi một người đang nhập, máy chủ phát `typing:started` và `typing:stopped`. Giao diện theo dõi riêng từng người và tự xóa chỉ báo sau 3,5 giây nếu mất tín hiệu dừng.
