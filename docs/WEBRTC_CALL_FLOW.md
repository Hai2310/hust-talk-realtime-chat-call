# Luồng gọi thoại và video 1–1

Trình duyệt xin quyền mic/camera, lấy cấu hình ICE qua `GET /api/rtc-config` và gửi `call:invite`.
Người nhận chọn chấp nhận hoặc từ chối. Với cuộc gọi được chấp nhận, Socket.IO chuyển tiếp SDP và ICE giữa hai bên. Media đi trực tiếp khi ICE tìm được đường đi, hoặc qua TURN nếu cần relay. Mic/camera yêu cầu HTTPS hoặc localhost.

Server ghi cuộc gọi đã nhận, nhỡ hoặc bị từ chối. Khi chưa có người nhận sau 45 giây, server đóng luồng mời gọi và lưu cuộc gọi nhỡ.

## Cấu hình STUN/TURN

Mặc định backend trả STUN. Để dùng coturn, đặt `TURN_URLS` và `TURN_SHARED_SECRET` trên server. Các URL phân cách bằng dấu phẩy và phải trỏ tới TURN đã hoạt động. Cấu hình cùng khóa cho coturn với `use-auth-secret` và `static-auth-secret`. API chỉ trả thông tin truy cập tạm thời cho người đã đăng nhập. [Tài liệu coturn](https://github.com/coturn/coturn/blob/master/README.turnserver)

Để xác nhận relay, gọi qua hai mạng khác nhau và kiểm tra loại ICE candidate được chọn trong `chrome://webrtc-internals`. Kết quả kiểm thử localhost chỉ xác nhận luồng WebRTC và phát media giữa hai tab.
