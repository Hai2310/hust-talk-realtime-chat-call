# Hệ thống thiết kế giao diện

Giao diện dùng **Tailwind CSS 4** với design token màu HUST khai báo trong
[`src/index.css`](../src/index.css) bằng `@theme`.

| Token | Giá trị | Dùng cho |
| --- | --- | --- |
| `hust-primary` | `#B5121B` | Màu thương hiệu, nút chính |
| `hust-deep` | `#8F0D16` | Trạng thái hover/nhấn, nhấn mạnh |
| `hust-bright` | `#D72638` | Điểm nhấn sáng |
| `hust-soft` | `#FFF0F1` | Nền nhạt cho vùng được chọn |
| `hust-bg` | `#F7F8FA` | Nền trang |
| `hust-surface` | `#FFFFFF` | Thẻ, panel |
| `hust-secondary-surface` | `#F1F3F6` | Nền phụ, ô nhập |
| `hust-text` / `hust-text-muted` | `#18202B` / `#667085` | Chữ chính / chữ phụ |
| `hust-border` | `#E6E8ED` | Đường viền |

Dùng trong class: `bg-hust-primary`, `text-hust-text-muted`, `border-hust-border`...

## Phông chữ

`Be Vietnam Pro` (hỗ trợ tiếng Việt tốt), dự phòng `Inter` và font hệ thống; tải từ Google Fonts
trong `index.html`.

## Khác

- Thanh cuộn tuỳ biến 6px, bo tròn (trong `index.css`).
- Logo HUST: `HustLogo` (rút gọn) và `HustOfficialLogo` (đầy đủ) trong `components/common`.
- Icon từ `lucide-react`; hiệu ứng chuyển cảnh bằng `motion`.
