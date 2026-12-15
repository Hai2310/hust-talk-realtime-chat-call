# Xác thực và phạm vi dữ liệu

- Bcrypt bảo vệ mật khẩu trong bản lưu. JWT có thời hạn một giờ và được kiểm tra trên các API nghiệp vụ và Socket.IO.
- Đọc/gửi tin và tương tác với tin yêu cầu là thành viên. Xóa tin yêu cầu đúng người gửi. Thêm/xóa thành viên yêu cầu quyền chủ nhóm.
- Tín hiệu WebRTC dùng ID cuộc gọi và chỉ chuyển tiếp giữa hai socket đã vào cuộc gọi. Lịch sử gọi được lọc theo tài khoản.
- Tệp tải lên yêu cầu đăng nhập. Server giới hạn dung lượng và định dạng, dùng tên tệp sinh ngẫu nhiên và chặn trình duyệt suy đoán kiểu nội dung. Đường dẫn tệp vẫn truy cập được nếu đã có URL. Dùng dữ liệu mẫu khi demo công khai.
- Đặt khóa JWT và TURN ở server. Cấu hình lưu trữ phù hợp và kiểm thử trên HTTPS trước khi dùng với dữ liệu thật.
