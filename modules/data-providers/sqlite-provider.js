/**
 * SQLite Data Provider
 * Template sẵn sàng - chỉ cần cài đặt better-sqlite3 và chạy migration
 * 
 * Cài đặt: npm install better-sqlite3
 * Migration: node modules/data-providers/sqlite-migrate.js
 */

const path = require('path');
const fs = require('fs');

// Database path
const DB_PATH = path.join(__dirname, '..', '..', 'data', 'baigiang.db');

// Lazy load better-sqlite3 (chỉ khi thực sự sử dụng)
let db = null;
function getDb() {
  if (db) return db;
  
  try {
    const Database = require('better-sqlite3');
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    console.log('✅ SQLite database connected:', DB_PATH);
    return db;
  } catch (e) {
    console.error('❌ SQLite connection failed:', e.message);
    console.log('💡 Chạy: npm install better-sqlite3');
    throw e;
  }
}

// ===== HELPER FUNCTIONS =====

function parseAdminRole(quyenAdminValue) {
  const value = String(quyenAdminValue || '').trim();
  
  if (!value) {
    return { adminRole: 'none', adminSchools: [] };
  }
  
  if (value.toLowerCase() === 'super') {
    return { adminRole: 'super', adminSchools: ['*'] };
  }
  
  const schools = value.split(',').map(s => s.trim()).filter(s => s);
  
  if (schools.length === 0) {
    return { adminRole: 'none', adminSchools: [] };
  }
  
  if (schools.length === 1) {
    return { adminRole: 'single', adminSchools: schools };
  }
  
  return { adminRole: 'multi', adminSchools: schools };
}

function canAdminManageSchool(admin, schoolName) {
  if (!admin || admin.adminRole === 'none') return false;
  if (admin.adminRole === 'super') return true;
  
  const schoolNorm = String(schoolName || '').trim().toLowerCase();
  return admin.adminSchools.some(s => s.toLowerCase() === schoolNorm);
}

function getAdminManagedSchools(admin, allSchools) {
  if (!admin || admin.adminRole === 'none') return [];
  if (admin.adminRole === 'super') return allSchools;
  
  return allSchools.filter(school => 
    admin.adminSchools.some(s => s.toLowerCase() === school.toLowerCase())
  );
}

function parseFolderPermissions(thumucquanly) {
  if (!thumucquanly || thumucquanly === '*') return { isAdmin: true, folders: [] };
  
  const folders = thumucquanly.split(/[,;]/).map(f => f.trim()).filter(f => f);
  return { isAdmin: false, folders };
}

// ===== TEACHERS =====

function getTeachers(forceReload = false) {
  const rows = getDb().prepare(`
    SELECT t.*, s.name as truong, s.address as diachi
    FROM teachers t
    LEFT JOIN schools s ON t.school_id = s.id
    ORDER BY s.name, t.fullname
  `).all();
  
  const teachers = rows.map(row => {
    const { adminRole, adminSchools } = parseAdminRole(row.admin_role_value);
    return {
      id: `T${row.id}`,
      truong: row.truong || '',
      diachi: row.diachi || '',
      hoten: row.fullname || '',
      email: row.email || '',
      matkhau: row.password || '',
      chuyenmon: row.subject || '',
      thongtinkhac: row.notes || '',
      thumucquanly: row.folder_permissions || '',
      quyenadmin: row.admin_role_value || '',
      adminRole,
      adminSchools,
      isAdmin: adminRole !== 'none',
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  });
  
  const schools = [...new Set(teachers.map(t => t.truong))].filter(Boolean).sort();
  
  return { teachers, schools };
}

function getTeachersBySchool(schoolName) {
  const { teachers } = getTeachers();
  return teachers.filter(t => t.truong === schoolName);
}

function getTeachersForAdmin(adminInfo, options = {}) {
  const { teachers, schools } = getTeachers();
  const { page = 1, limit = 50, search = '', school = '' } = options;
  
  let filtered = teachers;
  
  if (adminInfo && adminInfo.adminRole !== 'super' && adminInfo.adminSchools) {
    filtered = filtered.filter(t => 
      adminInfo.adminSchools.some(s => s.toLowerCase() === (t.truong || '').toLowerCase())
    );
  }
  
  if (school) {
    filtered = filtered.filter(t => t.truong === school);
  }
  
  if (search) {
    const searchLower = search.toLowerCase();
    filtered = filtered.filter(t => 
      (t.hoten || '').toLowerCase().includes(searchLower) ||
      (t.email || '').toLowerCase().includes(searchLower)
    );
  }
  
  const total = filtered.length;
  const start = (page - 1) * limit;
  const data = filtered.slice(start, start + limit);
  
  let managedSchools = schools;
  if (adminInfo && adminInfo.adminRole !== 'super' && adminInfo.adminSchools) {
    managedSchools = getAdminManagedSchools(adminInfo, schools);
  }
  
  return {
    teachers: data,
    schools: managedSchools,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
}

function findTeacher(email) {
  const row = getDb().prepare(`
    SELECT t.*, s.name as truong, s.address as diachi
    FROM teachers t
    LEFT JOIN schools s ON t.school_id = s.id
    WHERE LOWER(t.email) = LOWER(?)
  `).get(email);
  
  if (!row) return null;
  
  const { adminRole, adminSchools } = parseAdminRole(row.admin_role_value);
  return {
    id: `T${row.id}`,
    truong: row.truong || '',
    diachi: row.diachi || '',
    hoten: row.fullname || '',
    email: row.email || '',
    matkhau: row.password || '',
    chuyenmon: row.subject || '',
    thongtinkhac: row.notes || '',
    thumucquanly: row.folder_permissions || '',
    quyenadmin: row.admin_role_value || '',
    adminRole,
    adminSchools,
    isAdmin: adminRole !== 'none'
  };
}

function findTeacherByEmailAndSchool(email, school) {
  const teacher = findTeacher(email);
  if (teacher && teacher.truong === school) return teacher;
  return null;
}

function addTeacher(data) {
  const db = getDb();
  
  // Get or create school
  let schoolId = null;
  if (data.truong) {
    let school = db.prepare('SELECT id FROM schools WHERE name = ?').get(data.truong);
    if (!school) {
      const result = db.prepare('INSERT INTO schools (name, address) VALUES (?, ?)').run(data.truong, data.diachi || '');
      schoolId = result.lastInsertRowid;
    } else {
      schoolId = school.id;
    }
  }
  
  // Check duplicate
  const existing = db.prepare('SELECT id FROM teachers WHERE LOWER(email) = LOWER(?) AND school_id = ?').get(data.email, schoolId);
  if (existing) {
    return { success: false, error: 'Email đã tồn tại trong trường này' };
  }
  
  const result = db.prepare(`
    INSERT INTO teachers (school_id, email, password, fullname, subject, notes, folder_permissions, admin_role_value)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(schoolId, data.email, data.matkhau, data.hoten, data.chuyenmon, data.thongtinkhac, data.thumucquanly, data.quyenadmin);
  
  return { success: true, id: result.lastInsertRowid };
}

function updateTeacher(email, school, updates) {
  const db = getDb();
  
  const teacher = db.prepare(`
    SELECT t.id FROM teachers t
    LEFT JOIN schools s ON t.school_id = s.id
    WHERE LOWER(t.email) = LOWER(?) AND s.name = ?
  `).get(email, school);
  
  if (!teacher) {
    return { success: false, error: 'Không tìm thấy giáo viên' };
  }
  
  const fields = [];
  const values = [];
  
  if (updates.hoten !== undefined) { fields.push('fullname = ?'); values.push(updates.hoten); }
  if (updates.email !== undefined) { fields.push('email = ?'); values.push(updates.email); }
  if (updates.matkhau !== undefined) { fields.push('password = ?'); values.push(updates.matkhau); }
  if (updates.chuyenmon !== undefined) { fields.push('subject = ?'); values.push(updates.chuyenmon); }
  if (updates.thongtinkhac !== undefined) { fields.push('notes = ?'); values.push(updates.thongtinkhac); }
  if (updates.thumucquanly !== undefined) { fields.push('folder_permissions = ?'); values.push(updates.thumucquanly); }
  if (updates.quyenadmin !== undefined) { fields.push('admin_role_value = ?'); values.push(updates.quyenadmin); }
  
  fields.push('updated_at = CURRENT_TIMESTAMP');
  values.push(teacher.id);
  
  db.prepare(`UPDATE teachers SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  
  return { success: true };
}

function deleteTeacher(email, school) {
  const db = getDb();
  
  const result = db.prepare(`
    DELETE FROM teachers WHERE id IN (
      SELECT t.id FROM teachers t
      LEFT JOIN schools s ON t.school_id = s.id
      WHERE LOWER(t.email) = LOWER(?) AND s.name = ?
    )
  `).run(email, school);
  
  if (result.changes === 0) {
    return { success: false, error: 'Không tìm thấy giáo viên' };
  }
  
  return { success: true };
}

// ===== STUDENTS =====

function getStudents(forceReload = false) {
  const rows = getDb().prepare(`
    SELECT st.*, s.name as truong
    FROM students st
    LEFT JOIN schools s ON st.school_id = s.id
    ORDER BY st.class_name, st.fullname
  `).all();
  
  const students = rows.map(row => ({
    id: `S${row.id}`,
    lop: row.class_name || '',
    hoten: row.fullname || '',
    matkhau: row.password || '',
    ngaysinh: row.birthday || '',
    gioitinh: row.gender || '',
    diachi: row.address || '',
    truong: row.truong || ''
  }));
  
  const classes = [...new Set(students.map(s => s.lop))].filter(Boolean).sort();
  const schools = [...new Set(students.map(s => s.truong))].filter(Boolean).sort();
  
  return { students, classes, schools };
}

function getStudentsByClass(className) {
  const { students } = getStudents();
  return students.filter(s => s.lop === className);
}

function getStudentsBySchool(schoolName) {
  const { students } = getStudents();
  return students.filter(s => s.truong === schoolName);
}

function getStudentsForAdmin(adminInfo, options = {}) {
  const { students, classes, schools } = getStudents();
  const { page = 1, limit = 50, search = '', className = '', school = '' } = options;
  
  let filtered = students;
  
  if (adminInfo && adminInfo.adminRole !== 'super' && adminInfo.adminSchools) {
    filtered = filtered.filter(s => 
      adminInfo.adminSchools.some(as => as.toLowerCase() === (s.truong || '').toLowerCase())
    );
  }
  
  if (school) filtered = filtered.filter(s => s.truong === school);
  if (className) filtered = filtered.filter(s => s.lop === className);
  
  if (search) {
    const searchLower = search.toLowerCase();
    filtered = filtered.filter(s => 
      (s.hoten || '').toLowerCase().includes(searchLower) ||
      (s.lop || '').toLowerCase().includes(searchLower)
    );
  }
  
  const total = filtered.length;
  const start = (page - 1) * limit;
  const data = filtered.slice(start, start + limit);
  
  return {
    students: data,
    classes,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
}

function findStudent(className, name) {
  const row = getDb().prepare(`
    SELECT st.*, s.name as truong
    FROM students st
    LEFT JOIN schools s ON st.school_id = s.id
    WHERE st.class_name = ? AND st.fullname = ?
  `).get(className, name);
  
  if (!row) return null;
  
  return {
    id: `S${row.id}`,
    lop: row.class_name,
    hoten: row.fullname,
    matkhau: row.password,
    truong: row.truong
  };
}

function addStudent(data) {
  const db = getDb();
  
  let schoolId = null;
  if (data.truong) {
    let school = db.prepare('SELECT id FROM schools WHERE name = ?').get(data.truong);
    if (!school) {
      const result = db.prepare('INSERT INTO schools (name) VALUES (?)').run(data.truong);
      schoolId = result.lastInsertRowid;
    } else {
      schoolId = school.id;
    }
  }
  
  const result = db.prepare(`
    INSERT INTO students (school_id, class_name, fullname, password, birthday, gender, address)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(schoolId, data.lop, data.hoten, data.matkhau, data.ngaysinh, data.gioitinh, data.diachi);
  
  return { success: true, id: result.lastInsertRowid };
}

function updateStudent(className, name, updates) {
  const db = getDb();
  
  const student = db.prepare('SELECT id FROM students WHERE class_name = ? AND fullname = ?').get(className, name);
  if (!student) {
    return { success: false, error: 'Không tìm thấy học sinh' };
  }
  
  const fields = [];
  const values = [];
  
  if (updates.lop !== undefined) { fields.push('class_name = ?'); values.push(updates.lop); }
  if (updates.hoten !== undefined) { fields.push('fullname = ?'); values.push(updates.hoten); }
  if (updates.matkhau !== undefined) { fields.push('password = ?'); values.push(updates.matkhau); }
  
  values.push(student.id);
  
  db.prepare(`UPDATE students SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  
  return { success: true };
}

function deleteStudent(className, name) {
  const result = getDb().prepare('DELETE FROM students WHERE class_name = ? AND fullname = ?').run(className, name);
  
  if (result.changes === 0) {
    return { success: false, error: 'Không tìm thấy học sinh' };
  }
  
  return { success: true };
}

function bulkAddStudents(studentsData) {
  const db = getDb();
  const results = { success: 0, failed: 0, errors: [] };
  
  const insert = db.prepare(`
    INSERT INTO students (school_id, class_name, fullname, password, birthday, gender, address)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  
  const transaction = db.transaction((students) => {
    for (const s of students) {
      try {
        let schoolId = null;
        if (s.truong) {
          let school = db.prepare('SELECT id FROM schools WHERE name = ?').get(s.truong);
          if (!school) {
            const result = db.prepare('INSERT INTO schools (name) VALUES (?)').run(s.truong);
            schoolId = result.lastInsertRowid;
          } else {
            schoolId = school.id;
          }
        }
        insert.run(schoolId, s.lop, s.hoten, s.matkhau, s.ngaysinh, s.gioitinh, s.diachi);
        results.success++;
      } catch (e) {
        results.failed++;
        results.errors.push({ student: s, error: e.message });
      }
    }
  });
  
  transaction(studentsData);
  
  return { success: true, results };
}

// ===== ADMIN =====

function isAdmin(email) {
  const teacher = findTeacher(email);
  return teacher && teacher.isAdmin;
}

function getAdminConfig() {
  // SQLite doesn't need special config, return default
  return {};
}

function updateAdminConfig(config) {
  return { success: true };
}

// ===== FOLDERS =====

function getAvailableFolders() {
  const dataDir = path.join(__dirname, '..', '..', 'data');
  const folders = [];
  
  try {
    const items = fs.readdirSync(dataDir);
    items.forEach(item => {
      if (item.startsWith('Khối') || item.startsWith('Khoi')) {
        const khoiPath = path.join(dataDir, item);
        if (fs.statSync(khoiPath).isDirectory()) {
          const subItems = fs.readdirSync(khoiPath);
          subItems.forEach(sub => {
            if (fs.statSync(path.join(khoiPath, sub)).isDirectory()) {
              folders.push(`${item}/${sub}`);
            }
          });
        }
      }
    });
  } catch (e) {
    console.error('Error reading folders:', e.message);
  }
  
  return folders.sort();
}

// ===== STATISTICS =====

function getStatistics() {
  const db = getDb();
  
  const teacherStats = db.prepare('SELECT COUNT(*) as total FROM teachers').get();
  const studentStats = db.prepare('SELECT COUNT(*) as total FROM students').get();
  const schoolStats = db.prepare('SELECT COUNT(*) as total FROM schools').get();
  const classStats = db.prepare('SELECT COUNT(DISTINCT class_name) as total FROM students').get();
  
  return {
    teachers: { total: teacherStats.total, schools: schoolStats.total },
    students: { total: studentStats.total, classes: classStats.total },
    folders: getAvailableFolders().length,
    lastUpdated: new Date().toISOString()
  };
}

// ===== SCHOOLS =====

function getSchoolsList() {
  const rows = getDb().prepare('SELECT name FROM schools ORDER BY name').all();
  return rows.map(r => r.name);
}

// ===== CACHE =====

function invalidateCache() {
  // SQLite không cần invalidate cache - luôn query trực tiếp
}

// ===== EXPORTS =====

module.exports = {
  // Teachers
  getTeachers,
  getTeachersForAdmin,
  getTeachersBySchool,
  findTeacher,
  findTeacherByEmailAndSchool,
  addTeacher,
  updateTeacher,
  deleteTeacher,
  
  // Students
  getStudents,
  getStudentsForAdmin,
  getStudentsByClass,
  getStudentsBySchool,
  findStudent,
  addStudent,
  updateStudent,
  deleteStudent,
  bulkAddStudents,
  
  // Admin
  getAdminConfig,
  updateAdminConfig,
  isAdmin,
  
  // Folders
  getAvailableFolders,
  parseFolderPermissions,
  
  // Statistics
  getStatistics,
  
  // Admin role helpers
  parseAdminRole,
  canAdminManageSchool,
  getAdminManagedSchools,
  
  // Schools
  getSchoolsList,
  
  // Cache
  invalidateCache
};
