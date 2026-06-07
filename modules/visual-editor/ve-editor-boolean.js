/**
 * Visual Editor - Boolean Editor
 * Editor cho loại slide: boolean (Đúng/Sai)
 */
(function() {
  'use strict';

  /**
   * Render editor cho Boolean (Đúng/Sai)
   */
  function renderBooleanEditor(slide) {
    const answer = slide.answer !== undefined ? slide.answer : true;
    
    return `
      <div class="form-group hint-group">
        <label class="form-label">Đáp án đúng</label>
        <div class="input-hint">
          <strong>📌 Hướng dẫn:</strong> Chọn "Đúng" hoặc "Sai" là câu trả lời đúng cho câu hỏi.
        </div>
        <select class="form-select" id="booleanAnswer" onchange="updateSlideData()">
          <option value="true" ${answer === true ? 'selected' : ''}>✓ Đúng</option>
          <option value="false" ${answer === false ? 'selected' : ''}>✗ Sai</option>
        </select>
      </div>
    `;
  }

  // Export
  window.VE_EditorBoolean = {
    renderBooleanEditor
  };
})();
