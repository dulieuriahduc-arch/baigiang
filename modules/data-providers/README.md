# Hướng dẫn Data Provider - Chuyển đổi Database

Hệ thống đã được chuẩn bị để chuyển đổi giữa Excel và Database (SQLite/PostgreSQL) bất cứ lúc nào.

## Cấu trúc thư mục

```
modules/data-providers/
├── index.js                 # Factory - điểm vào chính
├── excel-provider.js        # Provider hiện tại (Excel)
├── sqlite-provider.js       # SQLite (cho đến ~1000 trường)
├── postgresql-provider.js   # PostgreSQL (quy mô lớn)
├── sqlite-migrate.js        # Script chuyển Excel → SQLite
└── README.md                # Hướng dẫn này
```

## Provider hiện tại

**Excel** (mặc định) - Phù hợp cho:
- Quy mô nhỏ (< 100 trường)
- Dễ dàng backup/edit bằng tay
- Không cần cài đặt thêm

## Chuyển sang SQLite

Phù hợp cho quy mô **100-1000 trường**

### Bước 1: Cài đặt
```bash
npm install better-sqlite3
```

### Bước 2: Migrate dữ liệu
```bash
node modules/data-providers/sqlite-migrate.js
```

### Bước 3: Đổi provider
Mở file `modules/data-providers/index.js`, đổi dòng:
```javascript
const DATA_PROVIDER = 'sqlite';
```

Hoặc dùng biến môi trường:
```bash
set DATA_PROVIDER=sqlite
node server.js
```

### Bước 4: Restart server
```bash
npm start
```

## Chuyển sang PostgreSQL

Phù hợp cho quy mô **1000+ trường**, nhiều server, cần replication

### Bước 1: Cài đặt PostgreSQL
Tải và cài đặt từ: https://www.postgresql.org/download/

### Bước 2: Tạo database
```sql
CREATE DATABASE baigiang;
```

### Bước 3: Cài đặt driver
```bash
npm install pg
```

### Bước 4: Cấu hình kết nối
Tạo file `.env`:
```env
DATA_PROVIDER=postgresql
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_password
POSTGRES_DATABASE=baigiang
```

### Bước 5: Chạy migration
(Cần tạo migration script cho PostgreSQL nếu chưa có)

## API Interface

Tất cả providers đều implement cùng interface:

### Teachers
- `getTeachers()` - Lấy tất cả giáo viên
- `getTeachersForAdmin(role, schools, page, limit, filters)` - Phân trang theo quyền admin
- `getTeachersBySchool(school)` - Lấy theo trường
- `findTeacher(email)` hoặc `getTeacherByEmail(email)` - Tìm theo email
- `addTeacher(data)` - Thêm mới
- `updateTeacher(email, school, updates)` - Cập nhật
- `deleteTeacher(email, school)` - Xóa

### Students
- `getStudents()` - Lấy tất cả học sinh
- `getStudentsForAdmin(role, schools, page, limit, filters)` - Phân trang
- `getStudentsBySchool(school)` - Lấy theo trường
- `addStudent(data)` - Thêm mới
- `updateStudent(identifier, updates)` - Cập nhật
- `deleteStudent(identifier)` - Xóa

### Admin helpers
- `parseAdminRole(value)` - Parse quyền admin từ string
- `canAdminManageSchool(role, schools, target)` - Kiểm tra quyền
- `getSchools()` - Lấy danh sách trường

### Utility
- `invalidateCache()` - Xóa cache (chỉ Excel cần)

## Sử dụng trong code

Thay vì import trực tiếp admin-manager:

```javascript
// ❌ Cách cũ
const adminManager = require('./modules/admin-manager');

// ✅ Cách mới (đề xuất)
const dataProvider = require('./modules/data-providers');
```

Hoặc trong server.js, tiếp tục dùng admin-manager (nó sẽ tự động dùng provider tương ứng trong tương lai).

## Rollback về Excel

Nếu gặp vấn đề với database:

1. Đổi lại `DATA_PROVIDER = 'excel'`
2. Restart server
3. Dữ liệu Excel vẫn còn nguyên

## So sánh hiệu năng

| Provider   | Đọc 1 record | Đọc 10k records | Ghi 1 record | Concurrent users |
|------------|--------------|-----------------|--------------|------------------|
| Excel      | ~50ms        | ~500ms          | ~200ms       | ~50              |
| SQLite     | ~1ms         | ~50ms           | ~5ms         | ~100             |
| PostgreSQL | ~2ms         | ~30ms           | ~3ms         | ~10,000+         |

## Câu hỏi thường gặp

### Q: Dữ liệu cũ có bị mất không?
A: Không. File Excel vẫn giữ nguyên. Bạn có thể rollback bất cứ lúc nào.

### Q: Có cần migrate ngược từ SQLite về Excel không?
A: Có thể tạo script export nếu cần, nhưng thường không cần thiết.

### Q: Multi-server có dùng được SQLite không?
A: Không khuyến khích. SQLite chỉ cho 1 server. Dùng PostgreSQL cho multi-server.

### Q: Real-time sync giữa các server?
A: PostgreSQL hỗ trợ. Cần cấu hình thêm replication.
