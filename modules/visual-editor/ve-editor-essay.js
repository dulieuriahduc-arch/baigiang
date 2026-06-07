/**
 * Visual Editor - Essay & Upload Editor
 * Editor cho loại slide: essay (Tự luận), upload (Nộp file)
 */
(function() {
  'use strict';

  const escapeHtml = (window.VE_Utils && window.VE_Utils.escapeHtml) || (s => s);

  /**
   * Render editor cho Essay (Tự luận)
   */
  function renderEssayEditor(slide) {
    const placeholder = slide.placeholder || '';
    const minLength = slide.minLength || 0;
    const maxLength = slide.maxLength || 0;
    const popupPos = slide.essayPopupPosition || 'right';
    const posOptions = [
      { value: 'top', label: '⬆ Trên', icon: '↑' },
      { value: 'right', label: '➡ Phải', icon: '→' },
      { value: 'bottom', label: '⬇ Dưới', icon: '↓' },
      { value: 'left', label: '⬅ Trái', icon: '←' }
    ];
    
    return `
      <div class="form-group hint-group">
        <label class="form-label">Cấu hình Tự Luận</label>
        
        <div style="margin-top:8px;padding:10px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;">
          <label style="font-weight:700;font-size:13px;color:#92400e;display:block;margin-bottom:6px;">✍️ Vị trí popup bài HS khi trình chiếu:</label>
          <div style="display:flex;gap:6px;flex-wrap:wrap;" id="essayPopupPositionGroup">
            ${posOptions.map(o => `
              <label style="display:flex;align-items:center;gap:4px;padding:6px 12px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:700;border:2px solid ${popupPos === o.value ? '#f59e0b' : '#e5e7eb'};background:${popupPos === o.value ? '#fef3c7' : '#fff'};transition:all .15s;">
                <input type="radio" name="essayPopupPosition" value="${o.value}" ${popupPos === o.value ? 'checked' : ''} onchange="updateSlideData()" style="display:none;">
                ${o.label}
              </label>
            `).join('')}
          </div>
          <div style="font-size:11px;color:#78716c;margin-top:4px;">Chọn cạnh hiển thị popup bài làm học sinh khi giáo viên trình chiếu</div>
        </div>
        
        <div class="form-row" style="margin-top:12px;">
          <label style="font-weight:500;">Gợi ý cho học sinh:</label>
        </div>
        <input type="text" class="form-input" id="essayPlaceholder" 
          value="${escapeHtml(placeholder)}" 
          placeholder="VD: Hãy viết đoạn văn ngắn về..."
          oninput="updateSlideData()">
        
        <div class="form-row" style="margin-top:12px;gap:16px;">
          <div>
            <label style="font-weight:500;">Tối thiểu:</label>
            <input type="number" class="form-input" id="essayMinLength" 
              value="${minLength}" min="0" style="width:80px;"
              oninput="updateSlideData()"> ký tự
          </div>
          <div>
            <label style="font-weight:500;">Tối đa:</label>
            <input type="number" class="form-input" id="essayMaxLength" 
              value="${maxLength}" min="0" style="width:80px;"
              oninput="updateSlideData()"> ký tự (0 = ∞)
          </div>
        </div>
        
        <div style="margin-top:14px;padding:10px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;">
          <label style="font-weight:700;font-size:13px;color:#065f46;display:block;margin-bottom:6px;">📝 Đáp án mẫu (chỉ giáo viên thấy):</label>
          <textarea class="form-input" id="essayModelAnswer" rows="4" 
            placeholder="Nhập đáp án mẫu để tham khảo khi chấm bài..."
            oninput="updateSlideData()"
            style="width:100%;min-height:80px;resize:vertical;font-size:13px;line-height:1.6;">${escapeHtml(slide.modelAnswer || '')}</textarea>
          <div style="font-size:11px;color:#6b7280;margin-top:4px;">Đáp án này sẽ hiển thị khi giáo viên bấm "Xem đáp án" và khi học sinh xem kết quả</div>
        </div>
      </div>
    `;
  }

  /**
   * Render editor cho Upload (Nộp file)
   */
  function renderUploadEditor(slide) {
    const acceptTypes = slide.acceptTypes || '';
    const maxSize = slide.maxSize || 10;
    
    return `
      <div class="form-group hint-group">
        <label class="form-label">Cấu hình Nộp File</label>
        <div class="input-hint">
          <strong>📌 Hướng dẫn:</strong> Học sinh sẽ tải file lên (ảnh, PDF, Word, v.v.)
        </div>
        
        <div class="form-row" style="margin-top: 12px;">
          <label style="font-weight: 500;">Loại file chấp nhận:</label>
        </div>
        <input type="text" class="form-input" id="uploadAcceptTypes" 
          value="${escapeHtml(acceptTypes)}" 
          placeholder="VD: .pdf,.doc,.docx,.jpg,.png (để trống = tất cả)"
          oninput="updateSlideData()">
        
        <div class="form-row" style="margin-top: 12px;">
          <label style="font-weight: 500;">Kích thước tối đa:</label>
          <input type="number" class="form-input" id="uploadMaxSize" 
            value="${maxSize}" min="1" max="100" style="width: 80px;"
            oninput="updateSlideData()"> MB
        </div>
      </div>
    `;
  }

  // Export
  window.VE_EditorEssay = {
    renderEssayEditor,
    renderUploadEditor
  };
})();
