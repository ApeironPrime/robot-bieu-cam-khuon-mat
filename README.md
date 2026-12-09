# Robot biểu cảm khuôn mặt

Robot để bàn ảo mô phỏng mắt, lông mày, miệng và góc nghiêng đầu theo webcam. Giao diện đơn giản, chỉ có bật/tắt camera. Không có hoạt động tay hoặc hiệu ứng trang trí.

Giao diện chỉ hiển thị robot, không có khung xem hình camera. Webcam vẫn xử lý khuôn mặt trên máy sau khi bạn bấm Bật camera và cấp quyền.

Robot cũng hỏi thăm khi một nét mặt giữ ổn định: có vẻ buồn khoảng 4 giây, cười 2,5 giây, căng thẳng 4 giây, bất ngờ 1,8 giây hoặc nhắm cả hai mắt 3 giây. Đây là quy tắc ước lượng từ chuyển động, không đo được tâm trạng thật. Robot dùng cách hỏi dè dặt, chờ bạn trả lời, có khoảng nghỉ giữa các câu hỏi và không hỏi lặp khi bạn giữ nguyên nét mặt. Bạn có thể nhắn lại, chọn “Mình ổn” để sửa suy đoán hoặc “Để sau nhé” để tạm ngưng hỏi trong 5 phút.

Hội thoại là kịch bản cục bộ, không phải mô hình ngôn ngữ hoặc tư vấn tâm lý. Câu trả lời hiện dưới dạng chữ; không dùng micro. Tin nhắn không được lưu lâu dài hoặc gửi ra mạng. Chạy `node test-companion.mjs` để kiểm tra quy tắc phản hồi (nếu đã cài Node.js).

## Chạy ứng dụng

Yêu cầu Python 3 và Chrome hoặc Edge. Không cần cài thư viện Python.

```sh
git clone https://github.com/ApeironPrime/robot-bieu-cam-khuon-mat.git
cd robot-bieu-cam-khuon-mat
python chay_robot.py
```

Trên Windows có thể nhấp đúp `MO-ROBOT-CAMERA.bat`. Trình duyệt tự mở địa chỉ localhost; bấm **Bật camera** và cấp quyền. Thử cười, nháy mắt, nhướng mày, mím môi hoặc nói A–O–E để xem hình miệng. Giữ cửa sổ máy chủ mở khi dùng; Ctrl+C để dừng.

Không mở tệp HTML trực tiếp bằng `file://`: mô hình cần được nạp qua máy chủ localhost. Tất cả mô hình và WebAssembly cần thiết đã nằm trong `vendor/`, nên có thể chạy không cần Internet.

## Chức năng

- Mắt và lông mày trái/phải hoạt động độc lập.
- Hình miệng theo điểm mốc môi; không nhận dạng lời nói và không dùng micro.
- Theo chuyển động đầu ở mức ước lượng 2D, làm mượt chuyển động và trở về trạng thái chờ khi mất khuôn mặt.
- Hình ảnh xử lý trong trình duyệt; không lưu video hoặc gửi khuôn mặt lên máy chủ bên ngoài.

Đây là nguyên mẫu hoạt hình, không xác định cảm xúc thật và chưa có số liệu đánh giá độ chính xác trên một tập người dùng. Ánh sáng và góc camera ảnh hưởng đến kết quả.

## Mã nguồn

- `robot-camera.html`: giao diện.
- `camera.mjs`: camera, vòng lặp nhận diện và quản lý quyền truy cập.
- `robot-face.mjs`: hình vẽ và chuyển động robot.
- `expression.mjs`: đặc trưng, hình học môi/mí mắt và lọc chuyển động.
- `companion.mjs`: tín hiệu biểu cảm, câu hỏi thăm và bộ giới hạn tần suất.
- `conversation.mjs`: lời thoại, trả lời bằng chữ và các lựa chọn phản hồi.
- `chay_robot.py`: máy chủ tĩnh chỉ nghe trên `127.0.0.1`.

Thư viện: MediaPipe Tasks Vision **0.10.21**, Face Landmarker. Giấy phép bên thứ ba và đường dẫn nguồn tải xem `vendor/LICENSE.txt`, `vendor/MEDIAPIPE-README.md`, `vendor/SOURCES.json`. Kho này không tự áp giấy phép mã nguồn mở cho phần mã ứng dụng.
