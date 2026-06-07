const fs = require('fs');
const path = require('path');

// Rename mojibake file to a safe ASCII name and update lesson file
const assetsDir = 'e:/baigiang/data/Khối 1/Công nghệ/test';
const lessonPath = 'e:/baigiang/data/Khối 1/Công nghệ/test.js';

// Find the problematic file
const files = fs.readdirSync(assetsDir).filter(f => f.includes('asset_1768911206207'));
console.log('Found files:', files);

if (files.length > 0) {
  const oldName = files[0];
  // Create a safe new name (keep prefix, replace Vietnamese with safe name)
  const match = oldName.match(/^(asset_\d+_[a-f0-9]+_)/);
  if (match) {
    const prefix = match[1];
    const ext = path.extname(oldName);
    const newName = prefix + 'video' + ext;
    
    const oldPath = path.join(assetsDir, oldName);
    const newPath = path.join(assetsDir, newName);
    
    console.log('\\nRenaming:');
    console.log('  Old:', oldName);
    console.log('  New:', newName);
    
    // Rename file
    if (!fs.existsSync(newPath)) {
      fs.renameSync(oldPath, newPath);
      console.log('  ✅ File renamed!');
    } else {
      console.log('  ⚠️ New file already exists, skipping rename');
    }
    
    // Update lesson file
    let content = fs.readFileSync(lessonPath, 'utf8');
    if (content.includes(oldName)) {
      content = content.split(oldName).join(newName);
      fs.writeFileSync(lessonPath, content, 'utf8');
      console.log('  ✅ Lesson file updated!');
    } else {
      console.log('  ⚠️ Old name not found in lesson file');
    }
  }
}

console.log('\\n✅ Done!');

