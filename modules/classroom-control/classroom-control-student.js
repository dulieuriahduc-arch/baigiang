/**
 * Classroom Control - Student UI Module
 * Giao diện nhận lệnh điều khiển cho học sinh
 * 
 * Version: 1.0.0
 * 
 * Tính năng:
 * - Nhận và hiển thị lock screen
 * - Gửi requests (xin phát biểu, trợ giúp)
 * - Hiển thị thông báo từ giáo viên
 * - Attention animation
 */

(function() {
  'use strict';

  // Kiểm tra đã load chưa
  if (window.ClassroomControlStudent) {
    console.log('🎮 [ClassroomControl] Student module already loaded');
    return;
  }

  const ClassroomControlStudent = {
    // Trạng thái
    state: {
      initialized: false,
      classMode: false,
      screenLocked: false,
      inputLocked: false,
      slideSyncEnabled: true,
      pendingRequests: [],
      blockedApps: []
    },

    // Socket reference
    socket: null,

    // UI Elements
    ui: {
      lockOverlay: null,
      requestBtn: null,
      requestMenu: null,
      messageToast: null
    },

    /**
     * Khởi tạo module
     */
    init(socket) {
      if (this.state.initialized) return this;
      
      this.socket = socket;
      this.createUI();
      this.bindSocketEvents();
      this.state.initialized = true;
      
      console.log('🎮 [ClassroomControl] Student UI initialized');
      return this;
    },

    /**
     * Tạo giao diện
     */
    createUI() {
      // Lock Screen Overlay
      const lockOverlay = document.createElement('div');
      lockOverlay.id = 'ccLockOverlay';
      lockOverlay.className = 'cc-student-lock-overlay';
      lockOverlay.innerHTML = `
        <div class="cc-lock-content">
          <div class="cc-lock-icon">🔒</div>
          <div class="cc-lock-text">Màn hình đã bị khóa</div>
          <div class="cc-lock-subtext">Giáo viên đang trình bày. Vui lòng chú ý!</div>
        </div>
      `;
      lockOverlay.style.display = 'none';
      document.body.appendChild(lockOverlay);
      this.ui.lockOverlay = lockOverlay;

      // Request Button (floating)
      const requestBtn = document.createElement('div');
      requestBtn.id = 'ccRequestBtn';
      requestBtn.className = 'cc-student-request-btn';
      requestBtn.innerHTML = `
        <button class="cc-req-trigger" title="Gửi yêu cầu">🙋</button>
        <div class="cc-req-menu" style="display:none">
          <button class="cc-req-item" data-type="speak">🙋 Xin phát biểu</button>
          <button class="cc-req-item" data-type="help">❓ Cần trợ giúp</button>
          <button class="cc-req-item" data-type="question">💬 Có câu hỏi</button>
        </div>
      `;
      document.body.appendChild(requestBtn);
      this.ui.requestBtn = requestBtn;
      this.ui.requestMenu = requestBtn.querySelector('.cc-req-menu');

      // Message Toast
      const messageToast = document.createElement('div');
      messageToast.id = 'ccMessageToast';
      messageToast.className = 'cc-student-toast';
      messageToast.style.display = 'none';
      document.body.appendChild(messageToast);
      this.ui.messageToast = messageToast;

      // Attention Overlay
      const attentionOverlay = document.createElement('div');
      attentionOverlay.id = 'ccAttentionOverlay';
      attentionOverlay.className = 'cc-student-attention';
      attentionOverlay.innerHTML = `
        <div class="cc-attention-content">
          <div class="cc-attention-icon">🔔</div>
          <div class="cc-attention-text">Chú ý!</div>
        </div>
      `;
      attentionOverlay.style.display = 'none';
      document.body.appendChild(attentionOverlay);
      this.ui.attentionOverlay = attentionOverlay;

      this.bindUIEvents();
      this.loadStyles();
    },

    /**
     * Bind UI events
     */
    bindUIEvents() {
      const requestBtn = this.ui.requestBtn;
      
      // Toggle request menu
      requestBtn.querySelector('.cc-req-trigger').addEventListener('click', () => {
        this.toggleRequestMenu();
      });
      
      // Request items
      requestBtn.querySelectorAll('.cc-req-item').forEach(item => {
        item.addEventListener('click', (e) => {
          const type = e.target.dataset.type;
          this.sendRequest(type);
          this.hideRequestMenu();
        });
      });
      
      // Close menu when clicking outside
      document.addEventListener('click', (e) => {
        if (!requestBtn.contains(e.target)) {
          this.hideRequestMenu();
        }
      });

      // Prevent default keyboard/mouse when input locked
      document.addEventListener('keydown', (e) => {
        if (this.state.inputLocked) {
          e.preventDefault();
          e.stopPropagation();
        }
      }, true);

      document.addEventListener('mousedown', (e) => {
        if (this.state.inputLocked && !e.target.closest('#ccLockOverlay')) {
          e.preventDefault();
          e.stopPropagation();
        }
      }, true);
    },

    /**
     * Bind socket events
     */
    bindSocketEvents() {
      if (!this.socket) return;
      
      // Class Mode
      this.socket.on('classroom:classMode', (data) => {
        this.state.classMode = data.enabled;
        this.state.inputLocked = data.options?.lockInput || false;
        this.state.slideSyncEnabled = data.options?.slideSyncEnabled !== false;
        
        console.log('🎮 [ClassroomControl] Class Mode:', data.enabled);
        
        if (data.options?.lockInput) {
          this.showInputLocked();
        }
      });
      
      // Lock Screen
      this.socket.on('classroom:lockScreen', (data) => {
        this.state.screenLocked = data.locked;
        
        if (data.locked) {
          this.showLockScreen();
        } else {
          this.hideLockScreen();
        }
        
        // ACK to server
        this.socket.emit('classroom:cmdAck', {
          commandId: data.commandId,
          status: 'received'
        });
      });
      
      // Lock Input
      this.socket.on('classroom:lockInput', (data) => {
        this.state.inputLocked = data.locked;
        
        if (data.locked) {
          this.showInputLocked();
        }
        
        this.socket.emit('classroom:cmdAck', {
          commandId: data.commandId,
          status: 'received'
        });
      });
      
      // Open URL
      this.socket.on('classroom:openUrl', (data) => {
        const url = data.url;
        const fullscreen = data.fullscreen;
        
        console.log('🎮 [ClassroomControl] Open URL:', url);
        
        // Mở URL trong tab mới hoặc fullscreen
        if (fullscreen) {
          // Thử mở fullscreen
          const newWindow = window.open(url, '_blank');
          if (newWindow) {
            try {
              newWindow.document.documentElement.requestFullscreen?.();
            } catch (e) {}
          }
        } else {
          window.open(url, '_blank');
        }
        
        this.socket.emit('classroom:cmdAck', {
          commandId: data.commandId,
          status: 'success'
        });
      });
      
      // Message from teacher
      this.socket.on('classroom:message', (data) => {
        this.showMessage(data.message);
      });
      
      // Attention
      this.socket.on('classroom:attention', (data) => {
        this.showAttention(data.duration || 3000);
      });
      
      // Slide Sync Toggle
      this.socket.on('classroom:slideSyncToggle', (data) => {
        this.state.slideSyncEnabled = data.enabled;
      });
      
      // Block Apps
      this.socket.on('classroom:blockApps', (data) => {
        this.state.blockedApps = data.apps || [];
        // Agent-side implementation would handle this
      });
      
      // Request sent confirmation
      this.socket.on('classroom:requestSent', (data) => {
        this.state.pendingRequests.push(data.requestId);
        this.updateRequestButton();
        this.showToast('Đã gửi yêu cầu');
      });
      
      // Request handled
      this.socket.on('classroom:requestHandled', (data) => {
        const index = this.state.pendingRequests.indexOf(data.requestId);
        if (index !== -1) {
          this.state.pendingRequests.splice(index, 1);
        }
        this.updateRequestButton();
        
        if (data.action === 'approve') {
          this.showToast('✓ ' + (data.message || 'Yêu cầu được chấp nhận'), 'success');
        } else {
          this.showToast('✕ ' + (data.message || 'Yêu cầu bị từ chối'), 'error');
        }
      });
      
      // Heartbeat
      this.socket.on('classroom:heartbeat:ack', (data) => {
        if (data.controlState) {
          this.state.classMode = data.controlState.classMode;
          this.state.screenLocked = data.controlState.screenLocked;
          this.state.inputLocked = data.controlState.inputLocked;
          this.state.slideSyncEnabled = data.controlState.slideSyncEnabled;
          
          // Sync UI with state
          if (this.state.screenLocked) {
            this.showLockScreen();
          } else {
            this.hideLockScreen();
          }
        }
      });
    },

    /**
     * Toggle request menu
     */
    toggleRequestMenu() {
      const menu = this.ui.requestMenu;
      if (menu.style.display === 'none') {
        menu.style.display = 'flex';
      } else {
        menu.style.display = 'none';
      }
    },

    /**
     * Hide request menu
     */
    hideRequestMenu() {
      this.ui.requestMenu.style.display = 'none';
    },

    /**
     * Send request to teacher
     */
    sendRequest(type, message = '') {
      if (!this.socket) return;
      
      this.socket.emit('classroom:request', { type, message });
    },

    /**
     * Show lock screen overlay
     */
    showLockScreen() {
      this.ui.lockOverlay.style.display = 'flex';
      document.body.style.overflow = 'hidden';
    },

    /**
     * Hide lock screen overlay
     */
    hideLockScreen() {
      this.ui.lockOverlay.style.display = 'none';
      document.body.style.overflow = '';
    },

    /**
     * Show input locked notification
     */
    showInputLocked() {
      this.showToast('🔒 Chuột và bàn phím đã bị khóa', 'warning');
    },

    /**
     * Show attention animation
     */
    showAttention(duration) {
      const overlay = this.ui.attentionOverlay;
      overlay.style.display = 'flex';
      
      // Animation class
      overlay.classList.add('cc-attention-animate');
      
      // Play sound if available
      try {
        const audio = new Audio('/public/sounds/attention.mp3');
        audio.volume = 0.5;
        audio.play().catch(() => {});
      } catch (e) {}
      
      setTimeout(() => {
        overlay.style.display = 'none';
        overlay.classList.remove('cc-attention-animate');
      }, duration);
    },

    /**
     * Show message from teacher
     */
    showMessage(message) {
      const toast = this.ui.messageToast;
      toast.innerHTML = `
        <div class="cc-toast-header">💬 Tin nhắn từ giáo viên</div>
        <div class="cc-toast-body">${this.escapeHtml(message)}</div>
      `;
      toast.style.display = 'block';
      toast.classList.add('cc-toast-show');
      
      // Auto hide after 10 seconds
      setTimeout(() => {
        toast.classList.remove('cc-toast-show');
        setTimeout(() => {
          toast.style.display = 'none';
        }, 300);
      }, 10000);
    },

    /**
     * Show toast notification
     */
    showToast(message, type = 'info') {
      const toast = this.ui.messageToast;
      toast.className = `cc-student-toast cc-toast-${type}`;
      toast.innerHTML = `<div class="cc-toast-body">${this.escapeHtml(message)}</div>`;
      toast.style.display = 'block';
      toast.classList.add('cc-toast-show');
      
      setTimeout(() => {
        toast.classList.remove('cc-toast-show');
        setTimeout(() => {
          toast.style.display = 'none';
        }, 300);
      }, 3000);
    },

    /**
     * Update request button state
     */
    updateRequestButton() {
      const trigger = this.ui.requestBtn.querySelector('.cc-req-trigger');
      
      if (this.state.pendingRequests.length > 0) {
        trigger.classList.add('cc-req-pending');
        trigger.title = 'Đang chờ phản hồi...';
      } else {
        trigger.classList.remove('cc-req-pending');
        trigger.title = 'Gửi yêu cầu';
      }
    },

    /**
     * Load CSS styles
     */
    loadStyles() {
      if (document.querySelector('#classroomControlStudentStyles')) return;
      
      const link = document.createElement('link');
      link.id = 'classroomControlStudentStyles';
      link.rel = 'stylesheet';
      link.href = '/modules/classroom-control/classroom-control.css';
      document.head.appendChild(link);
    },

    /**
     * Escape HTML
     */
    escapeHtml(str) {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    },

    /**
     * Start heartbeat
     */
    startHeartbeat() {
      setInterval(() => {
        if (this.socket) {
          this.socket.emit('classroom:heartbeat', {});
        }
      }, 30000); // Every 30 seconds
    },

    /**
     * Destroy module
     */
    destroy() {
      if (this.ui.lockOverlay) this.ui.lockOverlay.remove();
      if (this.ui.requestBtn) this.ui.requestBtn.remove();
      if (this.ui.messageToast) this.ui.messageToast.remove();
      if (this.ui.attentionOverlay) this.ui.attentionOverlay.remove();
      this.state.initialized = false;
    }
  };

  // Export
  window.ClassroomControlStudent = ClassroomControlStudent;
  
  console.log('🎮 [ClassroomControl] Student module loaded');
})();
