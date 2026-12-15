# Triển khai HustMess

Một tiến trình Node phục vụ cả API, Socket.IO và bản web đã build (`dist/`), nên chỉ cần một địa chỉ.

## Máy cá nhân qua Cloudflare Tunnel

```bash
npm ci
npm run build
NODE_ENV=production PORT=3010 DATA_DIR=./data-public SEED_DEMO=false npm start
cloudflared --config ~/.cloudflared/hustmess.yml tunnel run
```

`hustmess.yml` trỏ hostname công khai tới `http://127.0.0.1:3010`. Site chỉ truy cập được khi máy, server và tunnel đang chạy.
Sau khi đổi mã giao diện chỉ cần chạy lại `npm run build`; đổi mã server thì khởi động lại tiến trình.

## Render

`render.yaml` mô tả một Web Service: build `npm ci --include=dev && npm run build`, chạy `npm start`, kiểm tra `/api/health`.
Gói Free dùng ổ đĩa tạm nên dữ liệu mất khi khởi động lại; muốn giữ, gắn ổ đĩa bền vững tại `/var/data` (đã đặt sẵn `DATA_DIR`, `UPLOADS_DIR`).
Điền các biến `FIREBASE_*` và `TURN_*` trong dashboard của Render.

## Đăng nhập Google

Thêm tên miền công khai vào Firebase Console, mục Authentication, Settings, Authorized domains. Thiếu bước này nút Google báo lỗi.

## Gọi video qua hai mạng khác nhau

Cần TURN: đặt `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`. Server chỉ gửi cho người đã đăng nhập (`/api/config`).

## Kiểm tra sau triển khai

`curl https://<tên miền>/api/health`, rồi dùng hai tài khoản trên hai trình duyệt: nhắn tin hai chiều, gửi tệp, gọi thoại và video.
