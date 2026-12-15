# Luồng cuộc gọi

1. A gửi `call:start`; server kiểm tra B trực tuyến và không bận, rồi gửi `call:incoming`.
2. B gửi `call:accept`; A nhận `call:accepted`, tạo offer. SDP và ICE đi qua `call:signal`.
3. Một trong hai gửi `call:end` (hoặc mất kết nối). Server ghi lịch sử và thêm tin loại `call` vào hội thoại.

Không trả lời sau 40 giây tính là cuộc gọi nhỡ.

## Media

Mỗi kết nối luôn có **một** transceiver âm thanh và **một** transceiver video
([`src/services/webrtc.ts`](../src/services/webrtc.ts)). Bật/tắt camera và chia sẻ màn hình chỉ là
`replaceTrack`, không cần thương lượng lại. Trạng thái mic/camera/màn hình gửi riêng qua `call:media`.

Không có camera thì gọi bằng tiếng; không có cả micro thì vào ở chế độ chỉ nghe. Không dùng hình giả.

Khi mạng chập chờn, bên tạo offer tự thử nối lại đường truyền (ICE restart) sau 3 giây, hoặc ngay khi kết nối hỏng.

## NAT

Mặc định chỉ có STUN. Thêm TURN bằng `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`.
