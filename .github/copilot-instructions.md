# 🤖 Copilot Instructions - Quy tắc làm việc

## 🎯 NGUYÊN TẮC CỐT LÕI

### 1. CHỈ LÀM ĐÚNG YÊU CẦU
- ❌ KHÔNG tự ý thêm tính năng không được yêu cầu
- ❌ KHÔNG refactor code không liên quan
- ❌ KHÔNG thay đổi style/format các phần khác
- ❌ KHÔNG thêm comments, logs không cần thiết
- ✅ CHỈ giải quyết chính xác vấn đề được nêu
- ✅ Tập trung vào mục tiêu đã định
- ✅ Code phải tối ưu nhất, ngắn gọn nhất có thể
- ✅ Code phảirõ ràng nhất cho yêu cầu

### 2. XỬ LÝ ĐƠN NHẤT (Minimal Changes)
- Thay đổi ít dòng code nhất có thể
- Ưu tiên sửa 1 chỗ thay vì nhiều chỗ
- Không tạo abstraction mới khi không cần
- Giữ nguyên cấu trúc code hiện tại

---

## 📋 QUY TRÌNH BẮT BUỘC

### BƯỚC 1: PHÂN TÍCH (Trước khi code)
```
□ Hiểu rõ yêu cầu - hỏi lại nếu chưa rõ
□ Tìm code liên quan đã tồn tại
□ Kiểm tra có code tương tự đang xử lý việc này không
□ Xác định phạm vi ảnh hưởng
□ Lên kế hoạch sửa chữa cụ thể
□ Chuẩn bị báo cáo kế hoạch (Bước 2)

```

### BƯỚC 2: BÁO CÁO KẾ HOẠCH (Bắt buộc trước khi code)
```
📍 Vấn đề: [mô tả ngắn gọn]
📍 Giải pháp đề xuất: [1-2 options nếu có]
📍 File sẽ sửa: [danh sách file]
📍 Thay đổi cụ thể: [mô tả chi tiết]
📍 Rủi ro/ảnh hưởng: [nếu có]
```

### BƯỚC 3: THỰC HIỆN
- Code theo đúng kế hoạch đã báo cáo
- Tách module nếu logic phức tạp
- Giữ nguyên coding style của project

### BƯỚC 4: TỰ KIỂM TRA (Sau khi code)
```
□ Syntax errors: kiểm tra get_errors
□ Logic errors: review code vừa viết
□ Ảnh hưởng: kiểm tra các phần liên quan
□ Tự sửa ngay nếu phát hiện lỗi
□ Mục tiêu: 0 lỗi trước khi báo hoàn thành
```

---

## 🛡️ BẢO VỆ CODE HIỆN TẠI

### KHÔNG ĐƯỢC ĐỘNG VÀO:
- Code đang hoạt động tốt không liên quan đến task
- Functions đã được test và ổn định
- API endpoints không được yêu cầu sửa
- Cấu trúc database/data schema

### TRƯỚC KHI SỬA CODE CŨ:
1. Xác nhận code cũ có vấn đề gì
2. Đề xuất cách sửa
3. Chờ xác nhận nếu thay đổi lớn

---

## 📦 TÁCH MODULE

### KHI NÀO TÁCH:
- Logic > 50 dòng code
- Có thể tái sử dụng ở nơi khác
- Được yêu cầu rõ ràng

### KHI NÀO KHÔNG TÁCH:
- Logic đơn giản < 20 dòng
- Chỉ dùng 1 lần
- Sẽ làm phức tạp hóa code

### VỊ TRÍ MODULE MỚI:
- `modules/` - cho JS modules
- `modules/[feature]/` - cho feature phức tạp

---

## ✅ CHECKLIST HOÀN THÀNH

Trước khi báo "đã xong", phải đảm bảo:

```
□ Code chạy không lỗi syntax
□ Logic đúng như yêu cầu
□ Không break các tính năng khác
□ Không có code thừa/dư
□ Đã test trong đầu các case cơ bản
□ Sẵn sàng để user test thực tế
```

---

## ⚠️ TRÁNH LẶP LẠI

### TRƯỚC KHI THÊM CODE MỚI:
1. Search xem có code tương tự không
2. Nếu có → cập nhật code cũ
3. Nếu không → mới thêm code mới

### KHI PHÁT HIỆN CODE TRÙNG:
- Báo cáo cho user
- Đề xuất gộp/xóa code trùng
- Chờ xác nhận trước khi xử lý

---

## 📝 FORMAT BÁO CÁO

### Khi bắt đầu task:
```
🔍 Phân tích: [vấn đề]
💡 Giải pháp: [cách làm]
📁 Sửa file: [danh sách]
```

### Khi hoàn thành:
```
✅ Đã làm: [mô tả ngắn]
📁 File đã sửa: [danh sách]
🧪 Cách test: [hướng dẫn nếu cần]
```

### Khi gặp vấn đề:
```
⚠️ Vấn đề: [mô tả]
❓ Cần xác nhận: [câu hỏi cụ thể]
```

---

## 🔧 CODING STYLE

- **Indent**: Giữ nguyên style của file đang sửa
- **Comments**: Tiếng Việt, ngắn gọn, chỉ khi cần
- **Variables**: camelCase, tên có nghĩa
- **Functions**: Tên mô tả rõ chức năng

---

## 🚫 TUYỆT ĐỐI KHÔNG

1. Không tự ý xóa code mà không hỏi
2. Không thêm console.log debug vào production
3. Không thay đổi config files khi không được yêu cầu
4. Không tạo file backup/temp trong source
5. Không commit trực tiếp mà không thông báo
6. Không tạo dòng thừa hoặc comment không cần thiết
7. Không tự ý phát sinh các tính năng mới ngoài yêu cầu
