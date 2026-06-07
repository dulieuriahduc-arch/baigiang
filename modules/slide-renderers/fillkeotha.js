/**
 * Slide Renderer - FillKeoTha (Điền từ kéo thả)
 * Structure: Title → 2-column layout (Content với blanks | Drag-Drop Options)
 * Hỗ trợ blanks trong questionDesign (qce-blank)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const FillKeoThaRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const slideNumber = opts?.slideNumber || 1;

      // Sử dụng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      // Kiểm tra có blanks trong questionDesign không
      const hasBlanksInDesign = q.questionDesign && utils.countBlanksInDesign(q.questionDesign) > 0;
      
      // Nội dung câu hỏi - truyền opts để xử lý blanks thành fill-slot
      const contentHtml = utils.renderQuestionContent(q, { mode, slideNumber });
      const hasContent = contentHtml && contentHtml.trim();

      // Lấy options: từ slide.options hoặc từ answers trong design + distractors
      let options = utils.normalizeOptions(q.options);
      
      // Nếu có blanks trong design nhưng chưa có options, lấy từ answers
      if (hasBlanksInDesign && (!options || options.length === 0)) {
        const answers = utils.getAnswersFromDesign(q.questionDesign);
        const distractors = String(q.distractors || '').split('\n').map(s => s.trim()).filter(Boolean);
        const seen = new Set();
        options = [];
        [...answers, ...distractors].forEach(it => {
          const key = it.toLowerCase();
          if (seen.has(key)) return;
          seen.add(key);
          options.push(it);
        });
      }

      // Shuffle options
      const shuffled = utils.shuffle(options);
      const optionsHtml = shuffled.map((opt, i) => 
        `<div class="fill-option" draggable="true" data-value="${utils.escapeHtml(opt)}">${utils.escapeHtml(opt)}</div>`
      ).join('');

      const isStudent = mode === 'student';
      const footerBtn = isStudent
        ? `<button class="submit-btn" onclick="StudentApp.submitFillKeoTha(${slideNumber})">📤 Nộp đáp án</button>`
        : `<button class="submit-btn" onclick="showCorrectFills && showCorrectFills(${slideNumber})">👁️ Xem đáp án</button>`;

      const dragArea = `
        <div class="fill-options-container">
          <div class="fill-options">${optionsHtml}</div>
        </div>
        <p class="hint-text" style="color:#64748b;font-size:13px;text-align:center;margin:8px 0 0;">💡 Kéo thả từ vào ô trống</p>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content fillkeotha-slide ${mode}-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${dragArea}
                </div>
                <div class="question-footer">
                  <span class="feedback" id="fb${slideNumber}"></span>
                  ${footerBtn}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content fillkeotha-slide ${mode}-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${dragArea}
              </div>
              <div class="question-footer">
                <span class="feedback" id="fb${slideNumber}"></span>
                ${footerBtn}
              </div>
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      // Enable drag-drop
      this.enableDragDrop(host, slideNumber);
      return true;
    },

    enableDragDrop(host, slideNumber) {
      const options = host.querySelectorAll('.fill-option');
      const slots = host.querySelectorAll('.fill-slot');
      let draggedEl = null;

      options.forEach(opt => {
        opt.addEventListener('dragstart', (e) => {
          draggedEl = opt;
          opt.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
        });

        opt.addEventListener('dragend', () => {
          draggedEl = null;
          opt.classList.remove('dragging');
        });
      });

      slots.forEach(slot => {
        slot.addEventListener('dragover', (e) => {
          e.preventDefault();
          slot.classList.add('drag-over');
        });

        slot.addEventListener('dragleave', () => {
          slot.classList.remove('drag-over');
        });

        slot.addEventListener('drop', (e) => {
          e.preventDefault();
          slot.classList.remove('drag-over');
          
          if (draggedEl) {
            // Nếu slot đã có nội dung, trả về options
            if (slot.textContent.trim()) {
              const oldValue = slot.dataset.value;
              const optionsContainer = host.querySelector('.fill-options');
              if (optionsContainer) {
                const newOpt = document.createElement('div');
                newOpt.className = 'fill-option';
                newOpt.draggable = true;
                newOpt.dataset.value = oldValue;
                newOpt.textContent = oldValue;
                optionsContainer.appendChild(newOpt);
                this.bindDragEvents(newOpt, host);
              }
            }

            slot.textContent = draggedEl.dataset.value;
            slot.dataset.value = draggedEl.dataset.value;
            slot.classList.add('filled');
            draggedEl.remove();
          }
        });

        // Click to remove
        slot.addEventListener('click', () => {
          if (slot.dataset.value) {
            const value = slot.dataset.value;
            const optionsContainer = host.querySelector('.fill-options');
            if (optionsContainer) {
              const newOpt = document.createElement('div');
              newOpt.className = 'fill-option';
              newOpt.draggable = true;
              newOpt.dataset.value = value;
              newOpt.textContent = value;
              optionsContainer.appendChild(newOpt);
              this.bindDragEvents(newOpt, host);
            }
            slot.textContent = '';
            slot.dataset.value = '';
            slot.classList.remove('filled');
          }
        });
      });
    },

    bindDragEvents(el, host) {
      el.addEventListener('dragstart', (e) => {
        el.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      el.addEventListener('dragend', () => {
        el.classList.remove('dragging');
      });
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('fillkeotha', FillKeoThaRenderer);
  window.SlideRenderers?.register('hoanvi', FillKeoThaRenderer);
})();
