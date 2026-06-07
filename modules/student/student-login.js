/**
 * Student Login Module
 * Xử lý đăng nhập, phòng học, session
 * 
 * @module StudentLogin
 * @version 1.0.0
 * @requires StudentState
 * @requires StudentSocket
 */
(function() {
  'use strict';

  const Login = {
    
    /**
     * Khởi tạo login module
     */
    init() {
      this._loadStudentList();
      this._bindEvents();
      this._checkExistingSession();
      console.log('✅ StudentLogin initialized');
    },
    
    /**
     * Thực hiện đăng nhập
     * @param {Object} data - Thông tin đăng nhập
     * @returns {Promise} Resolve khi server xác nhận, reject khi lỗi
     */
    login(data) {
      const state = window.StudentState;
      if (!state) return Promise.reject('State not initialized');
      
      const name = String(data.name || '').trim();
      const className = String(data.className || '').trim();
      const password = String(data.password || '').trim();
      const groupMembers = data.groupMembers || [];
      
      if (!name) {
        return Promise.reject('Vui lòng nhập tên');
      }
      
      // Lưu vào state - KHÔNG lưu roomCode (chỉ set khi tham gia bài giảng)
      state.studentName = name;
      state.studentClass = className;
      state.studentPassword = password;
      state.groupMembers = groupMembers;
      state.isGroupMode = groupMembers.length > 0;
      state.saveSession();

      try {
        sessionStorage.setItem('studentSuppressInitialLessonNone', '1');
      } catch (_) {}
      
      // Thông báo server có học sinh kết nối (fire and forget, không chờ response)
      if (window.StudentSocket) {
        StudentSocket.joinLesson({
          name,
          className,
          password,
          groupMembers,
          roomCode: '',  // Không gửi mã khi đăng nhập - chỉ đăng ký danh tính
          lessonPath: ''
        });
      }
      
      // Resolve ngay, không chờ server xác nhận mã bài giảng
      return Promise.resolve({ name, className });
    },
    
    /**
     * Đăng xuất
     */
    logout() {
      const state = window.StudentState;
      
      // Emit socket logout
      if (window.StudentSocket) {
        StudentSocket.logout();
      }
      
      // Clear state
      if (state) {
        state.clearSession();
        state.reset();
      }
      
      // Dispatch event
      document.dispatchEvent(new CustomEvent('student:logout'));

      try {
        if (sessionStorage.getItem('studentEntryFromHome') === '1') {
          sessionStorage.removeItem('studentEntryFromHome');
          window.location.href = '/';
          return;
        }
      } catch (_) {}
      
      // Reload page
      window.location.reload();
    },
    
    /**
     * Tham gia bài giảng bằng mã phòng
     * @param {string} roomCode - Mã phòng
     */
    async joinByRoomCode(roomCode) {
      const state = window.StudentState;
      if (!state) return;
      
      roomCode = String(roomCode || '').trim().toUpperCase();
      if (!roomCode) {
        throw new Error('Vui lòng nhập mã phòng');
      }
      
      state.currentRoomCode = roomCode;
      state.saveSession();
      
      // Emit event để server xử lý
      if (window.StudentSocket?.socket) {
        StudentSocket.socket.emit('verifyRoomCode', { roomCode }, (response) => {
          if (response.success) {
            state.hasJoinedLesson = true;
            state.joinedLessonPath = response.lessonPath;
            state.saveSession();
            
            document.dispatchEvent(new CustomEvent('student:room:joined', {
              detail: response
            }));
          } else {
            document.dispatchEvent(new CustomEvent('student:room:error', {
              detail: { error: response.error || 'Mã phòng không hợp lệ' }
            }));
          }
        });
      }
    },
    
    /**
     * Quét QR code
     */
    async scanQRCode() {
      if (typeof Html5Qrcode === 'undefined') {
        throw new Error('QR Scanner chưa được load');
      }
      
      return new Promise((resolve, reject) => {
        const scannerId = 'qr-reader-' + Date.now();
        
        // Tạo modal
        const modal = document.createElement('div');
        modal.className = 'qr-scanner-modal';
        modal.innerHTML = `
          <div class="qr-scanner-content">
            <div class="qr-scanner-header">
              <h3>📷 Quét mã QR</h3>
              <button class="qr-close-btn">&times;</button>
            </div>
            <div id="${scannerId}" class="qr-reader"></div>
            <p class="qr-hint">Hướng camera vào mã QR của giáo viên</p>
          </div>
        `;
        document.body.appendChild(modal);
        
        const scanner = new Html5Qrcode(scannerId);
        
        const closeScanner = () => {
          scanner.stop().catch(() => {});
          modal.remove();
        };
        
        modal.querySelector('.qr-close-btn').onclick = () => {
          closeScanner();
          reject(new Error('Đã hủy'));
        };
        
        scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 250, height: 250 } },
          (decodedText) => {
            closeScanner();
            resolve(decodedText);
          },
          () => {} // Ignore errors during scanning
        ).catch((err) => {
          closeScanner();
          reject(err);
        });
      });
    },
    
    /**
     * Thêm thành viên nhóm
     * @param {string} name - Tên thành viên
     */
    addGroupMember(name) {
      const state = window.StudentState;
      if (!state) return;
      
      name = String(name || '').trim();
      if (!name) return;
      
      if (!state.groupMembers.includes(name)) {
        state.groupMembers.push(name);
      }
      
      document.dispatchEvent(new CustomEvent('student:group:updated', {
        detail: { members: state.groupMembers }
      }));
    },
    
    /**
     * Xóa thành viên nhóm
     * @param {string} name - Tên thành viên
     */
    removeGroupMember(name) {
      const state = window.StudentState;
      if (!state) return;
      
      state.groupMembers = state.groupMembers.filter(m => m !== name);
      
      document.dispatchEvent(new CustomEvent('student:group:updated', {
        detail: { members: state.groupMembers }
      }));
    },
    
    /**
     * Load danh sách học sinh từ file
     */
    async _loadStudentList() {
      const state = window.StudentState;
      if (!state) return;
      
      try {
        // Thử API student-list trước, nếu không có thì dùng students-from-excel
        let response = await fetch('/api/lesson/student-list');
        
        if (!response.ok) {
          // Fallback: Dùng API đọc từ Excel
          response = await fetch('/api/students-from-excel');
        }
        
        if (response.ok) {
          const data = await response.json();
          
          // API students-from-excel trả về {students: [{lop, ten, pwd}], classes: []}
          // Chuẩn hóa thành format {name, class, password}
          let students = [];
          let classes = [];
          
          if (data.students && data.students.length > 0) {
            // Check format
            const first = data.students[0];
            if (first.lop !== undefined) {
              // Format từ Excel (có hasPassword thay vì pwd)
              students = data.students.map(s => ({
                name: s.ten,
                class: s.lop,
                hasPassword: !!s.hasPassword
              }));
            } else if (first.name !== undefined) {
              // Format chuẩn
              students = data.students;
            }
          }
          
          if (data.classes) {
            classes = data.classes;
          } else {
            // Tạo danh sách lớp từ students
            const classSet = new Set();
            students.forEach(s => {
              if (s.class) classSet.add(s.class);
            });
            classes = [...classSet].sort((a, b) => 
              a.localeCompare(b, 'vi', { numeric: true })
            );
          }
          
          state.duLieuTuSheet = students;
          state.danhSachLop = new Set(classes);
          
          document.dispatchEvent(new CustomEvent('student:list:loaded', {
            detail: { students, classes }
          }));
          
          console.log(`✅ Đã load ${students.length} học sinh từ ${classes.length} lớp`);
        }
      } catch (e) {
        console.warn('Không thể load danh sách học sinh:', e);
      }
    },
    
    /**
     * Bind events
     */
    _bindEvents() {
      // Login error đã được StudentSocket emit trực tiếp qua _emit('login:error')
      // Không cần đăng ký thêm listener ở đây để tránh vòng lặp vô hạn
      
      // Listen roster assigned (không có circular dependency)
      if (window.StudentSocket) {
        // Chỉ listen các event không có circular dispatch
        document.addEventListener('student:roster:assigned', (e) => {
          const state = window.StudentState;
          if (state) {
            state.studentRosterId = e.detail?.rosterId;
            state.saveSession();
          }
        });
        
        document.addEventListener('student:lesson:removed', () => {
          this.logout();
        });
      }
    },
    
    /**
     * Kiểm tra session đã có
     */
    _checkExistingSession() {
      const state = window.StudentState;
      if (!state) return;
      
      if (state.restoreSession()) {
        console.log('📌 Đã khôi phục session:', state.studentName);
        
        console.log('📤 Dispatching student:session:restored event');
        document.dispatchEvent(new CustomEvent('student:session:restored', {
          detail: {
            name: state.studentName,
            className: state.studentClass,
            hasJoinedLesson: state.hasJoinedLesson
          }
        }));
      }
    },
    
    /**
     * Lấy danh sách học sinh theo lớp
     * @param {string} className - Tên lớp
     * @returns {Array}
     */
    getStudentsByClass(className) {
      const state = window.StudentState;
      if (!state || !state.duLieuTuSheet) return [];
      
      return state.duLieuTuSheet.filter(s => s.class === className);
    },
    
    /**
     * Validate học sinh trong danh sách
     * @param {string} name - Tên học sinh
     * @param {string} className - Lớp
     * @returns {Object|null}
     */
    validateStudent(name, className) {
      const state = window.StudentState;
      if (!state || !state.duLieuTuSheet || state.duLieuTuSheet.length === 0) {
        // Không có danh sách → cho phép tất cả
        return { valid: true, freeMode: true };
      }
      
      const student = state.duLieuTuSheet.find(s => 
        s.name === name && (!className || s.class === className)
      );
      
      if (student) {
        return { valid: true, student };
      }
      
      return { valid: false, error: 'Không tìm thấy học sinh trong danh sách' };
    }
  };

  // Export
  window.StudentLogin = Login;
  
  console.log('✅ StudentLogin module loaded');
})();
