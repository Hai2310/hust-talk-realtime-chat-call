<div align="center">

<img src="public/logo.png" alt="Logo Đại học Bách khoa Hà Nội" width="84">

# HustMess

**Nhắn tin và gọi thời gian thực cho sinh viên Đại học Bách khoa Hà Nội**

Chat riêng và nhóm, chia sẻ tệp, tin nhắn thoại, gọi thoại/video WebRTC và phòng họp nhóm ngay trên trình duyệt.

![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2022.13-CE1628?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-7-CE1628?style=flat-square)
![React](https://img.shields.io/badge/React-19-CE1628?style=flat-square)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-CE1628?style=flat-square)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-CE1628?style=flat-square)
![WebRTC](https://img.shields.io/badge/WebRTC-P2P%20%2B%20mesh-CE1628?style=flat-square)

[Giao diện](#giao-diện) · [Tính năng](#tính-năng) · [Chạy thử](#bắt-đầu-nhanh) · [Kiến trúc](#kiến-trúc) · [Triển khai](#triển-khai) · [Tài liệu](#tài-liệu)

<br>

<img src="docs/screenshots/chat-group.png" alt="Màn hình chat nhóm của HustMess" width="100%">

</div>

## Giới thiệu

HustMess gom ba việc sinh viên hay làm ở ba nơi khác nhau (nhắn tin lớp, gửi tài liệu, họp nhóm bài tập lớn) vào một ứng dụng web. Đăng nhập bằng email hoặc MSSV, không cần cài đặt gì.

Đây là bài tập lớn môn **Công nghệ Web và dịch vụ trực tuyến** (IT4409), lớp 172921, giảng viên hướng dẫn **Đỗ Bá Lâm**.

Toàn bộ ứng dụng viết bằng TypeScript. Một tiến trình Node phục vụ cả REST API, Socket.IO và giao diện React, dữ liệu lưu trong SQLite, nên chạy được chỉ với một lệnh.

## Giao diện

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/login.png" alt="Màn hình đăng nhập"></td>
    <td width="50%"><img src="docs/screenshots/chat-info.png" alt="Bảng thông tin nhóm"></td>
  </tr>
  <tr>
    <td align="center">Đăng nhập bằng email, MSSV hoặc Google</td>
    <td align="center">Thông tin nhóm: thành viên, vai trò, tệp đã chia sẻ</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/call-incoming.png" alt="Thẻ cuộc gọi đến"></td>
    <td><img src="docs/screenshots/call-video.png" alt="Gọi video 1-1"></td>
  </tr>
  <tr>
    <td align="center">Cuộc gọi đến hiện trên mọi màn hình</td>
    <td align="center">Gọi video 1-1</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/call-meeting.png" alt="Phòng họp nhóm ba người"></td>
    <td><img src="docs/screenshots/contacts.png" alt="Danh bạ"></td>
  </tr>
  <tr>
    <td align="center">Họp nhóm, lưới tự xếp theo số người</td>
    <td align="center">Danh bạ và trạng thái trực tuyến</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/calls.png" alt="Lịch sử cuộc gọi"></td>
    <td><img src="docs/screenshots/settings.png" alt="Trang cài đặt"></td>
  </tr>
  <tr>
    <td align="center">Lịch sử cuộc gọi</td>
    <td align="center">Hồ sơ, trạng thái, đổi mật khẩu, ngôn ngữ</td>
  </tr>
</table>

<details>
<summary><b>Trên điện thoại</b></summary>
<br>
<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/mobile-login.png" alt="Đăng nhập trên điện thoại"></td>
    <td width="33%"><img src="docs/screenshots/mobile-list.png" alt="Danh sách hội thoại trên điện thoại"></td>
    <td width="33%"><img src="docs/screenshots/mobile-chat.png" alt="Khung chat trên điện thoại"></td>
  </tr>
</table>
</details>

> Ảnh chụp từ ứng dụng thật với dữ liệu mẫu. Trong cuộc gọi, camera được thay bằng thẻ chữ cái tên của từng người.

## Tính năng

### Nhắn tin

| Tính năng | Chi tiết |
| --- | --- |
| Chat riêng và nhóm | Hiện ngay khi gửi, báo "đang nhập", đếm tin chưa đọc |
| Trạng thái tin | Đang gửi, Đã gửi, Đã nhận, Đã xem. Gửi lỗi thì có nút thử lại, không bị nhân đôi |
| Thao tác | Trả lời, thả cảm xúc, sửa, thu hồi, ghim, chuyển tiếp, nhắc tên `@Tên` |
| Tệp và giọng nói | Ảnh, video, tài liệu đến 25 MB (kéo thả hoặc dán), tin nhắn thoại |
| Tìm kiếm | Người, hội thoại, nội dung tin và tên tệp đính kèm |
| Lịch sử | Tải theo trang, bấm xem tin cũ hơn |

### Gọi và họp

| Tính năng | Chi tiết |
| --- | --- |
| Gọi 1-1 | Thoại hoặc video, bật tắt mic và camera, chia sẻ màn hình, thu nhỏ để vừa gọi vừa nhắn |
| Xử lý cuộc gọi | Chuông 40 giây, ghi cuộc gọi nhỡ, từ chối, hủy, báo máy bận hoặc không trực tuyến |
| Mạng yếu | Tự nối lại đường truyền (ICE restart), hỗ trợ TURN cho mạng chặn kết nối trực tiếp |
| Họp nhóm | Tối đa 8 người (mesh), người vào sau bấm "Tham gia" |

### Nhóm và tài khoản

| Tính năng | Chi tiết |
| --- | --- |
| Quản lý nhóm | Trưởng nhóm, phó nhóm, thành viên; đổi tên và ảnh, thêm, xóa, rời nhóm |
| Tùy chọn riêng | Ghim và tắt thông báo từng hội thoại |
| Thông báo | Được nhắc tên, được thả cảm xúc, được thêm vào nhóm, cuộc gọi nhỡ |
| Đăng nhập | Email hoặc MSSV; Google qua Firebase (tùy chọn) |
| Giao diện | Tiếng Việt và English, dùng được trên máy tính và điện thoại |

## Bắt đầu nhanh

Cần **Node.js 22.13 trở lên**. Không cần cài cơ sở dữ liệu.

```bash
git clone https://github.com/Hai2310/hust-talk-realtime-chat-call.git
cd hust-talk-realtime-chat-call
npm install
npm run dev
```

Mở <http://localhost:3000>. Để thử nhắn và gọi giữa hai người, mở hai tab rồi chọn hai tài khoản mẫu khác nhau trên màn đăng nhập.

### Tài khoản mẫu

Mật khẩu chung là `123456`.

| MSSV | Họ tên | Vai trò |
| --- | --- | --- |
| `20235678` | Minh Hải | Sinh viên |
| `20221456` | Thu Trang | Sinh viên |
| `20233112` | Đức Anh | Sinh viên |
| `20214980` | Lê Hoàng | Sinh viên |
| `GV201088` | Nguyễn Văn Dũng | Giảng viên |

> Khi chạy thật, đặt `SEED_DEMO=false` **trước lần khởi động đầu tiên** để không tạo các tài khoản này.

## Cấu hình

Chép [`.env.example`](.env.example) thành `.env.local`. Mọi biến đều không bắt buộc.

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `PORT` | `3000` | Cổng HTTP |
| `NODE_ENV` | | Đặt `production` để phục vụ bản đã build trong `dist/` |
| `DATA_DIR` | `./data` | Thư mục chứa cơ sở dữ liệu `hustmess.db` |
| `UPLOADS_DIR` | `./uploads` | Thư mục tệp người dùng tải lên |
| `SEED_DEMO` | `true` | `false` để khởi tạo trống |
| `STUN_URL` | STUN của Google | Máy chủ STUN |
| `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` | | Máy chủ TURN, nhiều địa chỉ ngăn cách bằng dấu phẩy |
| `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID` | | Bật nút "Đăng nhập với Google" |

<details>
<summary><b>Bật đăng nhập Google</b></summary>
<br>

1. Tạo dự án trong [Firebase Console](https://console.firebase.google.com) và thêm một Web app.
2. Trong **Authentication → Sign-in method**, bật provider **Google**.
3. Trong **Authentication → Settings → Authorized domains**, thêm tên miền chạy ứng dụng.
4. Điền bốn biến `FIREBASE_*` vào `.env.local` rồi khởi động lại.

</details>

<details>
<summary><b>Khi nào cần TURN</b></summary>
<br>

Hai máy cùng mạng thường nối được trực tiếp. Khi gọi giữa 4G và wifi trường, hoặc qua tường lửa chặt, cần máy chủ TURN để chuyển tiếp âm thanh và hình ảnh. Thông tin TURN chỉ được gửi cho người đã đăng nhập.

</details>

## Kiến trúc

```mermaid
flowchart LR
    subgraph client["Trình duyệt (React)"]
        ui["Giao diện"]
        rtc["WebRTC"]
    end
    subgraph server["Máy chủ Node.js"]
        rest["REST API<br>Express"]
        sock["Socket.IO<br>trạng thái và báo hiệu"]
        db[("SQLite<br>hustmess.db")]
        files[("uploads/")]
    end
    google["Firebase<br>Authentication"]
    turn["STUN / TURN"]

    ui -->|ghi dữ liệu| rest
    sock -->|đẩy sự kiện| ui
    rtc <-->|SDP, ICE| sock
    rest --> db
    rest --> files
    rest --> sock
    ui -.->|đăng nhập Google| google
    rtc -.-> turn
    rtc <-->|âm thanh, hình ảnh trực tiếp| peer["Trình duyệt khác"]
```

Ba nguyên tắc thiết kế:

- **Ghi qua REST, nhận qua socket.** Mỗi tin gửi kèm `clientId` để ghép bản hiển thị tạm với tin thật.
- **Máy chủ quyết định** quyền thành viên, trạng thái cuộc gọi và lịch sử.
- **Media đi thẳng giữa các trình duyệt.** Máy chủ chỉ chuyển tín hiệu, không xử lý âm thanh và hình ảnh.

<details>
<summary><b>Luồng gửi một tin nhắn</b></summary>

```mermaid
sequenceDiagram
    participant A as Người gửi
    participant S as Máy chủ
    participant B as Người nhận
    A->>A: Hiện tin tạm (Đang gửi)
    A->>S: POST /api/conversations/:id/messages
    S->>S: Kiểm tra thành viên, lưu SQLite
    S-->>A: message:new (Đã gửi)
    S-->>B: message:new
    alt Người nhận đang trực tuyến
        S-->>A: message:delivered (Đã nhận)
    else Đang ngoại tuyến
        B->>S: Kết nối lại
        S-->>A: message:delivered
    end
    B->>S: POST /api/conversations/:id/read
    S-->>A: conversation:read (Đã xem)
```

</details>

<details>
<summary><b>Luồng cuộc gọi 1-1</b></summary>

```mermaid
sequenceDiagram
    participant A as Người gọi
    participant S as Máy chủ
    participant B as Người nghe
    A->>S: call:start
    S->>S: Kiểm tra trực tuyến và không bận
    S-->>B: call:incoming
    B->>S: call:accept
    S-->>A: call:accepted
    A->>S: call:signal (offer)
    S-->>B: call:signal
    B->>S: call:signal (answer, ICE)
    S-->>A: call:signal
    A-->>B: Âm thanh và hình ảnh trực tiếp
    A->>S: call:end
    S-->>B: call:ended
    S->>S: Ghi lịch sử, thêm tin loại "call"
```

</details>

## Công nghệ

| Lớp | Công cụ |
| --- | --- |
| Giao diện | React 19, TypeScript, Vite 8, Tailwind CSS 4, lucide-react |
| Máy chủ | Node.js, Express 4, Socket.IO 4, multer, tsx |
| Dữ liệu | SQLite qua module `node:sqlite` có sẵn, chỉ mục tìm kiếm FTS5 |
| Thời gian thực | Socket.IO cho tin nhắn, WebRTC cho gọi và họp |
| Xác thực | Mật khẩu băm scrypt, token phiên, Firebase Authentication |
| Kiểm thử | `node:test` |

## Dữ liệu và hiệu năng

Người dùng và hội thoại được giữ trong bộ nhớ và ghi xuống SQLite. Tin nhắn, cuộc gọi, thông báo và phiên đăng nhập chỉ nằm trong bảng có chỉ mục, cần phần nào truy vấn phần đó.

Kết quả đo với 100.000 tin nhắn trên máy phát triển (chỉ để tham khảo):

| Thao tác | Thời gian |
| --- | --- |
| Tải 40 tin gần nhất của một phòng | khoảng 1 ms |
| Đếm tin chưa đọc | khoảng 1 ms |
| Tìm kiếm trong 50 hội thoại | khoảng 1 ms |
| Kiểm tra tin chưa nhận lần đầu, 50 hội thoại | khoảng 100 ms |
| Gửi qua HTTP đến lúc người nhận có tin (cùng máy) | trung vị khoảng 4 ms |

Nâng cấp từ bản cũ không cần thao tác gì: nếu còn `data/db.json`, lần chạy đầu sẽ nhập vào SQLite và đổi tên tệp cũ thành `db.json.migrated`. Chi tiết bảng và chỉ mục ở [docs/DATA_MODEL.md](docs/DATA_MODEL.md).

## API

<details>
<summary><b>REST</b></summary>
<br>

Trừ `health`, `config` và đăng nhập, đăng ký, mọi route cần `Authorization: Bearer <token>`.

| Method | Đường dẫn | Việc |
| --- | --- | --- |
| GET | `/api/health`, `/api/config` | Tình trạng máy chủ, cấu hình cho client |
| POST | `/api/auth/register`, `/login`, `/google`, `/logout` | Tài khoản và phiên |
| GET | `/api/bootstrap` | Dữ liệu khởi tạo sau khi đăng nhập |
| PATCH | `/api/me` | Hồ sơ và tùy chọn |
| POST | `/api/me/password` | Đổi mật khẩu |
| POST | `/api/conversations/direct`, `/group` | Mở chat riêng, tạo nhóm |
| PATCH | `/api/conversations/:id`, `/:id/prefs` | Sửa nhóm; ghim, tắt thông báo |
| POST, PATCH, DELETE | `/api/conversations/:id/members` | Quản lý thành viên |
| GET, POST | `/api/conversations/:id/messages` | Lịch sử theo trang, gửi tin |
| POST | `/api/conversations/:id/read` | Đánh dấu đã xem |
| PATCH, DELETE | `/api/messages/:id` | Sửa, thu hồi |
| POST | `/api/messages/:id/reaction`, `/pin` | Cảm xúc, ghim |
| GET | `/api/search?q=` | Tìm tin nhắn |
| POST | `/api/upload` | Tải tệp lên |
| POST | `/api/notifications/read` | Đọc thông báo |

Đầy đủ tham số ở [docs/API.md](docs/API.md).

</details>

<details>
<summary><b>Sự kiện Socket.IO</b></summary>
<br>

| Nhóm | Client gửi | Máy chủ gửi |
| --- | --- | --- |
| Tin nhắn | `typing` | `message:new`, `message:updated`, `message:delivered`, `typing` |
| Hội thoại | | `conversation:upsert`, `conversation:read`, `conversation:removed` |
| Gọi 1-1 | `call:start`, `call:accept`, `call:reject`, `call:end`, `call:signal`, `call:media` | `call:incoming`, `call:accepted`, `call:answered-elsewhere`, `call:ended`, `call:record` |
| Họp nhóm | `meet:join`, `meet:leave`, `meet:signal`, `meet:media` | `meet:peer-joined`, `meet:peer-left`, `meet:removed` |
| Khác | | `user:updated`, `notification:new` |

Chi tiết ở [docs/SOCKET_EVENTS.md](docs/SOCKET_EVENTS.md).

</details>

## Triển khai

```bash
npm ci
npm run build
SEED_DEMO=false npm start
```

- Camera và micro chỉ hoạt động trên `localhost` hoặc **HTTPS**.
- Phải giữ bền hai thư mục `data/` và `uploads/`, nên sao lưu định kỳ.
- Chỉ chạy **một** tiến trình máy chủ, vì trạng thái trực tuyến và cuộc gọi nằm trong bộ nhớ.

Hai cách đã có hướng dẫn trong [docs/DEPLOY.md](docs/DEPLOY.md):

| Cách | Phù hợp khi |
| --- | --- |
| Cloudflare Tunnel | Chạy trên máy cá nhân, cần địa chỉ HTTPS công khai để demo |
| Render (`render.yaml`) | Cần chạy liên tục; phải gắn ổ đĩa bền tại `/var/data` |

## Kiểm thử

```bash
npm test          # 18 test: lưu trữ, phiên đăng nhập, quyền truy cập, trạng thái tin, đăng ký
npm run lint      # kiểm tra kiểu TypeScript
npm run build     # build giao diện

node --import tsx scripts/bench-chat.ts       # đo dựng danh sách phòng và kết nối lại
node --import tsx scripts/bench-delivery.ts   # đo độ trễ giao tin
```

Danh sách kiểm tra bằng tay ở [docs/TESTING.md](docs/TESTING.md).

## Bảo mật

- Mật khẩu băm scrypt; máy chủ chỉ lưu bản băm SHA-256 của token phiên.
- Đăng xuất hoặc đổi mật khẩu sẽ thu hồi phiên và ngắt luôn kết nối đang mở.
- Sai mật khẩu 8 lần trong 10 phút thì bị tạm chặn.
- Mọi thao tác đọc, ghi, gọi đều kiểm tra tư cách thành viên.
- Tệp tải lên được đổi tên và không thể chạy như một trang web.
- Phản hồi API không được lưu đệm.

## Giới hạn đã biết

- Phiên đăng nhập chưa tự hết hạn; chưa xác minh email sinh viên.
- Ai có đường dẫn tệp trong `/uploads` đều tải được.
- Chưa có thông báo đẩy khi đã đóng trang.
- Phòng họp mesh tối đa 8 người và tốn băng thông khi đông; lớp lớn hơn cần máy chủ SFU.
- Gọi video mới kiểm thử tự động bằng camera giả; chưa thử đầy đủ trên thiết bị thật, iOS Safari và dưới tải lớn.

Xem [docs/SECURITY.md](docs/SECURITY.md) và [docs/ROADMAP.md](docs/ROADMAP.md).

## Cấu trúc thư mục

```text
.
├── server.ts              Khởi động Express, Socket.IO và Vite
├── server/
│   ├── api.ts             REST API
│   ├── auth.ts            Đăng ký, đăng nhập, phiên
│   ├── context.ts         Trạng thái chung, đẩy sự kiện
│   ├── realtime.ts        Socket.IO: trực tuyến, gọi, họp
│   ├── store.ts           Lớp lưu trữ SQLite
│   ├── firebase.ts        Xác minh đăng nhập Google
│   └── seed.ts            Dữ liệu mẫu
├── shared/                Quy tắc dùng chung cho client và server
├── src/
│   ├── components/        Giao diện: chat, calls, các trang
│   ├── state/             Dữ liệu thời gian thực, cuộc gọi
│   ├── services/          API, socket, WebRTC, âm báo
│   ├── i18n/              Tiếng Việt, English
│   └── types/             Kiểu dùng chung
├── tests/                 Test tự động
├── scripts/               Đo hiệu năng
└── docs/                  Tài liệu và ảnh chụp
```

## Xử lý sự cố

| Triệu chứng | Cách xử lý |
| --- | --- |
| Không bật được camera hoặc micro | Dùng `localhost` hay HTTPS, cấp quyền, tắt ứng dụng khác đang giữ camera |
| Gọi được nhưng không có hình, tiếng giữa hai mạng | Cấu hình TURN |
| Nút Google báo lỗi | Thêm tên miền vào Authorized domains của Firebase |
| Lỗi không tìm thấy `node:sqlite` | Nâng Node.js lên 22.13 trở lên |
| `EADDRINUSE` | Chạy với cổng khác: `PORT=3001 npm run dev` |
| Muốn làm lại dữ liệu mẫu | Dừng máy chủ, xóa thư mục `data/`, chạy lại |

## Nhóm thực hiện

| Thành viên |
| --- |
| Hoàng Minh Hải |
| Nguyễn Văn Long |
| Nguyễn Tùng Dương |

## Tài liệu

| Chủ đề | Tệp |
| --- | --- |
| Kiến trúc và dữ liệu | [ARCHITECTURE](docs/ARCHITECTURE.md) · [DATA_MODEL](docs/DATA_MODEL.md) |
| Giao tiếp | [API](docs/API.md) · [SOCKET_EVENTS](docs/SOCKET_EVENTS.md) |
| Gọi và họp | [WEBRTC_CALL_FLOW](docs/WEBRTC_CALL_FLOW.md) · [GROUP_MEETING](docs/GROUP_MEETING.md) |
| Phát triển | [DEVELOPMENT](docs/DEVELOPMENT.md) · [TESTING](docs/TESTING.md) · [I18N](docs/I18N.md) · [DESIGN](DESIGN.md) |
| Vận hành | [DEPLOY](docs/DEPLOY.md) · [TROUBLESHOOTING](docs/TROUBLESHOOTING.md) · [SECURITY](docs/SECURITY.md) |

Muốn đóng góp, xem [CONTRIBUTING.md](CONTRIBUTING.md). Lịch sử thay đổi ở [CHANGELOG.md](CHANGELOG.md).
