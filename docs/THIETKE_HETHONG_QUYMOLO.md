# Thiết kế hệ thống quản lý tài khoản quy mô lớn

## 📊 Phân tích yêu cầu

### Quy mô dự kiến
- **1000 trường học**
- **1000+ tài khoản admin** các loại
- **10,000+ giáo viên** 
- **100,000+ học sinh**

### Các loại tài khoản

| Loại | Số lượng dự kiến | Mô tả |
|------|------------------|-------|
| Super Admin | 1-5 | Quản lý toàn hệ thống |
| Multi-School Admin | 50-100 | Quản lý cụm/vùng (5-20 trường) |
| Single-School Admin | 1000 | Mỗi trường 1 admin |
| Giáo viên | 10,000+ | 10-15 GV/trường |
| Học sinh | 100,000+ | 100-500 HS/trường |

---

## 🏗️ Kiến trúc hệ thống hiện tại

### Hybrid Storage Architecture
```
┌─────────────────────────────────────────────────────────┐
│                    CLIENT (Browser)                      │
└───────────────────────┬─────────────────────────────────┘
                        │ HTTP API
┌───────────────────────▼─────────────────────────────────┐
│                    SERVER (Node.js)                      │
│  ┌─────────────────────────────────────────────────┐    │
│  │              In-Memory Cache                     │    │
│  │  - teachersCache (Map by email)                  │    │
│  │  - studentsCache (Map by class)                  │    │
│  │  - schoolsIndex (Map by school name)             │    │
│  └────────────────────┬────────────────────────────┘    │
│                       │ Auto-sync                        │
│  ┌────────────────────▼────────────────────────────┐    │
│  │              JSON Cache Files                    │    │
│  │  - data/_admin_cache/teachers.json               │    │
│  │  - data/_admin_cache/students.json               │    │
│  │  - data/_admin_cache/schools-index.json          │    │
│  └────────────────────┬────────────────────────────┘    │
│                       │ On change                        │
│  ┌────────────────────▼────────────────────────────┐    │
│  │              Excel Files (Source)                │    │
│  │  - data/TKGiaoVien.xlsx                          │    │
│  │  - data/danhsachhocsinh.xlsx                     │    │
│  └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
```

### Ưu điểm
✅ Excel dễ chỉnh sửa thủ công bằng Excel/LibreOffice  
✅ JSON cache cho truy vấn nhanh  
✅ In-memory cache cho performance tối đa  
✅ Tự động sync khi file thay đổi  

### Hạn chế với quy mô lớn
⚠️ Excel có giới hạn 1,048,576 rows  
⚠️ File Excel lớn load chậm (>10MB)  
⚠️ Khó concurrent write (nhiều người sửa cùng lúc)  

---

## 🚀 Giải pháp tối ưu cho 1000 trường

### 1. Phân chia file Excel theo vùng/khu vực

```
data/
├── TKGiaoVien.xlsx           # Master file (chứa Super/Multi Admin)
├── schools/
│   ├── vung-a/
│   │   ├── teachers.xlsx     # GV vùng A (200 trường)
│   │   └── students.xlsx     # HS vùng A
│   ├── vung-b/
│   │   ├── teachers.xlsx     # GV vùng B (200 trường)
│   │   └── students.xlsx     # HS vùng B
│   └── ...
└── _admin_cache/
    ├── master-index.json     # Index toàn hệ thống
    ├── teachers-vung-a.json
    ├── students-vung-a.json
    └── ...
```

### 2. Indexed Search với Map/HashMap

```javascript
// Thay vì tìm kiếm linear O(n)
const teacher = teachers.find(t => t.email === email);

// Sử dụng Map O(1)
const teachersByEmail = new Map();
const teachersBySchool = new Map();

function buildIndexes(teachers) {
  teachersByEmail.clear();
  teachersBySchool.clear();
  
  teachers.forEach(t => {
    teachersByEmail.set(t.email, t);
    
    if (!teachersBySchool.has(t.truong)) {
      teachersBySchool.set(t.truong, []);
    }
    teachersBySchool.get(t.truong).push(t);
  });
}
```

### 3. Lazy Loading theo trường

```javascript
// Chỉ load dữ liệu trường khi cần
async function getTeachersBySchool(schoolName) {
  // Check cache first
  if (schoolCache.has(schoolName)) {
    return schoolCache.get(schoolName);
  }
  
  // Load từ file riêng của trường
  const data = await loadSchoolData(schoolName);
  schoolCache.set(schoolName, data);
  return data;
}
```

### 4. Pagination cho Admin UI

```javascript
// API hỗ trợ phân trang
app.get('/api/admin/teachers', (req, res) => {
  const { page = 1, limit = 50, school, search } = req.query;
  
  let filtered = teachers;
  
  // Filter by admin's managed schools
  if (adminInfo.adminRole !== 'super') {
    filtered = filtered.filter(t => 
      adminInfo.adminSchools.includes(t.truong)
    );
  }
  
  // Filter by search
  if (search) {
    filtered = filtered.filter(t => 
      t.hoten.includes(search) || t.email.includes(search)
    );
  }
  
  const total = filtered.length;
  const start = (page - 1) * limit;
  const data = filtered.slice(start, start + limit);
  
  res.json({ 
    success: true, 
    data,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  });
});
```

---

## 📋 Cấu trúc Excel tối ưu

### TKGiaoVien.xlsx (Cấu trúc đầy đủ 9 cột)

| Cột | Tên | Mô tả | Ví dụ |
|-----|-----|-------|-------|
| A | Trường | Tên trường | TH Xã A |
| B | Địa chỉ | Địa chỉ trường | 123 Đường ABC |
| C | Họ và tên | Tên giáo viên | Nguyễn Văn A |
| D | email | Email đăng nhập | a@gmail.com |
| E | mật khẩu | Mật khẩu | 123456 |
| F | Chuyên môn | Môn giảng dạy | Toán, Tin học |
| G | Thông tin khác | Ghi chú | |
| H | Thư mục quản lý | Quyền thư mục | Khối 1/Toán, Khối 2/Toán |
| I | Quyền Admin | Loại admin | super / TH A, TH B / (trống) |

### danhsachhocsinh.xlsx (Cấu trúc đầy đủ)

| Cột | Tên | Mô tả |
|-----|-----|-------|
| A | Lớp | Tên lớp (VD: 1/1, 6A) |
| B | Họ tên | Tên học sinh |
| C | Mật khẩu | Mật khẩu đăng nhập |
| D | Ngày sinh | DD/MM/YYYY |
| E | Giới tính | Nam/Nữ |
| F | Địa chỉ | Địa chỉ học sinh |
| G | Trường | **Tên trường (quan trọng cho phân quyền)** |
| H-... | Các cột khác | Thông tin bổ sung |

---

## 🔧 Cải tiến đề xuất

### 1. Thêm Schools Index
```javascript
// Tạo index trường để query nhanh
const schoolsIndex = {
  "TH&THCS Huỳnh Thúc Kháng": {
    id: "S1",
    name: "TH&THCS Huỳnh Thúc Kháng",
    address: "Bến Giằng, Đà Nẵng",
    region: "Quảng Nam",
    teacherCount: 15,
    studentCount: 350,
    adminEmail: "schooladmin.htk@demo.com"
  },
  // ...
};
```

### 2. API Bulk Import
```javascript
// Import nhiều tài khoản cùng lúc
app.post('/api/admin/import', async (req, res) => {
  const { type, data } = req.body; // type: 'teachers' | 'students'
  
  const results = {
    success: 0,
    failed: 0,
    errors: []
  };
  
  for (const item of data) {
    try {
      if (type === 'teachers') {
        await addTeacher(item);
      } else {
        await addStudent(item);
      }
      results.success++;
    } catch (e) {
      results.failed++;
      results.errors.push({ item, error: e.message });
    }
  }
  
  res.json({ success: true, results });
});
```

### 3. Virtual Scrolling cho Admin UI
```javascript
// Hiển thị 1000+ records mà không lag
// Sử dụng thư viện như react-virtualized hoặc vanilla virtual scroll
```

---

## 📈 Roadmap triển khai

### Phase 1: Hiện tại ✅
- [x] Hệ thống 3 cấp admin
- [x] Hybrid storage (Excel + JSON cache)
- [x] Phân quyền thư mục bài giảng
- [x] Admin UI cơ bản

### Phase 2: Tối ưu performance
- [ ] Thêm indexed search (Map-based)
- [ ] API pagination
- [ ] Lazy loading theo trường
- [ ] Virtual scrolling trong UI

### Phase 3: Mở rộng quy mô
- [ ] Phân chia Excel theo vùng
- [ ] Background sync worker
- [ ] Import/Export bulk
- [ ] Audit log cho thao tác admin

### Phase 4: Enterprise (nếu cần)
- [ ] Chuyển sang database (SQLite/PostgreSQL)
- [ ] Multi-server deployment
- [ ] Real-time sync với WebSocket

---

## 💡 Khuyến nghị

### Với quy mô hiện tại (<100 trường)
→ **Giữ nguyên kiến trúc hiện tại**, đủ đáp ứng

### Với quy mô 100-500 trường
→ **Thêm indexed search + pagination**, cải thiện performance

### Với quy mô 500-1000+ trường
→ **Phân chia file Excel theo vùng + lazy loading**

### Với quy mô >1000 trường + concurrent users
→ **Chuyển sang database + caching layer (Redis)**
