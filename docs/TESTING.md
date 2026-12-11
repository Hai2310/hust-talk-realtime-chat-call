# Kiểm thử bản tích hợp 16/12

| Luồng | Kết quả quan sát |
| --- | --- |
| Tài khoản | Hai tài khoản JWT riêng đăng nhập trên Chrome. Danh bạ nhận tài khoản mới. |
| Chat 1–1 | Gửi hai chiều ngay trên web. Cả hai tab còn đủ tin khi tải lại. Tin giống nội dung có ID riêng. |
| Chat nhóm | Thành viên mới vào được nhóm và nhận tin. Thành viên bị xóa rời phòng và mất quyền vào lại. |
| Tin nhắn | API phân trang, trả lời, reaction, ghim, xóa và gửi tệp văn bản qua kiểm thử tích hợp. |
| Gọi 1–1 | Hai tab Chrome headless nhận track âm thanh và khung hình WebRTC khi dùng thiết bị thử. Kết thúc đồng bộ. API lưu và lọc lịch sử theo tài khoản. |
| Màn hình hẹp | Chrome giả lập 390 px hiển thị nút quay về và chuyển được về danh sách hội thoại. |
| Kỹ thuật | TypeScript và Vite build chạy thành công. |

Các bài kiểm thử dùng server cục bộ với kho dữ liệu thử. TURN production, camera/mic vật lý qua hai mạng và địa chỉ triển khai công khai cần xác nhận riêng.
