/**
 * Student UI Components Module - Các thành phần giao diện
 * Bao gồm: notifications, modals, sidebar, dashboard
 * Version: 1.0.0
 */

(function(window) {
  'use strict';

  const StudentUI = {
    initialized: false
  };

  // ==================== INITIALIZATION ====================

  StudentUI.init = function() {
    if (this.initialized) return this;
    
    console.log('🎨 [StudentUI] Initializing...');
    
    // Setup sidebar
    this.initSidebar();
    
    // Setup lightbox
    this.initLightbox();
    
    // Setup ripple effect
    this.initRippleEffect();
    
    this.initialized = true;
    console.log('✅ [StudentUI] Initialized');
    
    return this;
  };

  // ==================== SIDEBAR ====================

  StudentUI.initSidebar = function() {
    const sidebar = document.getElementById('studentSidebar');
    const toggleBtn = document.getElementById('sidebarToggleBtn');
    
    if (!sidebar || !toggleBtn) return;
    
    // Update info periodically
    setInterval(() => this.updateSidebarInfo(), 2000);
  };

  StudentUI.toggleSidebar = function() {
    const sidebar = document.getElementById('studentSidebar');
    const toggleBtn = document.getElementById('sidebarToggleBtn');
    
    if (!sidebar) return;
    
    if (sidebar.classList.contains('active')) {
      sidebar.classList.remove('active');
      document.body.classList.remove('sidebar-open');
      if (toggleBtn) {
        toggleBtn.style.left = '0';
        const icon = toggleBtn.querySelector('.toggle-icon');
        if (icon) icon.textContent = '▶';
      }
    } else {
      sidebar.classList.add('active');
      document.body.classList.add('sidebar-open');
      if (toggleBtn) {
        toggleBtn.style.left = sidebar.offsetWidth + 'px';
        const icon = toggleBtn.querySelector('.toggle-icon');
        if (icon) icon.textContent = '◀';
      }
    }
  };

  StudentUI.updateSidebarInfo = function() {
    const core = window.StudentCore;
    
    const sidebarName = document.getElementById('sidebarUserName');
    const sidebarClass = document.getElementById('sidebarUserClass');
    const statusText = document.getElementById('sidebarStatusText');
    
    if (sidebarName) {
      sidebarName.textContent = core?.studentName || 'Chưa đăng nhập';
    }
    
    if (sidebarClass) {
      sidebarClass.textContent = core?.studentClass ? `Lớp ${core.studentClass}` : '--';
    }
    
    if (statusText) {
      statusText.textContent = window.StudentSocketHandlers?.socket?.connected ? 
        'Đã kết nối' : 'Mất kết nối';
    }
    
    // Show sidebar if logged in
    const sidebar = document.getElementById('studentSidebar');
    const toggleBtn = document.getElementById('sidebarToggleBtn');
    
    if (core?.studentName) {
      if (sidebar) sidebar.style.display = '';
      if (toggleBtn) toggleBtn.style.display = '';
    }
  };

  // ==================== NOTIFICATIONS ====================

  /**
   * Hiện thông báo đúng/sai
   */
  StudentUI.showAnswerNotification = function(isCorrect, correctAnswer) {
    const overlay = document.createElement('div');
    overlay.className = 'answer-notification';
    overlay.style.cssText = `
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(0,0,0,0.6);
      z-index: 99999;
      animation: fadeIn 0.2s ease;
    `;
    
    const content = document.createElement('div');
    content.style.cssText = `
      text-align: center;
      padding: 40px;
      background: ${isCorrect ? 'linear-gradient(135deg, #10b981, #059669)' : 'linear-gradient(135deg, #ef4444, #dc2626)'};
      border-radius: 20px;
      color: white;
      box-shadow: 0 20px 60px rgba(0,0,0,0.4);
      animation: popIn 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
    `;
    
    content.innerHTML = `
      <div style="font-size:72px; margin-bottom:16px;">${isCorrect ? '✓' : '✗'}</div>
      <div style="font-size:28px; font-weight:800;">${isCorrect ? 'Chính xác!' : 'Sai rồi!'}</div>
      ${!isCorrect && correctAnswer ? `<div style="margin-top:12px; font-size:16px; opacity:0.9;">Đáp án: ${correctAnswer}</div>` : ''}
    `;
    
    overlay.appendChild(content);
    document.body.appendChild(overlay);
    
    // Auto remove
    setTimeout(() => {
      overlay.style.animation = 'fadeOut 0.3s ease';
      setTimeout(() => overlay.remove(), 300);
    }, 1500);
    
    // Click to close
    overlay.addEventListener('click', () => {
      overlay.remove();
    });
  };

  /**
   * Hiện thông báo chấm điểm
   */
  StudentUI.showGradingNotification = function(data) {
    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 30px;
      border-radius: 12px;
      box-shadow: 0 10px 40px rgba(0,0,0,0.4);
      z-index: 10000;
      min-width: 350px;
      max-width: 500px;
      animation: slideDown 0.4s ease;
    `;
    
    notification.innerHTML = `
      <div style="text-align: center;">
        <div style="font-size: 64px; margin-bottom: 15px;">📝</div>
        <div style="font-size: 20px; font-weight: 700; margin-bottom: 10px;">Bài tập đã được chấm!</div>
        <div style="font-size: 16px; margin-bottom: 8px;">Slide ${data.slideNumber}</div>
        <div style="background: rgba(255,255,255,0.2); padding: 15px; border-radius: 8px; margin: 15px 0;">
          <div style="font-size: 32px; font-weight: 700; color: #fbbf24;">${data.score} điểm</div>
        </div>
        ${data.comment ? `
          <div style="background: rgba(255,255,255,0.15); padding: 12px; border-radius: 6px; margin-top: 12px; text-align: left;">
            <div style="font-size: 13px; opacity: 0.9; margin-bottom: 6px; font-weight: 600;">💬 Nhận xét:</div>
            <div style="font-size: 14px; line-height: 1.5;">${data.comment}</div>
          </div>
        ` : ''}
        <button onclick="this.parentElement.parentElement.remove()" 
          style="margin-top: 20px; background: white; color: #667eea; border: none; padding: 10px 30px; border-radius: 6px; font-weight: 600; cursor: pointer;">
          Đóng
        </button>
      </div>
    `;
    
    document.body.appendChild(notification);
  };

  /**
   * Hiện thông báo vào lớp (countdown)
   */
  StudentUI.showJoinClassNotification = function(lessonTitle, onComplete) {
    const notif = document.getElementById('joinClassNotification');
    const titleEl = document.getElementById('notifLessonTitle');
    const countdownEl = document.getElementById('notifCountdown');
    
    if (titleEl) titleEl.textContent = lessonTitle || 'Bài giảng mới';
    if (countdownEl) countdownEl.textContent = '3';
    
    // Clear existing timer
    if (this._joinCountdownTimer) {
      clearInterval(this._joinCountdownTimer);
    }
    
    // Show
    if (notif) notif.classList.add('active');
    
    // Countdown
    let count = 3;
    this._joinCountdownTimer = setInterval(() => {
      count--;
      if (countdownEl) countdownEl.textContent = count;
      
      if (count <= 0) {
        clearInterval(this._joinCountdownTimer);
        this._joinCountdownTimer = null;
        this.closeJoinClassNotification();
        
        if (typeof onComplete === 'function') {
          onComplete();
        } else {
          // Default: request current slide
          window.StudentSocketHandlers?.requestCurrentSlide();
        }
      }
    }, 1000);
  };

  StudentUI.closeJoinClassNotification = function() {
    const notif = document.getElementById('joinClassNotification');
    if (notif) notif.classList.remove('active');
    
    if (this._joinCountdownTimer) {
      clearInterval(this._joinCountdownTimer);
      this._joinCountdownTimer = null;
    }
  };

  /**
   * Toast notification
   */
  StudentUI.showToast = function(message, type = 'info', duration = 3000) {
    const toast = document.createElement('div');
    
    const colors = {
      success: '#10b981',
      error: '#ef4444',
      warning: '#f59e0b',
      info: '#3b82f6'
    };
    
    toast.style.cssText = `
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: ${colors[type] || colors.info};
      color: white;
      padding: 12px 24px;
      border-radius: 8px;
      font-weight: 600;
      z-index: 99999;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      animation: slideUp 0.3s ease;
    `;
    
    toast.textContent = message;
    document.body.appendChild(toast);
    
    setTimeout(() => {
      toast.style.animation = 'slideDown 0.3s ease reverse';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  };

  // ==================== MODALS ====================

  /**
   * Hiện popup điểm cuối bài
   */
  StudentUI.showFinalResultModal = function(data) {
    const modal = document.getElementById('finalResultModal');
    if (!modal) return;
    
    const scoreEl = document.getElementById('finalScore');
    const correctEl = document.getElementById('finalCorrect');
    const wrongEl = document.getElementById('finalWrong');
    const messageEl = document.getElementById('finalMessage');
    
    if (scoreEl) scoreEl.textContent = data.score || 0;
    if (correctEl) correctEl.textContent = data.correct || 0;
    if (wrongEl) wrongEl.textContent = data.wrong || 0;
    
    if (messageEl) {
      const percent = data.total > 0 ? (data.correct / data.total * 100) : 0;
      if (percent >= 80) {
        messageEl.textContent = '🌟 Xuất sắc! Bạn làm rất tốt!';
      } else if (percent >= 60) {
        messageEl.textContent = '👍 Khá tốt! Cố gắng thêm nhé!';
      } else {
        messageEl.textContent = '💪 Tiếp tục cố gắng!';
      }
    }
    
    modal.style.display = 'flex';
    
    // Fireworks
    if (data.correct > 0 && window.CelebrationFireworks?.launch) {
      window.CelebrationFireworks.launch();
    }
  };

  StudentUI.closeFinalResultModal = function() {
    const modal = document.getElementById('finalResultModal');
    if (modal) modal.style.display = 'none';
  };

  /**
   * Student dashboard modal
   */
  StudentUI.openDashboardModal = function() {
    this.updateDashboardData();
    const modal = document.getElementById('studentDashboardModal');
    if (modal) modal.classList.add('active');
  };

  StudentUI.closeDashboardModal = function() {
    const modal = document.getElementById('studentDashboardModal');
    if (modal) modal.classList.remove('active');
  };

  StudentUI.updateDashboardData = function() {
    const core = window.StudentCore;
    if (!core) return;
    
    // Personal info
    const nameEl = document.getElementById('dashName');
    const classEl = document.getElementById('dashClass');
    const scoreEl = document.getElementById('dashScore');
    const roomEl = document.getElementById('dashRoomCode');
    
    if (nameEl) nameEl.textContent = core.studentName || '--';
    if (classEl) classEl.textContent = core.studentClass || '--';
    if (scoreEl) scoreEl.textContent = core.score || 0;
    if (roomEl) roomEl.textContent = core.currentRoomCode || '--';
    
    // Stats
    const history = core.studentAnswerHistory || [];
    const correctCount = history.filter(h => h.isCorrect === true).length;
    const wrongCount = history.filter(h => h.isCorrect === false).length;
    
    const correctEl = document.getElementById('dashCorrect');
    const wrongEl = document.getElementById('dashWrong');
    const totalEl = document.getElementById('dashTotal');
    
    if (correctEl) correctEl.textContent = correctCount;
    if (wrongEl) wrongEl.textContent = wrongCount;
    if (totalEl) totalEl.textContent = history.length;
    
    // Accuracy
    const gradedCount = correctCount + wrongCount;
    const accuracy = gradedCount > 0 ? Math.round((correctCount / gradedCount) * 100) : 0;
    
    const accEl = document.getElementById('dashAccuracy');
    const accBar = document.getElementById('dashAccuracyBar');
    
    if (accEl) accEl.textContent = accuracy + '%';
    if (accBar) accBar.style.width = accuracy + '%';
    
    // History
    this.renderAnswerHistory();
  };

  StudentUI.renderAnswerHistory = function() {
    const core = window.StudentCore;
    const container = document.getElementById('dashAnswerHistory');
    if (!container || !core) return;
    
    const history = core.studentAnswerHistory || [];
    
    if (history.length === 0) {
      container.innerHTML = '<div class="no-history">Chưa có câu trả lời nào</div>';
      return;
    }
    
    container.innerHTML = [...history].reverse().map(item => {
      let iconClass = 'pending';
      let iconSymbol = '⏳';
      
      if (item.isCorrect === true) {
        iconClass = 'correct';
        iconSymbol = '✓';
      } else if (item.isCorrect === false) {
        iconClass = 'wrong';
        iconSymbol = '✗';
      }
      
      return `
        <div class="history-item">
          <div class="history-icon ${iconClass}">${iconSymbol}</div>
          <div class="history-content">
            <div class="history-question">${item.question || ''}</div>
            <div class="history-answer">Trả lời: ${item.answer || ''}</div>
          </div>
          <div class="history-score">+${item.score || 0}</div>
        </div>
      `;
    }).join('');
  };

  // ==================== DASHBOARD SLIDE ====================

  StudentUI.showDashboardSlide = function() {
    const core = window.StudentCore;
    
    // Update info
    const nameEl = document.getElementById('dashSlideStudentName');
    const classEl = document.getElementById('dashSlideClass');
    const roomEl = document.getElementById('dashSlideRoomCode');
    const timeEl = document.getElementById('dashSlideTime');
    const scoreEl = document.getElementById('dashSlideScore');
    
    if (nameEl) nameEl.textContent = core?.studentName || '--';
    if (classEl) classEl.textContent = core?.studentClass || '--';
    if (roomEl) roomEl.textContent = core?.currentRoomCode || '--';
    if (timeEl) timeEl.textContent = new Date().toLocaleTimeString('vi-VN');
    if (scoreEl) scoreEl.textContent = core?.score || 0;
    
    // Hide other slides
    document.querySelectorAll('.slide').forEach(s => {
      if (s.id !== 'studentDashboardSlide') {
        s.classList.remove('active');
        s.style.display = 'none';
      }
    });
    
    // Show dashboard
    const dashSlide = document.getElementById('studentDashboardSlide');
    if (dashSlide) {
      dashSlide.classList.add('active');
      dashSlide.style.display = 'block';
    }
    
    // Toggle form/waiting based on join state
    const formEl = document.getElementById('dashJoinLessonForm');
    const statusEl = document.getElementById('dashSlideStatus');
    const titleEl = document.getElementById('waitingLessonTitle');
    
    if (core?.hasJoinedLesson) {
      if (formEl) formEl.style.display = 'none';
      if (statusEl) statusEl.style.display = 'block';
      if (titleEl) {
        const title = localStorage.getItem('currentLessonTitle') || '';
        titleEl.textContent = title ? `📖 ${title}` : '';
      }
    } else {
      if (formEl) formEl.style.display = 'block';
      if (statusEl) statusEl.style.display = 'none';
    }
  };

  StudentUI.hideDashboardSlide = function() {
    const dashSlide = document.getElementById('studentDashboardSlide');
    if (dashSlide) {
      dashSlide.classList.remove('active');
      dashSlide.style.display = 'none';
    }
  };

  // ==================== LIGHTBOX ====================

  StudentUI.initLightbox = function() {
    if (document.getElementById('mediaLightbox')) return;
    
    const el = document.createElement('div');
    el.id = 'mediaLightbox';
    el.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.85); display:none; align-items:center; justify-content:center; z-index:99999; padding:24px;';
    
    el.innerHTML = `
      <div style="position:relative; width:min(96vw, 1400px); height:min(92vh, 900px);">
        <button type="button" id="mediaLightboxClose" aria-label="Đóng" 
          style="position:absolute; top:-12px; right:-12px; width:44px; height:44px; border-radius:999px; border:0; cursor:pointer; font-size:20px; font-weight:800; background:white; color:#0f172a; box-shadow:0 10px 22px rgba(0,0,0,0.25);">×</button>
        <img id="mediaLightboxImg" alt="phóng to" style="width:100%; height:100%; object-fit:contain; background:transparent; border-radius:12px;" />
      </div>
    `;
    
    document.body.appendChild(el);
    
    // Close handlers
    el.addEventListener('click', (e) => {
      if (e.target === el) this.closeLightbox();
    });
    
    el.querySelector('#mediaLightboxClose')?.addEventListener('click', () => {
      this.closeLightbox();
    });
    
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeLightbox();
    });
    
    // Click to open
    document.addEventListener('click', (e) => {
      const img = e.target?.closest?.('img[data-zoom-src]');
      if (img) {
        const src = img.getAttribute('data-zoom-src');
        if (src) this.openLightbox(src);
      }
    });
  };

  StudentUI.openLightbox = function(src) {
    const lb = document.getElementById('mediaLightbox');
    const img = lb?.querySelector('#mediaLightboxImg');
    
    if (img) img.src = src || '';
    if (lb) lb.style.display = 'flex';
  };

  StudentUI.closeLightbox = function() {
    const lb = document.getElementById('mediaLightbox');
    const img = lb?.querySelector('#mediaLightboxImg');
    
    if (img) img.src = '';
    if (lb) lb.style.display = 'none';
  };

  // ==================== RIPPLE EFFECT ====================

  StudentUI.initRippleEffect = function() {
    document.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button');
      if (!btn) return;
      
      const rect = btn.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      
      const ripple = document.createElement('span');
      ripple.className = 'ripple-effect';
      ripple.style.cssText = `
        position: absolute;
        width: 10px;
        height: 10px;
        left: ${x - 5}px;
        top: ${y - 5}px;
        background: rgba(255,255,255,0.4);
        border-radius: 50%;
        transform: scale(0);
        animation: ripple 0.6s ease-out;
        pointer-events: none;
      `;
      
      btn.style.position = btn.style.position || 'relative';
      btn.style.overflow = 'hidden';
      btn.appendChild(ripple);
      
      setTimeout(() => ripple.remove(), 600);
    });
  };

  // ==================== EXPLOSION EFFECT ====================

  StudentUI.spawnExplosionAt = function(x, y, variant = 'neutral') {
    const colors = {
      correct: ['#22c55e', '#16a34a', '#a7f3d0', '#10b981'],
      wrong: ['#ef4444', '#f97316', '#fecaca', '#fb7185'],
      neutral: ['#3b82f6', '#06b6d4', '#a78bfa', '#fde68a']
    };
    
    const colorSet = colors[variant] || colors.neutral;
    const count = 18;
    
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'explosion-particle';
      
      const angle = Math.random() * Math.PI * 2;
      const distance = 60 + Math.random() * 60;
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance;
      const rot = Math.floor(Math.random() * 360) + 'deg';
      const size = 6 + Math.random() * 6;
      const color = colorSet[Math.floor(Math.random() * colorSet.length)];
      
      p.style.cssText = `
        position: fixed;
        left: ${x}px;
        top: ${y}px;
        width: ${size}px;
        height: ${size}px;
        background: ${color};
        border-radius: 50%;
        pointer-events: none;
        z-index: 99999;
        animation: explode 0.9s ease-out forwards;
        --dx: ${dx}px;
        --dy: ${dy}px;
        --rot: ${rot};
      `;
      
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 900);
    }
    
    // Shockwave
    const ring = document.createElement('div');
    ring.className = 'explosion-shockwave';
    ring.style.cssText = `
      position: fixed;
      left: ${x}px;
      top: ${y}px;
      width: 10px;
      height: 10px;
      border: 3px solid ${colorSet[0]};
      border-radius: 50%;
      pointer-events: none;
      z-index: 99999;
      animation: shockwave 0.7s ease-out forwards;
    `;
    
    document.body.appendChild(ring);
    setTimeout(() => ring.remove(), 700);
  };

  StudentUI.spawnExplosionAtElement = function(el, variant = 'neutral') {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    this.spawnExplosionAt(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      variant
    );
  };

  // ==================== COUNTDOWN ====================

  StudentUI.startCountdown = function(seconds, onComplete) {
    let overlay = document.getElementById('countdownOverlay');
    
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'countdownOverlay';
      overlay.style.cssText = `
        position: fixed;
        inset: 0;
        background: rgba(0,0,0,0.8);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 99999;
        animation: fadeIn 0.3s ease;
      `;
      document.body.appendChild(overlay);
    }
    
    let count = seconds;
    
    const update = () => {
      if (count > 0) {
        overlay.innerHTML = `
          <div style="font-size:120px; font-weight:900; color:white; text-shadow:0 0 40px rgba(102,126,234,0.8); animation:countdownPulse 0.8s ease;">
            ${count}
          </div>
        `;
        count--;
        setTimeout(update, 800);
      } else {
        overlay.innerHTML = `
          <div style="font-size:48px; font-weight:900; color:#10b981; text-shadow:0 0 40px rgba(16,185,129,0.8); animation:countdownPulse 0.5s ease;">
            BẮT ĐẦU!
          </div>
        `;
        
        setTimeout(() => {
          overlay.style.animation = 'fadeOut 0.5s ease';
          setTimeout(() => {
            overlay.remove();
            if (typeof onComplete === 'function') {
              onComplete();
            }
          }, 500);
        }, 800);
      }
    };
    
    update();
  };

  // ==================== FULLSCREEN ====================

  StudentUI.toggleFullscreen = function() {
    const elem = document.documentElement;
    
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (elem.requestFullscreen) {
        elem.requestFullscreen();
      } else if (elem.webkitRequestFullscreen) {
        elem.webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    }
  };

  // ==================== INFO BAR ====================

  StudentUI.updateInfoBar = function() {
    const core = window.StudentCore;
    
    const scoreEl = document.getElementById('infoScore');
    const timeEl = document.getElementById('infoTime');
    const ridEl = document.getElementById('infoRosterId');
    
    if (scoreEl) scoreEl.textContent = core?.score || 0;
    if (timeEl) timeEl.textContent = new Date().toLocaleTimeString('vi-VN');
    
    if (ridEl && core?.studentRosterId) {
      ridEl.textContent = core.studentRosterId;
    }
  };

  // Export global functions for backward compatibility
  window.showAnswerNotification = (a, b) => StudentUI.showAnswerNotification(a, b);
  window.showGradingNotification = (d) => StudentUI.showGradingNotification(d);
  window.showJoinClassNotification = (t, c) => StudentUI.showJoinClassNotification(t, c);
  window.closeJoinClassNotification = () => StudentUI.closeJoinClassNotification();
  window.showStudentDashboardSlide = () => StudentUI.showDashboardSlide();
  window.hideStudentDashboardSlide = () => StudentUI.hideDashboardSlide();
  window.openStudentDashboard = () => StudentUI.openDashboardModal();
  window.closeStudentDashboard = () => StudentUI.closeDashboardModal();
  window.toggleStudentSidebar = () => StudentUI.toggleSidebar();
  window.spawnExplosionAt = (x, y, v) => StudentUI.spawnExplosionAt(x, y, v);
  window.spawnExplosionAtElement = (e, v) => StudentUI.spawnExplosionAtElement(e, v);
  window.startCountdown = (s, c) => StudentUI.startCountdown(s, c);
  window.toggleFullscreen = () => StudentUI.toggleFullscreen();
  window.updateInfoBar = () => StudentUI.updateInfoBar();
  window.closeResultModal = () => StudentUI.closeFinalResultModal();

  // Export
  window.StudentUI = StudentUI;

})(window);
