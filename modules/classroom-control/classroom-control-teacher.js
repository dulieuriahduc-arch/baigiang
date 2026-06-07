/**
 * Classroom Control - Teacher UI Module
 * Giao diện điều khiển lớp học cho giáo viên
 * 
 * Version: 1.0.0
 * 
 * Tính năng:
 * - Floating overlay panel
 * - Lock/Unlock màn hình học sinh
 * - Bật/Tắt Class Mode
 * - Quản lý Student Requests
 * - Quick Actions (mở URL, gửi tin nhắn)
 */

(function() {
  'use strict';

  // Kiểm tra đã load chưa
  if (window.ClassroomControlTeacher) {
    console.log('🎮 [ClassroomControl] Teacher module already loaded');
    return;
  }

  const ClassroomControlTeacher = {
    // Trạng thái
    state: {
      initialized: false,
      visible: false,
      classMode: false,
      screenLocked: false,
      inputLocked: false,
      slideSyncEnabled: true,
      requests: [],
      minimized: false
    },

    // Socket reference
    socket: null,

    // UI Elements
    ui: {
      overlay: null,
      panel: null,
      requestBadge: null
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
      
      console.log('🎮 [ClassroomControl] Teacher UI initialized');
      return this;
    },

    /**
     * Tạo giao diện overlay
     */
    createUI() {
      // Container overlay
      const overlay = document.createElement('div');
      overlay.id = 'classroomControlOverlay';
      overlay.className = 'classroom-control-overlay';
      overlay.innerHTML = this.getOverlayHTML();
      
      document.body.appendChild(overlay);
      this.ui.overlay = overlay;
      this.ui.panel = overlay.querySelector('.cc-panel');
      this.ui.requestBadge = overlay.querySelector('.cc-request-badge');
      
      this.bindUIEvents();
      this.loadStyles();
    },

    /**
     * HTML cho overlay panel
     */
    getOverlayHTML() {
      return `
        <div class="cc-toggle-btn" title="Điều khiển lớp học">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
            <path d="M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z"/>
          </svg>
          <span class="cc-request-badge" style="display:none">0</span>
        </div>
        
        <div class="cc-panel" style="display:none">
          <div class="cc-header">
            <span class="cc-title">🎮 Điều khiển lớp</span>
            <button class="cc-close-btn" title="Đóng">×</button>
          </div>
          
          <div class="cc-body">
            <!-- Class Mode Toggle -->
            <div class="cc-section">
              <label class="cc-toggle-row">
                <span>Chế độ lớp học</span>
                <input type="checkbox" id="ccClassMode" class="cc-checkbox">
                <span class="cc-toggle-switch"></span>
              </label>
              <div class="cc-class-options" style="display:none">
                <label><input type="checkbox" id="ccOptLockInput"> Khóa chuột/phím</label>
                <label><input type="checkbox" id="ccOptForceFullscreen"> Bắt buộc toàn màn hình</label>
                <label><input type="checkbox" id="ccOptSlideSync" checked> Đồng bộ slide</label>
              </div>
            </div>
            
            <!-- Quick Controls -->
            <div class="cc-section">
              <div class="cc-btn-grid">
                <button class="cc-btn cc-btn-lock" id="ccLockScreen" title="Khóa màn hình">
                  🔒 Khóa
                </button>
                <button class="cc-btn cc-btn-attention" id="ccAttention" title="Thu hút chú ý">
                  🔔 Chú ý
                </button>
                <button class="cc-btn cc-btn-url" id="ccOpenUrl" title="Mở URL">
                  🌐 Mở web
                </button>
                <button class="cc-btn cc-btn-msg" id="ccSendMsg" title="Gửi tin nhắn">
                  💬 Tin nhắn
                </button>
              </div>
            </div>
            
            <!-- Student Requests -->
            <div class="cc-section">
              <div class="cc-section-header">
                <span>📋 Yêu cầu học sinh</span>
                <span class="cc-request-count">(0)</span>
              </div>
              <div class="cc-requests-list" id="ccRequestsList">
                <div class="cc-empty">Không có yêu cầu</div>
              </div>
            </div>
          </div>
        </div>
        
        <!-- Lock Screen Overlay (hidden by default) -->
        <div class="cc-lockscreen-preview" style="display:none">
          <span>Màn hình học sinh đang bị khóa</span>
        </div>
        
        <!-- URL Dialog -->
        <div class="cc-dialog" id="ccUrlDialog" style="display:none">
          <div class="cc-dialog-content">
            <div class="cc-dialog-header">
              <span>🌐 Mở URL trên máy học sinh</span>
              <button class="cc-dialog-close">×</button>
            </div>
            <div class="cc-dialog-body">
              <input type="text" id="ccUrlInput" placeholder="https://..." class="cc-input">
              <label><input type="checkbox" id="ccUrlFullscreen"> Toàn màn hình</label>
            </div>
            <div class="cc-dialog-footer">
              <button class="cc-btn cc-btn-cancel" id="ccUrlCancel">Hủy</button>
              <button class="cc-btn cc-btn-primary" id="ccUrlConfirm">Mở</button>
            </div>
          </div>
        </div>
        
        <!-- Message Dialog -->
        <div class="cc-dialog" id="ccMsgDialog" style="display:none">
          <div class="cc-dialog-content">
            <div class="cc-dialog-header">
              <span>💬 Gửi tin nhắn đến học sinh</span>
              <button class="cc-dialog-close">×</button>
            </div>
            <div class="cc-dialog-body">
              <textarea id="ccMsgInput" placeholder="Nhập tin nhắn..." class="cc-textarea" rows="3"></textarea>
            </div>
            <div class="cc-dialog-footer">
              <button class="cc-btn cc-btn-cancel" id="ccMsgCancel">Hủy</button>
              <button class="cc-btn cc-btn-primary" id="ccMsgConfirm">Gửi</button>
            </div>
          </div>
        </div>
      `;
    },

    /**
     * Bind UI events
     */
    bindUIEvents() {
      const overlay = this.ui.overlay;
      
      // Toggle panel
      overlay.querySelector('.cc-toggle-btn').addEventListener('click', () => {
        this.togglePanel();
      });
      
      // Close panel
      overlay.querySelector('.cc-close-btn').addEventListener('click', () => {
        this.hidePanel();
      });
      
      // Class Mode toggle
      const classModeCheckbox = overlay.querySelector('#ccClassMode');
      classModeCheckbox.addEventListener('change', (e) => {
        this.setClassMode(e.target.checked);
      });
      
      // Lock Screen
      overlay.querySelector('#ccLockScreen').addEventListener('click', () => {
        this.toggleLockScreen();
      });
      
      // Attention
      overlay.querySelector('#ccAttention').addEventListener('click', () => {
        this.sendAttention();
      });
      
      // Open URL dialog
      overlay.querySelector('#ccOpenUrl').addEventListener('click', () => {
        this.showUrlDialog();
      });
      
      // Send Message dialog
      overlay.querySelector('#ccSendMsg').addEventListener('click', () => {
        this.showMessageDialog();
      });
      
      // URL Dialog events
      overlay.querySelector('#ccUrlConfirm').addEventListener('click', () => {
        this.confirmOpenUrl();
      });
      overlay.querySelector('#ccUrlCancel').addEventListener('click', () => {
        this.hideUrlDialog();
      });
      overlay.querySelector('#ccUrlDialog .cc-dialog-close').addEventListener('click', () => {
        this.hideUrlDialog();
      });
      
      // Message Dialog events
      overlay.querySelector('#ccMsgConfirm').addEventListener('click', () => {
        this.confirmSendMessage();
      });
      overlay.querySelector('#ccMsgCancel').addEventListener('click', () => {
        this.hideMsgDialog();
      });
      overlay.querySelector('#ccMsgDialog .cc-dialog-close').addEventListener('click', () => {
        this.hideMsgDialog();
      });
      
      // Class options
      overlay.querySelector('#ccClassMode').addEventListener('change', (e) => {
        const options = overlay.querySelector('.cc-class-options');
        options.style.display = e.target.checked ? 'block' : 'none';
      });
    },

    /**
     * Bind socket events
     */
    bindSocketEvents() {
      if (!this.socket) return;
      
      // ACK từ server
      this.socket.on('classroom:ack', (data) => {
        console.log('🎮 [ClassroomControl] ACK:', data);
      });
      
      // Cập nhật requests
      this.socket.on('classroom:requestsUpdate', (data) => {
        this.state.requests = data.requests || [];
        this.renderRequests();
      });
      
      // Request mới
      this.socket.on('classroom:newRequest', (data) => {
        if (data.request) {
          this.state.requests.push(data.request);
          this.renderRequests();
          this.showRequestNotification(data.request);
        }
      });
      
      // Cập nhật state
      this.socket.on('classroom:stateUpdate', (data) => {
        if (data.state) {
          this.state.classMode = data.state.classMode;
          this.state.screenLocked = data.state.screenLocked;
          this.state.inputLocked = data.state.inputLocked;
          this.state.slideSyncEnabled = data.state.slideSyncEnabled;
          this.updateUIState();
        }
      });
      
      // Lấy state hiện tại
      this.socket.emit('classroom:getState');
      this.socket.emit('classroom:getRequests');
    },

    /**
     * Toggle panel visibility
     */
    togglePanel() {
      if (this.state.visible) {
        this.hidePanel();
      } else {
        this.showPanel();
      }
    },

    /**
     * Show panel
     */
    showPanel() {
      this.ui.panel.style.display = 'flex';
      this.state.visible = true;
    },

    /**
     * Hide panel
     */
    hidePanel() {
      this.ui.panel.style.display = 'none';
      this.state.visible = false;
    },

    /**
     * Bật/Tắt Class Mode
     */
    setClassMode(enabled) {
      const overlay = this.ui.overlay;
      const options = {
        lockInput: overlay.querySelector('#ccOptLockInput')?.checked || false,
        forceFullscreen: overlay.querySelector('#ccOptForceFullscreen')?.checked || false,
        slideSyncEnabled: overlay.querySelector('#ccOptSlideSync')?.checked !== false
      };
      
      this.state.classMode = enabled;
      
      if (this.socket) {
        this.socket.emit('classroom:classMode', { enabled, options });
      }
      
      this.updateUIState();
    },

    /**
     * Toggle Lock Screen
     */
    toggleLockScreen() {
      this.state.screenLocked = !this.state.screenLocked;
      
      if (this.socket) {
        this.socket.emit('classroom:lockScreen', {
          locked: this.state.screenLocked,
          target: 'all'
        });
      }
      
      this.updateUIState();
    },

    /**
     * Send attention signal
     */
    sendAttention() {
      if (this.socket) {
        this.socket.emit('classroom:attention', { duration: 3000 });
      }
    },

    /**
     * Show URL dialog
     */
    showUrlDialog() {
      const dialog = this.ui.overlay.querySelector('#ccUrlDialog');
      dialog.style.display = 'flex';
      dialog.querySelector('#ccUrlInput').focus();
    },

    /**
     * Hide URL dialog
     */
    hideUrlDialog() {
      const dialog = this.ui.overlay.querySelector('#ccUrlDialog');
      dialog.style.display = 'none';
      dialog.querySelector('#ccUrlInput').value = '';
    },

    /**
     * Confirm open URL
     */
    confirmOpenUrl() {
      const url = this.ui.overlay.querySelector('#ccUrlInput').value.trim();
      const fullscreen = this.ui.overlay.querySelector('#ccUrlFullscreen').checked;
      
      if (!url) {
        alert('Vui lòng nhập URL');
        return;
      }
      
      if (this.socket) {
        this.socket.emit('classroom:openUrl', { url, fullscreen, target: 'all' });
      }
      
      this.hideUrlDialog();
    },

    /**
     * Show message dialog
     */
    showMessageDialog() {
      const dialog = this.ui.overlay.querySelector('#ccMsgDialog');
      dialog.style.display = 'flex';
      dialog.querySelector('#ccMsgInput').focus();
    },

    /**
     * Hide message dialog
     */
    hideMsgDialog() {
      const dialog = this.ui.overlay.querySelector('#ccMsgDialog');
      dialog.style.display = 'none';
      dialog.querySelector('#ccMsgInput').value = '';
    },

    /**
     * Confirm send message
     */
    confirmSendMessage() {
      const message = this.ui.overlay.querySelector('#ccMsgInput').value.trim();
      
      if (!message) {
        alert('Vui lòng nhập tin nhắn');
        return;
      }
      
      if (this.socket) {
        this.socket.emit('classroom:message', { message, target: 'all' });
      }
      
      this.hideMsgDialog();
    },

    /**
     * Render student requests
     */
    renderRequests() {
      const list = this.ui.overlay.querySelector('#ccRequestsList');
      const count = this.ui.overlay.querySelector('.cc-request-count');
      const badge = this.ui.requestBadge;
      
      count.textContent = `(${this.state.requests.length})`;
      
      if (badge) {
        if (this.state.requests.length > 0) {
          badge.style.display = 'flex';
          badge.textContent = this.state.requests.length;
        } else {
          badge.style.display = 'none';
        }
      }
      
      if (this.state.requests.length === 0) {
        list.innerHTML = '<div class="cc-empty">Không có yêu cầu</div>';
        return;
      }
      
      const typeLabels = {
        speak: '🙋 Xin phát biểu',
        help: '❓ Cần trợ giúp',
        question: '💬 Có câu hỏi',
        resubmit: '📎 Xin nộp lại'
      };
      
      list.innerHTML = this.state.requests.map(req => `
        <div class="cc-request-item" data-id="${req.id}">
          <div class="cc-request-info">
            <span class="cc-request-name">${this.escapeHtml(req.studentName)}</span>
            <span class="cc-request-type">${typeLabels[req.type] || req.type}</span>
            ${req.message ? `<span class="cc-request-msg">${this.escapeHtml(req.message)}</span>` : ''}
          </div>
          <div class="cc-request-actions">
            <button class="cc-btn-approve" data-id="${req.id}" title="Chấp nhận">✓</button>
            <button class="cc-btn-dismiss" data-id="${req.id}" title="Từ chối">✕</button>
          </div>
        </div>
      `).join('');
      
      // Bind action buttons
      list.querySelectorAll('.cc-btn-approve').forEach(btn => {
        btn.addEventListener('click', () => this.handleRequest(btn.dataset.id, 'approve'));
      });
      list.querySelectorAll('.cc-btn-dismiss').forEach(btn => {
        btn.addEventListener('click', () => this.handleRequest(btn.dataset.id, 'dismiss'));
      });
    },

    /**
     * Handle student request
     */
    handleRequest(requestId, action) {
      if (this.socket) {
        this.socket.emit('classroom:handleRequest', { requestId, action });
      }
    },

    /**
     * Show request notification
     */
    showRequestNotification(request) {
      // Có thể thêm âm thanh hoặc toast notification
      console.log('🎮 [ClassroomControl] New request:', request);
    },

    /**
     * Update UI based on state
     */
    updateUIState() {
      const overlay = this.ui.overlay;
      
      // Class Mode checkbox
      const classModeCheckbox = overlay.querySelector('#ccClassMode');
      if (classModeCheckbox) {
        classModeCheckbox.checked = this.state.classMode;
      }
      
      // Class options visibility
      const options = overlay.querySelector('.cc-class-options');
      if (options) {
        options.style.display = this.state.classMode ? 'block' : 'none';
      }
      
      // Lock button
      const lockBtn = overlay.querySelector('#ccLockScreen');
      if (lockBtn) {
        if (this.state.screenLocked) {
          lockBtn.textContent = '🔓 Mở khóa';
          lockBtn.classList.add('cc-btn-active');
        } else {
          lockBtn.textContent = '🔒 Khóa';
          lockBtn.classList.remove('cc-btn-active');
        }
      }
    },

    /**
     * Load CSS styles
     */
    loadStyles() {
      if (document.querySelector('#classroomControlStyles')) return;
      
      const link = document.createElement('link');
      link.id = 'classroomControlStyles';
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
     * Destroy module
     */
    destroy() {
      if (this.ui.overlay) {
        this.ui.overlay.remove();
      }
      this.state.initialized = false;
    }
  };

  // Export
  window.ClassroomControlTeacher = ClassroomControlTeacher;
  
  console.log('🎮 [ClassroomControl] Teacher module loaded');
})();
