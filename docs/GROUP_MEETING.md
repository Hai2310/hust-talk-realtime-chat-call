# Họp nhóm

Mesh đầy đủ: mỗi người nối trực tiếp với từng người khác, tối đa **8** người.

- Người đầu tiên `meet:join` mở phòng; thành viên khác nhận thông báo và thấy nút **Tham gia**.
- Người vào sau tạo offer tới những người đang có trong phòng.
- Người cuối cùng rời đi thì phòng đóng và được ghi vào lịch sử cuộc gọi.
- Bị xóa khỏi nhóm thì bị đưa ra khỏi phòng (`meet:removed`).

Mesh tốn băng thông theo số người; muốn lớp đông hơn cần SFU (mediasoup, LiveKit).
