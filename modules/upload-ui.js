// upload-ui.js
// Tách logic bố trí và responsive cho giao diện nộp bài (upload)

function layoutUploadUI(slideNumber) {
  const wrap = document.querySelector(`.qa-media-op[data-slide='${slideNumber}']`);
  if (!wrap) return;
  // Responsive: nếu đủ rộng thì dùng 2 cột, hẹp thì dọc
  function updateLayout() {
    if (window.innerWidth >= 768) {
      wrap.classList.add('is-two-col');
    } else {
      wrap.classList.remove('is-two-col');
    }
    // Nếu nội dung bên phải vượt quá chiều cao, cho phép cuộn
    const right = wrap.querySelector('.qa-right');
    if (right) {
      right.style.overflowY = (window.innerWidth < 768) ? 'auto' : 'visible';
      right.style.maxHeight = (window.innerWidth < 768) ? '50vh' : '';
    }
  }
  updateLayout();
  window.addEventListener('resize', updateLayout);
}

// Tự động áp dụng cho các slide upload khi render
window.layoutUploadUI = layoutUploadUI;
