/**
 * Student State Management Module
 * Quản lý tất cả state/biến global của student
 * 
 * @module StudentState
 * @version 1.0.0
 */
(function() {
  'use strict';

  const STUDENT_SESSION_KEY = 'studentLoginSession';
  const STUDENT_SESSION_BACKUP_KEY = 'studentLoginSessionBackup';

  const StudentState = {
    // ===== QUIZ DATA =====
    questions: [],          // Mảng câu hỏi đã normalize
    questionsRaw: [],       // Mảng câu hỏi gốc
    hasTitleSlide: false,   // Có slide tiêu đề không
    
    // ===== NAVIGATION =====
    currentSlide: 1,        // Số slide hiện tại
    totalSlides: 0,         // Tổng số slide
    
    // ===== SCORING =====
    score: 0,               // Điểm số hiện tại
    answered: new Set(),    // Set các câu đã trả lời
    answeredSlides: new Set(), // Set slide đã trả lời (dùng bởi checkAnswer guard)
    questionResults: [],    // Mảng kết quả T/F theo index
    ketQuaTheoThuTuGoc: {}, // Object kết quả theo thứ tự gốc
    studentAnswerHistory: [], // Lịch sử câu trả lời
    
    // ===== USER INFO =====
    studentName: '',        // Tên học sinh
    studentClass: '',       // Lớp học sinh
    studentAvatarFileName: '', // Tên file avatar đã chọn
    studentAvatarUrl: '',   // URL avatar đã chọn
    studentRosterId: null,  // ID trong danh sách lớp
    studentPassword: '',    // Mật khẩu (nếu có)
    groupMembers: [],       // Danh sách thành viên nhóm
    isGroupMode: false,     // Có phải nhóm không
    
    // ===== SESSION =====
    hasJoinedLesson: false, // Đã join bài giảng chưa
    joinedLessonPath: null, // Path bài giảng đã join
    loadedLessonPath: null, // Đường dẫn bài giảng đã load
    loadedLessonRev: null,  // Revision của bài giảng
    pendingLessonInfo: null, // Thông tin bài giảng đang chờ
    currentRoomCode: '',    // Mã phòng hiện tại
    isNewFromHome: false,   // Vừa đăng nhập từ trang chính (ẩn toast không cần thiết)
    
    // ===== SYNC STATE =====
    isSyncMode: true,       // Đang ở chế độ đồng bộ
    teacherMaxSlide: 1,     // Slide tối đa teacher đã chiếu
    
    // ===== MASTER GAME =====
    inMasterMode: false,    // Đang trong Master game
    currentMasterSlideNumber: null, // Số slide Master hiện tại
    masterResultsPayload: null, // Payload kết quả Master
    masterGameState: null,  // Trạng thái game Master
    
    // ===== SLIDE-SPECIFIC STATE =====
    starVoteSelectedBySlide: {}, // Số sao đã chọn theo slide
    starVoteAggBySlide: {},      // Aggregation bình chọn sao
    mindmapRevealStepBySlide: {}, // Bước reveal mindmap
    mindmapMetaBySlide: {},      // Metadata mindmap
    infoPageIndexBySlide: {},    // Index trang info slide
    quanTamCountsBySlide: {},    // Wordcloud counts theo slide
    
    // ===== UI STATE =====
    countdownPopupState: null, // Trạng thái popup đếm ngược
    isFullscreen: false,    // Đang fullscreen không
    sidebarOpen: false,     // Sidebar đang mở không
    
    // ===== CLASS DATA =====
    duLieuTuSheet: [],      // Danh sách học sinh từ Excel
    danhSachLop: new Set(), // Set các lớp
    
    // ===== SOCKET =====
    socket: null,           // Socket.IO instance
    isConnected: false,     // Đã kết nối socket chưa
    
    /**
     * Reset toàn bộ state về mặc định
     */
    reset() {
      this.questions = [];
      this.questionsRaw = [];
      this.hasTitleSlide = false;
      this.currentSlide = 1;
      this.totalSlides = 0;
      this.score = 0;
      this.answered = new Set();
      this.answeredSlides = new Set();
      this.questionResults = [];
      this.ketQuaTheoThuTuGoc = {};
      this.studentAnswerHistory = [];
      this.starVoteSelectedBySlide = {};
      this.starVoteAggBySlide = {};
      this.mindmapRevealStepBySlide = {};
      this.mindmapMetaBySlide = {};
      this.infoPageIndexBySlide = {};
      this.quanTamCountsBySlide = {};
      this.countdownPopupState = null;
      this.inMasterMode = false;
      this.currentMasterSlideNumber = null;
      this.masterResultsPayload = null;
      this.masterGameState = null;
    },
    
    /**
     * Reset session học sinh
     */
    resetSession() {
      this.studentName = '';
      this.studentClass = '';
      this.studentAvatarFileName = '';
      this.studentAvatarUrl = '';
      this.studentRosterId = null;
      this.studentPassword = '';
      this.groupMembers = [];
      this.isGroupMode = false;
      this.hasJoinedLesson = false;
      this.joinedLessonPath = null;
      this.loadedLessonPath = null;
      this.loadedLessonRev = null;
      this.pendingLessonInfo = null;
      this.currentRoomCode = '';
      this.isNewFromHome = false;
    },
    
    /**
     * Lưu session vào sessionStorage
     * DISABLED: Không lưu session - học sinh phải đăng nhập lại khi server restart
     */
    saveSession() {
      try {
        const payload = {
          studentName: this.studentName || '',
          studentClass: this.studentClass || '',
          studentAvatarFileName: this.studentAvatarFileName || '',
          studentAvatarUrl: this.studentAvatarUrl || '',
          studentRosterId: this.studentRosterId,
          studentPassword: this.studentPassword || '',
          groupMembers: Array.isArray(this.groupMembers) ? this.groupMembers : [],
          isGroupMode: !!this.isGroupMode,
          hasJoinedLesson: !!this.hasJoinedLesson,
          joinedLessonPath: this.joinedLessonPath || null,
          loadedLessonPath: this.loadedLessonPath || null,
          loadedLessonRev: this.loadedLessonRev || null,
          pendingLessonInfo: this.pendingLessonInfo || null,
          currentRoomCode: this.currentRoomCode || '',
          currentSlide: Number(this.currentSlide) || 1,
          totalSlides: Number(this.totalSlides) || 0,
          score: Number(this.score) || 0,
          answered: Array.from(this.answered || []),
          answeredSlides: Array.from(this.answeredSlides || []),
          questionResults: Array.isArray(this.questionResults) ? this.questionResults : [],
          ketQuaTheoThuTuGoc: this.ketQuaTheoThuTuGoc || {},
          studentAnswerHistory: Array.isArray(this.studentAnswerHistory) ? this.studentAnswerHistory : [],
          starVoteSelectedBySlide: this.starVoteSelectedBySlide || {},
          starVoteAggBySlide: this.starVoteAggBySlide || {},
          mindmapRevealStepBySlide: this.mindmapRevealStepBySlide || {},
          mindmapMetaBySlide: this.mindmapMetaBySlide || {},
          infoPageIndexBySlide: this.infoPageIndexBySlide || {},
          quanTamCountsBySlide: this.quanTamCountsBySlide || {},
          countdownPopupState: this.countdownPopupState || null,
          inMasterMode: !!this.inMasterMode,
          currentMasterSlideNumber: this.currentMasterSlideNumber || null,
          masterResultsPayload: this.masterResultsPayload || null,
          masterGameState: this.masterGameState || null,
          teacherMaxSlide: Number(this.teacherMaxSlide) || 1,
          isSyncMode: this.isSyncMode !== false,
          savedAt: new Date().toISOString()
        };
        const raw = JSON.stringify(payload);
        sessionStorage.setItem(STUDENT_SESSION_KEY, raw);
        localStorage.setItem(STUDENT_SESSION_BACKUP_KEY, raw);
      } catch (e) {
        console.warn('Lỗi lưu session học sinh:', e);
      }
    },
    
    /**
     * Khôi phục session từ sessionStorage
     * DISABLED: Không khôi phục session - học sinh phải đăng nhập lại
     * @returns {boolean} Luôn trả về false
     */
    restoreSession() {
      try {
        const raw = sessionStorage.getItem(STUDENT_SESSION_KEY) || localStorage.getItem(STUDENT_SESSION_BACKUP_KEY);
        if (!raw) return false;
        const data = JSON.parse(raw);
        if (!data || typeof data !== 'object') return false;

        this.studentName = String(data.studentName || '').trim();
        this.studentClass = String(data.studentClass || '').trim();
        this.studentAvatarFileName = String(data.studentAvatarFileName || '').trim();
        this.studentAvatarUrl = String(data.studentAvatarUrl || '').trim();
        this.studentRosterId = data.studentRosterId ?? null;
        this.studentPassword = String(data.studentPassword || '');
        this.groupMembers = Array.isArray(data.groupMembers) ? data.groupMembers : [];
        this.isGroupMode = !!data.isGroupMode;
        this.hasJoinedLesson = !!data.hasJoinedLesson;
        this.joinedLessonPath = data.joinedLessonPath || null;
        this.loadedLessonPath = data.loadedLessonPath || null;
        this.loadedLessonRev = data.loadedLessonRev || null;
        this.pendingLessonInfo = data.pendingLessonInfo || null;
        this.currentRoomCode = String(data.currentRoomCode || '').trim();
        this.currentSlide = Math.max(1, Number(data.currentSlide) || 1);
        this.totalSlides = Math.max(0, Number(data.totalSlides) || 0);
        this.score = Number(data.score) || 0;
        this.answered = new Set(Array.isArray(data.answered) ? data.answered : []);
        this.answeredSlides = new Set(Array.isArray(data.answeredSlides) ? data.answeredSlides : []);
        this.questionResults = Array.isArray(data.questionResults) ? data.questionResults : [];
        this.ketQuaTheoThuTuGoc = data.ketQuaTheoThuTuGoc && typeof data.ketQuaTheoThuTuGoc === 'object' ? data.ketQuaTheoThuTuGoc : {};
        this.studentAnswerHistory = Array.isArray(data.studentAnswerHistory) ? data.studentAnswerHistory : [];
        this.starVoteSelectedBySlide = data.starVoteSelectedBySlide && typeof data.starVoteSelectedBySlide === 'object' ? data.starVoteSelectedBySlide : {};
        this.starVoteAggBySlide = data.starVoteAggBySlide && typeof data.starVoteAggBySlide === 'object' ? data.starVoteAggBySlide : {};
        this.mindmapRevealStepBySlide = data.mindmapRevealStepBySlide && typeof data.mindmapRevealStepBySlide === 'object' ? data.mindmapRevealStepBySlide : {};
        this.mindmapMetaBySlide = data.mindmapMetaBySlide && typeof data.mindmapMetaBySlide === 'object' ? data.mindmapMetaBySlide : {};
        this.infoPageIndexBySlide = data.infoPageIndexBySlide && typeof data.infoPageIndexBySlide === 'object' ? data.infoPageIndexBySlide : {};
        this.quanTamCountsBySlide = data.quanTamCountsBySlide && typeof data.quanTamCountsBySlide === 'object' ? data.quanTamCountsBySlide : {};
        this.countdownPopupState = data.countdownPopupState || null;
        this.inMasterMode = !!data.inMasterMode;
        this.currentMasterSlideNumber = data.currentMasterSlideNumber || null;
        this.masterResultsPayload = data.masterResultsPayload || null;
        this.masterGameState = data.masterGameState || null;
        this.teacherMaxSlide = Math.max(1, Number(data.teacherMaxSlide) || 1);
        this.isSyncMode = data.isSyncMode !== false;

        sessionStorage.setItem(STUDENT_SESSION_KEY, raw);
        return !!this.studentName;
      } catch (e) {
        console.warn('Lỗi khôi phục session học sinh:', e);
        try {
          sessionStorage.removeItem(STUDENT_SESSION_KEY);
          localStorage.removeItem(STUDENT_SESSION_BACKUP_KEY);
        } catch (_) {}
        return false;
      }
    },
    
    /**
     * Xóa session và tất cả cache liên quan
     */
    clearSession() {
      this.resetSession();
      try {
        // Xóa sessionStorage
        sessionStorage.removeItem(STUDENT_SESSION_KEY);
        localStorage.removeItem(STUDENT_SESSION_BACKUP_KEY);
        
        // Xóa localStorage liên quan đến học sinh
        const keysToRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (key.startsWith('student_') || key.startsWith('answered_') || key.startsWith('paint_'))) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach(k => localStorage.removeItem(k));
      } catch (e) {
        console.warn('Lỗi xóa session:', e);
      }
    },
    
    /**
     * Lấy slide number thực tế (có tính title slide)
     * @param {number} questionIndex - Index câu hỏi (0-based)
     * @returns {number} Slide number (1-based)
     */
    getSlideNumber(questionIndex) {
      return this.hasTitleSlide ? questionIndex + 2 : questionIndex + 1;
    },
    
    /**
     * Lấy question index từ slide number
     * @param {number} slideNumber - Slide number (1-based)
     * @returns {number} Question index (0-based)
     */
    getQuestionIndex(slideNumber) {
      return this.hasTitleSlide ? slideNumber - 2 : slideNumber - 1;
    },
    
    /**
     * Đánh dấu câu hỏi đã trả lời
     * @param {number} slideNumber - Số slide
     * @param {boolean} isCorrect - Đúng hay sai
     */
    markAnswered(slideNumber, isCorrect) {
      this.answered.add(slideNumber);
      const qIndex = this.getQuestionIndex(slideNumber);
      this.questionResults[qIndex] = isCorrect;
      
      // Lưu vào ketQuaTheoThuTuGoc
      const q = this.questions[qIndex];
      if (q && q.originalIndex !== undefined) {
        this.ketQuaTheoThuTuGoc[q.originalIndex] = isCorrect;
      }
    },
    
    /**
     * Kiểm tra câu đã trả lời chưa
     * @param {number} slideNumber - Số slide
     * @returns {boolean}
     */
    isAnswered(slideNumber) {
      return this.answered.has(slideNumber);
    },
    
    /**
     * Cập nhật điểm
     * @param {number} points - Số điểm thêm
     */
    addScore(points) {
      this.score += points;
    },
    
    /**
     * Lấy thống kê kết quả
     * @returns {Object}
     */
    getStats() {
      const total = this.questions.filter(q => q && typeof q === 'object' && q.type).length;
      const answered = this.answered.size;
      const correct = this.questionResults.filter(r => r === true).length;
      const wrong = this.questionResults.filter(r => r === false).length;
      
      return {
        total,
        answered,
        correct,
        wrong,
        score: this.score,
        percentage: total > 0 ? Math.round((correct / total) * 100) : 0
      };
    }
  };

  // Export
  window.StudentState = StudentState;
  
  console.log('✅ StudentState module loaded');
})();
