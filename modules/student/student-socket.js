/**
 * Student Socket Handlers Module
 * Xử lý tất cả socket events cho student
 * 
 * @module StudentSocket
 * @version 1.0.0
 * @requires StudentState
 * @requires StudentUI
 */
(function() {
  'use strict';

  const StudentSocket = {
    socket: null,
    reconnectAttempts: 0,
    maxReconnectAttempts: 10,
    
    /**
     * Khởi tạo socket connection
     * @param {Object} options - Tùy chọn
     */
    init(options = {}) {
      if (typeof io === 'undefined') {
        console.error('Socket.IO chưa được load');
        return null;
      }
      
      this.socket = io({
        reconnection: true,
        reconnectionAttempts: this.maxReconnectAttempts,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        timeout: 20000
      });
      
      // Lưu vào state
      if (window.StudentState) {
        window.StudentState.socket = this.socket;
      }
      
      // Đăng ký các event handlers
      this._registerConnectionEvents();
      this._registerLessonEvents();
      this._registerSlideEvents();
      this._registerAnswerEvents();
      this._registerMasterGameEvents();
      this._registerMiscEvents();
      
      console.log('✅ StudentSocket initialized');
      return this.socket;
    },
    
    /**
     * Connection events
     */
    _registerConnectionEvents() {
      const socket = this.socket;
      const state = window.StudentState;
      
      socket.on('connect', () => {
        console.log('✅ Socket connected:', socket.id);
        this.reconnectAttempts = 0;
        if (state) state.isConnected = true;
        
        // Emit sự kiện cho UI
        this._emit('socket:connected', { socketId: socket.id });
        
        // Classroom Control - tạm disable để debug màn hình đen
        // setTimeout(() => this._initClassroomControl(), 1000);
        
        // Nếu đã đăng nhập (có tên), luôn rejoin
        if (state && state.studentName) {
          console.log('🔄 Auto rejoin:', state.studentName);
          this.rejoinLesson();
        }
      });
      
      socket.on('disconnect', (reason) => {
        console.warn('⚠️ Socket disconnected:', reason);
        if (state) state.isConnected = false;
        this._emit('socket:disconnected', { reason });
      });
      
      socket.on('connect_error', (error) => {
        console.error('❌ Socket connection error:', error);
        this.reconnectAttempts++;
        this._emit('socket:error', { error, attempts: this.reconnectAttempts });
      });
      
      socket.on('reconnect', (attemptNumber) => {
        console.log('🔄 Socket reconnected after', attemptNumber, 'attempts');
        this._emit('socket:reconnected', { attempts: attemptNumber });
      });
    },
    
    /**
     * Lesson events
     */
    _registerLessonEvents() {
      const socket = this.socket;
      const state = window.StudentState;
      
      // Có bài giảng mới - kiểm tra nếu học sinh đang trong phòng khác hoặc mã đã thay đổi thì tự động thoát
      socket.on('lessonAvailable', (data) => {
        console.log('📚 Lesson available:', data);
        
        // Nếu đang trong quá trình join (vừa nhập mã) → KHÔNG filter, để server xử lý
        if (this._joiningInProgress) {
          console.log('⏳ [lessonAvailable] Đang join, bỏ qua kiểm tra');
          if (state) {
            state.pendingLessonInfo = data;
          }
          this._emit('lesson:available', data);
          return;
        }
        
        // Kiểm tra nếu học sinh đang trong phòng bài giảng (đã join có mã)
        if (state && state.hasJoinedLesson && state.joinedLessonPath) {
          const newPath = data.lessonPath || '';
          const newCode = data.lessonCode || '';
          const currentPath = state.joinedLessonPath || '';
          const currentCode = state.currentRoomCode || '';
          
          // Thoát nếu: bài giảng khác HOẶC cùng bài nhưng mã mới
          const pathChanged = newPath && currentPath && newPath !== currentPath;
          const codeChanged = newCode && currentCode && newCode !== currentCode;
          
          if (pathChanged || codeChanged) {
            // Bài giảng đã thay đổi hoặc mã mới - tự động thoát và thông báo
            const reason = pathChanged ? 'bài giảng mới' : 'mã bài giảng mới';
            console.log('🔄 [lessonAvailable] Thay đổi ' + reason + ':', currentPath, currentCode, '→', newPath, newCode);
            state.hasJoinedLesson = false;
            state.loadedLessonPath = '';
            state.joinedLessonPath = '';
            state.currentRoomCode = '';
            state.loadedLessonRev = null;
            state.saveSession();
            
            // Emit sự kiện thông báo bài giảng thay đổi
            this._emit('lesson:changed', {
              oldPath: currentPath,
              newPath: newPath,
              newTitle: data.lessonTitle || '',
              newCode: newCode,
              message: pathChanged 
                ? 'Giáo viên đã chuyển sang bài giảng mới. Vui lòng nhập mã mới để tham gia.'
                : 'Giáo viên đã tạo mã mới cho bài giảng. Vui lòng nhập mã mới để tham gia.'
            });
            return;
          }
        }
        
        if (state) {
          state.pendingLessonInfo = data;
        }
        this._emit('lesson:available', data);
      });
      
      // Bài giảng đã cập nhật
      socket.on('lessonUpdated', (data) => {
        console.log('📝 Lesson updated:', data);
        this._emit('lesson:updated', data);
      });
      
      // Bài giảng kết thúc
      socket.on('lessonEnded', (data) => {
        console.log('🏁 Lesson ended:', data);
        this._emit('lesson:ended', data);
      });
      
      // Load bài giảng mới (cũng có nghĩa là join thành công HOẶC bài giảng thay đổi)
      socket.on('loadLesson', (data) => {
        console.log('📖 Load lesson:', data);
        
        // Nếu đang trong quá trình join (vừa nhập mã) → LUÔN cho load, không filter
        const wasJoining = this._joiningInProgress;
        this._joiningInProgress = false; // Reset flag - join thành công
        
        // Chỉ kiểm tra thay đổi bài giảng NẾU:
        // 1. Học sinh ĐANG Ở trong bài giảng (hasJoinedLesson = true)
        // 2. KHÔNG phải đang join (vừa nhập mã xong)
        // → Trường hợp này là server push khi GV đổi bài
        if (!wasJoining && state && state.hasJoinedLesson && state.loadedLessonPath) {
          const newPath = data.lessonPath || '';
          const newRev = data.rev || null;
          const currentPath = state.loadedLessonPath || '';
          const currentRev = state.loadedLessonRev || null;
          
          // Thoát nếu: bài giảng khác HOẶC cùng bài nhưng rev mới (mã mới)
          const pathChanged = newPath && currentPath && newPath !== currentPath;
          const revChanged = newRev && currentRev && newRev !== currentRev;
          
          if (pathChanged || revChanged) {
            // Bài giảng đã thay đổi hoặc mã mới - tự động thoát và thông báo
            const reason = pathChanged ? 'bài giảng mới' : 'mã bài giảng mới';
            console.log('🔄 [loadLesson] Thay đổi ' + reason + ':', currentPath, currentRev, '→', newPath, newRev);
            state.hasJoinedLesson = false;
            state.loadedLessonPath = '';
            state.loadedLessonRev = null;
            state.currentRoomCode = '';
            state.saveSession();
            
            // Emit sự kiện thông báo bài giảng thay đổi
            this._emit('lesson:changed', {
              oldPath: currentPath,
              newPath: newPath,
              newTitle: data.lessonTitle || '',
              message: pathChanged 
                ? 'Giáo viên đã chuyển sang bài giảng mới. Vui lòng nhập mã mới để tham gia.'
                : 'Giáo viên đã tạo mã mới cho bài giảng. Vui lòng nhập mã mới để tham gia.'
            });
            return;
          }
        }
        
        console.log('✅ [loadLesson] Emitting lesson:load, wasJoining:', wasJoining);
        this._emit('lesson:load', data);
      });
      
      // Đếm ngược bài giảng
      socket.on('lessonCountdown', (data) => {
        this._emit('lesson:countdown', data);
      });
      
      // Không có bài giảng
      socket.on('noActiveLesson', () => {
        console.log('❌ No active lesson');
        this._emit('lesson:none');
      });
      
      // Bài giảng đã thay đổi (server broadcast khi GV chuyển bài)
      socket.on('lessonChanged', (data) => {
        console.log('🔄 Lesson changed:', data);
        if (state) {
          state.hasJoinedLesson = false;
          state.loadedLessonPath = '';
          state.loadedLessonRev = null;
          state.currentRoomCode = '';
          state.saveSession();
        }
        this._emit('lesson:changed', data);
      });
      
      // Kết quả duyệt tham gia từ giáo viên
      socket.on('student:joinResult', (data) => {
        console.log('📥 Join result:', data);
        this._emit('joinResult', data);
      });
      
      // Trạng thái khóa tham gia
      socket.on('lesson:joinLockStatus', (data) => {
        console.log('🔒 Join lock status:', data);
        this._emit('joinLockStatus', data);
      });
      
      // Gán roster ID
      socket.on('rosterAssigned', (data) => {
        console.log('👤 Roster assigned:', data);
        if (state) {
          state.studentRosterId = data.rosterId;
          state.saveSession();
        }
        this._emit('roster:assigned', data);
      });
      
      // Lỗi đăng nhập
      socket.on('loginError', (data) => {
        console.error('❌ Login error:', data);
        this._joiningInProgress = false; // Reset flag
        this._emit('login:error', data);
      });
      
      // Bị xóa khỏi bài giảng
      socket.on('removedFromLesson', (data) => {
        console.warn('⚠️ Removed from lesson:', data);
        if (state) {
          state.hasJoinedLesson = false;
          state.saveSession();
        }
        this._emit('lesson:removed', data);
      });
    },
    
    /**
     * Slide sync events
     */
    _registerSlideEvents() {
      const socket = this.socket;
      const state = window.StudentState;
      
      // Đồng bộ slide
      socket.on('syncSlide', (data) => {
        const slideNum = data.slideNumber || data.slideIndex || data.slide || data;
        console.log('🔄 Sync slide:', slideNum, 'lessonPath:', data.lessonPath);
        
        if (state && state.isSyncMode) {
          if (typeof slideNum === 'number' && slideNum > state.teacherMaxSlide) {
            state.teacherMaxSlide = slideNum;
          }
        }
        
        // Truyền toàn bộ data để StudentApp có thể lấy lessonPath
        this._emit('slide:sync', {
          slideNumber: slideNum,
          lessonPath: data.lessonPath || null,
          lessonTitle: data.lessonTitle || null,
          teachMode: data.teachMode || 'device',
          infoPageIndex: data.infoPageIndex,
          rawData: data
        });
      });
      
      // Đồng bộ trang info
      socket.on('syncInfoPage', (data) => {
        if (state && data.slideNumber) {
          state.infoPageIndexBySlide[String(data.slideNumber)] = data.pageIndex || 0;
        }
        this._emit('slide:infopage', data);
      });
      
      // Đồng bộ auto layout
      socket.on('syncAutoSlideLayoutState', (data) => {
        this._emit('slide:autolayout', data);
      });
      
      // Đồng bộ transition
      socket.on('syncSlideTransition', (data) => {
        this._emit('slide:transition', data);
      });
      
      // SlideInfor events
      socket.on('slideinfor:event', (data) => {
        this._emit('slideinfor:event', data);
      });
      
      socket.on('slideinfor:drag', (data) => {
        this._emit('slideinfor:drag', data);
      });
      
      socket.on('slideinfor:present:state:sync', (data) => {
        this._emit('slideinfor:present:sync', data);
      });
      
      socket.on('slideInforMasterActiveChild', (data) => {
        this._emit('slideinfor:master:active', data);
      });
      
      // HTMLPage events
      socket.on('htmlpage:scroll', (data) => {
        this._emit('htmlpage:scroll', data);
      });
      
      socket.on('htmlpage:event', (data) => {
        this._emit('htmlpage:event', data);
      });
      
      socket.on('htmlpage:drag', (data) => {
        this._emit('htmlpage:drag', data);
      });
      
      // Mindmap events
      socket.on('mindmapRevealState', (data) => {
        if (state && data.slideNumber !== undefined) {
          state.mindmapRevealStepBySlide[String(data.slideNumber)] = data.step || 0;
        }
        this._emit('mindmap:reveal', data);
      });
      
      socket.on('mindmapViewState', (data) => {
        this._emit('mindmap:view', data);
      });
    },
    
    /**
     * Answer/submission events
     */
    _registerAnswerEvents() {
      const socket = this.socket;
      const state = window.StudentState;
      
      // Hiển thị kết quả
      socket.on('showAnswerResult', (data) => {
        console.log('✅ Answer result:', data);
        this._emit('answer:result', data);
      });

      // Question Timer: GV bắt đầu tính giờ cho slide
      socket.on('questionTimerStart', (data) => {
        console.log('⏱️ Question timer start:', data);
        this._emit('questionTimer:start', data);
      });

      // Question Timer: hết giờ → khoá trả lời
      socket.on('questionTimerExpired', (data) => {
        console.log('⏱️ Question timer expired:', data);
        this._emit('questionTimer:expired', data);
      });

      // Question Timer: GV thêm thời gian
      socket.on('questionTimerExtend', (data) => {
        console.log('⏱️ Question timer extend:', data);
        this._emit('questionTimer:extend', data);
      });

      // Question Timer: GV cho phép/khoá trả lời thêm
      socket.on('questionTimerAllowLate', (data) => {
        console.log('⏱️ Question timer allow late:', data);
        this._emit('questionTimer:allowLate', data);
      });
      
      // Kết quả chấm điểm
      socket.on('gradingResult', (data) => {
        console.log('📝 Grading result:', data);
        this._emit('gradingResult', data);
      });
      
      // Reset submission
      socket.on('submissionReset', (data) => {
        console.log('🔄 Submission reset:', data);
        if (state && data.slideNumber) {
          state.answered.delete(data.slideNumber);
        }
        this._emit('submission:reset', data);
      });
      
      // Cập nhật tổng điểm
      socket.on('scoreTotalUpdate', (data) => {
        console.log('💯 Score update:', data);
        if (state && typeof data.score === 'number') {
          state.score = data.score;
        }
        this._emit('score:update', data);
      });
      
      // Star vote events
      socket.on('starVoteInit', (data) => {
        if (state && data.slideNumber) {
          state.starVoteAggBySlide[String(data.slideNumber)] = data.aggregation || {};
        }
        this._emit('starvote:init', data);
      });
      
      socket.on('starVoteUpdate', (data) => {
        if (state && data.slideNumber) {
          state.starVoteAggBySlide[String(data.slideNumber)] = data.aggregation || {};
        }
        this._emit('starvote:update', data);
      });
      
      // Quan Tam (wordcloud) events
      socket.on('quanTamInit', (data) => {
        if (state && data.slideNumber) {
          state.quanTamCountsBySlide[String(data.slideNumber)] = data.counts || {};
        }
        this._emit('quantam:init', data);
      });
      
      socket.on('quanTamUpdate', (data) => {
        if (state && data.slideNumber) {
          state.quanTamCountsBySlide[String(data.slideNumber)] = data.counts || {};
        }
        this._emit('quantam:update', data);
      });
      
      // Peergrade events
      socket.on('peergradeAwarded', (data) => {
        this._emit('peergrade:awarded', data);
      });
      
      socket.on('peergradeShowResults', (data) => {
        this._emit('peergrade:results', data);
      });
      
      socket.on('peergradeInputModeChanged', (data) => {
        this._emit('peergrade:mode', data);
      });
      
      socket.on('peergradePopupOpen', (data) => {
        this._emit('peergrade:popup:open', data);
      });
      
      socket.on('peergradePopupClose', (data) => {
        this._emit('peergrade:popup:close', data);
      });
    },
    
    /**
     * Master game events
     */
    _registerMasterGameEvents() {
      const socket = this.socket;
      const state = window.StudentState;
      
      socket.on('masterWaiting', (data) => {
        console.log('⏳ Master waiting');
        if (state) state.inMasterMode = true;
        this._emit('master:waiting', data);
      });
      
      socket.on('masterStart', (data) => {
        console.log('🎮 Master start:', data);
        if (state) {
          state.inMasterMode = true;
          state.currentMasterSlideNumber = data.slideNumber;
        }
        this._emit('master:start', data);
      });
      
      socket.on('masterNextQuestion', (data) => {
        console.log('➡️ Master next question:', data);
        if (state) {
          state.currentMasterSlideNumber = data.slideNumber;
        }
        this._emit('master:next', data);
      });
      
      socket.on('masterFinished', (data) => {
        console.log('✅ Master finished:', data);
        this._emit('master:finished', data);
      });
      
      socket.on('masterAllFinished', (data) => {
        console.log('🏆 Master all finished');
        this._emit('master:allfinished', data);
      });
      
      socket.on('masterResults', (data) => {
        console.log('📊 Master results:', data);
        if (state) {
          state.masterResultsPayload = data;
        }
        this._emit('master:results', data);
      });
      
      socket.on('masterEnded', (data) => {
        console.log('🏁 Master ended');
        if (state) {
          state.inMasterMode = false;
          state.currentMasterSlideNumber = null;
        }
        this._emit('master:ended', data);
      });
      
      // Web game events
      socket.on('masterWebGameStart', (data) => {
        if (state) state.masterGameState = data;
        this._emit('master:webgame:start', data);
      });
      
      socket.on('masterWebGameStateUpdate', (data) => {
        if (state) state.masterGameState = data;
        this._emit('master:webgame:update', data);
      });
      
      socket.on('masterWebGameEffect', (data) => {
        this._emit('master:webgame:effect', data);
      });
    },
    
    /**
     * Misc events
     */
    _registerMiscEvents() {
      const socket = this.socket;
      const state = window.StudentState;
      
      // Timer events
      socket.on('timerState', (data) => {
        if (state) state.countdownPopupState = data;
        this._emit('timer:state', data);
      });
      
      socket.on('timerTick', (data) => {
        this._emit('timer:tick', data);
      });
      
      // Leaderboard events
      socket.on('leaderboard:show', (data) => {
        this._emit('leaderboard:show', data);
      });
      
      socket.on('leaderboard:close', () => {
        this._emit('leaderboard:close');
      });
      
      // Mission completed
      socket.on('missionCompleted', (data) => {
        this._emit('mission:completed', data);
      });

      // Raise hand
      socket.on('raiseHandEnabled', (data) => {
        this._emit('raiseHand:enabled', data);
      });
    },
    
    /**
     * Emit custom event cho internal use
     */
    _emit(eventName, data = {}) {
      const event = new CustomEvent(`student:${eventName}`, { detail: data });
      document.dispatchEvent(event);
    },
    
    /**
     * Listen to internal events
     * @param {string} eventName - Tên event (không cần prefix student:)
     * @param {Function} callback - Callback function
     */
    on(eventName, callback) {
      document.addEventListener(`student:${eventName}`, (e) => callback(e.detail));
    },
    
    /**
     * Remove listener
     */
    off(eventName, callback) {
      document.removeEventListener(`student:${eventName}`, callback);
    },
    
    // ===== EMIT METHODS =====
    
    /**
     * Đăng nhập vào bài giảng
     */
    joinLesson(data) {
      const state = window.StudentState;
      
      // Tránh gọi joinStudent 2 lần liên tiếp
      if (this._joiningInProgress) {
        console.log('⏳ joinLesson đang chờ xử lý, bỏ qua...');
        return;
      }
      
      const payload = {
        name: data.name || state?.studentName,
        class: data.className || state?.studentClass,
        avatarFileName: data.avatarFileName || state?.studentAvatarFileName || '',
        password: data.password || state?.studentPassword,
        isGroup: (data.groupMembers || state?.groupMembers || []).length > 0,
        groupMembers: data.groupMembers || state?.groupMembers || [],
        roomCode: ('roomCode' in data) ? (data.roomCode || '') : (state?.currentRoomCode || ''),
        lessonPath: data.lessonPath || state?.loadedLessonPath,
        hasJoinedLesson: state?.hasJoinedLesson || false,
        joinedLessonPath: state?.joinedLessonPath || null,
        isReconnecting: !!data.isReconnecting
      };
      
      this._joiningInProgress = true;
      console.log('📤 joinStudent:', payload);
      this.socket.emit('joinStudent', payload);
      
      // Reset flag sau 3 giây
      setTimeout(() => {
        this._joiningInProgress = false;
      }, 3000);
    },
    
    /**
     * Rejoin sau khi reconnect
     */
    rejoinLesson() {
      const state = window.StudentState;
      if (!state || !state.studentName) return;
      
      this.joinLesson({
        name: state.studentName,
        className: state.studentClass,
        roomCode: state.currentRoomCode,
        lessonPath: state.joinedLessonPath,
        isReconnecting: true
      });
    },

    updateAvatar(avatarFileName) {
      const state = window.StudentState;
      if (!this.socket || !state?.studentName) return;

      this.socket.emit('updateStudentAvatar', {
        avatarFileName: String(avatarFileName || '').trim()
      });
    },
    
    /**
     * Gửi câu trả lời
     */
    submitAnswer(data) {
      const payload = {
        slideNumber: data.slideNumber,
        answer: data.answer,
        questionType: data.questionType,
        isCorrect: data.isCorrect,
        studentName: data.studentName || window.StudentState?.studentName,
        timestamp: Date.now()
      };
      
      console.log('📤 submitAnswer:', payload);
      this.socket.emit('submitAnswer', payload);
    },
    
    /**
     * Gửi câu trả lời Master game
     */
    submitMasterAnswer(data) {
      const payload = {
        slideNumber: data.slideNumber,
        answer: data.answer,
        responseTime: data.responseTime,
        studentName: data.studentName || window.StudentState?.studentName
      };
      
      console.log('📤 masterAnswer:', payload);
      this.socket.emit('masterAnswer', payload);
    },
    
    /**
     * Yêu cầu slide hiện tại
     */
    requestCurrentSlide() {
      this.socket.emit('requestCurrentSlide');
    },
    
    /**
     * Gửi wordcloud
     */
    submitQuanTam(slideNumber, word) {
      this.socket.emit('submitQuanTam', {
        slideNumber,
        word,
        studentName: window.StudentState?.studentName
      });
    },
    
    /**
     * Gửi bình chọn sao
     */
    submitStarVote(slideNumber, stars) {
      this.socket.emit('submitStarVote', {
        slideNumber,
        stars,
        studentName: window.StudentState?.studentName
      });
    },
    
    /**
     * Kết thúc bài thi
     */
    finishQuiz(data) {
      this.socket.emit('finishQuiz', {
        ...data,
        studentName: window.StudentState?.studentName
      });
    },
    
    /**
     * Đăng xuất - xóa sạch và thông báo server
     */
    logout() {
      const state = window.StudentState;
      const socketId = this.socket?.id;
      
      // Emit trước khi xóa state
      if (this.socket) {
        this.socket.emit('studentLogout', {
          studentName: state?.studentName,
          roomCode: state?.currentRoomCode,
          socketId: socketId
        });
      }
      
      // Xóa sạch state
      if (state) {
        state.clearSession();
      }
      
      console.log('🚪 Đã đăng xuất, xóa session');
    },
    
    /**
     * Thông báo đã join bài giảng
     */
    notifyJoinedLesson(lessonPath) {
      if (!this.socket) {
        console.error('❌ Socket chưa được khởi tạo');
        return;
      }
      // Set flag để loadLesson handler biết đây là response cho join request
      this._joiningInProgress = true;
      console.log('📤 studentJoinedLesson:', lessonPath);
      this.socket.emit('studentJoinedLesson', {
        lessonPath,
        studentName: window.StudentState?.studentName
      });
      
      // Reset flag sau 5 giây nếu không nhận được loadLesson
      setTimeout(() => {
        this._joiningInProgress = false;
      }, 5000);
    },
    
    /**
     * Khởi tạo Classroom Control cho student
     */
    _initClassroomControl() {
      if (typeof window.loadClassroomControl !== 'function') return;
      
      window.loadClassroomControl().then(() => {
        if (window.ClassroomControlStudent) {
          window.ClassroomControlStudent.init(this.socket);
          console.log('🎮 ClassroomControl student initialized');
        }
      }).catch(e => {
        console.warn('ClassroomControl load failed:', e);
      });
    }
  };

  // Export
  window.StudentSocket = StudentSocket;
  
  console.log('✅ StudentSocket module loaded');
})();
