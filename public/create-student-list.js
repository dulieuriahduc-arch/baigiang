const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');

// Dữ liệu mẫu học sinh
const students = [
  ['Lớp', 'Tên', 'Mật khẩu'], // Header
  ['6A1', 'Nguyễn Văn A', '123'],
  ['6A1', 'Trần Thị B', '123'],
  ['6A1', 'Lê Văn C', '123'],
  ['6A2', 'Phạm Thị D', '123'],
  ['6A2', 'Hoàng Văn E', '123'],
  ['6A2', 'Vũ Thị F', '123'],
  ['7A1', 'Đỗ Văn G', '123'],
  ['7A1', 'Bùi Thị H', '123'],
  ['7A1', 'Đinh Văn I', '123'],
  ['7A2', 'Lý Thị K', '123'],
  ['7A2', 'Mai Văn L', '123'],
  ['7A2', 'Phan Thị M', '123'],
  ['8A1', 'Dương Văn N', '123'],
  ['8A1', 'Võ Thị O', '123'],
  ['8A1', 'Lâm Văn P', '123'],
  ['8A2', 'Trương Thị Q', '123'],
  ['8A2', 'Hồ Văn R', '123'],
  ['8A2', 'Tô Thị S', '123'],
];

// Tạo workbook và worksheet
const workbook = XLSX.utils.book_new();
const worksheet = XLSX.utils.aoa_to_sheet(students);

// Đặt độ rộng cột
worksheet['!cols'] = [
  { wch: 10 },  // Cột Lớp
  { wch: 25 },  // Cột Tên
  { wch: 15 }   // Cột Mật khẩu
];

// Thêm worksheet vào workbook
XLSX.utils.book_append_sheet(workbook, worksheet, 'danhsachhocsinh');

// Tạo thư mục data nếu chưa có
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir);
}

// Lưu file
const outputPath = path.join(dataDir, 'danhsachhocsinh.xlsx');
XLSX.writeFile(workbook, outputPath);

console.log('✅ Đã tạo file:', outputPath);
console.log('📊 Tổng số học sinh mẫu:', students.length - 1); // Trừ header
