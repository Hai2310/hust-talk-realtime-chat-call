# Triển khai

## Chạy thử

Dùng Node theo `.nvmrc`. Chạy `npm ci`, tạo `.env` từ `.env.example` và đặt `JWT_SECRET` bằng chuỗi từ `openssl rand -hex 32`. Chạy `npm run dev` rồi mở `http://localhost:3000`.

## Chạy bản production

Chạy `npm ci --include=dev`, `npm run build` và `npm start`. Express phục vụ React, API và Socket.IO trên cùng địa chỉ. Endpoint kiểm tra tiến trình là `/api/health`.

Tệp `render.yaml` cấu hình một dịch vụ demo với biến JWT tự sinh. Gói Free của Render dùng ổ đĩa tạm. Muốn giữ dữ liệu qua lần triển khai lại, dùng một dịch vụ có ổ đĩa bền vững và trỏ `CHAT_DATA_DIR`, `CHAT_UPLOAD_DIR` vào ổ đó. [Cấu hình Blueprint của Render](https://render.com/docs/blueprint-spec) · [Ổ đĩa bền vững của Render](https://render.com/docs/disks)
