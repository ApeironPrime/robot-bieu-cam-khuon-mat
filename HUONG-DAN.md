# Mimo · Đề tài 6

**Xây dựng mô hình robot để bàn biểu thị trạng thái theo biểu cảm khuôn mặt.** Hai robot ảo dùng webcam của máy tính. Không cần mua thiết bị.

## Chạy thử

1. Mở `MO-ROBOT-CAMERA.bat` trên Windows. Khi cửa sổ máy chủ mở, giữ cửa sổ đó trong lúc dùng ứng dụng.
2. Chọn **Xem mô phỏng** để chạy 24 tình huống mẫu không cần camera, micro hoặc API. Bấm **Trình diễn** để mở bảng đo. Bấm **Dừng mô phỏng** khi xem xong.
3. Chọn **Bắt đầu trò chuyện**, cho phép camera và micro. Nếu chưa cấu hình Gemini, nút **Bật camera** cho phép dùng riêng phần biểu cảm.
4. Nhìn thẳng, giữ nét mặt tự nhiên đến khi thanh hiệu chỉnh đầy. Cần khoảng 5 giây có mặt hợp lệ. Mỉm cười rõ, nhắm mắt hoặc quay đầu nhiều sẽ tạm dừng quá trình. Bắt đầu lại phiên để hiệu chỉnh cho người khác.
5. Nói tiếng Việt hoặc tiếng Nhật khi Mimo đang nghe. Dừng khoảng một giây để gửi một lượt. Miệng Mimo chuyển động theo tiếng Nhật phát ra. Nói “để sau” để tạm ngừng gợi chuyện. Dừng phiên hoặc rời trang khi xong.

## Dạy và thử lại một nét mặt

1. Chọn **Dạy Mimo**. Nếu đang trò chuyện, phiên sẽ dừng. Chọn **Buồn** rồi **Bật camera học mẫu**. Nhìn thẳng và giữ nét mặt tự nhiên trong 5 giây đầu.
2. Bấm **Ghi mẫu**, làm nét buồn thường ngày trong lúc đếm ngược. Giữ yên khi thanh chạy khoảng 2 giây. Chờ thông báo đã học. Nếu Mimo báo nét mặt chưa rõ hoặc trùng nhãn, hãy ghi lại.
3. Thả lỏng rồi lặp lại để kiểm tra nhãn **Có vẻ buồn · Đã học**. Chọn **Thêm mẫu** và thử nét buồn nhẹ hơn hoặc rõ hơn. Mỗi nhóm giữ 8 mẫu gần nhất. Mimo bỏ qua mẫu bình thường cũ. Khi hiện **Đang quan sát**, Mimo đang chờ thêm dấu hiệu. Hãy thử dạy vài mức buồn nhẹ khác nhau sau thời gian hiệu chỉnh.
4. Chọn **Học xong** rồi bật lại camera ở phòng tương tác. Mỗi phiên vẫn cần hiệu chỉnh. Nếu dùng hội thoại, Mimo có thể hỏi thăm bằng tiếng Nhật sau khi nhận nét buồn ổn định khoảng 4 giây.
5. Mở lại bằng cùng hồ sơ trình duyệt ở `http://127.0.0.1:8765/robot-camera.html`. Chế độ riêng tư có thể mất mẫu sau khi đóng. Bấm **Bỏ mẫu cuối** nếu dạy nhầm. **Xóa nhóm** và **Xóa tất cả** có bước xác nhận. Nếu người khác muốn dùng riêng, hãy đổi hồ sơ trình duyệt.

Để so sánh trước và sau khi dạy, thử 5 lượt mỗi nét bình thường, buồn và chu môi ở cùng góc máy, có nghỉ giữa các lượt. Dùng lượt thử mới, tách khỏi lượt ghi mẫu. Ghi lại số lần nhận đúng và số lần báo nhầm chu môi.

## Kịch bản bảo vệ khoảng hai phút

| Thao tác | Điều cần quan sát |
|---|---|
| Mở Trình diễn, bật camera và hiệu chỉnh | Nhãn chuyển từ quan sát sang chú ý. Chỉ số FPS xuất hiện khi có khung hình. |
| Cười, nghỉ rồi nháy một mắt | Robot trái làm theo từng bên. Mimo cười cong mắt rồi nháy mắt đáp lại. |
| Trễ hai khóe môi, nâng giữa hai chân mày khoảng 5 giây | Nếu máy nhận nét buồn, Mimo nghiêng đầu, hạ khóe miệng và đổi đèn xanh. Câu hỏi tiếng Nhật có thể đến sau khi nét mặt ổn định và robot hết thời gian nghỉ giữa các câu. |
| Trả lời rồi chuyển sang cười | Robot đổi nét mặt cả trong lúc hội thoại. Miệng ưu tiên khớp âm thanh khi Mimo nói. |
| Ra khỏi vùng camera rồi quay lại | Sau khoảng 0,42 giây mất dấu, Mimo chuyển sang chờ. Khi thấy mặt trở lại, hệ thống tiếp tục theo dõi. |
| Dừng và xuất CSV | Kiểm tra nhãn, điểm FER+, độ trễ, góc cổ và số lần chuyển trạng thái. Xuất trước khi mở phiên mới. |

## Thử biểu cảm kết hợp

- Khi hiệu chỉnh, nhìn thẳng, giữ trán và môi thả lỏng. Nếu vừa đổi tư thế ngồi hoặc chuyển người, dừng phiên rồi bắt đầu lại.
- Cười nhẹ rồi tăng dần, sau đó cười lệch một bên và nháy mắt. Thử nhướng riêng một chân mày, phồng má, cuộn môi, mím môi rồi tròn môi. Khi thử chuyển động môi, ngừng nói để khẩu hình trò chuyện không gây nhầm lẫn.
- Bảng **Trình diễn → Chuyển động đồng thời** hiển thị tối đa sáu nét mạnh nhất. Độ dài vạch biểu thị cường độ tương đối sau hiệu chỉnh. Robot bên trái vẽ từng nét. Mimo bên phải phản ứng theo trạng thái chính và kết hợp thêm một số cử động tương ứng.
- CSV có thêm cột `features` chứa các cử động và cường độ, `blinkL`, `blinkR`, `smileL`, `smileR` ghi mức nhắm mắt và cười từng bên trên thang 0–100. Các mức này không phải xác suất cảm xúc.

## Đọc kết quả

- Biểu đồ màu ghi các đoạn trạng thái trong 60 giây gần nhất. Số cạnh mỗi nhãn là số đoạn quan sát trong cửa sổ đó.
- CSV chứa cả phiên, lấy khoảng bốn mẫu mỗi giây và thêm một mẫu lúc đổi trạng thái. `type=live` là camera. `type=sim` là tín hiệu mẫu. Dữ liệu mô phỏng để trống điểm FER+ và FPS nhận diện.
- `ms` là thời gian từ đầu phiên. `hold` là thời gian đã giữ trạng thái. `delay` là thời gian từ lần đầu nhận ra dấu hiệu liên tục đến khi FSM đổi trạng thái, gồm thời gian lọc. Đơn vị là mili giây. Chỉ lấy một giá trị delay cho mỗi lần chuyển, không lấy trung bình trên mọi dòng.
- `personal=true` cho biết khung hình khớp một mẫu đã học và trạng thái hiện tại trùng nhãn đó. Phiên dạy không xuất CSV.
- `model` và `score` là lớp FER+ đứng đầu và điểm 0–1. Nhãn kết hợp `state` có thể khác vì còn dùng điểm mốc và hiệu chỉnh riêng. `fps` đếm khung hình phân tích mặt trong cửa sổ 2 giây. `yaw`, `pitch`, `roll` là góc hiện tại theo độ của cổ Mimo trong mô phỏng.
- Muốn đánh giá định lượng, chuẩn bị danh sách biểu cảm yêu cầu trước khi quay. Thử nhiều lần, xen kẽ nét mặt tự nhiên và ghi nhãn thực hiện độc lập. So sánh từng lượt với nhãn máy, tính số lượt đúng chia tổng số lượt và thống kê những cặp hay nhầm. Biểu cảm chỉ gợi ý về nét mặt, không xác định được cảm xúc thật.

## Dữ liệu

Ảnh webcam được xử lý cục bộ. Khi dùng hội thoại, đoạn nói ngắn, nhãn biểu cảm và ngữ cảnh gần đây được gửi tới Google Gemini. CSV không có âm thanh, ảnh hoặc nội dung trò chuyện. Không có Internet vẫn dùng được mô phỏng và nhận diện khuôn mặt với các tệp đi kèm. Khóa Gemini chỉ đặt trong `.env` trên máy.
