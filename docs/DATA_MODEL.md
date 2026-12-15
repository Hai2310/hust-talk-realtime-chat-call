# Mô hình dữ liệu

Các kiểu được định nghĩa trong [`src/types/index.ts`](../src/types/index.ts) (client) và lặp lại
dưới dạng `interface` trong `server.ts`.

```mermaid
erDiagram
  USER ||--o{ CONVERSATION_MEMBER : "tham gia"
  CONVERSATION ||--|{ CONVERSATION_MEMBER : "có"
  CONVERSATION ||--o{ MESSAGE : "chứa"
  MESSAGE ||--o{ ATTACHMENT : "đính kèm"
  MESSAGE ||--o{ REACTION : "nhận"
  CONVERSATION ||--o{ CALL_RECORD : "ghi lại"
```

## User

| Trường | Kiểu | Ghi chú |
| --- | --- | --- |
| `id` | string | `user-1`..., hoặc phần trước `@` của email / MSSV khi đăng ký |
| `name`, `email`, `avatar` | string | |
| `mssv`, `faculty`, `bio` | string? | Mã số sinh viên, khoa/trường, tiểu sử |
| `status` | `online｜away｜busy｜offline` | Cập nhật qua `presence:update` |
| `statusMessage`, `lastSeen` | string? | |
| `role` | `student｜lecturer｜admin`? | |

## Conversation

- `type`: `direct` hoặc `group`; `members[]` gồm `userId`, `role` (`owner｜admin｜member`), `joinedAt`.
- Với hội thoại `direct`, API trả `name`/`avatar` của người còn lại và trường `otherUser`.
- API trả về tin cuối `lastMessage` và số tin chưa xem `unreadCount` của tài khoản đang đăng nhập. Tin của chính mình, thông báo hệ thống và nhật ký cuộc gọi không tính vào số này.

## Message

- `type`: `text｜image｜file｜audio｜call_log｜system`.
- `attachments[]`, `replyTo { id, senderName, content }`, `reactions[] { emoji, userId, userName }`.
- `isPinned` và `isEdited` cho biết tin được ghim hoặc chỉnh sửa.
- Trình duyệt tạo `clientId` cho từng lần gửi để ghép tin tạm với kết quả HTTP và Socket.IO. Hai lần gửi cùng nội dung vẫn tạo hai tin.
- `status` chuyển từ `sending` trên máy gửi sang `sent` khi máy chủ lưu thành công. Tin chuyển sang `delivered` khi có người nhận xác nhận và sang `read` khi có người xem.
- `deliveredTo` và `readBy` chứa ID người nhận và người xem, mỗi người chỉ tính một lần. Với nhóm, số trong ngoặc đếm những người đã đạt trạng thái đang hiển thị. Ví dụ “Đã xem (2)” nghĩa là hai người đã xem, không tính người gửi.
- Bản lưu mẫu cũ có `status` là `read` nhưng thiếu `readBy` được coi là đã xem, không suy đoán danh sách người xem.

## Attachment

`id`, `name`, `url` (`/uploads/...`), `size` (byte), `mimeType` và `type`
(`image｜video｜audio｜document｜file`) do server suy ra từ MIME.

## CallRecord

`id`, `conversationId`, `callerId`, `receiverId?`, `type` (`audio｜video`),
`status` (`completed｜missed｜rejected`), `duration` (giây), `createdAt`.
