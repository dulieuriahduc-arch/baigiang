/**
 * Slide Renderer - Peergrade (Chấm điểm bạn bè)
 * Structure: Title → 2-column layout (Content | Grading Area)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const PeergradeRenderer = {
    render(host, slide, opts) {
      const q = slide || {};
      const mode = opts?.mode || 'student';
      const slideNumber = opts?.slideNumber || 1;
      const criteria = q.criteria || [];

      const title = q.title || 'Chấm điểm bài làm';
      const titleHtml = `<div class="question-title">👥 ${utils.escapeHtml(title)}</div>`;

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      if (mode === 'student') {
        const waitingArea = `
          <div class="peergrade-container" id="peergrade${slideNumber}">
            <div class="waiting-state" style="text-align:center;padding:20px;">
              <span style="font-size:48px;">👥</span>
              <p style="color:#94a3b8;margin-top:12px;">Chờ giáo viên phát bài để chấm...</p>
            </div>
          </div>`;

        if (hasContent) {
          host.innerHTML = `
            <div class="slide-content peergrade-slide student-view">
              ${titleHtml}
              <div class="question-layout-2col">
                <div class="question-content-col">
                  ${contentHtml}
                </div>
                <div class="question-options-col">
                  <div class="options-scroll">
                    ${waitingArea}
                  </div>
                </div>
              </div>
            </div>
          `;
        } else {
          host.innerHTML = `
            <div class="slide-content peergrade-slide student-view">
              ${titleHtml}
              <div class="question-options-col" style="flex:1;">
                <div class="options-scroll">
                  ${waitingArea}
                </div>
              </div>
            </div>
          `;
        }
      } else {
        // Teacher view
        const criteriaHtml = criteria.length > 0 ? `
          <div class="peergrade-criteria" style="margin-bottom:12px;">
            <h4 style="font-size:14px;color:#e2e8f0;margin:0 0 8px;">Tiêu chí chấm:</h4>
            <ul style="margin:0;padding-left:20px;color:#94a3b8;font-size:13px;">
              ${criteria.map(c => `<li>${utils.escapeHtml(c.name || c)}: ${c.maxScore || 10}đ</li>`).join('')}
            </ul>
          </div>
        ` : '';

        const resultsArea = `
          ${criteriaHtml}
          <div class="peergrade-results" id="peergradeResults${slideNumber}" style="flex:1;min-height:0;overflow:auto;background:rgba(15,23,42,0.55);border-radius:8px;padding:12px;">
            <div class="empty-state" style="text-align:center;color:#94a3b8;padding:16px;">Chưa có kết quả</div>
          </div>`;

        if (hasContent) {
          host.innerHTML = `
            <div class="slide-content peergrade-slide teacher-view">
              ${titleHtml}
              <div class="question-layout-2col">
                <div class="question-content-col">
                  ${contentHtml}
                </div>
                <div class="question-options-col">
                  <div class="options-scroll">
                    ${resultsArea}
                  </div>
                  <div class="question-footer">
                    <button class="submit-btn" onclick="PeergradeRenderer.distributeWorks(${slideNumber})">📤 Phát bài</button>
                    <button class="submit-btn" onclick="PeergradeRenderer.collectGrades(${slideNumber})">📥 Thu điểm</button>
                  </div>
                </div>
              </div>
            </div>
          `;
        } else {
          host.innerHTML = `
            <div class="slide-content peergrade-slide teacher-view">
              ${titleHtml}
              <div class="question-options-col" style="flex:1;">
                <div class="options-scroll">
                  ${resultsArea}
                </div>
                <div class="question-footer">
                  <button class="submit-btn" onclick="PeergradeRenderer.distributeWorks(${slideNumber})">📤 Phát bài</button>
                  <button class="submit-btn" onclick="PeergradeRenderer.collectGrades(${slideNumber})">📥 Thu điểm</button>
                </div>
              </div>
            </div>
          `;
        }
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      return true;
    },

    // Hiển thị bài cần chấm cho student
    showWorkToGrade(slideNumber, work) {
      const container = document.querySelector(`#peergrade${slideNumber}`);
      if (!container || !work) return;

      const criteria = work.criteria || [];

      container.innerHTML = `
        <div class="work-to-grade">
          <div class="work-header">
            <span class="work-label">Bài làm của: ${work.anonymous ? 'Ẩn danh' : utils.escapeHtml(work.studentName || 'Học sinh')}</span>
          </div>
          <div class="work-content">
            ${work.type === 'essay' ? `<div class="essay-content">${utils.escapeHtml(work.content || '')}</div>` : ''}
            ${work.type === 'upload' && work.url ? `<div class="upload-preview">${utils.renderMedia(work.url, 400)}</div>` : ''}
            ${work.type === 'image' && work.url ? `<img src="${utils.escapeHtml(work.url)}" style="max-width:100%; border-radius:8px;">` : ''}
          </div>
          
          <div class="grading-form">
            <h4>📝 Chấm điểm</h4>
            ${criteria.length > 0 ? criteria.map((c, i) => `
              <div class="criteria-row">
                <label>${utils.escapeHtml(c.name || `Tiêu chí ${i + 1}`)}</label>
                <div class="score-input">
                  <input type="range" min="0" max="${c.maxScore || 10}" value="0" name="criteria${i}">
                  <span class="score-value">0</span>/${c.maxScore || 10}
                </div>
              </div>
            `).join('') : `
              <div class="total-score-row">
                <label>Điểm tổng</label>
                <input type="number" min="0" max="10" value="" name="totalScore" placeholder="0-10">
              </div>
            `}
            
            <div class="feedback-row">
              <label>Nhận xét (tùy chọn)</label>
              <textarea name="feedback" rows="3" placeholder="Nhận xét cho bạn..."></textarea>
            </div>
            
            <button class="submit-grade-btn" onclick="PeergradeRenderer.submitGrade(${slideNumber})">✅ Gửi điểm</button>
          </div>
        </div>
      `;

      // Bind range input events
      container.querySelectorAll('input[type="range"]').forEach(input => {
        const valueSpan = input.parentElement.querySelector('.score-value');
        input.addEventListener('input', () => {
          if (valueSpan) valueSpan.textContent = input.value;
        });
      });
    },

    submitGrade(slideNumber) {
      const container = document.querySelector(`#peergrade${slideNumber}`);
      if (!container) return;

      const scores = {};
      container.querySelectorAll('input[type="range"], input[type="number"]').forEach(input => {
        scores[input.name] = parseFloat(input.value) || 0;
      });

      const feedback = container.querySelector('textarea[name="feedback"]')?.value || '';

      // Emit to server
      if (window.StudentSocket) {
        window.StudentSocket.emit('peergrade:submit', {
          slideNumber,
          scores,
          feedback
        });
      }

      // Show confirmation
      container.innerHTML = `
        <div class="grade-submitted">
          <span style="font-size:48px;">✅</span>
          <p>Đã gửi điểm thành công!</p>
        </div>
      `;
    },

    distributeWorks(slideNumber) {
      if (window.socket) {
        window.socket.emit('peergrade:distribute', { slideNumber });
      }
    },

    collectGrades(slideNumber) {
      if (window.socket) {
        window.socket.emit('peergrade:collect', { slideNumber });
      }
    },

    updateResults(slideNumber, results) {
      const container = document.querySelector(`#peergradeResults${slideNumber} .results-list`);
      if (!container || !Array.isArray(results)) return;

      if (results.length === 0) {
        container.innerHTML = '<div class="empty-state"><p>Chưa có kết quả</p></div>';
        return;
      }

      container.innerHTML = results.map(r => `
        <div class="result-item">
          <span class="student-name">${utils.escapeHtml(r.studentName || 'Học sinh')}</span>
          <span class="avg-score">${r.averageScore?.toFixed(1) || '--'} điểm</span>
          <span class="graders-count">(${r.gradersCount || 0} người chấm)</span>
        </div>
      `).join('');
    }
  };

  // Đăng ký
  window.SlideRenderers?.register('peergrade', PeergradeRenderer);
  window.SlideRenderers?.register('rubric', PeergradeRenderer); // Alias
  window.PeergradeRenderer = PeergradeRenderer;
})();
