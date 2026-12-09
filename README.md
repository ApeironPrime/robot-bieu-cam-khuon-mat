# Robot biểu cảm khuôn mặt

Robot để bàn ảo mô phỏng mắt, lông mày, miệng và góc nghiêng đầu theo webcam. Giao diện đơn giản, chỉ có bật/tắt camera. Không có hoạt động tay hoặc hiệu ứng trang trí.

Giao diện chỉ hiển thị robot, không có khung xem hình camera. Webcam vẫn xử lý khuôn mặt trên máy sau khi bạn bấm Bật camera và cấp quyền.

Robot cũng hỏi thăm khi một nét mặt giữ ổn định: có vẻ buồn khoảng 4 giây, cười 2,5 giây, căng thẳng 4 giây, bất ngờ 1,8 giây hoặc nhắm cả hai mắt 3 giây. Đây là quy tắc ước lượng từ chuyển động, không đo được tâm trạng thật. Robot dùng cách hỏi dè dặt, chờ bạn trả lời, có khoảng nghỉ giữa các câu hỏi và không hỏi lặp khi bạn giữ nguyên nét mặt. Bạn có thể nhắn lại, chọn “Mình ổn” để sửa suy đoán hoặc “Để sau nhé” để tạm ngưng hỏi trong 5 phút.

Hội thoại dùng **Gemini 3.1 Flash-Lite** và luôn trả lời bằng tiếng Nhật tự nhiên. Máy chủ chỉ gửi mô tả biểu cảm và tối đa ba lượt hội thoại gần nhất tới Google; ảnh/video không rời khỏi máy. Lịch sử chỉ tồn tại trong bộ nhớ của trang, không ghi vào đĩa. Các nút xác nhận/để sau và phản hồi khi API lỗi dùng câu mẫu tiếng Nhật, được ghi rõ trên giao diện. Không dùng micro, chưa có phát giọng nói.

## Chạy ứng dụng

Yêu cầu Python 3 và Chrome hoặc Edge. Không cần cài thư viện Python.

```sh
git clone https://github.com/ApeironPrime/robot-bieu-cam-khuon-mat.git
cd robot-bieu-cam-khuon-mat
python chay_robot.py
```

Trên Windows có thể nhấp đúp `MO-ROBOT-CAMERA.bat`. Trình duyệt tự mở địa chỉ localhost; bấm **Bật camera** và cấp quyền. Thử cười, nháy mắt, nhướng mày, mím môi hoặc nói A–O–E để xem hình miệng. Giữ cửa sổ máy chủ mở khi dùng; Ctrl+C để dừng.

Không mở tệp HTML trực tiếp bằng `file://`: mô hình cần được nạp qua máy chủ localhost. Nhận diện khuôn mặt chạy trên máy bằng các mô hình trong `vendor/`. Hội thoại Gemini cần Internet và sử dụng hạn mức API của bạn.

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
- `chay_robot.py`: máy chủ cục bộ chỉ nghe trên `127.0.0.1`.
- `gemini_backend.py`: gọi Gemini bằng khóa trên máy chủ, giới hạn độ dài và tần suất.
- `server_http.py`: API cục bộ và danh sách tệp tĩnh được phép phục vụ; chặn `.env`, `.git`, mã Python và truy cập API chéo nguồn.

Thư viện: MediaPipe Tasks Vision **0.10.21**, Face Landmarker. Giấy phép bên thứ ba và đường dẫn nguồn tải xem `vendor/LICENSE.txt`, `vendor/MEDIAPIPE-README.md`, `vendor/SOURCES.json`. Kho này không tự áp giấy phép mã nguồn mở cho phần mã ứng dụng.

## Cấu hình Gemini

Khóa thật chỉ đặt trong biến môi trường `GEMINI_API_KEY` hoặc tệp `.env` cạnh `chay_robot.py`. Sao chép `.env.example` thành `.env` rồi nhập khóa của bạn; tuyệt đối không đặt khóa vào HTML/JavaScript. Mô hình mặc định là `gemini-3.1-flash-lite`, có thể đổi bằng `GEMINI_MODEL`. Khởi động lại máy chủ khi đổi cấu hình. `.env` bị Git bỏ qua và không thể tải qua máy chủ HTTP.

Ứng dụng gửi yêu cầu qua `POST /api/chat`; khóa được chuyển tới Gemini bằng header `x-goog-api-key`, không xuất hiện trong URL, lời nhắc hoặc phản hồi trình duyệt. Không có khóa vẫn dùng được nhận diện khuôn mặt và câu hỏi mẫu tiếng Nhật. Máy chủ giới hạn 20 yêu cầu mỗi phút, một yêu cầu đang xử lý; mỗi lần sinh tối đa 320 token. Lỗi quyền truy cập, hạn mức hoặc mạng được hiển thị và chuyển sang câu mẫu, không tự gọi lại liên tục.

Kiểm tra không tốn lượt Gemini: `python -m unittest test_gemini -v` và `node test-companion.mjs`. Tài liệu API: https://ai.google.dev/gemini-api/docs/text-generation
