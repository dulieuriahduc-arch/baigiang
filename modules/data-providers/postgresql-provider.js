/**
 * PostgreSQL Provider Template
 * Triển khai cho quy mô lớn (1000+ trường)
 * 
 * Cài đặt: npm install pg
 * 
 * Biến môi trường cần thiết:
 * - POSTGRES_HOST
 * - POSTGRES_PORT
 * - POSTGRES_USER
 * - POSTGRES_PASSWORD
 * - POSTGRES_DATABASE
 */

const path = require('path');

// Check pg package
let Pool;
try {
  Pool = require('pg').Pool;
} catch (e) {
  console.warn('[PostgreSQL Provider] pg package not installed. Run: npm install pg');
}

// Connection pool
let pool = null;

function getPool() {
  if (!Pool) {
    throw new Error('PostgreSQL driver not installed. Run: npm install pg');
  }
  
  if (!pool) {
    pool = new Pool({
      host: process.env.POSTGRES_HOST || 'localhost',
      port: parseInt(process.env.POSTGRES_PORT || '5432'),
      user: process.env.POSTGRES_USER || 'postgres',
      password: process.env.POSTGRES_PASSWORD || '',
      database: process.env.POSTGRES_DATABASE || 'baigiang',
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000
    });
    
    // Test connection
    pool.query('SELECT NOW()').catch(err => {
      console.error('[PostgreSQL] Connection error:', err.message);
    });
  }
  
  return pool;
}

// Helper: Parse admin role
function parseAdminRoleValue(quyenAdmin) {
  const val = String(quyenAdmin || '').trim().toLowerCase();
  
  // Super admin
  if (val === 'super' || val === 'superadmin' || val === 'super admin' || val === 'toàn hệ thống' || val === 'tất cả') {
    return { role: 'super', schools: [] };
  }
  
  // Multi-school admin
  if (val.includes(',') || val.includes(';') || val.includes('|')) {
    const schools = val.split(/[,;|]/).map(s => s.trim()).filter(Boolean);
    if (schools.length > 1) {
      return { role: 'multi', schools };
    } else if (schools.length === 1) {
      return { role: 'single', schools };
    }
  }
  
  // Single school admin
  if (val && val !== 'none' && val !== 'no' && val !== 'không') {
    return { role: 'single', schools: [val] };
  }
  
  return { role: 'none', schools: [] };
}

// ===========================================
// TEACHER CRUD
// ===========================================

async function getAllTeachers() {
  const result = await getPool().query(`
    SELECT 
      t.id, s.name as school, s.address, t.fullname, t.email, t.password,
      t.subject, t.notes, t.folder_permissions, t.admin_role_value
    FROM teachers t
    LEFT JOIN schools s ON t.school_id = s.id
    ORDER BY s.name, t.fullname
  `);
  
  return result.rows.map(row => ({
    id: row.id,
    school: row.school || '',
    address: row.address || '',
    fullname: row.fullname || '',
    email: row.email || '',
    password: row.password || '',
    subject: row.subject || '',
    notes: row.notes || '',
    folderPermissions: row.folder_permissions || '',
    adminRoleValue: row.admin_role_value || '',
    ...parseAdminRoleValue(row.admin_role_value)
  }));
}

async function getTeachersCount(filters = {}) {
  let query = `
    SELECT COUNT(*) as count
    FROM teachers t
    LEFT JOIN schools s ON t.school_id = s.id
    WHERE 1=1
  `;
  const params = [];
  
  if (filters.school) {
    params.push(filters.school);
    query += ` AND s.name = $${params.length}`;
  }
  
  if (filters.search) {
    params.push(`%${filters.search}%`);
    query += ` AND (t.fullname ILIKE $${params.length} OR t.email ILIKE $${params.length})`;
  }
  
  const result = await getPool().query(query, params);
  return parseInt(result.rows[0].count);
}

async function getTeachersPaginated(page = 1, limit = 50, filters = {}) {
  const offset = (page - 1) * limit;
  
  let query = `
    SELECT 
      t.id, s.name as school, s.address, t.fullname, t.email, t.password,
      t.subject, t.notes, t.folder_permissions, t.admin_role_value
    FROM teachers t
    LEFT JOIN schools s ON t.school_id = s.id
    WHERE 1=1
  `;
  const params = [];
  
  if (filters.school) {
    params.push(filters.school);
    query += ` AND s.name = $${params.length}`;
  }
  
  if (filters.search) {
    params.push(`%${filters.search}%`);
    query += ` AND (t.fullname ILIKE $${params.length} OR t.email ILIKE $${params.length})`;
  }
  
  params.push(limit, offset);
  query += ` ORDER BY s.name, t.fullname LIMIT $${params.length - 1} OFFSET $${params.length}`;
  
  const result = await getPool().query(query, params);
  
  return result.rows.map(row => ({
    id: row.id,
    school: row.school || '',
    address: row.address || '',
    fullname: row.fullname || '',
    email: row.email || '',
    password: row.password || '',
    subject: row.subject || '',
    notes: row.notes || '',
    folderPermissions: row.folder_permissions || '',
    adminRoleValue: row.admin_role_value || '',
    ...parseAdminRoleValue(row.admin_role_value)
  }));
}

async function getTeacherByEmail(email, school = null) {
  let query = `
    SELECT 
      t.id, s.name as school, s.address, t.fullname, t.email, t.password,
      t.subject, t.notes, t.folder_permissions, t.admin_role_value
    FROM teachers t
    LEFT JOIN schools s ON t.school_id = s.id
    WHERE LOWER(t.email) = LOWER($1)
  `;
  const params = [email];
  
  if (school) {
    params.push(school);
    query += ` AND s.name = $${params.length}`;
  }
  
  query += ' LIMIT 1';
  
  const result = await getPool().query(query, params);
  
  if (result.rows.length === 0) return null;
  
  const row = result.rows[0];
  return {
    id: row.id,
    school: row.school || '',
    address: row.address || '',
    fullname: row.fullname || '',
    email: row.email || '',
    password: row.password || '',
    subject: row.subject || '',
    notes: row.notes || '',
    folderPermissions: row.folder_permissions || '',
    adminRoleValue: row.admin_role_value || '',
    ...parseAdminRoleValue(row.admin_role_value)
  };
}

async function getTeachersBySchool(school) {
  const result = await getPool().query(`
    SELECT 
      t.id, s.name as school, s.address, t.fullname, t.email, t.password,
      t.subject, t.notes, t.folder_permissions, t.admin_role_value
    FROM teachers t
    LEFT JOIN schools s ON t.school_id = s.id
    WHERE s.name = $1
    ORDER BY t.fullname
  `, [school]);
  
  return result.rows.map(row => ({
    id: row.id,
    school: row.school || '',
    address: row.address || '',
    fullname: row.fullname || '',
    email: row.email || '',
    password: row.password || '',
    subject: row.subject || '',
    notes: row.notes || '',
    folderPermissions: row.folder_permissions || '',
    adminRoleValue: row.admin_role_value || '',
    ...parseAdminRoleValue(row.admin_role_value)
  }));
}

async function addTeacher(teacherData) {
  const client = await getPool().connect();
  
  try {
    await client.query('BEGIN');
    
    // Get or create school
    let schoolId = null;
    if (teacherData.school) {
      let schoolResult = await client.query('SELECT id FROM schools WHERE name = $1', [teacherData.school]);
      
      if (schoolResult.rows.length === 0) {
        schoolResult = await client.query(
          'INSERT INTO schools (name, address) VALUES ($1, $2) RETURNING id',
          [teacherData.school, teacherData.address || '']
        );
      }
      
      schoolId = schoolResult.rows[0].id;
    }
    
    // Insert teacher
    await client.query(`
      INSERT INTO teachers (school_id, email, password, fullname, subject, notes, folder_permissions, admin_role_value)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `, [
      schoolId,
      teacherData.email?.toLowerCase(),
      teacherData.password || '',
      teacherData.fullname || '',
      teacherData.subject || '',
      teacherData.notes || '',
      teacherData.folderPermissions || '',
      teacherData.adminRoleValue || ''
    ]);
    
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[PostgreSQL] addTeacher error:', err);
    return false;
  } finally {
    client.release();
  }
}

async function updateTeacher(email, school, updates) {
  const client = await getPool().connect();
  
  try {
    await client.query('BEGIN');
    
    // Find teacher
    const findResult = await client.query(`
      SELECT t.id, t.school_id FROM teachers t
      LEFT JOIN schools s ON t.school_id = s.id
      WHERE LOWER(t.email) = LOWER($1) AND s.name = $2
    `, [email, school]);
    
    if (findResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return false;
    }
    
    const teacherId = findResult.rows[0].id;
    let schoolId = findResult.rows[0].school_id;
    
    // Handle school change
    if (updates.school && updates.school !== school) {
      let schoolResult = await client.query('SELECT id FROM schools WHERE name = $1', [updates.school]);
      
      if (schoolResult.rows.length === 0) {
        schoolResult = await client.query(
          'INSERT INTO schools (name, address) VALUES ($1, $2) RETURNING id',
          [updates.school, updates.address || '']
        );
      }
      
      schoolId = schoolResult.rows[0].id;
    }
    
    // Build update query
    const setClauses = [];
    const params = [];
    
    if (updates.school !== undefined) {
      params.push(schoolId);
      setClauses.push(`school_id = $${params.length}`);
    }
    if (updates.email !== undefined) {
      params.push(updates.email.toLowerCase());
      setClauses.push(`email = $${params.length}`);
    }
    if (updates.password !== undefined) {
      params.push(updates.password);
      setClauses.push(`password = $${params.length}`);
    }
    if (updates.fullname !== undefined) {
      params.push(updates.fullname);
      setClauses.push(`fullname = $${params.length}`);
    }
    if (updates.subject !== undefined) {
      params.push(updates.subject);
      setClauses.push(`subject = $${params.length}`);
    }
    if (updates.notes !== undefined) {
      params.push(updates.notes);
      setClauses.push(`notes = $${params.length}`);
    }
    if (updates.folderPermissions !== undefined) {
      params.push(updates.folderPermissions);
      setClauses.push(`folder_permissions = $${params.length}`);
    }
    if (updates.adminRoleValue !== undefined) {
      params.push(updates.adminRoleValue);
      setClauses.push(`admin_role_value = $${params.length}`);
    }
    
    params.push(new Date().toISOString());
    setClauses.push(`updated_at = $${params.length}`);
    
    if (setClauses.length > 0) {
      params.push(teacherId);
      await client.query(
        `UPDATE teachers SET ${setClauses.join(', ')} WHERE id = $${params.length}`,
        params
      );
    }
    
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[PostgreSQL] updateTeacher error:', err);
    return false;
  } finally {
    client.release();
  }
}

async function deleteTeacher(email, school) {
  const result = await getPool().query(`
    DELETE FROM teachers t
    USING schools s
    WHERE t.school_id = s.id AND LOWER(t.email) = LOWER($1) AND s.name = $2
  `, [email, school]);
  
  return result.rowCount > 0;
}

// ===========================================
// STUDENT CRUD
// ===========================================

async function getAllStudents() {
  const result = await getPool().query(`
    SELECT 
      st.id, st.class_name, st.fullname, st.password, st.birthday,
      st.gender, st.address, s.name as school
    FROM students st
    LEFT JOIN schools s ON st.school_id = s.id
    ORDER BY s.name, st.class_name, st.fullname
  `);
  
  return result.rows.map(row => ({
    id: row.id,
    className: row.class_name || '',
    fullname: row.fullname || '',
    password: row.password || '',
    birthday: row.birthday || '',
    gender: row.gender || '',
    address: row.address || '',
    school: row.school || ''
  }));
}

async function getStudentsCount(filters = {}) {
  let query = `
    SELECT COUNT(*) as count
    FROM students st
    LEFT JOIN schools s ON st.school_id = s.id
    WHERE 1=1
  `;
  const params = [];
  
  if (filters.school) {
    params.push(filters.school);
    query += ` AND s.name = $${params.length}`;
  }
  
  if (filters.className) {
    params.push(filters.className);
    query += ` AND st.class_name = $${params.length}`;
  }
  
  if (filters.search) {
    params.push(`%${filters.search}%`);
    query += ` AND st.fullname ILIKE $${params.length}`;
  }
  
  const result = await getPool().query(query, params);
  return parseInt(result.rows[0].count);
}

async function getStudentsPaginated(page = 1, limit = 50, filters = {}) {
  const offset = (page - 1) * limit;
  
  let query = `
    SELECT 
      st.id, st.class_name, st.fullname, st.password, st.birthday,
      st.gender, st.address, s.name as school
    FROM students st
    LEFT JOIN schools s ON st.school_id = s.id
    WHERE 1=1
  `;
  const params = [];
  
  if (filters.school) {
    params.push(filters.school);
    query += ` AND s.name = $${params.length}`;
  }
  
  if (filters.className) {
    params.push(filters.className);
    query += ` AND st.class_name = $${params.length}`;
  }
  
  if (filters.search) {
    params.push(`%${filters.search}%`);
    query += ` AND st.fullname ILIKE $${params.length}`;
  }
  
  params.push(limit, offset);
  query += ` ORDER BY s.name, st.class_name, st.fullname LIMIT $${params.length - 1} OFFSET $${params.length}`;
  
  const result = await getPool().query(query, params);
  
  return result.rows.map(row => ({
    id: row.id,
    className: row.class_name || '',
    fullname: row.fullname || '',
    password: row.password || '',
    birthday: row.birthday || '',
    gender: row.gender || '',
    address: row.address || '',
    school: row.school || ''
  }));
}

async function getStudentsBySchool(school) {
  const result = await getPool().query(`
    SELECT 
      st.id, st.class_name, st.fullname, st.password, st.birthday,
      st.gender, st.address, s.name as school
    FROM students st
    LEFT JOIN schools s ON st.school_id = s.id
    WHERE s.name = $1
    ORDER BY st.class_name, st.fullname
  `, [school]);
  
  return result.rows.map(row => ({
    id: row.id,
    className: row.class_name || '',
    fullname: row.fullname || '',
    password: row.password || '',
    birthday: row.birthday || '',
    gender: row.gender || '',
    address: row.address || '',
    school: row.school || ''
  }));
}

async function addStudent(studentData) {
  const client = await getPool().connect();
  
  try {
    await client.query('BEGIN');
    
    // Get or create school
    let schoolId = null;
    if (studentData.school) {
      let schoolResult = await client.query('SELECT id FROM schools WHERE name = $1', [studentData.school]);
      
      if (schoolResult.rows.length === 0) {
        schoolResult = await client.query('INSERT INTO schools (name) VALUES ($1) RETURNING id', [studentData.school]);
      }
      
      schoolId = schoolResult.rows[0].id;
    }
    
    // Insert student
    await client.query(`
      INSERT INTO students (school_id, class_name, fullname, password, birthday, gender, address)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `, [
      schoolId,
      studentData.className || '',
      studentData.fullname || '',
      studentData.password || '',
      studentData.birthday || '',
      studentData.gender || '',
      studentData.address || ''
    ]);
    
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[PostgreSQL] addStudent error:', err);
    return false;
  } finally {
    client.release();
  }
}

async function updateStudent(id, updates) {
  const setClauses = [];
  const params = [];
  
  if (updates.className !== undefined) {
    params.push(updates.className);
    setClauses.push(`class_name = $${params.length}`);
  }
  if (updates.fullname !== undefined) {
    params.push(updates.fullname);
    setClauses.push(`fullname = $${params.length}`);
  }
  if (updates.password !== undefined) {
    params.push(updates.password);
    setClauses.push(`password = $${params.length}`);
  }
  if (updates.birthday !== undefined) {
    params.push(updates.birthday);
    setClauses.push(`birthday = $${params.length}`);
  }
  if (updates.gender !== undefined) {
    params.push(updates.gender);
    setClauses.push(`gender = $${params.length}`);
  }
  if (updates.address !== undefined) {
    params.push(updates.address);
    setClauses.push(`address = $${params.length}`);
  }
  
  if (setClauses.length === 0) return false;
  
  params.push(id);
  const result = await getPool().query(
    `UPDATE students SET ${setClauses.join(', ')} WHERE id = $${params.length}`,
    params
  );
  
  return result.rowCount > 0;
}

async function deleteStudent(id) {
  const result = await getPool().query('DELETE FROM students WHERE id = $1', [id]);
  return result.rowCount > 0;
}

// ===========================================
// SCHOOL/CLASS OPERATIONS
// ===========================================

async function getSchools() {
  const result = await getPool().query(`
    SELECT DISTINCT name FROM schools ORDER BY name
  `);
  return result.rows.map(r => r.name);
}

async function getClasses(school = null) {
  let query = `
    SELECT DISTINCT st.class_name
    FROM students st
    LEFT JOIN schools s ON st.school_id = s.id
  `;
  const params = [];
  
  if (school) {
    params.push(school);
    query += ` WHERE s.name = $${params.length}`;
  }
  
  query += ' ORDER BY st.class_name';
  
  const result = await getPool().query(query, params);
  return result.rows.map(r => r.class_name).filter(Boolean);
}

// ===========================================
// ADMIN HELPERS
// ===========================================

async function getTeachersForAdmin(adminRole, adminSchools = [], page = 1, limit = 50, filters = {}) {
  if (adminRole === 'super') {
    return getTeachersPaginated(page, limit, filters);
  }
  
  if (adminRole === 'none' || !adminSchools || adminSchools.length === 0) {
    return [];
  }
  
  // Filter by allowed schools
  const mergedFilters = { ...filters };
  if (filters.school) {
    // Check if requested school is in allowed list
    if (!adminSchools.includes(filters.school)) {
      return [];
    }
  }
  
  // For multi/single admin, we need to filter by their schools
  const offset = (page - 1) * limit;
  const placeholders = adminSchools.map((_, i) => `$${i + 1}`).join(', ');
  
  let query = `
    SELECT 
      t.id, s.name as school, s.address, t.fullname, t.email, t.password,
      t.subject, t.notes, t.folder_permissions, t.admin_role_value
    FROM teachers t
    LEFT JOIN schools s ON t.school_id = s.id
    WHERE s.name IN (${placeholders})
  `;
  const params = [...adminSchools];
  
  if (filters.school) {
    params.push(filters.school);
    query += ` AND s.name = $${params.length}`;
  }
  
  if (filters.search) {
    params.push(`%${filters.search}%`);
    query += ` AND (t.fullname ILIKE $${params.length} OR t.email ILIKE $${params.length})`;
  }
  
  params.push(limit, offset);
  query += ` ORDER BY s.name, t.fullname LIMIT $${params.length - 1} OFFSET $${params.length}`;
  
  const result = await getPool().query(query, params);
  
  return result.rows.map(row => ({
    id: row.id,
    school: row.school || '',
    address: row.address || '',
    fullname: row.fullname || '',
    email: row.email || '',
    password: row.password || '',
    subject: row.subject || '',
    notes: row.notes || '',
    folderPermissions: row.folder_permissions || '',
    adminRoleValue: row.admin_role_value || '',
    ...parseAdminRoleValue(row.admin_role_value)
  }));
}

async function getStudentsForAdmin(adminRole, adminSchools = [], page = 1, limit = 50, filters = {}) {
  if (adminRole === 'super') {
    return getStudentsPaginated(page, limit, filters);
  }
  
  if (adminRole === 'none' || !adminSchools || adminSchools.length === 0) {
    return [];
  }
  
  // For multi/single admin, filter by their schools
  const offset = (page - 1) * limit;
  const placeholders = adminSchools.map((_, i) => `$${i + 1}`).join(', ');
  
  let query = `
    SELECT 
      st.id, st.class_name, st.fullname, st.password, st.birthday,
      st.gender, st.address, s.name as school
    FROM students st
    LEFT JOIN schools s ON st.school_id = s.id
    WHERE s.name IN (${placeholders})
  `;
  const params = [...adminSchools];
  
  if (filters.className) {
    params.push(filters.className);
    query += ` AND st.class_name = $${params.length}`;
  }
  
  if (filters.search) {
    params.push(`%${filters.search}%`);
    query += ` AND st.fullname ILIKE $${params.length}`;
  }
  
  params.push(limit, offset);
  query += ` ORDER BY s.name, st.class_name, st.fullname LIMIT $${params.length - 1} OFFSET $${params.length}`;
  
  const result = await getPool().query(query, params);
  
  return result.rows.map(row => ({
    id: row.id,
    className: row.class_name || '',
    fullname: row.fullname || '',
    password: row.password || '',
    birthday: row.birthday || '',
    gender: row.gender || '',
    address: row.address || '',
    school: row.school || ''
  }));
}

// ===========================================
// UTILITY
// ===========================================

function canAdminManageSchool(adminRole, adminSchools, targetSchool) {
  if (adminRole === 'super') return true;
  if (adminRole === 'none') return false;
  if (!targetSchool) return false;
  return adminSchools.includes(targetSchool);
}

async function invalidateCache() {
  // No-op for PostgreSQL (no cache)
  return true;
}

async function closeConnection() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

// Export
module.exports = {
  // Teacher
  getAllTeachers,
  getTeachersCount,
  getTeachersPaginated,
  getTeacherByEmail,
  getTeachersBySchool,
  addTeacher,
  updateTeacher,
  deleteTeacher,
  
  // Student
  getAllStudents,
  getStudentsCount,
  getStudentsPaginated,
  getStudentsBySchool,
  addStudent,
  updateStudent,
  deleteStudent,
  
  // School/Class
  getSchools,
  getClasses,
  
  // Admin helpers
  getTeachersForAdmin,
  getStudentsForAdmin,
  canAdminManageSchool,
  parseAdminRole: parseAdminRoleValue,
  
  // Utility
  invalidateCache,
  closeConnection
};
