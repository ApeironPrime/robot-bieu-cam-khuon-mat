# Robot biểu cảm khuôn mặt

1. Chạy `MO-ROBOT-CAMERA.bat` để mở trang trong trình duyệt.
2. Chờ nút Bật camera sáng, bấm nút và chọn Cho phép.
3. Nhìn vào camera, thử cười, nháy mắt, nhướng mày, mím môi hoặc nói A–O–E.
4. Bấm Tắt camera khi xong. Đóng cửa sổ máy chủ hoặc nhấn Ctrl+C để dừng máy chủ.

Robot đã về mẫu đầu bo tròn, màn hình mặt đơn giản và đế để bàn. Không có tay, giáp cơ khí, theo dõi tay hay hiệu ứng trang trí. Giao diện chỉ giữ bật/tắt camera.

Không hiển thị hình ảnh khuôn mặt hoặc khung xem camera. Khi bật camera, video được xử lý trên máy để điều khiển biểu cảm; trên giao diện chỉ thấy robot.

Khi nét mặt ổn định vài giây, robot hiện lời hỏi thăm: chẳng hạn “Mình thấy nét mặt bạn có vẻ buồn. Có chuyện gì làm bạn buồn không?”. Bạn có thể nhập câu trả lời; “Mình ổn” giúp sửa suy đoán, “Để sau nhé” tạm ngưng hỏi trong 5 phút. Robot chờ câu trả lời và không lặp câu hỏi khi nét mặt không đổi. Robot dùng Gemini để hỏi và trả lời bằng tiếng Nhật; không xác định được tâm trạng thật. Mô tả biểu cảm và tin nhắn được gửi tới Google, không gửi hình ảnh/video. Lịch sử chỉ giữ tạm trong bộ nhớ trang.

Biểu cảm mắt, lông mày và hình miệng hoạt động liên tục theo khuôn mặt. Hình miệng dùng điểm mốc từ video; đây không phải nhận dạng giọng nói và không dùng micro. Chuyển động đầu là ước lượng 2D. Mất khuôn mặt hơn 350 ms thì robot về trạng thái chờ.

Ứng dụng chỉ nạp MediaPipe Face Landmarker; không nạp mô hình nhận diện tay. Các tệp mô hình nằm sẵn trên máy, không cần Internet. Không thu âm, lưu video hoặc gửi hình ảnh lên mạng. Gemini chỉ nhận tín hiệu biểu cảm và tin nhắn dạng chữ. Máy chủ chỉ nghe trên 127.0.0.1.

Các tệp chính: robot-camera.html (giao diện), camera.mjs (webcam và nhận diện mặt), robot-face.mjs (robot đơn giản), expression.mjs (đặc trưng và lọc chuyển động), chay_robot.py (máy chủ cục bộ).

Khóa Gemini nằm trong `.env` cục bộ hoặc biến môi trường `GEMINI_API_KEY`, không nằm trong mã trình duyệt và không được đẩy lên GitHub. Dùng `.env.example` làm mẫu khi chạy trên máy khác; khởi động lại máy chủ sau khi đổi khóa/mô hình. Lời thoại hiện bằng chữ tiếng Nhật; nút 大丈夫です là “Mình ổn”, あとで là “Để sau”, 送信 là “Gửi”.
