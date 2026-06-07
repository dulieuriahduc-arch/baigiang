/**
 * Slide Renderer - Upload (Nộp file)
 * Structure: Title → 2-column layout (Content | Upload Area)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const UploadRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || q.question || '';
      const content = q.content || '';
      const url = q.url || q.image || q.media || '';
      const slideNumber = opts?.slideNumber || 1;
      const accept = q.accept || '*/*';
      const maxSize = q.maxSize || 10; // MB

      if (mode === 'student') {
        return this.renderStudent(host, q, slideNumber, { text, content, url, accept, maxSize });
      } else {
        return this.renderTeacher(host, q, slideNumber, { text, content, url });
      }
    },

    renderStudent(host, q, slideNumber, opts) {
      const { accept, maxSize } = opts;

      // Sử dụng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      const uploadArea = `
        <div class="upload-zone" id="uploadZone${slideNumber}">
          <input type="file" id="uploadFile${slideNumber}" accept="${accept}" style="display:none;">
          <label for="uploadFile${slideNumber}" class="upload-label">
            <span class="upload-drop-icon">📁</span>
            <span class="upload-drop-text">Chọn hoặc kéo thả file</span>
            <span class="upload-drop-hint">Tối đa ${maxSize}MB</span>
          </label>
        </div>
        <div class="upload-preview" id="uploadPreview${slideNumber}"></div>
        <div class="upload-link-section">
          <div class="upload-divider">— hoặc —</div>
          <input type="url" class="upload-link-input" id="uploadLink${slideNumber}" placeholder="Dán link Google Drive, OneDrive...">
        </div>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content upload-slide student-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${uploadArea}
                </div>
                <div class="question-footer">
                  <span class="upload-feedback" id="uploadFeedback${slideNumber}"></span>
                  <button class="submit-btn" id="uploadSubmitBtn${slideNumber}">📤 Nộp bài</button>
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content upload-slide student-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${uploadArea}
              </div>
              <div class="question-footer">
                <span class="upload-feedback" id="uploadFeedback${slideNumber}"></span>
                <button class="submit-btn" id="uploadSubmitBtn${slideNumber}">📤 Nộp bài</button>
              </div>
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      this.bindStudentEvents(host, slideNumber, maxSize);
      return true;
    },

    renderTeacher(host, q, slideNumber, opts) {
      const title = q.title || 'Nộp file bài làm';
      const titleHtml = `<div class="question-title">📁 ${utils.escapeHtml(title)}</div>`;

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      const submissionsPanel = `
        <div class="upload-submissions-panel" id="uploadSubmissions${slideNumber}">
          <div class="panel-header" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;cursor:pointer;" onclick="toggleSubmissionList && toggleSubmissionList(${slideNumber})">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:24px;">📤</span>
              <div>
                <div style="font-weight:600;color:#60a5fa;font-size:14px;">Bài nộp từ học sinh</div>
                <div id="submissionCount${slideNumber}" style="font-size:12px;color:#94a3b8;">Đang tải...</div>
              </div>
            </div>
            <button id="toggleBtn${slideNumber}" style="background:none;border:none;color:#60a5fa;font-size:20px;cursor:pointer;transition:transform 0.3s;">▼</button>
          </div>
          <div id="submissionList${slideNumber}" style="flex:1;min-height:0;overflow:auto;">
            <div style="text-align:center;color:#94a3b8;padding:16px;">Chưa có học sinh nào nộp bài...</div>
          </div>
        </div>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content upload-slide teacher-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${submissionsPanel}
                </div>
                <div class="question-footer">
                  <button class="btn-expand" onclick="toggleUploadExpanded && toggleUploadExpanded(${slideNumber})" title="Phóng to">⛶ Phóng to</button>
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content upload-slide teacher-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${submissionsPanel}
              </div>
              <div class="question-footer">
                <button class="btn-expand" onclick="toggleUploadExpanded && toggleUploadExpanded(${slideNumber})" title="Phóng to">⛶ Phóng to</button>
              </div>
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      return true;
    },

    bindStudentEvents(host, slideNumber, maxSize) {
      const zone = host.querySelector(`#uploadZone${slideNumber}`);
      const input = host.querySelector(`#uploadFile${slideNumber}`);
      const preview = host.querySelector(`#uploadPreview${slideNumber}`);
      const submitBtn = host.querySelector(`#uploadSubmitBtn${slideNumber}`);

      if (input && preview) {
        input.addEventListener('change', () => {
          const file = input.files[0];
          if (file) this.showPreview(preview, file, slideNumber, maxSize);
        });
      }

      if (zone) {
        zone.addEventListener('dragover', (e) => {
          e.preventDefault();
          zone.classList.add('drag-over');
        });

        zone.addEventListener('dragleave', () => {
          zone.classList.remove('drag-over');
        });

        zone.addEventListener('drop', (e) => {
          e.preventDefault();
          zone.classList.remove('drag-over');
          const file = e.dataTransfer.files[0];
          if (file && input && preview) {
            const dt = new DataTransfer();
            dt.items.add(file);
            input.files = dt.files;
            this.showPreview(preview, file, slideNumber, maxSize);
          }
        });
      }

      if (submitBtn) {
        submitBtn.addEventListener('click', () => {
          this.submitUpload(slideNumber, maxSize);
        });
      }
    },

    showPreview(preview, file, slideNumber, maxSize) {
      const sizeMB = file.size / (1024 * 1024);
      const isOversize = sizeMB > maxSize;
      
      let icon = '📎';
      const type = file.type.split('/')[0];
      const name = file.name.toLowerCase();
      
      if (type === 'image') {
        const url = URL.createObjectURL(file);
        preview.innerHTML = `
          <div class="file-preview ${isOversize ? 'oversize' : ''}">
            <img src="${url}" alt="${utils.escapeHtml(file.name)}" class="preview-image">
            <div class="preview-info">
              <div class="file-name">${utils.escapeHtml(file.name)}</div>
              <div class="file-size ${isOversize ? 'error' : ''}">${sizeMB.toFixed(2)} MB ${isOversize ? '(quá lớn!)' : ''}</div>
            </div>
            <button class="remove-file" onclick="UploadRenderer.clearFile(${slideNumber})">✕</button>
          </div>
        `;
        return;
      }
      
      if (type === 'video') icon = '🎬';
      else if (type === 'audio') icon = '🎵';
      else if (name.match(/\.pdf$/)) icon = '📄';
      else if (name.match(/\.(doc|docx)$/)) icon = '📝';
      else if (name.match(/\.(xls|xlsx)$/)) icon = '📊';
      else if (name.match(/\.(ppt|pptx)$/)) icon = '📽️';
      else if (name.match(/\.(zip|rar|7z)$/)) icon = '📦';

      preview.innerHTML = `
        <div class="file-preview ${isOversize ? 'oversize' : ''}">
          <div class="preview-icon">${icon}</div>
          <div class="preview-info">
            <div class="file-name">${utils.escapeHtml(file.name)}</div>
            <div class="file-size ${isOversize ? 'error' : ''}">${sizeMB.toFixed(2)} MB ${isOversize ? '(quá lớn!)' : ''}</div>
          </div>
          <button class="remove-file" onclick="UploadRenderer.clearFile(${slideNumber})">✕</button>
        </div>
      `;
    },

    clearFile(slideNumber) {
      const input = document.querySelector(`#uploadFile${slideNumber}`);
      const preview = document.querySelector(`#uploadPreview${slideNumber}`);
      if (input) input.value = '';
      if (preview) preview.innerHTML = '';
    },

    submitUpload(slideNumber, maxSize) {
      const input = document.querySelector(`#uploadFile${slideNumber}`);
      const linkInput = document.querySelector(`#uploadLink${slideNumber}`);
      const feedback = document.querySelector(`#uploadFeedback${slideNumber}`);
      
      const file = input?.files[0];
      const link = linkInput?.value.trim();
      
      if (!file && !link) {
        if (feedback) feedback.innerHTML = '<div class="upload-error">⚠️ Vui lòng chọn file hoặc nhập link!</div>';
        return;
      }
      
      if (file) {
        const sizeMB = file.size / (1024 * 1024);
        if (sizeMB > maxSize) {
          if (feedback) feedback.innerHTML = `<div class="upload-error">⚠️ File quá lớn (tối đa ${maxSize}MB)!</div>`;
          return;
        }
      }

      if (window.StudentApp?.submitUpload) {
        window.StudentApp.submitUpload(slideNumber, file || link);
      } else if (window.submitAnswer) {
        window.submitAnswer(slideNumber, file || link, 'upload');
      }

      if (feedback) feedback.innerHTML = '<div class="upload-success">✅ Đã nộp bài!</div>';
    },

    toggleSubmissions(slideNumber) {
      const list = document.querySelector(`#uploadSubmissionList${slideNumber}`);
      const btn = document.querySelector(`#uploadToggleBtn${slideNumber}`);
      if (list && btn) {
        const hidden = list.style.display === 'none';
        list.style.display = hidden ? '' : 'none';
        btn.textContent = hidden ? '▲' : '▼';
      }
    },

    getFile(slideNumber) {
      const input = document.querySelector(`#uploadFile${slideNumber}`);
      return input?.files[0] || null;
    },

    getLink(slideNumber) {
      const input = document.querySelector(`#uploadLink${slideNumber}`);
      return input?.value.trim() || '';
    },

    updateSubmissions(slideNumber, submissions) {
      const countEl = document.querySelector(`#uploadSubmissionCount${slideNumber}`);
      const listEl = document.querySelector(`#uploadSubmissionList${slideNumber}`);
      if (!listEl) return;
      
      const count = Array.isArray(submissions) ? submissions.length : 0;
      if (countEl) countEl.textContent = `${count} bài nộp`;
      
      if (count === 0) {
        listEl.innerHTML = '<div class="upload-empty-state">Chưa có học sinh nào nộp bài...</div>';
        return;
      }

      listEl.innerHTML = submissions.map(sub => {
        const isLink = typeof sub.content === 'string' && sub.content.startsWith('http');
        const fileInfo = isLink 
          ? `<a href="${utils.escapeHtml(sub.content)}" target="_blank" class="submission-link">🔗 ${utils.escapeHtml(sub.content)}</a>`
          : `<span class="submission-file">📎 ${utils.escapeHtml(sub.fileName || sub.content || 'File')}</span>`;
        
        return `
          <div class="upload-submission-item">
            <div class="submission-header">
              <span class="student-name">${utils.escapeHtml(sub.studentName || sub.name || 'Học sinh')}</span>
              <span class="submit-time">${sub.time || sub.timestamp || ''}</span>
            </div>
            <div class="submission-content">${fileInfo}</div>
          </div>
        `;
      }).join('');
    }
  };

  window.SlideRenderers?.register('upload', UploadRenderer);
  window.SlideRenderers?.register('guifile', UploadRenderer);
  window.UploadRenderer = UploadRenderer;
})();
