// ===== GLOBAL STATE =====
let lessonPath = '';
let originalContent = '';
let isModified = false;

// ===== INITIALIZATION =====
document.addEventListener('DOMContentLoaded', () => {
  const urlParams = new URLSearchParams(window.location.search);
  lessonPath = urlParams.get('path');

  if (!lessonPath) {
    showNotification('error', 'Không tìm thấy đường dẫn bài giảng!');
    setTimeout(() => window.location.href = '/lessons.html', 2000);
    return;
  }

  loadLesson();

  const editor = document.getElementById('codeEditor');
  editor.addEventListener('input', handleEditorChange);
  editor.addEventListener('keydown', handleKeyDown);
  editor.addEventListener('scroll', syncLineNumbers);
  editor.addEventListener('click', updateCursorPosition);
  editor.addEventListener('keyup', updateCursorPosition);

  window.addEventListener('beforeunload', (e) => {
    if (isModified) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      if (isModified) saveLesson();
    }
    if (e.key === 'Escape') cancelEdit();
  });
});

// ===== LOAD LESSON =====
async function loadLesson() {
  showLoading(true);
  try {
    const response = await fetch(`/api/lesson/read?path=${encodeURIComponent(lessonPath)}`);
    const contentType = response.headers.get('content-type');
    if (!contentType || !contentType.includes('application/json')) {
      throw new Error('Server trả về response không đúng định dạng. Status: ' + response.status);
    }
    
    const data = await response.json();

    if (data.success) {
      originalContent = data.content;
      document.getElementById('codeEditor').value = data.content;
      
      const fileName = lessonPath.split('/').pop();
      document.getElementById('fileName').textContent = fileName;
      document.getElementById('filePath').textContent = lessonPath;
      
      updateLineNumbers();
      updateStats();
      updateCursorPosition();

      showNotification('success', 'Đã tải bài giảng thành công!');
    } else {
      showNotification('error', data.message || 'Không thể tải bài giảng');
      setTimeout(() => window.location.href = '/lessons.html', 3000);
    }
  } catch (error) {
    console.error('Lỗi tải bài giảng:', error);
    showNotification('error', 'Lỗi: ' + error.message);
    setTimeout(() => window.location.href = '/lessons.html', 3000);
  } finally {
    showLoading(false);
  }
}

// ===== SAVE LESSON =====
async function saveLesson() {
  const content = document.getElementById('codeEditor').value;

  showLoading(true);
  document.getElementById('saveStatus').innerHTML = '💾 Đang lưu...';

  try {
    const response = await fetch('/api/lesson/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: lessonPath, content: content })
    });

    const data = await response.json();

    if (data.success) {
      originalContent = content;
      isModified = false;
      updateModifiedIndicator();
      document.getElementById('saveBtn').disabled = true;
      document.getElementById('saveStatus').innerHTML = '✓ Đã lưu';
      showNotification('success', '💾 Đã lưu bài giảng thành công!');
    } else {
      showNotification('error', data.message || 'Không thể lưu bài giảng');
      document.getElementById('saveStatus').innerHTML = '✗ Lưu thất bại';
    }
  } catch (error) {
    console.error('Lỗi lưu bài giảng:', error);
    showNotification('error', 'Lỗi kết nối đến server');
    document.getElementById('saveStatus').innerHTML = '✗ Lưu thất bại';
  } finally {
    showLoading(false);
  }
}

// ===== CANCEL EDIT =====
function cancelEdit() {
  if (isModified) {
    if (confirm('Bạn có thay đổi chưa lưu. Bạn có chắc muốn thoát?')) {
      window.location.href = '/lessons.html';
    }
  } else {
    window.location.href = '/lessons.html';
  }
}

// ===== EDITOR CHANGE HANDLER =====
function handleEditorChange() {
  const currentContent = document.getElementById('codeEditor').value;
  isModified = currentContent !== originalContent;
  
  updateModifiedIndicator();
  updateLineNumbers();
  updateStats();
  
  document.getElementById('saveBtn').disabled = !isModified;
  document.getElementById('saveStatus').innerHTML = isModified ? '● Chưa lưu' : '✓ Đã lưu';
}

// ===== UPDATE MODIFIED INDICATOR =====
function updateModifiedIndicator() {
  const indicator = document.getElementById('modifiedIndicator');
  if (isModified) {
    indicator.classList.add('show');
  } else {
    indicator.classList.remove('show');
  }
}

// ===== UPDATE LINE NUMBERS =====
function updateLineNumbers() {
  const editor = document.getElementById('codeEditor');
  const lines = editor.value.split('\n').length;
  const lineNumbersDiv = document.getElementById('lineNumbers');
  
  let lineNumbersHTML = '';
  for (let i = 1; i <= lines; i++) {
    lineNumbersHTML += i + '\n';
  }
  
  lineNumbersDiv.textContent = lineNumbersHTML;
}

// ===== SYNC LINE NUMBERS SCROLL =====
function syncLineNumbers() {
  const editor = document.getElementById('codeEditor');
  const lineNumbers = document.getElementById('lineNumbers');
  lineNumbers.scrollTop = editor.scrollTop;
}

// ===== UPDATE STATS =====
function updateStats() {
  const content = document.getElementById('codeEditor').value;
  document.getElementById('charCount').textContent = content.length;
}

// ===== UPDATE CURSOR POSITION =====
function updateCursorPosition() {
  const editor = document.getElementById('codeEditor');
  const cursorPos = editor.selectionStart;
  const textBeforeCursor = editor.value.substring(0, cursorPos);
  const lines = textBeforeCursor.split('\n');
  const currentLine = lines.length;
  const currentCol = lines[lines.length - 1].length + 1;
  
  document.getElementById('currentLine').textContent = currentLine;
  document.getElementById('currentCol').textContent = currentCol;
}

// ===== HANDLE TAB KEY =====
function handleKeyDown(e) {
  if (e.key === 'Tab') {
    e.preventDefault();
    const editor = document.getElementById('codeEditor');
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const value = editor.value;
    
    editor.value = value.substring(0, start) + '  ' + value.substring(end);
    editor.selectionStart = editor.selectionEnd = start + 2;
    
    handleEditorChange();
  }
}

// ===== SHOW/HIDE LOADING =====
function showLoading(show) {
  const overlay = document.getElementById('loadingOverlay');
  if (show) {
    overlay.classList.add('show');
  } else {
    overlay.classList.remove('show');
  }
}

// ===== INSERT TEMPLATE =====
function insertTemplate() {
  const select = document.getElementById('templateSelect');
  const templateType = select.value;
  
  if (!templateType) {
    showNotification('error', 'Vui lòng chọn loại câu hỏi!');
    return;
  }
  
  const templates = {
    'true-false': `  {
    text: "Câu hỏi đúng/sai ở đây?",
    type: "true-false",
    correctAnswer: true,
    answer: null
  }`,
    'choice': `  {
    text: "Câu hỏi trắc nghiệm ở đây?",
    type: "choice",
    options: [
      "Đáp án A",
      "Đáp án B",
      "Đáp án C",
      "Đáp án D"
    ],
    correctAnswer: 0,
    answer: null
  }`,
    'text': `  {
    text: "Câu hỏi văn bản ở đây?",
    type: "text",
    correctAnswer: "Đáp án đúng",
    answer: ""
  }`,
    'slide': `  {
    text: "Tiêu đề slide",
    type: "content"
  }`
  };
  
  const template = templates[templateType];
  const editor = document.getElementById('codeEditor');
  const start = editor.selectionStart;
  const end = editor.selectionEnd;
  const value = editor.value;
  
  // Chèn template vào vị trí con trỏ
  const newValue = value.substring(0, start) + template + value.substring(end);
  editor.value = newValue;
  
  // Đặt con trỏ sau template vừa chèn
  const newCursorPos = start + template.length;
  editor.selectionStart = editor.selectionEnd = newCursorPos;
  
  // Focus vào editor
  editor.focus();
  
  // Cập nhật UI
  handleEditorChange();
  
  // Reset select
  select.value = '';
  
  showNotification('success', `✓ Đã chèn mẫu ${select.options[select.selectedIndex].text}`);
}

// ===== SHOW NOTIFICATION =====
function showNotification(type, message) {
  const notification = document.getElementById('notification');
  const icon = document.getElementById('notificationIcon');
  const text = document.getElementById('notificationText');
  
  notification.className = `notification ${type}`;
  icon.textContent = type === 'success' ? '✓' : '✗';
  text.textContent = message;
  
  notification.classList.add('show');
  
  setTimeout(() => {
    notification.classList.remove('show');
  }, 3000);
}
