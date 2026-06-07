/**
 * Lazy Socket Connection Manager
 * Tối ưu kết nối socket: chỉ kết nối khi có hoạt động, disconnect khi idle
 * Version: 1.0.0
 */

(function(global) {
  'use strict';

  const CONFIG = {
    // Thời gian không hoạt động trước khi disconnect (ms)
    IDLE_TIMEOUT: 5 * 60 * 1000, // 5 phút
    
    // Thời gian giữa các heartbeat khi active
    ACTIVE_HEARTBEAT: 25000, // 25 giây
    
    // Thời gian giữa các heartbeat khi idle (trước khi disconnect)
    IDLE_HEARTBEAT: 60000, // 1 phút
    
    // Thời gian chờ trước khi reconnect
    RECONNECT_DELAY: 1000, // 1 giây
    
    // Các event được coi là hoạt động
    ACTIVITY_EVENTS: [
      'click', 'keydown', 'touchstart', 'mousemove', 'scroll',
      'focus', 'visibilitychange'
    ]
  };

  class LazySocket {
    constructor(socketInstance, options = {}) {
      this.socket = socketInstance;
      this.options = { ...CONFIG, ...options };
      
      this.isActive = true;
      this.lastActivity = Date.now();
      this.idleTimer = null;
      this.heartbeatTimer = null;
      this.isManualDisconnect = false;
      this.pendingEmits = [];
      
      this._init();
    }

    _init() {
      // Theo dõi hoạt động người dùng
      this._setupActivityTracking();
      
      // Theo dõi visibility của tab
      this._setupVisibilityTracking();
      
      // Bắt đầu idle timer
      this._resetIdleTimer();
      
      // Log trạng thái
      console.log('🔌 LazySocket initialized - sẽ tự động disconnect sau', 
        this.options.IDLE_TIMEOUT / 1000 / 60, 'phút không hoạt động');
    }

    _setupActivityTracking() {
      const trackActivity = this._throttle(() => {
        this._onActivity();
      }, 5000); // Throttle 5 giây

      this.options.ACTIVITY_EVENTS.forEach(event => {
        document.addEventListener(event, trackActivity, { passive: true });
      });
    }

    _setupVisibilityTracking() {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          // Tab bị ẩn - giảm heartbeat
          console.log('📴 Tab ẩn - giảm tần suất heartbeat');
          this._setIdleMode();
        } else {
          // Tab hiển thị lại - reconnect nếu cần
          console.log('📶 Tab hiển thị - kiểm tra kết nối');
          this._onActivity();
        }
      });
    }

    _onActivity() {
      this.lastActivity = Date.now();
      
      if (!this.isActive) {
        console.log('🔄 Phát hiện hoạt động - kích hoạt lại kết nối');
        this._setActiveMode();
      }
      
      this._resetIdleTimer();
    }

    _resetIdleTimer() {
      if (this.idleTimer) clearTimeout(this.idleTimer);
      
      this.idleTimer = setTimeout(() => {
        this._setIdleMode();
      }, this.options.IDLE_TIMEOUT);
    }

    _setActiveMode() {
      if (this.isActive) return;
      
      this.isActive = true;
      this.isManualDisconnect = false;
      
      // Reconnect nếu đã disconnect
      if (!this.socket.connected) {
        console.log('🔌 Đang kết nối lại...');
        this.socket.connect();
        
        // Gửi các emit đang pending
        this.socket.once('connect', () => {
          console.log('✅ Đã kết nối lại');
          this._flushPendingEmits();
        });
      }
      
      // Reset heartbeat interval
      this._updateHeartbeat(this.options.ACTIVE_HEARTBEAT);
    }

    _setIdleMode() {
      if (!this.isActive) return;
      
      this.isActive = false;
      console.log('💤 Chuyển sang chế độ idle - giảm tải kết nối');
      
      // Giảm heartbeat
      this._updateHeartbeat(this.options.IDLE_HEARTBEAT);
      
      // Nếu tab ẩn, disconnect sau thời gian idle
      if (document.hidden) {
        setTimeout(() => {
          if (!this.isActive && document.hidden) {
            this._disconnect();
          }
        }, 30000); // 30 giây sau khi idle và tab ẩn
      }
    }

    _disconnect() {
      if (!this.socket.connected) return;
      
      console.log('📴 Disconnect để tiết kiệm tài nguyên');
      this.isManualDisconnect = true;
      this.socket.disconnect();
    }

    _updateHeartbeat(interval) {
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
      
      this.heartbeatTimer = setInterval(() => {
        if (this.socket.connected) {
          // Ping nhẹ để giữ kết nối
          this.socket.emit('heartbeat', { ts: Date.now() });
        }
      }, interval);
    }

    _flushPendingEmits() {
      while (this.pendingEmits.length > 0) {
        const { event, data } = this.pendingEmits.shift();
        this.socket.emit(event, data);
      }
    }

    _throttle(fn, delay) {
      let lastCall = 0;
      return (...args) => {
        const now = Date.now();
        if (now - lastCall >= delay) {
          lastCall = now;
          fn(...args);
        }
      };
    }

    // Public API: Emit với auto-reconnect
    emit(event, data) {
      this._onActivity();
      
      if (this.socket.connected) {
        this.socket.emit(event, data);
      } else {
        // Queue emit và reconnect
        this.pendingEmits.push({ event, data });
        this._setActiveMode();
      }
    }

    // Public API: Buộc reconnect
    forceConnect() {
      this._onActivity();
      this._setActiveMode();
    }

    // Public API: Lấy trạng thái
    getStatus() {
      return {
        connected: this.socket.connected,
        isActive: this.isActive,
        lastActivity: this.lastActivity,
        pendingEmits: this.pendingEmits.length,
        idleSince: this.isActive ? null : Date.now() - this.lastActivity
      };
    }

    // Public API: Cleanup
    destroy() {
      if (this.idleTimer) clearTimeout(this.idleTimer);
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
      this.pendingEmits = [];
    }
  }

  // Export
  global.LazySocket = LazySocket;

})(typeof window !== 'undefined' ? window : this);
