# Classroom Control Module

Hệ thống điều khiển lớp học trong mạng LAN, tích hợp vào hệ thống bài giảng điện tử hiện có.

## Tính năng cốt lõi

### 1. Class Mode (Chế độ lớp học)
- Bật/tắt chế độ điều khiển toàn bộ lớp
- Tùy chọn: khóa input, bắt buộc fullscreen, đồng bộ slide

### 2. Lock Screen (Khóa màn hình)
- Khóa màn hình toàn bộ học sinh
- Khóa cá nhân từng máy

### 3. Lock Input (Khóa chuột/bàn phím)
- Vô hiệu hóa keyboard/mouse

### 4. Open URL (Mở website)
- Mở URL trên máy học sinh
- Tùy chọn fullscreen

### 5. Student Requests (Yêu cầu học sinh)
- Học sinh gửi yêu cầu: xin phát biểu, trợ giúp, có câu hỏi
- Giáo viên chấp nhận/từ chối

### 6. Attention (Thu hút chú ý)
- Hiệu ứng cảnh báo trên màn hình học sinh

### 7. Messages (Tin nhắn)
- Gửi tin nhắn từ GV đến HS

## Cấu trúc files

```
modules/classroom-control/
├── index.js                      # Entry point
├── classroom-control-server.js   # Server-side logic (socket handlers)
├── classroom-control-teacher.js  # Teacher UI (floating overlay)
├── classroom-control-student.js  # Student UI (lock screen, requests)
├── classroom-control.css         # Styles
└── README.md                     # Documentation
```

## Giao thức Protocol (WebSocket)

### Server → Student Commands

```javascript
// Lock screen
{ event: 'classroom:lockScreen', data: { locked: true } }

// Lock input
{ event: 'classroom:lockInput', data: { locked: true } }

// Open URL
{ event: 'classroom:openUrl', data: { url: 'https://...', fullscreen: false } }

// Class mode
{ event: 'classroom:classMode', data: { enabled: true, options: {...} } }

// Message
{ event: 'classroom:message', data: { message: 'Hello', from: 'teacher' } }

// Attention
{ event: 'classroom:attention', data: { duration: 3000 } }
```

### Student → Server Requests

```javascript
// Send request
{ event: 'classroom:request', data: { type: 'speak', message: '' } }

// Request types: 'speak', 'help', 'question', 'resubmit'
```

### Teacher → Server Commands

```javascript
// Lock screen
{ event: 'classroom:lockScreen', data: { locked: true, target: 'all' } }

// Class mode
{ event: 'classroom:classMode', data: { enabled: true, options: {...} } }

// Handle request
{ event: 'classroom:handleRequest', data: { requestId: '...', action: 'approve' } }
```

## Sử dụng

### Server (server.js)
```javascript
const classroomControlModule = require('./modules/classroom-control');
const classroomControl = classroomControlModule.init(io, roomManager);

// Sau khi socket join
classroomControl.registerSocket(socket, roomCode, room);
```

### Teacher (teacher.html)
```javascript
// Load module
await window.loadClassroomControl();

// Init
ClassroomControlTeacher.init(socket);
```

### Student (student-socket.js)
```javascript
// Load module
await window.loadClassroomControl();

// Init
ClassroomControlStudent.init(socket);
```

## UI

### Teacher UI
- Floating button ở góc phải dưới màn hình
- Click để mở panel điều khiển
- Badge hiển thị số request pending

### Student UI
- Floating button ở góc trái dưới để gửi request
- Lock overlay khi bị khóa màn hình
- Toast notifications cho tin nhắn

## Mở rộng

Module được thiết kế để dễ mở rộng thêm tính năng:

1. **Screen Capture**: Thêm command `REQUEST_SCREENSHOT`
2. **Block Apps**: Thêm command `BLOCK_APPS` với danh sách apps
3. **Activity Log**: Ghi log hoạt động học sinh
4. **Group Control**: Điều khiển theo nhóm

## Tương thích

- Tích hợp với hệ thống hiện tại không ảnh hưởng hoạt động cũ
- Lazy loading - chỉ load khi cần
- Không bắt buộc - có thể disable hoàn toàn
