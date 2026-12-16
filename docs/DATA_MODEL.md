# Mô hình dữ liệu

Kiểu dùng chung: [`src/types/index.ts`](../src/types/index.ts). Dạng lưu trữ: [`server/store.ts`](../server/store.ts).

Dữ liệu nằm trong SQLite `data/hustmess.db` (chế độ WAL, module `node:sqlite` có sẵn từ Node 22.13). Người dùng và hội thoại ít, đọc ở mọi request nên giữ trong bộ nhớ và ghi xuống bảng sau mỗi thay đổi (chậm tối đa 250 ms). Tin nhắn, cuộc gọi, thông báo và phiên tăng không giới hạn nên chỉ nằm trong bảng có chỉ mục và được truy vấn khi cần.

| Bảng SQLite | Chỉ mục / ghi chú |
| --- | --- |
| `users`, `conversations` | `data` là JSON của đối tượng; `users.email` có chỉ mục |
| `sessions` | khóa `token_hash`, chỉ mục theo `user_id` |
| `messages` | thứ tự theo `seq`; chỉ mục `(conversation_id)` cho phân trang và tin cuối, `(conversation_id, created_at, sender_id, type)` cho đếm chưa đọc; `messages_fts` là chỉ mục tìm kiếm FTS5 trigram (tìm chuỗi con, không phân biệt hoa thường) |
| `delivery_marks` | mỗi người trong mỗi hội thoại đã được xét "đã nhận" đến tin nào, để khi kết nối lại chỉ xét tin mới |
| `calls`, `call_participants` | tra theo người tham gia, mới nhất trước (tối đa 200 khi tải ứng dụng) |
| `notifications` | chỉ mục `(user_id, created_at)`; giữ 100 thông báo mới nhất mỗi người |

Lần chạy đầu, nếu còn `data/db.json` thì được nhập vào SQLite và đổi tên thành `db.json.migrated`.

Các thực thể (cấu trúc logic):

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
