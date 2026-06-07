/**
 * Slide Renderer - SapXepCau (Sắp xếp thành câu)
 * Structure: Title → 2-column layout (Content | Sentence Builder)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const SapXepCauRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const slideNumber = opts?.slideNumber || 1;

      // Sử dụng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      // Lấy các từ từ answer hoặc options
      let sentence = '';
      if (typeof q.answer === 'string' && q.answer.trim()) {
        sentence = q.answer.trim();
      } else if (Array.isArray(q.answer)) {
        sentence = q.answer.map(x => String(x)).join(' ').trim();
      } else {
        const optLines = utils.normalizeOptions(q.options);
        if (optLines.length === 1) sentence = String(optLines[0]).trim();
        else if (optLines.length > 1) sentence = optLines.join(' ').trim();
      }

      let words = [];
      if (sentence.includes('/')) {
        words = sentence.split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean);
      } else {
        words = sentence.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
      }

      // Shuffle words
      const shuffled = utils.shuffle(words);
      const wordsHtml = shuffled.map((word, i) => 
        `<span class="sentence-word sortable-item" draggable="true" data-word="${utils.escapeHtml(word)}" data-slide="${slideNumber}">${utils.escapeHtml(word)}</span>`
      ).join('');

      const isStudent = mode === 'student';
      const footerBtn = isStudent
        ? `<button class="submit-btn" onclick="StudentApp.submitSapXepCau(${slideNumber})">📤 Nộp đáp án</button>`
        : `<button class="submit-btn" onclick="showCorrectSentence && showCorrectSentence(${slideNumber})">👁️ Xem đáp án</button>`;

      const sentenceArea = `
        <div class="sentence-container">
          <div class="sentence-result sortable-list" id="sentenceResult${slideNumber}">
            <span class="placeholder-text">Kéo thả từ vào đây...</span>
          </div>
          <div class="sentence-words" id="sentenceWords${slideNumber}">${wordsHtml}</div>
        </div>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content sapxepcau-slide ${mode}-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${sentenceArea}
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
          <div class="slide-content sapxepcau-slide ${mode}-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${sentenceArea}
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

      // Enable drag-drop cho cả teacher và student
      this.enableDragDrop(host, slideNumber);
      return true;
    },

    enableDragDrop(host, slideNumber) {
      const wordsContainer = host.querySelector(`#sentenceWords${slideNumber}`);
      const resultContainer = host.querySelector(`#sentenceResult${slideNumber}`);
      if (!wordsContainer || !resultContainer) return;

      let draggedWord = null;

      const bindWordEvents = (word) => {
        word.addEventListener('dragstart', (e) => {
          draggedWord = word;
          word.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
        });

        word.addEventListener('dragend', () => {
          draggedWord = null;
          word.classList.remove('dragging');
        });

        word.addEventListener('click', () => {
          const inResult = word.parentElement === resultContainer;
          if (inResult) {
            wordsContainer.appendChild(word);
          } else {
            const placeholder = resultContainer.querySelector('.placeholder-text');
            if (placeholder) placeholder.remove();
            resultContainer.appendChild(word);
          }
        });
      };

      wordsContainer.querySelectorAll('.sentence-word').forEach(bindWordEvents);

      resultContainer.addEventListener('dragover', (e) => {
        e.preventDefault();
        resultContainer.classList.add('drag-over');
      });

      resultContainer.addEventListener('dragleave', () => {
        resultContainer.classList.remove('drag-over');
      });

      resultContainer.addEventListener('drop', (e) => {
        e.preventDefault();
        resultContainer.classList.remove('drag-over');
        
        if (draggedWord) {
          const placeholder = resultContainer.querySelector('.placeholder-text');
          if (placeholder) placeholder.remove();

          const afterElement = this.getDragAfterElement(resultContainer, e.clientX);
          if (afterElement) {
            resultContainer.insertBefore(draggedWord, afterElement);
          } else {
            resultContainer.appendChild(draggedWord);
          }
        }
      });

      wordsContainer.addEventListener('dragover', (e) => {
        e.preventDefault();
      });

      wordsContainer.addEventListener('drop', (e) => {
        e.preventDefault();
        if (draggedWord) {
          wordsContainer.appendChild(draggedWord);
          
          if (resultContainer.querySelectorAll('.sentence-word').length === 0) {
            resultContainer.innerHTML = '<span class="placeholder-text">Kéo thả từ vào đây...</span>';
          }
        }
      });
    },

    getDragAfterElement(container, x) {
      const words = [...container.querySelectorAll('.sentence-word:not(.dragging)')];
      
      return words.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = x - box.left - box.width / 2;
        
        if (offset < 0 && offset > closest.offset) {
          return { offset, element: child };
        } else {
          return closest;
        }
      }, { offset: Number.NEGATIVE_INFINITY }).element;
    },

    getCurrentSentence(slideNumber) {
      const result = document.querySelector(`#sentenceResult${slideNumber}`);
      if (!result) return '';
      return [...result.querySelectorAll('.sentence-word')].map(w => w.dataset.word).join(' ');
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('sapxepcau', SapXepCauRenderer);
  window.SapXepCauRenderer = SapXepCauRenderer;
})();
