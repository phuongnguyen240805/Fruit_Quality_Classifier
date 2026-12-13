# Fruit Quality Classifier — ứng dụng kiểm tra mẫu theo lô

Nhánh triển khai: `codex/fruit-quality-expansion`.

## Phạm vi

Đồ án hai người: đăng nhập → tạo lô → quét mẫu → xác nhận/điều chỉnh → thống kê → chốt lô → CSV hoặc in/lưu PDF.
Mục tiêu mô hình: táo, chuối, cam, xoài, thanh long. **Mô hình H5 hiện có chỉ hỗ trợ ba loại đầu và chưa được đánh giá lại.** Giao diện đọc phạm vi thực tế từ Flask; không bật xoài/thanh long bằng điểm gán sẵn.

- Người kiểm tra chỉ xem/sửa dữ liệu thuộc quyền sở hữu. Quản trị xem mọi lô.
- Đăng ký tại `/signup` để tạo tài khoản người kiểm tra và đăng nhập ngay. Tài khoản quản trị được cấp bằng CLI riêng. Chưa có khôi phục mật khẩu hoặc xác minh email.
- Một ảnh có một loại quả chính. Tỷ lệ hỏng chỉ tính trên mẫu phù hợp đã được xác nhận.
- Giữ dự đoán AI gốc và các lần xác nhận; kết quả không phải chứng nhận an toàn thực phẩm hay chẩn đoán bệnh.
- Lô đã chốt không nhận thêm ảnh hoặc sửa/xóa xác nhận. Mẫu lỗi/chưa xác nhận phải xử lý trước khi chốt.
- PDF hiện được tạo bằng chức năng In/Lưu PDF của trình duyệt, không phải API sinh file PDF phía server.

## Chạy cả hai repo bằng Docker

Đặt hai repo cạnh nhau:

```
DACN2/
  Fruit_Quality_Classifier/
  Fruit_Quality_Classifier_AI_API/
```

Yêu cầu Docker Desktop/Engine đang hoạt động. Trong repo ứng dụng:

1. Sao chép `.env.example` thành `.env`, thay hai mật khẩu MySQL. Nếu mật khẩu có ký tự đặc biệt, URL-encode khi dùng trong `DATABASE_URL`.
2. Chạy `docker compose up --build -d`.
3. Theo dõi `docker compose logs -f web ai-backend`. Web chạy migration bằng `prisma migrate deploy`, không chạy migration development.
4. Mở `http://localhost:3000`.

`APP_ORIGIN` phải khớp origin trình duyệt, dùng để kiểm tra các request ghi. Production cần HTTPS vì cookie phiên có Secure. Cấu hình mặc định chỉ bind web vào loopback, DB/Flask không public ra ngoài trong compose chung.

Khi chạy `next dev`, nếu `APP_ORIGIN` là HTTP loopback, có thể mở bằng `localhost`, `127.0.0.1` hoặc `[::1]` trên cùng cổng. Khác cổng, khác giao thức hoặc origin bên ngoài vẫn bị từ chối. Production luôn so khớp chính xác `APP_ORIGIN`. Cookie được lưu riêng theo hostname; khi đổi giữa localhost và IP, cần đăng nhập lại.

## Tạo tài khoản

Mở `/signup`, nhập họ tên, email và mật khẩu 12–200 ký tự, sau đó xác nhận mật khẩu. Email được chuẩn hóa và không được trùng. Đăng ký thành công tạo phiên đăng nhập 8 giờ và mở trang lô hàng; người dùng tự đăng ký luôn có role `INSPECTOR`. Đăng nhập/đăng ký có kiểm tra Origin và giới hạn số lần thử theo địa chỉ kết nối trong tiến trình demo hiện tại.

Cấp tài khoản trên server bằng `scripts/create-user.cjs`. Mật khẩu lấy từ biến môi trường `NEW_USER_PASSWORD` (12–200 ký tự), không ghi vào Git.

Chạy local sau khi cấu hình `DATABASE_URL`, sinh Prisma client và migrate:

```powershell
$env:NEW_USER_PASSWORD = Read-Host 'Mật khẩu tài khoản demo'
npm run user:create -- admin@example.test 'Quản trị' ADMIN
Remove-Item Env:NEW_USER_PASSWORD
```

Trong container, truyền biến vào bằng `docker compose exec -e NEW_USER_PASSWORD web npm run user:create -- ...` sau khi export biến trong shell. Tài khoản tiếp theo dùng role `INSPECTOR`.
Dữ liệu lịch sử cũ không có owner được giữ nguyên và chỉ quản trị nhìn thấy; migration không tự gán dữ liệu cũ cho người mới.

## Phát triển local

Node 20, MySQL 8 và AI API theo README repo AI:

```
npm ci
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Thiết lập `.env`: `DATABASE_URL`, `APP_ORIGIN=http://localhost:3000`, `FLASK_API_URL=http://localhost:5000`.
Ảnh mới lưu ở `storage/images`; DB lưu URL được API kiểm tra quyền. Sao lưu DB và thư mục ảnh cùng nhau.

## Kiểm tra

```
npm run check-types
npm run lint
npm test -- --runInBand
npm run build
```

Nếu thư mục Temp của Windows bị hạn chế, thêm `--cacheDirectory .next/jest-cache` vào lệnh test. Máy Windows kiểm tra hiện tại dùng compiler WASM chính thức cùng phiên bản Next; cài local riêng khi compiler native bị Application Control chặn.

CI có MySQL riêng, chạy migration, các kiểm tra trên và `scripts/smoke.cjs` cho toàn luồng đăng nhập/quyền/quét/xác nhận/chốt/CSV. Smoke dùng AI stub, không đo accuracy.
Chạy smoke local chỉ với **DB kiểm thử riêng** đã migrate và đã build, qua biến `SMOKE_DATABASE_URL`. Script tạo/xóa riêng dữ liệu test của nó, không reset database.

Nếu worker bị dừng đột ngột, xác nhận worker cũ đã ngừng rồi chạy `node scripts/recover-scans.cjs` trên server để chuyển các reservation PROCESSING quá 15 phút thành FAILED. Không chạy công cụ này khi tác vụ cũ vẫn hoạt động.

## Giới hạn hiện tại

- CI đã chạy migration và smoke toàn luồng trên MySQL 8; xem trạng thái xác minh trong `docs/IMPLEMENTATION.md`.
- Huấn luyện và đánh giá xoài/thanh long cần runtime chạy được TensorFlow cùng dữ liệu đã kiểm tra nhóm ảnh.
- Cảnh báo là ngưỡng quản lý do người dùng đặt, không phải tiêu chuẩn kiểm định được chứng nhận.
- Rate limit đăng nhập hiện nằm trong bộ nhớ một process; triển khai nhiều instance cần kho giới hạn chung.
- Camera và QR thuộc phạm vi sau, chưa triển khai.

Mã nền dựa trên Next.js boilerplate; giữ nguyên thông tin bản quyền trong LICENSE.

## Chạy demo năm loại

Repo AI đã có mô hình ứng viên cho táo, chuối, cam, xoài và thanh long. Cài artifact đã xác minh theo `reports/exploratory-v1/README.md` trong repo AI, sau đó chạy tại repo web:

```
docker compose -f docker-compose.yaml -f docker-compose.candidate.yaml up --build -d
```

Override mount model chỉ đọc và chọn config ứng viên. Giao diện tự bật các loại API công bố; mỗi mẫu vẫn phải được người kiểm tra xác nhận. Kết quả validation còn hạn chế do ảnh gần trùng và khác biệt bối cảnh chụp, chưa thể coi là độ chính xác thực tế.
