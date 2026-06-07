/**
 * Slide Renderer - GhepHinh (Ghép hình / Puzzle)
 * Structure: Title → 2-column layout (Content | Match Container)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const GhepHinhRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const options = utils.normalizeOptions(q.options);
      const slideNumber = opts?.slideNumber || 1;

      // Parse pairs từ answer nếu có
      const leftImages = [];
      const rightTexts = [];
      const pairs = utils.normalizeOptions(q.answer);
      pairs.forEach(pair => {
        const p = String(pair);
        const firstUnderscore = p.indexOf('_');
        if (firstUnderscore > 0) {
          const txt = p.substring(0, firstUnderscore).trim();
          const imgUrl = p.substring(firstUnderscore + 1).trim();
          if (imgUrl) leftImages.push(imgUrl);
          if (txt) rightTexts.push(txt);
        }
      });

      // Sử dụng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      const isStudent = mode === 'student';
      const footerBtn = isStudent
        ? `<button class="submit-btn" onclick="StudentApp.submitGhepHinh(${slideNumber})">📤 Nộp đáp án</button>`
        : `<button class="submit-btn" onclick="showCorrectPuzzle && showCorrectPuzzle(${slideNumber})">👁️ Xem đáp án</button>`;

      // Nếu có pairs từ answer
      if (leftImages.length && rightTexts.length) {
        const shuffledRight = utils.shuffle(rightTexts);

        const leftHtml = leftImages.map((imgUrl, i) => {
          const expectedText = String(rightTexts[i] ?? '').trim();
          return `<div class="match-left-item ghep-pair ghep-image" data-idx="${i}" data-slide="${slideNumber}" data-side="left" data-key="${utils.escapeHtml(expectedText)}">
            <span class="ghep-badge">${i + 1}</span>
            <span class="match-text ghep-text"><img src="${utils.escapeHtml(imgUrl)}" alt="Hình ${i + 1}" onerror="this.style.display='none';"></span>
            <span class="match-connector" data-left="${i}"></span>
          </div>`;
        }).join('');

        const rightHtml = shuffledRight.map((txt, i) => 
          `<div class="match-right-item ghep-pair" draggable="true" data-value="${utils.escapeHtml(txt)}" data-slide="${slideNumber}" data-side="right" data-key="${utils.escapeHtml(txt)}">
            <span class="match-connector" data-right="${i}"></span>
            <span class="ghep-badge">${String.fromCharCode(65 + i)}</span>
            <span class="match-text ghep-text">${utils.escapeHtml(txt)}</span>
          </div>`
        ).join('');

        const matchArea = `
          <div class="match-container ghepnoi-wrap" id="puzzleContainer${slideNumber}">
            <div class="match-left ghep-left">${leftHtml}</div>
            <svg class="match-lines" id="puzzleLines${slideNumber}"></svg>
            <div class="match-right ghep-right">${rightHtml}</div>
          </div>
          <p class="hint-text" style="color:#64748b;font-size:13px;text-align:center;margin:8px 0 0;">💡 Click hình → click đáp án để nối</p>`;

        if (hasContent) {
          host.innerHTML = `
            <div class="slide-content ghephinh-slide ${mode}-view">
              ${titleHtml}
              <div class="question-layout-2col">
                <div class="question-content-col">
                  ${contentHtml}
                </div>
                <div class="question-options-col">
                  <div class="options-scroll">
                    ${matchArea}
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
            <div class="slide-content ghephinh-slide ${mode}-view">
              ${titleHtml}
              <div class="question-options-col" style="flex:1;">
                <div class="options-scroll">
                  ${matchArea}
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
        this.enableMatching(host, slideNumber);
        return true;
      }

      // Fallback: puzzle từ options - cũng dùng 2-column layout
      const shuffled = utils.shuffle(options);

      const piecesHtml = shuffled.map((opt, i) => 
        `<div class="puzzle-piece" draggable="true" data-value="${utils.escapeHtml(opt)}" data-slide="${slideNumber}" data-index="${i}">
          ${utils.escapeHtml(opt)}
        </div>`
      ).join('');

      const slotsHtml = options.map((_, i) => 
        `<div class="puzzle-slot" data-slot="${i}"></div>`
      ).join('');

      const puzzleArea = `
        <div class="puzzle-container" id="puzzleContainer${slideNumber}">
          <div class="puzzle-slots">${slotsHtml}</div>
          <div class="puzzle-pieces">${piecesHtml}</div>
        </div>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content ghephinh-slide ${mode}-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${puzzleArea}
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
          <div class="slide-content ghephinh-slide ${mode}-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${puzzleArea}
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
      this.enableDragDrop(host, slideNumber);
      return true;
    },

    enableMatching(host, slideNumber) {
      const container = host.querySelector(`#puzzleContainer${slideNumber}`);
      if (!container) return;

      let selectedLeft = null;
      const matches = new Map();
      const self = this;

      const leftItems = container.querySelectorAll('.match-left-item');
      const rightItems = container.querySelectorAll('.match-right-item');

      leftItems.forEach(item => {
        item.addEventListener('click', () => {
          leftItems.forEach(i => i.classList.remove('selected'));
          item.classList.add('selected');
          selectedLeft = item.dataset.idx;
        });
      });

      rightItems.forEach(item => {
        item.addEventListener('click', () => {
          if (selectedLeft !== null) {
            matches.delete(selectedLeft);
            
            rightItems.forEach(r => {
              if (r.dataset.matchedWith === selectedLeft) {
                r.classList.remove('matched');
                delete r.dataset.matchedWith;
              }
            });

            matches.set(selectedLeft, item.dataset.value);
            item.classList.add('matched');
            item.dataset.matchedWith = selectedLeft;

            const leftItem = container.querySelector(`.match-left-item[data-idx="${selectedLeft}"]`);
            if (leftItem) {
              leftItem.classList.add('matched');
              leftItem.classList.remove('selected');
            }

            self.drawLines(container, slideNumber, matches);
            selectedLeft = null;
          }
        });
      });

      container._matches = matches;
    },

    drawLines(container, slideNumber, matches) {
      const svg = container.querySelector(`#puzzleLines${slideNumber}`);
      if (!svg) return;

      svg.innerHTML = '';
      const containerRect = container.getBoundingClientRect();

      matches.forEach((rightValue, leftIdx) => {
        const leftItem = container.querySelector(`.match-left-item[data-idx="${leftIdx}"]`);
        const rightItem = container.querySelector(`.match-right-item[data-value="${CSS.escape(rightValue)}"]`);

        if (leftItem && rightItem) {
          const leftRect = leftItem.getBoundingClientRect();
          const rightRect = rightItem.getBoundingClientRect();

          const x1 = leftRect.right - containerRect.left;
          const y1 = leftRect.top + leftRect.height / 2 - containerRect.top;
          const x2 = rightRect.left - containerRect.left;
          const y2 = rightRect.top + rightRect.height / 2 - containerRect.top;

          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', x1);
          line.setAttribute('y1', y1);
          line.setAttribute('x2', x2);
          line.setAttribute('y2', y2);
          line.setAttribute('stroke', '#3b82f6');
          line.setAttribute('stroke-width', '2');
          svg.appendChild(line);
        }
      });
    },

    enableDragDrop(host, slideNumber) {
      const container = host.querySelector(`#puzzleContainer${slideNumber}`);
      if (!container) return;

      const pieces = container.querySelectorAll('.puzzle-piece');
      const slots = container.querySelectorAll('.puzzle-slot');
      const piecesContainer = container.querySelector('.puzzle-pieces');
      let draggedPiece = null;

      const bindPieceEvents = (piece) => {
        piece.addEventListener('dragstart', (e) => {
          draggedPiece = piece;
          piece.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
        });

        piece.addEventListener('dragend', () => {
          draggedPiece = null;
          piece.classList.remove('dragging');
        });
      };

      pieces.forEach(bindPieceEvents);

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

          if (draggedPiece) {
            const existingPiece = slot.querySelector('.puzzle-piece');
            if (existingPiece) {
              piecesContainer.appendChild(existingPiece);
            }

            slot.appendChild(draggedPiece);
            slot.classList.add('filled');
          }
        });

        slot.addEventListener('click', (e) => {
          if (e.target === slot) return;
          const piece = slot.querySelector('.puzzle-piece');
          if (piece) {
            piecesContainer.appendChild(piece);
            slot.classList.remove('filled');
          }
        });
      });

      piecesContainer.addEventListener('dragover', (e) => {
        e.preventDefault();
      });

      piecesContainer.addEventListener('drop', (e) => {
        e.preventDefault();
        if (draggedPiece) {
          piecesContainer.appendChild(draggedPiece);
          slots.forEach(slot => {
            if (!slot.querySelector('.puzzle-piece')) {
              slot.classList.remove('filled');
            }
          });
        }
      });
    },

    getCurrentOrder(slideNumber) {
      const container = document.querySelector(`#puzzleContainer${slideNumber}`);
      if (!container) return [];

      const slots = container.querySelectorAll('.puzzle-slot');
      return [...slots].map(slot => {
        const piece = slot.querySelector('.puzzle-piece');
        return piece ? piece.dataset.value : null;
      });
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('ghephinh', GhepHinhRenderer);
  window.GhepHinhRenderer = GhepHinhRenderer;
})();
