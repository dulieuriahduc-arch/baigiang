/**
 * Student App Module
 * Main entry point - khởi tạo và kết nối các module
 * 
 * @module StudentApp
 * @version 1.0.0
 */
(function() {
  'use strict';

  const App = {
    version: '2.0.0',
    initialized: false,
    
    /**
     * Khởi tạo ứng dụng
     */
    async init() {
      if (this.initialized) return;
      
      console.log('🚀 StudentApp v' + this.version + ' initializing...');
      
      // Inject CSS cho QuestionCanvas
      this._injectQuestionCanvasStyles();
      
      // Clear any leftover presentation mode classes from previous session
      document.body.classList.remove('sli-present-info');
      
      try {
        // 1. Khởi tạo State
        if (window.StudentState) {
          StudentState.restoreSession();
        }
        
        // 2. Khởi tạo Socket
        if (window.StudentSocket) {
          StudentSocket.init();
        }
        
        // 3. Bind UI events TRƯỚC khi init Login (để bắt session:restored)
        this._bindUIEvents();
        
        // 4. Khởi tạo Login module (có thể dispatch session:restored)
        if (window.StudentLogin) {
          StudentLogin.init();
        }
        
        // 5. Bind các socket events
        this._bindSocketEvents();
        
        // 6. KHÔNG load bài giảng mặc định - chỉ load khi join thành công
        // Học sinh phải nhập mã phòng để tham gia bài giảng
        
        // 7. Khởi tạo Navigation
        if (window.StudentNavigation) {
          StudentNavigation.init();
        }
        
        // 8. Kiểm tra offline status
        this._checkOnlineStatus();
        
        // 9. Hiển thị màn hình chờ nếu chưa có bài giảng
        this._showWaitingScreenIfNeeded();
        this._observeInfoBarSize();
        this._syncInfoBarOffset();
        this._observeBottomUiBar();
        this._syncBottomUiOffset();
        
        this.initialized = true;
        console.log('✅ StudentApp initialized successfully');
        
        // Dispatch ready event
        document.dispatchEvent(new CustomEvent('student:app:ready'));
        
      } catch (error) {
        console.error('❌ StudentApp init error:', error);
        if (window.StudentUI) {
          StudentUI.toast('Lỗi khởi tạo ứng dụng', 'error');
        }
      }
    },

    _getRevealResultForCurrentStudent(data) {
      const state = window.StudentState;
      const studentName = String(state?.studentName || '').trim();
      const results = data && typeof data.resultsByStudentName === 'object' ? data.resultsByStudentName : null;
      if (!studentName || !results) return null;
      return results[studentName] || null;
    },

    _resolveAwardedScore(isCorrect, ...candidates) {
      for (let i = 0; i < candidates.length; i++) {
        const value = Number(candidates[i]);
        if (Number.isFinite(value) && value > 0) return value;
      }
      return isCorrect ? 1 : 0;
    },

    _hideSubmittedState(slideEl) {
      if (!slideEl) return;
      const submitBtn = slideEl.querySelector('.submit-btn, .srs-submit, button[onclick*="checkAnswer"], button[onclick*="submitChoice"], button[onclick*="submitAnswer"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.style.display = 'none';
      }
      const waitingBox = slideEl.querySelector('.answer-feedback-box');
      if (waitingBox && /chờ giáo viên công bố đáp án/i.test(waitingBox.textContent || '')) {
        waitingBox.style.display = 'none';
      }
    },
    
    /**
     * Bind socket events
     */
    _bindSocketEvents() {
      if (!window.StudentSocket) return;
      
      const socket = StudentSocket;
      const state = window.StudentState;
      const ui = window.StudentUI;
      const nav = window.StudentNavigation;
      const checker = window.StudentAnswerChecker;
      const app = this;
      
      // Slide sync - khi giáo viên chuyển slide
      socket.on('slide:sync', async (data) => {
        console.log('🔄 [StudentApp] Nhận slide:sync:', data);
        
        try {
          // Nếu server gửi syncSlide với lessonPath, có nghĩa đã chấp nhận học sinh
          // → Set hasJoinedLesson = true nếu chưa có
          if (data.lessonPath && state && !state.hasJoinedLesson) {
            console.log('✅ [StudentApp] Server chấp nhận - set hasJoinedLesson = true');
            state.hasJoinedLesson = true;
            state.joinedLessonPath = data.lessonPath;
            state.saveSession();
            
            // Thông báo cho server biết học sinh đã join
            if (window.StudentSocket && typeof window.StudentSocket.notifyJoinedLesson === 'function') {
              window.StudentSocket.notifyJoinedLesson(data.lessonPath);
            }
          }
          
          // CHỈ hiện quiz nếu học sinh đã join thành công
          if (!state?.hasJoinedLesson) {
            // Lưu pending slide để lesson:load có thể sử dụng sau khi join xong
            if (data.slideNumber && data.slideNumber > 0) {
              this._pendingSyncSlide = data.slideNumber;
              console.log('⏳ [StudentApp] Bỏ qua slide:sync vì chưa join, lưu pending slide:', data.slideNumber);
            } else {
              console.log('⚠️ [StudentApp] Bỏ qua slide:sync - học sinh chưa tham gia bài giảng');
            }
            return;
          }
          
          // Hiện quiz container
          const loginContainer = document.getElementById('login-container');
          const quizContainer = document.getElementById('quiz-container');
          if (loginContainer) loginContainer.classList.add('hidden');
          if (quizContainer) {
            quizContainer.classList.remove('hidden');
          } else {
            console.error('❌ [StudentApp] slide:sync - không tìm thấy quiz-container!');
          }
          
          // Kiểm tra xem có cần load bài giảng không
          const newPath = data.lessonPath;
          const currentLoadedPath = state?.loadedLessonPath || window.__actualLoadedLessonPath;
          
          if (newPath) {
            const needsLoad = !currentLoadedPath || newPath !== currentLoadedPath || !state?.slidesRendered;
            if (needsLoad) {
              // Lưu pending slide trước khi load để sync sau khi xong
              this._pendingSyncSlide = data.slideNumber;
              console.log('📥 [StudentApp] Sync: Loading lesson from:', newPath, 'pending slide:', data.slideNumber);
              const success = await this._loadLessonFromPath(newPath);
              if (success) {
                // Mount tools sau khi load lesson thành công
                this._mountStudentTools();
              } else {
                // Load thất bại - hiện waiting message thay vì error
                console.warn('⚠️ [StudentApp] slide:sync - load lesson thất bại, hiện waiting message');
                this._showWaitingMessage(null);
              }
            }
          } else {
            // Không có lessonPath nhưng đã join - kiểm tra xem đã có slide chưa
            if (!state?.slidesRendered) {
              console.warn('⚠️ [StudentApp] slide:sync - không có lessonPath và chưa render slides');
              this._showWaitingMessage(null);
            }
          }
          
          // Chuyển đến slide của giáo viên
          if (state && nav && state.slidesRendered) {
            if (!state.isSyncMode) {
              state.isSyncMode = true;
            }
            nav.goToSlide(data.slideNumber, { force: true });
            // Đồng bộ slide number cho ScreenCapture
            if (window.ScreenCapture && window.ScreenCapture.setSlideNumber) {
              window.ScreenCapture.setSlideNumber(data.slideNumber);
            }
          } else if (!state?.slidesRendered) {
            // Lưu slide chờ để sync sau khi load xong lesson
            this._pendingSyncSlide = data.slideNumber;
            console.log('⏳ [StudentApp] slide:sync - lưu pending slide:', data.slideNumber);
          }
          
        } catch (error) {
          console.error('❌ [StudentApp] Lỗi xử lý slide:sync:', error);
        }
      });
      
      // Answer result - GV bấm "Xem đáp án" → hiển thị kết quả cho HS
      socket.on('answer:result', (data) => {
        const slideNumber = data.slideNumber;
        const revealResult = app._getRevealResultForCurrentStudent(data);

        // Thông báo SlideInfor question bundle reveal
        try { window.dispatchEvent(new CustomEvent('sli:q-reveal', { detail: { slideNumber: Number(slideNumber) } })); } catch (_) {}

        // Hiển thị đáp án mẫu cho essay
        if (data.modelAnswer) {
          _showEssayModelAnswer(slideNumber, data.modelAnswer);
        }

        const pending = window._pendingResults?.[slideNumber];
        
        if (pending) {
          const { result, slideEl, question } = pending;
          const awardedScore = app._resolveAwardedScore(
            result?.isCorrect,
            result?.pointsAwarded,
            result?.score,
            revealResult?.pointsAwarded,
            revealResult?.score
          );
          app._hideSubmittedState(slideEl);
          // Cập nhật điểm và trạng thái
          if (state) {
            state.markAnswered(slideNumber, result.isCorrect);
            if (awardedScore > 0) state.addScore(awardedScore);
          }
          if (checker) {
            checker.showFeedback(result, slideEl, question);
          }
          if (ui) {
            ui.showAnswerResult(result.isCorrect, {
              message: data.message,
              score: awardedScore,
              rankPosition: revealResult?.rankPosition,
              totalRanked: data.answeredCount || data.participantCount || 0,
              answeredCount: data.answeredCount,
              correctCount: data.correctCount,
              autoRevealed: !!data.autoRevealed
            });
          }
          delete window._pendingResults[slideNumber];
        } else {
          const resolvedCorrect = data.isCorrect !== undefined ? data.isCorrect : revealResult?.isCorrect;
          const awardedScore = app._resolveAwardedScore(
            resolvedCorrect,
            data?.pointsAwarded,
            data?.scoreDelta,
            revealResult?.pointsAwarded,
            revealResult?.score
          );
          const slideEl = document.getElementById(`slide${slideNumber}`);
          app._hideSubmittedState(slideEl);
          if (!(ui && resolvedCorrect !== undefined)) return;
          if (state) {
            state.markAnswered(slideNumber, resolvedCorrect);
            if (awardedScore > 0) state.addScore(awardedScore);
          }
          ui.showAnswerResult(resolvedCorrect, {
            message: data.message,
            score: awardedScore,
            rankPosition: revealResult?.rankPosition,
            totalRanked: data.answeredCount || data.participantCount || 0,
            answeredCount: data.answeredCount,
            correctCount: data.correctCount,
            autoRevealed: !!data.autoRevealed
          });
        }
      });
      
      // Score update
      socket.on('score:update', (data) => {
        if (state && ui) {
          state.score = data.score;
          ui.updateInfoBar({ score: data.score });
        }
      });
      
      // Timer
      socket.on('timer:tick', (data) => {
        if (ui) ui.showCountdown(data);
      });

      // Question Timer: hết giờ → khoá trả lời cho slide đó
      socket.on('questionTimer:expired', (data) => {
        const slideNumber = Number(data?.slideNumber);
        if (state && Number.isFinite(slideNumber)) {
          state.markAnswered(slideNumber, false);
        }
        if (ui) ui.showTimerExpired();
      });

      // Question Timer: bắt đầu → hiện countdown trên UI
      socket.on('questionTimer:start', (data) => {
        if (ui) ui.showQuestionTimer(data);
      });

      // Question Timer: GV thêm thời gian → mở khoá trả lời + tiếp tục đếm
      socket.on('questionTimer:extend', (data) => {
        const slideNumber = Number(data?.slideNumber);
        const extraSec = Number(data?.extraSec);
        if (state && Number.isFinite(slideNumber)) {
          state.answered.delete(slideNumber); // Mở khoá trả lời
        }
        if (ui) ui.showQuestionTimerExtend(data);
      });

      // Question Timer: GV cho phép/khoá trả lời thêm
      socket.on('questionTimer:allowLate', (data) => {
        const slideNumber = Number(data?.slideNumber);
        const allow = !!data?.allow;
        if (state && Number.isFinite(slideNumber)) {
          if (allow) {
            state.answered.delete(slideNumber); // Mở khoá
          } else {
            state.markAnswered(slideNumber, false); // Khoá lại
          }
        }
        if (ui) ui.showTimerAllowLate(allow);
      });
      
      // ===== LOGIN ERROR - Lỗi mã bài giảng (không block đăng nhập) =====
      socket.on('login:error', (data) => {
        console.warn('⚠️ [StudentApp] Login error (lesson code):', data);
        
        // Chỉ reset trạng thái JOIN bài giảng, không đẩy về màn hình đăng nhập
        if (state) {
          state.hasJoinedLesson = false;
          state.joinedLessonPath = null;
          state.saveSession();
        }
        
        // Bỏ qua toast nếu vừa đăng nhập từ trang chính
        if (state?.isNewFromHome) {
          state.isNewFromHome = false;
          return;
        }
        
        // Chỉ hiện toast nếu user thực sự nhập mã, không phải lần đầu
        if (ui) {
          ui.toast(data.message || 'Mã bài giảng không đúng.', 'warning');
        }
      });
      
      // ===== LESSON COUNTDOWN - Giáo viên bắt đầu bài giảng =====
      socket.on('lesson:countdown', async (data) => {
        console.log('🚀 [StudentApp] Nhận lesson:countdown:', data);
        
        // Học sinh chưa join thì không xử lý countdown
        // (broadcastToJoinedSockets đã lọc phía server, đây là guard thêm)
        
        // CHỉ xử lý nếu học sinh đã join thành công
        if (!state?.hasJoinedLesson) {
          console.log('⚠️ [StudentApp] Bỏ qua lesson:countdown - học sinh chưa tham gia bài giảng');
          return;
        }
        
        // Hiện quiz container
        const loginContainer = document.getElementById('login-container');
        const quizContainer = document.getElementById('quiz-container');
        if (loginContainer) loginContainer.classList.add('hidden');
        if (quizContainer) quizContainer.classList.remove('hidden');
        
        // Hiển thị countdown overlay
        this._showCountdownOverlay(data);
        
        // Kiểm tra xem có cần load bài giảng không
        const newPath = data.lessonPath;
        const currentLoadedPath = state?.loadedLessonPath || window.__actualLoadedLessonPath;
        
        if (newPath) {
          const needsLoad = !currentLoadedPath || newPath !== currentLoadedPath || !state?.slidesRendered;
          if (needsLoad) {
            console.log('📥 [StudentApp] Countdown: Loading lesson from:', newPath);
            const success = await this._loadLessonFromPath(newPath);
            if (success && state) {
              state.loadedLessonPath = newPath;
              state.slidesRendered = true;
              
              // Sync đến slide hiện tại của giáo viên
              if (data.currentSlide && nav) {
                console.log('🧭 [StudentApp] Countdown: Sync to slide:', data.currentSlide);
                nav.goToSlide(data.currentSlide, { force: true });
              }
            }
          }
        }
      });
      
      // Leaderboard
      socket.on('leaderboard:show', async (data) => {
        await window.loadLeaderboard?.();
        if (window.LeaderboardModal) {
          LeaderboardModal.show(data);
        }
      });
      
      socket.on('leaderboard:close', () => {
        if (window.LeaderboardModal) {
          LeaderboardModal.hide();
        }
      });
      
      // Load bài giảng từ server (khi join hoặc có bài mới)
      socket.on('lesson:load', async (data) => {
        console.log('📖 [StudentApp] Nhận lesson:load:', data);
        
        try {
          const newPath = data.lessonPath;
          const currentLoadedPath = state?.loadedLessonPath || window.__actualLoadedLessonPath;
          
          console.log('📍 [StudentApp] newPath:', newPath, 'currentLoadedPath:', currentLoadedPath);
          
          // Validate data
          if (!newPath) {
            console.error('❌ [StudentApp] lesson:load không có lessonPath!');
            if (ui) ui.toast('Lỗi: Không nhận được đường dẫn bài giảng', 'error');
            return;
          }
          
          // Lưu thông tin bài giảng
          if (state) {
            state.joinedLessonPath = newPath;
            state.hasJoinedLesson = true;
            state.loadedLessonRev = data.rev;
            state.saveSession();
          }
          
          // Hiện quiz container (server gửi loadLesson = đã join thành công)
          const loginContainer = document.getElementById('login-container');
          const quizContainer = document.getElementById('quiz-container');
          if (loginContainer) loginContainer.classList.add('hidden');
          if (quizContainer) {
            quizContainer.classList.remove('hidden');
          } else {
            console.error('❌ [StudentApp] Không tìm thấy quiz-container!');
          }
          
          // Load bài giảng nếu có path và chưa load hoặc path khác
          const needsReload = !currentLoadedPath || newPath !== currentLoadedPath || !state?.slidesRendered;
          
          if (needsReload) {
            console.log('📥 [StudentApp] Loading lesson from:', newPath);
            const success = await this._loadLessonFromPath(newPath);
            if (!success) {
              console.error('❌ [StudentApp] _loadLessonFromPath thất bại!');
              if (ui) ui.toast('Không thể tải bài giảng. Vui lòng thử lại.', 'error');
            }
          } else {
            console.log('✅ [StudentApp] Bài giảng đã load, không cần reload');
          }
          
          if (ui) {
            ui.updateInfoBar();
          }
          
          // Cập nhật UI hiển thị đã tham gia bài giảng
          if (window.StudentLoginForm?._updateJoinModeUI) {
            StudentLoginForm._updateJoinModeUI();
          }
          
          // Mount các module công cụ (Chat, Paint, Mindmap) cho student
          this._mountStudentTools();
          
        } catch (error) {
          console.error('❌ [StudentApp] Lỗi xử lý lesson:load:', error);
          if (ui) ui.toast('Lỗi tải bài giảng: ' + (error.message || error), 'error');
          this._showErrorScreen('Lỗi tải bài giảng: ' + (error.message || error));
        }
      });
      
      // Bài giảng mới - yêu cầu nhập lại mã
      socket.on('lesson:available', (data) => {
        console.log('📚 [StudentApp] lesson:available:', data);
        
        // Nếu học sinh đã join đúng bài giảng này → KHÔNG reset
        if (state?.hasJoinedLesson && state?.joinedLessonPath === data?.lessonPath) {
          console.log('✅ [StudentApp] Đã ở đúng bài giảng, bỏ qua lessonAvailable');
          return;
        }
        
        // Bỏ qua thông báo nếu vừa đăng nhập từ trang chính
        if (state?.isNewFromHome) {
          state.isNewFromHome = false;
          return;
        }
        
        // Nếu học sinh chưa join hoặc đang ở bài giảng khác → reset
        this._resetToWaitingState('📚 Có bài giảng mới! Vui lòng nhập mã để tham gia.');
      });
      
      // Bị xóa khỏi bài giảng
      socket.on('lesson:removed', (data) => {
        this._resetToWaitingState(data?.message || 'Giáo viên đã xóa bạn khỏi bài giảng.');
      });
      
      // Bài giảng kết thúc
      socket.on('lesson:ended', () => {
        this._resetToWaitingState('📚 Bài giảng đã kết thúc.');
      });
      
      // Bài giảng thay đổi (giáo viên chuyển bài khác)
      socket.on('lesson:changed', (data) => {
        console.log('🔄 [StudentApp] Bài giảng thay đổi:', data);
        const newCode = data?.newCode || '';
        const newTitle = data?.newTitle || '';
        let msg = data?.message || 'Giáo viên đã chuyển sang bài giảng mới.';
        
        // Thêm thông tin mã mới nếu có
        if (newCode) {
          msg += ' Mã mới: ' + newCode;
        }
        
        this._resetToWaitingState('🔄 ' + msg);
        
        // Bỏ qua toast khi vừa đăng nhập từ trang chính
        if (state?.isNewFromHome) {
          state.isNewFromHome = false;
        } else {
          // Hiển thị toast thông báo nổi bật
          if (window.StudentUI?.toast) {
            window.StudentUI.toast(msg, 'warning');
          }
        }
        
        // Nếu có mã mới, điền vào input để học sinh có thể join nhanh
        if (newCode) {
          const codeInput = document.getElementById('lessonCodeInput');
          if (codeInput) {
            codeInput.value = newCode;
            codeInput.focus();
          }
        }
      });
      
      // Không có bài giảng đang hoạt động (mã không tồn tại hoặc bài giảng đã đóng)
      socket.on('lesson:none', () => {
        try {
          if (sessionStorage.getItem('studentSuppressInitialLessonNone') === '1') {
            sessionStorage.removeItem('studentSuppressInitialLessonNone');
            return;
          }
        } catch (_) {}
        // Bỏ qua thông báo nếu vừa đăng nhập từ trang chính (chỉ hiển thị khi user nhập mã)
        if (state?.isNewFromHome) {
          state.isNewFromHome = false;  // Reset flag sau lần đầu
          return;
        }
        this._resetToWaitingState('⚠️ Mã bài giảng không tồn tại hoặc bài giảng đã kết thúc. Vui lòng nhập mã mới.');
      });
      
      // ===== KẾT QUẢ DUYỆT THAM GIA TỪ GIÁO VIÊN =====
      socket.on('joinResult', (data) => {
        console.log('📥 [StudentApp] joinResult:', data);
        if (data.approved) {
          // Được duyệt → join bài giảng tự động
          if (state) {
            state.currentRoomCode = data.lessonCode;
            state.hasJoinedLesson = true;
            state.joinedLessonPath = data.lessonPath;
            state.saveSession();
          }
          if (window.StudentSocket) {
            StudentSocket.joinLesson({
              roomCode: data.lessonCode,
              lessonPath: data.lessonPath
            });
          }
          if (window.StudentLoginForm?._updateJoinModeUI) {
            StudentLoginForm._updateJoinModeUI();
          }
        } else {
          // Bị từ chối
          if (window.StudentUI?.toast) {
            StudentUI.toast('❌ ' + (data.message || 'Yêu cầu bị từ chối.'), 'error');
          }
          // Reset nút tham gia
          document.querySelectorAll('.lesson-join-btn.waiting').forEach(btn => {
            btn.disabled = false;
            btn.textContent = 'Tham gia';
            btn.classList.remove('waiting');
          });
        }
      });
      
      // ===== TRẠNG THÁI KHÓA THAM GIA =====
      socket.on('joinLockStatus', (data) => {
        console.log('🔒 [StudentApp] joinLockStatus:', data);
        // Refresh danh sách bài giảng
        if (this._refreshActiveLessons) {
          this._refreshActiveLessons();
        }
      });
      
      // Kết quả chấm điểm từ giáo viên
      socket.on('gradingResult', (data) => {
        try {
          const sn = Number(data?.slideNumber);
          const score = data?.score;
          const comment = data?.comment || '';
          if (!Number.isFinite(sn)) return;
          // Hiện thông báo nổi bật giữa màn hình
          _showGradeOverlay(score, comment, sn);
          // Hiển thị điểm trên slide
          const slideEl = document.getElementById('slide' + sn);
          if (slideEl) {
            let fb = slideEl.querySelector('.essay-feedback, .grading-feedback');
            if (!fb) {
              fb = document.createElement('div');
              fb.className = 'grading-feedback';
              fb.style.cssText = 'padding:12px;margin:8px 0;border-radius:8px;background:rgba(16,185,129,0.15);border:1px solid #10b981;color:#10b981;font-weight:700;text-align:center;';
              slideEl.appendChild(fb);
            }
            fb.innerHTML = `✅ Điểm: <strong>${score}</strong>` + (comment ? ` &mdash; ${comment}` : '');
          }
        } catch (e) { console.warn('[StudentApp] gradingResult error:', e); }
      });

      // Peer grading popup open
      socket.on('peergradePopupOpen', (payload) => {
        try {
          const kind = String(payload?.kind || 'paint');
          const targetSlideNumber = Number(payload?.targetSlideNumber);
          const peerSlideNumber = Number(payload?.peerSlideNumber);
          const studentName = state?.studentName || '';
          if (!Number.isFinite(targetSlideNumber) || !studentName) return;
          const url = `/public/pages/student-peergrade-viewer.html?kind=${encodeURIComponent(kind)}&slideNumber=${encodeURIComponent(targetSlideNumber)}&peerSlideNumber=${encodeURIComponent(peerSlideNumber)}&studentName=${encodeURIComponent(studentName)}`;
          window.open(url, 'peergrade_popup', 'width=800,height=700,scrollbars=yes,resizable=yes');
        } catch (e) { console.warn('[StudentApp] peergradePopupOpen error:', e); }
      });
      
      // Screen capture allowed by teacher
      socket.on('screenCaptureAllowed', async (payload) => {
        try {
          const allowed = !!payload?.allowed;
          const slideNumber = Number(payload?.slideNumber) || 0;
          
          // Load module if needed
          if (window.loadScreenCapture) {
            await window.loadScreenCapture();
          }
          
          if (window.ScreenCapture) {
            if (!window.ScreenCapture._initialized) {
              window.ScreenCapture.init({
                socket: window.socket,
                role: 'student',
                slideNumber: state?.currentSlide || slideNumber,
                studentName: state?.studentName || '',
                className: state?.className || '',
                isAllowed: allowed
              });
              window.ScreenCapture._initialized = true;
            } else {
              window.ScreenCapture.setAllowed(allowed);
            }
            
            // Show/hide the capture button
            this._updateScreenCaptureButton(allowed);
            
            // If just allowed, show notification
            if (allowed) {
              if (ui && ui.showToast) {
                ui.showToast('📸 Giáo viên cho phép chụp/quay màn hình');
              }
            }
          }
        } catch (e) { console.warn('[StudentApp] screenCaptureAllowed error:', e); }
      });
      
      // Connection events
      socket.on('socket:connected', () => {
        if (ui) ui.hideOfflineBanner();
      });
      
      socket.on('socket:disconnected', () => {
        if (ui) ui.showOfflineBanner();
      });

      // Raise hand enabled/disabled by teacher
      socket.on('raiseHand:enabled', (payload) => {
        this._updateRaiseHandButton(!!payload?.enabled);
      });
    },
    
    /**
     * Update raise hand button visibility
     */
    _updateRaiseHandButton(enabled) {
      let btn = document.getElementById('studentRaiseHandBtn');
      if (enabled) {
        if (!btn) {
          btn = document.createElement('button');
          btn.id = 'studentRaiseHandBtn';
          btn.innerHTML = '✋';
          btn.title = 'Dơ tay xin trả lời';
          btn.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 20px;
            width: 52px;
            height: 52px;
            border: none;
            border-radius: 50%;
            background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
            color: white;
            font-size: 26px;
            cursor: pointer;
            z-index: 9999;
            box-shadow: 0 4px 20px rgba(245,158,11,0.4);
            transition: all 0.2s ease;
          `;
          btn.addEventListener('click', () => {
            const st = window.StudentState;
            if (window.socket && st?.studentName) {
              window.socket.emit('studentRaiseHand', { studentName: st.studentName });
              btn.style.transform = 'scale(1.2)';
              btn.style.background = 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)';
              btn.style.boxShadow = '0 4px 20px rgba(34,197,94,0.5)';
              setTimeout(() => {
                btn.style.transform = '';
                btn.style.background = 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)';
                btn.style.boxShadow = '0 4px 20px rgba(245,158,11,0.4)';
              }, 1500);
              const u = window.StudentUI;
              if (u && u.showToast) u.showToast('✋ Đã dơ tay!');
            }
          });
          document.body.appendChild(btn);
        }
        btn.style.display = '';
      } else {
        if (btn) btn.style.display = 'none';
      }
    },

    /**
     * Update screen capture button visibility
     */
    _updateScreenCaptureButton(allowed) {
      let btn = document.getElementById('studentScreenCaptureBtn');
      if (allowed) {
        if (!btn) {
          // Create button
          btn = document.createElement('button');
          btn.id = 'studentScreenCaptureBtn';
          btn.innerHTML = '📸';
          btn.title = 'Chụp/Quay màn hình';
          btn.style.cssText = `
            position: fixed;
            bottom: 80px;
            right: 20px;
            width: 52px;
            height: 52px;
            border: none;
            border-radius: 50%;
            background: linear-gradient(135deg, #3b82f6 0%, #6366f1 100%);
            color: white;
            font-size: 24px;
            cursor: pointer;
            z-index: 9999;
            box-shadow: 0 4px 20px rgba(59,130,246,0.4);
            transition: all 0.2s ease;
          `;
          btn.addEventListener('click', () => {
            if (window.ScreenCapture) {
              window.ScreenCapture.toggle();
            }
          });
          document.body.appendChild(btn);
        }
        btn.style.display = '';
      } else {
        if (btn) {
          btn.style.display = 'none';
        }
        // Hide panel if open
        if (window.ScreenCapture) {
          window.ScreenCapture.hide();
        }
      }
    },
    
    /**
     * Bind UI events
     */
    _bindUIEvents() {
      const state = window.StudentState;
      const ui = window.StudentUI;
      const checker = window.StudentAnswerChecker;
      const submission = window.StudentSubmission;

      window.addEventListener('resize', () => {
        this._syncInfoBarOffset();
      }, { passive: true });
      window.addEventListener('orientationchange', () => {
        this._syncInfoBarOffset();
      });
      setTimeout(() => this._syncInfoBarOffset(), 0);
      
      // Session restored - chuyển quiz nếu đã đăng nhập (có tên)
      document.addEventListener('student:session:restored', () => {
        console.log('🔄 [StudentApp] session:restored event received, studentName:', state?.studentName, 'hasJoinedLesson:', state?.hasJoinedLesson);
        if (state && state.studentName) {
          // Đã đăng nhập (có tên) → hiện quiz container
          const login = document.getElementById('login-container');
          const quiz = document.getElementById('quiz-container');
          console.log('🔄 [StudentApp] Switching to quiz, hasJoinedLesson:', state.hasJoinedLesson);
          login?.classList.add('hidden');
          quiz?.classList.remove('hidden');
          if (ui?.updateInfoBar) ui.updateInfoBar();
          
          // Nếu chưa có bài giảng hợp lệ → hiện màn hình chờ
          if (!state.hasJoinedLesson || !state.slidesRendered) {
            console.log('📚 [StudentApp] Chưa có bài giảng - hiện màn hình chờ');
            this._showWaitingMessage(null);
          }
          
          setTimeout(() => {
            window.dispatchEvent(new Event('resize'));
          }, 100);
        }
      });
      
      // Login form submit
      document.addEventListener('submit', async (e) => {
        if (e.target.id === 'login-form') {
          e.preventDefault();
          
          const formData = new FormData(e.target);
          try {
            await window.StudentLogin?.login({
              name: formData.get('name'),
              className: formData.get('class'),
              password: formData.get('password')
            });
            
            // Ẩn form, hiện quiz
            document.getElementById('login-container')?.classList.add('hidden');
            document.getElementById('quiz-container')?.classList.remove('hidden');
            
          } catch (error) {
            if (ui) ui.toast(error.message || error, 'error');
          }
        }
      });
      
      // Lưu kết quả chờ GV reveal
      if (!window._pendingResults) window._pendingResults = {};
      
      // Answer submit buttons
      document.addEventListener('click', async (e) => {
        // Check answer button
        if (e.target.matches('.check-answer-btn, [data-action="check-answer"]')) {
          const slideEl = e.target.closest('.slide');
          if (!slideEl) return;
          
          const slideNumber = parseInt(slideEl.id.replace('slide', ''), 10);
          const qIndex = state ? state.getQuestionIndex(slideNumber) : slideNumber - 1;
          const question = state?.questions[qIndex];
          
          if (!question || state?.isAnswered(slideNumber)) return;
          
          // Kiểm tra đáp án (tính điểm nội bộ)
          const result = checker?.check({ question, slideNumber, slideElement: slideEl });
          
          if (result && result.isCorrect !== null) {
            // Đánh dấu đã trả lời
            state?.markAnswered(slideNumber, result.isCorrect);
            if (result.isCorrect) state?.addScore(result.score || 1);
            
            // Lưu kết quả, CHƯA hiển thị đáp án đúng/sai
            // Chờ GV bấm "Xem đáp án" mới reveal
            window._pendingResults[slideNumber] = { result, slideEl, question };
            
            // Chỉ hiển thị "Đã gửi bài" - chờ GV reveal
            let feedback = slideEl.querySelector('.answer-feedback, .feedback, [id^="fb"], [id^="feedback"]');
            if (!feedback) {
              feedback = document.createElement('div');
              feedback.className = 'answer-feedback';
              const footer = slideEl.querySelector('.question-footer, .srs-footer');
              if (footer) {
                footer.insertBefore(feedback, footer.firstChild);
              } else {
                slideEl.appendChild(feedback);
              }
            }
            feedback.innerHTML = '<div class="answer-feedback-box" style="background:#f0f9ff;color:#0369a1;border:2px solid #7dd3fc;border-radius:10px;padding:12px 20px;text-align:center;font-weight:600;">✅ Đã gửi bài — chờ giáo viên công bố đáp án</div>';
            
            // Disable nút gửi
            const submitBtn = slideEl.querySelector('.check-answer-btn, [data-action="check-answer"], .srs-submit');
            if (submitBtn) {
              submitBtn.disabled = true;
              submitBtn.style.opacity = '0.5';
              submitBtn.textContent = '✅ Đã gửi';
            }
            
            // Gửi lên server
            window.StudentSocket?.submitAnswer({
              slideNumber,
              answer: result.userAnswer,
              questionType: question.type,
              isCorrect: result.isCorrect
            });
          }
        }
        
        // Upload submit
        if (e.target.matches('.upload-submit-btn, [data-action="submit-upload"]')) {
          const slideEl = e.target.closest('.slide');
          if (!slideEl) return;
          
          const slideNumber = parseInt(slideEl.id.replace('slide', ''), 10);
          const fileInput = slideEl.querySelector('input[type="file"]');
          const linkInput = slideEl.querySelector('input[name="upload-link"]');
          
          try {
            if (fileInput?.files?.[0]) {
              await submission?.submitUpload({
                slideNumber,
                file: fileInput.files[0],
                type: 'file'
              });
            } else if (linkInput?.value) {
              await submission?.submitUpload({
                slideNumber,
                link: linkInput.value,
                type: 'link'
              });
            }
            
            if (ui) ui.toast('Đã nộp bài thành công!', 'success');
          } catch (error) {
            if (ui) ui.toast(error.message, 'error');
          }
        }
        
        // Essay submit
        if (e.target.matches('.essay-submit-btn, [data-action="submit-essay"]')) {
          const slideEl = e.target.closest('.slide');
          if (!slideEl) return;
          
          const slideNumber = parseInt(slideEl.id.replace('slide', ''), 10);
          const editor = slideEl.querySelector('.essay-editor, [contenteditable]');
          
          try {
            await submission?.submitEssay({
              slideNumber,
              content: editor?.innerHTML || editor?.value || ''
            });
            
            if (ui) ui.toast('Đã nộp bài thành công!', 'success');
          } catch (error) {
            if (ui) ui.toast(error.message, 'error');
          }
        }
        
        // Essay: chèn ảnh
        if (e.target.matches('.essay-insert-img')) {
          const container = e.target.closest('.essay-container');
          const input = container?.querySelector('.essay-img-input');
          if (input) input.click();
        }
        // Essay: đính kèm file
        if (e.target.matches('.essay-attach-file')) {
          const container = e.target.closest('.essay-container');
          const input = container?.querySelector('.essay-file-input');
          if (input) input.click();
        }
        
        // Camera capture
        if (e.target.matches('[data-action="camera-capture"]')) {
          const slideEl = e.target.closest('.slide');
          if (!slideEl) return;
          
          const slideNumber = parseInt(slideEl.id.replace('slide', ''), 10);
          
          try {
            await submission?.captureFromCamera({ slideNumber });
            if (ui) ui.toast('Đã nộp ảnh thành công!', 'success');
          } catch (error) {
            if (ui && error.message !== 'Đã hủy') {
              ui.toast(error.message, 'error');
            }
          }
        }
        
        // Image lightbox
        if (e.target.matches('.slide img:not(.no-lightbox)')) {
          if (ui) ui.lightbox(e.target.src);
        }
        
        // Sidebar toggle
        if (e.target.matches('[data-action="toggle-sidebar"]')) {
          if (ui) ui.toggleSidebar();
        }
        
        // Fullscreen toggle
        if (e.target.matches('[data-action="toggle-fullscreen"]')) {
          if (ui) ui.toggleFullscreen();
        }
        
        // Logout
        if (e.target.matches('[data-action="logout"]')) {
          const confirmed = await ui?.confirm('Bạn có chắc muốn đăng xuất?');
          if (confirmed) {
            window.StudentLogin?.logout();
          }
        }
      });
      
      // Essay file upload handlers
      document.addEventListener('change', async (e) => {
        if (e.target.matches('.essay-img-input, .essay-file-input')) {
          const file = e.target.files[0];
          if (!file) return;
          const container = e.target.closest('.essay-container');
          const editor = container?.querySelector('.essay-editor');
          const slideEl = e.target.closest('.slide');
          const slideNumber = slideEl ? parseInt(slideEl.id.replace('slide', ''), 10) : 0;
          const fd = new FormData();
          fd.append('file', file);
          fd.append('slideNumber', slideNumber);
          fd.append('studentName', session?.studentName || '');
          try {
            const r = await fetch('/api/essay/attachment', { method: 'POST', body: fd });
            const d = await r.json();
            if (d && d.filePath && editor) {
              editor.focus();
              if (file.type.startsWith('image/')) {
                document.execCommand('insertHTML', false, '<img src="' + d.filePath + '" style="max-width:100%;border-radius:8px;margin:4px 0;">');
              } else {
                document.execCommand('insertHTML', false, '<a href="' + d.filePath + '" target="_blank">📎 ' + file.name.replace(/</g,'&lt;') + '</a> ');
              }
            }
          } catch(err) { console.error(err); }
          e.target.value = '';
        }
      });
      
      // Room code submit
      document.addEventListener('submit', async (e) => {
        if (e.target.id === 'room-code-form') {
          e.preventDefault();
          const code = e.target.querySelector('[name="room-code"]')?.value;
          try {
            await window.StudentLogin?.joinByRoomCode(code);
          } catch (error) {
            if (ui) ui.toast(error.message, 'error');
          }
        }
      });
      
      // QR scan button
      document.addEventListener('click', async (e) => {
        if (e.target.matches('[data-action="scan-qr"]')) {
          try {
            const code = await window.StudentLogin?.scanQRCode();
            if (code) {
              // Có thể là URL hoặc room code
              const roomCode = code.includes('room=') 
                ? new URL(code).searchParams.get('room')
                : code;
              await window.StudentLogin?.joinByRoomCode(roomCode);
            }
          } catch (error) {
            if (ui && error.message !== 'Đã hủy') {
              ui.toast(error.message, 'error');
            }
          }
        }
      });
    },
    
    /**
     * Reset về trạng thái chờ nhập mã phòng
     * Gọi khi: bài giảng kết thúc, bị xóa khỏi bài giảng, có bài giảng mới
     */
    _resetToWaitingState(message) {
      const state = window.StudentState;
      const ui = window.StudentUI;
      
      console.log('🔄 [StudentApp] Resetting to waiting state:', message);
      
      // Reset state
      if (state) {
        state.hasJoinedLesson = false;
        state.joinedLessonPath = null;
        state.loadedLessonPath = null;
        state.currentRoomCode = null;
        state.slidesRendered = false;
        state.questions = [];
        state.questionsRaw = [];
        state.totalSlides = 0;
        state.currentSlide = 1;
        // Clear answered state để học sinh có thể nộp bài lại khi bài giảng mới
        state.answered = new Set();
        state.answeredSlides = new Set();
        state.score = 0;
        state.questionResults = [];
        state.ketQuaTheoThuTuGoc = {};
        state.studentAnswerHistory = [];
        state.saveSession();
      }
      
      // Xóa questionsData
      window.questionsData = null;
      window.__actualLoadedLessonPath = null;
      
      // Đảm bảo quiz-container được hiển thị (có header bar với input mã)
      const loginContainer = document.getElementById('login-container');
      const quizContainer = document.getElementById('quiz-container');
      if (loginContainer && quizContainer && state?.studentName) {
        loginContainer.classList.add('hidden');
        quizContainer.classList.remove('hidden');
      }
      
      // Hiển thị danh sách bài giảng thay vì waiting screen
      this._showWaitingScreenIfNeeded();
      
      // Xóa mã trong input
      const codeInput = document.getElementById('lessonCodeInput');
      if (codeInput) codeInput.value = '';
      
      // Cập nhật UI login form
      if (window.StudentLoginForm?._updateJoinModeUI) {
        StudentLoginForm._updateJoinModeUI();
      }
      
      // Hiển thị thông báo
      if (ui && message) {
        ui.toast(message, 'info');
      }
    },
    
    /**
     * Hiển thị màn hình chờ nếu học sinh chưa có bài giảng
     * Hiển thị danh sách bài giảng đang hoạt động
     */
    _showWaitingScreenIfNeeded() {
      const state = window.StudentState;
      
      // Nếu đã có bài giảng hoặc chưa đăng nhập → không cần hiển thị
      if (!state?.studentName || state?.slidesRendered || state?.hasJoinedLesson) {
        return;
      }
      
      // Đảm bảo quiz-container được hiển thị (có header bar với input mã)
      const loginContainer = document.getElementById('login-container');
      const quizContainer = document.getElementById('quiz-container');
      if (loginContainer && quizContainer) {
        loginContainer.classList.add('hidden');
        quizContainer.classList.remove('hidden');
      }

      // Render vào cột phải của profile panel
      const sppInfoPanel = document.getElementById('sppInfoPanel');
      if (sppInfoPanel) {
        sppInfoPanel.innerHTML = `
          <div id="activeLessonsSection" class="spp-info-section" style="display:none;">
            <div class="spp-active-lessons-header">
              <span>📚 Bài giảng đang hoạt động</span>
              <button class="active-lessons-refresh" onclick="window.StudentApp._refreshActiveLessons()" title="Làm mới">🔄</button>
            </div>
            <div id="activeLessonsList" class="active-lessons-list">
              <div class="active-lessons-loading">
                <div class="spinner"></div>
                <span>Đang tải...</span>
              </div>
            </div>
          </div>
          <div id="activeLessonsEmptyState" class="spp-info-empty">Chưa có bài giảng nào đang trình chiếu.<br>Hãy chờ giáo viên bắt đầu bài giảng.</div>
        `;
        this._syncInfoBarOffset();
        this._refreshActiveLessons();
        // Auto refresh mỗi 5s
        if (this._lessonRefreshTimer) clearInterval(this._lessonRefreshTimer);
        this._lessonRefreshTimer = setInterval(() => {
          if (!state?.hasJoinedLesson && !state?.slidesRendered) {
            this._refreshActiveLessons();
          } else {
            clearInterval(this._lessonRefreshTimer);
          }
        }, 5000);
      }
    },
    
    /**
     * Tải danh sách bài giảng đang hoạt động
     */
    async _refreshActiveLessons() {
      const listEl = document.getElementById('activeLessonsList');
      if (!listEl) return;
      const sectionEl = document.getElementById('activeLessonsSection');
      const emptyEl = document.getElementById('activeLessonsEmptyState');
      try {
        const res = await fetch('/api/active-lessons');
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        const lessons = data.lessons || [];
        if (lessons.length === 0) {
          if (sectionEl) sectionEl.style.display = 'none';
          if (emptyEl) emptyEl.style.display = '';
          return;
        }
        if (sectionEl) sectionEl.style.display = '';
        if (emptyEl) emptyEl.style.display = 'none';
        listEl.innerHTML = lessons.map((lesson, i) => {
          const locked = lesson.locked;
          return `
            <div class="active-lesson-item ${locked ? 'locked' : ''}">
              <div class="lesson-item-icon">📖</div>
              <div class="lesson-item-info">
                <div class="lesson-item-title">${this._esc(lesson.lessonTitle)}</div>
                <div class="lesson-item-meta">
                  <span>🎥 Đang trình chiếu: ${this._esc(lesson.teacherName || 'Giáo viên')}</span>
                  <span>👥 ${lesson.studentCount || 0} học sinh</span>
                </div>
              </div>
              <div class="lesson-item-action">
                ${locked 
                  ? '<span class="lesson-locked-badge">🔒 Đã khóa</span>'
                  : `<button class="lesson-join-btn" data-code="${this._esc(lesson.lessonCode)}" onclick="window.StudentApp._requestJoinLesson('${this._esc(lesson.lessonCode)}')">Tham gia</button>`
                }
              </div>
            </div>
          `;
        }).join('');
      } catch (e) {
        if (sectionEl) sectionEl.style.display = 'none';
        if (emptyEl) {
          emptyEl.style.display = '';
          emptyEl.innerHTML = `Không thể tải danh sách bài giảng.<br>${this._esc(e.message || 'Kiểm tra kết nối mạng')}`;
        }
      }
    },

    _syncInfoBarOffset() {
      const quizContainer = document.getElementById('quiz-container');
      const infoBar = quizContainer?.querySelector('.info-bar');
      if (!quizContainer || !infoBar) return;
      const rect = infoBar.getBoundingClientRect();
      let visualBottom = rect.bottom;
      const descendants = infoBar.querySelectorAll('*');
      for (let i = 0; i < descendants.length; i++) {
        const childRect = descendants[i].getBoundingClientRect();
        if (childRect.bottom > visualBottom) {
          visualBottom = childRect.bottom;
        }
      }
      const measured = Math.max(50, Math.ceil(visualBottom + 8));
      const offsetValue = measured + 'px';
      quizContainer.style.setProperty('--student-info-bar-offset', offsetValue);
      document.documentElement.style.setProperty('--student-info-bar-offset', offsetValue);
    },

    _syncBottomUiOffset() {
      const quizContainer = document.getElementById('quiz-container');
      if (!quizContainer) return;

      const width = Math.max(0, window.innerWidth || 0);
      const baseOffset = width <= 480 ? 104 : (width <= 768 ? 96 : 88);

      let measuredOffset = 0;
      const actionBar = document.querySelector('.sli-q-bar');
      if (actionBar && actionBar.offsetParent !== null) {
        measuredOffset = Math.ceil(actionBar.offsetHeight || 0) + 24;
      }

      const finalOffset = Math.max(baseOffset, measuredOffset);
      const offsetValue = finalOffset + 'px';
      quizContainer.style.setProperty('--student-bottom-ui-offset', offsetValue);
      document.documentElement.style.setProperty('--student-bottom-ui-offset', offsetValue);
    },

    _observeInfoBarSize() {
      const quizContainer = document.getElementById('quiz-container');
      const infoBar = quizContainer?.querySelector('.info-bar');
      if (!infoBar) return;

      if (this._infoBarResizeObserver) {
        try { this._infoBarResizeObserver.disconnect(); } catch (_) {}
      }

      if (typeof ResizeObserver === 'function') {
        this._infoBarResizeObserver = new ResizeObserver(() => {
          this._syncInfoBarOffset();
        });
        this._infoBarResizeObserver.observe(infoBar);
      }

      // Fallback for browsers with unreliable resize callbacks on dynamic header wrap.
      if (typeof MutationObserver === 'function') {
        if (this._infoBarMutationObserver) {
          try { this._infoBarMutationObserver.disconnect(); } catch (_) {}
        }
        this._infoBarMutationObserver = new MutationObserver(() => {
          this._syncInfoBarOffset();
        });
        this._infoBarMutationObserver.observe(infoBar, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'style']
        });
      }

      // Re-sync shortly after init to catch late font/layout wrapping on mobile.
      setTimeout(() => this._syncInfoBarOffset(), 100);
      setTimeout(() => this._syncInfoBarOffset(), 400);
      setTimeout(() => this._syncInfoBarOffset(), 1000);

      if (!this._layoutSyncBound) {
        this._layoutSyncBound = true;
        this._layoutSyncHandler = () => {
          this._syncInfoBarOffset();
          this._syncBottomUiOffset();
        };
        window.addEventListener('resize', this._layoutSyncHandler, { passive: true });
        window.addEventListener('orientationchange', this._layoutSyncHandler, { passive: true });
        if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
          window.visualViewport.addEventListener('resize', this._layoutSyncHandler, { passive: true });
        }
      }
    },

    _observeBottomUiBar() {
      if (this._bottomBarResizeObserver) {
        try { this._bottomBarResizeObserver.disconnect(); } catch (_) {}
      }

      const attachResizeObserver = () => {
        const actionBar = document.querySelector('.sli-q-bar');
        if (!actionBar || typeof ResizeObserver !== 'function') return;
        this._bottomBarResizeObserver = new ResizeObserver(() => {
          this._syncBottomUiOffset();
        });
        this._bottomBarResizeObserver.observe(actionBar);
      };

      attachResizeObserver();

      if (typeof MutationObserver === 'function') {
        if (this._bottomBarMutationObserver) {
          try { this._bottomBarMutationObserver.disconnect(); } catch (_) {}
        }
        this._bottomBarMutationObserver = new MutationObserver(() => {
          this._syncBottomUiOffset();
          if (!this._bottomBarResizeObserver) {
            attachResizeObserver();
          }
        });
        this._bottomBarMutationObserver.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'style']
        });
      }

      setTimeout(() => this._syncBottomUiOffset(), 100);
      setTimeout(() => this._syncBottomUiOffset(), 400);
      setTimeout(() => this._syncBottomUiOffset(), 1000);
    },
    
    _esc(str) {
      return String(str || '').replace(/[<>"'&]/g, c => ({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
    },
    
    /**
     * Học sinh yêu cầu tham gia bài giảng (gửi request cho GV duyệt)
     */
    _requestJoinLesson(lessonCode) {
      const state = window.StudentState;
      if (!state?.studentName) return;
      const socket = window.StudentSocket?.socket;
      if (!socket) return;
      
      // Disable nút
      const btn = document.querySelector(`.lesson-join-btn[data-code="${lessonCode}"]`);
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Đang chờ...';
        btn.classList.add('waiting');
      }
      
      socket.emit('student:requestJoin', {
        name: state.studentName,
        class: state.studentClass,
        isGroup: (state.groupMembers || []).length > 0,
        groupMembers: state.groupMembers || [],
        password: state.studentPassword || '',
        lessonCode: lessonCode
      });
      
      if (window.StudentUI?.toast) {
        StudentUI.toast('Đang chờ giáo viên duyệt...', 'info');
      }
    },
    
    /**
     * Mount các công cụ (Chat, Paint, Mindmap) cho student
     * Gọi khi student join bài giảng thành công
     */
    async _mountStudentTools() {
      // Lấy raw socket
      const rawSocket = window.StudentSocket?.socket;
      if (!rawSocket) {
        console.warn('⚠️ [StudentApp] Cannot mount tools: socket not ready');
        return;
      }
      
      const state = window.StudentState;
      
      // Helper lấy thông tin học sinh - đầy đủ họ tên và nhóm
      const getStudentIdentity = () => ({
        studentName: state?.studentName || 'Học sinh',
        className: state?.studentClass || ''
      });
      
      // Lấy tên hiển thị cho chat - bao gồm thông tin nhóm nếu có
      const getDisplayNameForChat = () => {
        const name = state?.studentName || 'Học sinh';
        // Nếu là nhóm - hiển thị tên nhóm + danh sách thành viên
        if (state?.isGroupMode && state?.groupMembers?.length > 0) {
          const members = state.groupMembers.join(', ');
          return `👥 ${name} (${members})`;
        }
        return name;
      };
      
      const getSlideNumber = () => {
        if (window.StudentNavigation?.getCurrentSlide) {
          return window.StudentNavigation.getCurrentSlide();
        }
        return state?.currentSlide || 1;
      };
      
      // Mount Chat
      try {
        if (window.loadChat) await window.loadChat();
        if (window.ChatModule && !window.ChatModule._studentMounted) {
          window.ChatModule.mount({
            socket: rawSocket,
            role: 'student',
            getDisplayName: getDisplayNameForChat
          });
          window.ChatModule._studentMounted = true;
          console.log('✅ [StudentApp] ChatModule mounted');
        }
      } catch (e) {
        console.warn('⚠️ [StudentApp] Chat mount failed:', e);
      }
      
      // Mount Paint - cần set window.socket cho paint-tool.js sử dụng
      try {
        window.socket = rawSocket;
        window.PaintToolConfig = {
          role: 'student',
          getSlideNumber,
          getStudentIdentity,
          get lessonPath() { return state?.joinedLessonPath || state?.loadedLessonPath || ''; }
        };
        if (window.loadPaintTool) await window.loadPaintTool();
        console.log('✅ [StudentApp] PaintTool loaded');
      } catch (e) {
        console.warn('⚠️ [StudentApp] Paint load failed:', e);
      }
      
      // Mount Mindmap
      try {
        if (window.loadMindmap) await window.loadMindmap();
        if (window.MindmapInteractiveModule && !window.MindmapInteractiveModule._studentMounted) {
          window.MindmapInteractiveModule.mount({
            socket: rawSocket,
            role: 'student',
            getSlideNumber,
            getStudentIdentity
          });
          window.MindmapInteractiveModule._studentMounted = true;
          console.log('✅ [StudentApp] MindmapInteractiveModule mounted');
        }
      } catch (e) {
        console.warn('⚠️ [StudentApp] Mindmap mount failed:', e);
      }
      
      // Mount Screen Share (để nhận màn hình từ teacher)
      try {
        if (window.loadScreenShare) await window.loadScreenShare();
        if (window.ScreenShareStudent && !window.ScreenShareStudent._studentMounted) {
          window.ScreenShareStudent.mount({ socket: rawSocket });
          window.ScreenShareStudent._studentMounted = true;
          console.log('✅ [StudentApp] ScreenShareStudent mounted');
        }
      } catch (e) {
        console.warn('⚠️ [StudentApp] ScreenShare mount failed:', e);
      }
    },
    
    /**
     * Load và render bài giảng
     */
    _loadLesson() {
      const state = window.StudentState;
      if (!state) return;
      
      // Lấy dữ liệu bài giảng từ window.questionsData
      const data = window.questionsData;
      
      // Nếu chưa có dữ liệu bài giảng, không làm gì
      if (!data || !Array.isArray(data) || data.length === 0) {
        console.log('⏳ [StudentApp] No lesson data yet, waiting for server...');
        return;
      }
      
      // Normalize questions
      let questions = [];
      let hasTitleSlide = false;
      
      if (data.length > 0 && typeof data[0] === 'string') {
        hasTitleSlide = true;
        questions = data.slice(1).map((q, i) => ({
          ...((q && typeof q === 'object') ? q : {}),
          originalIndex: i
        }));
      } else {
        questions = data.map((q, i) => ({
          ...((q && typeof q === 'object') ? q : {}),
          originalIndex: i
        }));
      }
      
      state.questions = questions;
      state.questionsRaw = data;
      state.hasTitleSlide = hasTitleSlide;
      state.totalSlides = hasTitleSlide ? questions.length + 1 : questions.length;
      state.loadedLessonPath = window.__actualLoadedLessonPath || null;
      state.slidesRendered = true;
      
      // Render slides
      this._renderSlides();
      
      // Hiện slide đầu tiên
      if (window.StudentNavigation) {
        StudentNavigation.goToSlide(1, { force: true });
      }
    },
    
    /**
     * Load bài giảng từ đường dẫn file (khi server gửi bài giảng khác)
     * @param {string} lessonPath - Đường dẫn file bài giảng (vd: data/Khoi 1/Bai1.js)
     * @returns {Promise<boolean>} - true nếu load thành công
     */
    async _loadLessonFromPath(lessonPath) {
      const state = window.StudentState;
      const ui = window.StudentUI;
      
      if (!lessonPath) return false;
      if (!state) {
        console.warn('❌ [StudentApp] StudentState not available');
        return false;
      }
      
      try {
        console.log('📥 [StudentApp] Fetching lesson:', lessonPath);
        
        // Fetch file bài giảng
        const response = await fetch('/' + lessonPath + '?t=' + Date.now());
        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }
        
        const text = await response.text();
        console.log('📄 [StudentApp] Received lesson data, length:', text.length);
        
        // Parse questionsData từ file JS
        // File có thể dùng: questionsData = [...]; hoặc window.questionsData = [...];
        let newData = null;
        
        // Cách 1: Dùng Function để eval - xử lý cả window.questionsData và questionsData
        try {
          // Tạo fake window object để bắt window.questionsData
          const fn = new Function(`
            var questionsData = null;
            var window = { questionsData: null };
            ${text}
            return window.questionsData || questionsData;
          `);
          newData = fn();
          if (newData) {
            console.log('✅ [StudentApp] Parsed with Function, items:', newData.length);
          }
        } catch (e) {
          console.warn('Failed to parse with Function:', e);
        }
        
        // Cách 2: Regex nếu cách 1 không hoạt động (cho JSON đơn giản)
        if (!newData) {
          // Thử match window.questionsData hoặc questionsData
          const match = text.match(/(?:window\.)?questionsData\s*=\s*(\[[\s\S]*\]);?\s*$/);
          if (match) {
            try {
              // Thử eval trực tiếp (an toàn vì đây là file từ server của mình)
              newData = eval('(' + match[1] + ')');
              console.log('✅ [StudentApp] Parsed with eval, items:', newData?.length);
            } catch (e) {
              console.warn('Failed to parse with eval:', e);
            }
          }
        }
        
        if (!newData || !Array.isArray(newData)) {
          throw new Error('Invalid lesson data');
        }
        
        // Cập nhật window.questionsData
        window.questionsData = newData;
        window.__actualLoadedLessonPath = lessonPath;
        
        // Normalize và render
        let questions = [];
        let hasTitleSlide = false;
        
        if (newData.length > 0 && typeof newData[0] === 'string') {
          hasTitleSlide = true;
          questions = newData.slice(1).map((q, i) => ({
            ...((q && typeof q === 'object') ? q : {}),
            originalIndex: i
          }));
        } else {
          questions = newData.map((q, i) => ({
            ...((q && typeof q === 'object') ? q : {}),
            originalIndex: i
          }));
        }
        
        state.questions = questions;
        state.questionsRaw = newData;
        state.hasTitleSlide = hasTitleSlide;
        state.totalSlides = hasTitleSlide ? questions.length + 1 : questions.length;
        state.loadedLessonPath = lessonPath;
        state.slidesRendered = false; // Reset trước khi render
        // Clear answered state khi load bài giảng mới
        state.answered = new Set();
        state.answeredSlides = new Set();
        state.score = 0;
        state.questionResults = [];
        state.ketQuaTheoThuTuGoc = {};
        state.studentAnswerHistory = [];
        
        // Render slides
        this._renderSlides();
        
        // Kiểm tra render thành công
        const container = document.getElementById('quiz-form') || document.getElementById('slides-container');
        if (!container || container.children.length === 0) {
          console.error('❌ [StudentApp] Render thất bại - container rỗng sau _renderSlides');
          // Không hiện error screen - hiện waiting message
          this._showWaitingMessage(null);
          return false;
        }
        
        state.slidesRendered = true;
        console.log('✅ [StudentApp] Loaded lesson from path:', lessonPath, 'Total slides:', state.totalSlides, 'Rendered:', container.children.length);
        
        // Kiểm tra có pending sync slide không
        const pendingSlide = this._pendingSyncSlide;
        if (pendingSlide && pendingSlide > 0) {
          console.log('🧭 [StudentApp] Applying pending sync slide:', pendingSlide);
          this._pendingSyncSlide = null;
          if (window.StudentNavigation) {
            StudentNavigation.goToSlide(pendingSlide, { force: true });
          }
        } else if (window.StudentNavigation) {
          // Mặc định hiện slide đầu tiên nếu không có pending
          StudentNavigation.goToSlide(1, { force: true });
        }
        
        return true;
        
      } catch (error) {
        console.error('❌ [StudentApp] Failed to load lesson from path:', lessonPath, error);
        // Không hiện error screen cho 404 - hiện waiting message
        this._showWaitingMessage(null);
        return false;
      }
    },
    
    /**
     * Hiển thị countdown overlay khi giáo viên bắt đầu bài giảng
     */
    _showCountdownOverlay(data) {
      // Xóa overlay cũ nếu có
      const existingOverlay = document.getElementById('lessonCountdownOverlay');
      if (existingOverlay) existingOverlay.remove();
      
      const countdown = data.countdown || 3;
      const lessonTitle = data.lessonTitle || 'Bài giảng';
      
      const overlay = document.createElement('div');
      overlay.id = 'lessonCountdownOverlay';
      overlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.9);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        z-index: 99999;
        color: white;
        text-align: center;
      `;
      
      overlay.innerHTML = `
        <div style="font-size: 24px; margin-bottom: 20px; opacity: 0.9;">📚 ${lessonTitle}</div>
        <div style="font-size: 18px; margin-bottom: 30px; opacity: 0.7;">Bài giảng sắp bắt đầu...</div>
        <div id="countdownNumber" style="font-size: 120px; font-weight: 900; color: #3b82f6; text-shadow: 0 0 40px rgba(59,130,246,0.5);">${countdown}</div>
      `;
      
      document.body.appendChild(overlay);
      
      // Đếm ngược
      let count = countdown;
      const countdownEl = overlay.querySelector('#countdownNumber');
      
      const interval = setInterval(() => {
        count--;
        if (count > 0) {
          countdownEl.textContent = count;
          countdownEl.style.animation = 'none';
          countdownEl.offsetHeight; // trigger reflow
          countdownEl.style.animation = 'pulse 0.5s ease-out';
        } else {
          countdownEl.textContent = '🚀';
          countdownEl.style.fontSize = '80px';
          
          // Đóng overlay sau 1 giây
          setTimeout(() => {
            overlay.style.transition = 'opacity 0.5s';
            overlay.style.opacity = '0';
            setTimeout(() => overlay.remove(), 500);
          }, 1000);
          
          clearInterval(interval);
        }
      }, 1000);
    },
    
    /**
     * Render tất cả slides
     */
    _renderSlides() {
      const state = window.StudentState;
      const container = document.getElementById('quiz-form') || document.getElementById('slides-container');
      
      console.log('🎨 [StudentApp] _renderSlides - container:', container?.id, 'state:', !!state, 'questionsRaw:', state?.questionsRaw?.length);
      
      if (!container) {
        console.error('❌ [StudentApp] _renderSlides - KHÔNG TÌM THẤY CONTAINER! Tạo emergency container...');
        // Tạo emergency container để tránh màn hình đen
        const quizContainer = document.getElementById('quiz-container');
        if (quizContainer) {
          const emergencyContainer = document.createElement('div');
          emergencyContainer.id = 'slides-container';
          emergencyContainer.className = 'slides-container';
          quizContainer.querySelector('.main-content')?.appendChild(emergencyContainer) || quizContainer.appendChild(emergencyContainer);
          return this._renderSlides(); // Retry
        }
        this._showErrorScreen('Không tìm thấy container hiển thị slide');
        return;
      }
      
      if (!state) {
        console.error('❌ [StudentApp] _renderSlides - KHÔNG CÓ STATE!');
        this._showErrorScreen('Không có dữ liệu trạng thái');
        return;
      }
      
      if (!state.questionsRaw || state.questionsRaw.length === 0) {
        console.error('❌ [StudentApp] _renderSlides - KHÔNG CÓ DỮ LIỆU BÀI GIẢNG!');
        this._showWaitingMessage(container);
        return;
      }
      
      // Clear presentation mode class khi bắt đầu render mới
      document.body.classList.remove('sli-present-info');
      
      container.innerHTML = '';
      
      // Sử dụng SlideRenderUnified nếu có
      if (window.SlideRenderUnified) {
        try {
          SlideRenderUnified.buildAllSlides(container, state.questionsRaw, {
            isStudent: true,
            onSlideCreated: (slideEl, q, slideNumber) => {
              this._postRenderSlide(slideEl, q, slideNumber);
            }
          });
          // Kiểm tra xem có render thành công không
          if (container.children.length === 0) {
            console.error('❌ [StudentApp] SlideRenderUnified không render được slide nào! Fallback...');
            this._renderSlidesFallback(container, state);
          } else {
            console.log('✅ [StudentApp] SlideRenderUnified rendered', container.children.length, 'slides');
          }
          return;
        } catch (err) {
          console.error('❌ [StudentApp] SlideRenderUnified error:', err);
          // Fallback nếu SlideRenderUnified lỗi
          this._renderSlidesFallback(container, state);
          return;
        }
      }
      
      // Fallback: render cơ bản
      const data = state.questionsRaw;
      
      // Title slide
      if (state.hasTitleSlide) {
        const titleSlide = document.createElement('div');
        titleSlide.className = 'slide title-slide';
        titleSlide.id = 'slide1';
        titleSlide.innerHTML = `
          <div class="title-content">
            <div class="title-icon">📚</div>
            <h1 class="lesson-title">${window.SharedUtils?.escapeHtml(data[0]) || data[0]}</h1>
            <p class="lesson-subtitle">Bài giảng điện tử</p>
          </div>
        `;
        container.appendChild(titleSlide);
      }
      
      // Question slides
      state.questions.forEach((q, i) => {
        const slideNumber = state.getSlideNumber(i);
        const slideEl = document.createElement('div');
        slideEl.className = 'slide question-slide';
        slideEl.id = 'slide' + slideNumber;
        slideEl.dataset.qtype = q.type || '';
        
        // Render nội dung theo loại
        slideEl.innerHTML = this._renderQuestionContent(q, slideNumber);
        
        container.appendChild(slideEl);
        this._postRenderSlide(slideEl, q, slideNumber);
      });
      
      console.log('✅ Rendered', state.totalSlides, 'slides');
    },
    
    /**
     * Fallback render khi SlideRenderUnified lỗi
     */
    _renderSlidesFallback(container, state) {
      console.log('🔄 [StudentApp] Using fallback renderer...');
      container.innerHTML = '';
      const data = state.questionsRaw;
      
      // Title slide
      if (state.hasTitleSlide && data[0]) {
        const titleSlide = document.createElement('div');
        titleSlide.className = 'slide title-slide';
        titleSlide.id = 'slide1';
        titleSlide.innerHTML = `
          <div class="title-content" style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;">
            <div class="title-icon" style="font-size:64px;">📚</div>
            <h1 class="lesson-title" style="font-size:28px;margin:20px 0;">${this._escapeHtml(String(data[0]))}</h1>
          </div>
        `;
        container.appendChild(titleSlide);
      }
      
      // Question slides
      state.questions.forEach((q, i) => {
        const slideNumber = state.getSlideNumber ? state.getSlideNumber(i) : (state.hasTitleSlide ? i + 2 : i + 1);
        const slideEl = document.createElement('div');
        slideEl.className = 'slide question-slide';
        slideEl.id = 'slide' + slideNumber;
        slideEl.dataset.qtype = q?.type || '';
        slideEl.innerHTML = this._renderQuestionContent(q, slideNumber);
        container.appendChild(slideEl);
        
        // Auto-scale QuestionCanvas nếu có
        this._autoScaleQuestionCanvas(slideEl);
      });
      
      console.log('✅ [StudentApp] Fallback rendered', container.children.length, 'slides');
    },
    
    /**
     * Auto-scale QuestionCanvas để fit container
     */
    _autoScaleQuestionCanvas(slideEl) {
      if (!slideEl) return;
      
      requestAnimationFrame(() => {
        const wrap = slideEl.querySelector('.question-canvas-wrap');
        if (!wrap) return;
        
        const container = wrap.querySelector('.question-canvas-container');
        const inner = wrap.querySelector('.question-canvas-inner');
        if (!container || !inner) return;
        
        const stageW = parseInt(container.dataset.stageW) || 960;
        const stageH = parseInt(container.dataset.stageH) || 280;
        const containerW = wrap.offsetWidth || 400;
        const scale = Math.min(1, containerW / stageW);
        
        inner.style.transform = `scale(${scale})`;
        inner.style.transformOrigin = 'top left';
        container.style.height = `${stageH * scale}px`;
      });
    },
    
    /**
     * Escape HTML
     */
    _escapeHtml(str) {
      if (window.SharedUtils?.escapeHtml) return SharedUtils.escapeHtml(str);
      return String(str).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
    },
    
    /**
     * Hiện thông báo chờ khi chưa có bài giảng
     */
    _showWaitingMessage(container) {
      if (!container) {
        container = document.getElementById('slides-container') || document.getElementById('quiz-form');
        if (!container) return;
      }
      // Đảm bảo quiz-container visible
      const qc = document.getElementById('quiz-container');
      if (qc && qc.classList.contains('hidden')) {
        const state = window.StudentState;
        if (state?.studentName) {
          qc.classList.remove('hidden');
          const lc = document.getElementById('login-container');
          if (lc) lc.classList.add('hidden');
        }
      }
      container.innerHTML = '';
    },
    
    /**
     * Hiện màn hình lỗi
     */
    _showErrorScreen(message) {
      const quizContainer = document.getElementById('quiz-container');
      if (!quizContainer) return;
      
      const existingError = document.getElementById('student-error-screen');
      if (existingError) existingError.remove();
      
      const errorDiv = document.createElement('div');
      errorDiv.id = 'student-error-screen';
      errorDiv.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:9999;';
      errorDiv.innerHTML = `
        <div style="font-size:64px;margin-bottom:20px;">⚠️</div>
        <h2 style="color:#e53e3e;margin-bottom:10px;">Có lỗi xảy ra</h2>
        <p style="color:#666;margin-bottom:20px;">${this._escapeHtml(message)}</p>
        <button onclick="location.reload()" style="padding:10px 30px;background:#3b82f6;color:#fff;border:none;border-radius:8px;font-size:16px;cursor:pointer;">Tải lại trang</button>
      `;
      quizContainer.appendChild(errorDiv);
    },
    
    /**
     * Render nội dung câu hỏi
     */
    _renderQuestionContent(q, slideNumber) {
      const type = String(q.type || '').toLowerCase();
      const escape = window.SharedUtils?.escapeHtml || ((s) => s);
      
      let html = '';
      
      // Tiêu đề câu hỏi
      if (q.question) {
        html += `<div class="question-title">${q.question}</div>`;
      }
      
      // Render từ questionDesign nếu có (QuestionCanvasEditor)
      if (q.questionDesign && q.questionDesign.elements && q.questionDesign.elements.length > 0) {
        const design = q.questionDesign;
        // Kiểm tra có nội dung thực không
        const hasRealContent = design.elements.some(el => {
          if (!el || !el.type) return false;
          if (el.id && el.id.includes('placeholder') && el.type !== 'image' && el.type !== 'video') return false;
          if (el.type === 'text' || el.type === 'richtext') {
            const content = (el.html || el.text || '').replace(/<[^>]*>/g, ' ').trim();
            if (!content || /nhập.*nội.*dung/i.test(content) || /nhập.*câu.*hỏi/i.test(content)) return false;
            return true;
          }
          if (el.type === 'image') return el.url && !el.placeholder;
          if (el.type === 'video') return (el.url && el.url.trim()) || (el.embedHtml && el.embedHtml.trim());
          if (el.type === 'math') return el.latex && el.latex.trim();
          if (el.type === 'geometry') return el.url || el.svgData || el.points;
          return false;
        });
        
        if (hasRealContent) {
          // Sử dụng QuestionCanvas nếu có
          if (window.QuestionCanvas && typeof window.QuestionCanvas.renderHtml === 'function') {
            const qcHtml = window.QuestionCanvas.renderHtml(design);
            if (qcHtml && qcHtml.trim()) {
              html += `<div class="question-canvas-wrap">${qcHtml}</div>`;
            }
          } else {
            // Fallback: render thủ công các elements
            html += this._renderQuestionDesignFallback(design, escape);
          }
        }
      }
      
      // Media
      if (q.image) {
        html += `<div class="question-media"><img src="${escape(q.image)}" alt=""></div>`;
      }
      if (q.video) {
        html += `<div class="question-media"><video src="${escape(q.video)}" controls></video></div>`;
      }
      if (q.audio) {
        html += `<div class="question-media"><audio src="${escape(q.audio)}" controls></audio></div>`;
      }
      
      // Media từ Question Content Editor (QCE)
      if (q.questionImage) {
        const images = Array.isArray(q.questionImage) ? q.questionImage : [q.questionImage];
        images.forEach(imgUrl => {
          if (imgUrl && typeof imgUrl === 'string') {
            html += `<div class="question-media"><img src="${escape(imgUrl)}" style="max-width:100%; max-height:300px; object-fit:contain;" /></div>`;
          }
        });
      }
      if (q.questionVideo) {
        if (q.questionVideo.embedHtml) {
          let embedHtml = q.questionVideo.embedHtml.replace(/width=["'][^"']*["']/gi, 'width="100%"').replace(/height=["'][^"']*["']/gi, 'height="315"');
          html += `<div class="question-media">${embedHtml}</div>`;
        } else if (typeof q.questionVideo === 'string') {
          const ytMatch = q.questionVideo.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
          if (ytMatch) {
            html += `<div class="question-media"><iframe src="https://www.youtube.com/embed/${ytMatch[1]}" style="width:100%; height:315px; border:none;" allowfullscreen></iframe></div>`;
          } else {
            html += `<div class="question-media"><video src="${escape(q.questionVideo)}" controls style="max-width:100%;"></video></div>`;
          }
        }
      }
      if (q.questionGeometry && String(q.questionGeometry).startsWith('data:image/')) {
        html += `<div class="question-media"><img src="${q.questionGeometry}" style="max-width:100%; max-height:250px; object-fit:contain;" /></div>`;
      }
      if (q.questionLatex) {
        html += `<div class="question-math math-element" data-latex="${escape(q.questionLatex)}" style="font-size:24px; text-align:center; padding:10px;">\\(${escape(q.questionLatex)}\\)</div>`;
      }
      
      // Nội dung theo loại
      switch (type) {
        case 'choice':
        case 'multiple':
          html += this._renderChoiceOptions(q, slideNumber, type === 'multiple');
          break;
          
        case 'boolean':
          html += this._renderBooleanOptions(q, slideNumber);
          break;
          
        case 'fill':
          html += this._renderFillBlanks(q, slideNumber);
          break;
          
        case 'essay':
          html += this._renderEssayEditor(q, slideNumber);
          break;
          
        case 'upload':
          html += this._renderUploadForm(q, slideNumber);
          break;
          
        case 'info':
        case 'masterinfor':
          // For SlideInfor with design, create host container that _postRenderSlide will populate
          if (q.design) {
            html += `<div id="sliStudentHost${slideNumber}" class="slide-infor-host" style="width:100%; height:100%; min-height:300px;"></div>`;
          } else {
            // Fallback if no design: render simple content
            html += `<div class="info-content">${q.content || ''}</div>`;
          }
          break;
          
        case 'content':
          html += `<div class="info-content">${q.content || ''}</div>`;
          break;
          
        default:
          html += `<div class="content">${q.content || ''}</div>`;
      }
      
      // Nút kiểm tra (cho các loại câu hỏi có chấm điểm)
      if (['choice', 'multiple', 'boolean', 'fill', 'sort', 'sapxepcau', 'ghepnoi', 'ghephinh'].includes(type)) {
        html += `<button class="check-answer-btn btn-primary" data-action="check-answer">Kiểm tra</button>`;
      }
      
      return html;
    },
    
    /**
     * Fallback render questionDesign khi không có QuestionCanvas
     */
    _renderQuestionDesignFallback(design, escape) {
      const stageW = design.stage?.width || 960;
      const stageH = design.stage?.height || 280;
      const bg = design.background?.color || 'transparent';
      
      let html = `<div class="qd-stage" style="position:relative; width:100%; max-width:${stageW}px; height:auto; min-height:${stageH}px; background:${bg}; margin:0 auto;">`;
      
      (design.elements || []).forEach(el => {
        if (!el || !el.type) return;
        // Skip placeholder
        if (el.id && el.id.includes('placeholder') && el.type !== 'image' && el.type !== 'video') return;
        
        const x = el.x || 0;
        const y = el.y || 0;
        const w = el.w || 100;
        const h = el.h || 50;
        const style = `position:absolute; left:${x}px; top:${y}px; width:${w}px; height:${h}px;`;
        
        if (el.type === 'text' || el.type === 'richtext') {
          const content = el.html || el.text || '';
          if (content.trim() && !/nhập.*nội.*dung/i.test(content)) {
            const ts = el.style || {};
            html += `<div style="${style} font-size:${ts.fontSize || 20}px; color:${ts.color || '#1e293b'};">${content}</div>`;
          }
        } else if (el.type === 'image' && el.url) {
          html += `<img src="${escape(el.url)}" style="${style} object-fit:contain;" />`;
        } else if (el.type === 'video') {
          if (el.embedHtml) {
            html += `<div style="${style} overflow:hidden;">${el.embedHtml}</div>`;
          } else if (el.url) {
            html += `<video src="${escape(el.url)}" controls style="${style} object-fit:contain;"></video>`;
          }
        } else if (el.type === 'math' && el.latex) {
          html += `<div style="${style} display:flex; align-items:center; justify-content:center;" class="math-element" data-latex="${escape(el.latex)}">\\(${el.latex}\\)</div>`;
        } else if (el.type === 'geometry' && el.url) {
          html += `<img src="${escape(el.url)}" style="${style} object-fit:contain;" />`;
        }
      });
      
      html += '</div>';
      return html;
    },
    
    _renderChoiceOptions(q, slideNumber, isMultiple) {
      const options = window.SharedUtils?.normalizeOptions(q.options) || [];
      const inputType = isMultiple ? 'checkbox' : 'radio';
      
      let html = '<div class="options-grid">';
      options.forEach((opt, i) => {
        html += `
          <label class="option-item">
            <input type="${inputType}" name="q${slideNumber}" value="${i}">
            <span class="option-text">${opt}</span>
          </label>
        `;
      });
      html += '</div>';
      return html;
    },
    
    _renderBooleanOptions(q, slideNumber) {
      return `
        <div class="boolean-options">
          <label class="option-item boolean-true">
            <input type="radio" name="q${slideNumber}" value="true">
            <span class="option-text">✓ Đúng</span>
          </label>
          <label class="option-item boolean-false">
            <input type="radio" name="q${slideNumber}" value="false">
            <span class="option-text">✗ Sai</span>
          </label>
        </div>
      `;
    },
    
    _renderFillBlanks(q, slideNumber) {
      // Đếm số chỗ trống trong câu hỏi (_____ hoặc [...])
      const blanks = (q.question?.match(/_{3,}|\[\.{3,}\]/g) || []).length || 1;
      
      let html = '<div class="fill-blanks">';
      for (let i = 0; i < blanks; i++) {
        html += `<input type="text" class="fill-input" placeholder="Điền đáp án ${blanks > 1 ? (i + 1) : ''}">`;
      }
      html += '</div>';
      return html;
    },
    
    _renderEssayEditor(q, slideNumber) {
      return `
        <div class="essay-container">
          <div style="display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap;">
            <button type="button" class="essay-insert-img" title="Chèn ảnh" style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;padding:5px 10px;cursor:pointer;font-size:13px;">🖼️ Ảnh</button>
            <button type="button" class="essay-attach-file" title="Đính kèm file" style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;padding:5px 10px;cursor:pointer;font-size:13px;">📎 File</button>
            <input type="file" class="essay-img-input" accept="image/*" style="display:none;">
            <input type="file" class="essay-file-input" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" style="display:none;">
          </div>
          <div class="essay-editor" contenteditable="true" placeholder="Nhập câu trả lời của bạn..."></div>
          <button class="essay-submit-btn btn-primary" data-action="submit-essay">Nộp bài</button>
        </div>
      `;
    },
    
    _renderUploadForm(q, slideNumber) {
      return `
        <div class="upload-container">
          <div class="upload-zone">
            <input type="file" id="upload-${slideNumber}" accept="image/*,video/*,audio/*,.pdf,.doc,.docx">
            <label for="upload-${slideNumber}" class="upload-label">
              <span class="upload-icon">📤</span>
              <span>Chọn file hoặc kéo thả vào đây</span>
            </label>
          </div>
          <div class="upload-preview"></div>
          <div class="upload-link-section">
            <span>hoặc</span>
            <input type="text" name="upload-link" placeholder="Dán link...">
          </div>
          <div class="upload-actions">
            <button class="upload-submit-btn btn-primary" data-action="submit-upload">Nộp</button>
            <button class="camera-btn btn-secondary" data-action="camera-capture">📷 Chụp ảnh</button>
          </div>
        </div>
      `;
    },
    
    /**
     * Post-render hooks cho từng slide
     */
    _postRenderSlide(slideEl, q, slideNumber) {
      if (!slideEl || !q) return;
      
      const type = String(q.type || '').toLowerCase();
      
      // Auto-scale QuestionCanvas nếu có
      this._autoScaleQuestionCanvas(slideEl);
      
      // Init Sortable cho các loại kéo thả
      if (['sort', 'sapxepcau', 'ghepnoi', 'ghephinh', 'fillkeotha'].includes(type)) {
        this._initSortable(slideEl, type);
      }
      
      // Math formulas
      if (window.MathFormulaModule) {
        try { MathFormulaModule.renderAll(slideEl); } catch (e) {}
      }
      
      // SlideInfor (info/masterinfor với design)
      if (['info', 'masterinfor'].includes(type)) {
        if (q.design) {
          const host = slideEl.querySelector(`#sliStudentHost${slideNumber}`) || slideEl.querySelector(`[id^="sliStudentHost"]`) || slideEl.querySelector('.slide-infor-host') || slideEl.querySelector(`#slideHost${slideNumber}`);
          if (host) {
            const renderSlideInfor = () => {
              if (window.SlideInforPresent?.renderIntoHost && window.SlideInfor?.renderInto) {
                try { 
                  window.SlideInforPresent.renderIntoHost(host, q.design, { mode: 'student', slideNumber }); 
                  if (host.querySelector('.sli-stage')) return true;
                } catch (e) { console.warn('SlideInforPresent error', e); }
              }
              if (window.SlideInfor?.renderInto) {
                try { 
                  let design = q.design;
                  if (typeof design === 'string') design = JSON.parse(design);
                  window.SlideInfor.renderInto(host, design, { mode: 'student', slideNumber }); 
                  if (host.querySelector('.sli-stage')) return true;
                } catch (e) { console.warn('SlideInfor render error', e); }
              }
              return false;
            };
            // Thử render ngay, retry nếu cần
            if (!renderSlideInfor()) {
              setTimeout(() => renderSlideInfor(), 200);
              setTimeout(() => renderSlideInfor(), 500);
            }
          }
        }
      }

      // KHÔNG gọi applyStudent ở đây - gọi từ _triggerPostRender khi navigate
      
      // Peergrade/Rubric
      if (['peergrade', 'rubric'].includes(type)) {
        this._initPeergrade(slideEl, q, slideNumber);
      }
      
      // Upload
      if (type === 'upload') {
        this._initUpload(slideEl, q, slideNumber);
      }
      
      // Essay
      if (type === 'essay') {
        this._initEssay(slideEl, q, slideNumber);
      }
    },
    
    /**
     * Init Peergrade slide
     */
    _initPeergrade(slideEl, q, slideNumber) {
      if (window.PeergradeModule && typeof window.PeergradeModule.mountStudent === 'function') {
        try { window.PeergradeModule.mountStudent(slideEl, q, slideNumber); } catch (e) {}
      }
    },
    
    /**
     * Init Upload slide
     */
    _initUpload(slideEl, q, slideNumber) {
      if (window.UploadUI && typeof window.UploadUI.mountStudent === 'function') {
        try { window.UploadUI.mountStudent(slideEl, q, slideNumber); } catch (e) {}
      }
    },
    
    /**
     * Init Essay slide
     */
    _initEssay(slideEl, q, slideNumber) {
      if (window.TextFormatModule && typeof window.TextFormatModule.mountStudent === 'function') {
        try { window.TextFormatModule.mountStudent(slideEl, q, slideNumber); } catch (e) {}
      }
    },
    
    /**
     * Init Sortable cho các loại kéo thả
     */
    _initSortable(slideEl, type) {
      if (typeof Sortable === 'undefined') return;
      
      const containers = slideEl.querySelectorAll('.sortable-container, .sort-list, .ghepnoi-right, .ghephinh-right');
      
      containers.forEach(container => {
        new Sortable(container, {
          animation: 150,
          ghostClass: 'sortable-ghost',
          chosenClass: 'sortable-chosen'
        });
      });
    },
    
    // ========== Submit Functions (gọi từ SlideRenderers) ==========
    submitChoice(slideNumber) { window.checkAnswer?.(slideNumber); },
    submitMultiple(slideNumber) { window.checkAnswer?.(slideNumber); },
    submitBoolean(slideNumber, value) { window.submitBoolean?.(slideNumber, value); },
    submitFill(slideNumber) { window.checkAnswer?.(slideNumber); },
    submitFillKeoTha(slideNumber) { window.checkAnswer?.(slideNumber); },
    submitSort(slideNumber) { window.checkAnswer?.(slideNumber); },
    submitSapXepCau(slideNumber) { window.checkAnswer?.(slideNumber); },
    submitGhepNoi(slideNumber) { window.checkAnswer?.(slideNumber); },
    submitGhepHinh(slideNumber) { window.checkAnswer?.(slideNumber); },
    submitQuantam(slideNumber) { window.submitQuantam?.(slideNumber); },
    submitStarVote(slideNumber) { window.submitStarVote?.(slideNumber); },
    submitEssay(slideNumber, content) {
      if (content) {
        window.StudentSubmission?.submitEssay?.({ slideNumber, content });
      } else {
        window.submitEssay?.(slideNumber);
      }
    },
    submitUpload(slideNumber) { window.submitUpload?.(slideNumber); },
    submitAnswer(slideNumber) { window.checkAnswer?.(slideNumber); },
    submitStars(slideNumber) { window.submitStarVote?.(slideNumber); },
    selectStar(slideNumber, value) { window.selectStar?.(slideNumber, value); },
    
    /**
     * Kiểm tra online status
     */
    _checkOnlineStatus() {
      const ui = window.StudentUI;
      
      window.addEventListener('online', () => {
        if (ui) {
          ui.hideOfflineBanner();
          ui.toast('Đã kết nối lại', 'success');
        }
      });
      
      window.addEventListener('offline', () => {
        if (ui) {
          ui.showOfflineBanner();
          ui.toast('Mất kết nối mạng', 'warning');
        }
      });
      
      if (!navigator.onLine && ui) {
        ui.showOfflineBanner();
      }
    }
  };
  
  /**
   * Inject CSS cho QuestionCanvas rendering
   */
  App._injectQuestionCanvasStyles = function() {
    if (document.getElementById('student-qcanvas-styles')) return;
    
    const style = document.createElement('style');
    style.id = 'student-qcanvas-styles';
    style.textContent = `
      .question-canvas-wrap {
        width: 100%;
        margin: 10px 0;
        display: flex;
        justify-content: center;
        align-items: center;
        overflow: visible;
      }
      .question-canvas-wrap .question-canvas-container {
        display: block;
        width: 100%;
        max-width: 960px;
        overflow: visible;
      }
      .question-canvas-wrap .question-canvas-inner {
        transform-origin: top left;
        background: #fff;
        box-shadow: 0 1px 4px rgba(0,0,0,0.1);
        border-radius: 6px;
        overflow: visible;
      }
      /* Fix SlideInfor output: .sli-fit và .sli-stage cần height */
      .question-canvas-wrap .question-canvas-inner .sli-fit {
        width: 100%;
        height: 100%;
        position: relative;
      }
      .question-canvas-wrap .question-canvas-inner .sli-stage {
        position: relative !important;
        left: auto !important;
        top: auto !important;
      }
      .qd-stage {
        overflow: visible;
        margin: 10px auto;
        background: #fff;
        box-shadow: 0 1px 4px rgba(0,0,0,0.1);
        border-radius: 6px;
      }
      .qd-stage img {
        max-width: 100%;
        object-fit: contain;
      }
    `;
    document.head.appendChild(style);
  };

  // Hiển thị đáp án mẫu essay trên slide học sinh
  function _showEssayModelAnswer(slideNumber, modelAnswer) {
    const slideEl = document.getElementById('slide' + slideNumber);
    if (!slideEl) return;
    let ma = slideEl.querySelector('.essay-model-answer');
    if (ma) return; // đã hiển thị rồi
    ma = document.createElement('div');
    ma.className = 'essay-model-answer';
    ma.style.cssText = 'padding:14px;margin:10px 0;border-radius:10px;background:rgba(16,185,129,0.1);border:2px solid #10b981;';
    const label = document.createElement('div');
    label.style.cssText = 'font-weight:700;color:#059669;font-size:14px;margin-bottom:8px;';
    label.textContent = '📝 Đáp án mẫu:';
    const body = document.createElement('div');
    body.style.cssText = 'color:#1e293b;font-size:14px;line-height:1.7;white-space:pre-wrap;';
    body.textContent = modelAnswer;
    ma.appendChild(label);
    ma.appendChild(body);
    slideEl.appendChild(ma);
  }

  // Hiển thị overlay thông báo điểm nổi bật
  function _showGradeOverlay(score, comment, slideNumber) {
    const old = document.getElementById('gradeOverlay');
    if (old) old.remove();
    const ov = document.createElement('div');
    ov.id = 'gradeOverlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.55);animation:grOvIn .3s ease;';
    const color = score >= 8 ? '#10b981' : score >= 5 ? '#f59e0b' : '#ef4444';
    ov.innerHTML = `
      <div style="background:#fff;border-radius:20px;padding:32px 40px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.3);max-width:360px;width:90%;animation:grCardIn .4s ease;">
        <div style="font-size:48px;margin-bottom:8px;">📝</div>
        <div style="font-size:15px;color:#64748b;margin-bottom:6px;">Giáo viên đã chấm bài</div>
        <div style="font-size:64px;font-weight:900;color:${color};line-height:1.1;">${score}</div>
        <div style="font-size:14px;color:#94a3b8;">điểm</div>
        ${comment ? `<div style="margin-top:12px;padding:10px 16px;border-radius:10px;background:#f8fafc;color:#334155;font-size:15px;line-height:1.5;">${comment.replace(/</g,'&lt;')}</div>` : ''}
        <button onclick="this.closest('#gradeOverlay').remove()" style="margin-top:20px;background:${color};color:#fff;border:none;padding:12px 36px;border-radius:12px;font-size:16px;font-weight:700;cursor:pointer;">OK</button>
      </div>
      <style>
        @keyframes grOvIn{from{opacity:0}to{opacity:1}}
        @keyframes grCardIn{from{opacity:0;transform:scale(.85) translateY(20px)}to{opacity:1;transform:scale(1) translateY(0)}}
      </style>`;
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    setTimeout(() => { if (ov.parentNode) ov.remove(); }, 15000);
  }

  // Export
  window.StudentApp = App;
  
  // Auto init khi DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => App.init());
  } else {
    App.init();
  }
  
  console.log('✅ StudentApp module loaded');
})();
