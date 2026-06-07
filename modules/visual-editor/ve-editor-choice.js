/**
 * Visual Editor - Choice & Multiple Editor
 * Editor cho loại slide: choice, multiple
 */
(function() {
  'use strict';

  const escapeHtml = (window.VE_Utils && window.VE_Utils.escapeHtml) || (s => s);
  const renderOptionMediaSlots = (window.VE_OptionMedia && window.VE_OptionMedia.renderOptionMediaSlots) || (() => '');

  /**
   * Render editor cho Choice (Trắc nghiệm 1 đáp án)
   */
  function renderChoiceEditor(slide) {
    const options = slide.options ? slide.options.split('\n') : [''];
    const correctAnswer = slide.answer !== undefined ? slide.answer : 0;
    const optionImages = slide.optionImages || {};
    const optionGeometry = slide.optionGeometry || {};
    const optionLatex = slide.optionLatex || {};
    
    return `
      <div class="form-group hint-group">
        <label class="form-label">Các đáp án</label>
        <div class="input-hint">
          <strong>📌 Hướng dẫn:</strong> Click radio để chọn đáp án đúng. Dùng các nút 🖼️📐∑ để chèn hình/hình học/công thức.
        </div>
        <div class="options-list" id="optionsList">
          ${options.map((opt, i) => {
            const text = opt.trim();
            const mediaData = { image: optionImages[i], geometry: optionGeometry[i], latex: optionLatex[i] };
            return `
            <div class="option-item">
              <span class="drag-handle">☰</span>
              <input type="radio" name="correctAnswer" value="${i}" class="option-correct" 
                ${i === correctAnswer ? 'checked' : ''} onchange="updateSlideData()">
              <input type="text" class="form-input" value="${escapeHtml(text)}" 
                oninput="updateSlideData()" onpaste="handlePaste(event, ${i})" onkeydown="handleEnterKey(event, ${i})" data-option-index="${i}">
              ${renderOptionMediaSlots(i, 'option', mediaData)}
              ${options.length > 1 ? `<button type="button" class="btn-remove-option" onclick="removeOption(${i})">✕</button>` : ''}
            </div>
          `}).join('')}
        </div>
        <button type="button" class="btn-add-option" onclick="addOption()">+ Thêm đáp án</button>
      </div>
    `;
  }

  /**
   * Render editor cho Multiple (Nhiều đáp án đúng)
   */
  function renderMultipleEditor(slide) {
    const options = slide.options ? slide.options.split('\n') : [''];
    const correctAnswers = slide.answer || [];
    const optionImages = slide.optionImages || {};
    const optionGeometry = slide.optionGeometry || {};
    const optionLatex = slide.optionLatex || {};
    
    return `
      <div class="form-group hint-group">
        <label class="form-label">Các đáp án (Chọn nhiều đáp án đúng)</label>
        <div class="input-hint">
          <strong>📌 Hướng dẫn:</strong> Tích checkbox để chọn đáp án đúng. Dùng các nút 🖼️📐∑ để chèn hình/hình học/công thức.
        </div>
        <div class="options-list" id="optionsList">
          ${options.map((opt, i) => {
            const text = opt.trim();
            const mediaData = { image: optionImages[i], geometry: optionGeometry[i], latex: optionLatex[i] };
            return `
            <div class="option-item">
              <span class="drag-handle">☰</span>
              <input type="checkbox" class="option-correct" data-index="${i}"
                ${correctAnswers.includes(i) ? 'checked' : ''} onchange="updateSlideData()">
              <input type="text" class="form-input" value="${escapeHtml(text)}" 
                oninput="updateSlideData()" onpaste="handlePaste(event, ${i})" onkeydown="handleEnterKey(event, ${i})" data-option-index="${i}">
              ${renderOptionMediaSlots(i, 'option', mediaData)}
              ${options.length > 1 ? `<button type="button" class="btn-remove-option" onclick="removeOption(${i})">✕</button>` : ''}
            </div>
          `}).join('')}
        </div>
        <button type="button" class="btn-add-option" onclick="addOption()">+ Thêm đáp án</button>
      </div>
    `;
  }

  // Export
  window.VE_EditorChoice = {
    renderChoiceEditor,
    renderMultipleEditor
  };
})();
