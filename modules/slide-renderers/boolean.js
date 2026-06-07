/**
 * Slide Renderer - Boolean (Đúng/Sai)
 * Layout 2 cột: Nội dung câu hỏi (trái) | Buttons (phải)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const BooleanRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const slideNumber = opts?.slideNumber || 1;

      // Title - sử dụng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      // Nội dung câu hỏi
      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = utils.hasRealContent(contentHtml);

      // Buttons
      const buttonsHtml = `
        <div class="boolean-buttons">
          <button class="bool-btn true-btn" data-slide="${slideNumber}" data-value="true">✓ Đúng</button>
          <button class="bool-btn false-btn" data-slide="${slideNumber}" data-value="false">✗ Sai</button>
        </div>`;

      const viewAnswerBtn = mode === 'teacher' 
        ? `<button class="submit-btn check-answer-btn" data-slide="${slideNumber}">Kiểm tra</button>` 
        : '';

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content boolean-slide">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll" style="display:flex;align-items:center;justify-content:center;">
                  ${buttonsHtml}
                </div>
                <div class="question-footer">
                  <div class="feedback" id="fb${slideNumber}"></div>
                  ${viewAnswerBtn}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content boolean-slide">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;display:flex;flex-direction:column;justify-content:center;">
              ${buttonsHtml}
              <div class="question-footer">
                <div class="feedback" id="fb${slideNumber}"></div>
                ${viewAnswerBtn}
              </div>
            </div>
          </div>
        `;
      }

      // Mount auto-scale
      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      // Bind click events
      host.querySelectorAll('.bool-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          host.querySelectorAll('.bool-btn').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');

          if (mode === 'student') {
            utils.triggerCelebrationFx(btn, 'strong');
          }
          
          if (mode === 'student') {
            const value = btn.dataset.value === 'true';
            if (window.StudentApp?.submitBoolean) {
              window.StudentApp.submitBoolean(slideNumber, value);
            }
          }
        });
      });

      // Bind nút Kiểm tra cho giáo viên
      const checkAnswerBtn = host.querySelector('.check-answer-btn');
      if (checkAnswerBtn && mode !== 'student') {
        checkAnswerBtn.addEventListener('click', () => {
          const selectedBtn = host.querySelector('.bool-btn.selected');
          const feedback = host.querySelector(`#fb${slideNumber}`);
          
          if (!selectedBtn) {
            if (feedback) {
              feedback.textContent = 'Vui lòng chọn Đúng hoặc Sai';
              feedback.className = 'feedback';
            }
            return;
          }

          const selectedValue = selectedBtn.dataset.value === 'true';
          const correctAnswer = q.answer === true || q.answer === 'true' || q.answer === 1 || q.answer === '1';
          const isCorrect = selectedValue === correctAnswer;

          // Hiển thị đáp án đúng
          host.querySelectorAll('.bool-btn').forEach(btn => {
            const btnValue = btn.dataset.value === 'true';
            if (btnValue === correctAnswer) {
              btn.classList.add('correct');
            } else if (btn.classList.contains('selected') && !isCorrect) {
              btn.classList.add('wrong');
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
  window.SlideRenderers?.register('boolean', BooleanRenderer);
  window.SlideRenderers?.register('truefalse', BooleanRenderer);
})();
