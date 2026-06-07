/**
 * Student Core Module - Quản lý trạng thái và logic chính
 * Tách từ student.html để caching và tái sử dụng
 * Version: 1.0.0
 */

(function(window) {
  'use strict';

  // ==================== STATE MANAGEMENT ====================
  const StudentCore = {
    // Trạng thái đăng nhập
    studentName: '',
    studentClass: '',
    studentRosterId: null,
    groupMembers: [],
    isGroupMode: false,
    
    // Trạng thái bài giảng
    questions: [],
    currentSlide: 0,
    score: 0,
    answered: new Set(),
    questionResults: [],
    
    // Trạng thái sync
    isSyncMode: true,
    hasJoinedLesson: false,
    joinedLessonPath: null,
    teacherMaxSlide: 0,
    isApplyingRemoteSlide: false,
    currentRoomCode: '',
    
    // Master câu hỏi
    inMasterMode: false,
    currentMasterSlideNumber: null,
    masterResultsAvailableFor: null,
    masterResultsPayload: null,
    masterResultsRequested: false,
    
    // Kết quả
    ketQuaTheoThuTuGoc: {},
    studentAnswerHistory: [],
    
    // Title slide
    hasTitleSlide: false,
    
    // Info page tracking
    infoPageIndexBySlide: {},
    
    // Socket reference
    socket: null,
    
    // Callbacks
    onSlideChange: null,
    onScoreUpdate: null,
    onSyncReceived: null
  };

  // ==================== INITIALIZATION ====================
  
  /**
   * Khởi tạo StudentCore
   */
  StudentCore.init = function(options = {}) {
    console.log('🎓 [StudentCore] Initializing...');
    
    // Load saved state
    this.loadSavedState();
    
    // Parse questions
    if (window.questionsData && Array.isArray(window.questionsData)) {
      this.parseQuestions(window.questionsData);
    }
    
    // Register service worker
    this.registerServiceWorker();
    
    // Setup socket if provided
    if (options.socket) {
      this.socket = options.socket;
    }
    
    console.log('✅ [StudentCore] Initialized with', this.questions.length, 'questions');
    return this;
  };

  /**
   * Load saved state từ localStorage
   */
  StudentCore.loadSavedState = function() {
    try {
      const savedLogin = localStorage.getItem('studentLoginData');
      if (savedLogin) {
        const data = JSON.parse(savedLogin);
        this.studentName = data.name || '';
        this.studentClass = data.class || '';
        this.studentRosterId = data.rosterId || null;
        this.groupMembers = data.members || [];
        this.isGroupMode = data.isGroup || false;
      }
      
      this.hasJoinedLesson = localStorage.getItem('hasJoinedLesson') === 'true';
      this.joinedLessonPath = localStorage.getItem('joinedLessonPath') || null;
      this.currentRoomCode = sessionStorage.getItem('studentRoomCode') || 
                            localStorage.getItem('studentRoomCode') || '';
      
    } catch (e) {
      console.warn('[StudentCore] Failed to load saved state:', e);
    }
  };

  /**
   * Parse và chuẩn hóa questions
   */
  StudentCore.parseQuestions = function(questionsData) {
    // Check title slide
    this.hasTitleSlide = questionsData.length > 0 && typeof questionsData[0] === 'string';
    
    // Filter out title
    let rawQuestions = this.hasTitleSlide ? questionsData.slice(1) : questionsData;
    
    // Normalize và lưu
    this.questions = rawQuestions.map((q, i) => {
      if (!q || typeof q !== 'object') return null;
      
      // Normalize options
      if (q.options) {
        q.options = this.normalizeOptions(q.options);
      }
      
      // Normalize answer
      if (q.answer !== undefined) {
        q.answer = this.normalizeAnswer(q.answer, q.type);
      }
      
      // Store original index
      q.__originIndex = i;
      
      return q;
    }).filter(Boolean);
    
    // Init results array
    this.questionResults = new Array(this.questions.length).fill(null);
  };

  /**
   * Register Service Worker
   */
  StudentCore.registerServiceWorker = function() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .then(reg => {
          console.log('✅ [SW] Registered:', reg.scope);
          
          // Check for updates
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                console.log('📦 [SW] New version available');
                // Có thể hiển thị thông báo cho user
              }
            });
          });
        })
        .catch(err => {
          console.warn('[SW] Registration failed:', err);
        });
    }
  };

  // ==================== HELPER FUNCTIONS ====================

  /**
   * Chuẩn hóa options
   */
  StudentCore.normalizeOptions = function(options) {
    if (!options) return [];
    if (Array.isArray(options)) return options;
    
    if (typeof options === 'string') {
      if (options.includes('|')) {
        return options.split('|').map(s => s.trim()).filter(Boolean);
      }
      return options.split('\n').map(s => s.trim()).filter(Boolean);
    }
    
    return [];
  };

  /**
   * Chuẩn hóa answer
   */
  StudentCore.normalizeAnswer = function(answer, questionType) {
    if (answer === undefined || answer === null) return answer;
    if (typeof answer === 'boolean' || typeof answer === 'number') return answer;
    if (Array.isArray(answer)) return answer;
    
    if (typeof answer === 'string') {
      // Boolean type
      if (questionType === 'boolean') {
        const firstLine = answer.split(/\r?\n/).map(s => s.trim()).filter(Boolean)[0] || '';
        const t = firstLine.toLowerCase();
        if (t === 'true' || t === 'đúng' || t === 'dung' || t === '1') return true;
        if (t === 'false' || t === 'sai' || t === '0') return false;
      }
      
      // Fill type - keep as string
      if (questionType === 'fill' || questionType === 'sapxepcau') {
        return answer;
      }
      
      // Fillkeotha - always return array
      if (questionType === 'fillkeotha') {
        const s = answer.trim();
        if (!s) return [];
        if (s.includes('|')) return s.split('|').map(x => x.trim()).filter(Boolean);
        if (/\r?\n/.test(s)) return s.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
        if (s.includes(',')) return s.split(',').map(x => x.trim()).filter(Boolean);
        return [s];
      }
      
      // Other types - split to array
      if (answer.includes('|')) {
        return answer.split('|').map(s => s.trim()).filter(Boolean);
      }
      return answer.split('\n').map(s => s.trim()).filter(Boolean);
    }
    
    return answer;
  };

  /**
   * Lấy slide number từ question index
   */
  StudentCore.getSlideNumber = function(questionIndex) {
    return this.hasTitleSlide ? questionIndex + 2 : questionIndex + 1;
  };

  /**
   * Lấy question index từ slide number
   */
  StudentCore.getQuestionIndex = function(slideNumber) {
    return this.hasTitleSlide ? slideNumber - 2 : slideNumber - 1;
  };

  /**
   * Kiểm tra có phải title slide
   */
  StudentCore.isTitleSlide = function(slideNumber) {
    return this.hasTitleSlide && slideNumber === 1;
  };

  /**
   * Lấy question theo slide number
   */
  StudentCore.getQuestionBySlide = function(slideNumber) {
    const idx = this.getQuestionIndex(slideNumber);
    return (idx >= 0 && idx < this.questions.length) ? this.questions[idx] : null;
  };

  /**
   * Tổng số slides
   */
  StudentCore.getTotalSlides = function() {
    return this.hasTitleSlide ? this.questions.length + 1 : this.questions.length;
  };

  // ==================== SCORE & RESULTS ====================

  /**
   * Cập nhật điểm
   */
  StudentCore.addScore = function(points = 1) {
    this.score += points;
    if (this.onScoreUpdate) {
      this.onScoreUpdate(this.score);
    }
  };

  /**
   * Ghi nhận kết quả câu hỏi
   */
  StudentCore.recordResult = function(slideNumber, isCorrect, answer) {
    const qIndex = this.getQuestionIndex(slideNumber);
    if (qIndex >= 0 && qIndex < this.questions.length) {
      this.questionResults[qIndex] = isCorrect;
      
      const q = this.questions[qIndex];
      if (q && q.__originIndex !== undefined) {
        this.ketQuaTheoThuTuGoc[q.__originIndex] = isCorrect;
      }
    }
    
    // Thêm vào answer history
    const q = this.getQuestionBySlide(slideNumber);
    if (q) {
      this.studentAnswerHistory.push({
        slideNumber,
        question: q.text || q.question || `Câu ${slideNumber}`,
        answer: answer,
        isCorrect: isCorrect,
        score: isCorrect ? 1 : 0,
        time: new Date().toLocaleTimeString('vi-VN')
      });
    }
  };

  /**
   * Đánh dấu đã trả lời
   */
  StudentCore.markAnswered = function(slideNumber) {
    this.answered.add(slideNumber);
  };

  /**
   * Kiểm tra đã trả lời chưa
   */
  StudentCore.isAnswered = function(slideNumber) {
    return this.answered.has(slideNumber);
  };

  /**
   * Tổng hợp đúng/sai theo thứ tự gốc
   */
  StudentCore.getSummaryString = function() {
    const dung = [];
    const sai = [];
    
    const thuTu = Object.keys(this.ketQuaTheoThuTuGoc)
      .map(Number)
      .sort((a, b) => a - b);
    
    thuTu.forEach(i => {
      if (this.ketQuaTheoThuTuGoc[i] === true) dung.push(i);
      else if (this.ketQuaTheoThuTuGoc[i] === false) sai.push(i);
    });
    
    return `${dung.join(',')}_${sai.join(',')}`;
  };

  // ==================== NAVIGATION ====================

  /**
   * Chuyển slide
   */
  StudentCore.goToSlide = function(slideNumber, options = {}) {
    const { force = false, isRemote = false } = options;
    
    // Check sync mode
    if (this.isSyncMode && this.studentName && !isRemote && !force) {
      console.log('🔒 [StudentCore] Navigation blocked in sync mode');
      return false;
    }
    
    // Validate slide number
    const total = this.getTotalSlides();
    if (slideNumber < 1 || slideNumber > total) {
      console.warn('[StudentCore] Invalid slide number:', slideNumber);
      return false;
    }
    
    // Check teacher limit
    if (!isRemote && this.teacherMaxSlide > 0 && slideNumber > this.teacherMaxSlide) {
      console.log('🔒 [StudentCore] Cannot go beyond teacher slide:', this.teacherMaxSlide);
      return false;
    }
    
    this.currentSlide = slideNumber;
    
    if (this.onSlideChange) {
      this.onSlideChange(slideNumber, { isRemote });
    }
    
    return true;
  };

  /**
   * Apply remote slide (từ teacher sync)
   */
  StudentCore.applyRemoteSlide = function(slideNumber) {
    this.isApplyingRemoteSlide = true;
    try {
      // Update max slide
      if (slideNumber > this.teacherMaxSlide) {
        this.teacherMaxSlide = slideNumber;
      }
      
      this.goToSlide(slideNumber, { isRemote: true });
      
      if (this.onSyncReceived) {
        this.onSyncReceived(slideNumber);
      }
    } finally {
      this.isApplyingRemoteSlide = false;
    }
  };

  // ==================== LOGIN/LOGOUT ====================

  /**
   * Đăng nhập
   */
  StudentCore.login = function(data) {
    this.studentName = data.name || '';
    this.studentClass = data.class || '';
    this.studentRosterId = data.rosterId || null;
    this.groupMembers = data.members || [];
    this.isGroupMode = data.isGroup || false;
    
    // Save to localStorage
    localStorage.setItem('studentLoginData', JSON.stringify(data));
    
    console.log('✅ [StudentCore] Logged in as:', this.studentName);
  };

  /**
   * Đăng xuất
   */
  StudentCore.logout = function() {
    // Notify server if socket exists
    if (this.socket) {
      this.socket.emit('studentLogout');
    }
    
    // Clear state
    this.studentName = '';
    this.studentClass = '';
    this.studentRosterId = null;
    this.groupMembers = [];
    this.isGroupMode = false;
    this.hasJoinedLesson = false;
    this.joinedLessonPath = null;
    
    // Clear storage
    localStorage.removeItem('studentLoginData');
    localStorage.removeItem('hasJoinedLesson');
    localStorage.removeItem('joinedLessonPath');
    localStorage.removeItem('currentLesson');
    localStorage.removeItem('currentLessonTitle');
    localStorage.removeItem('currentLessonRev');
    sessionStorage.removeItem('studentRoomCode');
    localStorage.removeItem('studentRoomCode');
    
    console.log('✅ [StudentCore] Logged out');
  };

  /**
   * Tham gia bài giảng
   */
  StudentCore.joinLesson = function(lessonPath, title, rev) {
    this.hasJoinedLesson = true;
    this.joinedLessonPath = lessonPath;
    
    localStorage.setItem('hasJoinedLesson', 'true');
    localStorage.setItem('joinedLessonPath', lessonPath);
    localStorage.setItem('currentLesson', lessonPath);
    if (title) localStorage.setItem('currentLessonTitle', title);
    if (rev) localStorage.setItem('currentLessonRev', rev);
    
    // Notify server
    if (this.socket) {
      this.socket.emit('studentJoinedLesson', { lessonPath });
    }
    
    console.log('✅ [StudentCore] Joined lesson:', lessonPath);
  };

  // ==================== UTILITIES ====================

  /**
   * Shuffle array (Fisher-Yates)
   */
  StudentCore.shuffleArray = function(array) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  /**
   * Escape HTML
   */
  StudentCore.escapeHtml = function(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  };

  /**
   * Convert local path to URL
   */
  StudentCore.convertLocalPath = function(url) {
    if (window.MediaUtils?.normalizeRuntimeUrl) {
      return window.MediaUtils.normalizeRuntimeUrl(url);
    }
    if (!url) return url;
    if (/^https?:\/\//i.test(url)) return url;
    
    const u0 = String(url).replace(/\\/g, '/');
    const idx = u0.toLowerCase().indexOf('/data/');
    if (idx >= 0) return '/data/' + u0.slice(idx + '/data/'.length);
    
    const match = u0.match(/appcode\/data\/(.+)$/i);
    if (match) return '/data/' + match[1];
    
    if (!u0.includes('/')) return '/data/' + u0;
    return u0;
  };

  /**
   * Clear cache manually
   */
  StudentCore.clearCache = function() {
    return new Promise((resolve, reject) => {
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        const messageChannel = new MessageChannel();
        messageChannel.port1.onmessage = (event) => {
          if (event.data.success) {
            console.log('✅ [StudentCore] Cache cleared');
            resolve(true);
          } else {
            reject(new Error('Failed to clear cache'));
          }
        };
        navigator.serviceWorker.controller.postMessage(
          { action: 'clearCache' },
          [messageChannel.port2]
        );
      } else {
        resolve(false);
      }
    });
  };

  /**
   * Get cache size
   */
  StudentCore.getCacheSize = function() {
    return new Promise((resolve) => {
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        const messageChannel = new MessageChannel();
        messageChannel.port1.onmessage = (event) => {
          resolve(event.data.size || 0);
        };
        navigator.serviceWorker.controller.postMessage(
          { action: 'getCacheSize' },
          [messageChannel.port2]
        );
      } else {
        resolve(0);
      }
    });
  };

  // Export to window
  window.StudentCore = StudentCore;

})(window);
