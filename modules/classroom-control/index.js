/**
 * Classroom Control Integration
 * Tích hợp module điều khiển lớp học vào hệ thống
 * 
 * Cách sử dụng trong server.js:
 * const classroomControlIntegration = require('./modules/classroom-control');
 * classroomControlIntegration.init(io, roomManager);
 */

const classroomControlServer = require('./classroom-control-server');

/**
 * Tích hợp Classroom Control vào hệ thống Socket.IO
 */
function init(io, roomManager) {
  // Khởi tạo server module
  classroomControlServer.init(io, roomManager);
  
  console.log('🎮 [ClassroomControl] Integration initialized');
  
  return {
    server: classroomControlServer,
    
    /**
     * Đăng ký handlers cho socket khi join room
     * Gọi hàm này sau khi socket đã join room thành công
     */
    registerSocket(socket, roomCode, room) {
      classroomControlServer.registerSocketHandlers(socket, roomCode, room);
    },
    
    /**
     * Cleanup khi socket disconnect
     */
    handleDisconnect(socket, roomCode) {
      classroomControlServer.handleDisconnect(socket, roomCode);
    },
    
    /**
     * Cleanup room
     */
    cleanupRoom(roomCode) {
      classroomControlServer.cleanupRoom(roomCode);
    },
    
    /**
     * Lấy thống kê
     */
    getStats() {
      return classroomControlServer.getStats();
    }
  };
}

module.exports = { init };
