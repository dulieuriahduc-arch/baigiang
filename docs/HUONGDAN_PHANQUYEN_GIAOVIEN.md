# Hướng dẫn phân quyền thư mục bài giảng cho giáo viên

## 📋 Tổng quan

Hệ thống hỗ trợ phân quyền để mỗi giáo viên chỉ xem và quản lý các thư mục bài giảng được chỉ định. Điều này giúp:
- ✅ Bảo mật nội dung bài giảng giữa các giáo viên
- ✅ Mỗi giáo viên chỉ thấy thư mục thuộc môn học của mình
- ✅ Dashboard điểm chỉ hiển thị kết quả các bài giảng được phép xem
- ✅ Dễ quản lý trong môi trường nhiều giáo viên

---

## 🔐 Hệ thống phân quyền Admin (3 cấp)

Hệ thống hỗ trợ 3 cấp quyền admin khác nhau:

### 1. 👑 Super Admin (Quản lý toàn hệ thống)
- Có quyền quản lý TẤT CẢ các trường trong hệ thống
- Có thể thêm/sửa/xóa giáo viên và học sinh ở mọi trường
- Cách cấu hình: Điền `super` vào cột "Quyền Admin"

### 2. 🏫 Multi-School Admin (Quản lý nhiều trường)
- Có quyền quản lý NHIỀU trường được chỉ định
- Chỉ thấy và thao tác với giáo viên thuộc các trường được phân quyền
- Cách cấu hình: Điền danh sách tên trường cách nhau bởi dấu phẩy
- Ví dụ: `TH Xã A, THCS Y, TH Xã B`

### 3. 🏫 Single School Admin (Quản lý một trường)
- Có quyền quản lý CHỈ MỘT trường duy nhất
- Cách cấu hình: Điền tên một trường duy nhất
- Ví dụ: `TH Xã A`

### 4. 👤 Giáo viên thường (Không có quyền admin)
- Để trống cột "Quyền Admin"
- Chỉ sử dụng chức năng giảng dạy thông thường

---

## 🚀 Cài đặt

### Bước 1: Thêm cột "Quyền Admin" vào file Excel

Mở file `data/TKGiaoVien.xlsx` và thêm cột mới (cột thứ 9):

**Cấu trúc file cập nhật:**

| Trường | Địa chỉ | Họ và tên | email | mật khẩu | Chuyên môn | Thông tin khác | Thư mục quản lý | Quyền Admin |
|--------|---------|-----------|-------|----------|------------|----------------|-----------------|-------------|
| TH Xã A | ... | Admin Tổng | admin@gmail.com | 123 | Admin | ... | * | super |
| TH Xã A | ... | Quản lý vùng | qlv@gmail.com | 456 | Admin | ... | * | TH Xã A, THCS Y |
| TH Xã A | ... | Quản lý trường | qlt@gmail.com | 789 | Admin | ... | * | TH Xã A |
| TH Xã A | ... | Nguyễn Văn A | a@gmail.com | 123 | Toán | ... | Khối 1/Toán, Khối 2/Toán | |

### Bước 2: Cách điền cột "Quyền Admin"

| Giá trị | Ý nghĩa | Ví dụ |
|---------|---------|-------|
| `super` | Super Admin - Quản lý toàn hệ thống | `super` |
| Danh sách trường | Multi/Single School Admin | `TH Xã A, THCS Y` |
| (để trống) | Giáo viên thường, không có quyền admin | |

---

## 📁 Phân quyền thư mục bài giảng

### Cách điền cột "Thư mục quản lý"

**Cú pháp:**
- Liệt kê các thư mục được phép truy cập, phân cách bằng dấu phẩy `,` hoặc chấm phẩy `;`
- Format thư mục: `Khối X/Tên môn` (ví dụ: `Khối 1/Toán`, `Khối 3/Tin học`)
- Dùng `*` để cho phép truy cập TẤT CẢ thư mục
- Để trống = được truy cập tất cả (tương đương `*`)

**Ví dụ:**

| Giáo viên | Thư mục quản lý | Giải thích |
|-----------|-----------------|------------|
| GV Toán khối 1-3 | `Khối 1/Toán, Khối 2/Toán, Khối 3/Toán` | Chỉ xem/sửa bài giảng Toán khối 1, 2, 3 |
| GV Tin học | `Khối 4/Tin học, Khối 5/Tin học` | Chỉ xem/sửa bài giảng Tin học khối 4, 5 |
| Admin | `*` | Xem/sửa tất cả |
| GV mới (chưa phân công) | (để trống) | Xem được tất cả (mặc định) |

## 🔐 Các tính năng được bảo vệ

Khi giáo viên đăng nhập với tài khoản có giới hạn thư mục:

### 1. Danh sách bài giảng (`/api/lessons`)
- Chỉ hiển thị các thư mục môn học được phân quyền
- Các khối/môn không được phép sẽ bị ẩn hoàn toàn

### 2. Dashboard điểm (`/api/scores/dashboard`)
- Chỉ hiển thị kết quả các bài giảng thuộc thư mục được phân quyền
- Thống kê học sinh chỉ tính cho bài giảng được phép xem

### 3. Đọc/sửa/xóa bài giảng
- `/api/lesson/read` - Không thể đọc bài giảng ngoài thư mục được phép
- `/api/lesson/save` - Không thể lưu bài giảng ngoài thư mục được phép
- `/api/lesson/delete` - Không thể xóa bài giảng ngoài thư mục được phép
- `/api/lesson/parse` - Không thể parse bài giảng ngoài thư mục được phép

### 4. Thông báo lỗi
Nếu cố truy cập tài nguyên không được phép, hệ thống sẽ trả về lỗi 403:
```json
{
  "success": false,
  "message": "Bạn không có quyền truy cập bài giảng này"
}
```

## ⚙️ Cách hoạt động

1. **Đăng nhập**: Giáo viên đăng nhập qua `/api/teacher-login`
2. **Nhận token**: Server trả về token mã hóa chứa email và trường
3. **Gửi token**: Mỗi request API tự động đính kèm token qua header `X-Teacher-Token`
4. **Xác thực**: Server đọc token, tra cứu thông tin giáo viên trong Excel
5. **Kiểm tra quyền**: So sánh đường dẫn bài giảng với danh sách thư mục được phép

## 🔧 Xử lý lỗi

### Lỗi: "Bạn không có quyền truy cập bài giảng này"

**Nguyên nhân**: Đang cố truy cập bài giảng ngoài thư mục được phân quyền

**Giải pháp**:
- Liên hệ Admin để cập nhật quyền trong file `TKGiaoVien.xlsx`
- Thêm thư mục cần thiết vào cột "Thư mục quản lý"

### Lỗi: Không thấy môn học/bài giảng

**Nguyên nhân**: Thư mục chưa được thêm vào quyền

**Giải pháp**:
- Kiểm tra cột "Thư mục quản lý" trong file Excel
- Đảm bảo tên thư mục đúng chính tả (VD: `Khối 1/Tin học` không phải `Khoi 1/Tin hoc`)

### Lỗi: Giáo viên không thấy gì cả

**Nguyên nhân**: Cột "Thư mục quản lý" có thể sai format

**Giải pháp**:
- Để trống hoặc điền `*` để cho phép xem tất cả
- Kiểm tra format thư mục đúng: `Khối X/Tên môn`

## 📝 Lưu ý quan trọng

1. **File Excel phải đóng** khi server đang chạy để tránh lỗi khóa file
2. **Restart server** sau khi thay đổi file Excel để áp dụng cấu hình mới
3. **Backup file Excel** trước khi chỉnh sửa lớn
4. Đường dẫn thư mục **phân biệt hoa/thường** - cần điền chính xác

## 💡 Mẹo sử dụng

### Phân quyền theo chuyên môn
- GV Toán: `Khối 1/Toán, Khối 2/Toán, Khối 3/Toán, Khối 4/Toán, Khối 5/Toán`
- GV Tiếng Việt: `Khối 1/Tiếng Việt, Khối 2/Tiếng Việt, Khối 3/Tiếng Việt`

### Phân quyền theo khối
- GV Khối 1: `Khối 1/Toán, Khối 1/Tiếng Việt, Khối 1/Tin học`

### Phân quyền Admin
- Để `*` hoặc để trống cột "Thư mục quản lý"
