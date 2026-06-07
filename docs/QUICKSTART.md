# ⚡ Hướng Dẫn Nhanh - Bắt Đầu Trong 5 Phút

## 1️⃣ Cài Đặt (Lần Đầu Thôi)

Mở **Command Prompt** hoặc **PowerShell**, chuyển vào thư mục:

```bash
cd e:\KẾ_HOẠCH_GIẢNG_DẠY\KẾ_HOẠCH_GIẢNG_DẠY\appcode
```

Cài packages:

```bash
npm install
```

⏱️ **Chờ 2-3 phút**... (lần đầu lâu hơn)

## 2️⃣ Chạy Server

```bash
npm start
```

**Output**:
```
🚀 Server đang chạy tại:
   👨‍🏫 Giáo viên: http://localhost:3000/teacher
   👨‍🎓 Học sinh: http://localhost:3000/student
```

## 3️⃣ Tìm IP Máy Chủ

Mở **Command Prompt** mới, gõ:

```bash
ipconfig
```

Tìm: `IPv4 Address: 192.168.x.x` (hoặc `10.0.x.x`)

## 4️⃣ Giáo Viên

Mở trình duyệt → `http://localhost:3000/teacher`

## 5️⃣ Học Sinh

Trên máy học sinh, mở trình duyệt → `http://<IP_máy_chủ>:3000/student`

Ví dụ: `http://192.168.1.100:3000/student`

---

## 🎯 Quy Trình Dạy Học

1. ✅ Giáo viên: Nhập số slide → Click "Đi Tới"
2. ✅ Tất cả học sinh: Tự động xem slide đó
3. ✅ Học sinh: Trả lời câu hỏi
4. ✅ Giáo viên: Xem điểm số và kết quả (real-time)
5. ✅ Giáo viên: Chuyển slide tiếp theo → Lặp lại

---

## 🛑 Dừng Server

Bấm **Ctrl+C** trong Command Prompt

---

## ❓ Hay Gặp

| Vấn Đề | Giải Pháp |
|--------|-----------|
| `npm: command not found` | Cài Node.js từ nodejs.org |
| Học sinh không kết nối | Kiểm tra IP, Firewall |
| Slide không đồng bộ | Reload trang (F5) |
| Server không chạy | Xóa `node_modules`, cài lại |

---

**Mọi thứ sẵn sàng! 🎉 Bắt đầu dạy học ngay!**
