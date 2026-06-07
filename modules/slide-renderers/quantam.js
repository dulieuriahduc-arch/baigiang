/**
 * Slide Renderer - QuanTam (Word Cloud)
 * Structure: Title → 2-column layout (Content | Word Cloud)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const QuanTamRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || q.question || '';
      const url = q.url || q.image || q.media || '';
      const slideNumber = opts?.slideNumber || 1;
      const maxLength = q.maxLength || 50;

      if (mode === 'student') {
        return this.renderStudent(host, q, slideNumber, { text, url, maxLength });
      } else {
        return this.renderTeacher(host, q, slideNumber, { text, url });
      }
    },

    renderStudent(host, q, slideNumber, opts) {
      const { maxLength } = opts;

      // Sử dụng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      const inputArea = `
        <div class="quantam-input-container">
          <input type="text" class="quantam-input" id="quantam${slideNumber}" placeholder="Nhập từ khóa..." maxlength="${maxLength}">
          <button class="quantam-submit-btn" id="quantamSubmitBtn${slideNumber}">☁️ Gửi</button>
        </div>
        <div class="quantam-cloud" id="quanTamCloud${slideNumber}">
          <div class="quantam-empty">Chờ các bạn gửi từ khóa...</div>
        </div>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content quantam-slide student-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${inputArea}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content quantam-slide student-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${inputArea}
              </div>
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      this.bindStudentEvents(host, slideNumber);
      return true;
    },

    renderTeacher(host, q, slideNumber, opts) {
      const title = q.title || 'Quan Tâm';
      const titleHtml = `<div class="question-title">☁️ ${utils.escapeHtml(title)}</div>`;

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      const cloudArea = `
        <div class="quantam-cloud-wrapper" id="quantamCloudWrapper${slideNumber}" style="flex:1;min-height:0;display:flex;flex-direction:column;">
          <div class="quantam-cloud large" id="quanTamCloud${slideNumber}" style="flex:1;">
            <div class="quantam-empty">Chờ học sinh gửi từ khóa...</div>
          </div>
        </div>`;

      const statsFooter = `
        <div class="question-footer">
          <span class="quantam-teacher-stats" id="quantamStats${slideNumber}" style="font-size:12px;color:#94a3b8;">
            Tổng: <strong>0</strong> | Khác nhau: <strong>0</strong>
          </span>
          <button class="btn-expand" onclick="toggleQuantamFullscreen && toggleQuantamFullscreen(${slideNumber})" title="Phóng to">⛶ Phóng to</button>
        </div>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content quantam-slide teacher-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${cloudArea}
                </div>
                ${statsFooter}
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content quantam-slide teacher-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${cloudArea}
              </div>
              ${statsFooter}
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      this.bindTeacherEvents(host, slideNumber);
      return true;
    },

    bindStudentEvents(host, slideNumber) {
      const input = host.querySelector(`#quantam${slideNumber}`);
      const submitBtn = host.querySelector(`#quantamSubmitBtn${slideNumber}`);

      if (input) {
        input.addEventListener('keypress', (e) => {
          if (e.key === 'Enter') {
            this.submitQuantam(slideNumber);
          }
        });
      }

      if (submitBtn) {
        submitBtn.addEventListener('click', () => {
          this.submitQuantam(slideNumber);
        });
      }
    },

    bindTeacherEvents(host, slideNumber) {
      const fullscreenBtn = host.querySelector(`#quantamFullscreenBtn${slideNumber}`);
      const root = host.querySelector(`#quantamTeacherRoot${slideNumber}`);

      if (fullscreenBtn && root) {
        fullscreenBtn.addEventListener('click', () => {
          this.toggleFullscreen(slideNumber);
        });
      }
    },

    toggleFullscreen(slideNumber) {
      const root = document.querySelector(`#quantamTeacherRoot${slideNumber}`);
      const btn = document.querySelector(`#quantamFullscreenBtn${slideNumber}`);
      if (!root) return;

      const isFullscreen = root.classList.toggle('quantam-fullscreen');
      if (btn) btn.textContent = isFullscreen ? '⛶' : '⛶';
      if (btn) btn.title = isFullscreen ? 'Thu nhỏ' : 'Phóng to 100%';

      // Re-render cloud after resize
      setTimeout(() => {
        const cloud = document.querySelector(`#quanTamCloud${slideNumber}`);
        if (cloud && window.renderQuanTamCloud) {
          window.renderQuanTamCloud(slideNumber);
        }
      }, 100);
    },

    submitQuantam(slideNumber) {
      const input = document.querySelector(`#quantam${slideNumber}`);
      const value = input?.value.trim();
      
      if (!value) return;

      if (window.StudentApp?.submitQuantam) {
        window.StudentApp.submitQuantam(slideNumber);
      } else if (window.socket) {
        window.socket.emit('submitQuanTam', { slideNumber, text: value });
      }

      if (input) input.value = '';
    },

    // Cập nhật word cloud từ counts object { phrase: count }
    updateCloud(slideNumber, counts) {
      const cloud = document.querySelector(`#quanTamCloud${slideNumber}`);
      const stats = document.querySelector(`#quantamStats${slideNumber}`);
      if (!cloud) return;

      const items = Object.entries(counts || {})
        .filter(([k, v]) => String(k || '').trim() && Number(v) > 0)
        .sort((a, b) => b[1] - a[1]);

      if (!items.length) {
        cloud.innerHTML = '<div class="quantam-empty">Chờ học sinh gửi từ khóa...</div>';
        if (stats) stats.innerHTML = '<span class="stats-total">Tổng: <strong>0</strong> từ khóa</span>';
        return;
      }

      const totalCount = items.reduce((sum, [, v]) => sum + v, 0);
      const max = Math.max(...items.map(([, v]) => Number(v)));
      const min = Math.min(...items.map(([, v]) => Number(v)));
      
      const norm = (v) => max === min ? 0.6 : (v - min) / (max - min);
      const fontSize = (v) => Math.round(18 + norm(v) * 64);
      const fontWeight = (v) => Math.round(650 + norm(v) * 250);
      const colorByWeight = (v) => {
        const t = norm(v);
        const jitter = (Math.random() * 24) - 12;
        const hue = Math.round(210 - t * 170 + jitter);
        return `hsl(${hue} 88% ${Math.round(60 + t * 12)}%)`;
      };
      const angle = () => {
        const a = (Math.random() * 180) - 90;
        const bias = Math.random();
        return Math.round(a * (bias < 0.55 ? 0.4 : 1.0));
      };

      cloud.style.position = 'relative';
      cloud.style.overflow = 'hidden';
      cloud.innerHTML = '';

      const W = Math.max(1, cloud.clientWidth || 960);
      const H = Math.max(1, cloud.clientHeight || 520);
      const placed = [];
      const maxItems = 90;

      const intersects = (r1, r2) => !(
        r2.x > r1.x + r1.w || r2.x + r2.w < r1.x ||
        r2.y > r1.y + r1.h || r2.y + r2.h < r1.y
      );

      const tryPlace = (el, tries = 70) => {
        const rect0 = el.getBoundingClientRect();
        const w0 = Math.ceil(rect0.width);
        const h0 = Math.ceil(rect0.height);
        const cx = W / 2, cy = H / 2;

        for (let i = 0; i < tries; i++) {
          const t = i / Math.max(1, tries - 1);
          const radius = Math.min(W, H) * (0.05 + t * 0.48);
          const theta = Math.random() * Math.PI * 2;
          const x = Math.round(cx + Math.cos(theta) * radius - w0 / 2);
          const y = Math.round(cy + Math.sin(theta) * radius - h0 / 2);

          const r = { x, y, w: w0, h: h0 };
          if (r.x < 6 || r.y < 6 || r.x + r.w > W - 6 || r.y + r.h > H - 6) continue;
          if (placed.some(p => intersects(p, r))) continue;
          placed.push(r);
          el.style.left = x + 'px';
          el.style.top = y + 'px';
          return true;
        }
        return false;
      };

      const list = items.slice(0, maxItems);
      for (const [text, count] of list) {
        const fs = fontSize(count);
        const fw = fontWeight(count);
        const rot = angle();
        const col = colorByWeight(count);

        const el = document.createElement('div');
        el.className = 'qt-word';
        el.textContent = text;
        el.style.cssText = `
          position: absolute;
          left: 0; top: 0;
          transform: rotate(${rot}deg);
          transform-origin: center center;
          white-space: nowrap;
          user-select: none;
          font-size: ${fs}px;
          font-weight: ${fw};
          line-height: 1.05;
          color: ${col};
          text-shadow: 0 2px 10px rgba(0,0,0,0.25);
          opacity: 0.98;
        `;

        cloud.appendChild(el);

        let ok = tryPlace(el, 80);
        if (!ok) {
          el.style.fontSize = Math.max(14, Math.round(fs * 0.78)) + 'px';
          ok = tryPlace(el, 60);
        }

        if (!ok) {
          const rect = el.getBoundingClientRect();
          const ww = Math.ceil(rect.width);
          const hh = Math.ceil(rect.height);
          const x = Math.max(6, Math.min(W - ww - 6, Math.round(Math.random() * (W - ww))));
          const y = Math.max(6, Math.min(H - hh - 6, Math.round(H * 0.70 + Math.random() * (H * 0.25) - hh / 2)));
          el.style.left = x + 'px';
          el.style.top = y + 'px';
        }
      }

      if (stats) {
        stats.innerHTML = `
          <span class="stats-total">Tổng: <strong>${totalCount}</strong> từ khóa</span>
          <span class="stats-unique">| <strong>${items.length}</strong> từ khác nhau</span>
        `;
      }
    },

    getValue(slideNumber) {
      const input = document.querySelector(`#quantam${slideNumber}`);
      return input?.value.trim() || '';
    },

    clearInput(slideNumber) {
      const input = document.querySelector(`#quantam${slideNumber}`);
      if (input) input.value = '';
    }
  };

  // CSS cho fullscreen mode
  if (!document.getElementById('quantam-fullscreen-styles')) {
    const style = document.createElement('style');
    style.id = 'quantam-fullscreen-styles';
    style.textContent = `
      .quantam-teacher-root {
        display: flex;
        flex-direction: column;
        height: 100%;
        transition: all 0.3s ease;
      }
      .quantam-teacher-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 16px;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        border-radius: 12px 12px 0 0;
      }
      .quantam-teacher-title {
        font-size: 1.25rem;
        font-weight: 700;
        color: #fff;
      }
      .quantam-teacher-controls {
        display: flex;
        gap: 8px;
      }
      .quantam-fullscreen-btn {
        width: 36px;
        height: 36px;
        border: none;
        border-radius: 8px;
        background: rgba(255,255,255,0.2);
        color: #fff;
        font-size: 18px;
        cursor: pointer;
        transition: all 0.2s;
      }
      .quantam-fullscreen-btn:hover {
        background: rgba(255,255,255,0.3);
        transform: scale(1.1);
      }
      .quantam-cloud-wrapper {
        flex: 1;
        min-height: 300px;
        position: relative;
        background: linear-gradient(180deg, #1a1a2e 0%, #16213e 100%);
        border-radius: 0 0 12px 12px;
        overflow: hidden;
      }
      .quantam-cloud {
        position: absolute;
        inset: 0;
        padding: 20px;
      }
      .quantam-teacher-stats {
        display: flex;
        gap: 12px;
        padding: 12px 16px;
        background: #f8fafc;
        border-radius: 0 0 12px 12px;
        font-size: 0.95rem;
        color: #475569;
      }
      .quantam-teacher-stats strong {
        color: #3b82f6;
      }
      .quantam-empty {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        color: #9ca3af;
        font-weight: 600;
        font-size: 1.1rem;
      }
      
      /* Fullscreen mode */
      .quantam-fullscreen {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        z-index: 9999 !important;
        border-radius: 0 !important;
        background: #1a1a2e;
      }
      .quantam-fullscreen .quantam-teacher-header {
        border-radius: 0;
      }
      .quantam-fullscreen .quantam-cloud-wrapper {
        border-radius: 0;
      }
      .quantam-fullscreen .quantam-teacher-stats {
        border-radius: 0;
      }
      .quantam-fullscreen .quantam-cloud {
        padding: 40px;
      }
      
      /* Student view styles */
      .quantam-slide.student-view {
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding: 20px;
      }
      .quantam-header {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .quantam-icon {
        font-size: 2rem;
      }
      .quantam-title {
        margin: 0;
        font-size: 1.5rem;
        color: #1e293b;
      }
      .quantam-input-container {
        display: flex;
        gap: 12px;
        max-width: 500px;
      }
      .quantam-input {
        flex: 1;
        padding: 12px 16px;
        font-size: 1rem;
        border: 2px solid #e2e8f0;
        border-radius: 12px;
        outline: none;
        transition: border-color 0.2s;
      }
      .quantam-input:focus {
        border-color: #3b82f6;
      }
      .quantam-submit-btn {
        padding: 12px 24px;
        font-size: 1rem;
        font-weight: 600;
        color: #fff;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        border: none;
        border-radius: 12px;
        cursor: pointer;
        transition: transform 0.2s, box-shadow 0.2s;
      }
      .quantam-submit-btn:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
      }
    `;
    document.head.appendChild(style);
  }

  window.SlideRenderers?.register('quantam', QuanTamRenderer);
  window.SlideRenderers?.register('wordcloud', QuanTamRenderer);
  window.QuanTamRenderer = QuanTamRenderer;
})();
