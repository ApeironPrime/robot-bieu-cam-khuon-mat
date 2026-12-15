# Mimo · Robot để bàn biểu thị trạng thái theo biểu cảm khuôn mặt

Mô phỏng hai robot 3D trên trình duyệt. Robot bên trái biểu diễn từng chuyển động mắt, mày, môi và đầu. Mimo bên phải đáp lại bằng khuôn mặt OLED, đèn LED, khớp cổ ba trục và giọng Nhật tùy chọn.

**[Hướng dẫn demo và đo lường](HUONG-DAN.md)** · **Xem mô phỏng** phát 24 tình huống mẫu ngoại tuyến. **Trình diễn** mở biểu đồ 60 giây, bảng đo và nút xuất CSV của phiên hiện tại. Không cần webcam để xem mẫu và không cần Gemini để điều khiển robot bằng nét mặt.

## Dạy Mimo bằng nét mặt của bạn

Chọn **Dạy Mimo → Buồn → Bật camera học mẫu**. Thả lỏng mặt trong 5 giây hiệu chỉnh. Chọn **Ghi mẫu**, làm nét mặt trong lúc đếm ngược và giữ khoảng 2 giây khi thanh tiến độ chạy. Mỗi lần bấm chỉ ghi một mẫu. Thử thêm hai lần với cường độ khác. Bạn có thể dạy nét buồn nhẹ ngay cả khi rất giống mặt thường ngày. Mimo hiện **Đang quan sát** khi chưa đủ dấu hiệu. Các mẫu bình thường cũ không còn tham gia so khớp. Bấm **Học xong** rồi bắt đầu lại phiên. Dấu **Đã học** dưới robot bên trái cho biết Mimo đang dùng một mẫu của bạn.

Bộ học so sánh 40 chỉ số chuyển động với các mẫu do bạn gán nhãn. Mỗi mẫu là trung vị của ít nhất 10 khung hình hợp lệ. Mimo so sánh hướng và khoảng cách giữa các vectơ, bỏ qua khớp mơ hồ, khi đang nói hoặc khi mặt quá xa. Khi chưa khớp, Mimo dùng quy tắc chuyển động và FER+ có sẵn. Chu môi cần có dấu hiệu môi thu hẹp so với mốc cá nhân. Hệ thống không huấn luyện lại FER+ hay phỏng đoán nguồn gốc của người dùng. Chưa có đánh giá riêng về độ chính xác trên người châu Á.

**Dữ liệu cá nhân** nằm trong localStorage của trình duyệt tại `http://127.0.0.1:8765`. Cùng hồ sơ trình duyệt và địa chỉ dùng chung một bộ mẫu, kể cả khi đổi người. Mimo giữ tối đa 8 mẫu gần nhất cho mỗi nhãn trong 23 nhãn. Chế độ học không mở micro, gửi mẫu tới Gemini hay lưu ảnh. Dùng **Bỏ mẫu cuối**, **Xóa nhóm** hoặc **Xóa tất cả** để quản lý mẫu. Xóa dữ liệu trang cũng xóa mẫu. Đổi cổng hoặc hồ sơ trình duyệt sẽ mở một bộ nhớ riêng.

## Nguyên lý hoạt động

```mermaid
flowchart LR
  A[Webcam] --> B[MediaPipe]
  B --> C[Điểm mốc và chuyển động]
  B --> D[FER+ cục bộ]
  C --> E[Hiệu chỉnh cá nhân]
  D --> E
  C --> L[Robot đại diện]
  E --> P[So khớp mẫu cá nhân]
  P --> F[Máy trạng thái]
  F --> G[Tư thế, mắt, môi và đèn của Mimo]
  F --> H[Biểu đồ và CSV]
  F --> I[Điều phối hội thoại]
  J[Micro] --> I
  I --> K[Gemini và phát tiếng Nhật]
  K --> G
```

Sau 5 giây mẫu hợp lệ, hệ thống lấy trung vị các chỉ số mặt, góc đầu, khóe môi và điểm buồn làm mốc trong phiên. Mỗi dấu hiệu cần tồn tại đủ lâu trước khi đổi trạng thái. Mất dấu mặt quá 420 ms đưa robot về chờ. Khi người dùng nói, hệ thống hạn chế nhầm khẩu hình với ngáp hoặc trễ môi.

| Dấu hiệu | Mimo đáp lại | Giữ tối thiểu |
|---|---|---:|
| Đang quan sát | Chú ý | 500 ms |
| Cười nhẹ | Mỉm cười theo cường độ | 240 ms |
| Cười lệch | Đáp lại bằng một bên khóe môi | 230 ms |
| Cười | Cười, gật đầu | 280 ms |
| Cười lớn | Mắt cong, hàm mở theo cường độ | 220 ms |
| Phồng má | Phồng má đáp lại | 240 ms |
| Mím môi | Chú tâm | 320 ms |
| Cuộn môi | Đợi bạn nói | 330 ms |
| Tròn môi | Tròn môi theo | 240 ms |
| Lệch miệng | Dịch khóe miệng và nghiêng đầu | 300 ms |
| Nhướng mày | Tò mò | 200 ms |
| Nhướng một mày | Nghiêng đầu và nhướng mày đối diện | 210 ms |
| Nheo mắt | Nhìn kỹ | 310 ms |
| Mở to mắt | Chú ý hơn | 190 ms |
| Nháy một mắt | Nháy mắt đáp lại | 110 ms |
| Có vẻ buồn | Nghiêng đầu, nhướng mày, hạ khóe môi | 650 ms |
| Ngạc nhiên | Mắt mở to, miệng chữ O | 230 ms |
| Cau mày | Trấn an | 550 ms |
| Có vẻ lo lắng | Động viên | 650 ms |
| Nhăn mặt | Nghiêng đầu hỏi thăm | 600 ms |
| Nghiêng đầu và nhìn sang bên hoặc lên trên | Chờ lắng nghe | 950 ms |
| Chu môi | Chu môi đáp lại | 350 ms |
| Dấu hiệu ngáp | Nhắc nghỉ ngơi | 1050 ms |
| Nhắm hai mắt | Nghỉ mắt | 850 ms |

Hệ thống dùng một trạng thái chính để chọn phản ứng và nhiều kênh chuyển động liên tục để vẽ. Dù trạng thái chính là nháy mắt, nụ cười lệch, độ nâng mày và góc đầu vẫn thể hiện riêng. Các chuyển động quanh mắt dùng trục nối hai mắt làm mốc để giảm ảnh hưởng của độ nghiêng. Bộ hiệu chỉnh tính trung vị và độ lệch tuyệt đối trung vị của từng tín hiệu, chỉ giữ trong phiên. Mặt robot kết hợp 12 điểm viền môi ngoài và 12 điểm viền trong, độ mở hàm, độ ép môi và dịch chuyển hai bên. Nhãn chuyển động là mô tả cử chỉ quan sát được, không phải 24 cảm xúc độc lập hay kết quả đo độ chính xác.

Các khoảng trên là ngưỡng lọc được đặt trước. Độ trễ đo thực tế phụ thuộc thiết bị. Bộ điều khiển giới hạn góc xoay, cúi và nghiêng lần lượt là ±0,55, ±0,32 và ±0,36 radian, cùng giới hạn tốc độ cho từng trục. Trình duyệt không hỗ trợ WebGL 2 sẽ dùng bản vẽ Canvas dự phòng. Phần điều khiển tư thế độc lập với giới hạn lượt nói của Gemini.

## Chạy

Cần Python 3 và trình duyệt có camera/micro, khuyến nghị Chrome hoặc Edge. Không cần cài gói Python.

```sh
git clone https://github.com/ApeironPrime/robot-bieu-cam-khuon-mat.git
cd robot-bieu-cam-khuon-mat
python chay_robot.py
```

Trên Windows có thể nhấp đúp `MO-ROBOT-CAMERA.bat`. Để bật hội thoại, sao chép `.env.example` thành `.env`, điền khóa Gemini của bạn rồi khởi động máy chủ. Khóa thật không có trong kho mã.

Bấm **Bắt đầu trò chuyện**, cho phép **camera và micro**. Giữ nét mặt tự nhiên khi hiệu chỉnh rồi thử đổi biểu cảm hoặc nói một câu sau lời chào. Khi robot bên phải nói xong, bạn nói đáp lại và ngừng khoảng một giây để kết thúc lượt. Có thể nói tiếng Việt; robot trả lời tiếng Nhật. Bấm **Dừng trò chuyện** để đóng cả camera và micro. Rời trang cũng tự dừng.

Sau khi nói xong, robot tự bật lại chế độ nghe cho các lượt tiếp theo. Nếu bạn im lặng và camera vẫn thấy mặt, robot gợi tiếp theo ngữ cảnh sau khoảng 18 giây, rồi tối đa thêm một lần sau 30 giây. Bạn có thể nói tiếp bất cứ lúc nào khi robot đang nghe. Nói “để sau” hoặc “あとで” để dừng gợi chuyện trong 5 phút. Không hỏi liên tục khi bạn vắng mặt.

Giao diện giữ cả hai robot cạnh nhau; chữ dưới robot là phụ đề tự nhận, không phải ô chat. Lỗi mạng/hạn mức hiện rõ và có nút nói/nghe lại; không âm thầm chuyển sang bắt bạn gõ.

## Âm thanh và biểu cảm

Nhận diện mặt chạy trên máy bằng MediaPipe Face Landmarker 0.10.21, kết hợp bộ phân loại nét mặt FER+ chạy bằng ONNX Runtime Web 1.20.1. FER+ nhận ảnh xám 64×64 của vùng mặt, phân loại 8 nhóm biểu cảm, làm mượt theo thời gian và chỉ dùng kết quả rõ ràng, còn mới. Các tệp mô hình và runtime đi kèm, không tải ảnh camera lên máy chủ. Nếu FER+ không tải được, ứng dụng thông báo và dùng tín hiệu chuyển động mặt dự phòng. Tín hiệu biểu cảm chỉ là ước lượng; robot không biết chắc tâm trạng thật. Để mở câu hỏi bằng giọng nói, sau khi chuyển trạng thái cần giữ ổn định thêm khoảng 4 giây cho nét mặt có vẻ buồn/căng thẳng, 2,5 giây cho cười và 1,8 giây cho bất ngờ. Có dung sai cho dao động biểu cảm ngắn, khoảng nghỉ và chống hỏi lặp. Nhãn dưới robot trái cho biết biểu cảm ước lượng để bạn kiểm tra; kết quả có thể sai khi thiếu sáng, mặt bị che hoặc diễn nét mặt quá nhẹ.

Micro dùng Web Audio với khử vọng/giảm nhiễu. Bộ phát hiện tiếng nói tạo đoạn WAV mono 16 kHz, tối đa 15 giây mỗi lượt; ngừng khoảng 1,1 giây thì gửi đoạn giọng nói tới Gemini để nhận nội dung và tạo phản hồi. Khi robot đang nói hoặc đang xử lý, ứng dụng không thu đoạn phản hồi mới để tránh tự nghe lại. Hội thoại theo lượt, chưa hỗ trợ ngắt lời robot giữa lúc nó nói.

Mặc định dùng `gemini-3.1-flash-lite` cho hiểu lời/nội dung và `gemini-3.8-flash-lite-tts` với giọng `Kore` cho tiếng Nhật. Có thể đổi bằng `GEMINI_MODEL`, `GEMINI_TTS_MODEL`, `GEMINI_VOICE` trong `.env`. Khởi động lại sau khi đổi.

## Dữ liệu và khóa API

Ảnh/video camera **không gửi ra ngoài**. Đoạn giọng nói, mô tả biểu cảm và tối đa ba lượt ngữ cảnh gần nhất được gửi tới Google Gemini. Hội thoại và các đoạn âm thanh chỉ giữ tạm trong bộ nhớ, không ghi âm thành tệp hoặc lưu lâu dài trên máy. Gemini cần Internet và sử dụng hạn mức API của bạn.

Khóa chỉ có trong `.env` hoặc biến môi trường trên máy chủ; không nằm trong HTML/JavaScript/Git. Máy chủ chỉ nghe `127.0.0.1`, chặn truy cập `.env`, `.git`, mã Python và API chéo nguồn. Giới hạn 20 yêu cầu/phút, một yêu cầu đang chạy; âm thanh mỗi lượt tối đa 15 giây. Tạo giọng nói lặp cùng nội dung dùng bộ nhớ đệm tạm.

## Kiểm tra

```sh
node test-personal.mjs
node test-facial-detail.mjs
node test-studio.mjs
node test-emotion.mjs
node test-audio.mjs
node test-voice-conversation.mjs
node test-robot-pair.mjs
node test-companion.mjs
node test-focus.mjs
node test-tools.mjs
python -m unittest test_gemini test_local_store -v
```

## Trợ lý để bàn thực dụng (PiP, Hồ sơ JSON, Pomodoro & Lệnh tiếng Nhật)

- **Hồ sơ người dùng JSON (`data/`)**: Lưu nhiều hồ sơ biểu cảm (40 chiều / 23 nhãn), cấu hình Pomodoro, ghi chú và nhắc lịch bằng tệp JSON cục bộ qua `/api/profiles`, `/api/notes`, `/api/reminders`. Tự động di trú mẫu cũ từ `localStorage['mimo.motion.v1']` và hỗ trợ Tạo mới / Chuyển đổi / Xuất / Nhập JSON trong mục **Dạy Mimo**. Thư mục `data/` không nằm trong `STATIC_FILES` nên không thể tải trực tiếp qua đường dẫn tĩnh.
- **Cửa sổ nổi (PiP)**: Bấm **Cửa sổ nổi (PiP)** trên thanh đầu trang để giữ Mimo, đồng hồ Pomodoro, phụ đề tiếng Nhật và 3 nút điều khiển nhanh nổi trên các ứng dụng khác mà không tắt camera/micro khi chuyển tab (dùng Document PiP trên Chrome/Edge và fallback `canvas.captureStream(24)`).
- **Pomodoro & Nhắc mỏi mắt tức thì**: Bảng **Trợ lý để bàn** cung cấp bộ đếm Pomodoro (mặc định 25/5/15 phút, quy tắc 20-20-20) và bộ phát hiện cục bộ theo thời gian thực cho **ngáp (`yawn`)**, **mỏi mắt (`eyeFatigue`)** và **dụi mắt (`eyeRub`)** với mức độ nhạy (Thấp / Vừa / Cao) và cooldown chống lặp.
- **Câu lệnh tiếng Nhật mẫu (Tool Calling)**:
  - Bật nhạc YouTube: 「作業用BGM ピアノを流して」 hoặc 「YouTubeでローファイかけて」
  - Đặt nhắc lịch: 「15分後に水を飲むって教えて」 hoặc 「18時に会議をリマインドして」
  - Ghi chú nhanh: 「牛乳を買うってメモして」 / Xem ghi chú: 「今のメモを教えて」 / Xem lịch: 「リマインダーを確認して」

Các kiểm tra này dùng dữ liệu mô phỏng, không gửi yêu cầu tới Gemini hoặc mở camera/micro. Luồng TTS → WAV → nhận giọng → trả lời Nhật cũng đã được kiểm tra với API thật bằng câu nói mẫu; micro thật vẫn cần bạn cấp quyền trong trình duyệt.

## Các tệp chính

- `robot-camera.html`, `studio.css`, `studio.mjs` điều phối giao diện, mô phỏng, biểu đồ và CSV.
- `personal.mjs`, `lesson.mjs` ghi mẫu, lưu trên trình duyệt và so khớp chuyển động.
- `behavior.mjs` hiệu chỉnh cá nhân, kết hợp tín hiệu nhận diện, điều khiển FSM và giới hạn khớp cổ.
- `model.mjs`, `robot-face.mjs`, `display.mjs` dựng mô hình Three.js, chuyển động và màn hình OLED.
- `emotion.mjs`: phân loại nét mặt cục bộ với FER+, không gửi ảnh.
- `camera.mjs`, `expression.mjs`: camera/micro, điểm mốc và biểu cảm của robot bên trái.
- `conversation.mjs`: điều phối xem biểu cảm → hỏi bằng tiếng → nghe → trả lời, quản lý lượt nói và hủy khi dừng.
- `audio-utils.mjs`: phát hiện tiếng nói, chia lượt và mã hóa WAV.
- `companion.mjs`: hỏi thăm theo biểu cảm và hạn chế lặp.
- `gemini_backend.py`: hiểu âm thanh, tạo lời đáp và giọng Nhật; khóa nằm phía máy chủ.
- `server_http.py`, `chay_robot.py`: API và máy chủ cục bộ.

Thư viện bên thứ ba: xem `vendor/LICENSE.txt`, `vendor/MEDIAPIPE-README.md` và `vendor/SOURCES.json` và `vendor/emotion/SOURCES.md`.

Three.js 0.169.0 từ npm (MIT, `vendor/three/LICENSE`), gồm bản module và RoundedBoxGeometry với đường dẫn import cục bộ. Manrope 5.3.2 từ @fontsource-variable/manrope (SIL OFL 1.1, `vendor/manrope/LICENSE`). Các tài nguyên đồ họa và chữ đều tải tại máy.
