/**
 * Student Login Form Module
 * Xử lý form đăng nhập 2 bước: đăng nhập → nhập mã bài giảng
 * Hỗ trợ đăng nhập cá nhân và nhóm
 * 
 * @module StudentLoginForm
 */
(function() {
  'use strict';

  // Lưu thành viên nhóm
  let groupMembers = [];
  
  // Dữ liệu học sinh từ Excel
  let duLieuTuSheet = [];
  
  // Timer
  let timerInterval = null;
  let timerSeconds = 0;

  // Danh sách nhóm từ server
  let groupsList = [];

  const LoginForm = {
    _avatarCatalog: [],
    _avatarCatalogPromise: null,
    
    /**
     * Khởi tạo form
     */
    init() {
      this._bindEvents();
      this._loadStudentList();
      this._loadGroupsList();
      this._loadAvatarCatalog();
      this._initToggleStyle();
      this._startTimer();
      this._checkUrlCodeParam();
    },
    
    /**
     * Kiểm tra và xử lý mã bài giảng từ URL params
     * URL dạng: /student?code=409922
     */
    _checkUrlCodeParam() {
      try {
        const params = new URLSearchParams(window.location.search);
        const codeFromUrl = params.get('code');
        if (codeFromUrl) {
          const codeInput = document.getElementById('lessonCodeInput');
          if (codeInput) {
            codeInput.value = codeFromUrl.toUpperCase();
          }
          // Tự động join nếu đã đăng nhập
          const state = window.StudentState;
          if (state?.studentName) {
            // Đã đăng nhập - tự động join sau khi trang load xong
            setTimeout(() => this.handleJoinLesson(), 500);
          }
          // Xóa param khỏi URL để không lặp lại
          if (window.history.replaceState) {
            const url = new URL(window.location.href);
            url.searchParams.delete('code');
            window.history.replaceState({}, document.title, url.pathname);
          }
        }
      } catch (e) {
        console.error('Error checking URL code param:', e);
      }
    },

    /**
     * Bắt đầu timer
     */
    _startTimer() {
      if (timerInterval) return;
      
      timerInterval = setInterval(() => {
        timerSeconds++;
        const h = String(Math.floor(timerSeconds / 3600)).padStart(2, '0');
        const m = String(Math.floor((timerSeconds % 3600) / 60)).padStart(2, '0');
        const s = String(timerSeconds % 60).padStart(2, '0');
        const timeEl = document.getElementById('info-time');
        if (timeEl) timeEl.textContent = `${h}:${m}:${s}`;
      }, 1000);
    },

    /**
     * Toggle hiển thị Cá nhân / Nhóm
     */
    toggleJoinType() {
      const joinType = document.querySelector('input[name="joinType"]:checked')?.value;
      const individualSection = document.getElementById('individualSection');
      const groupSection = document.getElementById('groupSection');
      const individualLabel = document.getElementById('individualLabel');
      const groupLabel = document.getElementById('groupLabel');

      if (joinType === 'individual') {
        if (individualSection) individualSection.style.display = 'block';
        if (groupSection) groupSection.style.display = 'none';
        if (individualLabel) individualLabel.classList.add('active');
        if (groupLabel) groupLabel.classList.remove('active');
      } else {
        if (individualSection) individualSection.style.display = 'none';
        if (groupSection) groupSection.style.display = 'block';
        if (individualLabel) individualLabel.classList.remove('active');
        if (groupLabel) groupLabel.classList.add('active');
      }
    },

    /**
     * Khởi tạo style toggle ban đầu
     */
    _initToggleStyle() {
      this.toggleJoinType();
    },

    /**
     * Cập nhật danh sách tên theo lớp (cá nhân)
     */
    capNhatTen() {
      const lop = document.getElementById('lop')?.value;
      const nameSelect = document.getElementById('nameSelect');
      if (!nameSelect) return;

      nameSelect.innerHTML = '<option value="">-- Chọn học sinh --</option>';
      if (!lop) {
        nameSelect.innerHTML = '<option>-- Vui lòng chọn lớp trước --</option>';
        return;
      }

      const hocSinhCuaLop = duLieuTuSheet.filter(hs => hs.lop === lop);
      hocSinhCuaLop.forEach(hs => {
        const option = document.createElement('option');
        option.value = hs.ten;
        option.textContent = hs.ten;
        nameSelect.appendChild(option);
      });
    },

    /**
     * Cập nhật danh sách tên theo lớp (nhóm)
     */
    capNhatTenNhom() {
      const lop = document.getElementById('groupLopSelect')?.value;
      const nameSelect = document.getElementById('groupNameSelect');
      if (!nameSelect) return;

      nameSelect.innerHTML = '<option value="">-- Chọn học sinh --</option>';
      if (!lop) return;

      const hocSinhCuaLop = duLieuTuSheet.filter(hs => hs.lop === lop);
      hocSinhCuaLop.forEach(hs => {
        const option = document.createElement('option');
        option.value = hs.ten;
        option.textContent = hs.ten;
        nameSelect.appendChild(option);
      });
    },

    /**
     * Thêm thành viên nhóm
     */
    async addGroupMember() {
      const lop = document.getElementById('groupLopSelect')?.value;
      const ten = document.getElementById('groupNameSelect')?.value?.trim();
      const pwd = document.getElementById('groupPasswordInput')?.value?.trim();

      if (!lop || !ten) {
        return alert('Vui lòng chọn đầy đủ lớp và tên học sinh!');
      }

      if (!pwd) {
        return alert('Vui lòng nhập mật khẩu!');
      }

      // Kiểm tra trùng
      if (groupMembers.some(m => m.lop === lop && m.ten === ten)) {
        return alert('Học sinh này đã được thêm rồi!');
      }

      // Validate mật khẩu qua API
      try {
        const res = await fetch('/api/validate-student-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: ten, class: lop, password: pwd })
        });
        
        const result = await res.json();
        
        if (!result.valid) {
          document.getElementById('groupPasswordInput').value = '';
          return alert(result.error || 'Mật khẩu sai – vui lòng thử lại.');
        }
      } catch (error) {
        return alert('Lỗi kiểm tra mật khẩu. Vui lòng thử lại.');
      }

      // Thêm vào danh sách
      groupMembers.push({ lop, ten });

      // Reset form
      document.getElementById('groupLopSelect').value = '';
      document.getElementById('groupNameSelect').innerHTML = '<option>-- Vui lòng chọn lớp trước --</option>';
      document.getElementById('groupPasswordInput').value = '';

      // Cập nhật hiển thị
      this._updateGroupMembersList();
      console.log('✅ Đã thêm thành viên:', { lop, ten });
    },

    /**
     * Xóa thành viên nhóm
     */
    removeGroupMember(index) {
      groupMembers.splice(index, 1);
      this._updateGroupMembersList();
    },

    /**
     * Cập nhật hiển thị danh sách thành viên
     */
    _updateGroupMembersList() {
      const container = document.getElementById('membersContainer');
      const count = document.getElementById('memberCount');
      if (!container) return;

      if (count) count.textContent = groupMembers.length;

      if (groupMembers.length === 0) {
        container.innerHTML = '<div class="empty-members">Chưa có thành viên nào</div>';
      } else {
        container.innerHTML = groupMembers.map((m, idx) => `
          <div class="member-item">
            <div class="member-info">
              <span class="member-num">${idx + 1}</span>
              <div>
                <div class="member-name">${this._escapeHtml(m.ten)}</div>
                <div class="member-class">Lớp ${this._escapeHtml(m.lop)}</div>
              </div>
            </div>
            <button type="button" class="btn-remove-member" data-index="${idx}">✕ Xóa</button>
          </div>
        `).join('');

        // Bind remove buttons
        container.querySelectorAll('.btn-remove-member').forEach(btn => {
          btn.addEventListener('click', () => {
            this.removeGroupMember(parseInt(btn.dataset.index, 10));
          });
        });
      }
    },

    /**
     * Xử lý nút Bắt đầu
     */
    async handleStart() {
      const joinType = document.querySelector('input[name="joinType"]:checked')?.value;
      
      let displayName, clas, membersList = [];

      if (joinType === 'individual') {
        // Đăng nhập cá nhân
        const name = document.getElementById('nameSelect')?.value?.trim();
        clas = document.getElementById('lop')?.value;
        const pwdInput = document.getElementById('passwordInput')?.value?.trim();

        if (!clas || !name) {
          return alert('Vui lòng chọn đầy đủ lớp và tên!');
        }

        if (duLieuTuSheet.length === 0) {
          return alert('Dữ liệu học sinh chưa được tải. Vui lòng đợi hoặc tải lại trang.');
        }

        // Tìm bản ghi
        const record = duLieuTuSheet.find(hs => hs.lop === clas && hs.ten === name);
        if (!record) {
          return alert('Không tìm thấy thông tin học sinh. Vui lòng kiểm tra lại lớp và tên.');
        }

        // Kiểm tra mật khẩu
        if (record.pwd !== undefined && record.pwd !== null && record.pwd !== '') {
          const recordPwd = String(record.pwd).trim();
          const inputPwd = String(pwdInput || '').trim();
          console.log(`🔐 [DEBUG] Client password check: record.pwd="${record.pwd}" (type=${typeof record.pwd}) recordPwd="${recordPwd}" inputPwd="${inputPwd}" match=${recordPwd === inputPwd}`);
          if (recordPwd !== inputPwd) {
            document.getElementById('passwordInput').value = '';
            return alert('Mật khẩu sai – vui lòng thử lại.');
          }
        }

        displayName = name;

      } else {
        // Đăng nhập nhóm
        const groupSelect = document.getElementById('groupNameSelect2');
        const groupName = groupSelect?.value;
        
        if (!groupName) {
          return alert('Vui lòng chọn tên nhóm!');
        }

        if (groupMembers.length === 0) {
          return alert('Vui lòng thêm ít nhất 1 thành viên vào nhóm!');
        }

        displayName = groupName;
        clas = 'Nhóm';
        // Convert sang format string "Tên (Lớp)" như file gốc
        membersList = groupMembers.map(m => `${m.ten} (${m.lop})`);
      }

      // Lưu thông tin vào state
      const state = window.StudentState;
      if (state) {
        state.studentName = displayName;
        state.studentClass = clas;
        state.isGroupMode = joinType === 'group';
        state.groupMembers = membersList;
        state.isNewFromHome = true;  // Ẩn thông báo trong lần vào đầu tiên
        state.saveSession();
      }

      try {
        sessionStorage.setItem('studentSuppressInitialLessonNone', '1');
      } catch (_) {}

      await this._ensureAvatarSelected();

      // Gọi login và chuyển sang quiz
      try {
        // Lấy password đã nhập (nếu có)
        const password = document.getElementById('passwordInput')?.value?.trim() || '';
        
        console.log('🎯 [LoginForm] Calling login()...');
        await window.StudentLogin?.login({
          name: displayName,
          className: clas,
          password: password,
          groupMembers: membersList,
          roomCode: ''
        });
        
        console.log('🎯 [LoginForm] login() resolved, calling _showQuiz()');
        // Chuyển sang quiz container
        this._showQuiz();
      } catch (error) {
        console.error('❌ [LoginForm] login() rejected:', error);
        if (window.StudentUI) {
          StudentUI.toast(error.message || 'Lỗi đăng nhập. Vui lòng thử lại.', 'error');
        } else {
          console.warn('Login error:', error.message || error);
        }
      }
    },

    /**
     * Hiển thị quiz container sau khi login
     */
    _showQuiz() {
      if (window.__studentLoginRedirectUrl) {
        try { sessionStorage.setItem('studentEntryFromHome', '1'); } catch (_) {}
        window.location.href = window.__studentLoginRedirectUrl;
        return;
      }

      console.log('🎯 [LoginForm] _showQuiz() called');
      const loginContainer = document.getElementById('login-container');
      const quizContainer = document.getElementById('quiz-container');
      const profilePanel = document.getElementById('studentProfilePanel');
      
      console.log('🎯 [LoginForm] loginContainer:', loginContainer, 'quizContainer:', quizContainer);
      
      if (loginContainer) loginContainer.classList.add('hidden');
      if (quizContainer) quizContainer.classList.remove('hidden');
      if (profilePanel) profilePanel.classList.remove('hidden');
      
      console.log('🎯 [LoginForm] quiz-container hidden?', quizContainer?.classList.contains('hidden'));
      this._refreshAvatarPanel();
      this._renderAvatarPicker();
      
      // Cập nhật info bar
      if (window.StudentUI?.updateInfoBar) {
        window.StudentUI.updateInfoBar();
      }
      
      // Hiển thị màn hình chờ nếu chưa có bài giảng
      if (window.StudentApp?._showWaitingScreenIfNeeded) {
        window.StudentApp._showWaitingScreenIfNeeded();
      }

      if (this._shouldAutoJoinPrefilledCode()) {
        setTimeout(() => this.handleJoinLesson(), 250);
      }
      
      // Trigger resize để slides re-scale (vì container vừa được unhide)
      setTimeout(() => {
        console.log('🎯 [LoginForm] Triggering resize event');
        window.dispatchEvent(new Event('resize'));
      }, 100);
    },

    _shouldAutoJoinPrefilledCode() {
      const state = window.StudentState;
      const codeInput = document.getElementById('lessonCodeInput');
      const hasPrefilledCode = !!String(codeInput?.value || '').trim();
      const isTouchMobileOrTablet = (() => {
        try {
          return !!(
            window.matchMedia?.('(pointer: coarse)').matches ||
            window.matchMedia?.('(max-width: 1024px)').matches ||
            navigator.maxTouchPoints > 0
          );
        } catch (_) {
          return false;
        }
      })();

      return !!(hasPrefilledCode && !state?.hasJoinedLesson && isTouchMobileOrTablet);
    },

    /**
     * Đăng xuất - quay lại form login
     */
    logout() {
      const loginContainer = document.getElementById('login-container');
      const quizContainer = document.getElementById('quiz-container');
      const profilePanel = document.getElementById('studentProfilePanel');

      if (loginContainer) loginContainer.classList.remove('hidden');
      if (quizContainer) quizContainer.classList.add('hidden');
      if (profilePanel) profilePanel.classList.add('hidden');

      // Thông báo server
      if (window.StudentSocket?.logout) {
        StudentSocket.logout();
      }

      // Clear state
      const state = window.StudentState;
      if (state) {
        state.studentName = '';
        state.studentClass = '';
        state.groupMembers = [];
        state.hasJoinedLesson = false;
        state.joinedLessonPath = null;
        state.currentRoomCode = null;
        state.clearSession();
      }

      try {
        if (sessionStorage.getItem('studentEntryFromHome') === '1') {
          sessionStorage.removeItem('studentEntryFromHome');
          window.location.href = '/';
          return;
        }
      } catch (_) {}

      this._refreshAvatarPanel();
    },

    /**
     * Load danh sách học sinh
     */
    async _loadStudentList() {
      try {
        const res = await fetch('/api/students-from-excel');
        if (!res.ok) throw new Error('Không thể tải danh sách');
        
        const data = await res.json();
        duLieuTuSheet = (data.students || []).map(s => ({
          lop: s.class || s.lop,
          ten: s.name || s.ten,
          pwd: s.password || s.pwd || ''
        }));

        // Populate dropdown lớp
        const classes = [...new Set(duLieuTuSheet.map(s => s.lop))].sort();
        this._populateClassSelect('lop', classes);
        this._populateClassSelect('groupLopSelect', classes);

        console.log('✅ Đã tải', duLieuTuSheet.length, 'học sinh');
      } catch (error) {
        console.error('❌ Lỗi tải danh sách học sinh:', error);
      }
    },

    /**
     * Tải danh sách nhóm từ server
     */
    async _loadGroupsList() {
      try {
        const res = await fetch('/data/groups.json');
        if (!res.ok) throw new Error('Không thể tải danh sách nhóm');
        
        const data = await res.json();
        groupsList = data.groups || [];

        // Populate dropdown nhóm
        const select = document.getElementById('groupNameSelect2');
        if (select) {
          select.innerHTML = '<option value="">-- Chọn tên nhóm --</option>';
          groupsList.forEach(g => {
            const opt = document.createElement('option');
            opt.value = g.name;
            opt.textContent = g.name;
            opt.title = g.motto || '';
            select.appendChild(opt);
          });
        }

        console.log('✅ Đã tải', groupsList.length, 'nhóm');
      } catch (error) {
        console.error('❌ Lỗi tải danh sách nhóm:', error);
      }
    },

    /**
     * Populate dropdown lớp
     */
    _populateClassSelect(selectId, classes) {
      const select = document.getElementById(selectId);
      if (!select) return;

      const firstOption = select.options[0];
      select.innerHTML = '';
      select.appendChild(firstOption);

      classes.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        select.appendChild(opt);
      });
    },

    /**
     * Bind các events
     */
    _bindEvents() {
      // Toggle cá nhân / nhóm
      document.querySelectorAll('input[name="joinType"]').forEach(radio => {
        radio.addEventListener('change', () => this.toggleJoinType());
      });

      // Labels click
      document.getElementById('individualLabel')?.addEventListener('click', () => {
        document.querySelector('input[name="joinType"][value="individual"]').checked = true;
        this.toggleJoinType();
      });
      document.getElementById('groupLabel')?.addEventListener('click', () => {
        document.querySelector('input[name="joinType"][value="group"]').checked = true;
        this.toggleJoinType();
      });

      // Cập nhật tên theo lớp
      document.getElementById('lop')?.addEventListener('change', () => this.capNhatTen());
      document.getElementById('groupLopSelect')?.addEventListener('change', () => this.capNhatTenNhom());

      // Thêm thành viên nhóm
      document.getElementById('addMemberBtn')?.addEventListener('click', () => this.addGroupMember());

      // Nút Bắt đầu
      document.getElementById('startBtn')?.addEventListener('click', () => this.handleStart());
      document.getElementById('randomAvatarBtn')?.addEventListener('click', () => this.randomizeAvatar());

      // Logout từ sidebar
      document.querySelector('[data-action="logout"]')?.addEventListener('click', () => this.logout());
      
      // === THANH HEADER: Nhập mã bài giảng ===
      // Nút Tham Gia bài giảng
      document.getElementById('joinLessonBtn')?.addEventListener('click', () => this.handleJoinLesson());
      
      // Nút Quét QR
      document.getElementById('scanQrBtn')?.addEventListener('click', () => this.handleScanQR());
      document.getElementById('scanQrIconBtn')?.addEventListener('click', () => this.handleScanQR());
      
      // Nút Logout (đăng nhập tên khác)
      document.getElementById('logoutBtn')?.addEventListener('click', () => this.logout());
      
      // Nút Đổi bài giảng
      document.getElementById('switchLessonBtn')?.addEventListener('click', () => this.handleSwitchLesson());
      
      // Nút Chọn từ danh sách (trong header và login form)
      document.getElementById('pickFromListBtn')?.addEventListener('click', () => this.openRosterPicker());
      document.getElementById('pickFromListBtnLogin')?.addEventListener('click', () => this.openRosterPicker());
      
      // Popup chọn danh sách
      document.getElementById('closeRosterPickerBtn')?.addEventListener('click', () => this.closeRosterPicker());
      document.getElementById('rosterPickerOverlay')?.addEventListener('click', () => this.closeRosterPicker());
      document.getElementById('loadRosterBtn')?.addEventListener('click', () => this.loadRosterFromExcel());
      document.getElementById('rosterClassSelect')?.addEventListener('change', () => this.renderRosterList());
      document.getElementById('enableGroupMode')?.addEventListener('change', (e) => {
        document.getElementById('groupConfigSection')?.classList.toggle('hidden', !e.target.checked);
      });
      document.getElementById('confirmRosterPickBtn')?.addEventListener('click', () => this.confirmRosterPick());
      
      // Enter trong ô mã bài giảng
      document.getElementById('lessonCodeInput')?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.handleJoinLesson();
        }
      });

      // === PANEL MÃ BÀI GIẢNG (spp) ===
      const sppInput = document.getElementById('sppCodeInput');
      const headerInput = document.getElementById('lessonCodeInput');
      // Sync sppCodeInput ↔ lessonCodeInput
      sppInput?.addEventListener('input', () => { if (headerInput) headerInput.value = sppInput.value; });
      sppInput?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); this.handleJoinLesson(); }
      });
      document.getElementById('sppJoinBtn')?.addEventListener('click', () => {
        if (sppInput && headerInput) headerInput.value = sppInput.value;
        this.handleJoinLesson();
      });
      document.getElementById('sppScanQrBtn')?.addEventListener('click', () => this.handleScanQR());
      document.getElementById('sppSwitchBtn')?.addEventListener('click', () => this.handleSwitchLesson());
      
      // Cập nhật UI theo trạng thái ban đầu
      this._updateJoinModeUI();
    },

    /**
     * Xử lý tham gia bài giảng
     */
    async handleJoinLesson() {
      const codeInput = document.getElementById('lessonCodeInput');
      const roomCode = (codeInput?.value || '').trim().toUpperCase();
      
      if (!roomCode) {
        if (window.StudentUI) StudentUI.toast('Vui lòng nhập mã bài giảng!', 'warning');
        return;
      }

      const state = window.StudentState;

      try {
        // Gọi API xác nhận mã bài giảng
        const res = await fetch('/api/verify-lesson-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: roomCode })
        });
        
        const result = await res.json();
        
        if (!result.success) {
          console.log('❌ Mã bài giảng không đúng:', result.message);
          if (window.StudentUI) {
            StudentUI.toast(result.message || 'Mã bài giảng không đúng!', 'error');
          } else {
            console.warn('Mã bài giảng không đúng:', result.message);
          }
          return;
        }
        
        // Mã đúng → cập nhật state và thông báo server
        if (state) {
          state.currentRoomCode = roomCode;
          state.hasJoinedLesson = true;
          state.joinedLessonPath = result.lessonPath;
          state.saveSession();
        }
        
        // Gọi joinLesson với mã phòng để server gửi bài giảng
        if (window.StudentSocket) {
          StudentSocket.joinLesson({
            roomCode: roomCode,
            lessonPath: result.lessonPath
          });
        }
        
        // Cập nhật UI
        this._updateJoinModeUI();
        
      } catch (error) {
        console.error('❌ Lỗi tham gia bài giảng:', error);
        let errorMsg = error.message || 'Lỗi tham gia bài giảng';
        if (error instanceof TypeError && error.message.includes('fetch')) {
          errorMsg = 'Không kết nối được đến máy chủ. Kiểm tra lại mạng WiFi/LAN.';
        }
        if (window.StudentUI) {
          StudentUI.toast(errorMsg, 'error');
        } else {
          console.warn('Lỗi tham gia bài giảng:', errorMsg);
        }
      }
    },

    /**
     * Quét mã QR
     */
    async handleScanQR() {
      try {
        if (!window.StudentLogin?.scanQRCode) {
          return alert('QR Scanner chưa sẵn sàng');
        }

        const qrData = await window.StudentLogin.scanQRCode();
        if (qrData) {
          let roomCode = qrData;
          if (qrData.includes('room=')) {
            const match = qrData.match(/room=([A-Za-z0-9]+)/i);
            if (match) roomCode = match[1];
          }
          // Xử lý URL có dạng ?code=XXXXXX
          if (qrData.includes('code=')) {
            const match = qrData.match(/code=([A-Za-z0-9]+)/i);
            if (match) roomCode = match[1];
          }

          const codeInput = document.getElementById('lessonCodeInput');
          if (codeInput) codeInput.value = roomCode.toUpperCase();
          const sppInput = document.getElementById('sppCodeInput');
          if (sppInput) sppInput.value = roomCode.toUpperCase();
          // Tự động join sau khi quét QR
          setTimeout(() => this.handleJoinLesson(), 200);
        }
      } catch (error) {
        if (error.message !== 'Đã hủy') {
          alert(error.message || 'Lỗi quét QR');
        }
      }
    },

    /**
     * Đổi bài giảng - thoát bài hiện tại để vào bài mới
     */
    async handleSwitchLesson() {
      const state = window.StudentState;
      
      if (!confirm('Bạn có chắc muốn thoát bài giảng hiện tại để vào bài khác?')) {
        return;
      }
      
      // Thông báo server thoát bài giảng
      if (window.StudentSocket?.socket) {
        StudentSocket.socket.emit('leaveLesson');
      }
      
      // Reset state
      if (state) {
        state.hasJoinedLesson = false;
        state.joinedLessonPath = null;
        state.currentRoomCode = null;
        state.saveSession();
      }
      
      // Cập nhật UI
      this._updateJoinModeUI();
      
      if (window.StudentUI) {
        StudentUI.toast('Đã thoát bài giảng. Nhập mã để vào bài mới.', 'info');
      }
    },

    /**
     * Cập nhật UI hiển thị chế độ join (đã tham gia / chưa tham gia)
     */
    _updateJoinModeUI() {
      const state = window.StudentState;
      const hasJoined = state?.hasJoinedLesson === true;
      
      const notJoinedEl = document.getElementById('joinModeNotJoined');
      const joinedEl = document.getElementById('joinModeJoined');
      
      if (hasJoined) {
        notJoinedEl?.classList.add('hidden');
        joinedEl?.classList.remove('hidden');
      } else {
        notJoinedEl?.classList.remove('hidden');
        joinedEl?.classList.add('hidden');
      }

      // Cập nhật spp join row
      const sppJoinInner = document.getElementById('sppJoinInner');
      const sppJoinedRow = document.getElementById('sppJoinedRow');
      const sppJoinedCode = document.getElementById('sppJoinedCode');
      const sppCodeInput = document.getElementById('sppCodeInput');
      const headerInput = document.getElementById('lessonCodeInput');
      if (hasJoined) {
        sppJoinInner?.classList.add('hidden');
        sppJoinedRow?.classList.remove('hidden');
        if (sppJoinedCode) sppJoinedCode.textContent = state?.currentRoomCode || '';
      } else {
        sppJoinInner?.classList.remove('hidden');
        sppJoinedRow?.classList.add('hidden');
        // Sync header input → spp input khi chưa join
        if (sppCodeInput && headerInput && !sppCodeInput.value) {
          sppCodeInput.value = headerInput.value;
        }
      }

      // Cập nhật panel thông tin bên phải
      this._updateSppInfoPanel();
    },

    _updateSppInfoPanel() {
      const panel = document.getElementById('sppInfoPanel');
      if (!panel) return;
      const state = window.StudentState;
      // Nếu đang hiện waiting screen (activeLessonsList) → không ghi đè
      if (document.getElementById('activeLessonsList')) return;
      if (!state?.hasJoinedLesson) {
        panel.innerHTML = '<div class="spp-info-empty">Chưa tham gia bài giảng nào.<br>Nhập mã bài giảng bên trên để bắt đầu.</div>';
        return;
      }
      const code = state.currentRoomCode || '';
      const lessonPath = state.joinedLessonPath || '';
      const lessonName = lessonPath ? lessonPath.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '') : '';
      const isGroup = state.isGroupMode;
      const members = state.groupMembers || [];
      const cls = state.studentClass || '';

      let html = '';

      html += `<div class="spp-info-section">
        <h4>📋 Bài giảng</h4>
        <div class="spp-info-item"><span class="spp-info-item-label">Mã phòng</span><span class="spp-info-item-value">${code}</span></div>
        ${lessonName ? `<div class="spp-info-item"><span class="spp-info-item-label">Tên bài</span><span class="spp-info-item-value">${lessonName}</span></div>` : ''}
        ${cls ? `<div class="spp-info-item"><span class="spp-info-item-label">Lớp</span><span class="spp-info-item-value">${cls}</span></div>` : ''}
      </div>`;

      if (isGroup && members.length > 0) {
        const memberItems = members.map(m => {
          const name = typeof m === 'string' ? m : (m.ten || m.name || '');
          return `<li>${name}</li>`;
        }).join('');
        html += `<div class="spp-info-section">
          <h4>👥 Nhóm (${members.length} thành viên)</h4>
          <ul class="spp-member-list">${memberItems}</ul>
        </div>`;
      }

      panel.innerHTML = html;
    },

    async _loadAvatarCatalog(forceReload = false) {
      if (this._avatarCatalogPromise && !forceReload) {
        return this._avatarCatalogPromise;
      }

      this._avatarCatalogPromise = (async () => {
        try {
          const res = await fetch('/api/student-avatars');
          const data = await res.json();
          this._avatarCatalog = Array.isArray(data?.avatars) ? data.avatars : [];
        } catch (error) {
          console.warn('Không tải được bộ ảnh AI:', error);
          this._avatarCatalog = [];
        }

        this._syncAvatarStateWithCatalog();
        this._renderAvatarPicker();
        this._refreshAvatarPanel();
        if (window.StudentUI?.updateInfoBar) {
          window.StudentUI.updateInfoBar();
        }
        return this._avatarCatalog;
      })();

      return this._avatarCatalogPromise;
    },

    _syncAvatarStateWithCatalog() {
      const state = window.StudentState;
      if (!state) return;

      const selected = this._avatarCatalog.find(item => item.fileName === state.studentAvatarFileName);
      state.studentAvatarUrl = selected?.url || '';
      if (!selected && this._avatarCatalog.length === 0) {
        state.studentAvatarFileName = '';
      }
    },

    _pickRandomAvatar(excludeCurrent = false) {
      const state = window.StudentState;
      let pool = this._avatarCatalog;

      if (excludeCurrent && state?.studentAvatarFileName && this._avatarCatalog.length > 1) {
        pool = this._avatarCatalog.filter(item => item.fileName !== state.studentAvatarFileName);
      }

      if (!pool.length) return null;
      return pool[Math.floor(Math.random() * pool.length)] || null;
    },

    _applyAvatarSelection(avatar, options = {}) {
      const state = window.StudentState;
      if (!state) return;

      state.studentAvatarFileName = avatar?.fileName || '';
      state.studentAvatarUrl = avatar?.url || '';

      this._renderAvatarPicker();
      this._refreshAvatarPanel();

      if (window.StudentUI?.updateInfoBar) {
        window.StudentUI.updateInfoBar();
      }

      if (state.studentName && window.StudentSocket?.updateAvatar) {
        window.StudentSocket.updateAvatar(state.studentAvatarFileName);
      }

      if (!options.silent && window.StudentUI) {
        const message = options.autoRandom
          ? 'Đã chọn ngẫu nhiên ảnh đại diện'
          : 'Đã cập nhật ảnh đại diện';
        window.StudentUI.toast(message, 'success', 1600);
      }
    },

    async _ensureAvatarSelected(options = {}) {
      await this._loadAvatarCatalog();

      const state = window.StudentState;
      if (!state) return null;

      const existing = this._avatarCatalog.find(item => item.fileName === state.studentAvatarFileName);
      if (existing && !options.forceRandom) {
        state.studentAvatarUrl = existing.url;
        this._refreshAvatarPanel();
        return existing;
      }

      const randomAvatar = this._pickRandomAvatar(!!options.forceRandom);
      if (!randomAvatar) {
        state.studentAvatarFileName = '';
        state.studentAvatarUrl = '';
        this._refreshAvatarPanel();
        return null;
      }

      this._applyAvatarSelection(randomAvatar, {
        silent: true,
        autoRandom: true
      });
      return randomAvatar;
    },

    async randomizeAvatar() {
      await this._loadAvatarCatalog();

      const avatar = this._pickRandomAvatar(true);
      if (!avatar) {
        this._refreshAvatarPanel();
        return;
      }

      this._applyAvatarSelection(avatar, { autoRandom: true });
    },

    _renderAvatarPicker() {
      const host = document.getElementById('avatarPickerGrid');
      if (!host) return;

      const state = window.StudentState;
      if (!this._avatarCatalog.length) {
        host.innerHTML = '<div class="avatar-empty">Chưa tải được bộ ảnh đại diện. Hệ thống sẽ dùng avatar chữ cái.</div>';
        return;
      }

      host.innerHTML = this._avatarCatalog.map((avatar) => {
        const active = avatar.fileName === state?.studentAvatarFileName;
        return `
          <button type="button" class="avatar-option${active ? ' active' : ''}" data-avatar-file="${this._escapeHtml(avatar.fileName)}">
            <img src="${this._escapeHtml(avatar.url)}" alt="${this._escapeHtml(avatar.label)}">
            <span class="avatar-label" title="${this._escapeHtml(avatar.label)}">${this._escapeHtml(avatar.label)}</span>
          </button>
        `;
      }).join('');

      host.querySelectorAll('[data-avatar-file]').forEach((button) => {
        button.addEventListener('click', () => {
          const fileName = button.getAttribute('data-avatar-file') || '';
          const avatar = this._avatarCatalog.find(item => item.fileName === fileName);
          if (avatar) {
            this._applyAvatarSelection(avatar);
          }
        });
      });
    },

    _refreshAvatarPanel() {
      const state = window.StudentState;
      const panel = document.getElementById('studentProfilePanel');
      const statusEl = document.getElementById('avatarPickerStatus');
      const randomBtn = document.getElementById('randomAvatarBtn');

      if (panel) {
        panel.classList.toggle('hidden', !state?.studentName);
      }

      if (randomBtn) {
        randomBtn.disabled = this._avatarCatalog.length === 0;
        randomBtn.style.opacity = this._avatarCatalog.length === 0 ? '0.6' : '1';
      }

      if (!statusEl) return;

      if (!this._avatarCatalog.length) {
        statusEl.textContent = 'Chưa nạp được bộ ảnh đại diện. Bạn vẫn có thể vào bài với avatar chữ cái.';
        return;
      }

      statusEl.textContent = state?.studentAvatarFileName
        ? 'Ảnh đang chọn sẽ hiển thị ngay ở giáo viên và trên màn hình của bạn.'
        : 'Chưa chọn ảnh. Hệ thống sẽ tự lấy ngẫu nhiên sau khi đăng nhập.';
    },

    // ===== ROSTER PICKER (Chọn từ danh sách Excel) =====
    _rosterExcelRows: [],
    _onlineStudents: [],
    
    openRosterPicker() {
      document.getElementById('rosterPickerOverlay')?.classList.remove('hidden');
      document.getElementById('rosterPickerPopup')?.classList.remove('hidden');
      // Load danh sách nếu chưa có
      if (this._rosterExcelRows.length === 0) {
        this.loadRosterFromExcel();
      }
      // Load học sinh đang online
      this._fetchOnlineStudents();
    },
    
    closeRosterPicker() {
      document.getElementById('rosterPickerOverlay')?.classList.add('hidden');
      document.getElementById('rosterPickerPopup')?.classList.add('hidden');
    },
    
    async loadRosterFromExcel() {
      const status = document.getElementById('rosterPickerStatus');
      if (status) status.textContent = 'Đang tải danh sách...';
      
      try {
        const res = await fetch('/api/students-from-excel');
        const data = await res.json();
        const rows = Array.isArray(data?.students) ? data.students : (Array.isArray(data) ? data : []);
        this._rosterExcelRows = rows;
        
        // Populate class select
        const classSelect = document.getElementById('rosterClassSelect');
        if (classSelect) {
          const classes = Array.from(new Set(rows.map(r => String(r.lop || '').trim()).filter(Boolean)))
            .sort((a, b) => String(a).localeCompare(String(b), 'vi'));
          classSelect.innerHTML = '<option value="">-- Chọn lớp --</option>' +
            classes.map(c => `<option value="${this._escapeHtml(c)}">${this._escapeHtml(c)}</option>`).join('');
        }
        
        if (status) status.textContent = `Đã tải: ${rows.length} học sinh.`;
        this.renderRosterList();
      } catch (e) {
        console.warn('Lỗi tải danh sách:', e);
        if (status) status.textContent = 'Không tải được danh sách.';
      }
    },
    
    async _fetchOnlineStudents() {
      try {
        const res = await fetch('/api/online-students');
        const data = await res.json();
        this._onlineStudents = Array.isArray(data?.students) ? data.students : [];
      } catch (e) {
        this._onlineStudents = [];
      }
      this.renderRosterList();
    },
    
    renderRosterList() {
      const host = document.getElementById('rosterStudentList');
      if (!host) return;
      
      const className = document.getElementById('rosterClassSelect')?.value || '';
      if (!className) {
        host.innerHTML = '<div class="empty-msg">Chọn lớp để xem danh sách</div>';
        return;
      }
      
      const rows = this._rosterExcelRows.filter(r => String(r.lop || '').trim() === className);
      if (!rows.length) {
        host.innerHTML = '<div class="empty-msg">Không có học sinh trong lớp này</div>';
        return;
      }
      
      // Danh sách tên đã đăng nhập (so sánh lowercase)
      const onlineNames = new Set(this._onlineStudents.map(s => String(s.name || '').trim().toLowerCase()));
      
      host.innerHTML = rows.map((r, idx) => {
        const name = String(r.ten || '').trim();
        const nameKey = name.toLowerCase();
        const isOnline = onlineNames.has(nameKey);
        
        return `
          <div class="roster-student-item ${isOnline ? 'disabled' : ''}" data-name="${this._escapeHtml(name)}" data-class="${this._escapeHtml(className)}">
            <input type="checkbox" class="roster-pick-checkbox" ${isOnline ? 'disabled' : ''}>
            <span class="student-name">${this._escapeHtml(name)}</span>
            ${isOnline ? '<span class="already-joined">Đã tham gia</span>' : ''}
          </div>
        `;
      }).join('');
      
      // Bind click để toggle checkbox
      host.querySelectorAll('.roster-student-item:not(.disabled)').forEach(el => {
        el.addEventListener('click', (e) => {
          if (e.target.type === 'checkbox') return;
          const cb = el.querySelector('input[type="checkbox"]');
          if (cb) cb.checked = !cb.checked;
          el.classList.toggle('selected', cb?.checked);
        });
      });
    },
    
    async confirmRosterPick() {
      const host = document.getElementById('rosterStudentList');
      const checked = host?.querySelectorAll('input.roster-pick-checkbox:checked') || [];
      const selected = Array.from(checked).map(cb => {
        const item = cb.closest('.roster-student-item');
        return {
          name: item?.getAttribute('data-name') || '',
          class: item?.getAttribute('data-class') || ''
        };
      }).filter(s => s.name);
      
      if (selected.length === 0) {
        return alert('Vui lòng chọn ít nhất 1 học sinh!');
      }
      
      const isGroupMode = document.getElementById('enableGroupMode')?.checked;
      const groupName = document.getElementById('rosterGroupNameInput')?.value.trim() || '';
      
      if (isGroupMode && !groupName) {
        return alert('Vui lòng nhập tên nhóm!');
      }
      
      const state = window.StudentState;
      
      if (isGroupMode) {
        // Đăng nhập nhóm
        const membersList = selected.map(s => `${s.name} (${s.class})`);
        
        if (state) {
          state.studentName = groupName;
          state.studentClass = 'Nhóm';
          state.isGroupMode = true;
          state.groupMembers = membersList;
          state.saveSession();
        }

        await this._ensureAvatarSelected();
        
        try {
          await window.StudentLogin?.login({
            name: groupName,
            className: 'Nhóm',
            password: '',
            groupMembers: membersList,
            roomCode: ''
          });
          
          this.closeRosterPicker();
          this._showQuiz();
        } catch (error) {
          alert(error.message || 'Lỗi đăng nhập');
        }
      } else {
        // Đăng nhập cá nhân (lấy người đầu tiên được chọn)
        const first = selected[0];
        
        if (state) {
          state.studentName = first.name;
          state.studentClass = first.class;
          state.isGroupMode = false;
          state.groupMembers = [];
          state.saveSession();
        }

        await this._ensureAvatarSelected();
        
        try {
          await window.StudentLogin?.login({
            name: first.name,
            className: first.class,
            password: '',
            groupMembers: [],
            roomCode: ''
          });
          
          this.closeRosterPicker();
          this._showQuiz();
        } catch (error) {
          alert(error.message || 'Lỗi đăng nhập');
        }
      }
    },

    _escapeHtml(str) {
      return String(str || '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[m]));
    }
  };

  // Expose globally
  window.StudentLoginForm = LoginForm;

  // Auto init khi DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => LoginForm.init());
  } else {
    LoginForm.init();
  }

  console.log('✅ StudentLoginForm module loaded');
})();
