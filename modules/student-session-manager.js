/**
 * Student Session Manager
 * Quản lý toàn bộ vòng đời học sinh: đăng nhập, vào bài giảng, thoát, đăng xuất
 * 
 * ĐÂY LÀ MODULE DUY NHẤT XỬ LÝ LOGIC HỌC SINH
 * Không thêm code xử lý học sinh ở nơi khác!
 * 
 * @module StudentSessionManager
 */

class StudentSessionManager {
  constructor(io) {
    this.io = io;
    this.students = [];          // Danh sách học sinh đang online
    this.teacherSocket = null;   // Socket ID của giáo viên
    this.currentLesson = null;   // { path, title }
    this.currentLessonCode = null;
    this.currentLessonRev = 0;
    this.roomManager = null;     // Reference đến roomManager
    
    // Callbacks cho các hành động bên ngoài
    this.callbacks = {
      validateStudentPassword: null,  // (name, className, password) => { valid, error, requirePassword }
      parseKhoiFromLesson: null,      // (path, title) => khoiNumber
      parseKhoiFromStudent: null,     // (className) => khoiNumber
      buildSyncSlidePayload: null,    // () => payload
      getCountdownPayload: null,      // () => payload
      onStudentAdded: null,           // (student, socket) => void - gửi thêm data cho học sinh mới
    };
  }

  /**
   * Cập nhật references từ server
   */
  setReferences(refs) {
    if (refs.teacherSocket !== undefined) this.teacherSocket = refs.teacherSocket;
    if (refs.currentLesson !== undefined) this.currentLesson = refs.currentLesson;
    if (refs.currentLessonCode !== undefined) this.currentLessonCode = refs.currentLessonCode;
    if (refs.currentLessonRev !== undefined) this.currentLessonRev = refs.currentLessonRev;
    if (refs.roomManager !== undefined) this.roomManager = refs.roomManager;
    if (refs.students !== undefined) this.students = refs.students;
  }

  /**
   * Đăng ký callbacks
   */
  setCallbacks(callbacks) {
    Object.assign(this.callbacks, callbacks);
  }

  // ==================== TÌM KIẾM ====================

  findBySocketId(socketId) {
    return this.students.find(s => s.id === socketId);
  }

  findByName(name) {
    return this.students.find(s => s.name === name);
  }

  findIndexBySocketId(socketId) {
    return this.students.findIndex(s => s.id === socketId);
  }

  /**
   * Kiểm tra tên đã tồn tại chưa (cá nhân hoặc trong nhóm)
   */
  checkNameExists(nameToCheck) {
    const individual = this.students.find(s => s.name === nameToCheck);
    if (individual) {
      return { exists: true, type: 'individual', in: individual.name, student: individual };
    }
    
    for (const student of this.students) {
      if (student.isGroup && student.groupMembers) {
        for (const memberInfo of student.groupMembers) {
          const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
          if (memberName === nameToCheck) {
            return { exists: true, type: 'group', in: student.name };
          }
        }
      }
    }
    
    return { exists: false };
  }

  // ==================== KIỂM TRA MÃ PHÒNG ====================

  validateRoomCode(inputCode) {
    const studentCode = String(inputCode || '').trim().toUpperCase();
    const lessonCode = String(this.currentLessonCode || '').trim().toUpperCase();
    
    let teacherRoomCode = '';
    try {
      if (this.roomManager) {
        const rooms = this.roomManager.getActiveRooms();
        if (rooms.length === 1) {
          teacherRoomCode = String(rooms[0].roomCode || '').trim().toUpperCase();
        }
      }
    } catch (_) {}
    
    if (!lessonCode && !teacherRoomCode) {
      return { valid: true, hasCode: false };
    }
    
    if (!studentCode) {
      return { valid: false, error: 'Vui lòng nhập mã bài giảng để tham gia.' };
    }
    
    if (lessonCode && studentCode === lessonCode) {
      return { valid: true, hasCode: true, matchedCode: 'lesson' };
    }
    if (teacherRoomCode && studentCode === teacherRoomCode) {
      return { valid: true, hasCode: true, matchedCode: 'room' };
    }
    
    return { 
      valid: false, 
      error: 'Mã bài giảng không đúng. Vui lòng kiểm tra lại mã.',
      inputCode: studentCode,
      expectedCodes: { lessonCode, teacherRoomCode }
    };
  }

  validateKhoi(studentClass) {
    if (!this.callbacks.parseKhoiFromLesson || !this.callbacks.parseKhoiFromStudent) {
      return { valid: true };
    }

    const lp = this.currentLesson?.path || '';
    const lt = this.currentLesson?.title || '';
    const lessonKhoi = this.callbacks.parseKhoiFromLesson(lp, lt);
    const studentKhoi = this.callbacks.parseKhoiFromStudent(studentClass);

    if (lessonKhoi && studentKhoi && lessonKhoi !== studentKhoi) {
      return {
        valid: false,
        error: `Bài giảng hiện tại dành cho Khối ${lessonKhoi}. Bạn đang đăng nhập lớp "${studentClass}" nên không thể vào.`
      };
    }

    return { valid: true };
  }

  // ==================== XỬ LÝ ĐĂNG NHẬP ====================

  handleJoinStudent(socket, data) {
    const displayInfo = data.isGroup 
      ? `${data.name} (Nhóm: ${data.groupMembers?.join(', ')})`
      : `${data.name} - ${data.class}`;
    
    console.log('👨‍🎓 HỌC SINH KẾT NỐI:', displayInfo);

    // 1. Kiểm tra mã phòng
    const codeCheck = this.validateRoomCode(data.roomCode);
    if (!codeCheck.valid) {
      console.log(`❌ Mã không hợp lệ:`, codeCheck);
      return { success: false, error: codeCheck.error, action: 'loginError' };
    }
    const hasValidRoomCode = codeCheck.hasCode;

    // 2. Kiểm tra khối lớp
    const khoiCheck = this.validateKhoi(data.class);
    if (!khoiCheck.valid) {
      return { success: false, error: khoiCheck.error, action: 'loginError' };
    }

    // 3. Kiểm tra mật khẩu
    if (!data.isGroup && !data.isReconnecting && this.callbacks.validateStudentPassword) {
      const pwdCheck = this.callbacks.validateStudentPassword(data.name, data.class, data.password);
      if (!pwdCheck.valid) {
        console.log(`🔐 Học sinh "${data.name}" nhập sai mật khẩu`);
        return { 
          success: false, 
          error: pwdCheck.error || 'Sai mật khẩu',
          requirePassword: pwdCheck.requirePassword,
          action: 'loginError'
        };
      }
    }

    // 4. Xử lý theo loại đăng nhập
    if (data.isGroup && data.groupMembers?.length > 0) {
      return this._handleGroupLogin(socket, data, hasValidRoomCode);
    } else {
      return this._handleIndividualLogin(socket, data, hasValidRoomCode);
    }
  }

  _handleGroupLogin(socket, data, hasValidRoomCode) {
    const groupCheck = this.checkNameExists(data.name);
    if (groupCheck.exists) {
      if (groupCheck.student?.online === false && groupCheck.student.isGroup) {
        return this._handleReconnect(socket, groupCheck.student);
      }
      if (groupCheck.student?.isGroup && groupCheck.student.online !== false) {
        return {
          success: false,
          error: `Nhóm "${data.name}" đã đăng nhập ở thiết bị khác.`,
          action: 'loginError'
        };
      }
      return {
        success: false,
        error: `Tên nhóm "${data.name}" đã được sử dụng.`,
        action: 'loginError'
      };
    }

    for (const memberInfo of data.groupMembers) {
      const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
      const memberCheck = this.checkNameExists(memberName);
      
      if (memberCheck.exists) {
        const location = memberCheck.type === 'individual' 
          ? 'đã đăng nhập cá nhân' 
          : `đã có trong nhóm "${memberCheck.in}"`;
        
        return {
          success: false,
          error: `Thành viên "${memberName}" ${location}.`,
          action: 'loginError'
        };
      }
    }

    return this._addNewStudent(socket, data, hasValidRoomCode);
  }

  _handleIndividualLogin(socket, data, hasValidRoomCode) {
    const nameCheck = this.checkNameExists(data.name);
    
    if (nameCheck.exists) {
      if (nameCheck.student?.online === false && !nameCheck.student.isGroup) {
        return this._handleReconnect(socket, nameCheck.student, data);
      }

      if (nameCheck.type === 'individual' && nameCheck.student?.online !== false && data.isReconnecting) {
        return this._handleForceReconnect(socket, nameCheck.student, data);
      }

      if (nameCheck.type === 'individual' && nameCheck.student?.online !== false) {
        return {
          success: false,
          error: `Tên "${data.name}" đã đăng nhập ở thiết bị khác.`,
          action: 'loginError'
        };
      }

      const location = nameCheck.type === 'individual'
        ? 'đã đăng nhập cá nhân'
        : `đã có trong nhóm "${nameCheck.in}"`;

      return {
        success: false,
        error: `Tên "${data.name}" ${location}.`,
        action: 'loginError'
      };
    }

    return this._addNewStudent(socket, data, hasValidRoomCode);
  }

  _handleReconnect(socket, existingStudent, data = {}) {
    existingStudent.id = socket.id;
    existingStudent.online = true;
    existingStudent.lastSeen = new Date().toISOString();
    
    if (data.hasJoinedLesson !== undefined) {
      existingStudent.hasJoinedLesson = !!data.hasJoinedLesson;
    }
    if (data.joinedLessonPath) {
      existingStudent.joinedLessonPath = data.joinedLessonPath;
    }

    console.log(`🔁 "${existingStudent.name}" reconnect`);
    this._notifyTeacher();
    
    return {
      success: true,
      student: existingStudent,
      action: 'reconnect',
      sendCurrentState: true
    };
  }

  _handleForceReconnect(socket, existingStudent, data) {
    const oldSocketId = existingStudent.id;
    
    existingStudent.id = socket.id;
    existingStudent.online = true;
    existingStudent.lastSeen = new Date().toISOString();
    existingStudent.hasJoinedLesson = !!data.hasJoinedLesson;
    existingStudent.joinedLessonPath = data.joinedLessonPath || null;

    try {
      const oldSocket = this.io.sockets.sockets.get(oldSocketId);
      if (oldSocket) oldSocket.disconnect(true);
    } catch (_) {}

    console.log(`🔄 Force reconnect: "${existingStudent.name}"`);
    this._notifyTeacher();
    
    return {
      success: true,
      student: existingStudent,
      action: 'forceReconnect',
      sendCurrentState: true
    };
  }

  _addNewStudent(socket, data, hasValidRoomCode) {
    const hasJoined = hasValidRoomCode;
    const joinedPath = hasValidRoomCode && this.currentLesson ? this.currentLesson.path : null;

    const student = {
      id: socket.id,
      name: data.name,
      class: data.class,
      isGroup: data.isGroup || false,
      groupMembers: data.groupMembers || [],
      score: 0,
      correct: 0,
      wrong: 0,
      totalQuestions: null,
      finishedAt: null,
      online: true,
      lastSeen: new Date().toISOString(),
      hasJoinedLesson: hasJoined,
      joinedLessonPath: joinedPath
    };

    this.students.push(student);
    
    console.log('✅ Đã thêm vào danh sách. Tổng:', this.students.length);
    console.log('📋 Danh sách:', this.students.map(s => s.name).join(', '));

    this._notifyTeacher();
    this._notifyStudentJoined(student);

    return {
      success: true,
      student,
      action: 'newStudent',
      sendCurrentState: true
    };
  }

  // ==================== GỬI STATE CHO HỌC SINH ====================

  sendCurrentStateToStudent(socket, student) {
    if (this.currentLesson) {
      console.log('📚 Gửi bài giảng cho:', student.name);
      socket.emit('loadLesson', {
        lessonPath: this.currentLesson.path,
        lessonTitle: this.currentLesson.title,
        rev: this.currentLessonRev
      });
    }

    if (this.callbacks.buildSyncSlidePayload) {
      socket.emit('syncSlide', this.callbacks.buildSyncSlidePayload());
    }

    if (this.callbacks.getCountdownPayload) {
      socket.emit('timerState', this.callbacks.getCountdownPayload());
    }

    if (this.callbacks.onStudentAdded) {
      this.callbacks.onStudentAdded(student, socket);
    }
  }

  // ==================== XÁC NHẬN ĐÃ JOIN ====================

  handleStudentJoinedLesson(socketId, data) {
    const student = this.findBySocketId(socketId);
    if (!student) {
      console.log('⚠️ studentJoinedLesson: Không tìm thấy học sinh');
      return { success: false };
    }

    student.hasJoinedLesson = true;
    student.joinedLessonPath = data.lessonPath || null;
    
    console.log(`✅ "${student.name}" xác nhận join:`, data.lessonPath);
    this._notifyTeacher();
    
    return { success: true, student };
  }

  // ==================== THOÁT BÀI GIẢNG ====================

  handleLeaveLesson(socketId) {
    const student = this.findBySocketId(socketId);
    if (!student) return { success: false };

    const oldPath = student.joinedLessonPath;
    student.hasJoinedLesson = false;
    student.joinedLessonPath = null;

    console.log(`🚪 "${student.name}" thoát bài giảng: ${oldPath}`);
    this._notifyTeacher();
    
    return { success: true, student, oldPath };
  }

  // ==================== ĐĂNG XUẤT ====================

  handleStudentLogout(socketId) {
    const index = this.findIndexBySocketId(socketId);
    if (index === -1) {
      console.log('⚠️ studentLogout: Không tìm thấy học sinh');
      return { success: false };
    }

    const removed = this.students[index];
    this.students.splice(index, 1);

    console.log(`🚪 "${removed.name}" đã đăng xuất`);
    this._notifyTeacher();
    this._notifyStudentLeft(removed.name);
    
    return { success: true, student: removed };
  }

  // ==================== DISCONNECT ====================

  handleDisconnect(socketId) {
    const index = this.findIndexBySocketId(socketId);
    if (index === -1) {
      return { success: false, isStudent: false };
    }

    const removed = this.students[index];
    this.students.splice(index, 1);

    console.log(`❌ "${removed.name}" mất kết nối`);
    this._notifyTeacher();
    this._notifyStudentLeft(removed.name);
    
    return { success: true, student: removed, isStudent: true };
  }

  // ==================== GIÁO VIÊN XÓA HỌC SINH ====================

  handleRemoveFromLesson(studentName) {
    const student = this.findByName(studentName);
    if (!student) return { success: false };

    console.log(`🗑️ Xóa "${studentName}" khỏi bài giảng`);
    
    student.hasJoinedLesson = false;
    student.joinedLessonPath = null;

    if (student.id && this.io) {
      this.io.to(student.id).emit('removedFromLesson', {
        message: 'Giáo viên đã xóa bạn khỏi bài giảng.'
      });
    }

    this._notifyTeacher();
    return { success: true, student };
  }

  handleKickStudent(studentName) {
    const index = this.students.findIndex(s => s.name === studentName);
    if (index === -1) return { success: false };

    const removed = this.students[index];
    this.students.splice(index, 1);

    console.log(`🔨 Kick "${studentName}" khỏi hệ thống`);

    if (removed.id && this.io) {
      this.io.to(removed.id).emit('kicked', {
        message: 'Giáo viên đã xóa bạn khỏi lớp học.'
      });
      try {
        const studentSocket = this.io.sockets.sockets.get(removed.id);
        if (studentSocket) studentSocket.disconnect(true);
      } catch (_) {}
    }

    this._notifyTeacher();
    this._notifyStudentLeft(removed.name);
    
    return { success: true, student: removed };
  }

  // ==================== RESET ====================

  resetAllForNewLesson() {
    this.students.forEach(student => {
      student.hasJoinedLesson = false;
      student.joinedLessonPath = null;
      student.score = 0;
      student.correct = 0;
      student.wrong = 0;
    });

    console.log(`🔄 Reset ${this.students.length} học sinh cho bài mới`);
    this._notifyTeacher();
  }

  clearAll() {
    const count = this.students.length;
    this.students.length = 0;
    console.log(`🗑️ Xóa ${count} học sinh`);
    this._notifyTeacher();
  }

  // ==================== GETTERS ====================

  getJoinedStudents() {
    return this.students.filter(s => s.hasJoinedLesson === true);
  }

  getJoinedCount() {
    return this.getJoinedStudents().length;
  }

  getOnlineStudents() {
    return this.students.filter(s => s.online !== false);
  }

  getTotalCount() {
    return this.students.length;
  }

  // ==================== NOTIFICATIONS ====================

  _notifyTeacher() {
    if (this.teacherSocket && this.io) {
      this.io.to(this.teacherSocket).emit('studentList', this.students);
    }
  }

  _notifyStudentJoined(student) {
    if (this.teacherSocket && this.io) {
      this.io.to(this.teacherSocket).emit('studentJoined', {
        name: student.name,
        class: student.class,
        isGroup: student.isGroup || false,
        groupMembers: student.groupMembers || [],
        score: 0,
        hasJoinedLesson: student.hasJoinedLesson || false,
        joinedLessonPath: student.joinedLessonPath || null
      });
    }
  }

  _notifyStudentLeft(name) {
    if (this.teacherSocket && this.io) {
      this.io.to(this.teacherSocket).emit('studentLeft', {
        name,
        totalStudents: this.students.length
      });
    }
  }

  handleRequestStudentList(socket) {
    socket.emit('studentList', this.students);
  }
}

module.exports = StudentSessionManager;
