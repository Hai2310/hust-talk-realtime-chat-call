# Mô hình dữ liệu

Kiểu dùng chung: [`src/types/index.ts`](../src/types/index.ts). Dạng lưu trữ: [`server/store.ts`](../server/store.ts).

`data/db.json` gồm:

| Bảng | Ghi chú |
| --- | --- |
| `users` | Mật khẩu băm scrypt; `preferredStatus`, `showOnline`, `lastSeen` |
| `sessions` | `sha256(token) → userId` |
| `messages[].deliveredTo` | Mảng id người nhận đã nhận tin. "Đã xem" tính riêng bằng `lastReadAt` của từng thành viên |
| `conversations` | `direct` hoặc `group`; mỗi thành viên có `role`, `lastReadAt`, `pinned`, `muted` |
| `messages` | `text`, `image`, `file`, `audio`, `call`, `system`; thu hồi = `deletedAt` và xóa nội dung |
| `calls` | `completed`, `missed`, `rejected`, `cancelled` |
| `notifications` | `missed_call`, `added_to_group`, `reaction`, `mention`, `meeting` |

`unreadCount`, `lastMessage`, trạng thái trực tuyến và phòng họp đang mở được tính khi trả về, không lưu.
