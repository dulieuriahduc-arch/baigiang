/**
 * Room Manager - Quản lý nhiều phòng học cho nhiều giáo viên
 * Mỗi giáo viên đăng nhập sẽ có 1 room riêng với mã phòng duy nhất
 * Học sinh cần nhập đúng mã phòng để vào đúng lớp
 */

class RoomManager {
  constructor() {
    // Map<roomCode, RoomState>
    this.rooms = new Map();
    
    // Map<teacherEmail, roomCode> - tracking teacher's current room
    this.teacherRooms = new Map();
    
    // Map<socketId, roomCode> - tracking which room each socket belongs to
    this.socketRooms = new Map();
  }

  /**
   * Tạo mã phòng ngẫu nhiên 6 ký tự
   */
  generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Loại bỏ I, O, 0, 1 để tránh nhầm lẫn
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    // Đảm bảo không trùng
    if (this.rooms.has(code)) {
      return this.generateRoomCode();
    }
    return code;
  }

  /**
   * Tạo hoặc lấy room cho giáo viên
   * @param {Object} teacher - { email, name, school }
   * @returns {Object} - { roomCode, room }
   */
  getOrCreateRoomForTeacher(teacher) {
    const email = String(teacher.email || '').trim().toLowerCase();
    if (!email) return null;

    // Check if teacher already has a room
    let roomCode = this.teacherRooms.get(email);
    
    if (roomCode && this.rooms.has(roomCode)) {
      const room = this.rooms.get(roomCode);
      // Update teacher info in case it changed
      room.teacher = {
        email: teacher.email,
        name: teacher.name || '',
        school: teacher.school || ''
      };
      room.lastActivity = Date.now();
      return { roomCode, room };
    }

    // Create new room
    roomCode = this.generateRoomCode();
    const room = this.createRoomState(teacher);
    
    this.rooms.set(roomCode, room);
    this.teacherRooms.set(email, roomCode);
    
    console.log(`📚 Tạo phòng mới: ${roomCode} cho GV: ${teacher.name} (${teacher.email})`);
    
    return { roomCode, room };
  }

  /**
   * Tạo state mặc định cho room
   */
  createRoomState(teacher) {
    return {
      teacher: {
        email: teacher.email || '',
        name: teacher.name || '',
        school: teacher.school || ''
      },
      teacherSocketId: null,
      teacherSockets: new Set(),
      
      // Current lesson state
      currentSlide: 0,
      currentSlideMeta: { slideId: null, slideType: null },
      currentLesson: null,
      currentLessonRev: Date.now(),
      
      // Students in this room
      students: [],
      studentAnswers: {},
      
      // Chat state
      chatHistory: [],
      chatLocked: true,
      
      // Media sync states
      currentVideoSyncState: null,
      currentYoutubeSyncState: null,
      currentLeaderboardPayload: null,
      currentPeergradePopupState: null,
      
      // SlideInfor states
      infoPageIndexBySlide: {},
      slideInforDragStateBySlide: {},
      sliMasterPresentStateByParentSlide: {},
      currentHtmlPageScrollState: null,
      htmlPageDragStateBySlide: {},
      
      // Auto slide layout
      autoSlideLayoutState: { enabled: true, mediaSide: 'auto' },
      
      // Paint
      paintStudentsEnabled: false,
      
      // Mindmap
      mindmapInteractiveEnabled: false,
      
      // Media quiz cues
      mediaQuizCuesBySlide: {},
      mediaQuizAnswersByCueId: {},
      
      // Timestamps
      createdAt: Date.now(),
      lastActivity: Date.now()
    };
  }

  /**
   * Lấy room bằng roomCode
   * @param {string} roomCode 
   * @returns {Object|null}
   */
  getRoom(roomCode) {
    const code = String(roomCode || '').trim().toUpperCase();
    return this.rooms.get(code) || null;
  }

  /**
   * Lấy room bằng socket ID
   * @param {string} socketId 
   * @returns {Object|null} - { roomCode, room }
   */
  getRoomBySocket(socketId) {
    const roomCode = this.socketRooms.get(socketId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    return { roomCode, room };
  }

  /**
   * Đăng ký socket vào room
   * @param {string} socketId 
   * @param {string} roomCode 
   * @param {string} role - 'teacher' hoặc 'student'
   */
  joinRoom(socketId, roomCode, role) {
    const code = String(roomCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return false;

    this.socketRooms.set(socketId, code);
    
    if (role === 'teacher') {
      room.teacherSocketId = socketId;
      room.teacherSockets.add(socketId);
    }
    
    room.lastActivity = Date.now();
    console.log(`🚪 Socket ${socketId} joined room ${code} as ${role}`);
    return true;
  }

  /**
   * Hủy đăng ký socket khỏi room
   * @param {string} socketId 
   */
  leaveRoom(socketId) {
    const roomCode = this.socketRooms.get(socketId);
    if (!roomCode) return;

    const room = this.rooms.get(roomCode);
    if (room) {
      room.teacherSockets.delete(socketId);
      if (room.teacherSocketId === socketId) {
        room.teacherSocketId = null;
      }
      
      // Mark student as offline instead of removing
      const student = room.students.find(s => s && s.id === socketId);
      if (student) {
        student.online = false;
        student.disconnectedAt = new Date().toISOString();
      }
    }
    
    this.socketRooms.delete(socketId);
    console.log(`🚪 Socket ${socketId} left room ${roomCode}`);
  }

  /**
   * Kiểm tra socket có phải teacher của room không
   * @param {string} socketId 
   * @param {string} roomCode 
   * @returns {boolean}
   */
  isTeacherSocket(socketId, roomCode) {
    const code = String(roomCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return false;
    
    if (room.teacherSocketId === socketId) return true;
    return room.teacherSockets.has(socketId);
  }

  /**
   * Lấy danh sách tất cả rooms đang active
   * @returns {Array}
   */
  getActiveRooms() {
    const result = [];
    for (const [code, room] of this.rooms) {
      result.push({
        roomCode: code,
        teacher: room.teacher,
        studentCount: room.students.filter(s => s && s.online !== false).length,
        createdAt: room.createdAt,
        lastActivity: room.lastActivity
      });
    }
    return result;
  }

  /**
   * Dọn dẹp rooms không hoạt động (>24h)
   */
  cleanupInactiveRooms() {
    const now = Date.now();
    const maxInactiveMs = 24 * 60 * 60 * 1000; // 24 hours
    
    for (const [code, room] of this.rooms) {
      if (now - room.lastActivity > maxInactiveMs) {
        console.log(`🧹 Xóa phòng không hoạt động: ${code}`);
        
        // Remove teacher mapping
        if (room.teacher && room.teacher.email) {
          this.teacherRooms.delete(room.teacher.email.toLowerCase());
        }
        
        this.rooms.delete(code);
      }
    }
  }

  /**
   * Đóng room của giáo viên
   * @param {string} teacherEmail 
   */
  closeTeacherRoom(teacherEmail) {
    const email = String(teacherEmail || '').trim().toLowerCase();
    const roomCode = this.teacherRooms.get(email);
    
    if (roomCode) {
      console.log(`🔒 Đóng phòng: ${roomCode} của GV: ${email}`);
      this.rooms.delete(roomCode);
      this.teacherRooms.delete(email);
      
      // Remove socket mappings for this room
      for (const [socketId, code] of this.socketRooms) {
        if (code === roomCode) {
          this.socketRooms.delete(socketId);
        }
      }
    }
  }

  /**
   * Lấy thông tin room cho API response
   * @param {string} roomCode 
   * @returns {Object|null}
   */
  getRoomInfo(roomCode) {
    const room = this.getRoom(roomCode);
    if (!room) return null;
    
    return {
      roomCode: String(roomCode).toUpperCase(),
      teacher: {
        name: room.teacher.name,
        school: room.teacher.school
      },
      studentCount: room.students.filter(s => s && s.online !== false).length,
      currentLesson: room.currentLesson ? {
        path: room.currentLesson.path,
        title: room.currentLesson.title
      } : null
    };
  }

  /**
   * Tìm room bằng mã (public API cho students)
   * @param {string} roomCode 
   * @returns {Object|null}
   */
  findRoom(roomCode) {
    const code = String(roomCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return null;
    
    return {
      exists: true,
      roomCode: code,
      teacherName: room.teacher.name || 'Giáo viên',
      school: room.teacher.school || '',
      hasLesson: !!room.currentLesson
    };
  }
}

// Singleton instance
const roomManager = new RoomManager();

// Cleanup every hour
setInterval(() => {
  roomManager.cleanupInactiveRooms();
}, 60 * 60 * 1000);

module.exports = roomManager;
