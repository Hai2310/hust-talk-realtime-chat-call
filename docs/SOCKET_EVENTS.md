# Sự kiện Socket.IO

Kết nối với `auth: { token }`; thiếu token hợp lệ bị từ chối. Khi phiên bị thu hồi (đăng xuất, đổi mật khẩu), máy chủ ngắt kết nối và client quay về màn đăng nhập.

## Server → client

| Sự kiện | Khi nào |
| --- | --- |
| `message:delivered` | `{ conversationId, messageId, userId }`: thiết bị của người nhận đã nhận tin (ngay khi online, hoặc khi họ kết nối lại) |
| `message:new`, `message:updated` | Tin mới; sửa, thu hồi, cảm xúc, ghim |
| `conversation:upsert`, `conversation:removed`, `conversation:read` | Hội thoại đổi, bị xóa khỏi nhóm, có người đã xem |
| `user:updated` | Hồ sơ hoặc trạng thái trực tuyến |
| `notification:new`, `call:record` | Thông báo, lịch sử cuộc gọi |
| `typing` | `{ conversationId, userId, isTyping }` |

## Gọi 1-1

| Client gửi | Server gửi |
| --- | --- |
| `call:start { conversationId, kind }` → ack `{ callId }` hoặc `{ error: offline, busy, already_in_call, invalid }` | `call:incoming` |
| `call:accept` → ack, `call:reject`, `call:end` | `call:accepted`, `call:answered-elsewhere`, `call:ended { status }` |
| `call:signal { callId, data }`, `call:media { callId, media }` | chuyển tiếp cho phía bên kia |

## Họp nhóm

| Client gửi | Server gửi |
| --- | --- |
| `meet:join { conversationId, media }` → ack `{ peers }` hoặc `{ error }` | `meet:peer-joined` |
| `meet:signal { conversationId, to, data }` | `meet:signal { from, data }` |
| `meet:media`, `meet:leave` | `meet:media`, `meet:peer-left`, `meet:removed` |
