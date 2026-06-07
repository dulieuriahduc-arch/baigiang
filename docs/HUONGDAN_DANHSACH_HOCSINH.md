# Hướng dẫn cấu hình danh sách học sinh

## 📋 Tổng quan

Hệ thống đã được cập nhật để đọc danh sách học sinh từ file Excel local thay vì Google Sheets. Điều này giúp:
- ✅ Không cần kết nối internet
- ✅ Bảo mật thông tin học sinh tốt hơn
- ✅ Dễ dàng chỉnh sửa và quản lý
- ✅ Không phụ thuộc vào Google API

## 🚀 Cài đặt

### Bước 1: Cài đặt dependencies mới

```bash
npm install
```

Lệnh này sẽ cài đặt thư viện `xlsx` cần thiết để đọc file Excel.

### Bước 2: Tạo file danh sách học sinh mẫu

Chạy script tự động tạo file mẫu:

```bash
node create-student-list.js
```

Script này sẽ tạo file `data/danhsachhocsinh.xlsx` với dữ liệu mẫu gồm 18 học sinh.

### Bước 3: Tùy chỉnh danh sách học sinh

Mở file `data/danhsachhocsinh.xlsx` bằng Excel hoặc LibreOffice và chỉnh sửa:

**Cấu trúc file:**
- **Sheet name**: `danhsachhocsinh` (tên chính xác, không viết hoa)
- **Cột A**: Lớp (VD: 6A1, 7B2, 8A3...)
- **Cột B**: Tên học sinh
- **Cột C**: Mật khẩu (để học sinh đăng nhập)

**Ví dụ:**

| Lớp | Tên | Mật khẩu |
|-----|-----|----------|
| 6A1 | Nguyễn Văn A | 123 |
| 6A1 | Trần Thị B | 123 |
| 6A2 | Lê Văn C | 456 |
| 7A1 | Phạm Thị D | 789 |

**Lưu ý:**
- Dòng đầu tiên là tiêu đề (header), hệ thống sẽ bỏ qua
- Không được để trống cột Lớp và Tên
- Mật khẩu có thể để trống nếu không muốn kiểm tra

### Bước 4: Khởi động server

```bash
npm start
```

Hoặc dùng nodemon để tự động reload:

```bash
npm run dev
```

## 📱 Cách học sinh đăng nhập

1. Truy cập trang học sinh (thường là `http://localhost:3000/student` hoặc `http://localhost:3000/student.html`)
2. **Chọn Lớp** từ dropdown đầu tiên
3. **Chọn Tên** từ dropdown thứ hai (chỉ hiển thị học sinh của lớp đã chọn)
4. Nhập **Mật khẩu** (nếu có yêu cầu)
5. Click **Bắt đầu**

## 🔧 Xử lý lỗi

### Lỗi: "Không tìm thấy file danhsachhocsinh.xlsx"

**Nguyên nhân**: File Excel chưa được tạo hoặc đặt sai vị trí

**Giải pháp**:
- Chạy lại `node create-student-list.js`
- Hoặc tự tạo file `data/danhsachhocsinh.xlsx` theo đúng cấu trúc

### Lỗi: "Không tìm thấy sheet danhsachhocsinh"

**Nguyên nhân**: Tên sheet trong file Excel không đúng

**Giải pháp**:
- Mở file Excel
- Đổi tên sheet thành chính xác: `danhsachhocsinh` (viết thường, không dấu)

### Lỗi: "Không có học sinh nào được load"

**Nguyên nhân**: Dữ liệu trong file Excel sai định dạng

**Giải pháp**:
- Kiểm tra dòng đầu tiên có phải là tiêu đề không
- Đảm bảo cột Lớp (A) và Tên (B) không bị trống
- Xóa các dòng trống trong file Excel

## 📊 Quản lý nhiều lớp

File Excel hỗ trợ nhiều lớp học. Học sinh sẽ:
1. Chọn lớp trước
2. Hệ thống tự động lọc và hiển thị danh sách tên của lớp đó

**Ví dụ**: Nếu có 3 lớp (6A1, 6A2, 7A1), khi học sinh chọn lớp 6A1, dropdown Tên chỉ hiển thị học sinh của lớp 6A1.

## 🔐 Bảo mật

- File `danhsachhocsinh.xlsx` được lưu trong thư mục `data/` 
- Không public file này lên internet
- Nên sử dụng mật khẩu khác nhau cho mỗi học sinh
- Thêm `data/danhsachhocsinh.xlsx` vào `.gitignore` nếu sử dụng Git

## 📝 Lưu ý

- Sau khi chỉnh sửa file Excel, cần reload trang học sinh để cập nhật danh sách
- Không cần restart server khi thay đổi nội dung file Excel
- File Excel hỗ trợ encoding Unicode (Tiếng Việt có dấu)

## 🆘 Hỗ trợ

Nếu gặp vấn đề, kiểm tra console trong trình duyệt (F12) và server logs để xem thông báo lỗi chi tiết.
