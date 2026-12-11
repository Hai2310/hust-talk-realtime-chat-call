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
- Trường tính toán khi trả về: `lastMessage`, `unreadCount` (hiện luôn `0`).

## Message

- `type`: `text｜image｜file｜audio｜call_log｜system`.
- `attachments[]`, `replyTo { id, senderName, content }`, `reactions[] { emoji, userId, userName }`.
- `isPinned`, `isEdited`, `status` (`sending｜sent｜delivered｜read`).

## Attachment

`id`, `name`, `url` (`/uploads/...`), `size` (byte), `mimeType` và `type`
(`image｜video｜audio｜document｜file`) do server suy ra từ MIME.

## CallRecord

`id`, `conversationId`, `callerId`, `receiverId?`, `type` (`audio｜video`),
`status` (`completed｜missed｜rejected`), `duration` (giây), `createdAt`.
