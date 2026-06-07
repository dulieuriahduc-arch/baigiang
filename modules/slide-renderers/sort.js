/**
 * Slide Renderer - Sort (Sắp xếp thứ tự)
 * Structure: Title → 2-column layout (Content | Sort List)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const SortRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const options = utils.normalizeOptions(q.options);
      const slideNumber = opts?.slideNumber || 1;

      // Sử dụng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      // Shuffle items
      const shuffled = utils.shuffle(options);

      // Render items với hỗ trợ hình ảnh
      const itemsHtml = shuffled.map((opt, i) => {
        const hasImage = utils.isImageOption(opt);
        const content = hasImage ? utils.renderOptionWithImage(opt, 40) : utils.escapeHtml(opt);
        return `<div class="sort-item sortable-item${hasImage ? ' has-image' : ''}" draggable="true" data-value="${utils.escapeHtml(opt)}" data-slide="${slideNumber}" data-index="${i}">
          <span class="sort-handle">⋮⋮</span>
          <span class="sort-text">${content}</span>
        </div>`;
      }).join('');

      const isStudent = mode === 'student';
      const footerBtn = isStudent
        ? `<button class="submit-btn" onclick="StudentApp.submitSort(${slideNumber})">📤 Nộp đáp án</button>`
        : `<button class="submit-btn" onclick="showCorrectOrder && showCorrectOrder(${slideNumber})">👁️ Xem đáp án</button>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content sort-slide ${mode}-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  <div class="sort-list sortable-list" id="sortList${slideNumber}">${itemsHtml}</div>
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
          <div class="slide-content sort-slide ${mode}-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                <div class="sort-list sortable-list" id="sortList${slideNumber}">${itemsHtml}</div>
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
      this.enableDragSort(host, slideNumber);
      return true;
    },

    enableDragSort(host, slideNumber) {
      const list = host.querySelector(`#sortList${slideNumber}`);
      if (!list) return;

      let draggedItem = null;

      list.querySelectorAll('.sort-item').forEach(item => {
        item.addEventListener('dragstart', (e) => {
          draggedItem = item;
          item.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
        });

        item.addEventListener('dragend', () => {
          draggedItem = null;
          item.classList.remove('dragging');
          this.updateOrderNumbers(list);
        });

        item.addEventListener('dragover', (e) => {
          e.preventDefault();
          if (draggedItem && draggedItem !== item) {
            item.classList.add('drag-over');
          }
        });

        item.addEventListener('dragleave', () => {
          item.classList.remove('drag-over');
        });

        item.addEventListener('drop', (e) => {
          e.preventDefault();
          item.classList.remove('drag-over');
          
          if (draggedItem && draggedItem !== item) {
            const items = [...list.children];
            const fromIdx = items.indexOf(draggedItem);
            const toIdx = items.indexOf(item);
            
            if (fromIdx < toIdx) {
              list.insertBefore(draggedItem, item.nextSibling);
            } else {
              list.insertBefore(draggedItem, item);
            }
          }
        });
      });
    },

    updateOrderNumbers(list) {
      list.querySelectorAll('.sort-item').forEach((item, idx) => {
        item.dataset.index = idx;
      });
    },

    getCurrentOrder(slideNumber) {
      const list = document.querySelector(`#sortList${slideNumber}`);
      if (!list) return [];
      return [...list.querySelectorAll('.sort-item')].map(item => item.dataset.value);
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('sort', SortRenderer);
  window.SortRenderer = SortRenderer;
})();
