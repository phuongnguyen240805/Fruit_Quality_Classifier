# Giao diện khi mở rộng chức năng

Thiết kế tham chiếu là giao diện gốc tại commit `6305936`: phòng lab xanh/trắng, nền xám nhạt, font Plus Jakarta Sans/JetBrains Mono, thanh điều hướng có icon, thẻ bo góc và viền mảnh.

- Máy quét dùng bố cục 5/7 trên desktop: bối cảnh lô và khay ảnh bên trái; ảnh gốc/Grad-CAM và báo cáo bên phải. Điện thoại chuyển thành một cột.
- Giữ hiệu ứng vòng chờ, đường laser trong lúc xử lý, trạng thái khay ảnh, chuyển động khi mở nội dung và thanh điểm đầu ra. Người dùng bật giảm chuyển động sẽ được tắt animation.
- Lô hàng, đăng nhập và xác nhận mẫu dùng cùng màu, font, icon, thẻ và kiểu nút. Bản in A4 có quy tắc riêng để giữ đủ nội dung và ảnh.
- Dashboard dùng thẻ số liệu, vòng phân bố và biểu đồ thanh; dữ liệu lấy từ các mẫu đã được người kiểm tra xác nhận.
- Các thay đổi sau này phải giữ ngôn ngữ thiết kế này khi bổ sung chức năng; kiểm tra desktop/mobile, trạng thái rỗng/đang xử lý/kết quả/lỗi và bản in.

Nhãn và điểm trong giao diện phải theo API/mô hình thực tế. Loại dự kiến của lô không ghi đè dự đoán. Kết quả AI và xác nhận vẫn được lưu riêng; chốt lô, phân quyền và các quy tắc nghiệp vụ tiếp tục áp dụng.
