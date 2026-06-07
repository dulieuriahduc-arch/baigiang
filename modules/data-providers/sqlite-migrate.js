/**
 * SQLite Migration Script
 * Chuyển dữ liệu từ Excel sang SQLite
 * 
 * Cách sử dụng:
 * 1. npm install better-sqlite3
 * 2. node modules/data-providers/sqlite-migrate.js
 */

const fs = require('fs');
const path = require('path');

// Check better-sqlite3
try {
  require('better-sqlite3');
} catch (e) {
  console.error('❌ Chưa cài đặt better-sqlite3');
  console.log('💡 Chạy: npm install better-sqlite3');
  process.exit(1);
}

const Database = require('better-sqlite3');
const XLSX = require('xlsx');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'baigiang.db');
const TEACHERS_EXCEL = path.join(DATA_DIR, 'TKGiaoVien.xlsx');
const STUDENTS_EXCEL = path.join(DATA_DIR, 'danhsachhocsinh.xlsx');

console.log('🚀 SQLite Migration Script');
console.log('==========================');
console.log('');

// Backup existing database
if (fs.existsSync(DB_PATH)) {
  const backupPath = DB_PATH + '.backup-' + Date.now();
  fs.copyFileSync(DB_PATH, backupPath);
  console.log('📦 Backed up existing database to:', backupPath);
}

// Create/open database
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
console.log('✅ Database opened:', DB_PATH);

// Create tables
console.log('\n📋 Creating tables...');

db.exec(`
  -- Drop existing tables
  DROP TABLE IF EXISTS students;
  DROP TABLE IF EXISTS teachers;
  DROP TABLE IF EXISTS schools;
  
  -- Schools table
  CREATE TABLE schools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    address TEXT,
    region TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  -- Teachers table
  CREATE TABLE teachers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    school_id INTEGER REFERENCES schools(id),
    email TEXT NOT NULL,
    password TEXT,
    fullname TEXT,
    subject TEXT,
    notes TEXT,
    folder_permissions TEXT,
    admin_role_value TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME,
    UNIQUE(email, school_id)
  );
  
  -- Students table
  CREATE TABLE students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    school_id INTEGER REFERENCES schools(id),
    class_name TEXT NOT NULL,
    fullname TEXT NOT NULL,
    password TEXT,
    birthday TEXT,
    gender TEXT,
    address TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  -- Indexes
  CREATE INDEX idx_teachers_email ON teachers(email);
  CREATE INDEX idx_teachers_school ON teachers(school_id);
  CREATE INDEX idx_students_class ON students(class_name);
  CREATE INDEX idx_students_school ON students(school_id);
`);
console.log('✅ Tables created');

// Migrate teachers
console.log('\n👨‍🏫 Migrating teachers...');

if (fs.existsSync(TEACHERS_EXCEL)) {
  const wb = XLSX.readFile(TEACHERS_EXCEL);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json(ws, { header: 1 });
  
  const insertSchool = db.prepare('INSERT OR IGNORE INTO schools (name, address) VALUES (?, ?)');
  const getSchoolId = db.prepare('SELECT id FROM schools WHERE name = ?');
  const insertTeacher = db.prepare(`
    INSERT INTO teachers (school_id, email, password, fullname, subject, notes, folder_permissions, admin_role_value)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  
  let teacherCount = 0;
  let schoolCount = 0;
  const schoolsAdded = new Set();
  
  const transaction = db.transaction(() => {
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row || !row[3]) continue; // Skip if no email
      
      const truong = String(row[0] || '').trim();
      const diachi = String(row[1] || '').trim();
      const hoten = String(row[2] || '').trim();
      const email = String(row[3] || '').trim().toLowerCase();
      const matkhau = row[4] != null ? String(row[4]).trim() : '';
      const chuyenmon = String(row[5] || '').trim();
      const thongtinkhac = String(row[6] || '').trim();
      const thumucquanly = String(row[7] || '').trim();
      const quyenadmin = String(row[8] || '').trim();
      
      // Add school
      if (truong && !schoolsAdded.has(truong)) {
        insertSchool.run(truong, diachi);
        schoolsAdded.add(truong);
        schoolCount++;
      }
      
      // Get school ID
      const schoolId = truong ? getSchoolId.get(truong)?.id : null;
      
      // Add teacher
      insertTeacher.run(schoolId, email, matkhau, hoten, chuyenmon, thongtinkhac, thumucquanly, quyenadmin);
      teacherCount++;
    }
  });
  
  transaction();
  console.log(`✅ Migrated ${teacherCount} teachers from ${schoolCount} schools`);
} else {
  console.log('⚠️ TKGiaoVien.xlsx not found, skipping teachers');
}

// Migrate students
console.log('\n👨‍🎓 Migrating students...');

if (fs.existsSync(STUDENTS_EXCEL)) {
  const wb = XLSX.readFile(STUDENTS_EXCEL);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json(ws, { header: 1 });
  
  // Find Trường column
  const headers = data[0] || [];
  let truongColIndex = headers.findIndex(h => 
    String(h || '').toLowerCase().includes('trường') || 
    String(h || '').toLowerCase() === 'truong'
  );
  if (truongColIndex < 0) truongColIndex = 6; // Default
  
  const insertSchool = db.prepare('INSERT OR IGNORE INTO schools (name) VALUES (?)');
  const getSchoolId = db.prepare('SELECT id FROM schools WHERE name = ?');
  const insertStudent = db.prepare(`
    INSERT INTO students (school_id, class_name, fullname, password, birthday, gender, address)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  
  let studentCount = 0;
  
  const transaction = db.transaction(() => {
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row || !row[1]) continue; // Skip if no name
      
      const lop = String(row[0] || '').trim();
      const hoten = String(row[1] || '').trim();
      const matkhau = row[2] != null ? String(row[2]).trim() : '';
      const ngaysinh = row[3] || '';
      const gioitinh = String(row[4] || '').trim();
      const diachi = String(row[5] || '').trim();
      const truong = String(row[truongColIndex] || '').trim();
      
      // Add school if exists
      if (truong) {
        insertSchool.run(truong);
      }
      
      // Get school ID
      const schoolId = truong ? getSchoolId.get(truong)?.id : null;
      
      // Add student
      insertStudent.run(schoolId, lop, hoten, matkhau, String(ngaysinh), gioitinh, diachi);
      studentCount++;
    }
  });
  
  transaction();
  console.log(`✅ Migrated ${studentCount} students`);
} else {
  console.log('⚠️ danhsachhocsinh.xlsx not found, skipping students');
}

// Summary
console.log('\n📊 Migration Summary');
console.log('====================');

const stats = {
  schools: db.prepare('SELECT COUNT(*) as count FROM schools').get().count,
  teachers: db.prepare('SELECT COUNT(*) as count FROM teachers').get().count,
  students: db.prepare('SELECT COUNT(*) as count FROM students').get().count
};

console.log(`   Schools:  ${stats.schools}`);
console.log(`   Teachers: ${stats.teachers}`);
console.log(`   Students: ${stats.students}`);
console.log(`   Database: ${DB_PATH}`);
console.log('');

// Close database
db.close();

console.log('✅ Migration completed!');
console.log('');
console.log('📝 Next steps:');
console.log('   1. Đổi DATA_PROVIDER trong modules/data-providers/index.js sang "sqlite"');
console.log('   2. Restart server');
console.log('');
