/**
 * Student UI Module
 * Các component UI cho student
 * 
 * @module StudentUI
 * @version 1.0.0
 */
(function() {
  'use strict';

  const UI = {
    
    /**
     * Hiển thị thông báo
     * @param {string} message - Nội dung
     * @param {string} type - Loại: success, error, warning, info
     * @param {number} duration - Thời gian hiển thị (ms)
     */
    toast(message, type = 'info', duration = 3000) {
      const container = this._getToastContainer();
      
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
        <span class="toast-message">${this._escapeHtml(message)}</span>
      `;
      
      container.appendChild(toast);
      
      // Animation in
      requestAnimationFrame(() => toast.classList.add('show'));
      
      // Auto remove
      setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
      }, duration);
      
      return toast;
    },
    
    /**
     * Hiển thị modal
     * @param {Object} options - Tùy chọn
     * @returns {Object} Modal controller
     */
    modal(options) {
      const {
        title = '',
        content = '',
        buttons = [],
        closable = true,
        className = ''
      } = options;
      
      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      
      const modal = document.createElement('div');
      modal.className = `modal ${className}`;
      
      let buttonsHtml = '';
      buttons.forEach((btn, i) => {
        buttonsHtml += `<button class="modal-btn ${btn.className || ''}" data-btn-index="${i}">${btn.text}</button>`;
      });
      
      modal.innerHTML = `
        <div class="modal-header">
          <h3 class="modal-title">${this._escapeHtml(title)}</h3>
          ${closable ? '<button class="modal-close">&times;</button>' : ''}
        </div>
        <div class="modal-body">${content}</div>
        ${buttonsHtml ? `<div class="modal-footer">${buttonsHtml}</div>` : ''}
      `;
      
      overlay.appendChild(modal);
      document.body.appendChild(overlay);
      
      // Animation in
      requestAnimationFrame(() => overlay.classList.add('show'));
      
      const controller = {
        overlay,
        modal,
        close: () => {
          overlay.classList.remove('show');
          setTimeout(() => overlay.remove(), 300);
        },
        setContent: (html) => {
          modal.querySelector('.modal-body').innerHTML = html;
        }
      };
      
      // Close button
      if (closable) {
        modal.querySelector('.modal-close').onclick = controller.close;
        overlay.onclick = (e) => {
          if (e.target === overlay) controller.close();
        };
      }
      
      // Button handlers
      modal.querySelectorAll('[data-btn-index]').forEach(btn => {
        const index = parseInt(btn.dataset.btnIndex, 10);
        const buttonConfig = buttons[index];
        if (buttonConfig && buttonConfig.onClick) {
          btn.onclick = () => buttonConfig.onClick(controller);
        }
      });
      
      return controller;
    },
    
    /**
     * Hiển thị confirm dialog
     * @param {string} message - Nội dung
     * @param {Object} options - Tùy chọn
     * @returns {Promise<boolean>}
     */
    confirm(message, options = {}) {
      return new Promise(resolve => {
        this.modal({
          title: options.title || 'Xác nhận',
          content: `<p>${this._escapeHtml(message)}</p>`,
          closable: false,
          buttons: [
            {
              text: options.cancelText || 'Hủy',
              className: 'btn-secondary',
              onClick: (ctrl) => { ctrl.close(); resolve(false); }
            },
            {
              text: options.confirmText || 'Đồng ý',
              className: 'btn-primary',
              onClick: (ctrl) => { ctrl.close(); resolve(true); }
            }
          ]
        });
      });
    },
    
    /**
     * Hiển thị loading overlay
     * @param {string} message - Thông báo
     * @returns {Function} Hàm close
     */
    loading(message = 'Đang tải...') {
      const overlay = document.createElement('div');
      overlay.className = 'loading-overlay show';
      overlay.innerHTML = `
        <div class="loading-content">
          <div class="loading-spinner"></div>
          <p class="loading-message">${this._escapeHtml(message)}</p>
        </div>
      `;
      document.body.appendChild(overlay);
      
      return () => {
        overlay.classList.remove('show');
        setTimeout(() => overlay.remove(), 300);
      };
    },
    
    /**
     * Hiển thị kết quả đúng/sai với popup chi tiết + bảng thống kê lịch sử
     * @param {boolean} isCorrect - Đúng hay sai
     * @param {Object} options - Tùy chọn
     */
    showAnswerResult(isCorrect, options = {}) {
      this.clearTransientQuestionUi();
      const {
        message = isCorrect ? 'Chính xác!' : 'Chưa đúng',
        score = 0,
        rankPosition = null,
        totalRanked = 0,
        answeredCount = 0,
        correctCount = 0
      } = options;
      
      // Lấy thống kê từ StudentState
      const state = window.StudentState;
      const stats = state ? state.getStats() : { total: 0, answered: 0, correct: 0, wrong: 0, score: 0 };
      
      const questionResults = state ? state.questionResults : [];
      
      // Overlay toàn màn hình
      const overlay = document.createElement('div');
      overlay.className = 'answer-result-popup-overlay';
      overlay.onclick = (e) => { if (e.target === overlay) closePopup(); };
      
      const correctPct = stats.answered > 0 ? Math.round((stats.correct / stats.answered) * 100) : 0;
      const hasRank = Number.isFinite(Number(rankPosition)) && Number(rankPosition) > 0;
      const rankValue = hasRank ? Number(rankPosition) : null;
      const rankTotal = Number(totalRanked || answeredCount || 0) || 0;
      const rankingText = hasRank
        ? `Hạng ${rankValue}/${rankTotal || '?'}`
        : '';
      const popupIcon = isCorrect ? '✦' : '◌';
      const statusText = isCorrect ? 'Đúng' : 'Sai';
      const scoreDelta = Number(score) || 0;
      const answeredValue = Number.isFinite(Number(answeredCount)) && answeredCount > 0 ? Number(answeredCount) : stats.answered;
      const correctValue = Number.isFinite(Number(correctCount)) && correctCount >= 0 ? Number(correctCount) : stats.correct;
      const heroChips = [
        ['Tổng điểm', String(stats.score)],
        ['Xếp hạng', rankingText || '-'],
        ['Tỉ lệ', correctPct + '%']
      ];
      const resultRows = [
        ['Điểm hiện tại', stats.score],
        ['Kết quả', statusText],
        ['Đã nộp', answeredValue],
        ['Đúng', correctValue],
        ['Sai', stats.wrong]
      ];
      const historyCount = Array.isArray(questionResults) ? questionResults.filter((value) => value !== undefined && value !== null).length : 0;
      resultRows.push(['Tỉ lệ đúng', correctPct + '%']);
      if (historyCount > 0) resultRows.push(['Đã làm', historyCount]);
      
      overlay.innerHTML = `
        <div class="arp-popup ${isCorrect ? 'correct' : 'wrong'}">
          <button class="arp-close-icon" type="button" aria-label="Đóng" onclick="this.closest('.answer-result-popup-overlay').click()">×</button>
          <div class="arp-hero">
            <div class="arp-hero-glow"></div>
            <div class="arp-hero-shine"></div>
            <div class="arp-hero-orb arp-hero-orb-a"></div>
            <div class="arp-hero-orb arp-hero-orb-b"></div>
            <div class="arp-hero-top">
              <div class="arp-hero-icon">${popupIcon}</div>
              <div class="arp-hero-heading">
                <div class="arp-hero-title">${this._escapeHtml(message)}</div>
                <div class="arp-hero-status">${this._escapeHtml(statusText)}</div>
              </div>
            </div>
            <div class="arp-score-burst ${isCorrect ? 'is-positive' : 'is-neutral'}">
              <span class="arp-score-burst-label">Điểm câu này</span>
              <strong class="arp-score-burst-value">+${this._escapeHtml(scoreDelta)}</strong>
            </div>
            <div class="arp-hero-chips">
              ${heroChips.map(([label, value]) => `<div class="arp-hero-chip"><span>${this._escapeHtml(label)}</span><strong>${this._escapeHtml(value)}</strong></div>`).join('')}
            </div>
          </div>
          <table class="arp-summary-table">
            <tbody>
              ${resultRows.map(([label, value]) => `<tr><td>${this._escapeHtml(label)}</td><td>${this._escapeHtml(value)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      `;
      
      document.body.appendChild(overlay);
      requestAnimationFrame(() => overlay.classList.add('show'));

      if (isCorrect && window.CelebrationFireworks?.fire) {
        CelebrationFireworks.fire();
        setTimeout(() => { try { CelebrationFireworks.fire(); } catch (_) {} }, 180);
      }
      
      function closePopup() {
        overlay.classList.remove('show');
        setTimeout(() => overlay.remove(), 300);
      }
    },

    clearTransientQuestionUi() {
      [
        '.answer-result-popup-overlay',
        '.answer-notification',
        '.mqc-overlay.mqc-overlay--student',
        '.sli-q-bar',
        '#gradeOverlay',
        '#mqcStudentDoneToast'
      ].forEach((selector) => {
        document.querySelectorAll(selector).forEach((el) => {
          try { el.remove(); } catch (_) {}
        });
      });
    },
    
    /**
     * Hiển thị countdown popup
     * @param {Object} data - Dữ liệu countdown
     */
    showCountdown(data) {
      let popup = document.getElementById('countdown-popup');
      
      if (!popup) {
        popup = document.createElement('div');
        popup.id = 'countdown-popup';
        popup.className = 'countdown-popup';
        document.body.appendChild(popup);
      }
      
      const { remaining, total, isRunning } = data;
      
      if (!isRunning || remaining <= 0) {
        popup.classList.remove('show');
        return;
      }
      
      const minutes = Math.floor(remaining / 60);
      const seconds = remaining % 60;
      const percent = total > 0 ? (remaining / total) * 100 : 100;
      
      popup.innerHTML = `
        <div class="countdown-circle" style="--percent: ${percent}%">
          <span class="countdown-time">${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}</span>
        </div>
      `;
      
      popup.classList.add('show');
      
      // Cảnh báo khi gần hết giờ
      if (remaining <= 10) {
        popup.classList.add('warning');
      } else {
        popup.classList.remove('warning');
      }
    },

    showTimerExpired() {
      const toast = document.createElement('div');
      toast.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:999999;background:linear-gradient(135deg,#ef4444,#dc2626);color:#fff;padding:14px 28px;border-radius:14px;font-weight:800;font-size:16px;box-shadow:0 8px 32px rgba(239,68,68,0.4);animation:slideDown 0.3s ease;';
      toast.textContent = '⏰ Hết giờ! Đã khoá trả lời.';
      document.body.appendChild(toast);
      setTimeout(() => { toast.style.opacity = '0'; toast.style.transition = 'opacity 0.5s'; setTimeout(() => toast.remove(), 500); }, 4000);
    },

    showQuestionTimer(data) {
      // Hiện timer trên slide cho HS thấy (dùng chung countdown popup)
      const durationSec = Number(data?.durationSec || 60);
      this.showCountdown({ remaining: durationSec, total: durationSec, isRunning: true });
      // Khởi động đếm ngược local
      this._startLocalCountdown(durationSec);
    },

    // Đếm ngược local trên student
    _localCountdownInterval: null,
    _localCountdownRemaining: 0,
    _localCountdownTotal: 0,

    _startLocalCountdown(durationSec) {
      this._stopLocalCountdown();
      this._localCountdownRemaining = durationSec;
      this._localCountdownTotal = durationSec;
      this._localCountdownInterval = setInterval(() => {
        this._localCountdownRemaining = Math.max(0, this._localCountdownRemaining - 1);
        this.showCountdown({
          remaining: this._localCountdownRemaining,
          total: this._localCountdownTotal,
          isRunning: this._localCountdownRemaining > 0
        });
        if (this._localCountdownRemaining <= 0) {
          this._stopLocalCountdown();
        }
      }, 1000);
    },

    _stopLocalCountdown() {
      if (this._localCountdownInterval) {
        clearInterval(this._localCountdownInterval);
        this._localCountdownInterval = null;
      }
    },

    // GV thêm thời gian
    showQuestionTimerExtend(data) {
      const extraSec = Number(data?.extraSec || 0);
      this._localCountdownRemaining += extraSec;
      this._localCountdownTotal += extraSec;
      if (!this._localCountdownInterval && this._localCountdownRemaining > 0) {
        this._startLocalCountdown(this._localCountdownRemaining);
      }
      const toast = document.createElement('div');
      toast.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:999999;background:linear-gradient(135deg,#3b82f6,#1d4ed8);color:#fff;padding:14px 28px;border-radius:14px;font-weight:800;font-size:16px;box-shadow:0 8px 32px rgba(59,130,246,0.4);animation:slideDown 0.3s ease;';
      toast.textContent = `⏱ Thêm ${extraSec >= 60 ? Math.floor(extraSec / 60) + ' phút' : extraSec + ' giây'} trả lời!`;
      document.body.appendChild(toast);
      setTimeout(() => { toast.style.opacity = '0'; toast.style.transition = 'opacity 0.5s'; setTimeout(() => toast.remove(), 500); }, 3000);
    },

    // GV cho phép/khoá trả lời thêm
    showTimerAllowLate(allow) {
      const toast = document.createElement('div');
      toast.style.cssText = `position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:999999;background:linear-gradient(135deg,${allow ? '#10b981,#059669' : '#ef4444,#dc2626'});color:#fff;padding:14px 28px;border-radius:14px;font-weight:800;font-size:16px;box-shadow:0 8px 32px rgba(0,0,0,0.3);animation:slideDown 0.3s ease;`;
      toast.textContent = allow ? '🔓 Giáo viên cho phép trả lời thêm!' : '🔒 Giáo viên đã khoá trả lời.';
      document.body.appendChild(toast);
      setTimeout(() => { toast.style.opacity = '0'; toast.style.transition = 'opacity 0.5s'; setTimeout(() => toast.remove(), 500); }, 4000);
    },
    
    /**
     * Hiển thị/ẩn sidebar
     */
    toggleSidebar() {
      const sidebar = document.getElementById('sidebar');
      const overlay = document.getElementById('sidebar-overlay');
      
      if (sidebar) {
        sidebar.classList.toggle('open');
        if (overlay) overlay.classList.toggle('show');
      }
    },
    
    /**
     * Toggle fullscreen
     */
    toggleFullscreen() {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    },
    
    /**
     * Hiển thị offline banner
     */
    showOfflineBanner() {
      let banner = document.getElementById('offline-banner');
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'offline-banner';
        banner.className = 'offline-banner';
        banner.innerHTML = '📡 Mất kết nối mạng';
        document.body.appendChild(banner);
      }
      banner.classList.add('show');
    },
    
    /**
     * Ẩn offline banner
     */
    hideOfflineBanner() {
      const banner = document.getElementById('offline-banner');
      if (banner) banner.classList.remove('show');
    },
    
    /**
     * Cập nhật thanh thông tin
     * @param {Object} data - Dữ liệu (optional)
     */
    updateInfoBar(data) {
      const state = window.StudentState;
      
      // Lấy dữ liệu từ tham số hoặc từ state
      const name = data?.name || state?.studentName || '';
      const className = data?.className || state?.studentClass || '';
      const avatarUrl = data?.avatarUrl || state?.studentAvatarUrl || '';
      const score = data?.score ?? state?.totalScore ?? 0;
      const slide = data?.slide || state?.currentSlideIndex + 1 || 1;
      const total = data?.total || state?.totalSlides || 1;
      const avatarFallback = this._buildAvatarFallback(name);
      
      const nameEl = document.getElementById('info-name');
      const classEl = document.getElementById('info-class');
      const scoreEl = document.getElementById('info-score');
      const slideEl = document.getElementById('info-slide');
      const profileNameEl = document.getElementById('profileStudentLabel');
      const profileSubEl = document.getElementById('profileStudentSubLabel');
      
      // Hiển thị tên: nếu là nhóm thì hiện "Nhóm tên: thành viên1, thành viên2..."
      if (nameEl && name) {
        const groupMembers = state?.groupMembers || [];
        if (groupMembers.length > 0) {
          const memberNames = groupMembers.map(m => m.replace(/\s*\(.*\)/, '').trim());
          nameEl.textContent = `${name}: ${memberNames.join(', ')}`;
        } else {
          nameEl.textContent = name;
        }
      }
      if (classEl && className) classEl.textContent = className;
      if (scoreEl && score !== undefined) scoreEl.textContent = score;
      if (slideEl && slide && total) slideEl.textContent = `${slide}/${total}`;
      if (profileNameEl) profileNameEl.textContent = name || 'Học sinh';
      if (profileSubEl) {
        profileSubEl.textContent = className
          ? `Lớp ${className} • Chạm vào ảnh khác để đổi ngay`
          : 'Chạm vào ảnh khác để đổi ngay';
      }

      this._setAvatarElement('info-avatar-img', 'info-avatar-fallback', avatarUrl, avatarFallback);
      this._setAvatarElement('profile-avatar-img', 'profile-avatar-fallback', avatarUrl, avatarFallback);
    },
    
    /**
     * Lightbox xem ảnh
     * @param {string} src - URL ảnh
     */
    lightbox(src) {
      const overlay = document.createElement('div');
      overlay.className = 'lightbox-overlay';
      overlay.innerHTML = `
        <button class="lightbox-close">&times;</button>
        <img src="${src}" class="lightbox-image" alt="">
      `;
      
      overlay.onclick = (e) => {
        if (e.target === overlay || e.target.classList.contains('lightbox-close')) {
          overlay.remove();
        }
      };
      
      document.body.appendChild(overlay);
      requestAnimationFrame(() => overlay.classList.add('show'));
    },
    
    // ===== HELPER METHODS =====
    
    _getToastContainer() {
      let container = document.getElementById('toast-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
      }
      return container;
    },

    _setAvatarElement(imgId, fallbackId, avatarUrl, fallbackText) {
      const imgEl = document.getElementById(imgId);
      const fallbackEl = document.getElementById(fallbackId);

      if (imgEl) {
        if (avatarUrl) {
          imgEl.src = avatarUrl;
          imgEl.classList.remove('hidden');
        } else {
          imgEl.removeAttribute('src');
          imgEl.classList.add('hidden');
        }
      }

      if (fallbackEl) {
        fallbackEl.textContent = fallbackText;
        fallbackEl.classList.toggle('hidden', !!avatarUrl);
      }
    },

    _buildAvatarFallback(name) {
      const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
      if (!parts.length) return 'HS';
      if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    },
    
    _escapeHtml(str) {
      if (window.SharedUtils) return SharedUtils.escapeHtml(str);
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }
  };

  // Export
  window.StudentUI = UI;

  document.addEventListener('student:slide:changed', function() {
    try { UI.clearTransientQuestionUi(); } catch (_) {}
  });
  
  console.log('✅ StudentUI module loaded');
})();
