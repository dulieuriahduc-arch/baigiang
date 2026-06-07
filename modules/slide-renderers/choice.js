/**
 * Slide Renderer - Choice (Trắc nghiệm 1 đáp án)
 * Layout 2 cột: Nội dung câu hỏi (trái) | Options (phải)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const ChoiceRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const options = utils.normalizeOptions(q.options);
      const slideNumber = opts?.slideNumber || 1;

      // Tiêu đề câu hỏi - sử dụng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      // Nội dung câu hỏi (canvas hoặc text)
      const contentHtml = utils.renderQuestionContent(q);
      
      // Kiểm tra có real content không
      const hasContent = utils.hasRealContent(contentHtml);
      console.log('[ChoiceRenderer] slideNumber:', slideNumber, 'hasContent:', hasContent, 'contentHtml:', contentHtml?.substring(0, 100));

      // Tạo options HTML
      const optionsHtml = options.map((opt, i) => {
        const letter = utils.getOptionLetter(i);
        const hasImage = utils.isImageOption(opt);
        const optContent = hasImage ? utils.renderOptionWithImage(opt, 48) : utils.renderOption(opt, 50);
        const itemClass = hasImage ? 'option-item has-image' : 'option-item';
        
        return `
          <label class="${itemClass}" data-slide="${slideNumber}" data-idx="${i}" data-type="choice">
            <input type="radio" name="q${slideNumber}" value="${i}">
            <span class="option-letter">${letter}</span>
            <span class="option-text">${optContent}</span>
          </label>`;
      }).join('');

      const submitBtn = mode === 'student' 
        ? `<button class="submit-btn" onclick="StudentApp.submitChoice(${slideNumber})">Gửi</button>` 
        : `<button class="submit-btn check-answer-btn" data-slide="${slideNumber}">Kiểm tra</button>`;

      // Layout 2 cột nếu có nội dung, 1 cột nếu không
      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content choice-slide">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  <div class="options-list">${optionsHtml}</div>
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
        // Layout 1 cột khi không có nội dung
        host.innerHTML = `
          <div class="slide-content choice-slide">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                <div class="options-list">${optionsHtml}</div>
              </div>
              <div class="question-footer">
                <div class="feedback" id="fb${slideNumber}"></div>
                ${submitBtn}
              </div>
            </div>
          </div>
        `;
      }

      // Mount auto-scale cho question canvas
      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      // Bind click events cho options (cả học sinh và giáo viên)
      host.querySelectorAll('.option-item').forEach(item => {
        item.addEventListener('click', () => {
          host.querySelectorAll('.option-item').forEach(i => i.classList.remove('selected'));
          item.classList.add('selected');
          const radio = item.querySelector('input[type="radio"]');
          if (radio) radio.checked = true;

          if (mode === 'student') {
            utils.triggerCelebrationFx(item, 'strong');
          }
        });
      });

      // Bind nút Kiểm tra cho giáo viên
      const checkAnswerBtn = host.querySelector('.check-answer-btn');
      if (checkAnswerBtn && mode !== 'student') {
        checkAnswerBtn.addEventListener('click', () => {
          const selectedItem = host.querySelector('.option-item.selected');
          const feedback = host.querySelector(`#fb${slideNumber}`);
          
          if (!selectedItem) {
            if (feedback) {
              feedback.textContent = 'Vui lòng chọn một đáp án';
              feedback.className = 'feedback';
            }
            return;
          }

          const selectedIdx = parseInt(selectedItem.getAttribute('data-idx'), 10);
          const correctAnswer = q.answer;
          const isCorrect = selectedIdx === correctAnswer;

          // Hiển thị đáp án đúng
          host.querySelectorAll('.option-item').forEach(item => {
            const idx = parseInt(item.getAttribute('data-idx'), 10);
            if (idx === correctAnswer) {
              item.classList.add('correct');
            } else if (idx === selectedIdx && !isCorrect) {
              item.classList.add('wrong');
            }
          });

          // Hiển thị feedback
          if (feedback) {
            feedback.textContent = isCorrect ? '✓ Chính xác!' : '✗ Sai rồi!';
            feedback.className = isCorrect ? 'feedback correct' : 'feedback wrong';
          }

          // Disable nút sau khi kiểm tra
          checkAnswerBtn.disabled = true;
          checkAnswerBtn.textContent = 'Đã kiểm tra';
        });
      }

      return true;
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('choice', ChoiceRenderer);
  window.SlideRenderers?.register('tracnghiem', ChoiceRenderer);
})();
