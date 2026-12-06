# Xử lý sự cố

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
| --- | --- | --- |
| Không bật được camera/micro | Trang không chạy trên `localhost`/HTTPS, hoặc chưa cấp quyền | Dùng `http://localhost:3000` hoặc HTTPS; cấp quyền trong trình duyệt |
| Có hình nhưng là nền hoạt hoạ | Không có thiết bị/ bị từ chối quyền nên `WebRTCManager` dùng luồng tổng hợp | Kiểm tra thiết bị và quyền; xem log `[WebRTC] ... synthetic stream` |
| Cuộc gọi kết nối nhưng không có hình/tiếng giữa hai mạng khác nhau | Chỉ có STUN, NAT đối xứng cần TURN | Thêm TURN server vào `RTC_CONFIG` trong `webrtc.ts` |
| "Gọi thất bại — offline" | Người nhận chưa có socket nào gửi `auth:join` | Đảm bảo người nhận đã đăng nhập và đang mở ứng dụng |
| Mất toàn bộ tin nhắn sau khi chạy lại | Dữ liệu chỉ ở bộ nhớ | Hành vi hiện tại; xem [ROADMAP.md](ROADMAP.md) |
| `EADDRINUSE: address already in use :::3000` | Cổng 3000 đang bận | Đặt `PORT=3001 npm run dev` |
| Upload thất bại | Tệp > 50MB hoặc thiếu quyền ghi `uploads/` | Giảm kích thước; kiểm tra quyền thư mục |
| Giao diện tải lại liên tục khi chỉnh sửa | HMR/watch xung đột | Chạy với `DISABLE_HMR=true` |
| Hai tab hiển thị cùng một người dùng | Tab mới tự đăng nhập bằng user mặc định của server | Đăng xuất rồi đăng nhập user khác, hoặc dùng bộ chuyển user demo — mỗi tab nhớ user riêng trong `sessionStorage` |
