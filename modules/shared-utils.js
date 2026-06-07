/**
 * Shared Utilities Module
 * Các hàm dùng chung giữa teacher.html và student.html
 * 
 * Sử dụng: window.SharedUtils.escapeHtml('text')
 */
(function () {
  'use strict';

  const SharedUtils = {};

  // ===== SCRIPT LOADER =====
  /**
   * Load script động với Promise
   * @param {string} src - URL của script
   * @returns {Promise}
   */
  SharedUtils.loadScript = function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  };

  // ===== HTML ESCAPE =====
  /**
   * Escape HTML để tránh XSS
   * @param {string} s - Chuỗi cần escape
   * @returns {string}
   */
  SharedUtils.escapeHtml = function escapeHtml(s) {
    const str = String(s ?? '');
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  // ===== BOOLEAN NORMALIZATION =====
  /**
   * Chuẩn hóa giá trị boolean từ nhiều dạng input
   * @param {*} answer - Giá trị cần chuẩn hóa
   * @returns {boolean|null}
   */
  SharedUtils.normalizeBooleanAnswer = function normalizeBooleanAnswer(answer) {
    if (answer === true || answer === 'true' || answer === 1 || answer === '1') return true;
    if (answer === false || answer === 'false' || answer === 0 || answer === '0') return false;
    const s = String(answer ?? '').trim().toLowerCase();
    if (s === 'đúng' || s === 'dung' || s === 'yes' || s === 'có' || s === 'co') return true;
    if (s === 'sai' || s === 'no' || s === 'không' || s === 'khong') return false;
    return null;
  };

  // ===== OPTIONS NORMALIZATION =====
  /**
   * Chuẩn hóa options từ string hoặc array
   * @param {string|Array} options - Options dạng string (mỗi dòng 1 option) hoặc array
   * @returns {Array<string>}
   */
  SharedUtils.normalizeOptions = function normalizeOptions(options) {
    if (!options) return [];
    if (Array.isArray(options)) {
      return options.map(o => String(o ?? '').trim()).filter(Boolean);
    }
    return String(options)
      .split('\n')
      .map(o => o.trim())
      .filter(Boolean);
  };

  // ===== ANSWER NORMALIZATION =====
  /**
   * Chuẩn hóa answer từ nhiều dạng
   * @param {*} answer - Answer dạng string, array, hoặc number
   * @returns {Array<string>}
   */
  SharedUtils.normalizeAnswer = function normalizeAnswer(answer) {
    if (!answer && answer !== 0) return [];
    if (Array.isArray(answer)) {
      return answer.map(a => String(a ?? '').trim());
    }
    if (typeof answer === 'number') return [String(answer)];
    return String(answer)
      .split('\n')
      .map(a => a.trim())
      .filter(Boolean);
  };

  // ===== URL CONVERSION =====
  /**
   * Chuyển đổi local path thành URL tương đối
   * @param {string} url - URL hoặc path
   * @returns {string}
   */
  SharedUtils.convertLocalPath = function convertLocalPath(url) {
    if (!url) return '';
    let u = String(url).trim();
    
    // Absolute URL - giữ nguyên
    if (/^https?:\/\//i.test(u)) return u;
    if (/^\/\//i.test(u)) return u;
    if (/^data:/i.test(u)) return u;
    if (/^blob:/i.test(u)) return u;
    
    // Local path - convert
    u = u.replace(/\\/g, '/');
    if (u.startsWith('/')) return u;
    if (u.startsWith('./')) return u;
    
    // Relative path
    return '/' + u;
  };

  // ===== TIME FORMATTING =====
  /**
   * Format milliseconds thành mm:ss
   * @param {number} ms - Milliseconds
   * @returns {string}
   */
  SharedUtils.formatCountdownMs = function formatCountdownMs(ms) {
    const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  /**
   * Format seconds thành mm:ss
   * @param {number} seconds - Seconds
   * @returns {string}
   */
  SharedUtils.formatTime = function formatTime(seconds) {
    const s = Math.max(0, Math.floor(seconds || 0));
    const min = Math.floor(s / 60);
    const sec = s % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  /**
   * Format seconds thành hh:mm:ss (nếu > 1 giờ) hoặc mm:ss
   * @param {number} seconds - Seconds
   * @returns {string}
   */
  SharedUtils.formatDuration = function formatDuration(seconds) {
    const s = Math.max(0, Math.floor(seconds || 0));
    const hr = Math.floor(s / 3600);
    const min = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (hr > 0) {
      return `${hr}:${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
    }
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  // ===== MATH UTILITIES =====
  /**
   * Clamp value trong khoảng [0, 1]
   * @param {number} n - Giá trị
   * @returns {number}
   */
  SharedUtils.clamp01 = function clamp01(n) {
    const x = Number(n);
    if (!Number.isFinite(x)) return 0;
    return Math.max(0, Math.min(1, x));
  };

  /**
   * Clamp value trong khoảng [min, max]
   * @param {number} n - Giá trị
   * @param {number} min - Giá trị tối thiểu
   * @param {number} max - Giá trị tối đa
   * @returns {number}
   */
  SharedUtils.clamp = function clamp(n, min, max) {
    const x = Number(n);
    if (!Number.isFinite(x)) return min;
    return Math.max(min, Math.min(max, x));
  };

  // ===== DEEP CLONE =====
  /**
   * Deep clone object
   * @param {*} obj - Object cần clone
   * @returns {*}
   */
  SharedUtils.deepClone = function deepClone(obj) {
    try {
      if (typeof structuredClone === 'function') {
        return structuredClone(obj);
      }
      return JSON.parse(JSON.stringify(obj));
    } catch (_) {
      return JSON.parse(JSON.stringify(obj || {}));
    }
  };

  // ===== UID GENERATOR =====
  /**
   * Tạo unique ID
   * @param {string} prefix - Prefix cho ID
   * @returns {string}
   */
  SharedUtils.uid = function uid(prefix) {
    const p = prefix || 'id';
    return `${p}_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
  };

  // ===== WEB GAME TYPE CHECKER =====
  /**
   * Kiểm tra xem game type có phải web game không
   * @param {string} gameType - Loại game
   * @returns {boolean}
   */
  SharedUtils.isWebMasterGameType = function isWebMasterGameType(gameType) {
    const gt = String(gameType || '');
    return gt.startsWith('web:');
  };

  /**
   * Lấy danh sách web game entries
   * @param {string} gameType - Loại game (e.g., 'web:maze-quest')
   * @returns {Object|null}
   */
  SharedUtils.getWebGameEntries = function getWebGameEntries(gameType) {
    const gt = String(gameType || '');
    if (gt === 'web:demo-clickspeed') {
      return {
        teacherUrl: '/games/demo-clickspeed/teacher.html',
        studentUrl: '/games/demo-clickspeed/student.html'
      };
    }
    if (gt === 'web:maze-quest') {
      return {
        teacherUrl: '/games/maze-quest/teacher.html',
        studentUrl: '/games/maze-quest/student.html'
      };
    }
    if (gt === 'web:quiz-sprint') {
      return {
        teacherUrl: '/games/quiz-sprint/teacher.html',
        studentUrl: '/games/quiz-sprint/student.html'
      };
    }
    return null;
  };

  // ===== PEERGRADE MIGRATION =====
  /**
   * Migrate peergrade criteria to rubric format
   * @param {Array} list - Danh sách criteria cũ
   * @returns {Array}
   */
  SharedUtils.migratePeergradeCriteriaToRubric = function migratePeergradeCriteriaToRubric(list) {
    if (!Array.isArray(list)) return [];
    return list.map((c, idx) => {
      if (c && typeof c === 'object' && Array.isArray(c.levels)) {
        return c; // Đã là rubric format
      }
      // Migrate từ format cũ
      const name = String(c?.name || c?.label || `Tiêu chí ${idx + 1}`);
      const maxScore = Number(c?.maxScore) || Number(c?.max) || 10;
      return {
        name,
        maxScore,
        levels: [
          { score: 0, label: 'Chưa đạt' },
          { score: Math.round(maxScore * 0.5), label: 'Đạt' },
          { score: maxScore, label: 'Tốt' }
        ]
      };
    });
  };

  // ===== SERVER BOOT WATCHER =====
  let __serverBootId = null;
  let __serverBootCheckInterval = null;

  /**
   * Khởi tạo watcher để phát hiện server restart
   * @param {Function} onRestart - Callback khi server restart
   */
  SharedUtils.initServerBootWatcher = function initServerBootWatcher(onRestart) {
    const check = async () => {
      try {
        const res = await fetch('/api/boot-id', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const newId = data?.bootId || data?.id;
        if (!newId) return;
        if (__serverBootId && __serverBootId !== newId) {
          console.log('[ServerWatcher] Server restarted, reloading...');
          if (typeof onRestart === 'function') {
            onRestart();
          } else {
            location.reload();
          }
        }
        __serverBootId = newId;
      } catch (_) {
        // ignore
      }
    };

    if (__serverBootCheckInterval) {
      clearInterval(__serverBootCheckInterval);
    }
    __serverBootCheckInterval = setInterval(check, 10000);
    check();
  };

  // ===== SLIDE HELPERS =====
  /**
   * Tìm slide theo ID an toàn
   * @param {Array} slides - Danh sách slides
   * @param {string} slideId - ID cần tìm
   * @returns {Object|null}
   */
  SharedUtils.getSlideByIdSafe = function getSlideByIdSafe(slides, slideId) {
    if (!Array.isArray(slides) || !slideId) return null;
    const id = String(slideId).trim();
    return slides.find(s => s && String(s.id || '').trim() === id) || null;
  };

  /**
   * Lấy active child ID cho master slide
   * @param {Object} design - Slide design object
   * @returns {string}
   */
  SharedUtils.getActiveChildIdForMaster = function getActiveChildIdForMaster(design) {
    if (!design || typeof design !== 'object') return '';
    const master = design.master || design;
    return String(master.activeChildId || '') || '';
  };

  // ===== MEDIA URL DETECTION =====
  /**
   * Detect loại media từ URL
   * @param {string} url - URL cần detect
   * @returns {string} - 'youtube' | 'video' | 'audio' | 'image' | 'pdf' | 'office' | 'unknown'
   */
  SharedUtils.detectMediaType = function detectMediaType(url) {
    if (!url) return 'unknown';
    const u = String(url).toLowerCase().trim();
    
    // YouTube
    if (/youtube\.com|youtu\.be/i.test(u)) return 'youtube';
    
    // Video
    if (/\.(mp4|webm|ogg|mov|avi|mkv)(\?|$)/i.test(u)) return 'video';
    
    // Audio
    if (/\.(mp3|wav|ogg|m4a|aac|flac)(\?|$)/i.test(u)) return 'audio';
    
    // Image
    if (/\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)(\?|$)/i.test(u)) return 'image';
    
    // PDF
    if (/\.pdf(\?|$)/i.test(u)) return 'pdf';
    
    // Office
    if (/\.(doc|docx|xls|xlsx|ppt|pptx)(\?|$)/i.test(u)) return 'office';
    
    return 'unknown';
  };

  // ===== DEBOUNCE / THROTTLE =====
  /**
   * Debounce function
   * @param {Function} fn - Function cần debounce
   * @param {number} delay - Delay in ms
   * @returns {Function}
   */
  SharedUtils.debounce = function debounce(fn, delay) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  };

  /**
   * Throttle function
   * @param {Function} fn - Function cần throttle
   * @param {number} limit - Limit in ms
   * @returns {Function}
   */
  SharedUtils.throttle = function throttle(fn, limit) {
    let inThrottle = false;
    return function (...args) {
      if (!inThrottle) {
        fn.apply(this, args);
        inThrottle = true;
        setTimeout(() => { inThrottle = false; }, limit);
      }
    };
  };

  // ===== LOCAL STORAGE HELPERS =====
  /**
   * Get item từ localStorage với fallback
   * @param {string} key - Key
   * @param {*} fallback - Giá trị mặc định
   * @returns {*}
   */
  SharedUtils.getLocalStorage = function getLocalStorage(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      if (val === null) return fallback;
      return JSON.parse(val);
    } catch (_) {
      return fallback;
    }
  };

  /**
   * Set item vào localStorage
   * @param {string} key - Key
   * @param {*} value - Value
   */
  SharedUtils.setLocalStorage = function setLocalStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      // ignore
    }
  };

  // ===== MASTER/SLAVE SLIDE UTILITIES =====

  /**
   * Lấy active child ID cho master slide
   * @param {number} parentSlideNumber - Số slide cha
   * @param {Object} design - Design object
   * @returns {string}
   */
  SharedUtils.getActiveChildIdForMaster = function getActiveChildIdForMaster(parentSlideNumber, design) {
    const key = String(parentSlideNumber);
    const st = window.__sliMasterPresentState && window.__sliMasterPresentState[key] ? window.__sliMasterPresentState[key] : null;
    if (st && st.activeChildId) return String(st.activeChildId);
    const m = design && design.sliMaster && typeof design.sliMaster === 'object' ? design.sliMaster : null;
    if (m && m.activeChildId) return String(m.activeChildId);
    if (m && Array.isArray(m.children) && m.children.length) return String(m.children[0]);
    return '';
  };

  /**
   * Tạo/lấy frame để render child slide trong master slide
   * @param {HTMLElement} host - Host element
   * @param {Object} frameRect - Frame rect { x, y, w, h }
   * @returns {HTMLElement|null}
   */
  SharedUtils.ensureMasterChildFrameInStage = function ensureMasterChildFrameInStage(host, frameRect) {
    if (!host || !host.querySelector) return null;
    const stage = host.querySelector('.sli-stage');
    if (!stage) return null;

    let frame = stage.querySelector('.sli-master-child-frame');
    if (!frame) {
      frame = document.createElement('div');
      frame.className = 'sli-master-child-frame';
      stage.appendChild(frame);
    }

    const x = Number(frameRect?.x) || 0;
    const y = Number(frameRect?.y) || 0;
    const w = Math.max(10, Number(frameRect?.w) || 10);
    const h = Math.max(10, Number(frameRect?.h) || 10);

    frame.style.position = 'absolute';
    frame.style.left = x + 'px';
    frame.style.top = y + 'px';
    frame.style.width = w + 'px';
    frame.style.height = h + 'px';
    frame.style.overflow = 'auto';
    frame.style.zIndex = '99999';
    frame.style.pointerEvents = 'auto';

    return frame;
  };

  // ===== SERVER BOOT WATCHER =====

  /**
   * Khởi tạo watcher theo dõi server restart
   * @param {string} sessionKeyToClear - Key trong localStorage/sessionStorage cần xóa khi server restart
   * @param {string} storageType - 'localStorage' hoặc 'sessionStorage'
   */
  SharedUtils.initServerBootWatcher = function initServerBootWatcher(sessionKeyToClear, storageType) {
    const key = 'serverBootTs';
    const storage = storageType === 'localStorage' ? localStorage : sessionStorage;
    const clearStorage = storageType === 'localStorage' ? localStorage : sessionStorage;
    
    const poll = async () => {
      try {
        const res = await fetch('/api/server-boot', { cache: 'no-store' });
        const data = await res.json();
        if (!data || !data.success) return;
        const bootTs = String(data.bootTs || '');
        const prev = sessionStorage.getItem(key) || '';
        if (prev && bootTs && prev !== bootTs) {
          // Server đã restart - xóa session đăng nhập để yêu cầu đăng nhập lại
          if (sessionKeyToClear) {
            clearStorage.removeItem(sessionKeyToClear);
          }
          sessionStorage.setItem(key, bootTs);
          console.log('🔄 Server đã khởi động lại - yêu cầu đăng nhập lại');
          location.reload();
          return;
        }
        if (!prev && bootTs) sessionStorage.setItem(key, bootTs);
      } catch (_) {}
    };
    poll();
    setInterval(poll, 10000);
  };

  /**
   * Throttle function - chỉ cho phép gọi hàm tối đa 1 lần trong khoảng thời gian
   * @param {Function} fn - Hàm cần throttle
   * @param {number} waitMs - Thời gian chờ (ms)
   * @returns {Function}
   */
  SharedUtils.throttle = function throttle(fn, waitMs) {
    let t0 = 0;
    let timer = null;
    let lastArgs = null;
    const wait = Math.max(0, Number(waitMs) || 0);
    const run = () => {
      timer = null;
      t0 = Date.now();
      try { fn.apply(null, lastArgs || []); } catch (_) {}
      lastArgs = null;
    };
    return function throttled() {
      lastArgs = Array.from(arguments);
      const now = Date.now();
      const dt = now - t0;
      if (!timer) {
        if (dt >= wait) run();
        else timer = setTimeout(run, wait - dt);
      }
    };
  };

  // ===== LAZY CONNECTION MANAGER FACTORY =====

  /**
   * Tạo Lazy Connection Manager để tiết kiệm tài nguyên khi idle
   * @param {Object} socket - Socket.IO instance
   * @param {Object} options - Cấu hình
   * @param {number} options.idleTimeout - Thời gian timeout (ms), mặc định 5 phút
   * @param {string[]} options.events - Danh sách events để theo dõi
   * @param {string} options.role - 'student' hoặc 'teacher' (cho log)
   * @returns {Object} LazyConnection instance
   */
  SharedUtils.createLazyConnection = function createLazyConnection(socket, options) {
    const opts = options || {};
    const IDLE_TIMEOUT = opts.idleTimeout || 5 * 60 * 1000;
    const events = opts.events || ['click', 'keydown', 'touchstart', 'scroll', 'focus'];
    const role = opts.role || 'user';

    const lc = {
      IDLE_TIMEOUT: IDLE_TIMEOUT,
      lastActivity: Date.now(),
      isIdle: false,
      idleTimer: null,

      init() {
        const trackActivity = lc._throttle(() => lc.onActivity(), 5000);
        events.forEach(e => document.addEventListener(e, trackActivity, { passive: true }));

        document.addEventListener('visibilitychange', () => {
          if (document.hidden) {
            lc.enterIdle();
          } else {
            lc.onActivity();
          }
        });

        socket.on('heartbeat:ack', () => {});
        lc.resetIdleTimer();
        console.log(`🔌 ${role} LazyConnection initialized`);
      },

      onActivity() {
        lc.lastActivity = Date.now();
        if (lc.isIdle) lc.exitIdle();
        lc.resetIdleTimer();
      },

      resetIdleTimer() {
        if (lc.idleTimer) clearTimeout(lc.idleTimer);
        lc.idleTimer = setTimeout(() => lc.enterIdle(), lc.IDLE_TIMEOUT);
      },

      enterIdle() {
        if (lc.isIdle) return;
        lc.isIdle = true;
        console.log(`💤 ${role}: Chế độ idle`);
        if (socket.connected) socket.emit('idle:enter');
      },

      exitIdle() {
        if (!lc.isIdle) return;
        lc.isIdle = false;
        console.log(`🔄 ${role}: Hoạt động trở lại`);
        if (socket.connected) {
          socket.emit('idle:exit');
        } else {
          socket.connect();
        }
      },

      _throttle(fn, delay) {
        let last = 0;
        return (...args) => {
          const now = Date.now();
          if (now - last >= delay) { last = now; fn(...args); }
        };
      }
    };

    return lc;
  };

  // ===== LAZY MODULE LOADER FACTORY =====

  /**
   * Tạo lazy loader cho một module
   * @param {string} checkProperty - Property trên window để kiểm tra module đã load chưa
   * @param {string|string[]} scripts - Script(s) cần load
   * @returns {Function} Async loader function
   */
  SharedUtils.createLazyLoader = function createLazyLoader(checkProperty, scripts) {
    const scriptList = Array.isArray(scripts) ? scripts : [scripts];
    return async function() {
      if (window[checkProperty]) return;
      if (scriptList.length === 1) {
        await SharedUtils.loadScript(scriptList[0]);
      } else {
        await Promise.all(scriptList.map(s => SharedUtils.loadScript(s)));
      }
    };
  };

  /**
   * Tạo nhiều lazy loaders từ config object
   * @param {Object} config - { loaderName: { check: 'PropertyName', scripts: [...] } }
   * @returns {Object} Object chứa các loader functions
   */
  SharedUtils.createLazyLoaders = function createLazyLoaders(config) {
    const loaders = {};
    for (const [name, opts] of Object.entries(config)) {
      loaders[name] = SharedUtils.createLazyLoader(opts.check, opts.scripts);
    }
    return loaders;
  };

  // ===== EXPORT =====
  window.SharedUtils = SharedUtils;

  // Backward compatibility - expose commonly used functions globally
  if (typeof window.escapeHtml === 'undefined') {
    window.escapeHtml = SharedUtils.escapeHtml;
  }
  if (typeof window.loadScript === 'undefined') {
    window.loadScript = SharedUtils.loadScript;
  }

})();
