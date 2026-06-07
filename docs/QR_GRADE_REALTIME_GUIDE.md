# 📲 Quét QR • Điểm realtime (Popup)

## Mục đích
Tính năng này giúp giáo viên **quét QR của học sinh** để:
- Ghi nhận “đã quét” theo **câu hiện tại** (slide đang chiếu)
- Hiển thị **popup realtime** (màu xanh/đỏ) trên giao diện giáo viên
- Chống quét trùng: **mỗi học sinh chỉ 1 lần / 1 câu**

> Lưu ý: Đây là tính năng “hiển thị realtime” dựa trên dữ liệu chấm hiện có. Nó **không thay đổi hệ thống lưu điểm** ngoài việc đọc điểm/kết quả hiện tại và hiển thị popup.

---

## Cách dùng (giáo viên)

### 1) Mở trang quét QR (điện thoại)
- Mở: `http://<IP_máy_chủ>:3000/qr-scan.html`
- Dùng Chrome/Edge để có `BarcodeDetector`
- Khi giáo viên đổi slide, trang quét sẽ nhận `syncSlide` và tự lấy “Câu hiện tại”

### 2) QR cần chứa gì?
Trang quét hỗ trợ 2 dạng:

**A. Chuỗi đơn**
- Nội dung QR: `1` hoặc `Nguyen Van A`
- Hệ thống sẽ coi chuỗi đó là `student_id`

**B. JSON**
- Nội dung QR:
```json
{"student_id":"1","name":"Nguyen Van A"}
```

### 3) Kết quả hiển thị
- Trên trang giáo viên sẽ hiện popup: **“📲 Quét QR • Điểm realtime”**
- Mỗi lần quét thêm 1 dòng:
  - Xanh = đúng
  - Đỏ nhạt = sai

---

## Ẩn/hiện popup
- Popup **mặc định ẩn**.
- Ở góc phải phía dưới có 1 tab nhỏ:
  - Hiện ký hiệu `<` khi đang ẩn (bấm để mở)
  - Hiện ký hiệu `>` khi đang hiện (bấm để ẩn)
- Trạng thái ẩn/hiện được lưu bằng `localStorage`.

> Trang học sinh **không hiển thị** tính năng popup này.

---

## Luồng Socket.IO

### Client (qr-scan.html) → Server
Event: `qrGradeScan`

Payload:
```json
{
  "student_id": "1",
  "student_name": "Nguyen Van A",
  "question_id": 5
}
```

### Server → All clients
Event: `qrGradePopup`

Payload:
```json
{
  "student_id": "1",
  "student_name": "Nguyen Van A",
  "question_id": 5,
  "is_correct": true,
  "total_score": 3
}
```

### Ack (server → scanner)
Event: `qrGradeAck`

Ví dụ:
```json
{ "ok": true, "student_id": "1", "question_id": 5 }
```
Hoặc quét trùng:
```json
{ "ok": false, "reason": "duplicate", "student_id": "1", "question_id": "5" }
```

---

## Quy tắc chống quét trùng (dedupe)
- Server lưu theo khóa: `(question_id, student_id)`
- Nếu đã quét 1 lần cho câu đó, quét lại sẽ bị từ chối với `reason: "duplicate"`.

---

## File liên quan
- Trang quét QR: `qr-scan.html`
- Popup realtime (teacher-only): `modules/qr-scan-grade.js`
- Xử lý server: `server.js` (events `qrGradeScan` / broadcast `qrGradePopup`)
