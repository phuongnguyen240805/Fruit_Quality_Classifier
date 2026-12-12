# Trạng thái triển khai và nghiệm thu

## Đã triển khai trong nhánh

- Schema/migration tài khoản, session, lô hàng, chủ sở hữu, phiên bản mô hình, lịch sử xác nhận.
- Đăng nhập bằng cookie HttpOnly, phiên 8 giờ, mật khẩu scrypt, kiểm tra Origin khi ghi.
- Quản lý lô, quét theo lô, lưu ảnh ngoài DB, bảo vệ ảnh và API bằng quyền.
- Giữ dự đoán AI gốc; xác nhận hoặc loại ảnh không phù hợp, giữ các phiên bản review.
- Khóa chốt lô cùng transaction với reservation/review để tránh chốt khi còn xử lý.
- Thống kê xác nhận theo lô, cảnh báo theo ngưỡng, CSV và báo cáo in/lưu PDF.
- Dashboard AI cũ được bảo vệ theo quyền và diễn đạt là dự đoán; bỏ tư vấn bệnh/xuất khẩu không có cơ sở.
- Compose chung gọi AI qua tên service; Dockerfile sinh Prisma sau khi có schema.

## Xác minh local

- TypeScript: đã chạy thành công.
- Lint: các lỗi đã sửa; còn cảnh báo console/confirm và một class của template cũ.
- Build biên dịch: đã chạy thành công với `--no-lint`; sẽ chạy lại build chuẩn sau kiểm tra cuối.
- Unit test: có kiểm tra xác suất, nhãn hỗ trợ, session/Origin, thống kê review và điều kiện chốt.
- MySQL thật và smoke toàn luồng: cần chạy trên CI hoặc môi trường Docker hoạt động. Không xem unit test mock Prisma là thay thế kiểm tra database.

## Phụ thuộc chưa hoàn tất

- Dữ liệu nguồn mới và công cụ train nằm trong repo AI.
- Chưa công bố mô hình năm loại hoặc accuracy mới khi chưa chạy train/test.
- Xác minh bố cục bản in PDF trong trình duyệt với lô thực tế.
- Hoàn thiện so sánh theo lô/loại/thời gian trên dữ liệu thực tế; bản đầu có danh sách lô lọc loại và thống kê từng lô, dashboard theo ngày.

## Phân công hai người

1. Ứng dụng: migration/auth/lô/review/dashboard/report, kiểm thử MySQL và giao diện.
2. AI: nguồn dữ liệu/nhãn/nhóm ảnh/huấn luyện/đánh giá/Grad-CAM/đóng gói.

Các mốc còn lại: kiểm tra dữ liệu → huấn luyện mô hình ứng viên → đánh giá độc lập → triển khai có phiên bản → demo và báo cáo. Không thêm camera/QR trước khi các mốc chính đạt.
