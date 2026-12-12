# Trạng thái triển khai và nghiệm thu

## Đã triển khai trong nhánh

- Schema/migration tài khoản, session, lô hàng, chủ sở hữu, phiên bản mô hình, lịch sử xác nhận.
- Đăng nhập bằng cookie HttpOnly, phiên 8 giờ, mật khẩu scrypt, kiểm tra Origin khi ghi.
- Tạo/sửa lô đang mở, khóa loại quả sau khi có mẫu; quét theo lô, lưu ảnh ngoài DB, bảo vệ ảnh và API bằng quyền.
- Giữ dự đoán AI gốc; xác nhận hoặc loại ảnh không phù hợp, giữ các phiên bản review.
- Khóa chốt lô cùng transaction với reservation/review để tránh chốt khi còn xử lý.
- Thống kê xác nhận theo lô, cảnh báo theo ngưỡng, CSV và báo cáo in/lưu PDF.
- Dashboard AI cũ được bảo vệ theo quyền và diễn đạt là dự đoán; bỏ tư vấn bệnh/xuất khẩu không có cơ sở.
- Compose chung gọi AI qua tên service; Dockerfile sinh Prisma sau khi có schema.

## Xác minh local

- TypeScript: đã chạy thành công.
- Lint: các lỗi đã sửa; còn cảnh báo console/confirm và một class của template cũ.
- Build chuẩn gồm lint, type-check và tối ưu production: đã thành công.
- CI: 35 kiểm thử đã qua, gồm kiểm tra xác suất, nhãn hỗ trợ, session/Origin, thống kê review và điều kiện chốt.
- CI Linux với MySQL 8: migration và smoke toàn luồng đăng nhập/quyền/upload/ảnh/review/thống kê/chốt/CSV đã thành công. Run: https://github.com/phuongnguyen240805/Fruit_Quality_Classifier/actions/runs/48958252461

## Phụ thuộc chưa hoàn tất

- Dữ liệu nguồn mới và công cụ train nằm trong repo AI.
- Hai mô hình ứng viên năm loại đã huấn luyện và chạy smoke trên Linux. Báo cáo validation cùng hạn chế dữ liệu nằm trong repo AI: reports/exploratory-v1/README.md. Chưa có đánh giá độc lập theo quả vật lý.
- Xác minh bố cục bản in PDF trong trình duyệt với lô thực tế.
- Dashboard xác nhận có bộ lọc ngày tạo lô/loại, tổng hợp theo nhãn đã xác nhận và bảng so sánh lô. Cần kiểm tra với dữ liệu kiểm định thực tế.

## Phân công hai người

1. Ứng dụng: migration/auth/lô/review/dashboard/report, kiểm thử MySQL và giao diện.
2. AI: nguồn dữ liệu/nhãn/nhóm ảnh/huấn luyện/đánh giá/Grad-CAM/đóng gói.

Các mốc còn lại: kiểm tra dữ liệu → huấn luyện mô hình ứng viên → đánh giá độc lập → triển khai có phiên bản → demo và báo cáo. Không thêm camera/QR trước khi các mốc chính đạt.
