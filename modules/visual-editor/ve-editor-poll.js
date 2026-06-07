/**
 * Visual Editor - Poll Editors
 * Editor cho loại slide: quantam (Wordcloud), binhchonsao (Rating)
 */
(function() {
  'use strict';

  const escapeHtml = (window.VE_Utils && window.VE_Utils.escapeHtml) || (s => s);

  /**
   * Render editor cho QuanTam (Wordcloud)
   */
  function renderQuanTamEditor(slide) {
    return `
      <div class="form-group hint-group">
        <label class="form-label">Câu hỏi Quan Tâm (Wordcloud)</label>
        <div class="input-hint">
          <strong>📌 Hướng dẫn:</strong> Đây là loại câu hỏi mở để thu thập ý kiến. Học sinh sẽ gõ từ/cụm từ, kết quả hiển thị dạng Wordcloud.
        </div>
        <div class="input-hint" style="margin-top: 8px; background: #fef3c7; border-color: #fbbf24;">
          <strong>💡 Gợi ý:</strong> Phần câu hỏi đã nhập ở trên. Không cần cấu hình thêm cho loại này.
        </div>
      </div>
    `;
  }

  /**
   * Render editor cho BinhChonSao (Star Rating)
   */
  function renderBinhChonSaoEditor(slide) {
    const maxStars = slide.maxStars || 5;
    
    return `
      <div class="form-group hint-group">
        <label class="form-label">Cấu hình Bình Chọn Sao</label>
        <div class="input-hint">
          <strong>📌 Hướng dẫn:</strong> Học sinh sẽ chọn số sao (1-${maxStars}) để đánh giá.
        </div>
        <div class="form-row" style="margin-top: 12px;">
          <label style="font-weight: 500;">Số sao tối đa:</label>
          <select class="form-select" id="maxStars" onchange="updateSlideData()" style="width: 80px;">
            ${[3, 4, 5, 6, 7, 10].map(n => 
              `<option value="${n}" ${maxStars === n ? 'selected' : ''}>${n} ⭐</option>`
            ).join('')}
          </select>
        </div>
      </div>
    `;
  }

  // Export
  window.VE_EditorPoll = {
    renderQuanTamEditor,
    renderBinhChonSaoEditor
  };
})();
