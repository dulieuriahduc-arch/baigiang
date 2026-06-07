/**
 * Classroom Control Server Module
 * Quản lý điều khiển máy học sinh trong mạng LAN
 * 
 * Version: 1.0.0
 * Protocol: WebSocket JSON-based
 * 
 * Tính năng cốt lõi:
 * - Lock/Unlock màn hình học sinh
 * - Đồng bộ slide (Slide Sync)
 * - Chế độ lớp học (Class Mode)
 * - Student Request (xin phát biểu/trợ giúp)
 * - Quick Actions (mở URL)
 */

class ClassroomControlServer {
  constructor() {
    this.io = null;
    this.roomManager = null;
    
    // Protocol version
    this.PROTOCOL_VERSION = '1.0';
    
    // Trạng thái điều khiển theo phòng
    // Map<roomCode, ControlState>
    this.controlStates = new Map();
    
    // Student requests theo phòng
    // Map<roomCode, Array<Request>>
    this.studentRequests = new Map();
    
    // Command log
    this.commandLogs = [];
    this.maxLogEntries = 1000;
  }

  /**
   * Khởi tạo module với socket.io và roomManager
   */
  init(io, roomManager) {
    this.io = io;
    this.roomManager = roomManager;
    console.log('🎮 [ClassroomControl] Server module initialized');
    return this;
  }

  /**
   * Tạo hoặc lấy control state cho phòng
   */
  getControlState(roomCode) {
    if (!this.controlStates.has(roomCode)) {
      this.controlStates.set(roomCode, {
        // Class Mode state
        classMode: false,
        classModeOptions: {
          lockInput: false,
          blockApps: false,
          forceFullscreen: false,
          slideSyncEnabled: true
        },
        
        // Lock state
        screenLocked: false,
        inputLocked: false,
        
        // Slide sync
        slideSyncEnabled: true,
        currentSlide: 0,
        
        // Active restrictions
        blockedApps: [],
        allowedUrls: [],
        
        // Timestamps
        createdAt: Date.now(),
        lastActivity: Date.now()
      });
    }
    return this.controlStates.get(roomCode);
  }

  /**
   * Lấy student requests cho phòng
   */
  getStudentRequests(roomCode) {
    if (!this.studentRequests.has(roomCode)) {
      this.studentRequests.set(roomCode, []);
    }
    return this.studentRequests.get(roomCode);
  }

  /**
   * Ghi log lệnh điều khiển
   */
  logCommand(roomCode, teacherId, command, target, params) {
    const logEntry = {
      id: `cmd-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      roomCode,
      teacherId,
      command,
      target,
      params,
      timestamp: Date.now()
    };
    
    this.commandLogs.push(logEntry);
    
    // Giới hạn số lượng log
    if (this.commandLogs.length > this.maxLogEntries) {
      this.commandLogs = this.commandLogs.slice(-this.maxLogEntries);
    }
    
    return logEntry;
  }

  /**
   * Đăng ký các socket handlers
   */
  registerSocketHandlers(socket, roomCode, room) {
    const isTeacher = room.teacherSockets && room.teacherSockets.has(socket.id);
    
    // ===== TEACHER COMMANDS =====
    if (isTeacher) {
      this.registerTeacherHandlers(socket, roomCode, room);
    }
    
    // ===== STUDENT HANDLERS =====
    this.registerStudentHandlers(socket, roomCode, room);
    
    // ===== COMMON HANDLERS =====
    this.registerCommonHandlers(socket, roomCode, room);
  }

  /**
   * Đăng ký handlers cho giáo viên
   */
  registerTeacherHandlers(socket, roomCode, room) {
    // Bật/Tắt Class Mode
    socket.on('classroom:classMode', (data) => {
      const state = this.getControlState(roomCode);
      const enabled = Boolean(data?.enabled);
      const options = data?.options || {};
      
      state.classMode = enabled;
      state.classModeOptions = {
        lockInput: Boolean(options.lockInput),
        blockApps: Boolean(options.blockApps),
        forceFullscreen: Boolean(options.forceFullscreen),
        slideSyncEnabled: options.slideSyncEnabled !== false
      };
      state.lastActivity = Date.now();
      
      // Log command
      this.logCommand(roomCode, socket.id, 'CLASS_MODE', 'all', { enabled, options });
      
      // Broadcast to all students in room
      this.broadcastToStudents(roomCode, 'classroom:classMode', {
        enabled,
        options: state.classModeOptions
      });
      
      // ACK to teacher
      socket.emit('classroom:ack', {
        commandId: data?.commandId,
        command: 'CLASS_MODE',
        status: 'SUCCESS'
      });
      
      console.log(`🎮 [ClassroomControl] Room ${roomCode}: Class Mode ${enabled ? 'ON' : 'OFF'}`);
    });

    // Lock/Unlock màn hình
    socket.on('classroom:lockScreen', (data) => {
      const state = this.getControlState(roomCode);
      const locked = Boolean(data?.locked);
      const target = data?.target || 'all'; // 'all' | deviceId
      
      state.screenLocked = locked;
      state.lastActivity = Date.now();
      
      this.logCommand(roomCode, socket.id, locked ? 'LOCK_SCREEN' : 'UNLOCK_SCREEN', target, {});
      
      if (target === 'all') {
        this.broadcastToStudents(roomCode, 'classroom:lockScreen', { locked });
      } else {
        this.sendToStudent(roomCode, target, 'classroom:lockScreen', { locked });
      }
      
      socket.emit('classroom:ack', {
        commandId: data?.commandId,
        command: locked ? 'LOCK_SCREEN' : 'UNLOCK_SCREEN',
        status: 'SUCCESS'
      });
      
      console.log(`🎮 [ClassroomControl] Room ${roomCode}: Screen ${locked ? 'LOCKED' : 'UNLOCKED'} (${target})`);
    });

    // Lock/Unlock input (keyboard/mouse)
    socket.on('classroom:lockInput', (data) => {
      const state = this.getControlState(roomCode);
      const locked = Boolean(data?.locked);
      const target = data?.target || 'all';
      
      state.inputLocked = locked;
      state.lastActivity = Date.now();
      
      this.logCommand(roomCode, socket.id, locked ? 'DISABLE_INPUT' : 'ENABLE_INPUT', target, {});
      
      if (target === 'all') {
        this.broadcastToStudents(roomCode, 'classroom:lockInput', { locked });
      } else {
        this.sendToStudent(roomCode, target, 'classroom:lockInput', { locked });
      }
      
      socket.emit('classroom:ack', {
        commandId: data?.commandId,
        command: locked ? 'DISABLE_INPUT' : 'ENABLE_INPUT',
        status: 'SUCCESS'
      });
    });

    // Mở URL trên máy học sinh
    socket.on('classroom:openUrl', (data) => {
      const url = String(data?.url || '').trim();
      const target = data?.target || 'all';
      const fullscreen = Boolean(data?.fullscreen);
      
      if (!url) {
        socket.emit('classroom:error', { message: 'URL không hợp lệ' });
        return;
      }
      
      this.logCommand(roomCode, socket.id, 'OPEN_URL', target, { url, fullscreen });
      
      const payload = { url, fullscreen };
      if (target === 'all') {
        this.broadcastToStudents(roomCode, 'classroom:openUrl', payload);
      } else {
        this.sendToStudent(roomCode, target, 'classroom:openUrl', payload);
      }
      
      socket.emit('classroom:ack', {
        commandId: data?.commandId,
        command: 'OPEN_URL',
        status: 'SUCCESS'
      });
      
      console.log(`🎮 [ClassroomControl] Room ${roomCode}: Open URL ${url} (${target})`);
    });

    // Đồng bộ slide
    socket.on('classroom:slideSync', (data) => {
      const state = this.getControlState(roomCode);
      const slideIndex = Number(data?.slideIndex) || 0;
      
      state.currentSlide = slideIndex;
      state.lastActivity = Date.now();
      
      if (state.slideSyncEnabled) {
        this.broadcastToStudents(roomCode, 'classroom:slideSync', { slideIndex });
      }
    });

    // Bật/Tắt slide sync
    socket.on('classroom:slideSyncToggle', (data) => {
      const state = this.getControlState(roomCode);
      state.slideSyncEnabled = Boolean(data?.enabled);
      state.lastActivity = Date.now();
      
      this.broadcastToStudents(roomCode, 'classroom:slideSyncToggle', {
        enabled: state.slideSyncEnabled
      });
      
      socket.emit('classroom:ack', {
        commandId: data?.commandId,
        command: 'SLIDE_SYNC_TOGGLE',
        status: 'SUCCESS'
      });
    });

    // Gửi tin nhắn đến học sinh
    socket.on('classroom:message', (data) => {
      const message = String(data?.message || '').trim();
      const target = data?.target || 'all';
      
      if (!message) return;
      
      const payload = {
        message,
        from: 'teacher',
        timestamp: Date.now()
      };
      
      if (target === 'all') {
        this.broadcastToStudents(roomCode, 'classroom:message', payload);
      } else {
        this.sendToStudent(roomCode, target, 'classroom:message', payload);
      }
    });

    // Xử lý student request
    socket.on('classroom:handleRequest', (data) => {
      const requestId = data?.requestId;
      const action = data?.action; // 'approve' | 'dismiss'
      const requests = this.getStudentRequests(roomCode);
      
      const index = requests.findIndex(r => r.id === requestId);
      if (index !== -1) {
        const request = requests[index];
        request.status = action === 'approve' ? 'approved' : 'dismissed';
        request.handledAt = Date.now();
        
        // Thông báo cho học sinh
        this.sendToStudent(roomCode, request.studentId, 'classroom:requestHandled', {
          requestId,
          action,
          message: action === 'approve' ? 'Yêu cầu được chấp nhận' : 'Yêu cầu bị từ chối'
        });
        
        // Xóa khỏi danh sách active
        requests.splice(index, 1);
        
        // Cập nhật cho teacher
        socket.emit('classroom:requestsUpdate', { requests });
      }
    });

    // Lấy danh sách requests
    socket.on('classroom:getRequests', () => {
      const requests = this.getStudentRequests(roomCode);
      socket.emit('classroom:requestsUpdate', { requests });
    });

    // Lấy trạng thái điều khiển hiện tại
    socket.on('classroom:getState', () => {
      const state = this.getControlState(roomCode);
      socket.emit('classroom:stateUpdate', { state });
    });

    // Chặn ứng dụng
    socket.on('classroom:blockApps', (data) => {
      const state = this.getControlState(roomCode);
      const apps = Array.isArray(data?.apps) ? data.apps : [];
      
      state.blockedApps = apps;
      state.lastActivity = Date.now();
      
      this.broadcastToStudents(roomCode, 'classroom:blockApps', { apps });
      
      socket.emit('classroom:ack', {
        commandId: data?.commandId,
        command: 'BLOCK_APPS',
        status: 'SUCCESS'
      });
    });

    // Quick action: Attention (thu hút sự chú ý)
    socket.on('classroom:attention', (data) => {
      this.logCommand(roomCode, socket.id, 'ATTENTION', 'all', {});
      this.broadcastToStudents(roomCode, 'classroom:attention', {
        duration: data?.duration || 3000
      });
    });
  }

  /**
   * Đăng ký handlers cho học sinh
   */
  registerStudentHandlers(socket, roomCode, room) {
    // Gửi yêu cầu (xin phát biểu, trợ giúp, v.v.)
    socket.on('classroom:request', (data) => {
      const requests = this.getStudentRequests(roomCode);
      const type = String(data?.type || 'help'); // 'speak' | 'help' | 'question' | 'resubmit'
      const message = String(data?.message || '').trim();
      
      // Tìm thông tin học sinh
      const student = room.students?.find(s => s.socketId === socket.id);
      if (!student) return;
      
      const request = {
        id: `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        studentId: socket.id,
        studentName: student.name || 'Học sinh',
        type,
        message,
        status: 'pending',
        createdAt: Date.now()
      };
      
      requests.push(request);
      
      // Giới hạn số request
      if (requests.length > 50) {
        requests.shift();
      }
      
      // Thông báo cho teacher
      this.broadcastToTeachers(roomCode, 'classroom:newRequest', { request });
      
      // ACK cho student
      socket.emit('classroom:requestSent', { requestId: request.id, type });
      
      console.log(`🎮 [ClassroomControl] Room ${roomCode}: Student request [${type}] from ${student.name}`);
    });

    // Hủy yêu cầu
    socket.on('classroom:cancelRequest', (data) => {
      const requests = this.getStudentRequests(roomCode);
      const requestId = data?.requestId;
      
      const index = requests.findIndex(r => r.id === requestId && r.studentId === socket.id);
      if (index !== -1) {
        requests.splice(index, 1);
        this.broadcastToTeachers(roomCode, 'classroom:requestsUpdate', { requests });
      }
    });

    // Báo cáo hoạt động (activity log)
    socket.on('classroom:activity', (data) => {
      // Lưu activity log (optional, có thể mở rộng sau)
      // Hiện tại chỉ log để debug
      if (data?.type === 'app') {
        console.log(`🎮 [Activity] ${socket.id}: ${data.app}`);
      }
    });

    // ACK nhận lệnh
    socket.on('classroom:cmdAck', (data) => {
      const commandId = data?.commandId;
      const status = data?.status || 'received';
      
      // Thông báo cho teacher
      this.broadcastToTeachers(roomCode, 'classroom:cmdAck', {
        commandId,
        status,
        studentId: socket.id
      });
    });
  }

  /**
   * Đăng ký handlers chung
   */
  registerCommonHandlers(socket, roomCode, room) {
    // Heartbeat riêng cho classroom control
    socket.on('classroom:heartbeat', (data) => {
      const state = this.getControlState(roomCode);
      
      socket.emit('classroom:heartbeat:ack', {
        serverTime: Date.now(),
        controlState: {
          classMode: state.classMode,
          screenLocked: state.screenLocked,
          inputLocked: state.inputLocked,
          slideSyncEnabled: state.slideSyncEnabled
        }
      });
    });
  }

  /**
   * Broadcast đến tất cả học sinh trong phòng
   */
  broadcastToStudents(roomCode, event, data) {
    if (!this.roomManager) return;
    
    const room = this.roomManager.getRoom(roomCode);
    if (!room || !room.students) return;
    
    room.students.forEach(student => {
      if (student.socketId && this.io) {
        this.io.to(student.socketId).emit(event, data);
      }
    });
  }

  /**
   * Gửi đến 1 học sinh cụ thể
   */
  sendToStudent(roomCode, studentId, event, data) {
    if (!this.io) return;
    this.io.to(studentId).emit(event, data);
  }

  /**
   * Broadcast đến tất cả giáo viên trong phòng
   */
  broadcastToTeachers(roomCode, event, data) {
    if (!this.roomManager) return;
    
    const room = this.roomManager.getRoom(roomCode);
    if (!room || !room.teacherSockets) return;
    
    room.teacherSockets.forEach(socketId => {
      if (this.io) {
        this.io.to(socketId).emit(event, data);
      }
    });
  }

  /**
   * Cleanup khi socket disconnect
   */
  handleDisconnect(socket, roomCode) {
    // Xóa các pending requests của student này
    const requests = this.getStudentRequests(roomCode);
    const filteredRequests = requests.filter(r => r.studentId !== socket.id);
    this.studentRequests.set(roomCode, filteredRequests);
    
    // Thông báo cho teachers
    if (requests.length !== filteredRequests.length) {
      this.broadcastToTeachers(roomCode, 'classroom:requestsUpdate', {
        requests: filteredRequests
      });
    }
  }

  /**
   * Cleanup room khi không còn ai
   */
  cleanupRoom(roomCode) {
    this.controlStates.delete(roomCode);
    this.studentRequests.delete(roomCode);
    console.log(`🎮 [ClassroomControl] Cleaned up room ${roomCode}`);
  }

  /**
   * Lấy thống kê
   */
  getStats() {
    return {
      activeRooms: this.controlStates.size,
      totalCommands: this.commandLogs.length,
      pendingRequests: Array.from(this.studentRequests.values())
        .reduce((sum, arr) => sum + arr.length, 0)
    };
  }
}

// Singleton instance
const classroomControlServer = new ClassroomControlServer();

module.exports = classroomControlServer;
