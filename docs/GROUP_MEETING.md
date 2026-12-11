# Phòng họp nhóm

## Giao diện

`GroupMeetingModal` mở từ một hội thoại nhóm. Component:

- Lấy danh sách thành viên từ `conversation.members` và ghép với `allUsers`.
- Hiển thị lưới người tham gia, người đang nói (`activeSpeakerId`), đồng hồ thời lượng.
- Có nút bật/tắt mic, camera, chia sẻ màn hình và rời phòng; video cục bộ lấy từ `getUserMedia`.

## Signaling phía server

Server đã hỗ trợ sẵn các sự kiện cho họp nhiều người (xem [SOCKET_EVENTS.md](SOCKET_EVENTS.md)):

- `group-room:join` / `group-room:leave` → thông báo `group-room:user-joined` / `group-room:user-left`.
- `group-room:signal` → chuyển tín hiệu WebRTC tới một `socketId` cụ thể (mô hình mesh).
- `group-room:media-state` → thông báo trạng thái mic/camera/chia sẻ màn hình.

> [!NOTE]
> Hiện `GroupMeetingModal` chủ yếu là giao diện cục bộ và chưa dùng các sự kiện `group-room:*`
> để dựng kết nối mesh thực sự giữa các thành viên. Đây là hướng mở rộng được ghi trong
> [ROADMAP.md](ROADMAP.md).
