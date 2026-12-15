# Xử lý sự cố

| Triệu chứng | Cách xử lý |
| --- | --- |
| Không bật được camera/micro | Dùng `localhost` hoặc HTTPS và cấp quyền; ứng dụng khác có thể đang giữ camera |
| Gọi được nhưng không có hình/tiếng giữa hai mạng | Cấu hình TURN (`TURN_URL`...) |
| "Không trực tuyến" khi gọi | Người nhận phải đang mở ứng dụng |
| Muốn làm lại dữ liệu mẫu | Dừng server, xóa `data/`, chạy lại |
| `EADDRINUSE` | `PORT=3001 npm run dev` |
| Tải tệp thất bại | Tối đa 25MB; kiểm tra quyền ghi `uploads/` |
