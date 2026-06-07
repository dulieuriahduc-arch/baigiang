/**
 * Slide Renderer - Fill (Điền từ)
 * Layout 2 cột: Nội dung câu hỏi (trái) | Input (phải)
 * Hỗ trợ blanks trong questionDesign (qce-blank)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const FillRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const slideNumber = opts?.slideNumber || 1;

      // Title - sử dụng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      // Kiểm tra có blanks trong questionDesign không
      const hasBlanksInDesign = q.questionDesign && utils.countBlanksInDesign(q.questionDesign) > 0;
      
      // Nội dung câu hỏi - truyền opts để xử lý blanks
      const contentHtml = utils.renderQuestionContent(q, { mode, slideNumber });
      const hasContent = contentHtml && contentHtml.trim();

      // Nếu có blanks inline trong content thì không cần input riêng bên phải
      const hasInlineBlanks = hasBlanksInDesign || (q.text && /_{2,}|(?<=\s)_(?=\s)/.test(q.text));

      const submitBtn = mode === 'student' 
        ? `<button class="submit-btn" onclick="StudentApp.submitFill(${slideNumber})">Gửi</button>` 
        : `<button class="submit-btn view-answer-btn" data-slide="${slideNumber}">Xem đáp án</button>`;

      if (hasInlineBlanks && hasContent) {
        // Blanks đã nằm trong content, không cần cột options
        host.innerHTML = `
          <div class="slide-content fill-slide fill-inline-mode">
            ${titleHtml}
            <div class="question-content-full">
              ${contentHtml}
            </div>
            <div class="question-footer centered">
              <div class="feedback" id="fb${slideNumber}"></div>
              ${submitBtn}
            </div>
          </div>
        `;
      } else if (hasContent) {
        // Layout 2 cột: Content trái, Input phải
        const fillHtml = `
          <div class="fill-input-wrapper">
            <input type="text" class="fill-input large" name="fill${slideNumber}_0" data-slide="${slideNumber}" data-blank-index="0" placeholder="Nhập đáp án..." autocomplete="off">
          </div>`;

        host.innerHTML = `
          <div class="slide-content fill-slide">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll" style="display:flex;align-items:center;justify-content:center;">
                  ${fillHtml}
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
        // Không có content, chỉ có input
        const fillHtml = `
          <div class="fill-input-wrapper">
            <input type="text" class="fill-input large" name="fill${slideNumber}_0" data-slide="${slideNumber}" data-blank-index="0" placeholder="Nhập đáp án..." autocomplete="off">
          </div>`;

        host.innerHTML = `
          <div class="slide-content fill-slide">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;display:flex;flex-direction:column;justify-content:center;">
              ${fillHtml}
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

      return true;
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('fill', FillRenderer);
  window.SlideRenderers?.register('nhaplieu', FillRenderer);
})();
