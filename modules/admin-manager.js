/**
 * Admin Manager Module
 * Quản lý tài khoản giáo viên và học sinh với hybrid storage (JSON cache + Excel source)
 * 
 * Kiến trúc:
 * - Excel (.xlsx) là nguồn dữ liệu chính (dễ edit bằng Excel/LibreOffice)
 * - JSON cache cho performance (tốc độ truy vấn nhanh)
 * - Tự động sync khi Excel thay đổi
 */

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

// Paths
const DATA_DIR = path.join(__dirname, '..', 'data');
const CACHE_DIR = path.join(DATA_DIR, '_admin_cache');
const TEACHERS_EXCEL = path.join(DATA_DIR, 'TKGiaoVien.xlsx');
const STUDENTS_EXCEL = path.join(DATA_DIR, 'danhsachhocsinh.xlsx');
const TEACHERS_CACHE = path.join(CACHE_DIR, 'teachers.json');
const STUDENTS_CACHE = path.join(CACHE_DIR, 'students.json');
const ADMIN_CONFIG = path.join(CACHE_DIR, 'admin-config.json');

// In-memory cache for fastest access
let teachersCache = null;
let studentsCache = null;
let teachersCacheTime = 0;
let studentsCacheTime = 0;
let adminConfig = null;

// Indexed maps for O(1) lookup (optimized for 1000+ schools)
let teachersByEmail = new Map();
let teachersBySchool = new Map();
let studentsByClass = new Map();
let studentsBySchool = new Map();
let schoolsList = [];

/**
 * Build indexes for fast lookup (O(1) instead of O(n))
 */
function buildTeacherIndexes(teachers) {
  teachersByEmail.clear();
  teachersBySchool.clear();
  const schools = new Set();
  
  teachers.forEach(t => {
    // Index by email (unique key)
    teachersByEmail.set(t.email, t);
    
    // Index by school (group)
    if (t.truong) {
      schools.add(t.truong);
      if (!teachersBySchool.has(t.truong)) {
        teachersBySchool.set(t.truong, []);
      }
      teachersBySchool.get(t.truong).push(t);
    }
  });
  
  schoolsList = Array.from(schools).sort((a, b) => a.localeCompare(b, 'vi'));
}

function buildStudentIndexes(students) {
  studentsByClass.clear();
  studentsBySchool.clear();
  
  students.forEach(s => {
    // Index by class
    if (s.lop) {
      if (!studentsByClass.has(s.lop)) {
        studentsByClass.set(s.lop, []);
      }
      studentsByClass.get(s.lop).push(s);
    }
    
    // Index by school
    if (s.truong) {
      if (!studentsBySchool.has(s.truong)) {
        studentsBySchool.set(s.truong, []);
      }
      studentsBySchool.get(s.truong).push(s);
    }
  });
}

// Ensure cache directory exists
function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

// Get file modification time
function getFileMtime(filePath) {
  try {
    return fs.statSync(filePath).mtimeMs;
  } catch {
    return 0;
  }
}

// Safe JSON read
function safeReadJson(filePath, defaultValue = null) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch (e) {
    console.error(`Error reading JSON ${filePath}:`, e.message);
  }
  return defaultValue;
}

// Safe JSON write
function safeWriteJson(filePath, data) {
  try {
    ensureCacheDir();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (e) {
    console.error(`Error writing JSON ${filePath}:`, e.message);
    return false;
  }
}

// ===== TEACHERS MANAGEMENT =====

/**
 * Parse admin role from Excel column value
 * @param {string} quyenAdminValue - Value from "Quyền Admin" column (index 8)
 * @returns {object} { adminRole: 'super'|'multi'|'single'|'none', adminSchools: string[] }
 */
function parseAdminRole(quyenAdminValue) {
  const value = String(quyenAdminValue || '').trim();
  
  if (!value) {
    return { adminRole: 'none', adminSchools: [] };
  }
  
  if (value.toLowerCase() === 'super') {
    return { adminRole: 'super', adminSchools: ['*'] };
  }
  
  // Parse school list
  const schools = value.split(',').map(s => s.trim()).filter(s => s);
  
  if (schools.length === 0) {
    return { adminRole: 'none', adminSchools: [] };
  }
  
  if (schools.length === 1) {
    return { adminRole: 'single', adminSchools: schools };
  }
  
  return { adminRole: 'multi', adminSchools: schools };
}

/**
 * Check if admin can manage a specific school
 * @param {object} admin - Admin user object
 * @param {string} schoolName - School name to check
 * @returns {boolean}
 */
function canAdminManageSchool(admin, schoolName) {
  if (!admin || admin.adminRole === 'none') return false;
  if (admin.adminRole === 'super') return true;
  
  const schoolNorm = String(schoolName || '').trim().toLowerCase();
  return admin.adminSchools.some(s => s.toLowerCase() === schoolNorm);
}

/**
 * Get schools that admin can manage
 * @param {object} admin - Admin user object
 * @param {string[]} allSchools - All schools in system
 * @returns {string[]}
 */
function getAdminManagedSchools(admin, allSchools) {
  if (!admin || admin.adminRole === 'none') return [];
  if (admin.adminRole === 'super') return allSchools;
  
  return allSchools.filter(school => 
    admin.adminSchools.some(s => s.toLowerCase() === school.toLowerCase())
  );
}

/**
 * Load teachers from Excel and cache to JSON
 */
function loadTeachersFromExcel() {
  if (!fs.existsSync(TEACHERS_EXCEL)) {
    return { teachers: [], schools: [], lastUpdated: null };
  }
  
  try {
    const workbook = XLSX.readFile(TEACHERS_EXCEL);
    const sheetName = workbook.SheetNames[0] || 'Sheet1';
    const worksheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
    
    const headers = data[0] || [];
    const teachers = [];
    const schools = new Set();
    
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row || row.length === 0) continue;
      
      // Parse admin role from column 8 (index 8) - "Quyền Admin"
      const { adminRole, adminSchools } = parseAdminRole(row[8]);
      
      const teacher = {
        id: `T${i}`,
        truong: String(row[0] || '').trim(),
        diachi: String(row[1] || '').trim(),
        hoten: String(row[2] || '').trim(),
        email: String(row[3] || '').trim().toLowerCase(),
        matkhau: row[4] != null ? String(row[4]).trim() : '',
        chuyenmon: String(row[5] || '').trim(),
        thongtinkhac: String(row[6] || '').trim(),
        thumucquanly: String(row[7] || '').trim(),
        quyenadmin: String(row[8] || '').trim(),
        adminRole, // 'super', 'multi', 'single', 'none'
        adminSchools, // Array of school names, or ['*'] for super admin
        isAdmin: adminRole !== 'none',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      
      if (teacher.email) {
        teachers.push(teacher);
        if (teacher.truong) schools.add(teacher.truong);
      }
    }
    
    const result = {
      teachers,
      schools: Array.from(schools).sort(),
      headers,
      lastUpdated: new Date().toISOString(),
      sourceFile: TEACHERS_EXCEL,
      sourceMtime: getFileMtime(TEACHERS_EXCEL)
    };
    
    // Cache to JSON
    safeWriteJson(TEACHERS_CACHE, result);
    
    return result;
  } catch (e) {
    console.error('Error loading teachers from Excel:', e.message);
    return { teachers: [], schools: [], lastUpdated: null, error: e.message };
  }
}

/**
 * Get teachers with caching
 */
function getTeachers(forceReload = false) {
  const excelMtime = getFileMtime(TEACHERS_EXCEL);
  
  // Check if need to reload from Excel
  if (forceReload || !teachersCache || excelMtime > teachersCacheTime) {
    // Try to load from JSON cache first
    const jsonCache = safeReadJson(TEACHERS_CACHE);
    if (jsonCache && jsonCache.sourceMtime === excelMtime) {
      teachersCache = jsonCache;
      teachersCacheTime = excelMtime;
    } else {
      // Reload from Excel
      teachersCache = loadTeachersFromExcel();
      teachersCacheTime = excelMtime;
    }
    
    // Build indexes for fast lookup
    buildTeacherIndexes(teachersCache.teachers || []);
  }
  
  return teachersCache;
}

/**
 * Find teacher by email - O(1) lookup using index
 */
function findTeacher(email) {
  getTeachers(); // Ensure cache and indexes are loaded
  const emailNorm = String(email || '').trim().toLowerCase();
  return teachersByEmail.get(emailNorm) || null;
}

/**
 * Find teacher by email and school - O(1) lookup
 */
function findTeacherByEmailAndSchool(email, school) {
  getTeachers(); // Ensure cache and indexes are loaded
  const emailNorm = String(email || '').trim().toLowerCase();
  const schoolNorm = String(school || '').trim();
  const teacher = teachersByEmail.get(emailNorm);
  if (teacher && teacher.truong === schoolNorm) {
    return teacher;
  }
  return null;
}

/**
 * Get teachers by school - O(1) lookup
 */
function getTeachersBySchool(schoolName) {
  getTeachers(); // Ensure cache and indexes are loaded
  const schoolNorm = String(schoolName || '').trim();
  return teachersBySchool.get(schoolNorm) || [];
}

/**
 * Get teachers filtered by admin's managed schools
 * @param {object} adminInfo - { adminRole, adminSchools }
 * @param {object} options - { page, limit, search, school }
 */
function getTeachersForAdmin(adminInfo, options = {}) {
  const { teachers, schools } = getTeachers();
  const { page = 1, limit = 50, search = '', school = '' } = options;
  
  let filtered = teachers;
  
  // Filter by admin's managed schools (unless super admin)
  if (adminInfo && adminInfo.adminRole !== 'super' && adminInfo.adminSchools) {
    filtered = filtered.filter(t => 
      adminInfo.adminSchools.some(s => s.toLowerCase() === (t.truong || '').toLowerCase())
    );
  }
  
  // Filter by specific school
  if (school) {
    filtered = filtered.filter(t => t.truong === school);
  }
  
  // Filter by search term
  if (search) {
    const searchLower = search.toLowerCase();
    filtered = filtered.filter(t => 
      (t.hoten || '').toLowerCase().includes(searchLower) ||
      (t.email || '').toLowerCase().includes(searchLower) ||
      (t.truong || '').toLowerCase().includes(searchLower)
    );
  }
  
  // Pagination
  const total = filtered.length;
  const start = (page - 1) * limit;
  const data = filtered.slice(start, start + limit);
  
  // Get managed schools list
  let managedSchools = schools;
  if (adminInfo && adminInfo.adminRole !== 'super' && adminInfo.adminSchools) {
    managedSchools = schools.filter(s => 
      adminInfo.adminSchools.some(as => as.toLowerCase() === s.toLowerCase())
    );
  }
  
  return {
    teachers: data,
    schools: managedSchools,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  };
}

/**
 * Save teachers to Excel
 */
function saveTeachersToExcel(teachers) {
  try {
    const headers = ['Trường', 'Địa chỉ', 'Họ và tên', 'email', 'mật khẩu', 'Chuyên môn', 'Thông tin khác', 'Thư mục quản lý', 'Quyền Admin'];
    const data = [headers];
    
    teachers.forEach(t => {
      data.push([
        t.truong || '',
        t.diachi || '',
        t.hoten || '',
        t.email || '',
        t.matkhau || '',
        t.chuyenmon || '',
        t.thongtinkhac || '',
        t.thumucquanly || '',
        t.quyenadmin || ''
      ]);
    });
    
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(data);
    
    // Set column widths
    worksheet['!cols'] = [
      { wch: 25 }, // Trường
      { wch: 30 }, // Địa chỉ
      { wch: 20 }, // Họ và tên
      { wch: 30 }, // email
      { wch: 15 }, // mật khẩu
      { wch: 20 }, // Chuyên môn
      { wch: 20 }, // Thông tin khác
      { wch: 40 }, // Thư mục quản lý
      { wch: 30 }  // Quyền Admin
    ];
    
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');
    XLSX.writeFile(workbook, TEACHERS_EXCEL);
    
    // Invalidate cache
    teachersCache = null;
    teachersCacheTime = 0;
    
    return { success: true };
  } catch (e) {
    console.error('Error saving teachers to Excel:', e.message);
    return { success: false, error: e.message };
  }
}

/**
 * Add new teacher
 */
function addTeacher(teacherData) {
  const { teachers } = getTeachers();
  
  // Check duplicate email + school
  const existing = teachers.find(t => 
    t.email === teacherData.email?.toLowerCase() && 
    t.truong === teacherData.truong
  );
  if (existing) {
    return { success: false, error: 'Email đã tồn tại trong trường này' };
  }
  
  // Parse admin role
  const { adminRole, adminSchools } = parseAdminRole(teacherData.quyenadmin);
  
  const newTeacher = {
    id: `T${Date.now()}`,
    truong: String(teacherData.truong || '').trim(),
    diachi: String(teacherData.diachi || '').trim(),
    hoten: String(teacherData.hoten || '').trim(),
    email: String(teacherData.email || '').trim().toLowerCase(),
    matkhau: String(teacherData.matkhau || '').trim(),
    chuyenmon: String(teacherData.chuyenmon || '').trim(),
    thongtinkhac: String(teacherData.thongtinkhac || '').trim(),
    thumucquanly: String(teacherData.thumucquanly || '').trim(),
    quyenadmin: String(teacherData.quyenadmin || '').trim(),
    adminRole,
    adminSchools,
    isAdmin: adminRole !== 'none',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  
  teachers.push(newTeacher);
  const result = saveTeachersToExcel(teachers);
  
  if (result.success) {
    return { success: true, teacher: newTeacher };
  }
  return result;
}

/**
 * Update teacher
 */
function updateTeacher(email, school, updates) {
  const { teachers } = getTeachers();
  const emailNorm = String(email || '').trim().toLowerCase();
  const schoolNorm = String(school || '').trim();
  
  const index = teachers.findIndex(t => t.email === emailNorm && t.truong === schoolNorm);
  if (index === -1) {
    return { success: false, error: 'Không tìm thấy giáo viên' };
  }
  
  // Update fields
  const teacher = teachers[index];
  if (updates.truong !== undefined) teacher.truong = String(updates.truong).trim();
  if (updates.diachi !== undefined) teacher.diachi = String(updates.diachi).trim();
  if (updates.hoten !== undefined) teacher.hoten = String(updates.hoten).trim();
  if (updates.email !== undefined) teacher.email = String(updates.email).trim().toLowerCase();
  if (updates.matkhau !== undefined) teacher.matkhau = String(updates.matkhau).trim();
  if (updates.chuyenmon !== undefined) teacher.chuyenmon = String(updates.chuyenmon).trim();
  if (updates.thongtinkhac !== undefined) teacher.thongtinkhac = String(updates.thongtinkhac).trim();
  if (updates.thumucquanly !== undefined) {
    teacher.thumucquanly = String(updates.thumucquanly).trim();
  }
  if (updates.quyenadmin !== undefined) {
    teacher.quyenadmin = String(updates.quyenadmin).trim();
    const { adminRole, adminSchools } = parseAdminRole(teacher.quyenadmin);
    teacher.adminRole = adminRole;
    teacher.adminSchools = adminSchools;
    teacher.isAdmin = adminRole !== 'none';
  }
  teacher.updatedAt = new Date().toISOString();
  
  const result = saveTeachersToExcel(teachers);
  if (result.success) {
    return { success: true, teacher };
  }
  return result;
}

/**
 * Delete teacher
 */
function deleteTeacher(email, school) {
  const { teachers } = getTeachers();
  const emailNorm = String(email || '').trim().toLowerCase();
  const schoolNorm = String(school || '').trim();
  
  const index = teachers.findIndex(t => t.email === emailNorm && t.truong === schoolNorm);
  if (index === -1) {
    return { success: false, error: 'Không tìm thấy giáo viên' };
  }
  
  teachers.splice(index, 1);
  const result = saveTeachersToExcel(teachers);
  if (result.success) {
    return { success: true };
  }
  return result;
}

// ===== STUDENTS MANAGEMENT =====

/**
 * Load students from Excel and cache to JSON
 * Excel structure: Lớp(0), Họ tên(1), Mật khẩu(2), Ngày sinh(3), Giới tính(4), Địa chỉ(5), Trường(6), ...
 */
function loadStudentsFromExcel() {
  if (!fs.existsSync(STUDENTS_EXCEL)) {
    return { students: [], classes: [], schools: [], lastUpdated: null };
  }
  
  try {
    const workbook = XLSX.readFile(STUDENTS_EXCEL);
    const sheetName = workbook.SheetNames[0] || 'danhsachhocsinh';
    const worksheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
    
    const headers = data[0] || [];
    const students = [];
    const classes = new Set();
    const schools = new Set();
    
    // Find column index for 'Trường' (could be index 6 or different)
    let truongColIndex = 6; // Default
    const truongIdx = headers.findIndex(h => 
      String(h || '').toLowerCase().includes('trường') || 
      String(h || '').toLowerCase() === 'truong'
    );
    if (truongIdx >= 0) truongColIndex = truongIdx;
    
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row || row.length === 0) continue;
      
      const student = {
        id: `S${i}`,
        lop: String(row[0] || '').trim(),
        hoten: String(row[1] || '').trim(),
        matkhau: row[2] != null ? String(row[2]).trim() : '',
        ngaysinh: row[3] || '',
        gioitinh: String(row[4] || '').trim(),
        diachi: String(row[5] || '').trim(),
        truong: String(row[truongColIndex] || '').trim(),
        // Additional fields if present
        email: String(row[7] || '').trim(),
        sdt: String(row[8] || '').trim(),
        ghichu: String(row[9] || '').trim()
      };
      
      if (student.hoten) {
        students.push(student);
        if (student.lop) classes.add(student.lop);
        if (student.truong) schools.add(student.truong);
      }
    }
    
    const result = {
      students,
      classes: Array.from(classes).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })),
      schools: Array.from(schools).sort(),
      headers,
      lastUpdated: new Date().toISOString(),
      sourceFile: STUDENTS_EXCEL,
      sourceMtime: getFileMtime(STUDENTS_EXCEL)
    };
    
    // Cache to JSON
    safeWriteJson(STUDENTS_CACHE, result);
    
    return result;
  } catch (e) {
    console.error('Error loading students from Excel:', e.message);
    return { students: [], classes: [], schools: [], lastUpdated: null, error: e.message };
  }
}

/**
 * Get students with caching
 */
function getStudents(forceReload = false) {
  const excelMtime = getFileMtime(STUDENTS_EXCEL);
  
  if (forceReload || !studentsCache || excelMtime > studentsCacheTime) {
    const jsonCache = safeReadJson(STUDENTS_CACHE);
    if (jsonCache && jsonCache.sourceMtime === excelMtime) {
      studentsCache = jsonCache;
      studentsCacheTime = excelMtime;
    } else {
      studentsCache = loadStudentsFromExcel();
      studentsCacheTime = excelMtime;
    }
    
    // Build indexes for fast lookup
    buildStudentIndexes(studentsCache.students || []);
  }
  
  return studentsCache;
}

/**
 * Get students by class - O(1) lookup using index
 */
function getStudentsByClass(className) {
  getStudents(); // Ensure cache and indexes are loaded
  const classNorm = String(className || '').trim();
  return studentsByClass.get(classNorm) || [];
}

/**
 * Get students by school - O(1) lookup using index
 */
function getStudentsBySchool(schoolName) {
  getStudents(); // Ensure cache and indexes are loaded
  const schoolNorm = String(schoolName || '').trim();
  return studentsBySchool.get(schoolNorm) || [];
}

/**
 * Get students filtered by admin's managed schools
 * @param {object} adminInfo - { adminRole, adminSchools }
 * @param {object} options - { page, limit, search, className, school }
 */
function getStudentsForAdmin(adminInfo, options = {}) {
  const { students, classes } = getStudents();
  const { page = 1, limit = 50, search = '', className = '', school = '' } = options;
  
  let filtered = students;
  
  // Filter by admin's managed schools (unless super admin)
  if (adminInfo && adminInfo.adminRole !== 'super' && adminInfo.adminSchools) {
    filtered = filtered.filter(s => 
      adminInfo.adminSchools.some(as => as.toLowerCase() === (s.truong || '').toLowerCase())
    );
  }
  
  // Filter by specific school
  if (school) {
    filtered = filtered.filter(s => s.truong === school);
  }
  
  // Filter by class
  if (className) {
    filtered = filtered.filter(s => s.lop === className);
  }
  
  // Filter by search term
  if (search) {
    const searchLower = search.toLowerCase();
    filtered = filtered.filter(s => 
      (s.hoten || '').toLowerCase().includes(searchLower) ||
      (s.lop || '').toLowerCase().includes(searchLower)
    );
  }
  
  // Pagination
  const total = filtered.length;
  const start = (page - 1) * limit;
  const data = filtered.slice(start, start + limit);
  
  // Get managed classes list
  let managedClasses = classes;
  if (adminInfo && adminInfo.adminRole !== 'super' && adminInfo.adminSchools) {
    const managedStudents = students.filter(s => 
      adminInfo.adminSchools.some(as => as.toLowerCase() === (s.truong || '').toLowerCase())
    );
    managedClasses = [...new Set(managedStudents.map(s => s.lop))].filter(Boolean).sort();
  }
  
  return {
    students: data,
    classes: managedClasses,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  };
}

/**
 * Find student
 */
function findStudent(className, name) {
  const { students } = getStudents();
  const classNorm = String(className || '').trim();
  const nameNorm = String(name || '').trim();
  return students.find(s => s.lop === classNorm && s.hoten === nameNorm) || null;
}

/**
 * Save students to Excel
 */
function saveStudentsToExcel(students) {
  try {
    const headers = ['Lớp', 'Tên', 'Mật khẩu', 'Email', 'SĐT', 'Ghi chú'];
    const data = [headers];
    
    students.forEach(s => {
      data.push([
        s.lop || '',
        s.hoten || '',
        s.matkhau || '',
        s.email || '',
        s.sdt || '',
        s.ghichu || ''
      ]);
    });
    
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(data);
    
    worksheet['!cols'] = [
      { wch: 10 }, // Lớp
      { wch: 25 }, // Tên
      { wch: 15 }, // Mật khẩu
      { wch: 30 }, // Email
      { wch: 15 }, // SĐT
      { wch: 30 }  // Ghi chú
    ];
    
    XLSX.utils.book_append_sheet(workbook, worksheet, 'danhsachhocsinh');
    XLSX.writeFile(workbook, STUDENTS_EXCEL);
    
    studentsCache = null;
    studentsCacheTime = 0;
    
    return { success: true };
  } catch (e) {
    console.error('Error saving students to Excel:', e.message);
    return { success: false, error: e.message };
  }
}

/**
 * Add new student
 */
function addStudent(studentData) {
  const { students } = getStudents();
  
  // Check duplicate
  const existing = students.find(s => 
    s.lop === studentData.lop && 
    s.hoten === studentData.hoten
  );
  if (existing) {
    return { success: false, error: 'Học sinh đã tồn tại trong lớp này' };
  }
  
  const newStudent = {
    id: `S${Date.now()}`,
    lop: String(studentData.lop || '').trim(),
    hoten: String(studentData.hoten || '').trim(),
    matkhau: String(studentData.matkhau || '').trim(),
    email: String(studentData.email || '').trim(),
    sdt: String(studentData.sdt || '').trim(),
    ghichu: String(studentData.ghichu || '').trim()
  };
  
  students.push(newStudent);
  const result = saveStudentsToExcel(students);
  
  if (result.success) {
    return { success: true, student: newStudent };
  }
  return result;
}

/**
 * Update student
 */
function updateStudent(className, name, updates) {
  const { students } = getStudents();
  const classNorm = String(className || '').trim();
  const nameNorm = String(name || '').trim();
  
  const index = students.findIndex(s => s.lop === classNorm && s.hoten === nameNorm);
  if (index === -1) {
    return { success: false, error: 'Không tìm thấy học sinh' };
  }
  
  const student = students[index];
  if (updates.lop !== undefined) student.lop = String(updates.lop).trim();
  if (updates.hoten !== undefined) student.hoten = String(updates.hoten).trim();
  if (updates.matkhau !== undefined) student.matkhau = String(updates.matkhau).trim();
  if (updates.email !== undefined) student.email = String(updates.email).trim();
  if (updates.sdt !== undefined) student.sdt = String(updates.sdt).trim();
  if (updates.ghichu !== undefined) student.ghichu = String(updates.ghichu).trim();
  
  const result = saveStudentsToExcel(students);
  if (result.success) {
    return { success: true, student };
  }
  return result;
}

/**
 * Delete student
 */
function deleteStudent(className, name) {
  const { students } = getStudents();
  const classNorm = String(className || '').trim();
  const nameNorm = String(name || '').trim();
  
  const index = students.findIndex(s => s.lop === classNorm && s.hoten === nameNorm);
  if (index === -1) {
    return { success: false, error: 'Không tìm thấy học sinh' };
  }
  
  students.splice(index, 1);
  const result = saveStudentsToExcel(students);
  if (result.success) {
    return { success: true };
  }
  return result;
}

/**
 * Bulk add students (import from array)
 */
function bulkAddStudents(studentsData) {
  const { students } = getStudents();
  let added = 0;
  let skipped = 0;
  
  studentsData.forEach(data => {
    const existing = students.find(s => 
      s.lop === data.lop && s.hoten === data.hoten
    );
    if (!existing && data.hoten) {
      students.push({
        id: `S${Date.now()}_${added}`,
        lop: String(data.lop || '').trim(),
        hoten: String(data.hoten || '').trim(),
        matkhau: String(data.matkhau || '').trim(),
        email: String(data.email || '').trim(),
        sdt: String(data.sdt || '').trim(),
        ghichu: String(data.ghichu || '').trim()
      });
      added++;
    } else {
      skipped++;
    }
  });
  
  if (added > 0) {
    const result = saveStudentsToExcel(students);
    if (result.success) {
      return { success: true, added, skipped };
    }
    return result;
  }
  
  return { success: true, added: 0, skipped };
}

// ===== ADMIN CONFIG =====

/**
 * Get admin config
 */
function getAdminConfig() {
  if (!adminConfig) {
    adminConfig = safeReadJson(ADMIN_CONFIG, {
      adminEmails: [],
      allowPublicRegistration: false,
      defaultPassword: '123',
      sessionTimeout: 24 * 60 * 60 * 1000, // 24 hours
      lastUpdated: null
    });
  }
  return adminConfig;
}

/**
 * Update admin config
 */
function updateAdminConfig(updates) {
  const config = getAdminConfig();
  Object.assign(config, updates, { lastUpdated: new Date().toISOString() });
  adminConfig = config;
  return safeWriteJson(ADMIN_CONFIG, config);
}

/**
 * Check if user is admin
 */
function isAdmin(email) {
  const config = getAdminConfig();
  const emailNorm = String(email || '').trim().toLowerCase();
  
  // Check explicit admin list
  if (config.adminEmails && config.adminEmails.includes(emailNorm)) {
    return true;
  }
  
  // Check teacher with * permission
  const teacher = findTeacher(emailNorm);
  if (teacher && teacher.isAdmin) {
    return true;
  }
  
  return false;
}

// ===== FOLDER PERMISSIONS =====

/**
 * Get all available folders (Khối/Môn structure)
 */
function getAvailableFolders() {
  const dataDir = path.join(__dirname, '..', 'data');
  const folders = [];
  
  try {
    const grades = fs.readdirSync(dataDir).filter(item => {
      const itemPath = path.join(dataDir, item);
      return fs.statSync(itemPath).isDirectory() && item.startsWith('Khối');
    });
    
    grades.sort((a, b) => {
      const numA = parseInt(a.match(/\d+/)?.[0] || '0');
      const numB = parseInt(b.match(/\d+/)?.[0] || '0');
      return numA - numB;
    });
    
    grades.forEach(grade => {
      const gradePath = path.join(dataDir, grade);
      const subjects = fs.readdirSync(gradePath).filter(item => {
        return fs.statSync(path.join(gradePath, item)).isDirectory();
      });
      
      subjects.sort().forEach(subject => {
        folders.push(`${grade}/${subject}`);
      });
    });
  } catch (e) {
    console.error('Error reading folders:', e.message);
  }
  
  return folders;
}

/**
 * Parse folder permissions string
 */
function parseFolderPermissions(thumucquanly) {
  if (!thumucquanly || thumucquanly === '*') return null; // null = all access
  return thumucquanly.split(/[,;]/).map(f => f.trim()).filter(f => f);
}

// ===== STATISTICS =====

/**
 * Get system statistics
 */
function getStatistics() {
  const { teachers, schools } = getTeachers();
  const { students, classes } = getStudents();
  
  return {
    teachers: {
      total: teachers.length,
      schools: schools.length,
      admins: teachers.filter(t => t.isAdmin).length
    },
    students: {
      total: students.length,
      classes: classes.length
    },
    folders: getAvailableFolders().length,
    lastUpdated: new Date().toISOString()
  };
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
  
  // Schools list
  getSchoolsList: () => schoolsList,
  
  // Cache management
  invalidateCache: () => {
    teachersCache = null;
    studentsCache = null;
    teachersCacheTime = 0;
    studentsCacheTime = 0;
    teachersByEmail.clear();
    teachersBySchool.clear();
    studentsByClass.clear();
    studentsBySchool.clear();
    schoolsList = [];
  }
};
