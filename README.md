# Hai robot — hội thoại tiếng Nhật bằng giọng nói

- **Robot bên trái là bạn:** biểu diễn nét mặt lấy từ webcam; không hiện hình ảnh camera.
- **Robot bên phải là người bạn:** nếu biểu cảm có vẻ buồn/cười/căng thẳng/bất ngờ giữ ổn định, hỏi thăm bằng giọng Nhật qua Gemini. Miệng robot chuyển động theo âm thanh đang phát.
- **Bạn trả lời bằng micro**, bằng tiếng Việt hoặc tiếng Nhật. Tự nhận lúc bắt đầu/ngừng nói, không có ô gõ chat. Gemini hiểu lời nói và robot bên phải nói tiếp bằng tiếng Nhật.

## Chạy

Cần Python 3 và trình duyệt có camera/micro, khuyến nghị Chrome hoặc Edge. Không cần cài gói Python.

```sh
git clone https://github.com/ApeironPrime/robot-bieu-cam-khuon-mat.git
cd robot-bieu-cam-khuon-mat
python chay_robot.py
```

Trên Windows có thể nhấp đúp `MO-ROBOT-CAMERA.bat`. Sao chép `.env.example` thành `.env`, điền khóa Gemini của bạn rồi khởi động máy chủ. Khóa thật không có trong kho mã.

Bấm **Bắt đầu trò chuyện**, cho phép **camera và micro**. Nhìn vào camera; thử giữ biểu cảm vài giây hoặc nói một câu. Khi robot bên phải nói xong, bạn nói đáp lại và ngừng khoảng một giây để kết thúc lượt. Có thể nói tiếng Việt; robot trả lời tiếng Nhật. Bấm **Dừng trò chuyện** để đóng cả camera và micro. Rời trang cũng tự dừng.

Giao diện giữ cả hai robot cạnh nhau; chữ dưới robot là phụ đề tự nhận, không phải ô chat. Lỗi mạng/hạn mức hiện rõ và có nút nói/nghe lại; không âm thầm chuyển sang bắt bạn gõ.

## Âm thanh và biểu cảm

Nhận diện mặt chạy trên máy bằng MediaPipe Face Landmarker 0.10.21. Tín hiệu biểu cảm chỉ là ước lượng; robot không biết chắc tâm trạng thật. Cần giữ ổn định khoảng 4 giây cho nét mặt có vẻ buồn/căng thẳng, 2,5 giây cho cười và 1,8 giây cho bất ngờ. Có khoảng nghỉ và chống hỏi lặp.

Micro dùng Web Audio với khử vọng/giảm nhiễu. Bộ phát hiện tiếng nói tạo đoạn WAV mono 16 kHz, tối đa 15 giây mỗi lượt; ngừng khoảng 1,1 giây thì gửi đoạn giọng nói tới Gemini để nhận nội dung và tạo phản hồi. Khi robot đang nói hoặc đang xử lý, ứng dụng không thu đoạn phản hồi mới để tránh tự nghe lại. Hội thoại theo lượt, chưa hỗ trợ ngắt lời robot giữa lúc nó nói.

Mặc định dùng `gemini-3.1-flash-lite` cho hiểu lời/nội dung và `gemini-3.8-flash-lite-tts` với giọng `Kore` cho tiếng Nhật. Có thể đổi bằng `GEMINI_MODEL`, `GEMINI_TTS_MODEL`, `GEMINI_VOICE` trong `.env`. Khởi động lại sau khi đổi.

## Dữ liệu và khóa API

Ảnh/video camera **không gửi ra ngoài**. Đoạn giọng nói, mô tả biểu cảm và tối đa ba lượt ngữ cảnh gần nhất được gửi tới Google Gemini. Hội thoại và các đoạn âm thanh chỉ giữ tạm trong bộ nhớ, không ghi âm thành tệp hoặc lưu lâu dài trên máy. Gemini cần Internet và sử dụng hạn mức API của bạn.

Khóa chỉ có trong `.env` hoặc biến môi trường trên máy chủ; không nằm trong HTML/JavaScript/Git. Máy chủ chỉ nghe `127.0.0.1`, chặn truy cập `.env`, `.git`, mã Python và API chéo nguồn. Giới hạn 20 yêu cầu/phút, một yêu cầu đang chạy; âm thanh mỗi lượt tối đa 15 giây. Tạo giọng nói lặp cùng nội dung dùng bộ nhớ đệm tạm.

## Kiểm tra

```sh
node test-audio.mjs
node test-voice-conversation.mjs
node test-robot-pair.mjs
node test-companion.mjs
python -m unittest test_gemini -v
```

Các kiểm tra này dùng dữ liệu mô phỏng, không gửi yêu cầu tới Gemini hoặc mở camera/micro. Luồng TTS → WAV → nhận giọng → trả lời Nhật cũng đã được kiểm tra với API thật bằng câu nói mẫu; micro thật vẫn cần bạn cấp quyền trong trình duyệt.

## Các tệp chính

- `robot-camera.html`, `robot-face.mjs`: bố cục hai robot và hai bộ biểu cảm độc lập.
- `camera.mjs`, `expression.mjs`: camera/micro, điểm mốc và biểu cảm của robot bên trái.
- `conversation.mjs`: điều phối xem biểu cảm → hỏi bằng tiếng → nghe → trả lời, quản lý lượt nói và hủy khi dừng.
- `audio-utils.mjs`: phát hiện tiếng nói, chia lượt và mã hóa WAV.
- `companion.mjs`: hỏi thăm theo biểu cảm và hạn chế lặp.
- `gemini_backend.py`: hiểu âm thanh, tạo lời đáp và giọng Nhật; khóa nằm phía máy chủ.
- `server_http.py`, `chay_robot.py`: API và máy chủ cục bộ.

Thư viện bên thứ ba: xem `vendor/LICENSE.txt`, `vendor/MEDIAPIPE-README.md` và `vendor/SOURCES.json`.
