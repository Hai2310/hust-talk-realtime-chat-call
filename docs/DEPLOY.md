# Triển khai HustMess trên Render và Firebase

## Chạy trên máy

Dùng Node theo `.nvmrc`, chạy `npm ci` và sao chép `.env.example` thành `.env`. Điền `JWT_SECRET` bằng chuỗi tạo từ `openssl rand -hex 32`, rồi chạy `npm run dev`. Truy cập `http://localhost:3000`. Khi dev, để trống `VITE_API_BASE_URL` để giao diện dùng chung địa chỉ với API và Socket.IO.

## Backend trên Render

1. Tạo Node Web Service từ repo nhóm và chọn nhánh chứa bản triển khai đã được push.
2. Đặt Build Command là `npm ci --include=dev` và Start Command là `npm start`. Dùng `/api/health` làm đường dẫn kiểm tra.
3. Thêm biến bí mật `JWT_SECRET` trên Render, đặt `BACKEND_ONLY=true` và điền `FRONTEND_ORIGINS` bằng URL Firebase thật. Có thể liệt kê cả `https://<project-id>.web.app` và `https://<project-id>.firebaseapp.com`, cách nhau bằng dấu phẩy.
4. Kiểm tra `https://<service>.onrender.com/api/health`. Tệp `render.yaml` có sẵn các thiết lập tương ứng khi dùng Blueprint.

Gói Free sử dụng ổ đĩa tạm. Để lưu qua lần khởi động hoặc triển khai lại, dùng dịch vụ có ổ đĩa bền vững và đặt `CHAT_DATA_DIR`, `CHAT_UPLOAD_DIR` vào ổ đó. [Render Web Services](https://render.com/docs/web-services) · [Ổ đĩa bền vững](https://render.com/docs/disks)

## Frontend trên Firebase Hosting

Tạo hoặc chọn Firebase project dành cho nhóm. Thay cả hai giá trị trong lệnh dưới đây bằng tên thật của dịch vụ:

```bash
VITE_API_BASE_URL=https://<service>.onrender.com npm run build
firebase deploy --only hosting --project <project-id>
```

Firebase đọc thư mục `dist` từ `firebase.json`. Dùng link `https://<project-id>.web.app` làm link demo trong báo cáo. Biến Vite chỉ chứa địa chỉ công khai của backend, khóa JWT và TURN chỉ đặt trên Render. [Hướng dẫn Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart)

## Kiểm tra sau triển khai

Dùng hai tài khoản trên URL Firebase. Kiểm tra đăng nhập, nhắn tin hai chiều, tải lại trang, mở ảnh hoặc tệp đã gửi và gọi thoại/video. Ngay cả khi danh sách tệp hiển thị, hãy mở một tệp thật để xác nhận trình duyệt tải đúng từ Render. Gọi qua hai mạng khác nhau để kiểm chứng TURN sau khi có dịch vụ relay.
