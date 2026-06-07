/**
 * Slide Renderer - Multiple (Trắc nghiệm nhiều đáp án)
 * Layout 2 cột: Nội dung câu hỏi (trái) | Options (phải)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const MultipleRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const options = utils.normalizeOptions(q.options);
      const slideNumber = opts?.slideNumber || 1;

      // Title - sử dụng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      // Nội dung câu hỏi
      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = utils.hasRealContent(contentHtml);

      // Options HTML
      const optionsHtml = options.map((opt, i) => {
        const letter = utils.getOptionLetter(i);
        const hasImage = utils.isImageOption(opt);
        const optContent = hasImage ? utils.renderOptionWithImage(opt, 48) : utils.renderOption(opt, 50);
        const itemClass = hasImage ? 'option-item multiple-opt has-image' : 'option-item multiple-opt';
        
        return `
          <label class="${itemClass}" data-slide="${slideNumber}" data-idx="${i}" data-type="multiple">
            <input type="checkbox" name="q${slideNumber}_${i}" value="${i}">
            <span class="option-letter">${letter}</span>
            <span class="option-text">${optContent}</span>
          </label>`;
      }).join('');

      const submitBtn = mode === 'student' 
        ? `<button class="submit-btn" onclick="StudentApp.submitMultiple(${slideNumber})">Gửi</button>` 
        : `<button class="submit-btn view-answer-btn" data-slide="${slideNumber}">Xem đáp án</button>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content multiple-slide">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  <p class="hint-text">💡 Chọn nhiều đáp án đúng</p>
                  <div class="options-list multiple-list">${optionsHtml}</div>
                </div>
                <div class="question-footer">
                  <div class="feedback" id="fb${slideNumber}"></div>
                  ${submitBtn}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content multiple-slide">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                <p class="hint-text">💡 Chọn nhiều đáp án đúng</p>
                <div class="options-list multiple-list">${optionsHtml}</div>
              </div>
              <div class="question-footer">
                <div class="feedback" id="fb${slideNumber}"></div>
                ${submitBtn}
              </div>
            </div>
          </div>
        `;
      }

      // Mount auto-scale
      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      // Bind click events cho options - toggle nhiều lựa chọn
      host.querySelectorAll('.option-item').forEach(item => {
        item.addEventListener('click', (e) => {
          // Ngăn click lan truyền nếu click vào checkbox
          if (e.target.type === 'checkbox') return;
          const wasSelected = item.classList.contains('selected');
          
          item.classList.toggle('selected');
          const checkbox = item.querySelector('input[type="checkbox"]');
          if (checkbox) checkbox.checked = item.classList.contains('selected');

          if (mode === 'student' && !wasSelected && item.classList.contains('selected')) {
            utils.triggerCelebrationFx(item, 'soft');
          }
        });
      });

      // Bind nút Xem đáp án cho giáo viên
      const viewAnswerBtn = host.querySelector('.view-answer-btn');
      if (viewAnswerBtn && mode !== 'student') {
        viewAnswerBtn.addEventListener('click', () => {
          const sn = parseInt(viewAnswerBtn.getAttribute('data-slide'), 10);
          if (typeof window.revealPreviewAnswer === 'function') {
            window.revealPreviewAnswer(sn);
          } else if (typeof window.highlightCorrectAnswer === 'function') {
            window.highlightCorrectAnswer(sn);
          }
        });
      }

      return true;
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('multiple', MultipleRenderer);
})();
