# Sự kiện Socket.IO

Client kết nối bằng `getSocket()` (`src/services/socket.ts`), với cấu hình tự động kết nối lại
(tối đa 20 lần, trễ 500–2000ms). Server dùng `pingInterval: 10000`, `pingTimeout: 5000`.

## Client → Server

| Sự kiện | Payload | Tác dụng |
| --- | --- | --- |
| `auth:join` | `{ userId }` | Gắn socket với user, đánh dấu online |
| `conversation:join` / `conversation:leave` | `conversationId` | Vào/rời phòng của hội thoại |
| `typing:start` | `{ conversationId, userId, userName }` | Báo đang nhập |
| `typing:stop` | `{ conversationId, userId }` | Báo dừng nhập |
| `call:invite` | `{ targetUserId, callType, conversationId, callId }` | Mời gọi |
| `call:accept` | `{ callId, callerUserId }` | Chấp nhận cuộc gọi |
| `call:reject` | `{ callId, callerUserId }` | Từ chối |
| `call:end` | `{ targetUserId, callId, duration, callType, conversationId }` | Kết thúc, lưu `CallRecord` |
| `webrtc:offer` / `webrtc:answer` | `{ targetUserId, sdp }` | Trao đổi SDP |
| `webrtc:ice-candidate` | `{ targetUserId, candidate }` | Trao đổi ICE |
| `group-room:join` / `group-room:leave` | `{ roomId, user? }` | Vào/rời phòng họp nhóm |
| `group-room:signal` | `{ targetSocketId, signal }` | Chuyển tín hiệu tới một socket |
| `group-room:media-state` | `{ roomId, audioEnabled, videoEnabled, screenSharing }` | Báo trạng thái media |

## Server → Client

| Sự kiện | Payload | Phạm vi |
| --- | --- | --- |
| `presence:update` | `{ userId, status }` | Tất cả |
| `message:new` | `Message` | Phòng hội thoại |
| `message:reaction_updated` | `{ messageId, reactions }` | Phòng hội thoại |
| `message:pin_updated` | `{ messageId, isPinned }` | Phòng hội thoại |
| `message:deleted` | `{ messageId }` | Phòng hội thoại |
| `conversation:new` | `{ conversationId }` (client tải lại danh sách hội thoại) | Mọi socket của các thành viên |
| `conversation:updated` | `{ conversationId, lastMessage }` | Mọi socket của các thành viên |
| `typing:started` / `typing:stopped` | `{ conversationId, userId, userName? }` | Phòng (trừ người gửi) |
| `call:incoming` | `{ callId, caller, callType, conversationId }` | Mọi socket của người nhận |
| `call:accepted` | `{ callId, callee }` | Người gọi |
| `call:rejected` / `call:ended` | `{ callId }` | Đối phương (`call:ended` cũng gửi khi người gọi huỷ lúc chưa trả lời) |
| `call:failed` | `{ reason: 'offline' }` | Người gọi |
| `webrtc:offer` / `webrtc:answer` | `{ sdp, fromUserId }` | Người nhận |
| `webrtc:ice-candidate` | `{ candidate, fromUserId }` | Người nhận |
| `group-room:user-joined` | `{ socketId, user }` | Phòng `room:<roomId>` |
| `group-room:user-left` | `{ socketId }` | Phòng `room:<roomId>` |
| `group-room:signal` | `{ senderSocketId, signal }` | Socket đích |
| `group-room:media-state-changed` | `{ socketId, audioEnabled, videoEnabled, screenSharing }` | Phòng `room:<roomId>` |

Khi một socket gửi `auth:join` với user khác (đổi tài khoản trong cùng tab), server gỡ socket khỏi user cũ trước.
Khi socket cuối cùng của một user ngắt kết nối, server đặt user `offline`, ghi `lastSeen`
và phát `presence:update`.
