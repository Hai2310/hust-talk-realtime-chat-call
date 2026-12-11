# Hướng dẫn phát triển

## Chuẩn bị

```bash
npm ci               # dùng package-lock.json
npm run dev          # http://localhost:3000
npm run lint         # tsc --noEmit
```

`npm run dev` chạy `tsx server.ts`: Express khởi động Vite ở middleware mode nên **không cần chạy
Vite riêng**. Sửa file trong `src/` sẽ HMR; sửa `server.ts` cần khởi động lại.

Tạo .env từ .env.example và đặt JWT_SECRET trước khi chạy server.

## Quy ước

- TypeScript nghiêm ngặt về kiểu; kiểu dùng chung đặt ở `src/types/index.ts`.
- Mỗi khu vực UI một thư mục trong `src/components/`; component dùng `React.FC` + props interface.
- Chuỗi hiển thị phải đi qua `t()` (xem [I18N.md](I18N.md)).
- Gọi REST qua `src/services/api.ts`, không `fetch` trực tiếp trong component.
- Thông điệp commit theo [Conventional Commits](https://www.conventionalcommits.org/):
  `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`...

## Thêm một endpoint REST

1. Khai báo route trong `server.ts` (nhóm "REST API Routes").
2. Thêm hàm tương ứng vào đối tượng `api` trong `src/services/api.ts`.
3. Cập nhật kiểu trong `src/types/index.ts` nếu có dữ liệu mới.
4. Ghi vào [API.md](API.md).

## Thêm một sự kiện Socket.IO

1. Xử lý trong `io.on('connection', ...)` của `server.ts`.
2. Lắng nghe trong `useEffect` của `App.tsx` (nhớ `socket.off` khi cleanup).
3. Ghi vào [SOCKET_EVENTS.md](SOCKET_EVENTS.md).

## Thư mục sinh ra khi chạy

- `uploads/` — tệp người dùng tải lên (đã được `.gitignore`).
- `dist/` — kết quả `npm run build`.
