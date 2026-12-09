# Hai robot trò chuyện bằng giọng Nhật

1. Chạy `MO-ROBOT-CAMERA.bat`. Khi chạy trên máy mới, sao chép `.env.example` thành `.env`, điền khóa Gemini và khởi động lại.
2. Bấm **Bắt đầu trò chuyện**, chọn Cho phép cho **cả camera và micro**.
3. Robot trái đại diện cho bạn, làm theo mắt/miệng/góc đầu. Robot phải hỏi thăm bằng giọng Nhật khi nét mặt thay đổi ổn định.
4. Bạn nói đáp bằng tiếng Việt hoặc tiếng Nhật, rồi ngừng khoảng một giây. Lời nói tự nhận và hiện thành phụ đề; robot phải nói tiếp bằng tiếng Nhật. Không có ô gõ chat.
5. Trong lúc robot nói, hãy đợi hết câu rồi đáp lại để tránh vọng tiếng. Mỗi lượt nói tối đa 15 giây.
6. Bấm **Dừng trò chuyện** để đóng camera và micro. Rời trang cũng tự dừng. Nếu có lỗi nghe/phát tiếng, dùng nút Nói lại/Nghe lại.

Không hiện ảnh camera hoặc gửi hình ảnh đi. Giọng nói ngắn, mô tả biểu cảm và ngữ cảnh được gửi tới Gemini; cần Internet và hạn mức API. Không ghi âm thành tệp hoặc lưu lịch sử lâu dài. Khóa Gemini chỉ ở `.env` cục bộ, không lên GitHub.

Robot ước lượng nét mặt, không biết chắc tâm trạng. Hai robot giữ mẫu đơn giản ban đầu, không có tay hay giáp cơ khí.
