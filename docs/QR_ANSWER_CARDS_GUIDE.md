# Hướng dẫn sử dụng thẻ QR trả lời (A/B/C/D)

## 📋 Tổng quan

Hệ thống mới cho phép học sinh trả lời câu hỏi bằng cách quay thẻ QR về hướng tương ứng với đáp án muốn chọn (A/B/C/D), giáo viên quét QR để ghi nhận câu trả lời ngay lập tức.

## 🎯 Phạm vi áp dụng

- **Câu hỏi Đúng/Sai** (`type: "boolean"`): A = Đúng, B = Sai
- **Câu hỏi trắc nghiệm 1 lựa chọn** (`type: "choice"`): A/B/C/D tương ứng với các đáp án 0/1/2/3

## 📄 Tệp tin mới

### 1. `/qr-cards.html`
- Trang in thẻ QR cho học sinh (mặc định 100 thẻ: ID 1..100)
- Mỗi thẻ có 4 mã QR: A (trên), B (phải), C (dưới), D (trái)
- Truy cập: `http://localhost:3000/qr-cards.html`
- Tùy chọn số lượng: `?count=50` (tối đa 200)

### 2. `/qr-answer-scan.html`
- Trang quét QR trên điện thoại/máy tính bảng của giáo viên
- Tự động nhận câu hỏi hiện tại từ slide đang chiếu
- Dedupe: mỗi học sinh chỉ quét 1 lần / 1 câu
- Truy cập: `http://localhost:3000/qr-answer-scan.html`

### 3. `server.js` - Các thêm mới

#### API endpoint: `/api/qr/svg`
- Tạo mã QR dạng SVG từ dữ liệu JSON
- Sử dụng: `GET /api/qr/svg?data={"student_id":"1","answer":"a"}`

#### Socket event: `qrAnswerScan`
- **Client → Server**: `{ student_id, answer, question_id }`
- **Xử lý**:
  - Dedupe: mỗi `student_id` chỉ trả lời 1 lần / câu
  - Resolve roster ID → tên học sinh
  - Tạo học sinh offline nếu chưa tồn tại
  - Tính đúng/sai dựa vào `type` và `answer` của câu hỏi
  - Lưu vào `studentAnswers[studentName][questionNumber]`
  - Cập nhật `score`, `correct`, `wrong` của học sinh
  - Gửi `studentAnswered` đến giáo viên để cập nhật UI
- **Ack**: `{ ok, student_id, question_id, is_correct, reason? }`

## 🚀 Quy trình sử dụng

### Bước 1: Chuẩn bị thẻ QR
1. Mở `http://localhost:3000/qr-cards.html`
2. Nhấn **In** để in thẻ cho học sinh
3. Cắt và phát thẻ (mỗi học sinh 1 thẻ có ID duy nhất)

### Bước 2: Thiết lập danh sách học sinh (nếu chưa)
1. Giáo viên mở `http://localhost:3000/teacher`
2. Panel "Danh sách học sinh tham gia":
   - Chọn lớp
   - Tick chọn / dán danh sách
   - Nhấn "Áp dụng"
3. Mỗi học sinh sẽ được gán ID số tự động (1, 2, 3...)

### Bước 3: Chiếu câu hỏi
1. Giáo viên chiếu slide câu hỏi (Đúng/Sai hoặc trắc nghiệm)
2. Học sinh cầm thẻ, quay hướng tương ứng với đáp án muốn chọn:
   - A (Đúng / đáp án đầu tiên): quay nhãn A lên trên
   - B (Sai / đáp án thứ hai): quay nhãn B sang phải
   - C (đáp án thứ ba): quay nhãn C xuống dưới
   - D (đáp án thứ tư): quay nhãn D sang trái

### Bước 4: Quét QR
1. Giáo viên mở `http://localhost:3000/qr-answer-scan.html` trên điện thoại
2. Nhấn "▶ Bật camera"
3. Quét từng thẻ QR của học sinh (QR sẽ ở hướng chính giữa khi nhìn từ máy quét)
4. Hệ thống tự động:
   - Ghi nhận câu trả lời
   - Tính điểm đúng/sai
   - Cập nhật thống kê trên dashboard giáo viên

### Bước 5: Xem kết quả
1. Dashboard giáo viên tự động cập nhật:
   - Số câu đúng/sai của từng học sinh
   - Tổng điểm
   - Danh sách học sinh đã trả lời câu hiện tại

## ⚙️ Cấu hình và lưu ý

### Dedupe
- Server duy trì `qrAnswerSeenByQuestion[questionId]` để ngăn quét trùng
- Reset khi broadcast bài giảng mới hoặc chuyển slide khác

### Roster bắt buộc
- Nếu roster chưa được thiết lập, quét QR sẽ trả về lỗi `unknown-student-id`
- Giáo viên cần áp dụng danh sách học sinh trước khi quét

### Tạo học sinh offline
- Nếu `student_id` hợp lệ (trong roster) nhưng học sinh chưa đăng nhập, server tự động tạo bản ghi với `online: false`
- Điểm vẫn được lưu vào `studentAnswers[studentName]` để đảm bảo tính liên tục

### Tích hợp với hệ thống hiện tại
- **Không thay đổi** cấu trúc lưu điểm: vẫn dùng `studentAnswers[studentName][slideNumber]`
- Sử dụng lại pipeline `submitAnswer` để phát `studentAnswered` đến giáo viên
- Tương thích với autosave, audit trail, và các module khác

## 🧪 Kiểm tra

1. **In thẻ QR**: mở `/qr-cards.html`, kiểm tra các mã QR hiển thị đầy đủ
2. **Quét thử**: mở `/qr-answer-scan.html`, quét 1 thẻ và xem log có hiển thị đúng `student_id` + `answer`
3. **Chiếu câu hỏi**: broadcast 1 slide boolean/choice, quét thẻ, kiểm tra:
   - Dashboard giáo viên cập nhật ngay
   - `studentAnswered` emit
   - Điểm được lưu chính xác
4. **Dedupe**: quét lại cùng 1 thẻ cho cùng câu hỏi → nhận ack `{ ok: false, reason: 'duplicate' }`

## 📝 Payload mẫu

### QR code trên thẻ (JSON):
```json
{"student_id":"1","answer":"a"}
{"student_id":"1","answer":"b"}
{"student_id":"1","answer":"c"}
{"student_id":"1","answer":"d"}
```

### Socket event `qrAnswerScan` (client → server):
```json
{
  "student_id": "1",
  "answer": "a",
  "question_id": 5
}
```

### Ack (server → client):
```json
{
  "ok": true,
  "student_id": "1",
  "question_id": 5,
  "is_correct": true
}
```

Hoặc lỗi:
```json
{
  "ok": false,
  "student_id": "1",
  "question_id": 5,
  "reason": "duplicate"
}
```

## ✅ Hoàn thành

Tất cả các thành phần đã được triển khai và tích hợp vào hệ thống hiện tại. Khởi động lại server để áp dụng thay đổi:

```bash
node server.js
```

hoặc nếu dùng `open_server.cmd`:
```cmd
open_server.cmd
```
