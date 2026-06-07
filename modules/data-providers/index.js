/**
 * Data Provider Factory
 * Abstraction layer cho phép chuyển đổi giữa Excel và Database
 * 
 * Cách sử dụng:
 * 1. Đổi DATA_PROVIDER trong file này sang 'sqlite' hoặc 'postgresql'
 * 2. Cài đặt dependencies cần thiết (npm install better-sqlite3)
 * 3. Chạy migration script nếu cần
 */

// ===== CONFIGURATION =====
// Thay đổi giá trị này để chuyển đổi data provider
const DATA_PROVIDER = process.env.DATA_PROVIDER || 'excel';
// Options: 'excel', 'sqlite', 'postgresql'

// ===== PROVIDER LOADER =====
let provider = null;

function getProvider() {
  if (provider) return provider;
  
  switch (DATA_PROVIDER.toLowerCase()) {
    case 'sqlite':
      provider = require('./sqlite-provider');
      console.log('📦 Data Provider: SQLite');
      break;
      
    case 'postgresql':
    case 'postgres':
      provider = require('./postgresql-provider');
      console.log('📦 Data Provider: PostgreSQL');
      break;
      
    case 'excel':
    default:
      provider = require('./excel-provider');
      console.log('📦 Data Provider: Excel (default)');
      break;
  }
  
  return provider;
}

// ===== INTERFACE EXPORTS =====
// Tất cả các function này sẽ được implement bởi mỗi provider

module.exports = {
  // Configuration
  getProviderName: () => DATA_PROVIDER,
  
  // ===== TEACHERS =====
  getTeachers: (...args) => getProvider().getTeachers(...args),
  getTeachersForAdmin: (...args) => getProvider().getTeachersForAdmin(...args),
  getTeachersBySchool: (...args) => getProvider().getTeachersBySchool(...args),
  findTeacher: (...args) => getProvider().findTeacher(...args),
  findTeacherByEmailAndSchool: (...args) => getProvider().findTeacherByEmailAndSchool(...args),
  addTeacher: (...args) => getProvider().addTeacher(...args),
  updateTeacher: (...args) => getProvider().updateTeacher(...args),
  deleteTeacher: (...args) => getProvider().deleteTeacher(...args),
  
  // ===== STUDENTS =====
  getStudents: (...args) => getProvider().getStudents(...args),
  getStudentsForAdmin: (...args) => getProvider().getStudentsForAdmin(...args),
  getStudentsByClass: (...args) => getProvider().getStudentsByClass(...args),
  getStudentsBySchool: (...args) => getProvider().getStudentsBySchool(...args),
  findStudent: (...args) => getProvider().findStudent(...args),
  addStudent: (...args) => getProvider().addStudent(...args),
  updateStudent: (...args) => getProvider().updateStudent(...args),
  deleteStudent: (...args) => getProvider().deleteStudent(...args),
  bulkAddStudents: (...args) => getProvider().bulkAddStudents(...args),
  
  // ===== ADMIN =====
  getAdminConfig: (...args) => getProvider().getAdminConfig(...args),
  updateAdminConfig: (...args) => getProvider().updateAdminConfig(...args),
  isAdmin: (...args) => getProvider().isAdmin(...args),
  
  // ===== FOLDERS =====
  getAvailableFolders: (...args) => getProvider().getAvailableFolders(...args),
  parseFolderPermissions: (...args) => getProvider().parseFolderPermissions(...args),
  
  // ===== STATISTICS =====
  getStatistics: (...args) => getProvider().getStatistics(...args),
  
  // ===== ADMIN ROLE HELPERS =====
  parseAdminRole: (...args) => getProvider().parseAdminRole(...args),
  canAdminManageSchool: (...args) => getProvider().canAdminManageSchool(...args),
  getAdminManagedSchools: (...args) => getProvider().getAdminManagedSchools(...args),
  
  // ===== SCHOOLS =====
  getSchoolsList: (...args) => getProvider().getSchoolsList(...args),
  
  // ===== CACHE =====
  invalidateCache: (...args) => getProvider().invalidateCache(...args),
  
  // ===== MIGRATION =====
  // Chỉ dùng khi chuyển đổi provider
  migrateFromExcel: (...args) => {
    if (getProvider().migrateFromExcel) {
      return getProvider().migrateFromExcel(...args);
    }
    console.log('Migration not supported for this provider');
    return { success: false, error: 'Not supported' };
  }
};
