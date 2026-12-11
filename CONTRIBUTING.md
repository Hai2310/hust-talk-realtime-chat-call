# Đóng góp cho HustMess

Cảm ơn bạn đã quan tâm! Quy trình đề xuất:

1. Fork/tạo nhánh từ `main`: `git checkout -b feat/ten-tinh-nang`.
2. Cài đặt và chạy thử theo [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
3. Chạy `npm run lint` để kiểm tra kiểu trước khi commit.
4. Commit nhỏ, rõ ràng theo Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`...).
5. Mở Pull Request mô tả thay đổi, ảnh chụp giao diện (nếu có) và cách kiểm thử
   (xem [docs/TESTING.md](docs/TESTING.md)).

## Quy tắc chung

- Chuỗi hiển thị phải có cả bản `vi` và `en`.
- Không commit khoá bí mật, `.env*` (ngoài `.env.example`), `uploads/` hay `node_modules/`.
- Cập nhật tài liệu trong `docs/` khi thay đổi API hoặc sự kiện socket.
