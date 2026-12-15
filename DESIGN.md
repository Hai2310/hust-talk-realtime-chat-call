# HustMess — "Cổng Bách khoa"

Nguồn chân lý duy nhất cho giao diện. Token nằm trong `src/index.css`.

## Ý tưởng

Messenger quen tay của sinh viên Bách khoa. Bản sắc đến từ hai thứ có thật của
trường: màu đỏ cờ và chính logo của trường.

## Quy tắc

- **Mảng đỏ đặc** ở thanh điều hướng, bong bóng tin của mình và nút chính. Không gradient,
  không phát sáng, không blur trang trí.
- **Vàng sao** (`--gold`) chỉ để báo hiệu: chưa đọc trên nền đỏ, tin đã ghim.
- **Màu lấy từ logo**: đỏ `#ce1628`, vàng `#f3c108`.
- **Màn đăng nhập**: logo là dấu hiệu thương hiệu nhỏ ở góc trên trái cạnh tên HustMess. Nhân vật chính là chính app:
  khung chat có cuộc họp đang mở nhô lên từ đáy nửa đỏ (từ 1500px thêm thẻ cuộc gọi chồng lên). Hội thoại hiện lần lượt và
  vòng sáng quanh người đang nói là chuyển động duy nhất của trang.
- **Logo trường** (`public/logo.png`) thay cho mọi họa tiết: màn đăng nhập (góc trên trái),
  thanh điều hướng, trạng thái trống và nền cuộc gọi thoại (phồng nhẹ theo giọng nói). Không vẽ lại hay đổi màu logo.
- **Chỉ có giao diện sáng**, trắng và đỏ (yêu cầu của chủ dự án). Màn cuộc gọi video là nền tối duy nhất
- Nền trắng, panel phụ xám rất nhạt. Panel phân tách bằng đường kẻ 1px, không đổ bóng.
  Bóng chỉ dành cho lớp nổi (menu, hộp thoại).
- Chữ: Be Vietnam Pro (thiết kế cho tiếng Việt). Thân 14–15px, nhỏ nhất 12px.
  Không dùng nhãn IN HOA giãn chữ.
- Bo góc theo vai trò: bong bóng 18px (đuôi 5px), nút và ô nhập 10px, avatar tròn,
  khung layout vuông.
- Ảnh đại diện mặc định là chữ cái đầu, không dùng ảnh người mẫu.
- Chuyển động chỉ để trả lời thao tác (≤200ms, ease-out); tôn trọng `prefers-reduced-motion`.
- Lời văn: câu thường, nói đúng việc sẽ xảy ra, không quảng cáo ("HD", "cực mượt").

## Bố cục

- ≥ 900px: thanh đỏ 76px | danh sách 336px | nội dung | thông tin 320px (bật/tắt).
- < 900px: một cột; danh sách → hội thoại (nút quay lại); thanh điều hướng đỏ ở đáy.
