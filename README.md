# 🎓 Hệ Thống Trình Chiếu Tương Tác - Hướng Dẫn Cài Đặt

## 📋 Tổng Quan

Hệ thống này cho phép:
- **Giáo viên**: Điều khiển slide/câu hỏi từ máy chủ
- **Học sinh**: Kết nối qua URL và nhìn thấy cùng một slide đồng thời
- **Đồng bộ hóa real-time**: Tất cả học sinh tự động chuyển slide cùng nhau
- **Theo dõi kết quả**: Giáo viên thấy kết quả học sinh ngay lập tức

## 📲 Quét QR • Điểm realtime

Tính năng quét QR để hiển thị popup điểm realtime (teacher-only):
- Hướng dẫn: [docs/QR_GRADE_REALTIME_GUIDE.md](docs/QR_GRADE_REALTIME_GUIDE.md)

## 🗂️ Cấu Trúc Thư Mục

```
baigiang/
├── server.js              # Backend chính
├── teacher.html           # Trang giáo viên  
├── student.html           # Trang học sinh
├── sw.js                  # Service Worker caching
├── package.json           # Dependencies
│
├── modules/               # Các module chức năng
│   ├── student/           # Modules tối ưu cho học sinh
│   ├── teacher/           # Modules tối ưu cho giáo viên
│   ├── mindmap/           # Mindmap editor/presenter
│   ├── ai-slide-generator/# AI tạo slide
│   └── ...                # Các modules khác
│
├── public/                # Files tĩnh
│   ├── pages/             # Các trang HTML phụ
│   │   ├── admin.html     # Quản trị hệ thống
│   │   ├── editor.html    # Editor bài giảng
│   │   ├── lessons.html   # Danh sách bài giảng
│   │   └── ...
│   ├── editor.js          # JS cho editor
│   ├── lessons.js         # JS cho lessons
│   └── ...
│
├── docs/                  # Tài liệu hướng dẫn
│   ├── QUICKSTART.md      # Bắt đầu nhanh
│   ├── DEPLOY_VPS_GUIDE.md# Triển khai VPS
│   └── ...
│
├── data/                  # Dữ liệu bài giảng
├── games/                 # Mini games
├── questions/             # Dữ liệu câu hỏi
├── results/               # Kết quả học sinh
├── submissions/           # Bài nộp
└── tools/                 # Công cụ phụ trợ
```

## 🛠️ Yêu Cầu

- **Node.js** phiên bản 14.0.0 trở lên
- **npm** (thường đi kèm Node.js)
- Một mạng Wi-Fi hoặc mạng cục bộ để kết nối

## 📥 Cài Đặt

### 1. Cài Đặt Thư Viện

Mở Command Prompt hoặc PowerShell, chuyển đến thư mục project:

```bash
cd e:\KẾ_HOẠCH_GIẢNG_DẠY\KẾ_HOẠCH_GIẢNG_DẠY\appcode
```

Cài đặt các dependencies:

```bash
npm install
npm install axios
```

Lệnh này sẽ tải về:
- `express` - Web server
- `socket.io` - Giao tiếp real-time giữa server và client

### 2. Khởi Động Server

Để chạy server:

```bash
npm start
```

Hoặc nếu bạn muốn chế độ phát triển (tự động reload khi thay đổi):

```bash
npm run dev
```

**Output mong đợi**:

```
🚀 Server đang chạy tại:
   👨‍🏫 Giáo viên: http://localhost:3000/teacher
   👨‍🎓 Học sinh: http://localhost:3000/student

📍 IP của máy chủ: http://<IP_máy_chủ>:3000
   Chia sẻ URL này: http://<IP_máy_chủ>:3000/student
```

## 🌐 Tìm Địa Chỉ IP Máy Chủ

### Windows

Mở Command Prompt và gõ:

```bash
ipconfig
```

Tìm dòng "IPv4 Address" dưới "Wireless LAN adapter WiFi" hoặc "Ethernet adapter"  
Ví dụ: `192.168.1.100`

### Hoặc Mở Server UI

Truy cập `http://localhost:3000` từ trình duyệt, bạn sẽ thấy:
- Nút "Vào Chế Độ Giáo Viên"
- Nút "Vào Chế Độ Học Sinh"
- URL chia sẻ cho học sinh

## 👨‍🏫 Sử Dụng - Chế Độ Giáo Viên

1. **Mở trình duyệt**: Vào `http://localhost:3000/teacher`
2. **Điều Khiển**:
   - Nhập số slide trong ô "Chuyển Tới Slide"
   - Click nút "➡ Đi Tới" hoặc bấm **Enter**
   - Hoặc dùng nút "⬅ Trước" / "Tiếp ➡"
3. **Theo Dõi**:
   - Xem danh sách học sinh đã kết nối
   - Xem điểm số của từng học sinh
   - Xem kết quả trả lời gần đây

## 👨‍🎓 Sử Dụng - Chế Độ Học Sinh

1. **Trên máy tính học sinh**: Mở trình duyệt
2. **Nhập URL**: `http://<IP_máy_chủ>:3000/student`
   - Ví dụ: `http://192.168.1.100:3000/student`
3. **Đăng Nhập**:
   - Chọn lớp
   - Chọn tên học sinh
   - Nhập mật khẩu
   - Click "Bắt Đầu"
4. **Xem Slide**:
   - Slide sẽ tự động cập nhật khi giáo viên điều khiển
   - Trả lời câu hỏi và gửi kết quả
   - Điểm được cập nhật ngay lập tức

## 🔄 Cách Hoạt Động

```
┌─────────────────┐                    ┌─────────────────┐
│   Giáo Viên     │                    │   Học Sinh 1    │
│  (teacher.html) ├────┐               │ (student.html)  │
└────────┬────────┘    │               └────────┬────────┘
         │             │                        │
         │ Socket.IO   │ broadcast "syncSlide"  │
         │             │                        │
         └─────→ SERVER ←──────────────────────┘
                 (server.js)
                       │
                       ├─────→ "syncSlide" → Học Sinh 2
                       │
                       └─────→ "syncSlide" → Học Sinh 3
```

**Quy Trình Đồng Bộ Hóa**:

1. Giáo viên click "Đi Tới Slide 5" trong `teacher.html`
2. `teacher.html` gửi `navigateSlide` event tới server
3. Server nhận và cập nhật trạng thái (`currentSlide = 5`)
4. Server broadcast `syncSlide` event tới **tất cả học sinh**
5. Mỗi học sinh nhận sự kiện và tự động jump tới slide 5
6. Tất cả thấy cùng slide tại cùng thời điểm

## 📊 Tính Năng Bổ Sung

### Gửi Kết Quả Lên Server

Khi học sinh trả lời câu hỏi:

```javascript
socket.emit('submitAnswer', {
  studentName: "Nguyễn Văn A",
  questionNumber: 3,
  answer: "Đúng",
  isCorrect: true
});
```

Server sẽ:
- Ghi nhận kết quả
- Gửi tới bảng điều khiển giáo viên
- Cập nhật điểm số

### Xem Kết Quả Theo Thời Gian Thực

Bảng "Kết Quả Gần Đây" trên `teacher.html` sẽ hiển thị:

```
✅ Nguyễn Văn A - Câu 3 - 14:25:30
❌ Trần Thị B - Câu 4 - 14:26:15
✅ Lê Văn C - Câu 5 - 14:27:00
```

## 🐛 Xử Lý Vấn Đề

### Học Sinh Không Thể Kết Nối

1. **Kiểm tra IP máy chủ**:
   - Gõ `ipconfig` trên máy chủ
   - Đảm bảo IP khớp trong URL

2. **Kiểm tra Firewall**:
   - Windows Firewall có thể chặn cổng 3000
   - Vào Firewall → Cho phép ứng dụng → Node.js

3. **Kiểm tra Mạng**:
   - Đảm bảo cả máy chủ và học sinh đều kết nối cùng Wi-Fi

### Server Không Chạy

```bash
# Kiểm tra Node.js đã cài chưa
node --version

# Kiểm tra npm đã cài chưa
npm --version

# Thử cài lại dependencies
npm install

# Xóa node_modules và cài lại (nếu còn lỗi)
rmdir /s /q node_modules
npm install
```

### Slide Không Đồng Bộ

1. Kiểm tra console (F12) xem có lỗi không
2. Reload trang giáo viên (F5)
3. Reload trang học sinh (F5)
4. Khởi động lại server:
   - Bấm `Ctrl+C` để dừng
   - Gõ `npm start` để khởi động lại

## 📝 Sửa Đổi `student.html` Cho Server

Nếu bạn muốn chỉnh sửa file `student.html` để tương thích tốt hơn:

### Bước 1: Thêm Socket.IO Script

Thêm vào phần `<head>`:

```html
<script src="https://cdn.socket.io/4.5.4/socket.io.min.js"></script>
```

### Bước 2: Thêm Sync Logic

Thêm vào phần `<script>` chính (trước `const questions = [`):

```javascript
// ===== Socket.IO Synchronization =====
const socket = io();
let isSyncMode = false;
let studentName = '';

socket.on('connect', () => {
  console.log('✅ Kết nối tới máy chủ thành công');
});

socket.on('syncSlide', (data) => {
  if (isSyncMode) {
    console.log('📊 Nhận yêu cầu chuyển slide:', data.slideIndex);
    showSlide(data.slideIndex);
  }
});

socket.on('disconnect', () => {
  console.log('❌ Mất kết nối tới máy chủ');
});
```

### Bước 3: Sửa Hàm `startQuiz()`

Thêm vào cuối hàm `startQuiz()`:

```javascript
  // Lưu tên học sinh
  studentName = name;
  
  // Kết nối tới server
  socket.emit('joinStudent', { name: studentName, class: clas });
  
  // Bật chế độ đồng bộ
  isSyncMode = true;
```

### Bước 4: Gửi Kết Quả (Tùy Chọn)

Trong hàm `checkAnswer()`, sau khi cập nhật điểm:

```javascript
  // 📤 Gửi kết quả lên máy chủ
  if (isSyncMode && studentName) {
    socket.emit('submitAnswer', {
      studentName: studentName,
      questionNumber: qNum,
      answer: result ? 'Đúng' : 'Sai',
      isCorrect: result
    });
  }
```

## 🚀 Triển Khai Trên Mạng Công Cộng (Nâng Cao)

Nếu muốn sử dụng trên Internet, không chỉ mạng cục bộ:

1. **Dùng Ngrok**: `ngrok http 3000`
2. **Deploy trên Heroku/Replit**: Sửa `PORT` environment variable
3. **Sử dụng VPS**: Upload code lên server, chạy với pm2

## 💡 Mẹo & Thủ Thuật

- **Tắt đồng bộ tạm thời**: Để học sinh tự làm việc riêng, gỡ `isSyncMode`
- **Lưu kết quả**: Thêm database (MongoDB/MySQL) để lưu trữ lâu dài
- **Báo cáo**: Xuất dữ liệu thành CSV từ bảng điều khiển giáo viên
- **Tùy chỉnh giao diện**: Sửa CSS trong `teacher.html` để phù hợp

## 📞 Hỗ Trợ

Nếu có vấn đề:
1. Kiểm tra console (F12) xem có lỗi không
2. Kiểm tra lại tất cả file được tạo
3. Thử khởi động lại server và client

---

**Chúc bạn thành công! 🎉**

Yêu cầu: 
I. Đánh giá khái quát vấn đề và nhiệm vụ sẽ thực hiện
1. Nhận nhiệm vụ thông tin lại các yêu cầu đã đúng với ý của 2. người sử dụng cần có xác nhận khi xác nhận xong thì thực hiện
3. Nếu có tính năng mới cần thêm thì cần thông báo trước mô tả dạng bảng các tính năng mới/sửa/xóa đánh giá ảnh hưởng
II. Tổ chức thực hiện yêu cầu theo quy trình
1. Phân tích, đánh giá kiểm tra vấn đề trong hệ thống 
2. Đề xuất các giaỉ pháp
3. Phân tích chọn lọc giải pháp tối ưu
4. Áp dụng thực hiện
5. Kiểm tra lại hoạt động
6. Kết luận cập nhật sửa lỗi nếu có
7. Bàn giao sử dụng khi hoàn thành

1. Câu hỏi ghép hình ô ghép hình cần sử dụng lại tính năng của modunle thêm file nếu ảnh trong thư mục bài giảng thì không tải về nữa. nếu trong bài giảng có chỗ nào đang dùng thì khi xóa ảnh trong câu ghép hình ảnh đó cũng không bị xóa nếu không thì cũng tự động xóa theo.