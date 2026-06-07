/**
 * Teacher UI Components Module
 * Version: 1.0.0
 * 
 * Các thành phần giao diện: sidebar, modals, notifications, panels
 */

(function(window) {
  'use strict';

  const TeacherUI = {
    initialized: false,
    sidebarLocked: false,
    sidebarTimer: null
  };

  // ==================== INITIALIZATION ====================

  TeacherUI.init = function() {
    if (this.initialized) return this;
    
    console.log('🎨 [TeacherUI] Initializing...');
    
    // Setup sidebar
    this.initSidebar();
    
    // Setup modals
    this.initModals();
    
    // Setup tooltips
    this.initTooltips();
    
    // Restore UI state
    this.restoreUIState();
    
    this.initialized = true;
    console.log('✅ [TeacherUI] Initialized');
    
    return this;
  };

  // ==================== SIDEBAR ====================

  TeacherUI.initSidebar = function() {
    const sidebar = document.getElementById('sidebar');
    const container = document.getElementById('mainContainer');
    
    if (!sidebar || !container) return;
    
    // Default collapsed
    container.classList.add('sidebar-hidden');
    
    // Restore lock state
    try {
      const locked = localStorage.getItem('sidebarLocked') === '1';
      if (locked) {
        this.lockSidebar();
      }
    } catch (e) {}
    
    // Mouse events for auto-hide
    sidebar.addEventListener('mouseenter', () => this.onSidebarEnter());
    sidebar.addEventListener('mouseleave', () => this.onSidebarLeave());
  };

  TeacherUI.toggleSidebar = function() {
    const sidebar = document.getElementById('sidebar');
    const container = document.getElementById('mainContainer');
    const dockIcon = document.getElementById('sidebarToggleDockIcon');
    
    if (!sidebar || !container) return;
    
    const collapsed = sidebar.classList.toggle('collapsed');
    container.classList.toggle('sidebar-hidden', collapsed);
    
    if (dockIcon) {
      dockIcon.textContent = collapsed ? '>' : '<';
    }
  };

  TeacherUI.lockSidebar = function() {
    this.sidebarLocked = true;
    localStorage.setItem('sidebarLocked', '1');
    
    const btn = document.getElementById('sidebarLockBtn');
    if (btn) {
      btn.classList.add('locked');
      btn.title = 'Đã khóa - Click để mở khóa';
    }
    
    // Show sidebar when locked
    const sidebar = document.getElementById('sidebar');
    const container = document.getElementById('mainContainer');
    
    if (sidebar) sidebar.classList.remove('collapsed');
    if (container) container.classList.remove('sidebar-hidden');
  };

  TeacherUI.unlockSidebar = function() {
    this.sidebarLocked = false;
    localStorage.setItem('sidebarLocked', '0');
    
    const btn = document.getElementById('sidebarLockBtn');
    if (btn) {
      btn.classList.remove('locked');
      btn.title = 'Click để khóa sidebar';
    }
  };

  TeacherUI.toggleSidebarLock = function() {
    if (this.sidebarLocked) {
      this.unlockSidebar();
    } else {
      this.lockSidebar();
    }
  };

  TeacherUI.onSidebarEnter = function() {
    if (this.sidebarTimer) {
      clearTimeout(this.sidebarTimer);
      this.sidebarTimer = null;
    }
  };

  TeacherUI.onSidebarLeave = function() {
    if (this.sidebarLocked) return;
    
    this.sidebarTimer = setTimeout(() => {
      const sidebar = document.getElementById('sidebar');
      const container = document.getElementById('mainContainer');
      
      if (sidebar) sidebar.classList.add('collapsed');
      if (container) container.classList.add('sidebar-hidden');
    }, 2000);
  };

  // ==================== MODALS ====================

  TeacherUI.initModals = function() {
    // Close modals on ESC
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeAllModals();
      }
    });
    
    // Close on backdrop click
    document.querySelectorAll('.modal-backdrop').forEach(el => {
      el.addEventListener('click', (e) => {
        if (e.target === el) {
          this.closeAllModals();
        }
      });
    });
  };

  TeacherUI.showModal = function(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('active');
      modal.style.display = 'flex';
    }
  };

  TeacherUI.closeModal = function(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('active');
      modal.style.display = 'none';
    }
  };

  TeacherUI.closeAllModals = function() {
    document.querySelectorAll('.modal-backdrop.active, [class*="modal"].active').forEach(el => {
      el.classList.remove('active');
      el.style.display = 'none';
    });
  };

  // ==================== RESULTS MODAL ====================

  TeacherUI.showResultsModal = function(results, slideIndex) {
    const modal = document.getElementById('resultsModal');
    if (!modal) {
      this.createResultsModal();
    }
    
    const body = document.getElementById('resultsModalBody');
    if (!body) return;
    
    if (!results || results.length === 0) {
      body.innerHTML = '<div class="no-results">Chưa có câu trả lời nào</div>';
    } else {
      const correct = results.filter(r => r.isCorrect).length;
      const total = results.length;
      
      body.innerHTML = `
        <div class="results-summary">
          <div class="results-stat">
            <span class="stat-number">${total}</span>
            <span class="stat-label">Trả lời</span>
          </div>
          <div class="results-stat correct">
            <span class="stat-number">${correct}</span>
            <span class="stat-label">Đúng</span>
          </div>
          <div class="results-stat wrong">
            <span class="stat-number">${total - correct}</span>
            <span class="stat-label">Sai</span>
          </div>
        </div>
        <div class="results-list">
          ${results.map(r => `
            <div class="result-item ${r.isCorrect ? 'correct' : 'wrong'}">
              <span class="result-icon">${r.isCorrect ? '✅' : '❌'}</span>
              <span class="result-name">${r.studentName}</span>
              <span class="result-answer">${r.answer || '--'}</span>
            </div>
          `).join('')}
        </div>
      `;
    }
    
    this.showModal('resultsModal');
  };

  TeacherUI.createResultsModal = function() {
    const modal = document.createElement('div');
    modal.id = 'resultsModal';
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-content">
        <div class="modal-header">
          <h3>Kết quả trả lời</h3>
          <button class="modal-close" onclick="TeacherUI.closeModal('resultsModal')">×</button>
        </div>
        <div class="modal-body" id="resultsModalBody"></div>
      </div>
    `;
    document.body.appendChild(modal);
  };

  // ==================== GRADING MODAL ====================

  TeacherUI.showGradingModal = function(submission) {
    const modal = document.getElementById('gradingModal');
    if (!modal) {
      this.createGradingModal();
    }
    
    // Store current submission
    this._currentSubmission = submission;
    
    // Populate
    document.getElementById('gradingStudentName').textContent = submission.studentName || '--';
    document.getElementById('gradingSlideNumber').textContent = submission.slideIndex || '--';
    document.getElementById('gradingContent').innerHTML = this.renderSubmissionContent(submission);
    document.getElementById('gradingScore').value = '';
    document.getElementById('gradingComment').value = '';
    
    this.showModal('gradingModal');
  };

  TeacherUI.createGradingModal = function() {
    const modal = document.createElement('div');
    modal.id = 'gradingModal';
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-content grading-modal">
        <div class="modal-header">
          <h3>Chấm điểm</h3>
          <button class="modal-close" onclick="TeacherUI.closeModal('gradingModal')">×</button>
        </div>
        <div class="modal-body">
          <div class="grading-info">
            <div><strong>Học sinh:</strong> <span id="gradingStudentName">--</span></div>
            <div><strong>Slide:</strong> <span id="gradingSlideNumber">--</span></div>
          </div>
          <div class="grading-content" id="gradingContent"></div>
          <div class="grading-form">
            <div class="form-group">
              <label>Điểm:</label>
              <input type="number" id="gradingScore" min="0" max="10" step="0.5" placeholder="0-10">
            </div>
            <div class="form-group">
              <label>Nhận xét:</label>
              <textarea id="gradingComment" rows="3" placeholder="Nhận xét cho học sinh..."></textarea>
            </div>
            <div class="form-actions">
              <button class="btn-secondary" onclick="TeacherUI.closeModal('gradingModal')">Hủy</button>
              <button class="btn-primary" onclick="TeacherUI.submitGrade()">Chấm điểm</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  };

  TeacherUI.submitGrade = function() {
    const score = parseFloat(document.getElementById('gradingScore').value);
    const comment = document.getElementById('gradingComment').value.trim();
    
    if (isNaN(score) || score < 0 || score > 10) {
      this.showToast('Vui lòng nhập điểm hợp lệ (0-10)', 'error');
      return;
    }
    
    if (window.TeacherQuizController) {
      window.TeacherQuizController.gradeManually(
        this._currentSubmission.studentName,
        this._currentSubmission.slideIndex,
        score,
        comment
      );
    }
    
    this.closeModal('gradingModal');
    this.showToast('Đã chấm điểm!', 'success');
  };

  TeacherUI.renderSubmissionContent = function(submission) {
    if (submission.fileUrl) {
      // File submission
      if (/\.(jpg|jpeg|png|gif|webp)$/i.test(submission.fileUrl)) {
        return `<img src="${submission.fileUrl}" alt="Bài nộp" style="max-width:100%; max-height:400px;">`;
      } else {
        return `<a href="${submission.fileUrl}" target="_blank" class="file-link">📁 Xem file</a>`;
      }
    } else if (submission.answer) {
      return `<div class="text-answer">${submission.answer}</div>`;
    } else if (submission.canvasData) {
      return `<img src="${submission.canvasData}" alt="Bài vẽ" style="max-width:100%; max-height:400px; background:#fff;">`;
    }
    return '<div class="no-content">Không có nội dung</div>';
  };

  // ==================== TOAST NOTIFICATIONS ====================

  TeacherUI.showToast = function(message, type = 'info', duration = 3000) {
    const container = this.getToastContainer();
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    const icons = {
      success: '✅',
      error: '❌',
      warning: '⚠️',
      info: 'ℹ️'
    };
    
    toast.innerHTML = `
      <span class="toast-icon">${icons[type] || icons.info}</span>
      <span class="toast-message">${message}</span>
      <button class="toast-close" onclick="this.parentElement.remove()">×</button>
    `;
    
    container.appendChild(toast);
    
    // Auto remove
    setTimeout(() => {
      toast.classList.add('toast-fade-out');
      setTimeout(() => toast.remove(), 300);
    }, duration);
    
    return toast;
  };

  TeacherUI.getToastContainer = function() {
    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 99999;
        display: flex;
        flex-direction: column;
        gap: 10px;
        pointer-events: none;
      `;
      document.body.appendChild(container);
    }
    return container;
  };

  // ==================== CONFIRMATION DIALOG ====================

  TeacherUI.confirm = function(message, onConfirm, onCancel) {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop active';
    modal.style.zIndex = '99999';
    
    modal.innerHTML = `
      <div class="modal-content confirm-modal">
        <div class="modal-body">
          <div class="confirm-icon">❓</div>
          <div class="confirm-message">${message}</div>
          <div class="confirm-actions">
            <button class="btn-secondary" id="confirmCancel">Hủy</button>
            <button class="btn-primary" id="confirmOk">Xác nhận</button>
          </div>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    modal.querySelector('#confirmOk').addEventListener('click', () => {
      modal.remove();
      if (typeof onConfirm === 'function') onConfirm();
    });
    
    modal.querySelector('#confirmCancel').addEventListener('click', () => {
      modal.remove();
      if (typeof onCancel === 'function') onCancel();
    });
  };

  // ==================== STUDENT PANEL ====================

  TeacherUI.toggleStudentPanel = function() {
    const panel = document.getElementById('studentPanel');
    if (panel) {
      panel.classList.toggle('collapsed');
    }
  };

  TeacherUI.lockStudentPanel = function() {
    const panel = document.getElementById('studentPanel');
    if (panel) {
      panel.classList.add('locked');
      localStorage.setItem('studentPanelLocked', '1');
    }
  };

  TeacherUI.unlockStudentPanel = function() {
    const panel = document.getElementById('studentPanel');
    if (panel) {
      panel.classList.remove('locked');
      localStorage.setItem('studentPanelLocked', '0');
    }
  };

  // ==================== TOOLTIPS ====================

  TeacherUI.initTooltips = function() {
    document.querySelectorAll('[data-tooltip]').forEach(el => {
      el.addEventListener('mouseenter', (e) => this.showTooltip(e.target));
      el.addEventListener('mouseleave', () => this.hideTooltip());
    });
  };

  TeacherUI.showTooltip = function(el) {
    const text = el.getAttribute('data-tooltip');
    if (!text) return;
    
    let tooltip = document.getElementById('globalTooltip');
    if (!tooltip) {
      tooltip = document.createElement('div');
      tooltip.id = 'globalTooltip';
      tooltip.style.cssText = `
        position: fixed;
        background: #1e293b;
        color: white;
        padding: 6px 12px;
        border-radius: 6px;
        font-size: 12px;
        z-index: 99999;
        pointer-events: none;
        white-space: nowrap;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      `;
      document.body.appendChild(tooltip);
    }
    
    tooltip.textContent = text;
    tooltip.style.display = 'block';
    
    const rect = el.getBoundingClientRect();
    tooltip.style.left = rect.left + rect.width / 2 - tooltip.offsetWidth / 2 + 'px';
    tooltip.style.top = rect.bottom + 8 + 'px';
  };

  TeacherUI.hideTooltip = function() {
    const tooltip = document.getElementById('globalTooltip');
    if (tooltip) {
      tooltip.style.display = 'none';
    }
  };

  // ==================== UI STATE ====================

  TeacherUI.restoreUIState = function() {
    // Restore student panel lock
    try {
      if (localStorage.getItem('studentPanelLocked') === '1') {
        this.lockStudentPanel();
      }
    } catch (e) {}
  };

  TeacherUI.saveUIState = function() {
    // Save current UI state
  };

  // ==================== LOADING OVERLAY ====================

  TeacherUI.showLoading = function(message = 'Đang tải...') {
    let overlay = document.getElementById('loadingOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'loadingOverlay';
      overlay.style.cssText = `
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.8);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 99999;
      `;
      overlay.innerHTML = `
        <div style="text-align:center; color:white;">
          <div class="spinner" style="width:50px; height:50px; border:4px solid rgba(255,255,255,0.3); border-top-color:white; border-radius:50%; animation:spin 0.8s linear infinite; margin:0 auto 20px;"></div>
          <div id="loadingMessage" style="font-size:16px;">${message}</div>
        </div>
      `;
      document.body.appendChild(overlay);
    } else {
      document.getElementById('loadingMessage').textContent = message;
      overlay.style.display = 'flex';
    }
  };

  TeacherUI.hideLoading = function() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) {
      overlay.style.display = 'none';
    }
  };

  // ==================== ACCOUNT INFO ====================

  TeacherUI.updateAccountInfo = function() {
    const core = window.TeacherCore;
    if (!core) return;
    
    const nameEl = document.querySelector('.account-name');
    const schoolEl = document.querySelector('.account-school');
    const roomCodeEl = document.querySelector('.room-code-value');
    const lessonCodeEl = document.querySelector('.lesson-code-value');
    const lessonTitleEl = document.querySelector('.lesson-title-display');
    
    if (nameEl) nameEl.textContent = core.teacherName || 'Giáo viên';
    if (schoolEl) schoolEl.textContent = core.teacherSchool || '';
    if (roomCodeEl) roomCodeEl.textContent = core.roomCode || '--';
    if (lessonCodeEl) lessonCodeEl.textContent = core.lessonCode || '--';
    if (lessonTitleEl) lessonTitleEl.textContent = core.currentLessonTitle || '';
  };

  TeacherUI.copyLessonCode = function() {
    const code = window.TeacherCore?.lessonCode;
    if (!code) {
      this.showToast('Chưa có mã bài giảng', 'warning');
      return;
    }
    
    navigator.clipboard.writeText(code).then(() => {
      this.showToast('Đã sao chép mã: ' + code, 'success');
    }).catch(() => {
      this.showToast('Không thể sao chép', 'error');
    });
  };

  // Backward compatibility
  window.toggleSidebar = () => TeacherUI.toggleSidebar();
  window.toggleSidebarLock = () => TeacherUI.toggleSidebarLock();
  window.showToast = (m, t, d) => TeacherUI.showToast(m, t, d);
  window.closeAllModals = () => TeacherUI.closeAllModals();

  // Export
  window.TeacherUI = TeacherUI;

})(window);
