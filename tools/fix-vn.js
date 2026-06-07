const fs = require('fs');
const path = 'e:\\baigiang\\public\\visual-editor.js';
let c = fs.readFileSync(path, 'utf8');

// Fix Vietnamese text
c = c.replace(/dầy dủ/g, 'đầy đủ');
c = c.replace(/làm đáp án tạo khuyếtừ/g, 'Tạo ô khuyết');
c = c.replace(/Làm đáp án tạo khuyếtừ/g, 'Tạo ô khuyết');
c = c.replace(/Xóa đáp án tạo khuyếtừ/g, 'Xóa ô khuyết');
c = c.replace(/thủ dô/g, 'thủ đô');
c = c.replace(/chuỗi đáp án lưu/g, 'Chuỗi đáp án');
c = c.replace(/Bản xem khuyết/g, 'Xem trước');

fs.writeFileSync(path, c, 'utf8');
console.log('Fixed Vietnamese text');
