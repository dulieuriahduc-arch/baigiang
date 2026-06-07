/**
 * Slide Renderer - BinhChonSao (Bình chọn sao / Star Rating)
 * Structure: Title → 2-column layout (Content | Star Rating)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const BinhChonSaoRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const maxStars = q.maxStars || q.max || 5;
      const slideNumber = opts?.slideNumber || 1;

      // Sử dụng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      const starsHtml = Array.from({ length: maxStars }, (_, i) => 
        `<span class="star" data-star="${i + 1}">☆</span>`
      ).join('');

      if (mode === 'student') {
        const ratingArea = `
          <div class="star-rating-container">
            <div class="star-rating" id="starRating${slideNumber}" data-value="0">${starsHtml}</div>
            <div class="star-label" id="starLabel${slideNumber}">Chọn số sao</div>
          </div>`;

        if (hasContent) {
          host.innerHTML = `
            <div class="slide-content binhchonsao-slide student-view">
              ${titleHtml}
              <div class="question-layout-2col">
                <div class="question-content-col">
                  ${contentHtml}
                </div>
                <div class="question-options-col">
                  <div class="options-scroll">
                    ${ratingArea}
                  </div>
                  <div class="question-footer">
                    <span class="feedback" id="fb${slideNumber}"></span>
                    <button class="submit-btn" onclick="StudentApp.submitStarVote(${slideNumber})">📤 Gửi đánh giá</button>
                  </div>
                </div>
              </div>
            </div>
          `;
        } else {
          host.innerHTML = `
            <div class="slide-content binhchonsao-slide student-view">
              ${titleHtml}
              <div class="question-options-col" style="flex:1;">
                <div class="options-scroll">
                  ${ratingArea}
                </div>
                <div class="question-footer">
                  <span class="feedback" id="fb${slideNumber}"></span>
                  <button class="submit-btn" onclick="StudentApp.submitStarVote(${slideNumber})">📤 Gửi đánh giá</button>
                </div>
              </div>
            </div>
          `;
        }
        try { utils.mountQuestionCanvasScale(host); } catch (_) {}
        this.bindStarEvents(host, slideNumber);
      } else {
        // Teacher mode
        const summaryPanel = `
          <div class="star-summary-panel" id="starVoteSummary${slideNumber}" style="flex:1;min-height:0;border-radius:8px;border:1px solid rgba(226,232,240,0.12);background:rgba(15,23,42,0.55);padding:12px;overflow:auto;">
            <div style="text-align:center;color:#94a3b8;padding:16px;">Chờ học sinh đánh giá...</div>
          </div>`;

        if (hasContent) {
          host.innerHTML = `
            <div class="slide-content binhchonsao-slide teacher-view">
              ${titleHtml}
              <div class="question-layout-2col">
                <div class="question-content-col">
                  ${contentHtml}
                </div>
                <div class="question-options-col">
                  <div class="options-scroll">
                    ${summaryPanel}
                  </div>
                  <div class="question-footer">
                    <span style="font-size:12px;color:#94a3b8;">Tối đa: ${maxStars} sao • Realtime</span>
                  </div>
                </div>
              </div>
            </div>
          `;
        } else {
          host.innerHTML = `
            <div class="slide-content binhchonsao-slide teacher-view">
              ${titleHtml}
              <div class="question-options-col" style="flex:1;">
                <div class="options-scroll">
                  ${summaryPanel}
                </div>
                <div class="question-footer">
                  <span style="font-size:12px;color:#94a3b8;">Tối đa: ${maxStars} sao • Realtime</span>
                </div>
              </div>
            </div>
          `;
        }
        try { utils.mountQuestionCanvasScale(host); } catch (_) {}
      }

      return true;
    },

    bindStarEvents(host, slideNumber) {
      const container = host.querySelector(`#starRating${slideNumber}`);
      const label = host.querySelector(`#starLabel${slideNumber}`);
      if (!container) return;

      const stars = container.querySelectorAll('.star');
      const labels = ['Rất tệ', 'Tệ', 'Bình thường', 'Tốt', 'Tuyệt vời'];

      stars.forEach((star, idx) => {
        // Hover
        star.addEventListener('mouseenter', () => {
          this.highlightStars(stars, idx + 1);
          if (label) label.textContent = labels[idx] || `${idx + 1} sao`;
        });

        // Click
        star.addEventListener('click', () => {
          container.dataset.value = idx + 1;
          this.highlightStars(stars, idx + 1, true);
          if (label) label.textContent = labels[idx] || `${idx + 1} sao`;
        });
      });

      // Mouse leave - restore selected
      container.addEventListener('mouseleave', () => {
        const selected = parseInt(container.dataset.value) || 0;
        this.highlightStars(stars, selected, true);
        if (label) {
          label.textContent = selected > 0 ? (labels[selected - 1] || `${selected} sao`) : 'Chọn số sao';
        }
      });
    },

    highlightStars(stars, count, permanent = false) {
      stars.forEach((star, idx) => {
        if (idx < count) {
          star.textContent = '★';
          star.classList.add('active');
          if (permanent) star.classList.add('selected');
        } else {
          star.textContent = '☆';
          star.classList.remove('active');
          if (permanent) star.classList.remove('selected');
        }
      });
    },

    // Lấy giá trị đã chọn
    getValue(slideNumber) {
      const container = document.querySelector(`#starRating${slideNumber}`);
      return parseInt(container?.dataset.value) || 0;
    },

    // Cập nhật summary cho teacher
    updateSummary(slideNumber, votes) {
      const summary = document.querySelector(`#starSummary${slideNumber}`);
      if (!summary || !Array.isArray(votes)) return;

      const total = votes.length;
      const sum = votes.reduce((a, b) => a + b, 0);
      const avg = total > 0 ? (sum / total).toFixed(1) : 0;

      // Count by star
      const counts = [0, 0, 0, 0, 0];
      votes.forEach(v => {
        if (v >= 1 && v <= 5) counts[v - 1]++;
      });

      // Update average
      const avgValue = summary.querySelector('.avg-value');
      const avgStars = summary.querySelector('.avg-stars');
      if (avgValue) avgValue.textContent = avg;
      if (avgStars) {
        const fullStars = Math.floor(avg);
        avgStars.textContent = '★'.repeat(fullStars) + '☆'.repeat(5 - fullStars);
      }

      // Update bars
      const bars = summary.querySelectorAll('.rating-bar');
      bars.forEach((bar, idx) => {
        const starCount = 5 - idx;
        const count = counts[starCount - 1];
        const percent = total > 0 ? (count / total * 100) : 0;

        const fill = bar.querySelector('.bar-fill');
        const countEl = bar.querySelector('.bar-count');
        if (fill) fill.style.width = `${percent}%`;
        if (countEl) countEl.textContent = count;
      });

      // Update total
      const totalEl = summary.querySelector('.total-votes strong');
      if (totalEl) totalEl.textContent = total;
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('binhchonsao', BinhChonSaoRenderer);
  window.SlideRenderers?.register('starvote', BinhChonSaoRenderer); // Alias
  window.BinhChonSaoRenderer = BinhChonSaoRenderer;
})();
