/**
 * Visual Editor - Sort & SapXepCau Editor
 * Editor cho loại slide: sort, sapxepcau
 */
(function() {
  'use strict';

  const escapeHtml = (window.VE_Utils && window.VE_Utils.escapeHtml) || (s => s);

  /**
   * Render editor cho Sort (Sắp xếp thứ tự) và SapXepCau
   */
  function renderSortEditor(slide) {
    const raw = (slide.answer || slide.options || '');
    const items = String(raw).split('\n').map(i => i.trim()).filter(i => i);
    if (!items.length) items.push('');

    const isSapXepCau = slide.type === 'sapxepcau';
    
    return `
      <div class="form-group hint-group">
        <label class="form-label">${isSapXepCau ? 'Câu Đúng (để học sinh sắp xếp)' : 'Các bước/Câu (Theo Thứ Tự Đúng - Mỗi dòng 1 mục)'}</label>
        <div class="input-hint">
          ${isSapXepCau ? `
            <strong>✅ Hướng dẫn:</strong> Nhập <b>câu đúng</b>. Học sinh sẽ kéo thả để sắp xếp lại.
            <br>• Cách 1 (mỗi từ là 1 thẻ): nhập câu bình thường.
            <br>Ví dụ: <code>Em yêu trường em</code>
            <br>• Cách 2 (chia theo cụm): dùng dấu <code>/</code> để tách cụm.
            <br>Ví dụ: <code>Em yêu / trường em</code>
          ` : `
            <strong>✅ Hướng dẫn:</strong> Viết các bước theo thứ tự đúng từ trên xuống (Mỗi dòng 1 mục). Học sinh sẽ phải sắp xếp lại.
            <br>Ví dụ:
            <br><code>Bước 1: Mở máy</code>
            <br><code>Bước 2: Đăng nhập</code>
            <br><code>Bước 3: Mở phần mềm</code>
          `}
        </div>
        <textarea class="form-textarea" id="sortItems" oninput="updateSlideData()" style="min-height: ${isSapXepCau ? '120px' : '200px'};">${items.join('\n')}</textarea>
      </div>
    `;
  }

  // Export
  window.VE_EditorSort = {
    renderSortEditor
  };
})();
