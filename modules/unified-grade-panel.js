/**
 * Unified Grade Panel - Module chấm bài thống nhất
 * Dùng chung cho: essay, upload, paint, mindmap, camera, control
 * Version: 1.0.0 - 2026-01-29
 * 
 * Cách sử dụng:
 *   UnifiedGradePanel.open({
 *     source: 'paint' | 'essay' | 'upload' | 'mindmap' | 'camera' | 'control',
 *     slideNumber: number,
 *     studentName: string,
 *     content: { type, data, previewUrl, filename }
 *   });
 */
(function() {
  'use strict';

  const UnifiedGradePanel = {
    version: '1.0.0',
    panel: null,
    currentData: null,

    /**
     * Mở panel chấm bài
     */
    open(opts) {
      this.currentData = opts;
      this.ensurePanel();
      this.render(opts);
      this.panel.style.display = '';
    },

    /**
     * Đóng panel
     */
    close() {
      if (this.panel) {
        this.panel.style.display = 'none';
      }
      this.currentData = null;
    },

    /**
     * Đảm bảo panel tồn tại
     */
    ensurePanel() {
      if (this.panel) return;

      const panel = document.createElement('div');
      panel.id = 'unifiedGradePanel';
      panel.style.cssText = [
        'position:fixed',
        'top:50%',
        'left:50%',
        'transform:translate(-50%,-50%)',
        'width:90vw',
        'max-width:900px',
        'height:85vh',
        'max-height:700px',
        'background:rgba(15,23,42,0.98)',
        'border-radius:16px',
        'border:1px solid rgba(148,163,184,0.3)',
        'box-shadow:0 25px 50px rgba(0,0,0,0.5)',
        'z-index:20000',
        'display:none',
        'overflow:hidden',
        'backdrop-filter:blur(12px)'
      ].join(';');

      // Header
      const header = document.createElement('div');
      header.id = 'unifiedGradeHeader';
      header.style.cssText = [
        'height:48px',
        'display:flex',
        'align-items:center',
        'justify-content:space-between',
        'padding:0 16px',
        'background:linear-gradient(135deg,#1e293b,#334155)',
        'border-bottom:1px solid rgba(148,163,184,0.2)',
        'cursor:move',
        'user-select:none'
      ].join(';');

      const title = document.createElement('div');
      title.id = 'unifiedGradeTitle';
      title.style.cssText = 'font-weight:700; font-size:15px; color:#e5e7eb;';
      title.textContent = '✏️ Chấm bài';

      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex; gap:12px; align-items:center;';

      // Nút phóng to
      const maxBtn = document.createElement('button');
      maxBtn.textContent = '▢';
      maxBtn.title = 'Phóng to/thu nhỏ';
      maxBtn.style.cssText = 'background:transparent; border:0; color:#e5e7eb; cursor:pointer; font-size:16px;';
      maxBtn.onclick = () => this.toggleMaximize();

      // Nút đóng
      const closeBtn = document.createElement('button');
      closeBtn.textContent = '✖';
      closeBtn.title = 'Đóng';
      closeBtn.style.cssText = 'background:transparent; border:0; color:#e5e7eb; cursor:pointer; font-size:16px;';
      closeBtn.onclick = () => this.close();

      actions.appendChild(maxBtn);
      actions.appendChild(closeBtn);
      header.appendChild(title);
      header.appendChild(actions);

      // Body - 2 cột
      const body = document.createElement('div');
      body.id = 'unifiedGradeBody';
      body.style.cssText = [
        'display:flex',
        'flex:1',
        'height:calc(100% - 48px)',
        'overflow:hidden'
      ].join(';');

      // Cột trái - Preview bài làm
      const leftCol = document.createElement('div');
      leftCol.id = 'unifiedGradePreview';
      leftCol.style.cssText = [
        'flex:6',
        'min-width:0',
        'background:#0f172a',
        'overflow:auto',
        'padding:16px',
        'display:flex',
        'flex-direction:column',
        'align-items:center',
        'justify-content:center'
      ].join(';');

      // Cột phải - Form chấm điểm
      const rightCol = document.createElement('div');
      rightCol.id = 'unifiedGradeForm';
      rightCol.style.cssText = [
        'flex:4',
        'min-width:280px',
        'background:#1e293b',
        'padding:20px',
        'overflow-y:auto',
        'display:flex',
        'flex-direction:column',
        'gap:16px'
      ].join(';');

      body.appendChild(leftCol);
      body.appendChild(rightCol);
      panel.appendChild(header);
      panel.appendChild(body);

      // Drag support
      this.setupDrag(header, panel);

      document.body.appendChild(panel);
      this.panel = panel;
    },

    /**
     * Render nội dung panel
     */
    render(opts) {
      const { source, slideNumber, studentName, content } = opts;
      const title = document.getElementById('unifiedGradeTitle');
      const preview = document.getElementById('unifiedGradePreview');
      const form = document.getElementById('unifiedGradeForm');

      // Title
      const sourceLabels = {
        paint: '🎨 Chấm bài vẽ',
        essay: '📝 Chấm tự luận',
        upload: '📁 Chấm file nộp',
        mindmap: '🧠 Chấm sơ đồ tư duy',
        camera: '📸 Chấm ảnh chụp',
        control: '🎮 Chấm từ Control'
      };
      if (title) {
        title.textContent = `${sourceLabels[source] || '✏️ Chấm bài'} • ${studentName} • Slide ${slideNumber}`;
      }

      // Preview content
      if (preview) {
        preview.innerHTML = this.renderPreview(source, content);
      }

      // Form chấm điểm
      if (form) {
        form.innerHTML = this.renderForm(opts);
        this.bindFormEvents(opts);
      }
    },

    /**
     * Render preview theo loại nguồn
     */
    renderPreview(source, content) {
      if (!content) {
        return '<div style="color:#64748b; text-align:center;">Không có nội dung</div>';
      }

      const { type, data, previewUrl, filename } = content;

      // Xử lý theo loại nguồn
      if (source === 'essay') {
        return `
          <div style="width:100%; max-width:700px; background:#fff; border-radius:12px; padding:24px; color:#1e293b; font-size:15px; line-height:1.8; white-space:pre-wrap; box-shadow:0 4px 12px rgba(0,0,0,0.15);">
            ${this.esc(data || 'Không có nội dung')}
          </div>
        `;
      }

      if (source === 'paint' || source === 'camera') {
        return `
          <div style="text-align:center; width:100%;">
            <img src="${this.esc(previewUrl || data)}" 
                 style="max-width:100%; max-height:calc(85vh - 150px); object-fit:contain; border-radius:12px; box-shadow:0 4px 20px rgba(0,0,0,0.3);"
                 onerror="this.style.display='none'; this.nextElementSibling.style.display='block';">
            <div style="display:none; color:#ef4444; padding:20px;">Không thể tải ảnh</div>
          </div>
        `;
      }

      if (source === 'upload') {
        const ext = String(filename || '').split('.').pop().toLowerCase();
        const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext);
        const isVideo = ['mp4', 'webm', 'mov', 'avi'].includes(ext);
        const isAudio = ['mp3', 'wav', 'ogg', 'm4a'].includes(ext);
        const isPdf = ext === 'pdf';

        if (isImage) {
          return `
            <div style="text-align:center; width:100%;">
              <img src="${this.esc(previewUrl || data)}" 
                   style="max-width:100%; max-height:calc(85vh - 150px); object-fit:contain; border-radius:12px; box-shadow:0 4px 20px rgba(0,0,0,0.3);">
            </div>
          `;
        }
        if (isVideo) {
          return `
            <video controls style="max-width:100%; max-height:calc(85vh - 150px); border-radius:12px;">
              <source src="${this.esc(previewUrl || data)}" type="video/${ext === 'mov' ? 'mp4' : ext}">
            </video>
          `;
        }
        if (isAudio) {
          return `
            <div style="text-align:center; padding:40px;">
              <div style="font-size:60px; margin-bottom:20px;">🎵</div>
              <audio controls style="width:100%; max-width:400px;">
                <source src="${this.esc(previewUrl || data)}" type="audio/${ext === 'm4a' ? 'mp4' : ext}">
              </audio>
              <div style="color:#94a3b8; margin-top:12px;">${this.esc(filename)}</div>
            </div>
          `;
        }
        if (isPdf) {
          return `
            <iframe src="${this.esc(previewUrl || data)}" 
                    style="width:100%; height:calc(85vh - 120px); border:none; border-radius:8px;"></iframe>
          `;
        }
        // File khác
        return `
          <div style="text-align:center; padding:40px;">
            <div style="font-size:60px; margin-bottom:20px;">📄</div>
            <div style="color:#e5e7eb; font-size:16px; font-weight:600;">${this.esc(filename)}</div>
            <a href="${this.esc(previewUrl || data)}" download 
               style="display:inline-block; margin-top:16px; padding:12px 24px; background:#3b82f6; color:white; border-radius:8px; text-decoration:none; font-weight:600;">
              📥 Tải về
            </a>
          </div>
        `;
      }

      if (source === 'mindmap') {
        return `
          <div style="width:100%; height:100%; display:flex; align-items:center; justify-content:center;">
            <div id="unifiedMindmapPreview" style="width:100%; height:100%; min-height:400px; background:#fff; border-radius:12px;"></div>
          </div>
        `;
      }

      return `<div style="color:#64748b;">Không hỗ trợ xem trước loại này</div>`;
    },

    /**
     * Render form chấm điểm
     */
    renderForm(opts) {
      const { studentName, slideNumber, existingScore, existingComment, existingRating, maxScore } = opts;
      const max = Number(maxScore) || 10;
      const score = existingScore !== undefined ? existingScore : '';
      const comment = existingComment || '';
      const rating = existingRating || 0;

      return `
        <!-- Thông tin học sinh -->
        <div style="text-align:center; padding-bottom:16px; border-bottom:1px solid rgba(148,163,184,0.2);">
          <div style="font-size:24px; margin-bottom:8px;">👤</div>
          <div style="font-size:18px; font-weight:700; color:#e5e7eb;">${this.esc(studentName)}</div>
          <div style="font-size:13px; color:#94a3b8; margin-top:4px;">Slide ${slideNumber}</div>
        </div>

        <!-- Đánh giá sao -->
        <div style="text-align:center;">
          <div style="font-size:13px; color:#94a3b8; margin-bottom:8px;">Đánh giá nhanh</div>
          <div class="unified-star-rating" data-rating="${rating}" style="display:flex; gap:8px; justify-content:center;">
            ${[1,2,3,4,5].map(i => `
              <span class="unified-star" data-value="${i}" 
                    style="font-size:32px; cursor:pointer; color:${i <= rating ? '#fbbf24' : '#475569'}; transition:all 0.2s;">
                ★
              </span>
            `).join('')}
          </div>
        </div>

        <!-- Điểm số -->
        <div>
          <label style="font-size:13px; color:#94a3b8; display:block; margin-bottom:6px;">Điểm số (0-${max})</label>
          <input type="number" id="unifiedGradeScore" min="0" max="${max}" step="0.5" value="${score}"
                 style="width:100%; padding:12px 16px; border:2px solid #475569; border-radius:10px; background:#0f172a; color:#e5e7eb; font-size:20px; font-weight:700; text-align:center;"
                 placeholder="0">
        </div>

        <!-- Nhận xét -->
        <div style="flex:1; display:flex; flex-direction:column;">
          <label style="font-size:13px; color:#94a3b8; display:block; margin-bottom:6px;">Nhận xét</label>
          <textarea id="unifiedGradeComment" rows="4"
                    style="flex:1; width:100%; padding:12px; border:2px solid #475569; border-radius:10px; background:#0f172a; color:#e5e7eb; font-size:14px; resize:none;"
                    placeholder="Nhận xét cho học sinh...">${this.esc(comment)}</textarea>
        </div>

        <!-- Nhận xét nhanh -->
        <div>
          <div style="font-size:13px; color:#94a3b8; margin-bottom:8px;">Nhận xét nhanh</div>
          <div style="display:flex; flex-wrap:wrap; gap:6px;">
            ${['Tốt lắm! 👏', 'Cần cố gắng hơn', 'Rất sáng tạo! ✨', 'Chưa đầy đủ', 'Xuất sắc! 🌟', 'Cần chỉnh sửa'].map(text => `
              <button type="button" class="quick-comment-btn" data-comment="${this.esc(text)}"
                      style="padding:6px 12px; background:#334155; color:#e5e7eb; border:none; border-radius:6px; font-size:12px; cursor:pointer;">
                ${this.esc(text)}
              </button>
            `).join('')}
          </div>
        </div>

        <!-- Nút hành động -->
        <div style="display:flex; gap:12px; margin-top:auto; padding-top:16px; border-top:1px solid rgba(148,163,184,0.2);">
          <button type="button" id="unifiedGradeSaveBtn"
                  style="flex:1; padding:14px 20px; background:linear-gradient(135deg,#10b981,#059669); color:white; border:none; border-radius:10px; font-size:15px; font-weight:700; cursor:pointer;">
            ✓ Lưu điểm
          </button>
          <button type="button" id="unifiedGradeSkipBtn"
                  style="padding:14px 20px; background:#475569; color:white; border:none; border-radius:10px; font-size:15px; font-weight:600; cursor:pointer;">
            Bỏ qua →
          </button>
        </div>
      `;
    },

    /**
     * Bind events cho form
     */
    bindFormEvents(opts) {
      const self = this;

      // Star rating
      const stars = document.querySelectorAll('.unified-star');
      stars.forEach(star => {
        star.addEventListener('click', function() {
          const value = parseInt(this.dataset.value);
          const ratingDiv = this.parentElement;
          ratingDiv.dataset.rating = value;
          
          // Update visual
          stars.forEach(s => {
            const v = parseInt(s.dataset.value);
            s.style.color = v <= value ? '#fbbf24' : '#475569';
          });
          
          // Auto fill score (1 sao = 2 điểm)
          const scoreInput = document.getElementById('unifiedGradeScore');
          if (scoreInput && !scoreInput.value) {
            scoreInput.value = value * 2;
          }
        });

        star.addEventListener('mouseenter', function() {
          const value = parseInt(this.dataset.value);
          stars.forEach(s => {
            const v = parseInt(s.dataset.value);
            s.style.transform = v <= value ? 'scale(1.2)' : 'scale(1)';
          });
        });

        star.addEventListener('mouseleave', function() {
          stars.forEach(s => {
            s.style.transform = 'scale(1)';
          });
        });
      });

      // Quick comments
      document.querySelectorAll('.quick-comment-btn').forEach(btn => {
        btn.addEventListener('click', function() {
          const textarea = document.getElementById('unifiedGradeComment');
          if (textarea) {
            const current = textarea.value.trim();
            textarea.value = current ? current + ' ' + this.dataset.comment : this.dataset.comment;
          }
        });
      });

      // Save button
      const saveBtn = document.getElementById('unifiedGradeSaveBtn');
      if (saveBtn) {
        saveBtn.addEventListener('click', () => {
          self.saveGrade(opts);
        });
      }

      // Skip button
      const skipBtn = document.getElementById('unifiedGradeSkipBtn');
      if (skipBtn) {
        skipBtn.addEventListener('click', () => {
          self.close();
          // Trigger next if available
          if (opts.onSkip) opts.onSkip();
        });
      }
    },

    /**
     * Lưu điểm
     */
    async saveGrade(opts) {
      const scoreInput = document.getElementById('unifiedGradeScore');
      const commentInput = document.getElementById('unifiedGradeComment');
      const ratingDiv = document.querySelector('.unified-star-rating');

      let score = parseFloat(scoreInput?.value || '');
      const comment = commentInput?.value?.trim() || '';
      const rating = parseInt(ratingDiv?.dataset?.rating || '0');

      // Nếu không nhập điểm, lấy từ rating
      if (isNaN(score) || scoreInput?.value?.trim() === '') {
        if (rating > 0) {
          score = rating * 2;
        } else {
          this.showToast('Vui lòng nhập điểm hoặc đánh giá sao!', 'error');
          return;
        }
      }

      if (score < 0 || score > 10) {
        this.showToast('Điểm phải từ 0 đến 10!', 'error');
        return;
      }

      try {
        const response = await fetch('/api/grade-submission', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentName: opts.studentName,
            slideNumber: opts.slideNumber,
            score,
            comment,
            rating,
            source: opts.source
          })
        });

        const data = await response.json();

        if (data.success) {
          this.showToast(`✓ Đã chấm ${opts.studentName}: ${score} điểm`, 'success');
          this.close();
          
          // Callback
          if (opts.onSave) {
            opts.onSave({ score, comment, rating });
          }
          
          // Refresh lists
          if (typeof updateSubmissionsList === 'function') {
            updateSubmissionsList(opts.slideNumber);
          }
          if (typeof updateStudentsList === 'function') {
            updateStudentsList();
          }
        } else {
          this.showToast('Lỗi: ' + data.message, 'error');
        }
      } catch (error) {
        console.error('Lỗi chấm bài:', error);
        this.showToast('Không thể chấm bài. Vui lòng thử lại!', 'error');
      }
    },

    /**
     * Toggle maximize
     */
    toggleMaximize() {
      if (!this.panel) return;
      
      if (this.panel.dataset.maximized === 'true') {
        // Restore
        this.panel.style.width = '90vw';
        this.panel.style.maxWidth = '900px';
        this.panel.style.height = '85vh';
        this.panel.style.maxHeight = '700px';
        this.panel.style.top = '50%';
        this.panel.style.left = '50%';
        this.panel.style.transform = 'translate(-50%,-50%)';
        this.panel.dataset.maximized = 'false';
      } else {
        // Maximize
        this.panel.style.width = '100vw';
        this.panel.style.maxWidth = 'none';
        this.panel.style.height = '100vh';
        this.panel.style.maxHeight = 'none';
        this.panel.style.top = '0';
        this.panel.style.left = '0';
        this.panel.style.transform = 'none';
        this.panel.dataset.maximized = 'true';
      }
    },

    /**
     * Setup drag
     */
    setupDrag(header, panel) {
      let dragging = false;
      let startX = 0, startY = 0;
      let startLeft = 0, startTop = 0;

      header.addEventListener('pointerdown', (e) => {
        if (e.target.tagName === 'BUTTON') return;
        if (panel.dataset.maximized === 'true') return;
        
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        
        const rect = panel.getBoundingClientRect();
        startLeft = rect.left;
        startTop = rect.top;
        
        panel.style.transform = 'none';
        panel.style.left = startLeft + 'px';
        panel.style.top = startTop + 'px';
        
        header.setPointerCapture(e.pointerId);
      });

      header.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        
        panel.style.left = (startLeft + dx) + 'px';
        panel.style.top = (startTop + dy) + 'px';
      });

      const endDrag = (e) => {
        dragging = false;
        try { header.releasePointerCapture(e.pointerId); } catch(_) {}
      };

      header.addEventListener('pointerup', endDrag);
      header.addEventListener('pointercancel', endDrag);
    },

    /**
     * Toast notification
     */
    showToast(message, type) {
      if (typeof showToast === 'function') {
        showToast(message);
      } else {
        alert(message);
      }
    },

    /**
     * Escape HTML
     */
    esc(s) {
      if (!s) return '';
      const div = document.createElement('div');
      div.textContent = String(s);
      return div.innerHTML;
    }
  };

  // Export
  window.UnifiedGradePanel = UnifiedGradePanel;
})();
