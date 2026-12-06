# Luồng gọi thoại/video 1-1

Server chỉ làm **signaling** qua Socket.IO; luồng media đi trực tiếp giữa hai trình duyệt.

```mermaid
sequenceDiagram
  participant A as Người gọi
  participant S as Server
  participant B as Người nhận
  A->>S: call:invite
  S->>B: call:incoming
  B->>S: call:accept
  S->>A: call:accepted
  A->>S: webrtc:offer (SDP)
  S->>B: webrtc:offer
  B->>S: webrtc:answer (SDP)
  S->>A: webrtc:answer
  A-->>B: webrtc:ice-candidate (hai chiều qua server)
  A-->>B: Media P2P
  A->>S: call:end
  S->>B: call:ended
```

Nếu người nhận không có socket nào đang mở, server trả `call:failed { reason: 'offline' }`.
Khi nhận `call:end`, server lưu một `CallRecord`: `completed` nếu `duration > 0`, ngược lại `missed`.

Phía client (`App.tsx`):

- Người gọi tự huỷ cuộc gọi sau 45 giây không ai trả lời (ghi nhận là nhỡ).
- Đang trong cuộc gọi mà có cuộc gọi đến sẽ tự động bị từ chối.
- Khi người gọi huỷ, modal "cuộc gọi đến" của người nhận tự đóng (nhờ `callId` trong `call:ended`).
- `ActiveCallModal` hiển thị trạng thái `Connecting...` và chỉ đếm giờ khi kết nối thành công; độ trễ hiển thị
  là RTT thật từ `getStats()`.

## `WebRTCManager` (`src/services/webrtc.ts`)

| Phương thức | Vai trò |
| --- | --- |
| `initLocalStream(video, audio, userName)` | Lấy camera/micro (720p/30fps, lọc ồn, khử vọng); nếu không có thiết bị thì tạo luồng tổng hợp bằng canvas + AudioContext |
| `createPeerConnection()` | Tạo `RTCPeerConnection`, gắn track, nối `onIceCandidate`, `onRemoteStream`, `onConnectionStateChange` |
| `createOffer()` / `handleOffer()` / `handleAnswer()` | Trao đổi SDP |
| `addIceCandidate()` | Thêm ICE; ứng viên đến sớm được xếp hàng cho tới khi có remote description |
| `toggleAudio()` / `toggleVideo()` | Bật/tắt track cục bộ |
| `startScreenShare()` / `stopScreenShare()` | Thay track video bằng màn hình rồi khôi phục |
| `getRoundTripTimeMs()` | RTT (ms) của cặp ICE candidate đang dùng |
| `close()` | Dừng track, đóng kết nối, dọn bộ phân tích âm thanh |

Cấu hình ICE: 5 STUN server của Google, `bundlePolicy: 'max-bundle'`, `rtcpMuxPolicy: 'require'`.
Mức âm thanh cục bộ/từ xa được lấy mẫu mỗi 100ms qua `AnalyserNode` (callback `onAudioLevels`).
