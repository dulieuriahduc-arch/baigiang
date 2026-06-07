/**
 * Slide Renderer - GhepNoi (Ghép nối)
 * Structure: Title → 2-column layout (Content | Match Container)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const GhepNoiRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      let left = Array.isArray(q.left) ? q.left : utils.normalizeOptions(q.left);
      let right = Array.isArray(q.right) ? q.right : utils.normalizeOptions(q.right);
      const slideNumber = opts?.slideNumber || 1;

      // Parse từ answer nếu left/right rỗng
      if (!left.length || !right.length) {
        const parsed = utils.normalizeOptions(q.answer).map(p => String(p));
        if (parsed.length) {
          const leftKeys = Array.from(new Set(parsed.map(x => x.split('_')[0].trim()).filter(Boolean)));
          const rightKeys = Array.from(new Set(parsed.map(x => x.split('_').slice(1).join('_').trim()).filter(Boolean)));
          if (!left.length) left = leftKeys;
          if (!right.length) right = rightKeys;
        }
      }

      // Sử dụng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      // Shuffle right side
      const shuffledRight = utils.shuffle(right);

      // Render left items
      const leftHtml = left.map((item, i) => {
        const hasImage = utils.isImageOption(item);
        const content = hasImage ? utils.renderOptionWithImage(item, 40) : utils.escapeHtml(item);
        return `<div class="match-left-item ghep-pair${hasImage ? ' has-image' : ''}" data-idx="${i}" data-slide="${slideNumber}" data-side="left" data-key="${utils.escapeHtml(item)}">
          <span class="ghep-badge">${i + 1}</span>
          <span class="match-text ghep-text">${content}</span>
          <span class="match-connector" data-left="${i}"></span>
        </div>`;
      }).join('');

      // Render right items
      const rightHtml = shuffledRight.map((item, i) => {
        const hasImage = utils.isImageOption(item);
        const content = hasImage ? utils.renderOptionWithImage(item, 40) : utils.escapeHtml(item);
        return `<div class="match-right-item ghep-pair${hasImage ? ' has-image' : ''}" draggable="true" data-value="${utils.escapeHtml(item)}" data-original-idx="${right.indexOf(item)}" data-slide="${slideNumber}" data-side="right" data-key="${utils.escapeHtml(item)}">
          <span class="match-connector" data-right="${i}"></span>
          <span class="ghep-badge">${String.fromCharCode(65 + i)}</span>
          <span class="match-text ghep-text">${content}</span>
        </div>`;
      }).join('');

      const isStudent = mode === 'student';
      const footerBtn = isStudent
        ? `<button class="submit-btn" onclick="StudentApp.submitGhepNoi(${slideNumber})">📤 Nộp đáp án</button>`
        : `<button class="submit-btn" onclick="showCorrectMatches && showCorrectMatches(${slideNumber})">👁️ Xem đáp án</button>`;

      const matchArea = `
        <div class="match-container ghepnoi-wrap" id="matchContainer${slideNumber}">
          <div class="match-left ghep-left">${leftHtml}</div>
          <svg class="match-lines" id="matchLines${slideNumber}"></svg>
          <div class="match-right ghep-right">${rightHtml}</div>
        </div>
        <p class="hint-text" style="color:#64748b;font-size:13px;text-align:center;margin:8px 0 0;">💡 Click trái → click phải để nối</p>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content ghepnoi-slide ${mode}-view">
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
          <div class="slide-content ghepnoi-slide ${mode}-view">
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

      // Enable matching
      this.enableMatching(host, slideNumber);
      return true;
    },

    enableMatching(host, slideNumber) {
      const container = host.querySelector(`#matchContainer${slideNumber}`);
      if (!container) return;

      let selectedLeft = null;
      const matches = new Map();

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

            this.drawLines(container, slideNumber, matches);
            selectedLeft = null;
          }
        });
      });

      container._matches = matches;
    },

    drawLines(container, slideNumber, matches) {
      const svg = container.querySelector(`#matchLines${slideNumber}`);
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

    /**
     * Vẽ đường nối màu xanh/đỏ sau khi reveal đáp án
     * @param {HTMLElement} container - #matchContainer{slideNumber}
     * @param {number} slideNumber
     * @param {Map|null} matchesMap - container._matches (học sinh đã chọn)
     * @param {Array} expectedPairs - [{left, right}] đã normalize
     */
    revealLines(container, slideNumber, matchesMap, expectedPairs) {
      const svg = container.querySelector(`#matchLines${slideNumber}`);
      if (!svg) return;
      svg.innerHTML = '';
      const containerRect = container.getBoundingClientRect();
      const norm = (t) => String(t || '').normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ');

      const _drawLine = (leftItem, rightItem, color, dashed) => {
        if (!leftItem || !rightItem) return;
        const lr = leftItem.getBoundingClientRect();
        const rr = rightItem.getBoundingClientRect();
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', lr.right - containerRect.left);
        line.setAttribute('y1', lr.top + lr.height / 2 - containerRect.top);
        line.setAttribute('x2', rr.left - containerRect.left);
        line.setAttribute('y2', rr.top + rr.height / 2 - containerRect.top);
        line.setAttribute('stroke', color);
        line.setAttribute('stroke-width', '3');
        if (dashed) line.setAttribute('stroke-dasharray', '6,4');
        svg.appendChild(line);
      };

      // Vẽ các đường học sinh đã nối (xanh = đúng, đỏ = sai)
      const drawnCorrect = new Set();
      if (matchesMap && matchesMap.size > 0) {
        matchesMap.forEach((rightValue, leftIdx) => {
          const leftItem = container.querySelector(`.match-left-item[data-idx="${leftIdx}"]`);
          const rightItem = container.querySelector(`.match-right-item[data-value="${CSS.escape(rightValue)}"]`);
          const leftText = norm(leftItem?.dataset?.key || '');
          const rightText = norm(rightValue);
          const isCorrect = expectedPairs.some(p => p.left === leftText && p.right === rightText);
          _drawLine(leftItem, rightItem, isCorrect ? '#10b981' : '#ef4444', false);
          if (isCorrect) drawnCorrect.add(leftText + '|' + rightText);
          // Highlight items
          if (leftItem) leftItem.classList.add(isCorrect ? 'reveal-correct' : 'reveal-wrong');
          if (rightItem) rightItem.classList.add(isCorrect ? 'reveal-correct' : 'reveal-wrong');
        });
      }

      // Vẽ đường đáp án đúng chưa được nối (nét đứt xanh)
      expectedPairs.forEach(pair => {
        if (drawnCorrect.has(pair.left + '|' + pair.right)) return;
        const leftItem = Array.from(container.querySelectorAll('.match-left-item')).find(el => norm(el.dataset.key || '') === pair.left);
        const rightItem = Array.from(container.querySelectorAll('.match-right-item')).find(el => norm(el.dataset.value || '') === pair.right);
        _drawLine(leftItem, rightItem, '#10b981', true);
      });
    },

    getMatches(slideNumber) {
      const container = document.querySelector(`#matchContainer${slideNumber}`);
      return container?._matches ? Object.fromEntries(container._matches) : {};
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('ghepnoi', GhepNoiRenderer);
  window.SlideRenderers?.register('noighep', GhepNoiRenderer);
  window.GhepNoiRenderer = GhepNoiRenderer;

  /**
   * showCorrectMatches(slideNumber) — Hàm toàn cục cho nút "Xem đáp án" ở giáo viên
   * Vẽ đường nối màu xanh/đỏ + hiển thị đáp án chưa nối (nét đứt)
   */
  window.showCorrectMatches = function(slideNumber) {
    const q = window.questions?.[slideNumber - 1];
    const container = document.querySelector(`#matchContainer${slideNumber}`);
    if (!q || !container) return;

    const norm = (t) => String(t || '').normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ');
    const ru = window.SlideRenderUtils || window.SharedUtils;
    const rawPairs = ru?.normalizeOptions?.(q.answer) || (Array.isArray(q.answer) ? q.answer : []);
    const expectedPairs = rawPairs.map(p => {
      const s = String(p || '');
      const idx = s.indexOf('_');
      if (idx < 0) return null;
      return { left: norm(s.slice(0, idx)), right: norm(s.slice(idx + 1)) };
    }).filter(Boolean);

    if (!expectedPairs.length) return;

    container.style.pointerEvents = 'none';
    container.classList.add('revealed');

    const matchesMap = container._matches instanceof Map ? container._matches : null;
    GhepNoiRenderer.revealLines(container, slideNumber, matchesMap, expectedPairs);

    // Feedback
    const fb = document.getElementById('fb' + slideNumber);
    if (fb) {
      let allCorrect = matchesMap && matchesMap.size === expectedPairs.length;
      if (allCorrect && matchesMap) {
        matchesMap.forEach((rightValue, leftIdx) => {
          const leftItem = container.querySelector(`.match-left-item[data-idx="${leftIdx}"]`);
          const leftText = norm(leftItem?.dataset?.key || '');
          if (!expectedPairs.some(p => p.left === leftText && p.right === norm(rightValue))) {
            allCorrect = false;
          }
        });
      } else { allCorrect = false; }
      fb.innerHTML = allCorrect
        ? '<span style="color:#10b981;font-weight:700">✓ Tất cả đúng</span>'
        : '<span style="color:#ef4444;font-weight:700">✗ Xem đáp án (đường nét đứt)</span>';
    }
  };
})();
