const express = require('express');
const http = require('http');
const https = require('https');
const os = require('os');
const socketIo = require('socket.io');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const axios = require('axios');
const multer = require('multer');
const compression = require('compression');
const XLSX = require('xlsx');
const { PDFDocument } = require('pdf-lib');
const pdfParse = require('pdf-parse');
const { Document, Packer, Paragraph } = require('docx');
const { getAiMode, generateSlidesViaAI } = require('./modules/ai-slide-generator/ai-provider');
const roomManager = require('./modules/room-manager');
const adminManager = require('./modules/admin-manager');
const StudentSessionManager = require('./modules/student-session-manager');
// DISABLED: ClassroomControl tạm vô hiệu để debug black screen
// const classroomControlModule = require('./modules/classroom-control');

const app = express();
const SERVER_BOOT_TS = Date.now();
const server = http.createServer(app);

// ============ HTTPS SELF-SIGNED CERT ============
const CERT_DIR = path.join(__dirname, 'data', '_certs');
const CERT_KEY = path.join(CERT_DIR, 'key.pem');
const CERT_FILE = path.join(CERT_DIR, 'cert.pem');
let httpsServer = null;
let httpsPort = 0;

async function ensureSelfSignedCert() {
  if (fs.existsSync(CERT_KEY) && fs.existsSync(CERT_FILE)) return true;
  try {
    if (!fs.existsSync(CERT_DIR)) fs.mkdirSync(CERT_DIR, { recursive: true });
    const selfsigned = require('selfsigned');
    const ip = getServerIP();
    const pems = await selfsigned.generate([{ name: 'commonName', value: 'baigiang' }], {
      days: 365, algorithm: 'sha256',
      extensions: [{ name: 'subjectAltName', altNames: [
        { type: 7, ip: ip }, { type: 7, ip: '127.0.0.1' }, { type: 2, value: 'localhost' }
      ]}]
    });
    fs.writeFileSync(CERT_KEY, pems.private);
    fs.writeFileSync(CERT_FILE, pems.cert);
    console.log('🔒 Đã tạo chứng chỉ SSL tự ký (self-signed cert)');
    return true;
  } catch (e) {
    console.warn('⚠️ Không tạo được SSL cert:', e.message);
    return false;
  }
}

function startHttpsServer(port) {
  if (!fs.existsSync(CERT_KEY) || !fs.existsSync(CERT_FILE)) return;
  try {
    const opts = { key: fs.readFileSync(CERT_KEY), cert: fs.readFileSync(CERT_FILE) };
    httpsServer = https.createServer(opts, app);
    // Gắn Socket.IO vào HTTPS server (dùng chung io instance)
    io.attach(httpsServer);
    httpsPort = port + 443 - 80; // VD: 3000 → 3443, 3002 → 3445
    httpsServer.listen(httpsPort, '0.0.0.0', () => {
      console.log(`🔒 HTTPS server: https://0.0.0.0:${httpsPort}`);
    });
    httpsServer.on('error', (e) => {
      if (e.code === 'EADDRINUSE') {
        httpsPort = port + 1443;
        httpsServer.listen(httpsPort, '0.0.0.0', () => {
          console.log(`🔒 HTTPS server (fallback): https://0.0.0.0:${httpsPort}`);
        });
      } else {
        console.warn('⚠️ HTTPS server lỗi:', e.message);
        httpsPort = 0;
      }
    });
  } catch (e) {
    console.warn('⚠️ Không khởi động được HTTPS:', e.message);
    httpsPort = 0;
  }
}

// Tối ưu Socket.IO cho chế độ lazy connection
const io = socketIo(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
  // Tăng ping interval để giảm tải network
  pingInterval: 25000, // 25 giây (mặc định 25000)
  pingTimeout: 60000,  // 60 giây timeout (mặc định 20000) - cho phép idle lâu hơn
  // Cho phép upgrade từ polling sang websocket
  transports: ['websocket', 'polling'],
  // Giảm buffer size để tiết kiệm memory
  maxHttpBufferSize: 1e6 // 1MB
});

// Server state
let currentSlide = 0;
let currentSlideMeta = { slideId: null, slideType: null }; // best-effort: set by teacher navigate
let questionSlideStartTimes = {}; // { [slideNumber]: ISOString } mốc bắt đầu trả lời gần nhất cho từng slide
let currentTeachMode = null; // 'device' | 'no-device' | null - chế độ giảng dạy hiện tại
let connectedClients = [];
let students = [];
let teacherSocket = null;
let teacherSockets = new Set();
let paintStudentsEnabled = false;

// Khởi tạo Student Session Manager
const studentSessionManager = new StudentSessionManager(io);
studentSessionManager.setReferences({ students, roomManager });

// DISABLED: ClassroomControl tạm vô hiệu để debug black screen
// const classroomControl = classroomControlModule.init(io, roomManager);

// Cache danh sách học sinh từ file Excel (để kiểm tra mật khẩu)
let studentExcelCache = { students: [], classes: [], loadedAt: null };
const AI_AVATAR_SOURCE_DIRS = Array.from(new Set([
  path.join(__dirname, 'icon'),
  path.join(process.env.USERPROFILE || os.homedir(), 'Downloads'),
  'C:\\Users\\riahd\\Downloads'
].filter(Boolean)));

// Hàm load danh sách học sinh từ Excel vào cache
function loadStudentExcelCache() {
  try {
    const excelFilePath = path.join(__dirname, 'data', 'danhsachhocsinh.xlsx');
    if (!fs.existsSync(excelFilePath)) {
      console.log('📋 Không tìm thấy file danhsachhocsinh.xlsx');
      return;
    }
    
    const workbook = XLSX.readFile(excelFilePath);
    if (!workbook.SheetNames.includes('danhsachhocsinh')) {
      console.log('📋 Không tìm thấy sheet "danhsachhocsinh"');
      return;
    }
    
    const worksheet = workbook.Sheets['danhsachhocsinh'];
    const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
    
    const studentList = [];
    const classSet = new Set();
    
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (row.length >= 2) {
        const lop = row[0] ? String(row[0]).trim() : '';
        const ten = row[1] ? String(row[1]).trim() : '';
        const pwd = row[2] ? String(row[2]).trim() : '';
        
        if (lop && ten) {
          studentList.push({ lop, ten, pwd });
          classSet.add(lop);
        }
      }
    }
    
    studentExcelCache = {
      students: studentList,
      classes: Array.from(classSet).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })),
      loadedAt: new Date().toISOString()
    };
    
    console.log(`✅ Đã cache ${studentList.length} học sinh từ Excel`);
  } catch (error) {
    console.error('❌ Lỗi load danh sách học sinh:', error.message);
  }
}

// Hàm tìm học sinh trong cache Excel
function findStudentInExcel(name, className) {
  if (!studentExcelCache.students.length) return null;
  
  const nameNorm = String(name || '').trim().toLowerCase();
  const classNorm = String(className || '').trim().toLowerCase();
  
  return studentExcelCache.students.find(s => {
    const sName = s.ten.toLowerCase();
    const sClass = s.lop.toLowerCase();
    
    if (classNorm) {
      return sName === nameNorm && sClass === classNorm;
    }
    return sName === nameNorm;
  });
}

// Hàm kiểm tra mật khẩu học sinh
function validateStudentPassword(name, className, password) {
  const student = findStudentInExcel(name, className);
  
  if (!student) {
    // Không tìm thấy trong danh sách -> cho phép đăng nhập tự do
    return { valid: true, freeMode: true };
  }
  
  // Học sinh có trong danh sách
  if (!student.pwd && student.pwd !== 0) {
    // Không có mật khẩu -> không cần kiểm tra
    return { valid: true, student };
  }
  
  // Có mật khẩu -> phải nhập đúng (so sánh dạng string)
  const pwdInput = String(password || '').trim();
  const pwdExpected = String(student.pwd).trim();
  
  console.log(`🔐 [DEBUG] Validate password for "${name}": input="${pwdInput}" expected="${pwdExpected}" match=${pwdInput === pwdExpected}`);
  
  if (pwdInput === pwdExpected) {
    return { valid: true, student };
  }
  
  return { valid: false, error: 'Sai mật khẩu', requirePassword: true };
}

  function listAvailableAiAvatarFiles() {
    const files = [];
    const seen = new Set();

    AI_AVATAR_SOURCE_DIRS.forEach((dirPath) => {
      try {
        if (!dirPath || !fs.existsSync(dirPath)) return;
        const entries = fs.readdirSync(dirPath, { withFileTypes: true })
          .filter((entry) => entry.isFile() && /^(1.*\.(jpg|jpeg)|HS\s*\(\d+\)\.(png|jpg|jpeg))$/i.test(entry.name))
          .sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));

        entries.forEach((entry) => {
          const lowerName = entry.name.toLowerCase();
          if (seen.has(lowerName)) return;
          seen.add(lowerName);
          files.push({
            name: entry.name,
            fullPath: path.join(dirPath, entry.name)
          });
        });
      } catch (_) {}
    });

    return files;
  }

  function resolveAiAvatarFile(fileName) {
    const baseName = path.basename(String(fileName || '').trim());
    if (!baseName) return null;
    return listAvailableAiAvatarFiles().find((file) => file.name.toLowerCase() === baseName.toLowerCase()) || null;
  }

  function buildAiAvatarCatalog() {
    return listAvailableAiAvatarFiles().map((file, index) => ({
      id: `ai-avatar-${index + 1}`,
      fileName: file.name,
      label: path.parse(file.name).name.replace(/^HS\s*\((\d+)\)$/, 'Nhân vật $1'),
      url: `/api/student-avatars/file/${encodeURIComponent(file.name)}`
    }));
  }

  function resolveStudentAvatarSelection(fileName) {
    const match = resolveAiAvatarFile(fileName);
    if (!match) {
      return { fileName: '', url: '' };
    }
    return {
      fileName: match.name,
      url: `/api/student-avatars/file/${encodeURIComponent(match.name)}`
    };
  }
let rosterState = { active: false, className: '', roster: [], groups: [] }; // { active, className, roster:[{id,name}], groups:[{name,members}] }
let noDeviceScores = {}; // { rosterId: { score, correct, wrong, studentName } } - điểm cho mode no-device
const controlTokens = new Map(); // token -> { lessonPath, lessonTitle, createdAt, expiresAt }
let currentControlToken = null; // Token hiện tại cho bài giảng đang mở

// SlideInfor (type: info/masterinfor) multi-page state (teacher -> students)
// { [slideNumber: string]: number }
let infoPageIndexBySlide = Object.create(null);

// SlideInfor drag state (teacher -> students)
// { [slideNumber: string]: { [elId: string]: { x:number, y:number, ts:number } } }
let slideInforDragStateBySlide = Object.create(null);

function normalizeSlideMetaFromNavigate(data) {
  try {
    const slideId = String(data?.slideId || '').trim();
    const slideType = String(data?.slideType || '').trim();
    return {
      slideId: slideId || null,
      slideType: slideType || null
    };
  } catch (_) {
    return { slideId: null, slideType: null };
  }
}

function buildSyncSlidePayload(extra) {
  const base = { 
    slideNumber: currentSlide, // Đổi tên để nhất quán
    slideIndex: currentSlide,  // Giữ lại để tương thích ngược
    teachMode: currentTeachMode || 'device',
    lessonPath: currentLesson?.path || null,
    lessonTitle: currentLesson?.title || null
  };
  try {
    const pi = Number(infoPageIndexBySlide[String(currentSlide)]);
    if (Number.isFinite(pi) && pi >= 0) base.infoPageIndex = pi;
  } catch (_) {}
  return Object.assign(base, currentSlideMeta, (extra && typeof extra === 'object') ? extra : null);
}

function markQuestionSlideStart(slideNumber, startedAtIso) {
  const num = Number(slideNumber);
  if (!Number.isFinite(num) || num <= 0) return;
  questionSlideStartTimes[num] = String(startedAtIso || new Date().toISOString());
}

// ===== Media Quiz Cues (questions at media timestamps) =====
// Stored per-lesson runtime (not persisted into lesson JS file by default).
let mediaQuizCuesBySlide = {}; // { [slideNumber: string]: Array<Cue> }
let mediaQuizAnswersByCueId = {}; // { [cueId: string]: { [studentName]: AnswerRecord } }

// Latest teacher video playback state (for sync to students)
let currentVideoSyncState = null;

// Latest teacher YouTube playback state (for sync to students)
let currentYoutubeSyncState = null;

// Latest leaderboard payload (optional replay on join)
let currentLeaderboardPayload = null;

// Latest peergrade popup state (for sync to late-joining students)
let currentPeergradePopupState = null;

// Screen capture allowed state (giáo viên cho phép học sinh chụp/quay màn hình)
let screenCaptureAllowedState = { allowed: false, slideNumber: 0 };

// Raise hand enabled state (giáo viên cho phép học sinh dơ tay)
let raiseHandEnabled = false;

function isTeacherSocketId(socketId) {
  const sid = String(socketId || '').trim();
  if (!sid) return false;
  if (teacherSocket && sid === teacherSocket) return true;
  try {
    return teacherSockets instanceof Set ? teacherSockets.has(sid) : false;
  } catch {
    return false;
  }
}

/**
 * Broadcast event chỉ cho teacher và học sinh đã join (có mã hợp lệ)
 * Học sinh chưa nhập mã sẽ KHÔNG nhận được event này
 */
function broadcastToJoinedSockets(eventName, payload) {
  try {
    // Gửi cho tất cả teacher sockets
    for (const tsId of teacherSockets) {
      try {
        const sock = io.sockets.sockets.get(tsId);
        if (sock) sock.emit(eventName, payload);
      } catch (_) {}
    }
    
    // Gửi cho học sinh đã join (hasJoinedLesson = true)
    for (const st of students) {
      try {
        if (!st || !st.id || st.online === false) continue;
        if (!st.hasJoinedLesson) continue; // Bỏ qua học sinh chưa nhập mã
        const sock = io.sockets.sockets.get(st.id);
        if (sock) sock.emit(eventName, payload);
      } catch (_) {}
    }
  } catch (e) {
    console.warn('broadcastToJoinedSockets error:', e.message);
  }
}

const AUTO_REVEAL_QUESTION_TYPES = new Set([
  'choice', 'multiple', 'boolean', 'fill', 'fillkeotha', 'sort',
  'fillblank', 'sapxepcau', 'ghepnoi', 'ghephinh'
]);

function compareRankingByCorrectAndTime(a, b) {
  const correctA = Number(a?.correct ?? (a?.isCorrect ? 1 : 0)) || 0;
  const correctB = Number(b?.correct ?? (b?.isCorrect ? 1 : 0)) || 0;
  const dc = correctB - correctA;
  if (dc !== 0) return dc;

  const taRaw = Number(a?.rankTimeMs);
  const tbRaw = Number(b?.rankTimeMs);
  const ta = Number.isFinite(taRaw)
    ? taRaw
    : (() => {
        const ms = Date.parse(String(a?.submittedAt || a?.finishedAt || a?.timestamp || ''));
        return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
      })();
  const tb = Number.isFinite(tbRaw)
    ? tbRaw
    : (() => {
        const ms = Date.parse(String(b?.submittedAt || b?.finishedAt || b?.timestamp || ''));
        return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
      })();
  const dt = ta - tb;
  if (dt !== 0) return dt;

  const ds = (Number(b?.score10 ?? b?.score ?? 0) || 0) - (Number(a?.score10 ?? a?.score ?? 0) || 0);
  if (ds !== 0) return ds;

  return String(a?.name || '').localeCompare(String(b?.name || ''), 'vi');
}

function getJoinedParticipantRecordsForCurrentLesson() {
  const out = [];
  const seen = new Set();
  const currentLessonPath = String(currentLesson?.path || '').trim();

  (students || []).forEach((student) => {
    if (!student || student.online === false || !student.hasJoinedLesson) return;
    if (currentLessonPath && student.joinedLessonPath && String(student.joinedLessonPath).trim() !== currentLessonPath) return;

    if (student.isGroup && Array.isArray(student.groupMembers) && student.groupMembers.length > 0) {
      student.groupMembers.forEach((memberInfo) => {
        const member = splitGroupMemberInfo(memberInfo, student.class);
        const memberName = String(member?.name || '').trim();
        if (!memberName) return;
        const key = normalizeRosterNameKey(memberName);
        if (!key || seen.has(key)) return;
        seen.add(key);
        out.push({
          name: memberName,
          className: String(member?.class || student.class || '').trim(),
          groupName: String(student.name || '').trim(),
          groupMembers: Array.isArray(student.groupMembers) ? student.groupMembers.slice() : [],
          deviceName: String(student.name || '').trim()
        });
      });
      return;
    }

    const studentName = String(student.name || '').trim();
    const key = normalizeRosterNameKey(studentName);
    if (!studentName || !key || seen.has(key)) return;
    seen.add(key);
    out.push({
      name: studentName,
      className: String(student.class || '').trim(),
      groupName: '',
      groupMembers: [],
      deviceName: studentName
    });
  });

  return out;
}

function buildSlideRankingFromServerState(slideNumber) {
  const num = Number(slideNumber);
  const participants = getJoinedParticipantRecordsForCurrentLesson();
  const rows = [];

  participants.forEach((participant) => {
    const answer = studentAnswers?.[participant.name]?.[num];
    if (!answer || typeof answer !== 'object') return;

    const submittedAt = String(answer.submittedAt || '').trim();
    const rankTimeMs = (() => {
      const ms = Date.parse(submittedAt);
      return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
    })();

    rows.push({
      name: participant.name,
      class: participant.className,
      groupName: participant.groupName,
      groupMembers: participant.groupMembers,
      deviceName: participant.deviceName,
      isCorrect: !!answer.isCorrect,
      correct: answer.isCorrect ? 1 : 0,
      wrong: answer.isCorrect ? 0 : 1,
      answer: answer.answer,
      timestamp: String(answer.timestamp || '').trim(),
      submittedAt: submittedAt || null,
      responseTimeMs: Number.isFinite(Number(answer.responseTimeMs)) ? Number(answer.responseTimeMs) : null,
      points: Number.isFinite(Number(answer.points)) ? Number(answer.points) : null,
      pointsAwarded: Number.isFinite(Number(answer.pointsAwarded)) ? Number(answer.pointsAwarded) : null,
      score: Number.isFinite(Number(answer.score)) ? Number(answer.score) : null,
      rankTimeMs
    });
  });

  rows.sort(compareRankingByCorrectAndTime);

  const resultsByParticipantName = Object.create(null);
  const resultsByStudentName = Object.create(null);

  rows.forEach((row, index) => {
    row.rankPosition = index + 1;
    const base = {
      isCorrect: !!row.isCorrect,
      rankPosition: row.rankPosition,
      submittedAt: row.submittedAt,
      responseTimeMs: row.responseTimeMs,
      points: row.points,
      pointsAwarded: row.pointsAwarded,
      score: row.score,
      className: row.class,
      groupName: row.groupName,
      answer: row.answer,
      timestamp: row.timestamp
    };

    resultsByParticipantName[row.name] = base;

    const deviceName = String(row.deviceName || row.name || '').trim();
    if (!deviceName) return;
    if (!resultsByStudentName[deviceName] || row.rankPosition < resultsByStudentName[deviceName].rankPosition) {
      resultsByStudentName[deviceName] = base;
    }
  });

  return {
    rows,
    resultsByParticipantName,
    resultsByStudentName,
    participantCount: participants.length,
    answeredCount: rows.length,
    correctCount: rows.filter((row) => row.isCorrect).length
  };
}

function revealAnswersForSlide(slideNumber, options = {}) {
  const num = Number(slideNumber);
  if (!Number.isFinite(num) || num <= 0) return null;

  recalculateAutoScorePointsForSlide(num).forEach((name) => emitStudentStatsUpdateByName(name));

  const ranking = buildSlideRankingFromServerState(num);
  const slideAnswers = Object.create(null);
  ranking.rows.forEach((row) => {
    slideAnswers[row.name] = {
      answer: row.answer,
      isCorrect: !!row.isCorrect,
      timestamp: row.timestamp,
      submittedAt: row.submittedAt,
      rankPosition: row.rankPosition,
      className: row.class,
      isGroup: !!row.groupName,
      groupName: row.groupName,
      groupMembers: row.groupMembers || []
    };
  });

  if (teacherSocket) {
    io.to(teacherSocket).emit('answersRevealed', {
      slideNumber: num,
      allAnswers: slideAnswers,
      rankings: ranking.rows,
      autoRevealed: !!options.autoRevealed,
      answeredCount: ranking.answeredCount,
      participantCount: ranking.participantCount,
      correctCount: ranking.correctCount
    });

    io.to(teacherSocket).emit('slideStats', {
      slideNumber: num,
      correctCount: ranking.correctCount,
      totalCount: ranking.answeredCount,
      participantCount: ranking.participantCount
    });

    students.forEach((student) => {
      io.to(teacherSocket).emit('studentStatsUpdate', {
        name: student.name,
        score: student.score,
        correct: student.correct,
        wrong: student.wrong
      });
    });
  }

  const showPayload = {
    slideNumber: num,
    autoRevealed: !!options.autoRevealed,
    answeredCount: ranking.answeredCount,
    participantCount: ranking.participantCount,
    correctCount: ranking.correctCount,
    rankings: ranking.rows,
    resultsByStudentName: ranking.resultsByStudentName
  };
  if (options.modelAnswer) showPayload.modelAnswer = options.modelAnswer;
  if (options.message) showPayload.message = options.message;

  broadcastToJoinedSockets('showAnswerResult', showPayload);
  return showPayload;
}

function maybeAutoRevealSlideAfterSubmission(slideNumber, questionType) {
  const num = Number(slideNumber);
  const qType = String(questionType || '').trim().toLowerCase();
  if (!Number.isFinite(num) || num <= 0 || !AUTO_REVEAL_QUESTION_TYPES.has(qType)) return false;

  const participants = getJoinedParticipantRecordsForCurrentLesson();
  if (!participants.length) return false;

  const allAnswered = participants.every((participant) => !!studentAnswers?.[participant.name]?.[num]);
  if (!allAnswered) return false;

  revealAnswersForSlide(num, {
    autoRevealed: true,
    // message: 'Tất cả học sinh đã trả lời. Hệ thống tự động công bố đáp án.'
  });
  return true;
}

let currentLesson = null; // Lưu thông tin bài giảng hiện tại
let currentLessonRev = Date.now(); // Cache-busting token for current lesson contents
let currentLessonCode = null; // Mã bài giảng để học sinh tham gia
let lessonJoinLocked = false; // Khóa không cho học sinh tham gia
let pendingJoinRequests = new Map(); // Map<requestId, { socketId, name, class, isGroup, groupMembers, timestamp }>
let studentAnswers = {}; // Lưu đáp án học sinh: { studentName: { questionNumber: { answer, isCorrect, timestamp } } }

// Tạo mã bài giảng ngẫu nhiên 6 chữ số
function generateLessonCode() {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += Math.floor(Math.random() * 10);
  }
  return code;
}

// ===== PERSIST CURRENT LESSON STATE (survive server restart) =====
const CURRENT_LESSON_STATE_PATH = path.join(__dirname, 'data', '_current_lesson_state.json');

function resolveSavedCurrentLessonState(state) {
  try {
    const rawPath = String(state?.path || '').trim();
    const normalizedPath = rawPath.replace(/\\/g, '/');
    const resolvedFullPath = normalizedPath ? getLessonFullPathFromAnyPath(normalizedPath) : null;
    if (resolvedFullPath && fs.existsSync(resolvedFullPath)) {
      return {
        path: normalizedPath,
        fullPath: resolvedFullPath,
        upgradedFromLegacy: false
      };
    }

    const wantedTitle = String(state?.title || '').trim().toLowerCase();
    let bestMatch = null;

    function scanRuntimeDirs(dirPath) {
      if (!dirPath || !fs.existsSync(dirPath)) return;
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      entries.forEach((entry) => {
        const entryPath = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
          scanRuntimeDirs(entryPath);
          return;
        }
        if (!entry.isFile() || entry.name !== '_runtime.json') return;

        try {
          const runtime = JSON.parse(fs.readFileSync(entryPath, 'utf8'));
          if (!runtime || typeof runtime !== 'object' || runtime.endedAt) return;
          const runtimeLessonPath = String(runtime.lessonPath || '').trim();
          if (!runtimeLessonPath) return;
          const runtimeTitle = String(runtime.lessonTitle || '').trim().toLowerCase();
          if (wantedTitle && runtimeTitle && runtimeTitle !== wantedTitle) return;

          const candidateFullPath = getLessonFullPathFromAnyPath(runtimeLessonPath);
          if (!candidateFullPath || !fs.existsSync(candidateFullPath)) return;

          const sortTime = Date.parse(String(runtime.lastUpdatedAt || runtime.startedAt || '')) || 0;
          if (!bestMatch || sortTime > bestMatch.sortTime) {
            bestMatch = {
              path: runtimeLessonPath.replace(/\\/g, '/'),
              fullPath: candidateFullPath,
              sortTime
            };
          }
        } catch (_) {}
      });
    }

    scanRuntimeDirs(path.join(__dirname, 'data'));
    if (!bestMatch) return null;

    return {
      path: bestMatch.path,
      fullPath: bestMatch.fullPath,
      upgradedFromLegacy: true
    };
  } catch (_) {
    return null;
  }
}

function saveCurrentLessonState() {
  try {
    if (!currentLesson || !currentLesson.path) {
      // No lesson loaded - clear the state file
      if (fs.existsSync(CURRENT_LESSON_STATE_PATH)) {
        fs.unlinkSync(CURRENT_LESSON_STATE_PATH);
      }
      return;
    }
    const state = {
      path: currentLesson.path,
      title: currentLesson.title || '',
      savedAt: new Date().toISOString()
    };
    fs.writeFileSync(CURRENT_LESSON_STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
  } catch (e) {
    console.warn('⚠️ Không thể lưu current lesson state:', e.message);
  }
}

function restoreCurrentLessonState() {
  try {
    if (!fs.existsSync(CURRENT_LESSON_STATE_PATH)) return false;
    const raw = fs.readFileSync(CURRENT_LESSON_STATE_PATH, 'utf8');
    const state = JSON.parse(raw);
    if (!state || !state.path) return false;

    const resolvedState = resolveSavedCurrentLessonState(state);
    if (!resolvedState || !resolvedState.path || !resolvedState.fullPath) {
      console.log('⚠️ Bài giảng đã lưu không còn tồn tại:', state.path);
      return false;
    }

    currentLesson = { path: resolvedState.path, title: state.title || '' };
    currentLessonRev = Date.now();

    if (resolvedState.upgradedFromLegacy && String(state.path || '').trim() !== currentLesson.path) {
      console.log('🛠️ Nâng cấp current lesson state từ đường dẫn cũ:', state.path, '->', currentLesson.path);
      saveCurrentLessonState();
    }
    
    // Tạo mã bài giảng mới nếu chưa có
    if (!currentLessonCode) {
      currentLessonCode = generateLessonCode();
      console.log('🔑 Tạo mã bài giảng mới:', currentLessonCode);
    }
    
    // Cập nhật reference cho StudentSessionManager
    studentSessionManager.setReferences({ 
      currentLesson, 
      currentLessonCode, 
      currentLessonRev 
    });
    
    // Try to restore runtime state (studentAnswers, etc)
    if (tryRestoreRuntimeStateForLesson(resolvedState.fullPath)) {
      console.log('✅ Đã khôi phục bài giảng và dữ liệu học sinh:', currentLesson.title || currentLesson.path);
    } else {
      console.log('✅ Đã khôi phục bài giảng (không có dữ liệu cũ):', currentLesson.title || currentLesson.path);
    }
    return true;
  } catch (e) {
    console.warn('⚠️ Không thể khôi phục current lesson state:', e.message);
    return false;
  }
}

function bumpLessonRevAndBroadcastIfCurrent(lessonPath) {
  try {
    const lp = String(lessonPath || '').trim();
    if (!lp) return;
    if (!currentLesson || !currentLesson.path) return;
    if (String(currentLesson.path) !== lp) return;

    currentLessonRev = Date.now();
    // Không emit loadLesson nữa - học sinh phải nhập mã để tham gia
    // Chỉ thông báo cho học sinh đã tham gia về thay đổi
    io.emit('lessonUpdated', {
      lessonPath: currentLesson.path,
      lessonTitle: currentLesson.title,
      rev: currentLessonRev
    });
  } catch (_) {}
}

// ===== Master câu hỏi WebGame (iframe-based games) =====
function isWebMasterGameType(gameType) {
  const gt = String(gameType || '');
  return gt.startsWith('web:');
}

function expandStudentToIndividuals(student) {
  if (!student || typeof student !== 'object') return [];
  if (student.isGroup && Array.isArray(student.groupMembers) && student.groupMembers.length > 0) {
    return student.groupMembers
      .map((mi) => splitGroupMemberInfo(mi, student.class))
      .filter((p) => p && p.name);
  }
  const name = String(student.name || '').trim();
  if (!name) return [];
  return [{ name, class: String(student.class || '').trim() }];
}

function buildWebMasterScoresArray(masterGame) {
  const map = masterGame?.web?.scoresByName || {};
  const arr = Object.keys(map).map((name) => {
    const v = map[name] || {};
    return {
      name,
      class: v.class || '',
      score: Number(v.score || 0),
      submittedAt: v.submittedAt || null
    };
  });
  arr.sort((a, b) => {
    const ds = (Number(b.score || 0) - Number(a.score || 0));
    if (ds !== 0) return ds;
    const ta = a.submittedAt ? Date.parse(a.submittedAt) : 0;
    const tb = b.submittedAt ? Date.parse(b.submittedAt) : 0;
    if (ta && tb && ta !== tb) return ta - tb;
    return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
  });
  return arr;
}

function buildWebGameQuestionPackFromLesson(lessonFullPath, masterSlideNumber) {
  const ms = Number(masterSlideNumber);
  if (!lessonFullPath || !Number.isFinite(ms) || ms <= 0) return { success: false, error: 'invalid' };

  const masterObj = getSlideObjectBySlideNumber(lessonFullPath, ms);
  if (!masterObj || String(masterObj.type || '') !== 'master') return { success: false, error: 'not_master' };

  const gameType = String(masterObj.gameType || 'race');
  const built = buildMasterChildren(lessonFullPath, ms);
  const childSlideNumbers = Array.isArray(built?.childSlideNumbers) ? built.childSlideNumbers : [];

  const questions = [];
  childSlideNumbers.forEach((sn) => {
    const s = getSlideObjectBySlideNumber(lessonFullPath, sn);
    if (!s || typeof s !== 'object') return;
    const type = String(s.type || '').trim().toLowerCase();
    const text = (s.text != null) ? s.text : (s.content != null ? s.content : '');
    questions.push({
      slideNumber: sn,
      id: s.id || null,
      type,
      text,
      content: (s.content != null) ? s.content : s.text,
      options: s.options,
      answer: s.answer
    });
  });

  const mazeDifficulty = Number(masterObj.mazeDifficulty || 0) || 3;
  const config = { mazeDifficulty };

  // Participants list helps the game show expected players (optional).
  const participants = [];
  try {
    (students || [])
      .filter(s => s && s.online !== false)
      .forEach((s) => {
        expandStudentToIndividuals(s).forEach((p) => {
          const n = String(p.name || '').trim();
          if (!n) return;
          participants.push({ name: n, class: String(p.class || '').trim() });
        });
      });
  } catch (_) {}

  return {
    success: true,
    masterSlideNumber: ms,
    gameType,
    config,
    participants,
    questions
  };
}

// ===== LESSON SUMMARY (end-of-lesson leaderboard) =====
function splitGroupMemberInfo(memberInfo, fallbackClass) {
  const raw = String(memberInfo || '').trim();
  const name = raw.replace(/\s*\(.*\)/, '').trim();
  const m = raw.match(/\((.*?)\)/);
  const cls = (m && m[1]) ? String(m[1]).trim() : String(fallbackClass || '').trim();
  return { name, class: cls };
}

function formatDurationMs(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '';
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;
}

function getEntryActivityTimeMs(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const candidates = [
    entry.submittedAt,
    entry.source?.receivedAt,
    entry.returnedAt,
    entry.gradedAt,
    entry.timestamp
  ];
  for (const value of candidates) {
    const ms = Date.parse(String(value || ''));
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

function computeStudentTimingFromAnswers(studentName, fallbackFinishedAt) {
  const answers = (studentAnswers && studentAnswers[studentName] && typeof studentAnswers[studentName] === 'object')
    ? studentAnswers[studentName]
    : null;
  const sessionStartMs = Date.parse(String(activeScoreSession?.startedAt || ''));
  const marks = [];
  const responseTimes = [];

  if (answers) {
    Object.values(answers).forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const manual = isManualScoredEntry(entry);
      const gradedManual = manual && ((entry.graded === true) || (entry.score !== undefined && entry.score !== null && Number.isFinite(Number(entry.score))));
      if (manual && !gradedManual) return;
      const ms = getEntryActivityTimeMs(entry);
      if (Number.isFinite(ms)) marks.push(ms);
      const responseTimeMs = Number(entry?.responseTimeMs);
      if (Number.isFinite(responseTimeMs) && responseTimeMs >= 0) responseTimes.push(responseTimeMs);
    });
  }

  marks.sort((a, b) => a - b);

  const fallbackFinishedMs = Date.parse(String(fallbackFinishedAt || ''));
  const firstMs = marks.length ? marks[0] : null;
  const lastMs = Number.isFinite(fallbackFinishedMs)
    ? fallbackFinishedMs
    : (marks.length ? marks[marks.length - 1] : null);

  let timeSpentMs = null;
  if (responseTimes.length) {
    timeSpentMs = responseTimes.reduce((sum, value) => sum + value, 0);
  } else if (Number.isFinite(sessionStartMs) && Number.isFinite(lastMs) && lastMs >= sessionStartMs) {
    timeSpentMs = lastMs - sessionStartMs;
  } else if (Number.isFinite(firstMs) && Number.isFinite(lastMs) && lastMs >= firstMs) {
    timeSpentMs = lastMs - firstMs;
  }

  const rankTimeMs = Number.isFinite(timeSpentMs) && timeSpentMs >= 0
    ? timeSpentMs
    : (Number.isFinite(lastMs) ? lastMs : Number.POSITIVE_INFINITY);

  return {
    firstSubmittedAt: Number.isFinite(firstMs) ? new Date(firstMs).toISOString() : null,
    lastSubmittedAt: Number.isFinite(lastMs) ? new Date(lastMs).toISOString() : null,
    finishedAt: Number.isFinite(fallbackFinishedMs)
      ? new Date(fallbackFinishedMs).toISOString()
      : (Number.isFinite(lastMs) ? new Date(lastMs).toISOString() : null),
    timeSpentMs: Number.isFinite(timeSpentMs) ? timeSpentMs : null,
    timeSpentText: Number.isFinite(timeSpentMs) ? formatDurationMs(timeSpentMs) : '',
    rankTimeMs
  };
}

function normalizeLessonSummarySortMode(mode) {
  const raw = String(mode || '').trim().toLowerCase();
  if (raw === 'score' || raw === 'time' || raw === 'score_time') return raw;
  return 'score_time';
}

function getLessonSummaryScoreValue(item) {
  const score = Number(item?.score);
  if (Number.isFinite(score)) return score;
  const score10 = Number(item?.score10);
  return Number.isFinite(score10) ? score10 : 0;
}

function getLessonSummaryTimeValue(item) {
  const raw = Number(item?.timeSpentMs ?? item?.rankTimeMs);
  return Number.isFinite(raw) && raw >= 0 ? raw : Number.POSITIVE_INFINITY;
}

function compareLessonSummaryRankingByMode(a, b, sortMode) {
  const mode = normalizeLessonSummarySortMode(sortMode);
  const ds = getLessonSummaryScoreValue(b) - getLessonSummaryScoreValue(a);
  const dt = getLessonSummaryTimeValue(a) - getLessonSummaryTimeValue(b);
  const dc = (Number(b?.correct) || 0) - (Number(a?.correct) || 0);

  if (mode === 'time') {
    if (dt !== 0) return dt;
    if (ds !== 0) return ds;
    if (dc !== 0) return dc;
    return String(a?.name || '').localeCompare(String(b?.name || ''), 'vi');
  }

  if (mode === 'score') {
    if (ds !== 0) return ds;
    if (dc !== 0) return dc;
    return String(a?.name || '').localeCompare(String(b?.name || ''), 'vi');
  }

  if (ds !== 0) return ds;
  if (dt !== 0) return dt;
  if (dc !== 0) return dc;
  return String(a?.name || '').localeCompare(String(b?.name || ''), 'vi');
}

function buildLessonSummaryRankingFromServerState(sortMode = 'score_time') {
  const normalizedSortMode = normalizeLessonSummarySortMode(sortMode);
  const lessonFullPath = currentLesson?.path ? getLessonFullPathFromAnyPath(String(currentLesson.path)) : null;
  const totalPoints = lessonFullPath ? computeLessonTotalPoints(lessonFullPath) : 0;
  const out = [];
  (students || []).forEach((s) => {
    if (!s || !s.name) return;
    if (s.isGroup && Array.isArray(s.groupMembers) && s.groupMembers.length > 0) {
      s.groupMembers.forEach((mi) => {
        const p = splitGroupMemberInfo(mi, s.class);
        if (!p.name) return;
        const timing = computeStudentTimingFromAnswers(p.name, s.finishedAt || null);
        const rawScore = Number(s.score || 0);
        out.push({
          name: p.name,
          class: p.class,
          groupName: String(s.name || ''),
          score: rawScore,
          score10: totalPoints > 0 ? Number(((rawScore / totalPoints) * 10).toFixed(2)) : rawScore,
          correct: Number(s.correct || 0),
          wrong: Number(s.wrong || 0),
          finishedAt: timing.finishedAt,
          submittedAt: timing.lastSubmittedAt,
          timeSpentMs: timing.timeSpentMs,
          timeSpentText: timing.timeSpentText,
          rankTimeMs: timing.rankTimeMs,
          totalQuestions: s.totalQuestions || null,
          totalPoints,
          isFromGroup: true
        });
      });
      return;
    }

    const timing = computeStudentTimingFromAnswers(String(s.name || ''), s.finishedAt || null);
    const rawScore = Number(s.score || 0);
    out.push({
      name: String(s.name || ''),
      class: String(s.class || ''),
      groupName: '',
      score: rawScore,
      score10: totalPoints > 0 ? Number(((rawScore / totalPoints) * 10).toFixed(2)) : rawScore,
      correct: Number(s.correct || 0),
      wrong: Number(s.wrong || 0),
      finishedAt: timing.finishedAt,
      submittedAt: timing.lastSubmittedAt,
      timeSpentMs: timing.timeSpentMs,
      timeSpentText: timing.timeSpentText,
      rankTimeMs: timing.rankTimeMs,
      totalQuestions: s.totalQuestions || null,
      totalPoints,
      isFromGroup: false
    });
  });

  out.sort((a, b) => compareLessonSummaryRankingByMode(a, b, normalizedSortMode));

  return out.map((item, index) => ({
    ...item,
    rankPosition: index + 1,
    sortMode: normalizedSortMode
  }));
}

function buildLessonSummaryPayload(sortMode = 'score_time') {
  const normalizedSortMode = normalizeLessonSummarySortMode(sortMode);
  const ranking = buildLessonSummaryRankingFromServerState(normalizedSortMode);
  const total = ranking.length;
  const finished = ranking.filter(s => !!(s.finishedAt || s.submittedAt)).length;
  const unfinished = Math.max(0, total - finished);
  const totalScore10 = ranking.reduce((sum, s) => sum + (Number(s.score10 ?? s.score ?? 0) || 0), 0);
  const avgScore = total ? Number((totalScore10 / total).toFixed(2)) : 0;
  const passCount = ranking.filter(s => (Number(s.score10 ?? s.score ?? 0) || 0) >= 5).length;
  const passRate = total ? Math.round((passCount * 100) / total) : 0;
  const totalPoints = ranking.reduce((max, s) => Math.max(max, Number(s.totalPoints) || 0), 0);

  return {
    kind: 'lessonSummary',
    ts: Date.now(),
    sortMode: normalizedSortMode,
    lessonTitle: currentLesson?.title || '',
    lessonPath: currentLesson?.path || '',
    totalPoints,
    scoreScale: 10,
    stats: {
      totalStudents: total,
      finishedStudents: finished,
      unfinishedStudents: unfinished,
      avgScore,
      passRate
    },
    ranking
  };
}

function normalizeRosterNameKey(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function applyRosterToConnectedStudents() {
  try {
    if (!rosterState || !rosterState.active || !Array.isArray(rosterState.roster)) return;
    const map = new Map(rosterState.roster.map(r => [normalizeRosterNameKey(r.name), r.id]));
    students.forEach((s) => {
      if (!s || s.isGroup) return;
      const key = normalizeRosterNameKey(s.name);
      if (!key || !map.has(key)) return;
      s.rosterId = map.get(key);
      try { io.to(s.id).emit('rosterAssigned', { roster_id: s.rosterId }); } catch (_) {}
    });
  } catch (_) {}
}

function generateControlToken() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789abcdefghijkmnpqrstuvwxyz';
  let out = '';
  for (let i = 0; i < 16; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  return out;
}

function pruneControlTokens() {
  const now = Date.now();
  for (const [token, info] of controlTokens.entries()) {
    if (!info || (info.expiresAt && info.expiresAt < now)) controlTokens.delete(token);
  }
}

// ===== CHAT (teacher ↔ student) =====
// Per lessonPath: [{ id, ts, role, name, text }]
let chatHistoryByLesson = {};
const CHAT_MAX_MESSAGES = 200;

// Default: students cannot send messages until teacher unlocks.
// Per lessonKey: boolean (true = locked)
let chatLockedByLesson = {};

function getChatLessonKey() {
  const p = currentLesson?.path ? String(currentLesson.path) : '';
  return p || 'global';
}

function ensureChatLockInitialized(lessonKey) {
  const key = String(lessonKey || 'global');
  if (!Object.prototype.hasOwnProperty.call(chatLockedByLesson, key)) {
    chatLockedByLesson[key] = true; // default locked
  }
  return chatLockedByLesson[key];
}

function getChatLockedState(lessonKey) {
  const key = String(lessonKey || 'global');
  return !!ensureChatLockInitialized(key);
}

function setChatLockedState(lessonKey, locked) {
  const key = String(lessonKey || 'global');
  chatLockedByLesson[key] = !!locked;
  return chatLockedByLesson[key];
}

// ===== MINDMAP INTERACTIVE (teacher controls student button visibility) =====
let mindmapInteractiveEnabled = false; // default: student button hidden

function getMindmapInteractiveEnabled() {
  return !!mindmapInteractiveEnabled;
}

function setMindmapInteractiveEnabled(enabled) {
  mindmapInteractiveEnabled = !!enabled;
  return mindmapInteractiveEnabled;
}

// ===== CHAT ENABLE (teacher controls student chat button visibility) =====
let chatEnabled = false; // default: student chat hidden

function getChatEnabled() {
  return !!chatEnabled;
}

function setChatEnabled(enabled) {
  chatEnabled = !!enabled;
  return chatEnabled;
}

function normalizeChatText(raw) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim();
}

function getChatHistory(lessonPath) {
  const key = String(lessonPath || 'global');
  const arr = chatHistoryByLesson[key];
  return Array.isArray(arr) ? arr : [];
}

function appendChatMessage(lessonPath, msg) {
  const key = String(lessonPath || 'global');
  if (!chatHistoryByLesson[key]) chatHistoryByLesson[key] = [];
  chatHistoryByLesson[key].push(msg);
  if (chatHistoryByLesson[key].length > CHAT_MAX_MESSAGES) {
    chatHistoryByLesson[key].splice(0, chatHistoryByLesson[key].length - CHAT_MAX_MESSAGES);
  }
}

// ===== CHAT POLLS (True/False) =====
// Per lessonKey: { polls: { [pollId]: { id, type, title, correct, createdAtMs, answersByActor, savedAtMs } } }
let chatPollsByLesson = {};

function clampChatText(raw, maxLen) {
  const t = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const n = Math.max(1, Number(maxLen) || 200);
  return t.length > n ? t.slice(0, n) : t;
}

function getChatPollStore(lessonKey) {
  const key = String(lessonKey || 'global');
  if (!chatPollsByLesson[key]) chatPollsByLesson[key] = { polls: {} };
  return chatPollsByLesson[key];
}

function getChatStudentInfoBySocket(socket) {
  const st = students.find(s => s && s.id === socket.id);
  if (!st) return null;
  return {
    name: String(st.name || '').trim(),
    class: String(st.class || '').trim(),
    isGroup: !!st.isGroup
  };
}

function getChatActorKeyForSocket(socket) {
  if (isTeacherSocketId(socket.id)) return 'teacher';
  const info = getChatStudentInfoBySocket(socket);
  if (info && info.name) return `student:${info.name}`;
  return `sock:${socket.id}`;
}

function buildChatInitMessagesForSocket(socket, lessonKey) {
  const history = getChatHistory(lessonKey);
  if (!Array.isArray(history) || !history.length) return [];
  if (isTeacherSocketId(socket.id)) return history;

  const actorKey = getChatActorKeyForSocket(socket);
  const store = getChatPollStore(lessonKey);

  return history.map((m) => {
    if (!m || typeof m !== 'object') return m;
    const out = { ...m };
    if (out.poll && typeof out.poll === 'object') {
      const pid = String(out.poll.id || '').trim();
      const poll = pid ? (store.polls ? store.polls[pid] : null) : null;
      if (poll && poll.answersByActor && Object.prototype.hasOwnProperty.call(poll.answersByActor, actorKey)) {
        const a = poll.answersByActor[actorKey];
        if (a && typeof a.answer === 'boolean') out._pollAnswered = a.answer;
      }
    }
    return out;
  });
}

// ===== CLASS/KH?I GUARD (auto-logout mismatched students) =====
function parseKhoiFromLessonPathOrTitle(lessonPath, lessonTitle) {
  const s = `${String(lessonPath || '')} ${String(lessonTitle || '')}`;
  // Match "Kh?i 6", "Khoi 6" (case-insensitive). Accept separators like /, -, _.
  const m = s.match(/(?:kh\s*?i|khoi)\s*[-_\/]*\s*(\d{1,2})/i);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0 || n > 12) return null;
  return n;
}

function parseKhoiFromStudentClass(className) {
  const s = String(className || '').trim();
  if (!s) return null;
  // Common forms: "6A", "L?p 6A", "6", "Kh?i 6" ...
  const m = s.match(/(\d{1,2})/);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0 || n > 12) return null;
  return n;
}

function kickStudentsMismatchedLessonKhoi() {
  try {
    const lp = currentLesson?.path ? String(currentLesson.path) : '';
    const lt = currentLesson?.title ? String(currentLesson.title) : '';
    const lessonKhoi = parseKhoiFromLessonPathOrTitle(lp, lt);
    if (!lessonKhoi) return;

    for (const st of students) {
      try {
        if (!st || !st.id || st.online === false) continue;
        const studentKhoi = parseKhoiFromStudentClass(st.class);
        if (!studentKhoi) continue;
        if (studentKhoi === lessonKhoi) continue;

        const sock = io && io.sockets && io.sockets.sockets
          ? io.sockets.sockets.get(String(st.id))
          : null;
        if (sock) {
          try {
            sock.emit('loginError', {
              message: `Bài giảng hiện tại dành cho Khối ${lessonKhoi}. Tài khoản lớp "${String(st.class || '')}" không phù hợp, vui lòng đăng nhập lại đúng khối.`
            });
          } catch (_) {}
          // Delay disconnect to ensure message is sent
          setTimeout(() => {
            try { sock.disconnect(true); } catch (_) {}
          }, 500);
        }

        // Mark offline; disconnect handler (if any) can clean up further.
        st.online = false;
        st.lastSeen = new Date().toISOString();
      } catch (_) {}
    }

    // Update teacher list best-effort
    try { if (teacherSocket) io.to(teacherSocket).emit('studentList', students); } catch (_) {}
  } catch (_) {}
}
function getClientIpFromReq(req) {
  try {
    const xf = req?.headers?.['x-forwarded-for'];
    if (typeof xf === 'string' && xf.trim()) return xf.split(',')[0].trim();
    if (Array.isArray(xf) && xf.length) return String(xf[0] || '').trim();
    return String(req?.ip || req?.socket?.remoteAddress || '').trim();
  } catch {
    return '';
  }
}

function getClientIpFromSocket(socket) {
  try {
    const xf = socket?.handshake?.headers?.['x-forwarded-for'];
    if (typeof xf === 'string' && xf.trim()) return xf.split(',')[0].trim();
    if (Array.isArray(xf) && xf.length) return String(xf[0] || '').trim();
    return String(socket?.handshake?.address || socket?.conn?.remoteAddress || '').trim();
  } catch {
    return '';
  }
}

function buildSubmissionSourceFromReq(req) {
  const headers = req?.headers || {};
  return {
    via: 'http',
    ip: getClientIpFromReq(req),
    userAgent: String(headers['user-agent'] || ''),
    origin: String(headers['origin'] || ''),
    referer: String(headers['referer'] || headers['referrer'] || ''),
    receivedAt: new Date().toISOString(),
    lessonPath: currentLesson?.path ? String(currentLesson.path) : ''
  };
}

function buildSubmissionSourceFromSocket(socket) {
  const headers = socket?.handshake?.headers || {};
  return {
    via: 'socket',
    socketId: String(socket?.id || ''),
    ip: getClientIpFromSocket(socket),
    userAgent: String(headers['user-agent'] || ''),
    origin: String(headers['origin'] || ''),
    referer: String(headers['referer'] || headers['referrer'] || ''),
    transport: String(socket?.conn?.transport?.name || ''),
    receivedAt: new Date().toISOString(),
    lessonPath: currentLesson?.path ? String(currentLesson.path) : ''
  };
}

// ===== QUAN TÂM (WORDCLOUD) =====
// Per slide: { byStudent: { [studentName]: phrase }, counts: { [phrase]: count } }
let quanTamStateBySlide = {};

// ===== BÌNH CHỌN SAO (STAR VOTING) =====
// Per slide: { byStudent: { [studentName]: stars }, counts: { ["1"]:n,... }, totalVotes, avg, maxStars }
let starVoteStateBySlide = {};

// ===== MINDMAP (REVEAL STATE) =====
// Per slide: { [slideNumber]: step }
let mindmapRevealStateBySlide = {};
// ===== MINDMAP (VIEW STATE: PAN/ZOOM) =====
let mindmapViewStateBySlide = {};

function normalizeQuanTamText(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim();
}

function rebuildQuanTamCounts(slideNumber) {
  const key = String(slideNumber);
  const entry = quanTamStateBySlide[key];
  if (!entry) return {};
  const counts = {};
  Object.values(entry.byStudent || {}).forEach(v => {
    const t = normalizeQuanTamText(v);
    if (!t) return;
    counts[t] = (counts[t] || 0) + 1;
  });
  entry.counts = counts;
  return counts;
}

function getQuanTamInitPayload() {
  const bySlide = {};
  Object.keys(quanTamStateBySlide).forEach(k => {
    bySlide[k] = quanTamStateBySlide[k]?.counts || {};
  });
  return { bySlide };
}

function getStarVoteMaxStarsFromLesson(lessonFullPath, slideNumber) {
  try {
    const s = getSlideObjectBySlideNumber(lessonFullPath, slideNumber);
    if (!s || typeof s !== 'object') return 5;
    const t = String(s.type || '').toLowerCase();
    if (t !== 'binhchonsao') return 5;
    const ms = Number(s.maxStars);
    if (Number.isFinite(ms) && ms >= 3 && ms <= 5) return ms;
    return 5;
  } catch {
    return 5;
  }
}

function rebuildStarVoteStats(lessonFullPath, slideNumber) {
  const key = String(slideNumber);
  const entry = starVoteStateBySlide[key];
  if (!entry) return null;

  const maxStars = Number(entry.maxStars) || getStarVoteMaxStarsFromLesson(lessonFullPath, slideNumber) || 5;
  entry.maxStars = maxStars;

  const counts = {};
  for (let i = 1; i <= maxStars; i++) counts[String(i)] = 0;

  let sum = 0;
  let totalVotes = 0;
  Object.values(entry.byStudent || {}).forEach((v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return;
    if (n < 1 || n > maxStars) return;
    counts[String(n)] = (counts[String(n)] || 0) + 1;
    sum += n;
    totalVotes += 1;
  });

  entry.counts = counts;
  entry.totalVotes = totalVotes;
  entry.avg = totalVotes ? (sum / totalVotes) : 0;

  return { counts, totalVotes: entry.totalVotes, avg: entry.avg, maxStars };
}

function getStarVoteInitPayload(lessonFullPath) {
  const bySlide = {};
  Object.keys(starVoteStateBySlide).forEach((k) => {
    const slideNumber = Number(k);
    const entry = starVoteStateBySlide[k] || {};
    const maxStars = Number(entry.maxStars) || (slideNumber ? getStarVoteMaxStarsFromLesson(lessonFullPath, slideNumber) : 5) || 5;
    bySlide[k] = {
      counts: entry.counts || {},
      totalVotes: Number(entry.totalVotes) || 0,
      avg: typeof entry.avg === 'number' ? entry.avg : 0,
      maxStars
    };
  });
  return { bySlide };
}

// ===== SCORE PERSISTENCE (per lesson) =====
let activeScoreSession = null;
let autosaveTimer = null;
let runtimeSaveTimer = null;

function getRuntimeStateFilePathForScoresDir(scoresDir) {
  return path.join(scoresDir, '_runtime.json');
}

function writeRuntimeState() {
  const session = ensureScoreSession();
  if (!session) return;
  session.lastUpdatedAt = new Date().toISOString();
  const runtimePath = getRuntimeStateFilePathForScoresDir(session.scoresDir);
  const payload = {
    type: 'runtime',
    lessonPath: session.lessonPath,
    lessonTitle: session.lessonTitle,
    runNumber: session.runNumber,
    startedAt: session.startedAt,
    lastUpdatedAt: session.lastUpdatedAt,
    endedAt: null,
    // Core learning results
    studentAnswers: studentAnswers,
    // No-device mode scores
    noDeviceScores: noDeviceScores || {},
    // Useful teaching state (best-effort)
    currentSlide: Number(currentSlide) || 0,
    paintStudentsEnabled: !!paintStudentsEnabled,
    // Media quiz cues (timestamp-based popup questions)
    mediaQuizCuesBySlide: mediaQuizCuesBySlide,
    mediaQuizAnswersByCueId: mediaQuizAnswersByCueId
  };
  try {
    safeWriteJsonFile(runtimePath, payload);
  } catch (e) {
    console.warn('?? Kh�ng th? luu runtime state:', e.message);
  }
}

function scheduleRuntimeSave() {
  ensureScoreSession();
  if (runtimeSaveTimer) clearTimeout(runtimeSaveTimer);
  runtimeSaveTimer = setTimeout(() => {
    runtimeSaveTimer = null;
    writeRuntimeState();
  }, 600);
}

function persistActiveLessonStateNow() {
  try {
    if (runtimeSaveTimer) {
      clearTimeout(runtimeSaveTimer);
      runtimeSaveTimer = null;
    }
  } catch (_) {}
  try {
    if (autosaveTimer) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
  } catch (_) {}
  try { writeRuntimeState(); } catch (_) {}
  try { writeAutosave(); } catch (_) {}
}

function tryRestoreRuntimeStateForLesson(lessonFullPath) {
  try {
    if (!lessonFullPath) return false;
    const scoresDir = getScoresDirForLessonFullPath(lessonFullPath);
    const runtimePath = getRuntimeStateFilePathForScoresDir(scoresDir);
    const rt = safeReadJsonFile(runtimePath, null);
    if (!rt || typeof rt !== 'object') return false;

    // Only restore if it looks like an in-progress session for the same lesson.
    if (rt.endedAt) return false;
    if (rt.type && String(rt.type) !== 'runtime') return false;
    if (currentLesson?.path && rt.lessonPath && String(rt.lessonPath) !== String(currentLesson.path)) return false;

    const runNumber = Number(rt.runNumber) || null;
    const startedAt = String(rt.startedAt || '').trim();
    if (!runNumber || !startedAt) return false;

    const restoredAnswers = rt.studentAnswers;
    if (restoredAnswers && typeof restoredAnswers === 'object') {
      studentAnswers = restoredAnswers;
    }

    const restoredCues = rt.mediaQuizCuesBySlide;
    if (restoredCues && typeof restoredCues === 'object') {
      mediaQuizCuesBySlide = restoredCues;
    }

    const restoredCueAnswers = rt.mediaQuizAnswersByCueId;
    if (restoredCueAnswers && typeof restoredCueAnswers === 'object') {
      mediaQuizAnswersByCueId = restoredCueAnswers;
    }

    const restoredNoDeviceScores = rt.noDeviceScores;
    if (restoredNoDeviceScores && typeof restoredNoDeviceScores === 'object') {
      noDeviceScores = restoredNoDeviceScores;
    }

    activeScoreSession = {
      lessonPath: currentLesson?.path || rt.lessonPath || '',
      lessonTitle: currentLesson?.title || rt.lessonTitle || '',
      lessonFullPath,
      scoresDir,
      runNumber,
      startedAt,
      lastUpdatedAt: String(rt.lastUpdatedAt || new Date().toISOString()),
      resumedFromRuntime: true
    };

    console.log('✅ Đã khôi phục runtime state (bài làm/điểm) cho bài giảng:', activeScoreSession.lessonTitle || activeScoreSession.lessonPath);
    return true;
  } catch (e) {
    console.warn('⚠️ Không thể khôi phục runtime state:', e.message);
    return false;
  }
}

function getActivityJsonlPathForLessonPath(lessonPath) {
  try {
    const info = getLessonIdDirForLessonPath(lessonPath);
    if (!info) return null;
    const dir = path.join(info.idDir, 'activity');
    ensureDir(dir);
    return path.join(dir, 'activity.jsonl');
  } catch {
    return null;
  }
}

function appendLessonActivityRecord(lessonPath, record) {
  try {
    if (!lessonPath) return;
    const p = getActivityJsonlPathForLessonPath(lessonPath);
    if (!p) return;
    const obj = { ...record, lessonPath: String(lessonPath), at: new Date().toISOString() };
    fs.appendFileSync(p, JSON.stringify(obj) + '\n', 'utf8');
    persistActiveLessonStateNow();
  } catch (e) {
    console.warn('?? Kh�ng th? ghi activity:', e.message);
  }
}

// ===== MASTER CÂU HỎI GAME (race-to-finish) =====
let masterGame = null;

// ===== TEACHER CONTROLLED COUNTDOWN TIMER =====
let countdownTimer = {
  running: false,
  durationMs: 0,
  remainingMs: 0,
  endAtMs: 0,
  intervalId: null
};

function getCountdownPayload() {
  return {
    running: !!countdownTimer.running,
    durationMs: Number(countdownTimer.durationMs) || 0,
    remainingMs: Number(countdownTimer.remainingMs) || 0
  };
}

function broadcastCountdownState() {
  io.emit('timerState', getCountdownPayload());
}

function stopCountdownInterval() {
  if (countdownTimer.intervalId) {
    clearInterval(countdownTimer.intervalId);
    countdownTimer.intervalId = null;
  }
}

function startCountdownInterval() {
  stopCountdownInterval();
  countdownTimer.intervalId = setInterval(() => {
    if (!countdownTimer.running) return;
    const remaining = Math.max(0, Number(countdownTimer.endAtMs) - Date.now());
    countdownTimer.remainingMs = remaining;
    io.emit('timerTick', { remainingMs: remaining });
    if (remaining <= 0) {
      countdownTimer.running = false;
      countdownTimer.durationMs = 0;
      countdownTimer.endAtMs = 0;
      stopCountdownInterval();
      broadcastCountdownState();
    }
  }, 1000);
}

const MASTER_CHILD_AUTO_TYPES = new Set([
  'choice',
  'multiple',
  'boolean',
  'fill',
  'fillkeotha',
  'sort',
  'sapxepcau',
  'ghepnoi',
  'ghephinh',
  'info',
  'masterinfor'
]);

function safeLoadQuestionsDataFromFile(lessonFullPath) {
  try {
    if (!lessonFullPath || !fs.existsSync(lessonFullPath)) return null;
    const content = fs.readFileSync(lessonFullPath, 'utf8');
    const vm = require('vm');
    const sandbox = { window: { questionsData: [] } };
    vm.createContext(sandbox);
    vm.runInContext(content, sandbox, { timeout: 1000 });
    const data = sandbox.window.questionsData;
    return Array.isArray(data) ? data : null;
  } catch (e) {
    console.warn('⚠️ Không load được questionsData:', e.message);
    return null;
  }
}

function getSlideOffsetFromQuestionsData(qd) {
  return (Array.isArray(qd) && typeof qd[0] === 'string') ? 2 : 1;
}

function getSlideObjectBySlideNumber(lessonFullPath, slideNumber) {
  const qd = safeLoadQuestionsDataFromFile(lessonFullPath);
  if (!qd) return null;
  const offset = getSlideOffsetFromQuestionsData(qd);
  const qIdx = Number(slideNumber) - offset;
  if (Number.isNaN(qIdx)) return null;
  const raw = qd[offset - 1 + qIdx];
  if (!raw || typeof raw !== 'object') return null;
  return raw;
}

function buildMasterChildren(lessonFullPath, masterSlideNumber) {
  const qd = safeLoadQuestionsDataFromFile(lessonFullPath);
  if (!qd) return null;
  const offset = getSlideOffsetFromQuestionsData(qd);
  const masterObj = getSlideObjectBySlideNumber(lessonFullPath, masterSlideNumber);
  if (!masterObj) return null;
  const masterType = String(masterObj.type || '');
  if (masterType !== 'master' && masterType !== 'masterinfor') return null;

  const masterId = masterObj.id ? String(masterObj.id) : `master_${masterSlideNumber}`;
  const gameType = masterObj.gameType ? String(masterObj.gameType) : 'race';

  const slidesOnly = qd.slice(offset - 1);
  const childSlideNumbers = [];
  const childTitles = [];
  slidesOnly.forEach((s, i) => {
    if (!s || typeof s !== 'object') return;
    const st = String(s.type || '');
    if (st === 'master' || st === 'masterinfor') return;
    const pid = s.parentMasterId ? String(s.parentMasterId) : '';
    if (!pid) return;
    if (pid !== masterId) return;
    const t = st.toLowerCase();
    if (!MASTER_CHILD_AUTO_TYPES.has(t)) return;
    const slideNum = offset + i;
    childSlideNumbers.push(slideNum);
    childTitles.push(String(s.text || ''));
  });

  return { masterId, gameType, childSlideNumbers, childTitles };
}

function isMasterSlide(lessonFullPath, slideNumber) {
  const s = getSlideObjectBySlideNumber(lessonFullPath, slideNumber);
  if (!s) return false;
  const t = String(s.type || '');
  return t === 'master' || t === 'masterinfor';
}

// Helper: lấy gameType của master slide (dùng để gửi trong masterWaiting)
function getMasterSlideGameType(lessonFullPath, slideNumber) {
  const s = getSlideObjectBySlideNumber(lessonFullPath, slideNumber);
  if (!s) return null;
  const t = String(s.type || '');
  if (t !== 'master' && t !== 'masterinfor') return null;
  return s.gameType ? String(s.gameType) : 'race';
}

function clearMasterGame(reason) {
  if (!masterGame) return;
  const payload = {
    reason: reason || 'exit',
    masterSlideNumber: masterGame.masterSlideNumber,
    endedAt: new Date().toISOString()
  };
  // Backward compatible events (if any old clients still listen)
  io.emit('exitMasterMode', payload);
  if (teacherSocket) io.to(teacherSocket).emit('masterExited', payload);
  // New event used by current UIs
  io.emit('masterEnded', payload);
  masterGame = null;
}

function ensureMasterPlayerState(playerName) {
  if (!masterGame) return null;
  const name = String(playerName || '').trim();
  if (!name) return null;
  if (!masterGame.players[name]) {
    masterGame.players[name] = {
      name,
      queue: masterGame.childSlideNumbers.slice(),
      current: masterGame.childSlideNumbers[0] || null,
      done: 0,
      finishedAt: null,
      // Tracking for scoring/UX
      attempts: 0,
      wrong: 0,
      completionNotified: false
    };
  }
  return masterGame.players[name];
}

function emitMasterProgress() {
  if (!masterGame || !teacherSocket) return;
  const total = masterGame.childSlideNumbers.length;
  const totalPlayers = Object.keys(masterGame.players || {}).length;
  const finishedCount = Array.isArray(masterGame.finishOrder) ? masterGame.finishOrder.length : 0;
  const allFinished = totalPlayers > 0 && finishedCount >= totalPlayers;
  const rows = Object.values(masterGame.players)
    .map((p) => {
      const st = students.find(s => s.name === p.name);
      return {
        name: p.name,
        class: st?.class || '',
        isGroup: st?.isGroup || false,
        online: st?.online !== false,
        current: p.current || null,
        done: p.done,
        total,
        finishedAt: p.finishedAt
      };
    })
    .sort((a, b) => {
      if ((b.done || 0) !== (a.done || 0)) return (b.done || 0) - (a.done || 0);
      if (a.finishedAt && b.finishedAt) return a.finishedAt.localeCompare(b.finishedAt);
      if (a.finishedAt) return -1;
      if (b.finishedAt) return 1;
      return String(a.name).localeCompare(String(b.name));
    });

  io.to(teacherSocket).emit('masterProgress', {
    masterSlideNumber: masterGame.masterSlideNumber,
    gameType: masterGame.gameType,
    totalQuestions: total,
    started: masterGame.started,
    ended: masterGame.ended,
    totalPlayers,
    finishedCount,
    allFinished,
    rows,
    players: rows
  });
}

function getMasterResultsGroups() {
  if (!masterGame) return null;
  if (!Array.isArray(masterGame.finishOrder)) masterGame.finishOrder = [];

  const finishOrder = masterGame.finishOrder.slice();
  const players = masterGame.players || {};
  const bucketSecond = (iso) => {
    const s = String(iso || '');
    return s.length >= 19 ? s.slice(0, 19) : s;
  };

  const first = finishOrder[0] ? [finishOrder[0]] : [];
  let second = [];
  let third = [];
  let rest = [];

  if (finishOrder.length >= 2) {
    const secondKey = bucketSecond(players[finishOrder[1]]?.finishedAt);
    let i = 1;
    while (i < finishOrder.length) {
      const n = finishOrder[i];
      const k = bucketSecond(players[n]?.finishedAt);
      if (k === secondKey) {
        second.push(n);
        i++;
      } else {
        break;
      }
    }

    if (i < finishOrder.length) {
      const thirdKey = bucketSecond(players[finishOrder[i]]?.finishedAt);
      while (i < finishOrder.length) {
        const n = finishOrder[i];
        const k = bucketSecond(players[n]?.finishedAt);
        if (k === thirdKey) {
          third.push(n);
          i++;
        } else {
          break;
        }
      }
    }

    rest = finishOrder.slice(1 + second.length + third.length);
  }

  return {
    finishOrder,
    podium: { first, second, third },
    rest
  };
}

function buildMasterAwardsFromResults(resultsGroups) {
  const awards = {};
  if (!resultsGroups) return awards;
  const first = resultsGroups.podium?.first || [];
  const second = resultsGroups.podium?.second || [];
  const third = resultsGroups.podium?.third || [];
  const all = resultsGroups.finishOrder || [];

  all.forEach((name) => {
    if (first.includes(name)) awards[name] = 3;
    else if (second.includes(name)) awards[name] = 2;
    else if (third.includes(name)) awards[name] = 1;
    else awards[name] = 0.5;
  });
  return awards;
}

function applyMasterAwardsOnce(awards) {
  if (!masterGame) return;
  if (masterGame.resultsAwarded) return;
  masterGame.resultsAwarded = true;

  const emitStats = (st) => {
    if (!teacherSocket || !st) return;
    io.to(teacherSocket).emit('studentStatsUpdate', {
      name: st.name,
      score: st.score || 0,
      correct: st.correct || 0,
      wrong: st.wrong || 0
    });
  };

  Object.entries(awards || {}).forEach(([name, bonusRaw]) => {
    const bonus = Number(bonusRaw);
    if (!Number.isFinite(bonus)) return;

    const st = students.find(s => s.name === name);
    if (st) {
      st.score = (st.score || 0) + bonus;
      emitStats(st);

      // Nếu là nhóm, tách ra chia theo thành tích nhóm
      if (st.isGroup && Array.isArray(st.groupMembers)) {
        st.groupMembers.forEach(memberInfo => {
          const memberName = String(memberInfo || '').replace(/\s*\(.*\)/, '').trim();
          if (!memberName) return;
          const member = students.find(s => s.name === memberName);
          if (!member) return;
          member.score = (member.score || 0) + bonus;
          emitStats(member);
        });
      }
    }
  });

  scheduleAutosave();
}

function endMasterGameIfNeeded() {
  if (!masterGame || masterGame.ended) return;
  if (!Array.isArray(masterGame.finishOrder)) masterGame.finishOrder = [];
  const totalPlayers = Object.keys(masterGame.players || {}).length;
  if (!totalPlayers) return;
  if (masterGame.finishOrder.length < totalPlayers) return;

  masterGame.ended = true;
  masterGame.endedAt = new Date().toISOString();
  masterGame.resultsAwarded = false;

  const payload = {
    masterSlideNumber: masterGame.masterSlideNumber,
    gameType: masterGame.gameType,
    finishOrder: masterGame.finishOrder.slice(),
    totalPlayers
  };

  if (teacherSocket) {
    io.to(teacherSocket).emit('masterAllFinished', payload);
  }

  // Notify students
  Object.keys(masterGame.players || {}).forEach((name) => {
    const st = students.find(s => s.name === name);
    if (st?.id) {
      io.to(st.id).emit('masterAllFinished', payload);
    }
  });

  emitMasterProgress();
}

function handleMasterAfterAnswer(studentName, slideNumber, isCorrect) {
  if (!masterGame || !masterGame.started || masterGame.ended) return;
  const qNum = Number(slideNumber);
  if (!masterGame.childSlideNumbers.includes(qNum)) return;

  const state = ensureMasterPlayerState(studentName);
  if (!state) return;

  // Track attempts/wrong for history/analytics (doesn't change progression rules).
  state.attempts = (state.attempts || 0) + 1;
  if (!isCorrect) state.wrong = (state.wrong || 0) + 1;

  // Remove from queue (if exists)
  state.queue = (state.queue || []).filter(n => n !== qNum);

  if (isCorrect) {
    state.done = (state.done || 0) + 1;
  } else {
    // Wrong -> push to back
    state.queue.push(qNum);
  }

  state.current = state.queue[0] || null;

  if (!state.current) {
    if (!state.finishedAt) {
      state.finishedAt = new Date().toISOString();
      if (!masterGame.finishOrder.includes(state.name)) {
        masterGame.finishOrder.push(state.name);
      }
    }
  }

  // Notify student next step
  const st = students.find(s => s.name === state.name);
  if (st?.id) {
    if (state.current) {
      io.to(st.id).emit('masterNextQuestion', {
        masterSlideNumber: masterGame.masterSlideNumber,
        nextSlideNumber: state.current,
        lastWasCorrect: !!isCorrect
      });
    } else {
      io.to(st.id).emit('masterFinished', {
        masterSlideNumber: masterGame.masterSlideNumber,
        lastWasCorrect: !!isCorrect
      });

      // Fireworks + toast on the student's machine (only once).
      if (!state.completionNotified) {
        state.completionNotified = true;
        try {
          io.to(st.id).emit('missionCompleted', {
            kind: 'master:race',
            masterSlideNumber: masterGame.masterSlideNumber,
            gameType: masterGame.gameType,
            ts: Date.now(),
            message: '?? B?n d� ho�n th�nh tr� choi!'
          });
        } catch (_) {}

        // Persist + history log
        try {
          const lp = currentLesson?.path ? String(currentLesson.path) : '';
          if (lp) {
            appendLessonActivityRecord(lp, {
              kind: 'missionCompleted',
              subKind: 'master:race',
              masterSlideNumber: masterGame.masterSlideNumber,
              gameType: masterGame.gameType,
              studentName: state.name,
              attempts: Number(state.attempts || 0),
              wrong: Number(state.wrong || 0),
              finishedAt: state.finishedAt || new Date().toISOString()
            });
          }
        } catch (_) {}

        try { scheduleAutosave(); } catch (_) {}
      }
    }
  }

  emitMasterProgress();
  endMasterGameIfNeeded();
}

function getLessonFullPathFromAnyPath(lessonPath) {
  if (!lessonPath || typeof lessonPath !== 'string') return null;

  // Reject absolute paths and prevent path traversal outside workspace root
  if (path.isAbsolute(lessonPath)) return null;
  if (lessonPath.includes('\u0000')) return null;

  const normalized = lessonPath.replace(/\\/g, '/');
  const full = path.resolve(__dirname, normalized);
  const root = path.resolve(__dirname);
  if (full === root) return null;
  if (!full.startsWith(root + path.sep)) return null;
  return full;
}

function getLessonIdFromFullPath(lessonFullPath) {
  return path.basename(lessonFullPath, path.extname(lessonFullPath));
}

function getScoresDirForLessonFullPath(lessonFullPath) {
  const lessonDir = path.dirname(lessonFullPath);
  const lessonId = getLessonIdFromFullPath(lessonFullPath);
  return path.join(lessonDir, lessonId, 'scores');
}

function getSubmissionsDirForLessonFullPath(lessonFullPath) {
  const lessonDir = path.dirname(lessonFullPath);
  const lessonId = getLessonIdFromFullPath(lessonFullPath);
  return path.join(lessonDir, lessonId, 'submissions');
}

function getAuditJsonlPathForLessonFullPath(lessonFullPath) {
  return path.join(getSubmissionsDirForLessonFullPath(lessonFullPath), 'audit.jsonl');
}

function getPeerGradesDirForLessonFullPath(lessonFullPath) {
  const lessonDir = path.dirname(lessonFullPath);
  const lessonId = getLessonIdFromFullPath(lessonFullPath);
  return path.join(lessonDir, lessonId, 'peergrades');
}

function getPeerGradesFileForLessonFullPath(lessonFullPath) {
  return path.join(getPeerGradesDirForLessonFullPath(lessonFullPath), 'peergrades.json');
}

function getPeerGradesFileForLessonFullPathByTargetSlide(lessonFullPath, targetSlideNumber) {
  const ts = Number(targetSlideNumber);
  const safeTs = Number.isFinite(ts) ? ts : 0;
  return path.join(getPeerGradesDirForLessonFullPath(lessonFullPath), `peergrades_slide${safeTs}.json`);
}

function writePeerGradesStores(storeInfo, store, targetSlideNumber) {
  // Always keep the aggregated file (backward compatibility)
  safeWriteJsonFile(storeInfo.filePath, store);

  // Additionally write a per-target file for easier inspection/export
  try {
    const ts = Number(targetSlideNumber);
    if (!Number.isFinite(ts)) return;
    const lessonFullPath = storeInfo?.lessonFullPath;
    if (!lessonFullPath) return;

    const gradesAll = Array.isArray(store?.grades) ? store.grades : [];
    const overridesAll = Array.isArray(store?.overrides) ? store.overrides : [];
    const showsAll = Array.isArray(store?.shows) ? store.shows : [];
    const grades = gradesAll.filter(g => g && Number(g.targetSlideNumber) === ts);
    const overrides = overridesAll.filter(o => o && Number(o.targetSlideNumber) === ts);
    const shows = showsAll.filter(s => s && Number(s.targetSlideNumber) === ts);

    const perTarget = {
      targetSlideNumber: ts,
      updatedAt: new Date().toISOString(),
      grades,
      overrides,
      shows
    };

    const perFile = getPeerGradesFileForLessonFullPathByTargetSlide(lessonFullPath, ts);
    safeWriteJsonFile(perFile, perTarget);
  } catch (_) {
    // best-effort only
  }
}

function safeReadJsonFile(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw) return fallback;
    const obj = JSON.parse(raw);
    return obj == null ? fallback : obj;
  } catch {
    return fallback;
  }
}

function safeWriteJsonFile(filePath, data, opts = {}) {
  const dir = path.dirname(filePath);
  ensureDir(dir);
  const pretty = !!opts.pretty;
  fs.writeFileSync(filePath, pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data), 'utf8');
}

// ===== Compact score payload (versioned) =====
// Purpose: reduce JSON size on disk for high-volume score artifacts while keeping
// API responses backward-compatible (decode back to legacy shape when reading).
function encodeScoreRowsCompact(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map((r) => {
    const cls = String(r?.class ?? '');
    const name = String(r?.name ?? '');
    const groupName = r?.groupName ? String(r.groupName) : '';
    const score = Number(r?.score) || 0;
    const total = Number(r?.total) || 0;
    const correct = Number(r?.correct) || 0;
    const wrong = Number(r?.wrong) || 0;
    const percent = Number.isFinite(Number(r?.percent)) ? Number(r.percent) : 0;
    // Order: class, name, groupName, score, total, correct, wrong, percent
    return [cls, name, groupName, score, total, correct, wrong, percent];
  });
}

function decodeScoreRowsCompact(rs) {
  if (!Array.isArray(rs)) return [];
  if (rs.length === 0) return [];
  // Already legacy object rows
  if (rs[0] && typeof rs[0] === 'object' && !Array.isArray(rs[0])) return rs;

  return rs.map((a) => {
    const cls = String(a?.[0] ?? '');
    const name = String(a?.[1] ?? '');
    const groupName = a?.[2] ? String(a[2]) : null;
    const score = Number(a?.[3]) || 0;
    const total = Number(a?.[4]) || 0;
    const correct = Number(a?.[5]) || 0;
    const wrong = Number(a?.[6]) || 0;
    const percent = Number.isFinite(Number(a?.[7])) ? Number(a[7]) : 0;
    return { class: cls, name, groupName, score, total, correct, wrong, percent };
  });
}

function encodeScorePayloadForDisk(payload, kind) {
  if (!payload || typeof payload !== 'object') return payload;
  const t = (kind === 'history') ? 'h' : 'a';
  const base = {
    v: 1,
    t,
    lp: String(payload.lessonPath || ''),
    lt: String(payload.lessonTitle || ''),
    rn: Number(payload.runNumber) || 0,
    sa: String(payload.startedAt || ''),
    tp: Number(payload.totalPoints) || 0,
    rs: encodeScoreRowsCompact(payload.rows)
  };
  if (t === 'a') {
    base.la = String(payload.lastUpdatedAt || '');
  } else {
    base.ea = String(payload.endedAt || '');
    base.re = String(payload.reason || '');
  }
  // Lưu chi tiết câu hỏi và câu trả lời (chỉ history)
  if (t === 'h') {
    if (Array.isArray(payload.questions) && payload.questions.length > 0) base.qs = payload.questions;
    if (payload.answers && typeof payload.answers === 'object' && Object.keys(payload.answers).length > 0) base.as = payload.answers;
  }
  return base;
}

function decodeScorePayloadFromDisk(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (obj.v !== 1) return obj;
  if (obj.t !== 'h' && obj.t !== 'a') return obj;

  const type = obj.t === 'h' ? 'history' : 'autosave';
  const out = {
    type,
    lessonPath: String(obj.lp || ''),
    lessonTitle: String(obj.lt || ''),
    runNumber: Number(obj.rn) || null,
    startedAt: String(obj.sa || ''),
    totalPoints: Number(obj.tp) || 0,
    rows: decodeScoreRowsCompact(obj.rs)
  };

  if (type === 'autosave') {
    out.lastUpdatedAt = String(obj.la || '');
  } else {
    out.endedAt = String(obj.ea || '');
    out.reason = String(obj.re || 'unknown') || 'unknown';
  }
  // Giải mã chi tiết câu hỏi và câu trả lời (history)
  if (obj.qs && Array.isArray(obj.qs)) out.questions = obj.qs;
  if (obj.as && typeof obj.as === 'object') out.answers = obj.as;
  return out;
}

function readAuditJsonlForLessonFullPath(lessonFullPath, opts = {}) {
  return readJsonlRecords(getAuditJsonlPathForLessonFullPath(lessonFullPath), opts);
}

function readJsonlRecords(filePath, opts = {}) {
  const maxLines = Number(opts.maxLines) || 2000;
  const maxBytes = Number(opts.maxBytes) || (2 * 1024 * 1024);
  if (!fs.existsSync(filePath)) return [];

  const stat = fs.statSync(filePath);
  if (!stat || !stat.isFile()) return [];

  // Read tail-ish chunk for large files
  let content = '';
  const size = stat.size || 0;
  if (size <= maxBytes) {
    content = fs.readFileSync(filePath, 'utf8');
  } else {
    const fd = fs.openSync(filePath, 'r');
    try {
      const start = Math.max(0, size - maxBytes);
      const buf = Buffer.allocUnsafe(Math.min(maxBytes, size));
      fs.readSync(fd, buf, 0, buf.length, start);
      content = buf.toString('utf8');
    } finally {
      try { fs.closeSync(fd); } catch (_) { /* ignore */ }
    }
  }

  const lines = String(content || '').split(/\r?\n/).filter(Boolean);
  const recent = lines.slice(Math.max(0, lines.length - maxLines));
  const records = [];
  for (const line of recent) {
    try {
      const obj = JSON.parse(line);
      if (obj && typeof obj === 'object') records.push(obj);
    } catch {
      // ignore invalid line
    }
  }
  return records;
}

function readLessonActivityRecords(lessonPath, opts = {}) {
  const filePath = getActivityJsonlPathForLessonPath(lessonPath);
  if (!filePath) return [];
  return readJsonlRecords(filePath, opts);
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function getLessonIdDirForLessonPath(lessonPath) {
  const full = getLessonFullPathFromAnyPath(lessonPath);
  if (!full) return null;
  if (!fs.existsSync(full)) return null;
  const lessonDir = path.dirname(full);
  const lessonId = getLessonIdFromFullPath(full);
  const idDir = path.join(lessonDir, lessonId);
  ensureDir(idDir);
  return { lessonFullPath: full, lessonDir, lessonId, idDir };
}

function parseIsoMs(value) {
  const ms = Date.parse(String(value || '').trim());
  return Number.isFinite(ms) ? ms : NaN;
}

function compareIsoStrings(a, b) {
  return String(a || '').localeCompare(String(b || ''));
}

function summarizeLessonActivityRun(records) {
  const participantKeys = new Set();
  const classNames = new Set();
  let startedAt = '';
  let lastAt = '';
  let lessonTitle = '';
  let joinCount = 0;
  let submitCount = 0;
  let gradeCount = 0;
  let navigateCount = 0;
  let teacherActionCount = 0;
  let lastSlideIndex = null;

  (Array.isArray(records) ? records : []).forEach((record) => {
    const kind = String(record?.kind || '').trim();
    const at = String(record?.at || record?.createdAt || record?.finishedAt || '').trim();
    const studentName = String(record?.studentName || record?.name || '').trim();
    const className = String(record?.className || record?.class || '').trim();
    if (at) {
      if (!startedAt || compareIsoStrings(at, startedAt) < 0) startedAt = at;
      if (!lastAt || compareIsoStrings(at, lastAt) > 0) lastAt = at;
    }
    if (!lessonTitle) lessonTitle = String(record?.lessonTitle || '').trim();
    if (studentName) participantKeys.add(`${className || 'N/A'}||${studentName}`);
    if (className) classNames.add(className);

    if (kind === 'studentJoin') joinCount += 1;
    else if (kind === 'submit') submitCount += 1;
    else if (kind === 'grade') gradeCount += 1;

    if (kind === 'navigateSlide') {
      navigateCount += 1;
      teacherActionCount += 1;
      const slideIndex = Number(record?.slideIndex);
      if (Number.isFinite(slideIndex) && slideIndex > 0) lastSlideIndex = slideIndex;
      return;
    }

    if (kind === 'lessonStart' || kind === 'lessonBroadcast' || kind === 'chatMessage' || kind === 'essay_return' || kind === 'essay_reject' || kind === 'essay_assign_peer' || kind === 'essay_history_delete' || kind === 'missionCompleted') {
      teacherActionCount += 1;
    }
  });

  return {
    startedAt,
    lastAt,
    lessonTitle,
    participantKeys: Array.from(participantKeys),
    classes: Array.from(classNames).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })),
    studentCount: participantKeys.size,
    joinCount,
    submitCount,
    gradeCount,
    navigateCount,
    teacherActionCount,
    lastSlideIndex,
    recordCount: Array.isArray(records) ? records.length : 0
  };
}

function buildLessonActivityRunGroups(records) {
  const sorted = (Array.isArray(records) ? records : []).slice().sort((a, b) => {
    return compareIsoStrings(String(a?.at || ''), String(b?.at || ''));
  });
  const groups = [];
  let current = null;
  sorted.forEach((record) => {
    const kind = String(record?.kind || '').trim();
    if (!current || kind === 'lessonStart') {
      current = { records: [] };
      groups.push(current);
    }
    current.records.push(record);
  });
  return groups.map((group, index) => ({
    index: index + 1,
    ...summarizeLessonActivityRun(group.records)
  }));
}

function isActivityGroupMatchingRun(group, run) {
  const groupStartMs = parseIsoMs(group?.startedAt);
  const groupEndMs = parseIsoMs(group?.lastAt || group?.startedAt);
  const runStartMs = parseIsoMs(run?.startedAt);
  const runEndMs = parseIsoMs(run?.endedAt || run?.startedAt || run?.activitySummary?.lastAt);
  if (!Number.isFinite(groupStartMs) || !Number.isFinite(groupEndMs) || !Number.isFinite(runStartMs)) return false;
  const safeRunEndMs = Number.isFinite(runEndMs) ? runEndMs : runStartMs;
  const toleranceMs = 15 * 60 * 1000;
  return groupStartMs <= safeRunEndMs + toleranceMs && groupEndMs >= runStartMs - toleranceMs;
}

function mergeActivitySummaryIntoRun(run, summary) {
  if (!run || !summary) return;
  const previous = run.activitySummary && typeof run.activitySummary === 'object' ? run.activitySummary : null;
  const participantKeys = new Set([].concat(previous?.participantKeys || [], summary.participantKeys || []));
  const classes = new Set([].concat(previous?.classes || [], summary.classes || [], run.classes || []));
  run.activitySummary = {
    participantKeys: Array.from(participantKeys),
    classes: Array.from(classes).filter(Boolean).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })),
    studentCount: participantKeys.size,
    joinCount: Number(previous?.joinCount || 0) + Number(summary.joinCount || 0),
    submitCount: Number(previous?.submitCount || 0) + Number(summary.submitCount || 0),
    gradeCount: Number(previous?.gradeCount || 0) + Number(summary.gradeCount || 0),
    navigateCount: Number(previous?.navigateCount || 0) + Number(summary.navigateCount || 0),
    teacherActionCount: Number(previous?.teacherActionCount || 0) + Number(summary.teacherActionCount || 0),
    lastSlideIndex: Number.isFinite(Number(summary.lastSlideIndex)) ? Number(summary.lastSlideIndex) : (Number.isFinite(Number(previous?.lastSlideIndex)) ? Number(previous.lastSlideIndex) : null),
    recordCount: Number(previous?.recordCount || 0) + Number(summary.recordCount || 0),
    startedAt: previous?.startedAt || summary.startedAt || '',
    lastAt: compareIsoStrings(summary.lastAt || '', previous?.lastAt || '') > 0 ? (summary.lastAt || '') : (previous?.lastAt || summary.lastAt || '')
  };
  if ((!Array.isArray(run.classes) || !run.classes.length) && run.activitySummary.classes.length) {
    run.classes = run.activitySummary.classes.slice();
  }
  if ((!Number.isFinite(Number(run.studentCount)) || Number(run.studentCount) <= 0) && run.activitySummary.studentCount > 0) {
    run.studentCount = run.activitySummary.studentCount;
  }
}

function createActivityOnlyRun(summary, runNumber, isLiveRun) {
  const safeStartedAt = String(summary?.startedAt || summary?.lastAt || '').trim();
  const safeKey = safeStartedAt ? safeStartedAt.replace(/[:.]/g, '-') : `activity_${Date.now()}`;
  return {
    filename: `_activity_${safeKey}.jsonl`,
    isLiveRun: !!isLiveRun,
    isActivityOnly: true,
    runNumber: Number(runNumber) || null,
    startedAt: safeStartedAt,
    endedAt: String(summary?.lastAt || '').trim(),
    classes: Array.isArray(summary?.classes) ? summary.classes.slice() : [],
    studentCount: Number(summary?.studentCount) || 0,
    avgScore10: 0,
    avgPercent: 0,
    avgTimeMs: null,
    avgTimeText: '',
    correctSum: 0,
    wrongSum: 0,
    students: [],
    activitySummary: {
      participantKeys: Array.isArray(summary?.participantKeys) ? summary.participantKeys.slice() : [],
      classes: Array.isArray(summary?.classes) ? summary.classes.slice() : [],
      studentCount: Number(summary?.studentCount) || 0,
      joinCount: Number(summary?.joinCount) || 0,
      submitCount: Number(summary?.submitCount) || 0,
      gradeCount: Number(summary?.gradeCount) || 0,
      navigateCount: Number(summary?.navigateCount) || 0,
      teacherActionCount: Number(summary?.teacherActionCount) || 0,
      lastSlideIndex: Number.isFinite(Number(summary?.lastSlideIndex)) ? Number(summary.lastSlideIndex) : null,
      recordCount: Number(summary?.recordCount) || 0,
      startedAt: String(summary?.startedAt || '').trim(),
      lastAt: String(summary?.lastAt || '').trim()
    }
  };
}

function appendSubmissionAuditRecord(lessonPath, record) {
  try {
    const info = getLessonIdDirForLessonPath(lessonPath);
    if (!info) return;
    const subDir = path.join(info.idDir, 'submissions');
    ensureDir(subDir);
    const auditPath = path.join(subDir, 'audit.jsonl');
    fs.appendFileSync(auditPath, JSON.stringify(record) + '\n', 'utf8');
  } catch (e) {
    console.warn('⚠️ Không thể ghi audit submissions:', e.message);
  }
}

function getActiveTeacherSocketIds() {
  const activeIds = [];
  try {
    if (!(teacherSockets instanceof Set)) return activeIds;
    for (const socketId of Array.from(teacherSockets)) {
      const sock = io?.sockets?.sockets?.get(socketId);
      if (sock) activeIds.push(socketId);
      else teacherSockets.delete(socketId);
    }
  } catch (_) {}
  return activeIds;
}

function hasActiveTeacherForLessonPath(lessonPath) {
  const normalizedLessonPath = String(lessonPath || '').trim();
  if (!normalizedLessonPath) return false;
  if (String(currentLesson?.path || '').trim() !== normalizedLessonPath) return false;
  return getActiveTeacherSocketIds().length > 0;
}

function markActiveRuntimeEnded(reason) {
  try {
    if (!activeScoreSession) return false;
    const session = activeScoreSession;
    const runtimePath = getRuntimeStateFilePathForScoresDir(session.scoresDir);
    const runtimeState = safeReadJsonFile(runtimePath, null);
    const endedAt = new Date().toISOString();
    if (runtimeState && typeof runtimeState === 'object' && !runtimeState.endedAt) {
      safeWriteJsonFile(runtimePath, {
        ...runtimeState,
        endedAt,
        lastUpdatedAt: endedAt,
        endReason: String(reason || 'teacher-disconnected')
      });
    }
    activeScoreSession = null;
    currentTeachMode = null;
    global.currentTeachingSession = null;
    return true;
  } catch (e) {
    console.warn('⚠️ Không thể kết thúc runtime khi giáo viên rời lớp:', e.message);
    return false;
  }
}

function writeAuditJsonlRecords(filePath, records) {
  const lines = Array.isArray(records)
    ? records.filter(r => r && typeof r === 'object').map(r => JSON.stringify(r))
    : [];
  if (!lines.length) {
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch (_) {}
    return;
  }
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, lines.join('\n') + '\n', 'utf8');
}

function cleanupSubmissionAuditForRun(lessonFullPath, startedAt, endedAt) {
  try {
    const auditPath = getAuditJsonlPathForLessonFullPath(lessonFullPath);
    if (!fs.existsSync(auditPath)) return 0;

    const startMs = Date.parse(String(startedAt || ''));
    const endMsRaw = Date.parse(String(endedAt || ''));
    const endMs = Number.isFinite(endMsRaw) ? endMsRaw : Number.POSITIVE_INFINITY;
    if (!Number.isFinite(startMs)) return 0;

    const content = fs.readFileSync(auditPath, 'utf8');
    const records = String(content || '').split(/\r?\n/).filter(Boolean).map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    }).filter(Boolean);

    let removed = 0;
    const kept = records.filter((record) => {
      const submittedMs = Date.parse(String(record?.submittedAt || ''));
      if (!Number.isFinite(submittedMs)) return true;
      const shouldRemove = submittedMs >= startMs && submittedMs <= endMs;
      if (shouldRemove) removed += 1;
      return !shouldRemove;
    });

    if (removed > 0) writeAuditJsonlRecords(auditPath, kept);
    return removed;
  } catch (e) {
    console.warn('⚠️ Không thể dọn audit theo lần giảng:', e.message);
    return 0;
  }
}

function cleanupLessonActivityForRun(lessonPath, startedAt, endedAt) {
  try {
    const activityPath = getActivityJsonlPathForLessonPath(lessonPath);
    if (!activityPath || !fs.existsSync(activityPath)) return 0;

    const startMs = Date.parse(String(startedAt || ''));
    const endMsRaw = Date.parse(String(endedAt || ''));
    const endMs = Number.isFinite(endMsRaw) ? endMsRaw : Number.POSITIVE_INFINITY;
    if (!Number.isFinite(startMs)) return 0;

    const content = fs.readFileSync(activityPath, 'utf8');
    const records = String(content || '').split(/\r?\n/).filter(Boolean).map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    }).filter(Boolean);

    let removed = 0;
    const kept = records.filter((record) => {
      const atMs = Date.parse(String(record?.at || record?.createdAt || record?.finishedAt || ''));
      if (!Number.isFinite(atMs)) return true;
      const shouldRemove = atMs >= startMs && atMs <= endMs;
      if (shouldRemove) removed += 1;
      return !shouldRemove;
    });

    if (removed > 0) writeAuditJsonlRecords(activityPath, kept);
    return removed;
  } catch (e) {
    console.warn('⚠️ Không thể dọn activity theo lần giảng:', e.message);
    return 0;
  }
}

function safeParseLessonDataFromFile(lessonFullPath) {
  try {
    if (!fs.existsSync(lessonFullPath)) return null;
    const content = fs.readFileSync(lessonFullPath, 'utf8');
    const vm = require('vm');
    const sandbox = { window: { questionsData: [] } };
    vm.createContext(sandbox);
    vm.runInContext(content, sandbox, { timeout: 1000 });
    const data = sandbox.window.questionsData;
    if (!Array.isArray(data) || data.length < 2) return null;
    const title = data[0] || '';
    const slides = data.slice(1);
    return { title, slides };
  } catch (e) {
    console.warn('⚠️ Không parse được bài giảng để tính tổng điểm:', e.message);
    return null;
  }
}

function computeLessonTotalPoints(lessonFullPath) {
  const parsed = safeParseLessonDataFromFile(lessonFullPath);
  if (!parsed || !Array.isArray(parsed.slides)) return 0;
  const hasEmbeddedPrompt = (slide) => {
    if (!slide || typeof slide !== 'object') return false;
    const type = String(slide?.type || '').trim().toLowerCase();
    if (type !== 'info' && type !== 'masterinfor') return false;
    const pages = Array.isArray(slide?.design?.pages) ? slide.design.pages : [];
    return pages.some((page) => Array.isArray(page?.elements) && page.elements.some((element) => element?.style && element.style._qRole === 'prompt'));
  };
  let total = 0;
  for (const slide of parsed.slides) {
    const maxScore = Number(slide?.maxScore);
    if (Number.isFinite(maxScore) && maxScore > 0) {
      total += maxScore;
      continue;
    }
    const points = Number(slide?.points);
    if (Number.isFinite(points) && points > 0) {
      total += points;
      continue;
    }
    const type = String(slide?.type || '').toLowerCase();
    if (!type) {
      total += 1;
      continue;
    }
    if (hasEmbeddedPrompt(slide)) {
      total += 1;
    } else if (type === 'content' || type === 'info' || type === 'quantam' || type === 'binhchonsao' || type === 'master' || type === 'peergrade' || type === 'rubric') {
      total += 0;
    } else if (type === 'essay' || type === 'upload') {
      total += 10;
    } else {
      total += 1;
    }
  }
  return total;
}

function getSlideBasePointsForScoring(slideNumber) {
  const hasEmbeddedPrompt = (slide) => {
    if (!slide || typeof slide !== 'object') return false;
    const type = String(slide?.type || '').trim().toLowerCase();
    if (type !== 'info' && type !== 'masterinfor') return false;
    const pages = Array.isArray(slide?.design?.pages) ? slide.design.pages : [];
    return pages.some((page) => Array.isArray(page?.elements) && page.elements.some((element) => element?.style && element.style._qRole === 'prompt'));
  };
  const lessonFullPath = currentLesson?.path ? getLessonFullPathFromAnyPath(String(currentLesson.path)) : null;
  if (!lessonFullPath) return 1;
  const questionsData = safeLoadQuestionsDataFromFile(lessonFullPath);
  if (!Array.isArray(questionsData) || !questionsData.length) return 1;
  const slide = questionsData[Number(slideNumber) - 1];
  if (!slide || typeof slide !== 'object') return 1;
  const maxScore = Number(slide.maxScore);
  if (Number.isFinite(maxScore) && maxScore > 0) return maxScore;
  const points = Number(slide.points);
  if (Number.isFinite(points) && points > 0) return points;
  const type = String(slide.type || '').trim().toLowerCase();
  if (type === 'essay' || type === 'upload') return 10;
  if (hasEmbeddedPrompt(slide)) return 1;
  if (type === 'content' || type === 'info' || type === 'quantam' || type === 'binhchonsao' || type === 'master' || type === 'peergrade' || type === 'rubric') return 0;
  return 1;
}

function computeSpeedAdjustedPoints(basePoints, correctRank) {
  const points = Number(basePoints);
  const rank = Number(correctRank);
  if (!Number.isFinite(points) || points <= 0) return 0;
  if (!Number.isFinite(rank) || rank < 0) return Number(points.toFixed(2));
  const factor = Math.max(0.5, 1 - (rank * 0.1));
  return Number((points * factor).toFixed(2));
}

function nextRunNumber(scoresDir) {
  try {
    if (!fs.existsSync(scoresDir)) return 1;
    const files = fs.readdirSync(scoresDir).filter(f => /^history_run_\d+_/.test(f) && f.endsWith('.json'));
    let max = 0;
    for (const f of files) {
      const m = f.match(/^history_run_(\d+)_/);
      if (m) max = Math.max(max, parseInt(m[1], 10));
    }
    return max + 1;
  } catch {
    return 1;
  }
}

function hasParticipation() {
  // "Participation" should include more than just non-zero scores.
  // A class can have meaningful activity (joins, submissions) before grading.
  const hasStudent = Array.isArray(students) && students.length > 0;
  const hasNonZeroStats = Array.isArray(students) && students.some(s => (s?.score || 0) > 0 || (s?.correct || 0) > 0 || (s?.wrong || 0) > 0);
  const hasAnyAnswers = (() => {
    try {
      if (!studentAnswers || typeof studentAnswers !== 'object') return false;
      for (const k of Object.keys(studentAnswers)) {
        const v = studentAnswers[k];
        if (v && typeof v === 'object' && Object.keys(v).length > 0) return true;
      }
      return false;
    } catch {
      return false;
    }
  })();
  const hasNoDeviceScores = noDeviceScores && typeof noDeviceScores === 'object' && Object.keys(noDeviceScores).length > 0;

  return (hasStudent && hasAnyAnswers) || hasNonZeroStats || hasNoDeviceScores;
}

function isManualScoredEntry(entry) {
  const t = String(entry?.type || '').trim().toLowerCase();
  return t === 'essay' || t === 'upload' || t === 'upload_link' || t === 'paint' || t === 'mindmap' || t === 'camera' || t === 'screencapture' || t === 'combined';
}

function getAwardedScoreFromEntry(entry) {
  if (!entry || typeof entry !== 'object') return 0;
  if (entry.score !== undefined && entry.score !== null && Number.isFinite(Number(entry.score))) {
    return Number(entry.score) || 0;
  }
  if (entry.pointsAwarded !== undefined && entry.pointsAwarded !== null && Number.isFinite(Number(entry.pointsAwarded))) {
    return Number(entry.pointsAwarded) || 0;
  }
  if (isManualScoredEntry(entry)) return 0;
  return entry.isCorrect ? 1 : 0;
}

function computeStudentAggregateFromAnswers(studentName) {
  const answers = (studentAnswers && studentAnswers[studentName] && typeof studentAnswers[studentName] === 'object')
    ? studentAnswers[studentName]
    : null;
  const out = { score: 0, correct: 0, wrong: 0 };
  if (!answers) return out;

  Object.values(answers).forEach((entry) => {
    if (!entry || typeof entry !== 'object') return;

    const manual = isManualScoredEntry(entry);
    const gradedManual = manual && ((entry.graded === true) || (entry.score !== undefined && entry.score !== null && Number.isFinite(Number(entry.score))));
    if (manual && !gradedManual) return;

    out.score += getAwardedScoreFromEntry(entry);
    if (entry.isCorrect) out.correct += 1;
    else out.wrong += 1;
  });

  out.score = Number(out.score.toFixed(2));
  return out;
}

function applyStudentAggregateToState(studentName) {
  const name = String(studentName || '').trim();
  if (!name) return null;
  const agg = computeStudentAggregateFromAnswers(name);
  const st = Array.isArray(students) ? students.find((item) => item && item.name === name) : null;
  if (st) {
    st.score = agg.score;
    st.correct = agg.correct;
    st.wrong = agg.wrong;
  }
  return { name, ...agg, found: !!st };
}

function emitStudentStatsUpdateByName(studentName) {
  const info = applyStudentAggregateToState(studentName);
  if (!info) return;
  const stateStudent = Array.isArray(students) ? students.find((item) => item && item.name === info.name) : null;
  const timing = computeStudentTimingFromAnswers(info.name, stateStudent?.finishedAt || null);
  if (stateStudent) {
    stateStudent.timeSpentMs = timing.timeSpentMs;
    stateStudent.timeSpentText = timing.timeSpentText;
    stateStudent.rankTimeMs = timing.rankTimeMs;
  }
  if (global.currentTeachingSession && global.currentTeachingSession.data) {
    try {
      const sess = global.currentTeachingSession.data;
      if (sess.teachMode === 'device') {
        const sessStudent = Array.isArray(sess.students)
          ? sess.students.find((item) => item && item.name === info.name)
          : null;
        if (sessStudent) {
          sessStudent.score = info.score;
          sessStudent.correct = info.correct;
          sessStudent.wrong = info.wrong;
          sessStudent.timeSpentMs = timing.timeSpentMs;
          sessStudent.timeSpentText = timing.timeSpentText;
          sessStudent.rankTimeMs = timing.rankTimeMs;
          fs.writeFileSync(global.currentTeachingSession.sessionFile, JSON.stringify(sess, null, 2), 'utf8');
        }
      }
    } catch (_) {}
  }
  if (!teacherSocket) return;
  io.to(teacherSocket).emit('studentStatsUpdate', {
    name: info.name,
    score: info.score,
    correct: info.correct,
    wrong: info.wrong,
    timeSpentMs: timing.timeSpentMs,
    timeSpentText: timing.timeSpentText,
    rankTimeMs: timing.rankTimeMs,
    finishedAt: timing.finishedAt
  });
}

function recalculateAutoScorePointsForSlide(slideNumber) {
  const num = Number(slideNumber);
  if (!Number.isFinite(num) || num <= 0) return [];

  const basePoints = getSlideBasePointsForScoring(num);
  const rootEntries = [];
  Object.entries(studentAnswers || {}).forEach(([studentName, answers]) => {
    const entry = answers && typeof answers === 'object' ? answers[num] : null;
    if (!entry || typeof entry !== 'object' || entry.fromGroup) return;
    const type = String(entry.type || '').trim().toLowerCase();
    if (isManualScoredEntry(entry) || type === 'essay' || type === 'upload') return;
    rootEntries.push({ studentName, entry });
  });

  rootEntries.sort((a, b) => {
    const ta = Date.parse(String(a.entry?.submittedAt || ''));
    const tb = Date.parse(String(b.entry?.submittedAt || ''));
    const dt = (Number.isFinite(ta) ? ta : Number.POSITIVE_INFINITY) - (Number.isFinite(tb) ? tb : Number.POSITIVE_INFINITY);
    if (dt !== 0) return dt;
    return String(a.studentName || '').localeCompare(String(b.studentName || ''), 'vi');
  });

  const awardByRootName = Object.create(null);
  const changedNames = new Set();
  let correctRank = 0;

  rootEntries.forEach(({ studentName, entry }) => {
    const awarded = entry.isCorrect ? computeSpeedAdjustedPoints(basePoints, correctRank) : 0;
    if (entry.isCorrect) correctRank += 1;
    const prevPoints = Number(entry.points);
    const prevAwarded = Number(entry.pointsAwarded);
    entry.points = basePoints;
    entry.pointsAwarded = awarded;
    awardByRootName[studentName] = awarded;
    if (!Number.isFinite(prevPoints) || Math.abs(prevPoints - basePoints) > 0.0001 || !Number.isFinite(prevAwarded) || Math.abs(prevAwarded - awarded) > 0.0001) {
      changedNames.add(studentName);
    }
  });

  Object.entries(studentAnswers || {}).forEach(([_, answers]) => {
    const entry = answers && typeof answers === 'object' ? answers[num] : null;
    if (!entry || typeof entry !== 'object' || !entry.fromGroup) return;
    const rootName = String(entry.fromGroup || '').trim();
    entry.points = basePoints;
    entry.pointsAwarded = Number(awardByRootName[rootName] || 0);
  });

  return Array.from(changedNames);
}

function getIndividualScoreRows(totalPoints) {
  const rows = [];
  const addedNames = new Set();
  students.forEach(student => {
    const score = student.score || 0;
    const correct = student.correct || 0;
    const wrong = student.wrong || 0;
    const percent = totalPoints > 0 ? Math.round((score / totalPoints) * 100) : 0;

    if (student.isGroup && Array.isArray(student.groupMembers) && student.groupMembers.length > 0) {
      student.groupMembers.forEach(memberInfo => {
        const memberName = String(memberInfo).replace(/\s*\(.*\)/, '').trim();
        const memberClass = String(memberInfo).match(/\((.*?)\)/)?.[1] || student.class || 'N/A';
        rows.push({
          class: memberClass,
          name: memberName,
          groupName: student.name,
          score,
          total: totalPoints,
          correct,
          wrong,
          percent
        });
        addedNames.add(memberName.toLowerCase().trim());
      });
    } else {
      rows.push({
        class: student.class || 'N/A',
        name: student.name,
        groupName: null,
        score,
        total: totalPoints,
        correct,
        wrong,
        percent
      });
      addedNames.add(String(student.name || '').toLowerCase().trim());
    }
  });
  // Include no-device scores from roster
  if (noDeviceScores && typeof noDeviceScores === 'object' && rosterState && rosterState.active && Array.isArray(rosterState.roster)) {
    const className = rosterState.className || '';
    const hasGroups = Array.isArray(rosterState.groups) && rosterState.groups.length > 0;
    rosterState.roster.forEach(r => {
      const id = Number(r?.id);
      const name = String(r?.name || '').trim();
      if (!name) return;
      if (addedNames.has(name.toLowerCase().trim())) return;
      const scores = noDeviceScores[id] || { score: 0, correct: 0, wrong: 0 };
      if (!scores.score && !scores.correct && !scores.wrong) return;
      let groupName = null;
      if (hasGroups) {
        rosterState.groups.forEach(g => {
          const members = Array.isArray(g?.members) ? g.members : [];
          if (members.some(m => String(m || '').toLowerCase().trim() === name.toLowerCase().trim())) {
            groupName = String(g?.name || '').trim();
          }
        });
      }
      const score = scores.score || 0;
      const correct = scores.correct || 0;
      const wrong = scores.wrong || 0;
      const percent = totalPoints > 0 ? Math.round((score / totalPoints) * 100) : 0;
      rows.push({
        class: className || 'N/A',
        name,
        groupName,
        score,
        total: totalPoints,
        correct,
        wrong,
        percent,
        source: 'no-device'
      });
    });
  }
  return rows;
}

function ensureScoreSession() {
  if (activeScoreSession) return activeScoreSession;
  if (!currentLesson || !currentLesson.path) return null;
  const lessonFullPath = getLessonFullPathFromAnyPath(currentLesson.path);
  if (!lessonFullPath) return null;
  const scoresDir = getScoresDirForLessonFullPath(lessonFullPath);
  ensureDir(scoresDir);

  // Crash/refresh recovery: if there is an in-progress runtime snapshot for this lesson,
  // restore it instead of wiping submissions/peergrades.
  if (tryRestoreRuntimeStateForLesson(lessonFullPath)) {
    return activeScoreSession;
  }

  const runNumber = nextRunNumber(scoresDir);

  // Starting a new teaching run: clear previous runtime submissions/peergrade state
  // so re-teaching the same lesson doesn't show old uploads/essays or old rankings.
  try {
    studentAnswers = {};
  } catch (_) {}

  try {
    const peerDir = getPeerGradesDirForLessonFullPath(lessonFullPath);
    ensureDir(peerDir);
    // Reset aggregated store (used by API reads)
    safeWriteJsonFile(getPeerGradesFileForLessonFullPath(lessonFullPath), { grades: [], overrides: [], shows: [] });
    // Best-effort cleanup of per-target files from older runs
    const files = fs.readdirSync(peerDir).filter(f => /^peergrades(_slide\d+)?\.json$/i.test(f) || /^peergrades_slide\d+\.json$/i.test(f));
    for (const f of files) {
      const full = path.join(peerDir, f);
      try {
        if (path.basename(full).toLowerCase() !== 'peergrades.json') fs.unlinkSync(full);
      } catch (_) {}
    }
  } catch (_) {
    // ignore
  }

  activeScoreSession = {
    lessonPath: currentLesson.path,
    lessonTitle: currentLesson.title || '',
    lessonFullPath,
    scoresDir,
    runNumber,
    startedAt: new Date().toISOString(),
    lastUpdatedAt: new Date().toISOString()
  };

  // Initialize runtime snapshot for this new run.
  try {
    writeRuntimeState();
  } catch (_) {}
  return activeScoreSession;
}

function writeAutosave() {
  const session = ensureScoreSession();
  if (!session) return;
  session.lastUpdatedAt = new Date().toISOString();
  const totalPoints = computeLessonTotalPoints(session.lessonFullPath);
  const payload = {
    type: 'autosave',
    lessonPath: session.lessonPath,
    lessonTitle: session.lessonTitle,
    runNumber: session.runNumber,
    startedAt: session.startedAt,
    lastUpdatedAt: session.lastUpdatedAt,
    totalPoints,
    rows: getIndividualScoreRows(totalPoints)
  };
  try {
    const compact = encodeScorePayloadForDisk(payload, 'autosave');
    safeWriteJsonFile(path.join(session.scoresDir, '_autosave.json'), compact);
  } catch (e) {
    console.warn('⚠️ Không thể autosave điểm:', e.message);
  }
}

function scheduleAutosave() {
  ensureScoreSession();
  if (autosaveTimer) clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    autosaveTimer = null;
    writeAutosave();
  }, 800);

  // Persist runtime submissions/grades so server restarts won't lose work.
  scheduleRuntimeSave();
}

// Tạo tóm tắt danh sách câu hỏi từ bài giảng (để lưu trong history)
function buildQuestionsSummary(lessonFullPath) {
  try {
    const parsed = safeParseLessonDataFromFile(lessonFullPath);
    if (!parsed || !Array.isArray(parsed.slides)) return [];
    return parsed.slides.map((s, i) => {
      if (typeof s === 'string') return { n: i + 1, type: 'title', text: String(s).substring(0, 100) };
      const type = String(s?.type || '').toLowerCase();
      const text = String(s?.text || s?.question || s?.content || '').substring(0, 150);
      return { n: i + 1, type: type || 'unknown', text };
    });
  } catch (_) { return []; }
}

// Tạo bản rút gọn studentAnswers (chỉ giữ answer, isCorrect, score, type)
function buildAnswersDetail(sa) {
  if (!sa || typeof sa !== 'object') return {};
  const out = {};
  for (const name of Object.keys(sa)) {
    const slides = sa[name];
    if (!slides || typeof slides !== 'object') continue;
    const studentOut = {};
    for (const sn of Object.keys(slides)) {
      const entry = slides[sn];
      if (!entry || typeof entry !== 'object') continue;
      const compact = { c: entry.isCorrect ? 1 : 0 };
      if (entry.type) compact.t = String(entry.type);
      if (entry.score !== undefined && entry.score !== null) compact.s = Number(entry.score) || 0;
      if (entry.graded) compact.g = 1;
      if (entry.comment) compact.cm = String(entry.comment).substring(0, 200);
      // Lưu answer rút gọn (tối đa 300 ký tự)
      const ans = entry.answer;
      if (ans !== undefined && ans !== null) {
        const ansStr = String(ans);
        compact.a = ansStr.length > 300 ? ansStr.substring(0, 300) + '…' : ansStr;
      }
      studentOut[sn] = compact;
    }
    if (Object.keys(studentOut).length > 0) out[name] = studentOut;
  }
  return out;
}

function finalizeScoreSession(reason) {
  if (!activeScoreSession) return null;

  const why = String(reason || 'unknown');
  const forceSave = why === 'save-results';

  // Default behavior: avoid generating empty history files during implicit transitions.
  // But when teacher explicitly saves results, persist a history snapshot even if
  // scores are still zero (e.g., awaiting grading), as long as there is any activity.
  if (!forceSave && !hasParticipation()) {
    // Không tạo file lịch sử nếu không có dữ liệu
    activeScoreSession = null;
    return null;
  }

  if (forceSave) {
    const hasStudent = Array.isArray(students) && students.length > 0;
    if (!hasStudent && !hasParticipation()) {
      // If literally nothing happened (no students, no answers), don't create noise.
      activeScoreSession = null;
      return null;
    }
  }
  const session = activeScoreSession;
  const endedAt = new Date().toISOString();
  const totalPoints = computeLessonTotalPoints(session.lessonFullPath);
  const rows = getIndividualScoreRows(totalPoints);

  // Lưu chi tiết câu hỏi + câu trả lời để xem lại lịch sử per-question
  const questionsInfo = buildQuestionsSummary(session.lessonFullPath);
  const answersDetail = buildAnswersDetail(studentAnswers);

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `history_run_${session.runNumber}_${timestamp}.json`;
  const payload = {
    type: 'history',
    reason: why || 'unknown',
    lessonPath: session.lessonPath,
    lessonTitle: session.lessonTitle,
    runNumber: session.runNumber,
    startedAt: session.startedAt,
    endedAt,
    totalPoints,
    rows,
    questions: questionsInfo,
    answers: answersDetail
  };

  try {
    ensureDir(session.scoresDir);
    const compactHistory = encodeScorePayloadForDisk(payload, 'history');
    safeWriteJsonFile(path.join(session.scoresDir, filename), compactHistory);
    // also keep autosave updated
    const autosavePayload = { ...payload, type: 'autosave', lastUpdatedAt: endedAt };
    const compactAutosave = encodeScorePayloadForDisk(autosavePayload, 'autosave');
    safeWriteJsonFile(path.join(session.scoresDir, '_autosave.json'), compactAutosave);
    console.log('?? �� luu l?ch s? gi?ng:', filename);
  } catch (e) {
    console.error('? L?i luu l?ch s? gi?ng:', e);
  }

  // Mark runtime as ended (keep file for later query).
  try {
    const runtimePath = getRuntimeStateFilePathForScoresDir(session.scoresDir);
    const prev = safeReadJsonFile(runtimePath, null);
    const next = {
      ...(prev && typeof prev === 'object' ? prev : {}),
      type: 'runtime',
      lessonPath: session.lessonPath,
      lessonTitle: session.lessonTitle,
      runNumber: session.runNumber,
      startedAt: session.startedAt,
      lastUpdatedAt: endedAt,
      endedAt: endedAt,
      studentAnswers: studentAnswers,
      currentSlide: Number(currentSlide) || 0,
      paintStudentsEnabled: !!paintStudentsEnabled
    };
    safeWriteJsonFile(runtimePath, next);
  } catch (_) {}

  activeScoreSession = null;
  
  // Reset chế độ giảng dạy khi kết thúc session
  currentTeachMode = null;
  global.currentTeachingSession = null;
  console.log('🔄 Đã reset currentTeachMode và currentTeachingSession');
  return { filename, runNumber: session.runNumber, totalPoints };
}

function normalizeGoogleFormResponseUrl(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value) return '';
  if (/\/formResponse(?:\?.*)?$/i.test(value)) return value;
  return value.replace(/\/(?:preview|viewform)(?:\?.*)?$/i, '/formResponse');
}

// Config cho Google Form v� Telegram (c� th? d?i t? env)
const GOOGLE_FORM_URL = normalizeGoogleFormResponseUrl(
  process.env.GOOGLE_FORM_URL || 'https://docs.google.com/forms/u/0/d/e/1FAIpQLSfimq-Oj4sgZp04wGo6dChXBVCYHxXrgg8i3R4TWbx9FnracA/formResponse'
); // URL webhook Google Form
const GOOGLE_FORM_ENTRIES = Object.freeze({
  subject: process.env.GOOGLE_FORM_ENTRY_SUBJECT || 'entry.1681897709',
  studentClass: process.env.GOOGLE_FORM_ENTRY_CLASS || 'entry.1276853217',
  submittedDate: process.env.GOOGLE_FORM_ENTRY_DATE || 'entry.1286160632',
  lessonTitle: process.env.GOOGLE_FORM_ENTRY_LESSON || 'entry.1694293522',
  studentName: process.env.GOOGLE_FORM_ENTRY_NAME || 'entry.1008662530',
  score: process.env.GOOGLE_FORM_ENTRY_SCORE || 'entry.561551385',
  answerSummary: process.env.GOOGLE_FORM_ENTRY_STATS || 'entry.116083265',
  essayAnswer: process.env.GOOGLE_FORM_ENTRY_ESSAY || 'entry.1697053685',
  studentFile: process.env.GOOGLE_FORM_ENTRY_FILE || 'entry.602784165'
});
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';
const ZALO_ACCESS_TOKEN = process.env.ZALO_ACCESS_TOKEN || 'Y3oE0NbgoocDEeGAS6xA8u8xZW9sSwrots6O13PUjoIpRPjy6K66F8uGldieFvCaeGoC0Iuwg2NR6eHrV56pFFfndq1oEfCcxXEfP40Gdm7678T8LHMi5TO4dbHvDAGhqW2USrujlJUZEOLA0ZQxBxOgicb26xnBy0wBCbzRfXF2P90rIdQ5OC8XlWT228aXiIo6GIqPdY6g4QvRD3gH9w4Ostuz6CKhlZU0NHjdlpxiIl1DOs3vES57j55dVfWkxNg1JtfufHBBV9T28aAnPfHcZ1yrLiPdoGJt07KLsNxI5POZLJs7OzuMmp1_IVvev1RgIXWpxWoF5gDh6Y-Q8guwjsiY7Qe2lY-3OHigdZsNDDLp1ZEH9NN4PdmHU7J09m';
const ZALO_REFRESH_TOKEN = process.env.ZALO_REFRESH_TOKEN || 'bdh0MtFJy3IJVCfGUjVnFfnzm5Xyoe1OxnNUFbhVf0l58Du5NEcJOkyQtNz7wPzxxWYlU5pdvmEvEhGnBkRG5hbDgoqac9KLnqFDBc-pzJhuKBq_OFdy0kGPhJOCsT4wkd2e85sTvJx-Jwqn6P_gCx1hrZ4ZcUaCf4xGE2UTkYsZPTuME9ddSAfkYnGhez0BdKdl3YQRto36QEuyR8MGEenpxLeoeDnKbd-sCYxHwIYwFzOn1UkADgD3pW8xhwWRiK7O9oQoinoSUiu92u2fShDBpcyWbQntX7_0IGkWY6-qPjDl0uw_G9XszKKOdQjb-cdCU7wsiddlPzffJ8oLSzblh11xWUuUn5go7z2P2LPopViw';
const ZALO_RECIPIENT_ID = process.env.ZALO_RECIPIENT_ID || '';
const BASE_PORT = Number(process.env.PORT) || 3000; // Port 3000 để tránh xung đột với các dịch vụ khác

function getGoogleFormLessonContext(lessonPath, lessonTitle) {
  const resolvedLessonPath = String(lessonPath || currentLesson?.path || '').trim();
  const resolvedLessonTitle = String(lessonTitle || currentLesson?.title || '').trim();
  const parsed = parseGradeSubjectFromLessonRelPath(resolvedLessonPath);
  return {
    lessonPath: resolvedLessonPath,
    lessonTitle: resolvedLessonTitle,
    subject: String(parsed.subject || '').trim()
  };
}

function formatGoogleFormSubmittedDate(value) {
  const raw = String(value || '').trim();
  if (!raw) return new Date().toLocaleDateString('vi-VN');
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? new Date(parsed).toLocaleDateString('vi-VN') : raw;
}

function buildGoogleFormStatsText(record = {}) {
  const explicit = String(record.answerSummary || record.statsText || '').trim();
  if (explicit) return explicit;

  const hasCorrect = Number.isFinite(Number(record.correct));
  const hasWrong = Number.isFinite(Number(record.wrong));
  if (hasCorrect || hasWrong) {
    return `Đúng: ${hasCorrect ? Number(record.correct) : 0} | Sai: ${hasWrong ? Number(record.wrong) : 0}`;
  }

  const slideNumber = Number(record.slideNumber);
  const questionType = String(record.questionType || '').trim();
  if (Number.isFinite(slideNumber) && questionType) return `Câu ${slideNumber} - ${questionType}`;
  if (Number.isFinite(slideNumber)) return `Câu ${slideNumber}`;
  return '';
}

function buildGoogleFormEssayValue(record = {}) {
  const raw = String(record.essayAnswer || '').trim();
  if (!raw) return '';
  return stripHtmlToText(raw).trim() || raw;
}

function buildGoogleFormFileValue(record = {}, req) {
  const raw = String(record.studentFile || record.filePath || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (!raw.startsWith('/')) return raw;
  const host = req?.get?.('host');
  if (!host) return raw;
  const proto = String(req?.headers?.['x-forwarded-proto'] || req?.protocol || 'http').split(',')[0].trim() || 'http';
  return `${proto}://${host}${raw}`;
}

function appendGoogleFormValue(payload, entryId, value) {
  const key = String(entryId || '').trim();
  if (!key) return;
  payload.append(key, value == null ? '' : String(value));
}

async function submitUnifiedGoogleFormRecord(record = {}, req) {
  if (!GOOGLE_FORM_URL) {
    return { success: false, skipped: true, message: 'Google Form URL chưa được cấu hình' };
  }

  const studentName = String(record.studentName || '').trim();
  if (!studentName) {
    return { success: false, skipped: true, message: 'Thiếu tên học sinh' };
  }

  const lessonContext = getGoogleFormLessonContext(record.lessonPath, record.lessonTitle);
  const payload = new URLSearchParams();
  appendGoogleFormValue(payload, GOOGLE_FORM_ENTRIES.subject, String(record.subject || lessonContext.subject || '').trim());
  appendGoogleFormValue(payload, GOOGLE_FORM_ENTRIES.studentClass, String(record.studentClass || record.className || '').trim());
  appendGoogleFormValue(payload, GOOGLE_FORM_ENTRIES.submittedDate, formatGoogleFormSubmittedDate(record.submittedDate || record.timestamp));
  appendGoogleFormValue(payload, GOOGLE_FORM_ENTRIES.lessonTitle, String(record.lessonTitle || lessonContext.lessonTitle || '').trim());
  appendGoogleFormValue(payload, GOOGLE_FORM_ENTRIES.studentName, studentName);
  appendGoogleFormValue(payload, GOOGLE_FORM_ENTRIES.score, String(record.scoreText != null ? record.scoreText : (record.score != null ? record.score : '')).trim());
  appendGoogleFormValue(payload, GOOGLE_FORM_ENTRIES.answerSummary, buildGoogleFormStatsText(record));
  appendGoogleFormValue(payload, GOOGLE_FORM_ENTRIES.essayAnswer, buildGoogleFormEssayValue(record));
  appendGoogleFormValue(payload, GOOGLE_FORM_ENTRIES.studentFile, buildGoogleFormFileValue(record, req));

  try {
    await axios.post(GOOGLE_FORM_URL, payload.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 15000,
      validateStatus: (status) => status >= 200 && status < 500
    });
    return { success: true };
  } catch (error) {
    console.error('❌ Lỗi gửi Google Form hợp nhất:', error.message);
    return { success: false, error: error.message };
  }
}

// Nén response text để tăng tốc tải online
app.use(compression({
  threshold: 1024,
  filter: (req, res) => {
    if (req.headers['x-no-compression']) return false;
    return compression.filter(req, res);
  }
}));

// Cache policy: HTML luôn revalidate, JS/CSS static cho phép cache ngắn
app.use((req, res, next) => {
  const ext = path.extname(req.path).toLowerCase();
  const isHtml = ext === '.html';
  const isJsOrCss = ext === '.js' || ext === '.css';
  const isDynamicPath = req.path.startsWith('/api/') || req.path.startsWith('/data/') || req.path.startsWith('/submissions/');

  if (isHtml) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  } else if (isJsOrCss && !isDynamicPath) {
    const hasVersionToken = /[?&]v=/.test(req.originalUrl) || /\.[a-f0-9]{8,}\./i.test(req.path);
    if (hasVersionToken) {
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
    }
  }

  next();
});

// Middleware to handle mojibake filenames in URL requests
// When browser requests a file with mojibake chars (UTF-8 decoded as Latin-1),
// try to find the file with the correct filename
app.use('/data', (req, res, next) => {
  try {
    // Decode the URL path
    const decodedPath = decodeURIComponent(req.path);
    const filePath = path.join(__dirname, 'data', decodedPath);
    
    // If file exists directly, serve it with sendFile to handle special chars
    if (fs.existsSync(filePath)) {
      const ext = path.extname(filePath).toLowerCase();
      // Set content type for media files
      const mimeTypes = {
        '.mp4': 'video/mp4', '.webm': 'video/webm', '.ogg': 'video/ogg',
        '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
        '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
        '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml'
      };
      if (mimeTypes[ext]) {
        res.setHeader('Content-Type', mimeTypes[ext]);
      }
      return res.sendFile(filePath);
    }
    
    // Try to find file with mojibake-fixed name in the same directory
    const dir = path.dirname(filePath);
    const basename = path.basename(filePath);
    
    if (!fs.existsSync(dir)) {
      return next();
    }
    
    const files = fs.readdirSync(dir);
    
    // Look for a file that matches when mojibake is fixed
    for (const f of files) {
      // Check if this file's name is the mojibake version of the requested name
      // by trying to decode the file name as if it were mojibake
      try {
        const bytes = Buffer.from([...f].map(c => c.charCodeAt(0) & 0xFF));
        const decoded = bytes.toString('utf8');
        if (!decoded.includes('\uFFFD') && decoded === basename) {
          // Found match - serve this file
          console.log(`🔧 Serving mojibake file: ${f} for request: ${basename}`);
          return res.sendFile(path.join(dir, f));
        }
      } catch (e) {}
      
      // Also check reverse: requested name might be mojibake of actual file
      try {
        const bytes = Buffer.from([...basename].map(c => c.charCodeAt(0) & 0xFF));
        const decoded = bytes.toString('utf8');
        if (!decoded.includes('\uFFFD') && decoded === f) {
          console.log(`🔧 Serving file: ${f} for mojibake request: ${basename}`);
          return res.sendFile(path.join(dir, f));
        }
      } catch (e) {}
    }
  } catch (e) {
    // Error handling, continue to next handler
    console.warn('⚠️ Mojibake middleware error:', e.message);
  }
  
  next();
});

// Serve static files (HTML, CSS, JS)
app.use(express.static(path.join(__dirname)));
app.use(express.static(path.join(__dirname, 'public'))); // Serve public/ (JS files)
app.use(express.static(path.join(__dirname, 'public', 'pages'))); // Serve public/pages/ (HTML pages)
app.use('/data', express.static(path.join(__dirname, 'data'))); // Serve thư mục data
app.use('/submissions', express.static(path.join(__dirname, 'submissions'))); // Serve thư mục submissions
app.use('/docs', express.static(path.join(__dirname, 'docs'))); // Serve docs/

// If a media asset under /data is missing, return a placeholder image instead of 404
// to avoid noisy browser console errors on HS/GV devices.
app.use('/data', (req, res, next) => {
  try {
    const p = String(req.path || '');
    const ext = path.extname(p).toLowerCase();
    const isImage = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico', '.avif'].includes(ext);
    if (!isImage) return next();

    const label = decodeURIComponent(p).replace(/\s+/g, ' ').slice(0, 140);
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
  <rect width="1280" height="720" fill="#0b1220"/>
  <rect x="40" y="40" width="1200" height="640" rx="18" fill="#0f172a" stroke="#334155" stroke-width="2"/>
  <text x="640" y="320" fill="#e5e7eb" font-size="40" font-family="system-ui, -apple-system, Segoe UI, Roboto, Arial" text-anchor="middle" font-weight="800">File kh�ng t?n t?i</text>
  <text x="640" y="380" fill="#94a3b8" font-size="22" font-family="system-ui, -apple-system, Segoe UI, Roboto, Arial" text-anchor="middle">${label}</text>
  <text x="640" y="430" fill="#94a3b8" font-size="18" font-family="system-ui, -apple-system, Segoe UI, Roboto, Arial" text-anchor="middle">(B?n c� th? b? qua ho?c upload l?i asset)</text>
</svg>`;

    res.status(200);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Asset-Missing', '1');
    return res.send(svg);
  } catch (_) {
    return next();
  }
});
// Large payloads are used for export (base64 slide screenshots)
app.use(express.json({ limit: '100mb' }));

// ===== AI Slide Generator (server) =====
// Used by Visual Editor module: modules/ai-slide-generator/ai-slide-generator.js
app.get('/api/ai/status', (req, res) => {
  try {
    const mode = getAiMode();
    res.json({ success: true, configured: !!mode, provider: mode || '' });
  } catch (e) {
    res.json({ success: false, configured: false, provider: '', message: e?.message || String(e) });
  }
});

app.post('/api/ai/generate-slides', async (req, res) => {
  try {
    const text = String(req.body?.text || '').trim();
    const questionCountRaw = req.body?.questionCount;
    const makeContent = (req.body?.makeContent !== false);
    const makeQuestions = (req.body?.makeQuestions !== false);
    const questionTypesRaw = req.body?.questionTypes;
    const questionTypes = Array.isArray(questionTypesRaw)
      ? questionTypesRaw
      : (typeof questionTypesRaw === 'string' ? questionTypesRaw.split(/[\s,;]+/) : []);

    if (!text) return res.json({ success: false, message: 'Thiếu nội dung (text)' });

    const questionCount = makeQuestions ? Number(questionCountRaw || 0) : 0;
    const result = await generateSlidesViaAI({ inputText: text, questionCount, questionTypes });

    let slides = Array.isArray(result?.slides) ? result.slides : [];

    // "content" slides are lesson content; everything else is treated as "questions/activities".
    if (!makeContent) slides = slides.filter(s => s && s.type !== 'content');
    if (!makeQuestions) slides = slides.filter(s => s && s.type === 'content');

    if (!slides.length) {
      return res.json({ success: false, provider: result?.provider || '', message: 'AI không tạo được slide phù hợp' });
    }

    res.json({ success: true, provider: result?.provider || '', slides });
  } catch (error) {
    // Client will gracefully fallback to local generation if not configured.
    if (error && (error.code === 'AI_NOT_CONFIGURED' || error.code === 'NO_OPENAI_KEY')) {
      return res.json({ success: false, code: error.code, message: error.message || 'AI chưa được cấu hình' });
    }

    console.error('❌ L?i AI generate-slides:', error);
    res.status(500).json({ success: false, message: error?.message || String(error) });
  }
});

// Helper: normalize and validate an absolute local path (Windows)
function isAbsoluteWindowsPath(p) {
  const s = String(p || '').trim();
  if (!s) return false;
  if (/^[a-zA-Z]:\\/.test(s)) return true;
  if (/^\\\\[^\\]+\\[^\\]+/.test(s)) return true;
  return false;
}

function ensureDir(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

function buildLessonAssetsDirForCurrentLesson() {
  if (!currentLesson?.path) return null;
  const lessonPath = String(currentLesson.path);
  if (!isSafeLessonPath(lessonPath)) return null;
  const lessonFullPath = path.join(__dirname, lessonPath.replace(/\//g, path.sep));
  if (!fs.existsSync(lessonFullPath)) return null;
  const lessonDir = path.dirname(lessonFullPath);
  const lessonId = path.basename(lessonFullPath, '.js');
  const assetsDir = path.join(lessonDir, lessonId);
  ensureDir(assetsDir);
  return { lessonPath, lessonFullPath, lessonDir, lessonId, assetsDir };
}

// API: Teacher imports a local file path into the current lesson assets folder
// (Used by chat attachment "Tải" button; saves under <lessonDir>/<lessonId>/chat_downloads/)
app.post('/api/chat/import-local', (req, res) => {
  try {
    const localPath = String(req.body?.localPath || '').trim();
    if (!localPath) return res.json({ success: false, message: 'Thiếu localPath' });
    if (!isAbsoluteWindowsPath(localPath)) return res.json({ success: false, message: 'Đường dẫn không hợp lệ' });
    if (!fs.existsSync(localPath)) return res.json({ success: false, message: 'File không tồn tại' });
    const st = fs.lstatSync(localPath);
    if (!st.isFile()) return res.json({ success: false, message: 'Không phải file' });
    if (st.size > 50 * 1024 * 1024) return res.json({ success: false, message: 'File quá lớn (tối đa 50MB)' });

    const lessonInfo = buildLessonAssetsDirForCurrentLesson();
    if (!lessonInfo) return res.json({ success: false, message: 'Chưa có bài giảng hiện tại' });

    const downloadsDir = path.join(lessonInfo.assetsDir, 'chat_downloads');
    ensureDir(downloadsDir);

    const originalName = sanitizeFilename(path.basename(localPath));
    const ext = path.extname(originalName) || '';
    let base = path.basename(originalName, ext);
    base = sanitizeFilename(base).replace(/\.+/g, '.');
    if (!base) base = 'download';

    let targetName = `${base}${ext}`;
    let targetPath = path.join(downloadsDir, targetName);
    if (fs.existsSync(targetPath)) {
      // Avoid overwrite; add counter
      for (let i = 2; i <= 99; i++) {
        targetName = `${base}_${i}${ext}`;
        targetPath = path.join(downloadsDir, targetName);
        if (!fs.existsSync(targetPath)) break;
      }
    }

    fs.copyFileSync(localPath, targetPath);
    const rel = path.relative(__dirname, targetPath).split(path.sep).join('/');
    const url = `/${rel}`;
    return res.json({ success: true, url, filename: targetName });
  } catch (e) {
    console.error('❌ chat import-local error:', e);
    return res.json({ success: false, message: e.message || 'Server error' });
  }
});

// Backward-compatible mindmap URLs (files moved to modules/mindmap)
app.get('/mindmap-editor.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'modules', 'mindmap', 'mindmap-editor.html'));
});

app.get('/mindmap-presenter.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'modules', 'mindmap', 'mindmap-presenter.html'));
});

// ===== Game library (auto-create fallback) =====
// If the effects file is missing on disk, the presenter can call this endpoint to recreate it.
app.get('/api/game/ensure', (req, res) => {
  try {
    const name = String(req.query && req.query.name ? req.query.name : '').trim();
    if (!name || name.includes('..') || name.includes('/') || name.includes('\\')) {
      return res.status(400).json({ ok: false, error: 'Invalid name' });
    }
    const gameDir = path.join(__dirname, 'modules', 'game');
    if (!fs.existsSync(gameDir)) fs.mkdirSync(gameDir, { recursive: true });

    const filePath = path.join(gameDir, name);
    if (!fs.existsSync(filePath)) {
      const defaultCss =
        '/* Mindmap reveal effects ("game library") */\n\n' +
        '@keyframes mmRevealPop {\n' +
        '  0%   { opacity: 0; transform: translateY(8px) scale(0.985); filter: blur(0.6px); }\n' +
        '  100% { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }\n' +
        '}\n\n' +
        '.mm-anim-in {\n' +
        '  opacity: 0;\n' +
        '  animation: mmRevealPop 260ms ease-out forwards;\n' +
        '}\n';
      fs.writeFileSync(filePath, defaultCss, 'utf8');
    }
    return res.json({ ok: true, url: `/modules/game/${encodeURIComponent(name)}` });
  } catch (e) {
    console.error('ensure game lib error:', e);
    return res.status(500).json({ ok: false, error: 'Server error' });
  }
});

// 📁 Cấu hình Multer để upload file
const submissionsDir = path.join(__dirname, 'submissions');
if (!fs.existsSync(submissionsDir)) {
  fs.mkdirSync(submissionsDir);
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, submissionsDir);
  },
  filename: function (req, file, cb) {
    // Tạo tên tạm thời, sẽ đổi tên sau khi có đủ thông tin
    const timestamp = Date.now();
    const ext = path.extname(file.originalname);
    const tempFilename = `temp_${timestamp}${ext}`;
    cb(null, tempFilename);
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // Giới hạn 10MB
  fileFilter: function (req, file, cb) {
    // Chấp nhận: Office files, PDF, images
    const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx|xls|xlsx|ppt|pptx/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Chỉ chấp nhận file: ảnh (jpg, png, gif), PDF, Office (doc, docx, xls, xlsx, ppt, pptx)'));
    }
  }
});

// ===== SCREEN CAPTURE UPLOAD (cho HS chụp/quay MH) =====
const screenCaptureUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB cho video
  fileFilter: function (req, file, cb) {
    const allowed = /png|jpeg|jpg|webm|mp4/;
    if (allowed.test(path.extname(file.originalname).toLowerCase()) || /image\/|video\//.test(file.mimetype)) {
      return cb(null, true);
    }
    cb(new Error('Chỉ chấp nhận file ảnh (png, jpg) hoặc video (webm, mp4)'));
  }
});

// ===== LESSON ASSET UPLOAD (for URL field) =====
const LESSON_ASSET_MAX_MB = (() => {
  // Default to 800MB to support large lesson videos; override via env.
  const raw = Number(process.env.LESSON_ASSET_MAX_MB || 800);
  if (!Number.isFinite(raw)) return 200;
  return Math.max(10, Math.min(1024, Math.trunc(raw)));
})();

const lessonAssetsTmpDir = path.join(__dirname, 'data', '_uploads_tmp');
try {
  if (!fs.existsSync(lessonAssetsTmpDir)) fs.mkdirSync(lessonAssetsTmpDir, { recursive: true });
} catch {
  // ignore
}

const nativeCaptureTmpDir = path.join(lessonAssetsTmpDir, 'native-capture');
try {
  if (!fs.existsSync(nativeCaptureTmpDir)) fs.mkdirSync(nativeCaptureTmpDir, { recursive: true });
} catch {
  // ignore
}

const lessonAssetUpload = multer({
  // Use disk temp to avoid buffering large videos in RAM
  storage: multer.diskStorage({
    destination: function (req, file, cb) {
      cb(null, lessonAssetsTmpDir);
    },
    filename: function (req, file, cb) {
      const originalName = sanitizeFilename(file.originalname);
      const ext = path.extname(originalName) || '';
      const base = sanitizeFilename(path.basename(originalName, ext)).replace(/\.+/g, '.');
      const safeBase = base || 'file';
      cb(null, `asset_${Date.now()}_${Math.random().toString(16).slice(2)}_${safeBase}${ext}`);
    }
  }),
  limits: { fileSize: LESSON_ASSET_MAX_MB * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    // Accept common media + docs + html (including audio for BGM, html for embed)
    const allowedExt = /jpeg|jpg|jfif|png|gif|webp|avif|svg|bmp|ico|tif|tiff|heic|heif|mp4|webm|ogg|mov|avi|mkv|m4v|mp3|wav|m4a|aac|flac|opus|oga|weba|pdf|doc|docx|xls|xlsx|ppt|pptx|html|htm/;
    const extname = allowedExt.test(path.extname(file.originalname).toLowerCase());
    const mimetypeOk = (
      (file.mimetype || '').startsWith('image/') ||
      (file.mimetype || '').startsWith('video/') ||
      (file.mimetype || '').startsWith('audio/') ||
      (file.mimetype || '').startsWith('text/html') ||
      /pdf|msword|officedocument|excel|powerpoint|html/.test(file.mimetype || '')
    );

    if (extname && mimetypeOk) return cb(null, true);

    // Some browsers may send application/octet-stream; allow by extension
    if (extname && (!file.mimetype || file.mimetype === 'application/octet-stream')) return cb(null, true);

    // MIME type đáng tin cậy cho media - cho phép dù extension lạ
    if (mimetypeOk) return cb(null, true);

    cb(new Error('Chi chap nhan: anh/video/audio/PDF/Office/HTML'));
  }
});

const PDF_TOOL_MAX_MB = 50;
const pdfToolUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: PDF_TOOL_MAX_MB * 1024 * 1024,
    files: 20
  },
  fileFilter: function(req, file, cb) {
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    const mime = String(file.mimetype || '').toLowerCase();
    const isPdf = ext === '.pdf' || mime === 'application/pdf' || mime === 'application/x-pdf';
    if (!isPdf) {
      return cb(new Error('Chi chap nhan file PDF (.pdf)'));
    }
    return cb(null, true);
  }
});

function multerErrorToStatus(err) {
  try {
    if (!err) return 400;
    if (err.name === 'MulterError') {
      if (err.code === 'LIMIT_FILE_SIZE') return 413;
      return 400;
    }
    return 400;
  } catch {
    return 400;
  }
}

function runMulterJson(mw) {
  return (req, res, next) => {
    try {
      mw(req, res, (err) => {
        if (err) {
          const status = multerErrorToStatus(err);
          const msg = err && err.message ? String(err.message) : 'Upload failed';
          return res.status(status).json({ success: false, message: msg });
        }
        return next();
      });
    } catch (e) {
      const status = multerErrorToStatus(e);
      const msg = e && e.message ? String(e.message) : 'Upload failed';
      return res.status(status).json({ success: false, message: msg });
    }
  };
}

function ensureTeacherAuthenticated(req, res) {
  if (!req.teacherInfo) {
    res.status(401).json({ success: false, message: 'Chua dang nhap giao vien' });
    return false;
  }
  return true;
}

function sanitizeOutputFileBase(inputName, fallbackName) {
  const ext = path.extname(String(inputName || ''));
  const base = path.basename(String(inputName || ''), ext);
  const sanitized = sanitizeFilename(base).replace(/\.+/g, '.').trim();
  return sanitized || fallbackName;
}

function parsePdfRanges(rangesText, totalPages) {
  const raw = String(rangesText || '').trim();
  if (!raw) throw new Error('Vui long nhap khoang trang (vd: 1-3,5)');

  const tokens = raw.split(',').map(s => s.trim()).filter(Boolean);
  if (!tokens.length) throw new Error('Khoang trang khong hop le');

  const pages = [];
  const seen = new Set();
  for (const token of tokens) {
    const m = token.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw new Error('Khoang trang khong hop le: ' + token);

    let start = Number(m[1]);
    let end = m[2] ? Number(m[2]) : start;
    if (!Number.isInteger(start) || !Number.isInteger(end)) {
      throw new Error('Khoang trang khong hop le: ' + token);
    }
    if (start > end) {
      const t = start;
      start = end;
      end = t;
    }
    if (start < 1 || end > totalPages) {
      throw new Error('Khoang trang vuot qua tong so trang (' + totalPages + ')');
    }

    for (let p = start; p <= end; p += 1) {
      if (!seen.has(p)) {
        pages.push(p);
        seen.add(p);
      }
    }
  }

  if (!pages.length) throw new Error('Khong co trang hop le de tach');
  return pages;
}

function runWindowsNativeCapture(mode) {
  return new Promise((resolve, reject) => {
    try {
      if (process.platform !== 'win32') {
        reject(new Error('Tính năng chụp native chỉ hỗ trợ trên Windows'));
        return;
      }

      const normalizedMode = String(mode || '').trim().toLowerCase();
      if (normalizedMode !== 'region' && normalizedMode !== 'window') {
        reject(new Error('Chế độ chụp không hợp lệ'));
        return;
      }

      const scriptPath = path.join(__dirname, 'tools', 'native-screen-capture.ps1');
      if (!fs.existsSync(scriptPath)) {
        reject(new Error('Không tìm thấy công cụ chụp native'));
        return;
      }

      const outputPath = path.join(nativeCaptureTmpDir, `native_capture_${normalizedMode}_${Date.now()}_${Math.random().toString(16).slice(2)}.png`);
      const args = [
        '-NoProfile',
        '-STA',
        '-ExecutionPolicy', 'Bypass',
        '-File', scriptPath,
        '-Mode', normalizedMode,
        '-OutputPath', outputPath
      ];

      const child = spawn('powershell.exe', args, {
        cwd: __dirname,
        windowsHide: false,
        stdio: ['ignore', 'pipe', 'pipe']
      });

      let stdout = '';
      let stderr = '';
      let settled = false;
      let timer = null;

      const finish = (err, value) => {
        if (settled) return;
        settled = true;
        try { if (timer) clearTimeout(timer); } catch (_) {}
        if (err) reject(err);
        else resolve(value);
      };

      child.stdout.on('data', (chunk) => {
        stdout += String(chunk || '');
      });
      child.stderr.on('data', (chunk) => {
        stderr += String(chunk || '');
      });
      child.on('error', (err) => finish(err));

      child.on('close', () => {
        try {
          const lines = String(stdout || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
          const payload = lines.length ? JSON.parse(lines[lines.length - 1]) : null;
          if (!payload || payload.success !== true || !payload.outputPath) {
            const message = (payload && payload.message) || String(stderr || '').trim() || 'Chụp màn hình native thất bại';
            finish(new Error(message));
            return;
          }
          if (!fs.existsSync(payload.outputPath)) {
            finish(new Error('Không tìm thấy file ảnh sau khi chụp'));
            return;
          }
          finish(null, { outputPath: payload.outputPath, mode: normalizedMode });
        } catch (err) {
          finish(new Error(`Không đọc được kết quả chụp native: ${err.message}`));
        }
      });

      timer = setTimeout(() => {
        try { child.kill(); } catch (_) {}
        finish(new Error('Hết thời gian chờ chụp màn hình native'));
      }, 5 * 60 * 1000);
    } catch (err) {
      reject(err);
    }
  });
}

function isSafeLessonPath(lessonPath) {
  if (!lessonPath || typeof lessonPath !== 'string') return false;
  if (lessonPath.includes('..')) return false;
  if (lessonPath.startsWith('/') || lessonPath.startsWith('\\')) return false;
  if (!lessonPath.startsWith('data/')) return false;
  if (!lessonPath.endsWith('.js')) return false;
  return true;
}

/**
 * Fix mojibake (UTF-8 bytes misinterpreted as Latin-1/Windows-1252)
 * Common in multipart form-data filename headers from browsers
 * Example: "thần" sent as UTF-8 bytes 0x74 0x68 0xE1 0xBA 0xA7 0x6E
 *          but decoded as Latin-1 becomes "thần" → we fix it back to "thần"
 */
function fixMojibake(str) {
  if (!str || typeof str !== 'string') return str;
  
  // Check for common mojibake patterns (Latin-1 interpretation of UTF-8)
  // These patterns indicate UTF-8 bytes were read as Latin-1:
  // - Ã followed by certain chars (0xC3 xx sequences = Vietnamese/accented chars)
  // - Ä, Å, Æ, Ç (0xC4-C7 range)
  // - á, â, ã combined with special chars (0xE1 xx xx = Vietnamese)
  const mojibakePattern = /[\xC0-\xFF][\x80-\xBF]|[\xC0-\xDF][\x80-\xBF]|Ã[\x80-\xBF\u0080-\u00BF]/;
  
  if (!mojibakePattern.test(str)) {
    // No obvious mojibake, return as-is
    return str;
  }
  
  try {
    // Attempt to decode: interpret each char code as a byte, then decode as UTF-8
    const bytes = new Uint8Array([...str].map(c => c.charCodeAt(0) & 0xFF));
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    
    // Verify the decoded string looks reasonable (has actual Unicode chars, not garbage)
    // Vietnamese chars are in ranges: 0x0100-0x017F (Latin Extended-A), 0x1EA0-0x1EFF (Vietnamese)
    const hasVietnamese = /[\u00C0-\u00FF\u0100-\u017F\u1EA0-\u1EFF]/.test(decoded);
    const hasMoreMojibake = mojibakePattern.test(decoded);
    
    if (hasVietnamese && !hasMoreMojibake) {
      console.log(`🔧 Fixed mojibake: "${str.substring(0, 50)}" → "${decoded.substring(0, 50)}"`);
      return decoded;
    }
  } catch (e) {
    // Decoding failed, string was not mojibake - return original
  }
  
  return str;
}

function sanitizeFilename(filename) {
  // First try to fix mojibake encoding issues
  const fixed = fixMojibake(String(filename || 'file'));
  return fixed
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\s+/g, ' ')
    .trim() || 'file';
}

function escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectStringsDeep(value, out, seen, depth, maxDepth) {
  if (depth > maxDepth) return;
  if (value === null || value === undefined) return;
  const t = typeof value;
  if (t === 'string') {
    out.push(value);
    return;
  }
  if (t === 'number' || t === 'boolean') return;
  if (t !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) collectStringsDeep(item, out, seen, depth + 1, maxDepth);
    return;
  }
  for (const k of Object.keys(value)) {
    try {
      collectStringsDeep(value[k], out, seen, depth + 1, maxDepth);
    } catch {
      // ignore
    }
  }
}

function getLessonAssetsDirFromLessonFullPath(lessonFullPath) {
  try {
    const lessonDir = path.dirname(lessonFullPath);
    const lessonId = path.basename(lessonFullPath, '.js');
    const assetsDir = path.join(lessonDir, lessonId);
    const relDir = path.relative(__dirname, assetsDir).split(path.sep).join('/');
    const urlPrefix = `/${relDir}/`;
    return { assetsDir, urlPrefix };
  } catch {
    return { assetsDir: null, urlPrefix: null };
  }
}

function listFilesRecursive(dirPath) {
  const out = [];
  if (!dirPath || !fs.existsSync(dirPath)) return out;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dirPath, e.name);
    if (e.isDirectory()) out.push(...listFilesRecursive(full));
    else if (e.isFile()) out.push(full);
  }
  return out;
}

function cleanupOrphanLessonAssetsOnSave(lessonFullPath, slides) {
  try {
    if (!lessonFullPath || !Array.isArray(slides)) return { ok: false, deleted: 0, kept: 0, reason: 'missing-input' };

    const { assetsDir, urlPrefix } = getLessonAssetsDirFromLessonFullPath(lessonFullPath);
    if (!assetsDir || !urlPrefix) return { ok: false, deleted: 0, kept: 0, reason: 'no-assets-dir' };
    if (!fs.existsSync(assetsDir)) return { ok: true, deleted: 0, kept: 0, referenced: 0 };

    const strings = [];
    const seen = new WeakSet();
    collectStringsDeep(slides, strings, seen, 0, 10);

    const referencedUrls = new Set();
    const legacyPrefix = urlPrefix.startsWith('/data/') ? ('/' + urlPrefix.slice('/data/'.length)) : '';
    const addReferencedUrl = (raw) => {
      const txt = String(raw || '').trim();
      if (!txt) return;
      if (txt.startsWith(urlPrefix)) {
        referencedUrls.add(txt);
        return;
      }
      if (legacyPrefix && txt.startsWith(legacyPrefix)) {
        referencedUrls.add('/data' + txt);
      }
    };
    // First pass: exact URL strings (e.g. slide.url) should be added directly.
    // IMPORTANT: filenames often contain spaces; do NOT treat whitespace as a delimiter.
    for (const s of strings) addReferencedUrl(s);

    // Second pass: embedded URLs in HTML/text blocks.
    // Allow spaces in URLs (common in Vietnamese filenames). We stop at common delimiters.
    const prefixes = [urlPrefix];
    if (legacyPrefix) prefixes.push(legacyPrefix);
    // Allow spaces/parentheses in filenames (e.g. "asset_..._1 (8).jpeg").
    // Stop only at hard delimiters that indicate URL boundary in HTML/JSON.
    const re = new RegExp('(?:' + prefixes.map((p) => escapeRegex(p)).join('|') + ')' + '[^"\'<>`\]\r\n]+', 'g');
    for (const s of strings) {
      const txt = String(s || '');
      const matches = txt.match(re);
      if (matches && matches.length) {
        for (const m of matches) {
          addReferencedUrl(m);
        }
      }
    }

    const files = listFilesRecursive(assetsDir);
    // Safety net: if extraction failed, do not delete anything.
    if (files.length > 0 && referencedUrls.size === 0) {
      return { ok: true, deleted: 0, kept: files.length, referenced: 0, reason: 'no-references-skip' };
    }
    let deleted = 0;
    let kept = 0;

    for (const filePath of files) {
      const rel = path.relative(__dirname, filePath).split(path.sep).join('/');
      const url = `/${rel}`;

      if (referencedUrls.has(url)) {
        kept += 1;
        continue;
      }

      // Safety: only delete within assetsDir
      const relToAssets = path.relative(assetsDir, filePath);
      if (!relToAssets || relToAssets.startsWith('..') || path.isAbsolute(relToAssets)) {
        kept += 1;
        continue;
      }

      try {
        fs.unlinkSync(filePath);
        deleted += 1;
      } catch {
        kept += 1;
      }
    }

    // Best-effort remove empty dirs
    try {
      const dirs = [];
      (function collectDirs(d) {
        const ents = fs.readdirSync(d, { withFileTypes: true });
        for (const ent of ents) {
          if (ent.isDirectory()) {
            const sub = path.join(d, ent.name);
            collectDirs(sub);
            dirs.push(sub);
          }
        }
      })(assetsDir);
      for (const d of dirs.reverse()) {
        try {
          if (fs.existsSync(d) && fs.readdirSync(d).length === 0) fs.rmdirSync(d);
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }

    return { ok: true, deleted, kept, referenced: referencedUrls.size };
  } catch (e) {
    return { ok: false, deleted: 0, kept: 0, reason: e && e.message ? String(e.message) : 'error' };
  }
}

function safeRmRecursive(targetPath) {
  try {
    if (!fs.existsSync(targetPath)) return;
    if (fs.rmSync) {
      fs.rmSync(targetPath, { recursive: true, force: true });
      return;
    }
    // Fallback for older Node
    const stat = fs.lstatSync(targetPath);
    if (stat.isDirectory()) {
      fs.readdirSync(targetPath).forEach(child => safeRmRecursive(path.join(targetPath, child)));
      fs.rmdirSync(targetPath);
    } else {
      fs.unlinkSync(targetPath);
    }
  } catch (e) {
    console.warn('⚠️ Không thể xóa:', targetPath, e.message);
  }
}

function normalizeLocalUrlToRelative(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return null;
  if (trimmed.startsWith('data:')) return null;
  let rel = trimmed;
  if (rel.startsWith('/')) rel = rel.slice(1);
  return rel;
}

function tryDeleteLessonAssetFile(lessonFullPath, urlToDelete) {
  try {
    const rel = normalizeLocalUrlToRelative(urlToDelete);
    if (!rel) return { deleted: false, reason: 'not-local' };

    const lessonDir = path.dirname(lessonFullPath);
    const lessonId = path.basename(lessonFullPath, '.js');
    const assetsDir = path.join(lessonDir, lessonId);
    const assetsDirResolved = path.resolve(assetsDir);

    const candidateFull = path.join(__dirname, rel.replace(/\//g, path.sep));
    const candidateResolved = path.resolve(candidateFull);

    // Must be inside assetsDir
    if (!(candidateResolved === assetsDirResolved || candidateResolved.startsWith(assetsDirResolved + path.sep))) {
      return { deleted: false, reason: 'outside-assets' };
    }

    if (!fs.existsSync(candidateResolved)) return { deleted: false, reason: 'missing' };
    const stat = fs.lstatSync(candidateResolved);
    if (!stat.isFile()) return { deleted: false, reason: 'not-file' };

    fs.unlinkSync(candidateResolved);
    return { deleted: true };
  } catch (e) {
    return { deleted: false, reason: e.message };
  }
}

// API Endpoints

// ===== TEACHER LOGIN (from TKGiaoVien.xlsx) =====
function loadTeachersFromExcel() {
  const excelFilePath = path.join(__dirname, 'data', 'TKGiaoVien.xlsx');
  if (!fs.existsSync(excelFilePath)) return { schools: [], teachers: [] };
  const workbook = XLSX.readFile(excelFilePath);
  const sheetName = workbook.SheetNames[0] || 'Sheet1';
  const worksheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
  // Columns: Trường, Địa chỉ, Họ và tên, email, mật khẩu, Chuyên môn, Thông tin khác, Thư mục quản lý
  const schools = new Set();
  const teachers = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const truong = row[0] ? String(row[0]).trim() : '';
    const diachi = row[1] ? String(row[1]).trim() : '';
    const hoten = row[2] ? String(row[2]).trim() : '';
    const email = row[3] ? String(row[3]).trim().toLowerCase() : '';
    const matkhau = row[4] != null ? String(row[4]).trim() : '';
    const chuyenmon = row[5] ? String(row[5]).trim() : '';
    // Column 7 (index 7): Thư mục quản lý - comma or semicolon separated list of folders
    // Format: "Khối 1/Tin học, Khối 2/Tin học" hoặc "*" để truy cập tất cả
    const thumucquanly = row[7] ? String(row[7]).trim() : '';
    if (truong) schools.add(truong);
    if (email) {
      teachers.push({ truong, diachi, hoten, email, matkhau, chuyenmon, thumucquanly });
    }
  }
  return { schools: Array.from(schools), teachers };
}

// Parse teacher folder permissions
function parseTeacherFolders(thumucquanly) {
  if (!thumucquanly || thumucquanly === '*') return null; // null = access all
  const folders = thumucquanly.split(/[,;]/).map(f => f.trim()).filter(f => f);
  return folders.length > 0 ? folders : null;
}

// Check if a lesson path is allowed for teacher
function isLessonPathAllowed(lessonPath, allowedFolders) {
  if (!allowedFolders) return true; // null = access all
  const normalizedPath = String(lessonPath || '').replace(/\\/g, '/');
  return allowedFolders.some(folder => {
    const normalizedFolder = folder.replace(/\\/g, '/');
    return normalizedPath.startsWith('data/' + normalizedFolder) || 
           normalizedPath.startsWith(normalizedFolder) ||
           normalizedPath.includes('/' + normalizedFolder + '/') ||
           normalizedPath.includes('/' + normalizedFolder);
  });
}

// Middleware: Verify teacher token and attach teacher info to request
function verifyTeacherToken(req, res, next) {
  try {
    const authHeader = req.headers['x-teacher-token'] || req.headers['authorization'] || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    
    if (!token) {
      // No token - continue without teacher info (for backward compatibility)
      req.teacherInfo = null;
      return next();
    }
    
    // Decode token
    let decoded;
    try {
      decoded = JSON.parse(Buffer.from(token, 'base64').toString('utf8'));
    } catch {
      req.teacherInfo = null;
      return next();
    }
    
    if (!decoded || !decoded.email || !decoded.school) {
      req.teacherInfo = null;
      return next();
    }
    
    // Find teacher in Excel to get folder permissions
    const { teachers } = loadTeachersFromExcel();
    const teacher = teachers.find(t => t.email === decoded.email && t.truong === decoded.school);
    
    if (!teacher) {
      req.teacherInfo = null;
      return next();
    }
    
    req.teacherInfo = {
      email: teacher.email,
      school: teacher.truong,
      name: teacher.hoten,
      chuyenmon: teacher.chuyenmon,
      allowedFolders: parseTeacherFolders(teacher.thumucquanly),
      isAdmin: teacher.thumucquanly === '*' || !teacher.thumucquanly
    };
    
    next();
  } catch (err) {
    console.error('verifyTeacherToken error:', err);
    req.teacherInfo = null;
    next();
  }
}

app.get('/api/teacher-schools', (req, res) => {
  try {
    const { schools } = loadTeachersFromExcel();
    res.json({ success: true, schools });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.post('/api/teacher-login', (req, res) => {
  try {
    const { school, email, password } = req.body || {};
    const emailNorm = String(email || '').trim().toLowerCase();
    const schoolNorm = String(school || '').trim();
    const pwdNorm = String(password || '').trim();
    if (!emailNorm || !schoolNorm || !pwdNorm) {
      return res.json({ success: false, message: 'Vui lòng nhập đầy đủ thông tin.' });
    }
    const { teachers } = loadTeachersFromExcel();
    const found = teachers.find(t => t.email === emailNorm && t.truong === schoolNorm);
    if (!found) {
      return res.json({ success: false, message: 'Không tìm thấy tài khoản.' });
    }
    if (found.matkhau !== pwdNorm) {
      return res.json({ success: false, message: 'Sai mật khẩu.' });
    }
    
    // Tạo hoặc lấy room cho giáo viên
    const roomResult = roomManager.getOrCreateRoomForTeacher({
      email: emailNorm,
      name: found.hoten,
      school: schoolNorm
    });
    const roomCode = roomResult ? roomResult.roomCode : null;
    
    // Token đơn giản (không bảo mật cao, chỉ dùng nội bộ)
    const token = Buffer.from(JSON.stringify({ email: emailNorm, school: schoolNorm, roomCode, ts: Date.now() })).toString('base64');
    const isAdmin = found.thumucquanly === '*' || !found.thumucquanly;
    res.json({ success: true, token, hoten: found.hoten, chuyenmon: found.chuyenmon, roomCode, isAdmin });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.get('/api/teacher/me', verifyTeacherToken, (req, res) => {
  if (!req.teacherInfo) {
    return res.status(401).json({ success: false, message: 'Chưa đăng nhập giáo viên' });
  }

  res.json({
    success: true,
    teacher: {
      email: req.teacherInfo.email,
      school: req.teacherInfo.school,
      name: req.teacherInfo.name,
      isAdmin: !!req.teacherInfo.isAdmin
    }
  });
});

// ===== ADMIN API ENDPOINTS =====

// Middleware: Verify admin token
function verifyAdminToken(req, res, next) {
  try {
    const adminToken = req.headers['x-admin-token'] || '';
    if (!adminToken) {
      return res.status(401).json({ success: false, message: 'Không có quyền truy cập' });
    }
    
    let decoded;
    try {
      decoded = JSON.parse(Buffer.from(adminToken, 'base64').toString('utf8'));
    } catch {
      return res.status(401).json({ success: false, message: 'Token không hợp lệ' });
    }
    
    if (!decoded || !decoded.email) {
      return res.status(401).json({ success: false, message: 'Token không hợp lệ' });
    }
    
    // Check if user is admin and get admin details
    const teacher = adminManager.findTeacher(decoded.email);
    if (!teacher || !teacher.isAdmin) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền admin' });
    }
    
    // Attach admin info including role and managed schools
    req.adminInfo = {
      email: teacher.email,
      school: teacher.truong,
      hoten: teacher.hoten,
      adminRole: teacher.adminRole,
      adminSchools: teacher.adminSchools,
      isAdmin: true
    };
    next();
  } catch (err) {
    console.error('verifyAdminToken error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// Admin login
app.post('/api/admin/login', (req, res) => {
  try {
    const { school, email, password } = req.body || {};
    const emailNorm = String(email || '').trim().toLowerCase();
    const schoolNorm = String(school || '').trim();
    const pwdNorm = String(password || '').trim();
    
    if (!emailNorm || !schoolNorm || !pwdNorm) {
      return res.json({ success: false, message: 'Vui lòng nhập đầy đủ thông tin' });
    }
    
    const teacher = adminManager.findTeacherByEmailAndSchool(emailNorm, schoolNorm);
    if (!teacher) {
      return res.json({ success: false, message: 'Không tìm thấy tài khoản' });
    }
    
    if (teacher.matkhau !== pwdNorm) {
      return res.json({ success: false, message: 'Sai mật khẩu' });
    }
    
    if (!teacher.isAdmin) {
      return res.json({ success: false, message: 'Bạn không có quyền admin' });
    }
    
    const token = Buffer.from(JSON.stringify({ 
      email: emailNorm, 
      school: schoolNorm, 
      isAdmin: true,
      adminRole: teacher.adminRole,
      adminSchools: teacher.adminSchools,
      ts: Date.now() 
    })).toString('base64');
    
    res.json({ 
      success: true, 
      isAdmin: true,
      token,
      hoten: teacher.hoten,
      email: teacher.email,
      school: teacher.truong,
      adminRole: teacher.adminRole,
      adminSchools: teacher.adminSchools
    });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Admin stats
app.get('/api/admin/stats', verifyAdminToken, (req, res) => {
  try {
    const stats = adminManager.getStatistics();
    res.json({ success: true, stats });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Get all teachers (filtered by admin's managed schools)
app.get('/api/admin/teachers', verifyAdminToken, (req, res) => {
  try {
    const { teachers, schools } = adminManager.getTeachers();
    const { adminRole, adminSchools } = req.adminInfo;
    
    // Super admin can see all
    if (adminRole === 'super') {
      return res.json({ success: true, teachers, schools, adminRole, adminSchools: ['*'] });
    }
    
    // Filter teachers by managed schools
    const managedSchools = adminManager.getAdminManagedSchools(req.adminInfo, schools);
    const filteredTeachers = teachers.filter(t => 
      adminManager.canAdminManageSchool(req.adminInfo, t.truong)
    );
    
    res.json({ success: true, teachers: filteredTeachers, schools: managedSchools, adminRole, adminSchools });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Add teacher (only if admin can manage the school)
app.post('/api/admin/teachers/add', verifyAdminToken, (req, res) => {
  try {
    const { truong } = req.body;
    
    // Check if admin can manage this school
    if (!adminManager.canAdminManageSchool(req.adminInfo, truong)) {
      return res.json({ success: false, error: 'Bạn không có quyền thêm giáo viên vào trường này' });
    }
    
    const result = adminManager.addTeacher(req.body);
    res.json(result);
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Update teacher (only if admin can manage the school)
app.post('/api/admin/teachers/update', verifyAdminToken, (req, res) => {
  try {
    const { email, school, updates } = req.body || {};
    
    // Check if admin can manage this school
    if (!adminManager.canAdminManageSchool(req.adminInfo, school)) {
      return res.json({ success: false, error: 'Bạn không có quyền sửa giáo viên của trường này' });
    }
    
    // If updating school, check permission for new school too
    if (updates && updates.truong && updates.truong !== school) {
      if (!adminManager.canAdminManageSchool(req.adminInfo, updates.truong)) {
        return res.json({ success: false, error: 'Bạn không có quyền chuyển giáo viên sang trường này' });
      }
    }
    
    const result = adminManager.updateTeacher(email, school, updates);
    res.json(result);
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Delete teacher (only if admin can manage the school)
app.post('/api/admin/teachers/delete', verifyAdminToken, (req, res) => {
  try {
    const { email, school } = req.body || {};
    
    // Check if admin can manage this school
    if (!adminManager.canAdminManageSchool(req.adminInfo, school)) {
      return res.json({ success: false, error: 'Bạn không có quyền xóa giáo viên của trường này' });
    }
    
    const result = adminManager.deleteTeacher(email, school);
    res.json(result);
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Export teachers Excel
app.get('/api/admin/teachers/export', verifyAdminToken, (req, res) => {
  try {
    const filePath = path.join(__dirname, 'data', 'TKGiaoVien.xlsx');
    if (fs.existsSync(filePath)) {
      res.download(filePath, 'TKGiaoVien.xlsx');
    } else {
      res.status(404).json({ success: false, message: 'File không tồn tại' });
    }
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Get all students (filtered by admin's managed schools)
app.get('/api/admin/students', verifyAdminToken, (req, res) => {
  try {
    const { students, classes, schools } = adminManager.getStudents();
    const { adminRole, adminSchools } = req.adminInfo;
    
    // Super admin can see all
    if (adminRole === 'super') {
      return res.json({ success: true, students, classes, schools, adminRole, adminSchools: ['*'] });
    }
    
    // Filter students by managed schools
    const filteredStudents = students.filter(s => 
      adminManager.canAdminManageSchool(req.adminInfo, s.truong)
    );
    
    // Get classes from filtered students
    const filteredClasses = [...new Set(filteredStudents.map(s => s.lop))].filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    
    // Get managed schools
    const managedSchools = adminManager.getAdminManagedSchools(req.adminInfo, schools || []);
    
    res.json({ 
      success: true, 
      students: filteredStudents, 
      classes: filteredClasses, 
      schools: managedSchools,
      adminRole, 
      adminSchools 
    });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Add student (only if admin can manage the school)
app.post('/api/admin/students/add', verifyAdminToken, (req, res) => {
  try {
    const { truong } = req.body;
    
    // Check if admin can manage this school
    if (truong && !adminManager.canAdminManageSchool(req.adminInfo, truong)) {
      return res.json({ success: false, error: 'Bạn không có quyền thêm học sinh vào trường này' });
    }
    
    const result = adminManager.addStudent(req.body);
    res.json(result);
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Update student
app.post('/api/admin/students/update', verifyAdminToken, (req, res) => {
  try {
    const { className, name, updates } = req.body || {};
    const result = adminManager.updateStudent(className, name, updates);
    res.json(result);
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Delete student
app.post('/api/admin/students/delete', verifyAdminToken, (req, res) => {
  try {
    const { className, name } = req.body || {};
    const result = adminManager.deleteStudent(className, name);
    res.json(result);
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Bulk import students
app.post('/api/admin/students/bulk', verifyAdminToken, (req, res) => {
  try {
    const { students } = req.body || {};
    if (!Array.isArray(students)) {
      return res.json({ success: false, error: 'Dữ liệu không hợp lệ' });
    }
    const result = adminManager.bulkAddStudents(students);
    res.json(result);
  } catch (e) {
    res.status(500).json({ success: false, error: e.message });
  }
});

// Export students Excel
app.get('/api/admin/students/export', verifyAdminToken, (req, res) => {
  try {
    const filePath = path.join(__dirname, 'data', 'danhsachhocsinh.xlsx');
    if (fs.existsSync(filePath)) {
      res.download(filePath, 'danhsachhocsinh.xlsx');
    } else {
      res.status(404).json({ success: false, message: 'File không tồn tại' });
    }
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Get available folders
app.get('/api/admin/folders', verifyAdminToken, (req, res) => {
  try {
    const folders = adminManager.getAvailableFolders();
    res.json({ success: true, folders });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Get admin config
app.get('/api/admin/config', verifyAdminToken, (req, res) => {
  try {
    const config = adminManager.getAdminConfig();
    res.json({ success: true, config });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Update admin config
app.post('/api/admin/config', verifyAdminToken, (req, res) => {
  try {
    const result = adminManager.updateAdminConfig(req.body);
    res.json({ success: result });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Invalidate cache (force reload from Excel)
app.post('/api/admin/cache/invalidate', verifyAdminToken, (req, res) => {
  try {
    adminManager.invalidateCache();
    res.json({ success: true, message: 'Cache đã được xóa' });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// ===== END ADMIN API =====

// API: Kiểm tra mã phòng (cho học sinh)
app.get('/api/room/:roomCode', (req, res) => {
  try {
    const roomCode = String(req.params.roomCode || '').trim().toUpperCase();
    if (!roomCode || roomCode.length < 4) {
      return res.json({ success: false, message: 'Mã phòng không hợp lệ.' });
    }
    const roomInfo = roomManager.findRoom(roomCode);
    if (!roomInfo) {
      return res.json({ success: false, message: 'Không tìm thấy phòng học. Vui lòng kiểm tra lại mã.' });
    }
    res.json({ 
      success: true, 
      roomCode: roomInfo.roomCode,
      teacherName: roomInfo.teacherName,
      school: roomInfo.school,
      hasLesson: roomInfo.hasLesson
    });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// API: Skip room code (single teacher mode)
app.get('/api/room-skip', (req, res) => {
  try {
    const rooms = roomManager.getActiveRooms();
    
    // Nếu có đúng 1 room hoặc không có room nào, cho phép vào
    if (rooms.length <= 1) {
      if (rooms.length === 1) {
        res.json({ 
          success: true, 
          roomCode: rooms[0].roomCode,
          teacherName: rooms[0].teacherName,
          school: rooms[0].school,
          message: 'single-room-mode'
        });
      } else {
        // Không có room nào - tạo room mặc định
        const defaultRoom = roomManager.getOrCreateRoomForTeacher({
          email: 'default@teacher.local',
          name: 'Giáo viên',
          school: ''
        });
        res.json({ 
          success: true, 
          roomCode: defaultRoom.roomCode,
          teacherName: 'Giáo viên',
          school: '',
          message: 'default-room-created'
        });
      }
    } else {
      // Nhiều room - yêu cầu nhập mã
      res.json({ 
        success: false, 
        message: 'multiple-rooms',
        roomCount: rooms.length
      });
    }
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// API: Lấy danh sách phòng đang hoạt động (cho admin)
app.get('/api/rooms', (req, res) => {
  try {
    const rooms = roomManager.getActiveRooms();
    res.json({ success: true, rooms });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// 📚 Broadcast thay đổi bài giảng cho học sinh
app.post('/api/broadcast-lesson-change', (req, res) => {
  try {
    const { lessonPath, lessonTitle } = req.body || {};
    if (!lessonPath) {
      return res.json({ success: false, message: 'Thiếu lessonPath' });
    }
    
    // Tạo mã bài giảng mới
    currentLessonCode = generateLessonCode();
    
    // Cập nhật currentLesson trên server
    currentLesson = {
      path: lessonPath,
      title: lessonTitle || 'Bài giảng'
    };
    currentLessonRev = Date.now();
    
    console.log('📚 [API] Broadcast bài giảng mới:', lessonTitle, '| Mã:', currentLessonCode);
    
    // Reset khóa tham gia khi đổi bài
    lessonJoinLocked = false;
    pendingJoinRequests.clear();
    
    // Reset trạng thái hasJoinedLesson của tất cả học sinh (yêu cầu nhập mã mới)
    students.forEach(student => {
      student.hasJoinedLesson = false;
      student.joinedLessonPath = null;
    });
    
    // Thông báo giáo viên bài giảng đã thay đổi
    if (teacherSocket) {
      io.to(teacherSocket).emit('lessonChanged', {
        lessonPath: lessonPath,
        lessonTitle: lessonTitle,
        lessonCode: currentLessonCode
      });
      io.to(teacherSocket).emit('studentList', students);
    }
    
    // Broadcast tới tất cả học sinh (không tự động tải, chỉ thông báo có bài giảng mới)
    io.emit('lessonAvailable', {
      lessonPath: lessonPath,
      lessonTitle: lessonTitle,
      lessonCode: currentLessonCode,
      rev: currentLessonRev
    });
    
    res.json({ success: true, lessonCode: currentLessonCode });
  } catch (e) {
    console.error('broadcast-lesson-change error:', e);
    res.status(500).json({ success: false, message: e.message });
  }
});

// API: Xác thực mã bài giảng (POST - dùng từ student)
app.post('/api/verify-lesson-code', (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();
  
  if (!code) {
    return res.json({ success: false, message: 'Vui lòng nhập mã bài giảng' });
  }
  
  if (!currentLessonCode || !currentLesson) {
    return res.json({ success: false, message: 'Chưa có bài giảng nào đang được mở' });
  }
  
  if (code !== currentLessonCode) {
    return res.json({ success: false, message: 'Mã bài giảng không đúng' });
  }
  
  // Mã đúng - trả về thông tin bài giảng
  res.json({
    success: true,
    lessonPath: currentLesson.path,
    lessonTitle: currentLesson.title,
    rev: currentLessonRev
  });
});

// API: Xác thực mã bài giảng (GET - giữ lại cho compatibility)
app.get('/api/lesson/verify-code', (req, res) => {
  const code = String(req.query.code || '').trim().toUpperCase();
  
  if (!code) {
    return res.json({ success: false, message: 'Vui lòng nhập mã bài giảng' });
  }
  
  if (!currentLessonCode || !currentLesson) {
    return res.json({ success: false, message: 'Chưa có bài giảng nào đang được mở' });
  }
  
  if (code !== currentLessonCode) {
    return res.json({ success: false, message: 'Mã bài giảng không đúng' });
  }
  
  // Mã đúng - trả về thông tin bài giảng
  res.json({
    success: true,
    lesson: {
      path: currentLesson.path,
      title: currentLesson.title,
      rev: currentLessonRev
    }
  });
});

// API: Lấy thông tin bài giảng hiện tại (cho giáo viên xem mã)
app.get('/api/lesson/current-code', (req, res) => {
  if (!currentLessonCode || !currentLesson) {
    return res.json({ success: false, message: 'Chưa có bài giảng nào đang được mở' });
  }
  
  res.json({
    success: true,
    lessonCode: currentLessonCode,
    lessonTitle: currentLesson.title,
    lessonPath: currentLesson.path
  });
});

// API: Lấy danh sách bài giảng đang hoạt động (cho học sinh)
app.get('/api/active-lessons', (req, res) => {
  if (!currentLesson || !currentLessonCode) {
    return res.json({ success: true, lessons: [] });
  }
  // Chỉ hiển thị khi thực sự đang có giáo viên trình chiếu bài hiện tại
  if (!hasActiveTeacherForLessonPath(currentLesson.path)) {
    return res.json({ success: true, lessons: [] });
  }
  // Lấy tên giáo viên từ roomManager hoặc global
  let teacherName = '';
  try {
    const rooms = roomManager.getActiveRooms();
    if (rooms.length > 0 && rooms[0].teacher) {
      teacherName = rooms[0].teacher.name || rooms[0].teacher.email || '';
    }
    if (!teacherName) teacherName = global._currentTeacherName || 'Giáo viên';
  } catch (_) {
    teacherName = global._currentTeacherName || 'Giáo viên';
  }
  const joinedCount = students.filter(s => s.hasJoinedLesson && s.joinedLessonPath === currentLesson.path).length;
  res.json({
    success: true,
    lessons: [{
      lessonCode: currentLessonCode,
      lessonTitle: currentLesson.title || 'Bài giảng',
      lessonPath: currentLesson.path,
      teacherName: teacherName,
      studentCount: joinedCount,
      locked: !!lessonJoinLocked
    }]
  });
});

// API: Lấy chế độ giảng dạy hiện tại (device / no-device)
app.get('/api/lesson/current-mode', (req, res) => {
  res.json({
    success: true,
    teachMode: currentTeachMode || 'device', // mặc định là device nếu chưa tạo session
    hasSession: !!global.currentTeachingSession,
    sessionId: global.currentTeachingSession?.sessionId || null
  });
});

// API: server boot timestamp (for client auto-refresh)
app.get('/api/server-boot', (req, res) => {
  res.json({ success: true, bootTs: SERVER_BOOT_TS });
});

app.get('/api/current-lesson', (req, res) => {
  try {
    const resolvedState = resolveSavedCurrentLessonState({
      path: currentLesson?.path || '',
      title: currentLesson?.title || ''
    });
    const lessonPath = String(resolvedState?.path || currentLesson?.path || '').trim();
    const lessonTitle = String(currentLesson?.title || '').trim();

    res.json({
      success: true,
      currentLesson: lessonPath
        ? {
            path: lessonPath,
            title: lessonTitle,
            code: String(currentLessonCode || '').trim(),
            rev: currentLessonRev
          }
        : null
    });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// API: Get server info (LAN IP, port)
app.get('/api/server-info', (req, res) => {
  const os = require('os');
  const networkInterfaces = os.networkInterfaces();
  let lanIp = 'localhost';
  for (const name of Object.keys(networkInterfaces)) {
    for (const net of networkInterfaces[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        lanIp = net.address;
        break;
      }
    }
    if (lanIp !== 'localhost') break;
  }
  const port = req.socket.localPort;
  res.json({ success: true, lanIp, port, httpsPort, hostname: os.hostname() });
});

// API: Create remote control token (teacher only)
// Token tự động gắn với bài giảng hiện tại - khi chuyển bài thì token cũ hết hạn
app.post('/api/control/create', (req, res) => {
  try {
    if (!currentLesson || !currentLesson.path) {
      return res.status(400).json({ success: false, message: 'Chưa có bài giảng đang mở' });
    }
    
    // Nếu đã có token cho bài giảng hiện tại, trả về token cũ (không tạo mới)
    if (currentControlToken) {
      const existingInfo = controlTokens.get(currentControlToken);
      if (existingInfo && existingInfo.lessonPath === currentLesson.path) {
        console.log('🎮 [CONTROL] Trả về token hiện có:', currentControlToken, 'cho bài:', currentLesson.path);
        return res.json({
          success: true,
          token: currentControlToken,
          controlUrl: `/control.html?token=${encodeURIComponent(currentControlToken)}`,
          reused: true
        });
      }
      // Token cũ không khớp bài giảng hiện tại, xóa đi
      controlTokens.delete(currentControlToken);
    }
    
    // Tạo token mới cho bài giảng hiện tại
    const token = generateControlToken();
    currentControlToken = token;
    
    controlTokens.set(token, {
      lessonPath: currentLesson.path,
      lessonTitle: currentLesson.title || '',
      createdAt: Date.now()
      // Không có expiresAt - token hết hạn khi chuyển bài giảng
    });
    
    console.log('🎮 [CONTROL] Token mới được tạo:', token, 'cho bài:', currentLesson.path);
    
    return res.json({
      success: true,
      token,
      controlUrl: `/control.html?token=${encodeURIComponent(token)}`
    });
  } catch (e) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// API: Verify remote control token
// Token chỉ hợp lệ nếu khớp với bài giảng đang mở
app.get('/api/control/verify', (req, res) => {
  try {
    const token = String(req.query.token || '').trim();
    if (!token) return res.status(400).json({ success: false, message: 'Missing token' });
    
    // Kiểm tra token có phải là token hiện tại không
    if (token !== currentControlToken) {
      return res.status(404).json({ success: false, message: 'Token đã hết hạn (bài giảng đã thay đổi)' });
    }
    
    const info = controlTokens.get(token);
    if (!info) return res.status(404).json({ success: false, message: 'Token invalid' });
    
    // Kiểm tra token có khớp với bài giảng hiện tại không
    if (!currentLesson || info.lessonPath !== currentLesson.path) {
      return res.status(404).json({ success: false, message: 'Bài giảng đã thay đổi, vui lòng quét QR mới' });
    }
    
    return res.json({
      success: true,
      lessonPath: info.lessonPath,
      lessonTitle: info.lessonTitle || '',
      slideIndex: currentSlide,
      rev: currentLessonRev,
      roster: rosterState
    });
  } catch (e) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// 📖 Đọc danh sách học sinh từ file Excel
// Hỗ trợ cả 2 endpoint: /api/lesson/student-list và /api/students-from-excel
const getStudentsFromExcel = (req, res) => {
  try {
    const excelFilePath = path.join(__dirname, 'data', 'danhsachhocsinh.xlsx');
    
    // Kiểm tra file có tồn tại không
    if (!fs.existsSync(excelFilePath)) {
      return res.status(404).json({ 
        success: false, 
        message: 'Không tìm thấy file danhsachhocsinh.xlsx trong thư mục data' 
      });
    }
    
    // Đọc file Excel
    const workbook = XLSX.readFile(excelFilePath);
    
    // Kiểm tra sheet "danhsachhocsinh" có tồn tại không
    if (!workbook.SheetNames.includes('danhsachhocsinh')) {
      return res.status(400).json({ 
        success: false, 
        message: 'Kh�ng t�m th?y sheet "danhsachhocsinh" trong file Excel'
      });
    }
    
    // �?c sheet "danhsachhocsinh"
    const worksheet = workbook.Sheets['danhsachhocsinh'];
    const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
    
    // B? qua h�ng ti�u d? (d�ng d?u ti�n)
    const students = [];
    const classes = new Set();
    
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (row.length >= 2) {
        const lop = row[0] ? String(row[0]).trim() : '';
        const ten = row[1] ? String(row[1]).trim() : '';
        const pwd = row[2] ? String(row[2]).trim() : '';
        
        if (lop && ten) {
          students.push({ lop, ten, pwd });
          classes.add(lop);
        }
      }
    }
    
    console.log(`✅ Đã đọc ${students.length} học sinh từ file Excel`);
    
    // Trả về danh sách với cờ hasPassword (không trả về mật khẩu thực)
    const safeStudents = students.map(s => ({
      lop: s.lop,
      ten: s.ten,
      hasPassword: !!s.pwd
    }));
    
    res.json({
      success: true,
      students: safeStudents,
      classes: Array.from(classes).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }))
    });
    
  } catch (error) {
    console.error('❌ Lỗi đọc file Excel:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Lỗi đọc file Excel: ' + error.message
    });
  }
};

// Đăng ký cả 2 routes
app.get('/api/students-from-excel', getStudentsFromExcel);
app.get('/api/lesson/student-list', getStudentsFromExcel);

app.get('/api/student-avatars', (req, res) => {
  res.json({
    success: true,
    avatars: buildAiAvatarCatalog()
  });
});

app.get('/api/student-avatars/file/:fileName', (req, res) => {
  const avatar = resolveAiAvatarFile(req.params.fileName);
  if (!avatar) {
    res.status(404).end('Avatar not found');
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(avatar.fullPath);
});

// 📋 API: Lấy danh sách học sinh đang online
app.get('/api/online-students', (req, res) => {
  const list = students.map(s => ({
    name: s.name,
    class: s.class,
    isGroup: s.isGroup,
    hasJoinedLesson: s.hasJoinedLesson,
    avatarUrl: s.avatarUrl || ''
  }));
  res.json({ students: list });
});

// 📋 API: Giáo viên thêm học sinh vào bài giảng (không cần thiết bị)
app.post('/api/add-students-to-lesson', (req, res) => {
  try {
    const { students: studentList, isGroup, groups } = req.body;
    
    if (!Array.isArray(studentList) || studentList.length === 0) {
      return res.json({ success: false, message: 'Không có học sinh để thêm' });
    }
    
    const lessonPath = currentLesson?.path || null;
    const added = [];
    
    if (isGroup && Array.isArray(groups) && groups.length > 0) {
      // Thêm nhiều nhóm
      for (const group of groups) {
        const groupName = String(group.name || '').trim();
        const members = Array.isArray(group.members) ? group.members : [];
        
        if (!groupName || members.length === 0) continue;
        
        // Kiểm tra nhóm đã tồn tại chưa
        const exists = students.find(s => s.name.toLowerCase() === groupName.toLowerCase());
        if (exists) {
          console.log(`⚠️ Nhóm "${groupName}" đã tồn tại, bỏ qua`);
          continue;
        }
        
        // Lấy class từ studentList
        const memberDetails = members.map(name => {
          const st = studentList.find(s => s.name === name);
          return st ? `${st.name} (${st.class})` : name;
        });

        const firstMember = members.length ? studentList.find(s => s.name === members[0]) : null;
        const groupAvatarUrl = String(firstMember?.avatarUrl || '').trim();
        const groupAvatarFileName = String(firstMember?.avatarFileName || '').trim();
        
        const groupStudent = {
          id: 'teacher_added_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
          name: groupName,
          class: 'Nhóm',
          isGroup: true,
          groupMembers: memberDetails,
          score: 0,
          correct: 0,
          wrong: 0,
          totalQuestions: null,
          finishedAt: null,
          online: true,
          lastSeen: new Date().toISOString(),
          hasJoinedLesson: true,
          joinedLessonPath: lessonPath,
          addedByTeacher: true,
          avatarUrl: groupAvatarUrl,
          avatarFileName: groupAvatarFileName
        };
        
        students.push(groupStudent);
        added.push(groupName);
        console.log(`✅ Giáo viên thêm nhóm "${groupName}" với ${members.length} thành viên`);
      }
      
    } else {
      // Thêm như cá nhân
      for (const s of studentList) {
        const name = String(s.name || '').trim();
        const className = String(s.class || '').trim();
        const avatarUrl = String(s.avatarUrl || '').trim();
        const avatarFileName = String(s.avatarFileName || '').trim();
        
        if (!name) continue;
        
        // Kiểm tra đã tồn tại chưa
        const exists = students.find(st => st.name.toLowerCase() === name.toLowerCase());
        if (exists) continue;
        
        const student = {
          id: 'teacher_added_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
          name: name,
          class: className,
          isGroup: false,
          groupMembers: [],
          score: 0,
          correct: 0,
          wrong: 0,
          totalQuestions: null,
          finishedAt: null,
          online: true,
          lastSeen: new Date().toISOString(),
          hasJoinedLesson: true,
          joinedLessonPath: lessonPath,
          addedByTeacher: true,
          avatarUrl,
          avatarFileName
        };
        
        students.push(student);
        added.push(name);
        console.log(`✅ Giáo viên thêm học sinh "${name}"`);
      }
    }
    
    // Cập nhật danh sách cho giáo viên
    if (teacherSocket) {
      io.to(teacherSocket).emit('studentList', students);
    }
    
    // Cập nhật rosterState để control.html có thể lấy được danh sách
    const rosterFromStudents = students
      .filter(s => s.hasJoinedLesson)
      .map((s, idx) => ({ id: idx + 1, name: s.name }));
    const groupsFromStudents = students
      .filter(s => s.isGroup && s.hasJoinedLesson)
      .map(s => ({ name: s.name, members: s.groupMembers || [] }));
    
    rosterState = {
      active: rosterFromStudents.length > 0,
      className: rosterState.className || '',
      roster: rosterFromStudents,
      groups: groupsFromStudents
    };
    
    // Broadcast cho control.html và các clients khác
    io.emit('rosterUpdated', rosterState);
    
    res.json({ success: true, added, total: students.length });
    
  } catch (e) {
    console.error('Lỗi thêm học sinh:', e);
    res.json({ success: false, message: 'Lỗi server' });
  }
});

// � API: Validate mật khẩu học sinh
app.post('/api/validate-student-password', (req, res) => {
  const { name, class: className, password } = req.body;
  const result = validateStudentPassword(name, className, password);
  res.json(result);
});

// �📚 API: Lấy danh sách bài giảng theo cấu trúc thư mục
app.get('/api/lessons', verifyTeacherToken, (req, res) => {
  try {
    const dataDir = path.join(__dirname, 'data');
    const structure = {};
    
    // Lấy thông tin phân quyền từ teacher token
    const allowedFolders = req.teacherInfo?.allowedFolders || null;
    const isAdmin = req.teacherInfo?.isAdmin !== false; // Default to admin if no token

    // Đọc các thư mục Khối
    const grades = fs.readdirSync(dataDir).filter(item => {
      const itemPath = path.join(dataDir, item);
      return fs.statSync(itemPath).isDirectory() && item.startsWith('Khối');
    });

    grades.sort((a, b) => {
      const numA = parseInt(a.match(/\d+/)?.[0] || '0');
      const numB = parseInt(b.match(/\d+/)?.[0] || '0');
      return numA - numB;
    });

    grades.forEach(grade => {
      const gradePath = path.join(dataDir, grade);
      const gradeStructure = {};

      // Đọc các thư mục môn học
      const subjects = fs.readdirSync(gradePath).filter(item => {
        const itemPath = path.join(gradePath, item);
        return fs.statSync(itemPath).isDirectory();
      });

      subjects.forEach(subject => {
        // Kiểm tra quyền truy cập thư mục
        const folderPath = `${grade}/${subject}`;
        if (!isAdmin && allowedFolders && !isLessonPathAllowed(folderPath, allowedFolders)) {
          return; // Bỏ qua thư mục không được phép
        }
        
        const subjectPath = path.join(gradePath, subject);
        
        // Đọc các file bài giảng (.js)
        const lessons = fs.readdirSync(subjectPath).filter(file => {
          return file.endsWith('.js');
        });

        gradeStructure[subject] = lessons.map(lesson => {
          const lessonPath = path.join(gradePath, subject, lesson);
          const stats = fs.statSync(lessonPath);
          
          // Đọc title từ file nếu có
          let title = lesson.replace('.js', '');
          try {
            const content = fs.readFileSync(lessonPath, 'utf8');
            const titleMatch = content.match(/window\.questionsData\s*=\s*\[\s*[`'"]([^`'"]+)[`'"]/);
            if (titleMatch) {
              title = titleMatch[1];
            }
          } catch (e) {
            // Nếu không đọc được title, dùng tên file
          }

          return {
            filename: lesson,
            title: title,
            path: path.join('data', grade, subject, lesson).replace(/\\/g, '/'),
            size: stats.size,
            modified: stats.mtime
          };
        });
      });
      
      // Chỉ thêm khối nếu có ít nhất 1 môn học được phép truy cập
      if (Object.keys(gradeStructure).length > 0) {
        structure[grade] = gradeStructure;
      }
    });

    res.json({
      success: true,
      structure: structure,
      isRestricted: !isAdmin && allowedFolders ? true : false
    });
  } catch (error) {
    console.error('❌ Lỗi đọc danh sách bài giảng:', error);
    res.status(500).json({
      success: false,
      message: 'Lỗi đọc danh sách bài giảng: ' + error.message
    });
  }
});

// ===== API: Tìm bài giảng theo mã =====
app.get('/api/lesson/find-by-code', (req, res) => {
  const code = String(req.query.code || '').trim().toUpperCase();
  
  if (!code) {
    return res.json({ success: false, message: 'Vui lòng nhập mã bài giảng' });
  }
  
  try {
    const dataDir = path.join(__dirname, 'data');
    let foundLesson = null;
    
    // Tìm trong tất cả các khối
    const grades = fs.readdirSync(dataDir).filter(item => {
      const itemPath = path.join(dataDir, item);
      return fs.existsSync(itemPath) && fs.statSync(itemPath).isDirectory() && item.startsWith('Khối');
    });
    
    for (const grade of grades) {
      if (foundLesson) break;
      
      const gradePath = path.join(dataDir, grade);
      const subjects = fs.readdirSync(gradePath).filter(item => {
        const itemPath = path.join(gradePath, item);
        return fs.existsSync(itemPath) && fs.statSync(itemPath).isDirectory();
      });
      
      for (const subject of subjects) {
        if (foundLesson) break;
        
        const subjectPath = path.join(gradePath, subject);
        const lessons = fs.readdirSync(subjectPath).filter(file => file.endsWith('.js'));
        
        for (const lesson of lessons) {
          // Tạo mã từ tên file (loại bỏ .js, viết hoa, bỏ dấu)
          const lessonName = lesson.replace('.js', '');
          const lessonCode = lessonName
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // Bỏ dấu
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '');
          
          // So sánh mã
          if (lessonCode === code || lessonCode.includes(code) || code.includes(lessonCode)) {
            const lessonPath = path.join(gradePath, subject, lesson);
            
            // Đọc title từ file
            let title = lessonName;
            try {
              const content = fs.readFileSync(lessonPath, 'utf8');
              const titleMatch = content.match(/window\.questionsData\s*=\s*\[\s*[`'"]([^`'"]+)[`'"]/);
              if (titleMatch) {
                title = titleMatch[1];
              }
            } catch (e) {}
            
            // Trích xuất khối từ tên thư mục
            const gradeMatch = grade.match(/Khối\s*(\d+)/i);
            const gradeNum = gradeMatch ? gradeMatch[1] : null;
            
            foundLesson = {
              path: path.join('data', grade, subject, lesson).replace(/\\/g, '/'),
              title: title,
              grade: gradeNum,
              subject: subject,
              code: lessonCode,
              rev: Date.now().toString()
            };
            break;
          }
        }
      }
    }
    
    if (foundLesson) {
      res.json({ success: true, lesson: foundLesson });
    } else {
      res.json({ success: false, message: 'Không tìm thấy bài giảng với mã: ' + code });
    }
    
  } catch (error) {
    console.error('❌ Lỗi tìm bài giảng:', error);
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
});

// ===== SCORES DASHBOARD API (aggregate history across lessons) =====
function parseGradeSubjectFromLessonRelPath(lessonRelPath) {
  try {
    const norm = String(lessonRelPath || '').replace(/\\/g, '/');
    const parts = norm.split('/').filter(Boolean);
    // Expect: data/Kh?i X/<Subject>/<file>.js
    const dataIdx = parts.indexOf('data');
    if (dataIdx >= 0 && parts.length >= dataIdx + 4) {
      return {
        grade: parts[dataIdx + 1] || '',
        subject: parts[dataIdx + 2] || ''
      };
    }
  } catch {
    // ignore
  }
  return { grade: '', subject: '' };
}

function listAllLessonItems() {
  const items = [];
  const dataDir = path.join(__dirname, 'data');
  if (!fs.existsSync(dataDir)) return items;

  const grades = fs.readdirSync(dataDir).filter((item) => {
    const itemPath = path.join(dataDir, item);
    return fs.existsSync(itemPath) && fs.statSync(itemPath).isDirectory() && item.startsWith('Khối');
  });

  grades.sort((a, b) => {
    const numA = parseInt(a.match(/\d+/)?.[0] || '0', 10);
    const numB = parseInt(b.match(/\d+/)?.[0] || '0', 10);
    return numA - numB;
  });

  grades.forEach((grade) => {
    const gradePath = path.join(dataDir, grade);
    const subjects = fs.readdirSync(gradePath).filter((item) => {
      const itemPath = path.join(gradePath, item);
      return fs.existsSync(itemPath) && fs.statSync(itemPath).isDirectory();
    });

    subjects.forEach((subject) => {
      const subjectPath = path.join(gradePath, subject);
      const lessons = fs.readdirSync(subjectPath).filter((file) => file.endsWith('.js'));
      lessons.forEach((lessonFile) => {
        const lessonFullPath = path.join(subjectPath, lessonFile);
        const relPath = path.join('data', grade, subject, lessonFile).replace(/\\/g, '/');
        items.push({ grade, subject, lessonFile, lessonFullPath, lessonPath: relPath });
      });
    });
  });

  return items;
}

// ===== Subject folder management + lesson path aliases (to preserve score links) =====
const PATH_ALIASES_FILE = path.join(__dirname, 'data', '_path-aliases.json');

function sanitizeSinglePathSegment(name, label) {
  const v = String(name || '').trim();
  if (!v) throw new Error(`${label || 'T�n'} kh�ng h?p l?`);
  if (v.length > 80) throw new Error(`${label || 'T�n'} qu� d�i`);
  if (v.includes('..')) throw new Error(`${label || 'T�n'} kh�ng h?p l?`);
  if (/[\\/]/.test(v)) throw new Error(`${label || 'T�n'} kh�ng du?c ch?a d?u / ho?c \\`);
  if (/[:*?"<>|\u0000]/.test(v)) throw new Error(`${label || 'T�n'} ch?a k� t? kh�ng h?p l?`);
  return v;
}

function loadPathAliases() {
  const obj = safeReadJsonFile(PATH_ALIASES_FILE, {});
  if (!obj || typeof obj !== 'object') return {};
  return obj;
}

function savePathAliases(aliases) {
  safeWriteJsonFile(PATH_ALIASES_FILE, aliases && typeof aliases === 'object' ? aliases : {}, { pretty: true });
}

function resolveLessonPathAlias(lessonPath) {
  try {
    const aliases = loadPathAliases();
    let cur = String(lessonPath || '').trim();
    if (!cur) return '';

    const seen = new Set();
    while (aliases && typeof aliases === 'object' && aliases[cur]) {
      if (seen.has(cur)) break;
      seen.add(cur);
      cur = String(aliases[cur] || '').trim();
      if (!cur) break;
    }
    return cur;
  } catch {
    return String(lessonPath || '').trim();
  }
}

function upsertLessonPathAliases(pairs) {
  const aliases = loadPathAliases();
  const next = aliases && typeof aliases === 'object' ? aliases : {};
  (pairs || []).forEach((p) => {
    const from = String(p?.from || '').trim();
    const to = String(p?.to || '').trim();
    if (!from || !to) return;
    if (from === to) return;
    next[from] = to;
  });
  savePathAliases(next);
}

function getGradeDirPath(grade) {
  return path.join(__dirname, 'data', grade);
}

function getSubjectDirPath(grade, subject) {
  return path.join(__dirname, 'data', grade, subject);
}

app.post('/api/subjects/add', (req, res) => {
  try {
    const grade = sanitizeSinglePathSegment(req.body?.grade, 'Kh?i');
    const subject = sanitizeSinglePathSegment(req.body?.subject, 'M�n');

    const gradeDir = getGradeDirPath(grade);
    ensureDir(gradeDir);

    const subjectDir = getSubjectDirPath(grade, subject);
    if (fs.existsSync(subjectDir)) {
      return res.json({ success: false, message: 'M�n h?c d� t?n t?i' });
    }
    ensureDir(subjectDir);
    return res.json({ success: true });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
});

app.post('/api/subjects/rename', (req, res) => {
  try {
    const grade = sanitizeSinglePathSegment(req.body?.grade, 'Kh?i');
    const oldSubject = sanitizeSinglePathSegment(req.body?.oldSubject, 'M�n cu');
    const newSubject = sanitizeSinglePathSegment(req.body?.newSubject, 'M�n m?i');
    if (oldSubject === newSubject) {
      return res.json({ success: true, message: 'Kh�ng c� thay d?i' });
    }

    const oldDir = getSubjectDirPath(grade, oldSubject);
    const newDir = getSubjectDirPath(grade, newSubject);
    if (!fs.existsSync(oldDir)) return res.status(404).json({ success: false, message: 'Kh�ng t�m th?y m�n cu' });
    if (fs.existsSync(newDir)) return res.status(409).json({ success: false, message: 'M�n m?i d� t?n t?i' });

    // Capture lesson files for alias mapping (legacy results may still reference old lessonPath)
    const lessonFiles = (() => {
      try {
        return fs.readdirSync(oldDir).filter((f) => f.endsWith('.js'));
      } catch {
        return [];
      }
    })();

    fs.renameSync(oldDir, newDir);

    const pairs = lessonFiles.map((f) => ({
      from: path.join('data', grade, oldSubject, f).replace(/\\/g, '/'),
      to: path.join('data', grade, newSubject, f).replace(/\\/g, '/')
    }));
    upsertLessonPathAliases(pairs);

    return res.json({ success: true });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
});

app.post('/api/subjects/delete', (req, res) => {
  try {
    const grade = sanitizeSinglePathSegment(req.body?.grade, 'Kh?i');
    const subject = sanitizeSinglePathSegment(req.body?.subject, 'M�n');

    const subjectDir = getSubjectDirPath(grade, subject);
    if (!fs.existsSync(subjectDir)) return res.status(404).json({ success: false, message: 'Kh�ng t�m th?y m�n h?c' });

    // Safety: move to trash instead of permanent delete
    const trashDir = path.join(__dirname, 'trash');
    ensureDir(trashDir);
    const stamp = Date.now();
    const safeLabel = `${grade}_${subject}`.replace(/\s+/g, '_').replace(/[^\p{L}\p{N}_-]/gu, '');
    const dest = path.join(trashDir, `subject_${stamp}_${safeLabel}`);
    fs.renameSync(subjectDir, dest);

    return res.json({ success: true, movedTo: path.relative(__dirname, dest).replace(/\\/g, '/') });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
});

function extractLessonPathFromLegacyResultsPayload(payload) {
  try {
    if (!payload || typeof payload !== 'object') return '';
    const individualScores = Array.isArray(payload.individualScores) ? payload.individualScores : [];
    for (const s of individualScores) {
      const answers = s && typeof s === 'object' ? s.answers : null;
      if (!answers || typeof answers !== 'object') continue;
      for (const k of Object.keys(answers)) {
        const a = answers[k];
        const lp = a?.source?.lessonPath;
        if (lp && typeof lp === 'string') {
          const v = lp.trim();
          if (v) return v;
        }
      }
    }
  } catch (_) {
    // ignore
  }
  return '';
}

// Legacy function loadLegacyAttemptsFromResultsDir đã bị xóa
// Hệ thống chỉ sử dụng nguồn dữ liệu mới từ {lesson}/scores/history_run_*.json

app.get('/api/scores/dashboard', verifyTeacherToken, (req, res) => {
  try {
    const qGrade = String(req.query?.grade || '').trim();
    const qSubject = String(req.query?.subject || '').trim();
    const qClass = String(req.query?.class || '').trim();

    const includeFilters = String(req.query?.includeFilters || '').trim() === '1';
    
    // Lấy thông tin phân quyền từ teacher token
    const allowedFolders = req.teacherInfo?.allowedFolders || null;
    const isAdmin = req.teacherInfo?.isAdmin !== false;

    const lessonItems = listAllLessonItems();
    const attempts = [];
    const lessonsWithScoresSet = new Set();
    const lessonsOpenedSet = new Set();
    const participatingStudentKeysSet = new Set();
    const openRunsByLessonMap = new Map();
    let totalLessonOpens = 0;

    const classSet = new Set();
    const subjectSet = new Set();
    const lessonHistoryMap = new Map();
    const rosterClassSet = new Set();

    lessonItems.forEach((lesson) => {
      if (qGrade && qGrade !== 'all' && lesson.grade !== qGrade) return;
      if (qSubject && qSubject !== 'all' && lesson.subject !== qSubject) return;
      
      // Kiểm tra quyền truy cập thư mục
      if (!isAdmin && allowedFolders && !isLessonPathAllowed(lesson.lessonPath, allowedFolders)) {
        return; // Bỏ qua bài giảng không được phép
      }

      const scoresDir = getScoresDirForLessonFullPath(lesson.lessonFullPath);
      if (!fs.existsSync(scoresDir)) return;

      const historyFiles = fs.readdirSync(scoresDir)
        .filter((f) => /^history_run_\d+_/.test(f) && f.endsWith('.json'))
        .map((f) => {
          const full = path.join(scoresDir, f);
          let mtimeMs = 0;
          try { mtimeMs = fs.statSync(full).mtimeMs || 0; } catch (_) { /* ignore */ }
          return { f, full, mtimeMs };
        })
        .sort((a, b) => a.mtimeMs - b.mtimeMs);

      let hasAnyPayload = false;

      const consumePayloadRows = (payload, filename, isLiveRun) => {
        if (!payload || typeof payload !== 'object') return false;
        const rows = Array.isArray(payload.rows) ? payload.rows : [];
        if (rows.length === 0) return false;

        hasAnyPayload = true;
        lessonsWithScoresSet.add(lesson.lessonPath);

        const payloadEndedAt = String(payload.endedAt || payload.lastUpdatedAt || '').trim();
        const payloadStartedAt = String(payload.startedAt || '').trim();
        const runNumber = Number(payload.runNumber) || null;
        const totalPoints = Number(payload.totalPoints) || 0;
        const lessonTitle = String(payload.lessonTitle || '').trim() || lesson.lessonFile.replace(/\.js$/i, '');

        let lessonHistory = lessonHistoryMap.get(lesson.lessonPath);
        if (!lessonHistory) {
          lessonHistory = {
            lessonPath: lesson.lessonPath,
            lessonTitle,
            grade: lesson.grade,
            subject: lesson.subject,
            lastAt: '',
            attemptsCount: 0,
            studentNames: new Set(),
            participantKeys: new Set(),
            openedCount: 0,
            openRunCount: 0,
            activityCount: 0,
            navigateCount: 0,
            joinCount: 0,
            submitCount: 0,
            gradeCount: 0,
            totalScoreSum: 0,
            totalScore10Sum: 0,
            totalPointsSum: 0,
            totalDurationMs: 0,
            timedCount: 0,
            runs: []
          };
          lessonHistoryMap.set(lesson.lessonPath, lessonHistory);
        }

        const runStudents = [];
        let runScoreSum = 0;
        let runScore10Sum = 0;
        let runPointsSum = 0;
        let runDurationMsSum = 0;
        let runTimedCount = 0;
        let runCorrectSum = 0;
        let runWrongSum = 0;

        rows.forEach((r) => {
          const cls = String(r?.class || '').trim() || 'N/A';
          const name = String(r?.name || '').trim() || '';
          if (!name) return;
          if (qClass && qClass !== 'all' && cls !== qClass) return;

          const score = Number(r?.score) || 0;
          const total = Number(r?.total) || totalPoints || 0;
          const correct = Number(r?.correct) || 0;
          const wrong = Number(r?.wrong) || 0;
          const score10 = Number.isFinite(Number(r?.score10))
            ? Number(r.score10)
            : (total > 0 ? Number(((score / total) * 10).toFixed(2)) : score);
          const percent = Number.isFinite(Number(r?.percent))
            ? Number(r.percent)
            : (total > 0 ? Math.round((score / total) * 100) : 0);
          const timeSpentMs = Number.isFinite(Number(r?.timeSpentMs)) ? Number(r.timeSpentMs) : null;
          const timeSpentText = String(r?.timeSpentText || '').trim() || (Number.isFinite(timeSpentMs) ? formatDurationMs(timeSpentMs) : '');
          const startedAt = String(r?.startedAt || payloadStartedAt || '').trim();
          const finishedAt = String(r?.finishedAt || r?.submittedAt || payloadEndedAt || '').trim();
          const submittedAt = String(r?.submittedAt || finishedAt || '').trim();
          const rankTimeMs = Number.isFinite(Number(r?.rankTimeMs)) ? Number(r.rankTimeMs) : (Number.isFinite(timeSpentMs) ? timeSpentMs : Number.POSITIVE_INFINITY);

          classSet.add(cls);
          subjectSet.add(String(lesson.subject || '').trim());

          attempts.push({
            grade: lesson.grade,
            subject: lesson.subject,
            lessonPath: lesson.lessonPath,
            lessonTitle,
            runNumber,
            filename,
            isLiveRun: !!isLiveRun,
            startedAt,
            endedAt: finishedAt,
            class: cls,
            name,
            score,
            score10,
            total,
            correct,
            wrong,
            percent,
            timeSpentMs,
            timeSpentText,
            rankTimeMs
          });

          runStudents.push({
            class: cls,
            name,
            groupName: String(r?.groupName || '').trim(),
            score,
            score10,
            total,
            correct,
            wrong,
            percent,
            startedAt,
            endedAt: finishedAt,
            submittedAt,
            timeSpentMs,
            timeSpentText,
            rankTimeMs,
            isFromGroup: !!r?.isFromGroup
          });

          lessonHistory.attemptsCount += 1;
          lessonHistory.studentNames.add(`${cls}||${name}`);
          lessonHistory.participantKeys.add(`${cls}||${name}`);
          participatingStudentKeysSet.add(`${cls}||${name}`);
          lessonHistory.totalScoreSum += score;
          lessonHistory.totalScore10Sum += score10;
          lessonHistory.totalPointsSum += total;
          if (Number.isFinite(timeSpentMs)) {
            lessonHistory.totalDurationMs += timeSpentMs;
            lessonHistory.timedCount += 1;
          }
          if (!lessonHistory.lastAt || String(finishedAt || '').localeCompare(String(lessonHistory.lastAt || '')) > 0) {
            lessonHistory.lastAt = finishedAt || '';
          }

          runScoreSum += score;
          runScore10Sum += score10;
          runPointsSum += total;
          runCorrectSum += correct;
          runWrongSum += wrong;
          if (Number.isFinite(timeSpentMs)) {
            runDurationMsSum += timeSpentMs;
            runTimedCount += 1;
          }
        });

        if (!runStudents.length) return false;

        runStudents.sort((a, b) => {
          const ds = (Number(b.score10) || 0) - (Number(a.score10) || 0);
          if (ds !== 0) return ds;
          const ta = Number.isFinite(Number(a.rankTimeMs)) ? Number(a.rankTimeMs) : Number.POSITIVE_INFINITY;
          const tb = Number.isFinite(Number(b.rankTimeMs)) ? Number(b.rankTimeMs) : Number.POSITIVE_INFINITY;
          const dt = ta - tb;
          if (dt !== 0) return dt;
          return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
        });

        lessonHistory.runs.push({
          filename,
          isLiveRun: !!isLiveRun,
          isActivityOnly: false,
          runNumber,
          startedAt: payloadStartedAt,
          endedAt: payloadEndedAt,
          classes: Array.from(new Set(runStudents.map((student) => String(student?.class || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })),
          studentCount: runStudents.length,
          avgScore10: Number((runScore10Sum / Math.max(1, runStudents.length)).toFixed(2)),
          avgPercent: runPointsSum > 0 ? Math.round((runScoreSum / runPointsSum) * 100) : 0,
          avgTimeMs: runTimedCount > 0 ? Math.round(runDurationMsSum / runTimedCount) : null,
          avgTimeText: runTimedCount > 0 ? formatDurationMs(Math.round(runDurationMsSum / runTimedCount)) : '',
          correctSum: runCorrectSum,
          wrongSum: runWrongSum,
          students: runStudents
        });

        lessonsOpenedSet.add(lesson.lessonPath);
        totalLessonOpens += 1;
        if (isLiveRun) {
          openRunsByLessonMap.set(lesson.lessonPath, (openRunsByLessonMap.get(lesson.lessonPath) || 0) + 1);
        }

        return true;
      };

      historyFiles.forEach(({ f, full }) => {
        const payload = decodeScorePayloadFromDisk(safeReadJsonFile(full, null));
        consumePayloadRows(payload, f, false);
      });

      try {
        const runtimePath = getRuntimeStateFilePathForScoresDir(scoresDir);
        const runtimeState = safeReadJsonFile(runtimePath, null);
        const isActiveRun = !!(runtimeState && typeof runtimeState === 'object' && !runtimeState.endedAt && hasActiveTeacherForLessonPath(lesson.lessonPath));
        if (isActiveRun) {
          const autosavePath = path.join(scoresDir, '_autosave.json');
          const autosavePayload = decodeScorePayloadFromDisk(safeReadJsonFile(autosavePath, null));
          if (autosavePayload && typeof autosavePayload === 'object' && runtimeState && !autosavePayload.startedAt) {
            autosavePayload.startedAt = runtimeState.startedAt || '';
          }
          consumePayloadRows(autosavePayload, '_autosave.json', true);
        }

        const lessonActivityRuns = buildLessonActivityRunGroups(readLessonActivityRecords(lesson.lessonPath, { maxLines: 4000, maxBytes: 4 * 1024 * 1024 }));
        if (lessonActivityRuns.length > 0) {
          let lessonHistory = lessonHistoryMap.get(lesson.lessonPath);
          if (!lessonHistory) {
            lessonHistory = {
              lessonPath: lesson.lessonPath,
              lessonTitle: lesson.lessonFile.replace(/\.js$/i, ''),
              grade: lesson.grade,
              subject: lesson.subject,
              lastAt: '',
              attemptsCount: 0,
              studentNames: new Set(),
              participantKeys: new Set(),
              openedCount: 0,
              openRunCount: 0,
              activityCount: 0,
              navigateCount: 0,
              joinCount: 0,
              submitCount: 0,
              gradeCount: 0,
              totalScoreSum: 0,
              totalScore10Sum: 0,
              totalPointsSum: 0,
              totalDurationMs: 0,
              timedCount: 0,
              runs: []
            };
            lessonHistoryMap.set(lesson.lessonPath, lessonHistory);
          }

          let maxRunNumber = lessonHistory.runs.reduce((max, run) => {
            const n = Number(run?.runNumber);
            return Number.isFinite(n) && n > max ? n : max;
          }, 0);

          lessonActivityRuns.forEach((groupSummary) => {
            const matchingRun = lessonHistory.runs.find((run) => isActivityGroupMatchingRun(groupSummary, run));
            if (matchingRun) {
              mergeActivitySummaryIntoRun(matchingRun, groupSummary);
            } else {
              maxRunNumber += 1;
              const isLiveRun = !!(runtimeState && typeof runtimeState === 'object' && !runtimeState.endedAt && hasActiveTeacherForLessonPath(lesson.lessonPath));
              lessonHistory.runs.push(createActivityOnlyRun(groupSummary, maxRunNumber, isLiveRun));
            }

            lessonsOpenedSet.add(lesson.lessonPath);
            totalLessonOpens += 1;
            lessonHistory.openedCount += 1;

            if (groupSummary?.lastAt && (!lessonHistory.lastAt || compareIsoStrings(groupSummary.lastAt, lessonHistory.lastAt) > 0)) {
              lessonHistory.lastAt = groupSummary.lastAt;
            }

            const isOpen = !!(runtimeState && typeof runtimeState === 'object' && !runtimeState.endedAt && groupSummary?.lastAt && String(groupSummary.lastAt) === String(runtimeState.lastUpdatedAt || groupSummary.lastAt));
            if (isOpen) {
              openRunsByLessonMap.set(lesson.lessonPath, (openRunsByLessonMap.get(lesson.lessonPath) || 0) + 1);
            }

            const participantKeys = Array.isArray(groupSummary?.participantKeys) ? groupSummary.participantKeys : [];
            participantKeys.forEach((k) => {
              if (!k) return;
              lessonHistory.participantKeys.add(k);
              participatingStudentKeysSet.add(k);
            });
            lessonHistory.activityCount += Number(groupSummary?.recordCount) || 0;
            lessonHistory.navigateCount += Number(groupSummary?.navigateCount) || 0;
            lessonHistory.joinCount += Number(groupSummary?.joinCount) || 0;
            lessonHistory.submitCount += Number(groupSummary?.submitCount) || 0;
            lessonHistory.gradeCount += Number(groupSummary?.gradeCount) || 0;
          });

          lessonHistory.openRunCount = openRunsByLessonMap.get(lesson.lessonPath) || lessonHistory.openRunCount || 0;
        }
      } catch (_) {}

      if (!hasAnyPayload) return;
    });

    // Legacy fallback đã bị xóa - chỉ sử dụng nguồn dữ liệu mới từ {lesson}/scores/history_run_*.json

    // Sort attempts newest first
    attempts.sort((a, b) => String(b.endedAt || '').localeCompare(String(a.endedAt || '')));

    // Aggregate per student (class + name)
    const byStudent = new Map();
    const bySubjectStudent = new Map();
    const runKeysByClass = new Map();
    const rosterStudentsByKey = new Map();

    for (const at of attempts) {
      // === Per student ===
      const key = `${at.class}||${at.name}`;
      if (!byStudent.has(key)) {
        byStudent.set(key, {
          class: at.class,
          name: at.name,
          attempts: 0,
          totalScoreSum: 0,
          totalPointsSum: 0,
          correctSum: 0,
          wrongSum: 0,
          scores: [],
          details: [],
          lastAt: ''
        });
      }
      const s = byStudent.get(key);
      s.attempts += 1;
      s.totalScoreSum += Number(at.score) || 0;
      s.totalPointsSum += Number(at.total) || 0;
      s.correctSum += Number(at.correct) || 0;
      s.wrongSum += Number(at.wrong) || 0;
      s.scores.push(`${at.score}/${at.total}`);
      s.details.push({
        lesson: at.lessonTitle || '',
        grade: at.grade || '',
        subject: at.subject || '',
        score: at.score,
          score10: at.score10,
        total: at.total,
        correct: at.correct,
        wrong: at.wrong,
        percent: at.percent,
          timeSpentMs: at.timeSpentMs,
          timeSpentText: at.timeSpentText,
          startedAt: at.startedAt || '',
        date: at.endedAt || ''
      });
      if (!s.lastAt || String(at.endedAt || '').localeCompare(String(s.lastAt || '')) > 0) {
        s.lastAt = at.endedAt || '';
      }

      // === Per student x subject ===
      const subjectKey = `${at.class}||${at.name}`;
      if (!bySubjectStudent.has(subjectKey)) {
        bySubjectStudent.set(subjectKey, {
          class: at.class,
          name: at.name,
          subjects: new Map(),
          overallScoreSum: 0,
          overallPointsSum: 0,
          attempts: 0,
          lastAt: ''
        });
      }
      const ss = bySubjectStudent.get(subjectKey);
      ss.overallScoreSum += Number(at.score) || 0;
      ss.overallPointsSum += Number(at.total) || 0;
      ss.attempts += 1;
      if (!ss.lastAt || String(at.endedAt || '').localeCompare(String(ss.lastAt || '')) > 0) {
        ss.lastAt = at.endedAt || '';
      }
      if (!ss.subjects.has(at.subject)) {
        ss.subjects.set(at.subject, {
          scoreSum: 0,
          pointsSum: 0,
          score10Sum: 0,
          attempts: 0,
          lastAt: ''
        });
      }
      const subj = ss.subjects.get(at.subject);
      subj.scoreSum += Number(at.score) || 0;
      subj.pointsSum += Number(at.total) || 0;
      subj.score10Sum += Number(at.score10) || 0;
      subj.attempts += 1;
      if (!subj.lastAt || String(at.endedAt || '').localeCompare(String(subj.lastAt || '')) > 0) {
        subj.lastAt = at.endedAt || '';
      }
    }

    const byStudentNormalized = new Map();
    byStudent.forEach((value, key) => {
      byStudentNormalized.set(String(key || '').toLowerCase(), value);
    });

    (lessonHistoryMap instanceof Map ? Array.from(lessonHistoryMap.values()) : []).forEach((lesson) => {
      const runs = Array.isArray(lesson?.runs) ? lesson.runs : [];
      runs.forEach((run) => {
        const runKey = [lesson.lessonPath || '', run?.filename || '', run?.runNumber || '', run?.endedAt || run?.startedAt || ''].join('::');
        const runClasses = Array.isArray(run?.classes) ? run.classes : [];
        runClasses.forEach((className) => {
          const cls = String(className || '').trim();
          if (!cls) return;
          if (!runKeysByClass.has(cls)) runKeysByClass.set(cls, new Set());
          runKeysByClass.get(cls).add(runKey);
        });
      });

      lesson.openRunCount = openRunsByLessonMap.get(lesson.lessonPath) || lesson.openRunCount || 0;
      if (lesson.openedCount < runs.length) lesson.openedCount = runs.length;
      runs.forEach((run) => {
        const participantKeys = Array.isArray(run?.activitySummary?.participantKeys)
          ? run.activitySummary.participantKeys
          : (Array.isArray(run?.students)
            ? run.students.map((s) => `${String(s?.class || 'N/A').trim() || 'N/A'}||${String(s?.name || '').trim()}`).filter((v) => v !== 'N/A||')
            : []);
        participantKeys.forEach((k) => {
          if (!k) return;
          lesson.participantKeys.add(k);
          participatingStudentKeysSet.add(k);
        });
      });
    });

    if (!studentExcelCache.students.length) loadStudentExcelCache();
    const selectedGradeNumber = (() => {
      const match = String(qGrade || '').match(/(\d{1,2})/);
      return match ? Number(match[1]) : null;
    })();
    (Array.isArray(studentExcelCache.students) ? studentExcelCache.students : []).forEach((student) => {
      const className = String(student?.lop || '').trim();
      const name = String(student?.ten || '').trim();
      if (!className || !name) return;
      if (qClass && qClass !== 'all' && className !== qClass) return;
      if (selectedGradeNumber && parseKhoiFromStudentClass(className) !== selectedGradeNumber) return;
      rosterClassSet.add(className);
      rosterStudentsByKey.set(`${className}||${name}`.toLowerCase(), {
        class: className,
        name,
        hasPassword: !!student?.pwd
      });
    });

    byStudent.forEach((student, rawKey) => {
      const normalizedKey = String(rawKey || '').toLowerCase();
      if (!rosterStudentsByKey.has(normalizedKey)) {
        rosterStudentsByKey.set(normalizedKey, {
          class: student.class,
          name: student.name,
          hasPassword: false,
          isExtra: true
        });
      }
    });

    const students = Array.from(rosterStudentsByKey.values()).map((baseStudent) => {
      const key = `${baseStudent.class}||${baseStudent.name}`;
      const source = byStudentNormalized.get(String(key || '').toLowerCase()) || null;
      const avgPercent = source && source.totalPointsSum > 0 ? Math.round((source.totalScoreSum / source.totalPointsSum) * 100) : 0;
      const relevantRunCount = runKeysByClass.has(baseStudent.class) ? runKeysByClass.get(baseStudent.class).size : 0;
      const attemptedSubjects = source
        ? Array.from(new Set((Array.isArray(source.details) ? source.details : []).map((detail) => String(detail?.subject || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'vi'))
        : [];
      const participatedCount = source ? Number(source.attempts) || 0 : 0;
      const missedCount = Math.max(0, relevantRunCount - participatedCount);
      const avgScore10 = source && source.totalPointsSum > 0
        ? Number(((source.totalScoreSum / source.totalPointsSum) * 10).toFixed(2))
        : 0;
      return {
        class: baseStudent.class,
        name: baseStudent.name,
        attempts: participatedCount,
        participatedCount,
        missedCount,
        relevantRunCount,
        subject: attemptedSubjects.length ? attemptedSubjects.join(', ') : (qSubject && qSubject !== 'all' ? qSubject : '-'),
        subjects: attemptedSubjects,
        avgPercent,
        avgScore10,
        totalScore: source ? source.totalScoreSum : 0,
        totalPoints: source ? source.totalPointsSum : 0,
        correctTotal: source ? source.correctSum : 0,
        wrongTotal: source ? source.wrongSum : 0,
        scoreHistory: source ? source.scores.join(', ') : '',
        details: source ? source.details : [],
        lastAt: source ? (source.lastAt || '') : '',
        hasPassword: !!baseStudent.hasPassword,
        isExtra: !!baseStudent.isExtra
      };
    });

    students.sort((a, b) => {
      const dc = String(a.class || '').localeCompare(String(b.class || ''), 'vi', { numeric: true });
      if (dc !== 0) return dc;
      const dp = (Number(b.avgPercent) || 0) - (Number(a.avgPercent) || 0);
      if (dp !== 0) return dp;
      const da = (Number(b.attempts) || 0) - (Number(a.attempts) || 0);
      if (da !== 0) return da;
      return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
    });

    const recentAttempts = attempts.slice(0, 60).map(a => ({
      ...a,
      percent: a.total > 0 ? Math.round((a.score / a.total) * 100) : 0
    }));

    const lessonHistory = Array.from(lessonHistoryMap.values()).map((item) => {
      const runs = (Array.isArray(item.runs) ? item.runs.slice() : []).sort((a, b) => {
        const da = String(b.endedAt || b.startedAt || '').localeCompare(String(a.endedAt || a.startedAt || ''));
        if (da !== 0) return da;
        return (Number(b.runNumber) || 0) - (Number(a.runNumber) || 0);
      });
      return {
        lessonPath: item.lessonPath,
        lessonTitle: item.lessonTitle,
        grade: item.grade,
        subject: item.subject,
        studentCount: Math.max(item.studentNames.size, item.participantKeys.size),
        participantCount: item.participantKeys.size,
        attemptsCount: item.attemptsCount,
        runCount: runs.length,
        openedCount: Math.max(Number(item.openedCount) || 0, runs.length),
        openRunCount: Number(item.openRunCount) || 0,
        activityCount: Number(item.activityCount) || 0,
        navigateCount: Number(item.navigateCount) || 0,
        joinCount: Number(item.joinCount) || 0,
        submitCount: Number(item.submitCount) || 0,
        gradeCount: Number(item.gradeCount) || 0,
        avgScore10: item.attemptsCount > 0 ? Number((item.totalScore10Sum / item.attemptsCount).toFixed(2)) : 0,
        avgPercent: item.totalPointsSum > 0 ? Math.round((item.totalScoreSum / item.totalPointsSum) * 100) : 0,
        avgTimeMs: item.timedCount > 0 ? Math.round(item.totalDurationMs / item.timedCount) : null,
        avgTimeText: item.timedCount > 0 ? formatDurationMs(Math.round(item.totalDurationMs / item.timedCount)) : '',
        lastAt: item.lastAt || '',
        runs
      };
    }).sort((a, b) => String(b.lastAt || '').localeCompare(String(a.lastAt || '')));

    // Thống kê theo bài giảng
    const lessonStats = lessonHistory
      .map((item) => ({
        lessonPath: item.lessonPath,
        lessonTitle: item.lessonTitle,
        grade: item.grade,
        subject: item.subject,
        studentCount: item.studentCount,
        participantCount: item.participantCount,
        avgPercent: item.avgPercent,
        avgScore10: item.avgScore10,
        avgTimeMs: item.avgTimeMs,
        avgTimeText: item.avgTimeText,
        runCount: item.runCount,
        openedCount: item.openedCount,
        openRunCount: item.openRunCount,
        attemptsCount: item.attemptsCount,
        lastAt: item.lastAt
      }))
      .sort((a, b) => String(b.lastAt || '').localeCompare(String(a.lastAt || '')));

    const subjectColumns = Array.from(subjectSet).filter(Boolean).sort((a, b) => a.localeCompare(b, 'vi'));
    const subjectMatrixRows = Array.from(bySubjectStudent.values()).map((item) => {
      const subjects = {};
      subjectColumns.forEach((subject) => {
        const sub = item.subjects.get(subject);
        if (!sub) {
          subjects[subject] = { avgPercent: null, avgScore10: null, attempts: 0, lastAt: '' };
          return;
        }
        subjects[subject] = {
          avgPercent: sub.pointsSum > 0 ? Math.round((sub.scoreSum / sub.pointsSum) * 100) : 0,
          avgScore10: sub.attempts > 0 ? Number((sub.score10Sum / sub.attempts).toFixed(2)) : 0,
          attempts: sub.attempts,
          lastAt: sub.lastAt || ''
        };
      });
      const overallPercent = item.overallPointsSum > 0 ? Math.round((item.overallScoreSum / item.overallPointsSum) * 100) : 0;
      return {
        class: item.class,
        name: item.name,
        attempts: item.attempts,
        overallPercent,
        lastAt: item.lastAt || '',
        subjects
      };
    }).sort((a, b) => {
      const dc = String(a.class || '').localeCompare(String(b.class || ''), 'vi', { numeric: true });
      if (dc !== 0) return dc;
      const dp = (Number(b.overallPercent) || 0) - (Number(a.overallPercent) || 0);
      if (dp !== 0) return dp;
      return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
    });

    // Tổng điểm tuyệt đối
    const totalScoreAll = students.reduce((s, st) => s + (Number(st.totalScore) || 0), 0);
    const totalPointsAll = students.reduce((s, st) => s + (Number(st.totalPoints) || 0), 0);
    const overallPercent = totalPointsAll > 0 ? Math.round((totalScoreAll / totalPointsAll) * 100) : 0;
    const overallScore10 = totalPointsAll > 0 ? Number(((totalScoreAll / totalPointsAll) * 10).toFixed(2)) : 0;

    const payload = {
      success: true,
      generatedAt: new Date().toISOString(),
      summary: {
        lessonsWithScores: lessonsWithScoresSet.size,
        lessonsOpened: lessonsOpenedSet.size,
        lessonOpens: totalLessonOpens,
        attempts: attempts.length,
        participants: participatingStudentKeysSet.size,
        students: students.length,
        overallPercent,
        overallScore10
      },
      filters: includeFilters ? {
        grades: Array.from(new Set(lessonItems.map(x => x.grade))).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })),
        subjects: Array.from(new Set(lessonItems.map(x => x.subject))).sort((a, b) => a.localeCompare(b, 'vi')),
        classes: Array.from(new Set([].concat(Array.from(classSet), Array.from(rosterClassSet)))).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }))
      } : undefined,
      students,
      lessonStats,
      recentAttempts,
      lessonHistory,
      subjectMatrix: {
        subjects: subjectColumns,
        rows: subjectMatrixRows
      }
    };

    res.json(payload);
  } catch (error) {
    console.error('? L?i scores/dashboard:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// API đọc nội dung file bài giảng
app.get('/api/lesson/read', verifyTeacherToken, (req, res) => {
  try {
    const lessonPath = req.query.path;
    if (!lessonPath) {
      return res.status(400).json({ success: false, message: 'Thiếu tham số path' });
    }
    
    // Kiểm tra quyền truy cập thư mục
    const allowedFolders = req.teacherInfo?.allowedFolders || null;
    const isAdmin = req.teacherInfo?.isAdmin !== false;
    if (!isAdmin && allowedFolders && !isLessonPathAllowed(lessonPath, allowedFolders)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập bài giảng này' });
    }

    // Chuẩn hóa path: chuyển forward slash thành native path separator
    const normalizedPath = lessonPath.replace(/\//g, path.sep);
    const fullPath = path.join(__dirname, normalizedPath);
    
    console.log('?? �?c file b�i gi?ng:', lessonPath);
    console.log('?? �u?ng d?n d?y d?:', fullPath);
    
    // Kiểm tra file có tồn tại không
    if (!fs.existsSync(fullPath)) {
      console.error('? File kh�ng t?n t?i:', fullPath);
      return res.status(404).json({ 
        success: false, 
        message: 'File kh�ng t?n t?i: ' + fullPath
      });
    }

    // Đọc nội dung file
    const content = fs.readFileSync(fullPath, 'utf8');
    
    console.log('? �?c file th�nh c�ng, size:', content.length, 'bytes');
    
    res.json({
      success: true,
      content: content,
      path: lessonPath
    });
  } catch (error) {
    console.error('? L?i d?c file b�i gi?ng:', error);
    res.status(500).json({
      success: false,
      message: 'L?i d?c file: ' + error.message
    });
  }
});

// API xóa bài giảng (chuyển vào sọt rác)
app.delete('/api/lesson/delete', verifyTeacherToken, (req, res) => {
  try {
    const { path: lessonPath } = req.body;
    
    if (!lessonPath) {
      return res.json({ success: false, message: 'Thiếu đường dẫn file' });
    }
    
    // Kiểm tra quyền truy cập thư mục
    const allowedFolders = req.teacherInfo?.allowedFolders || null;
    const isAdmin = req.teacherInfo?.isAdmin !== false;
    if (!isAdmin && allowedFolders && !isLessonPathAllowed(lessonPath, allowedFolders)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xóa bài giảng này' });
    }
    
    // Chuyển đổi path từ URL format sang Windows format
    const fullPath = path.join(__dirname, lessonPath.replace(/\//g, path.sep));
    console.log('??? X�a file:', fullPath);
    
    // Kiểm tra file có tồn tại không
    if (!fs.existsSync(fullPath)) {
      return res.json({ success: false, message: 'File kh�ng t?n t?i!' });
    }
    
    // Tạo thư mục trash nếu chưa có
    const trashDir = path.join(__dirname, 'trash');
    if (!fs.existsSync(trashDir)) {
      fs.mkdirSync(trashDir, { recursive: true });
    }
    
    // Tạo metadata file
    const trashId = Date.now().toString();
    const filename = path.basename(fullPath);
    const trashFilePath = path.join(trashDir, `${trashId}_${filename}`);
    const metadataPath = path.join(trashDir, `${trashId}_metadata.json`);

    // Asset folder: <lessonDir>/<lessonId>/
    const lessonDir = path.dirname(fullPath);
    const lessonId = path.basename(fullPath, '.js');
    const assetsDir = path.join(lessonDir, lessonId);
    const assetsTrashName = `${trashId}_assets_${lessonId}`;
    const assetsTrashPath = path.join(trashDir, assetsTrashName);
    
    // Lưu metadata
    const metadata = {
      id: trashId,
      filename: filename,
      originalPath: lessonPath,
      deletedAt: new Date().toISOString(),
      assets: null
    };

    // Move assets folder into trash if it exists
    if (fs.existsSync(assetsDir)) {
      try {
        fs.renameSync(assetsDir, assetsTrashPath);
        metadata.assets = {
          originalAssetsPath: path.posix.join(path.posix.dirname(lessonPath), lessonId),
          trashName: assetsTrashName
        };
        console.log('✅ Đã chuyển thư mục asset vào sọt rác:', assetsTrashPath);
      } catch (e) {
        console.warn('⚠️ Không thể chuyển thư mục asset:', e.message);
      }
    }

    // Move history folder into trash if it exists
    const historyDir = path.join(lessonDir, lessonId, 'history');
    const altHistoryDir = path.join(lessonDir, 'history');
    const historyToMove = fs.existsSync(historyDir) ? historyDir : (fs.existsSync(altHistoryDir) ? altHistoryDir : null);
    if (historyToMove) {
      try {
        const historyTrashName = `${trashId}_history_${lessonId}`;
        fs.renameSync(historyToMove, path.join(trashDir, historyTrashName));
        metadata.history = { trashName: historyTrashName };
        console.log('✅ Đã chuyển thư mục history vào sọt rác');
      } catch (e) {
        console.warn('⚠️ Không thể chuyển thư mục history:', e.message);
      }
    }
    
    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2), 'utf8');
    
    // Di chuyển file vào trash
    fs.renameSync(fullPath, trashFilePath);
    console.log('? �� chuy?n file v�o s?t r�c:', trashFilePath);
    
    res.json({ success: true, message: '�� chuy?n v�o s?t r�c' });
  } catch (error) {
    console.error('? L?i x�a b�i gi?ng:', error);
    res.json({ success: false, message: error.message });
  }
});

// API: Parse bài giảng thành JSON (cho visual editor)
app.get('/api/lesson/parse', verifyTeacherToken, (req, res) => {
  try {
    const { path: lessonPath } = req.query;
    
    if (!lessonPath) {
      return res.json({ success: false, message: 'Thiếu đường dẫn file' });
    }
    
    // Kiểm tra quyền truy cập thư mục
    const allowedFolders = req.teacherInfo?.allowedFolders || null;
    const isAdmin = req.teacherInfo?.isAdmin !== false;
    if (!isAdmin && allowedFolders && !isLessonPathAllowed(lessonPath, allowedFolders)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập bài giảng này' });
    }
    
    const fullPath = path.join(__dirname, lessonPath.replace(/\//g, path.sep));
    
    if (!fs.existsSync(fullPath)) {
      return res.json({ success: false, message: 'File kh�ng t?n t?i' });
    }
    
    const content = fs.readFileSync(fullPath, 'utf8');
    
    // Parse JavaScript file to extract questionsData
    let title = '';
    let slides = [];
    
    try {
      // Execute trong sandbox để lấy data
      const sandbox = { window: { questionsData: [] } };
      const code = content.replace('window.questionsData', 'data');
      const wrappedCode = `(function() { let data = []; ${code}; return data; })()`;
      
      const vm = require('vm');
      const result = vm.runInNewContext(wrappedCode, {});
      
      if (Array.isArray(result) && result.length > 0) {
        title = result[0] || '';
        slides = result.slice(1);
      }
    } catch (parseError) {
      console.error('L?i parse:', parseError);
      // Fallback: parse thủ công
      const match = content.match(/window\.questionsData\s*=\s*\[([\s\S]*)\];?/);
      if (match) {
        try {
          const dataStr = '[' + match[1] + ']';
          const parsed = eval(dataStr);
          title = parsed[0] || '';
          slides = parsed.slice(1);
        } catch (e) {
          console.error('Fallback parse failed:', e);
        }
      }
    }
    
    res.json({ success: true, title, slides });
  } catch (error) {
    console.error('? L?i parse b�i gi?ng:', error);
    res.json({ success: false, message: error.message });
  }
});

// API: Lưu bài giảng từ visual editor
app.post('/api/lesson/save-visual', (req, res) => {
  try {
    const { path: lessonPath, title, slides } = req.body;
    
    if (!lessonPath || !title || !Array.isArray(slides)) {
      return res.json({ success: false, message: 'Thi?u d? li?u' });
    }
    
    const fullPath = path.join(__dirname, lessonPath.replace(/\//g, path.sep));

    // Tạo thư mục nếu chưa có (phòng trường hợp path mới)
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    
    // Tạo backup
    if (fs.existsSync(fullPath)) {
      const backupPath = fullPath + '.backup';
      fs.copyFileSync(fullPath, backupPath);
    }
    
    // Generate JavaScript code
    const escapeTemplateLiteral = (value) => {
      return String(value ?? '')
        .replace(/\\/g, '\\\\')
        .replace(/`/g, '\\`')
        .replace(/\$\{/g, '\\${');
    };

    const serializeJsValue = (value) => {
      if (value === undefined) return 'undefined';
      if (value === null) return 'null';
      if (Array.isArray(value)) return JSON.stringify(value);
      const t = typeof value;
      if (t === 'string') return `\`${escapeTemplateLiteral(value)}\``;
      if (t === 'boolean') return value ? 'true' : 'false';
      if (t === 'number') return Number.isFinite(value) ? String(value) : 'null';
      if (t === 'object') return JSON.stringify(value);
      return JSON.stringify(String(value));
    };

    let jsCode = `window.questionsData = [\n`;
    jsCode += `  \`${escapeTemplateLiteral(title)}\`,\n`;
    jsCode += `  //Tiêu đề bài học\n`;
    
    slides.forEach((slide, index) => {
      jsCode += `  {\n`;
      
      // text
      if (slide.text) {
        jsCode += `    text: \`${escapeTemplateLiteral(slide.text)}\`,\n`;
      }
      
      // type
      jsCode += `    type: "${slide.type}",\n`;

      // id (stable identifier for master/child relationships)
      if (slide.id) {
        jsCode += `    id: ${JSON.stringify(String(slide.id))},\n`;
      }

      // parent master link
      if (slide.parentMasterId) {
        jsCode += `    parentMasterId: ${JSON.stringify(String(slide.parentMasterId))},\n`;
      }

      // master game type (only meaningful when type === 'master')
      if (slide.gameType) {
        jsCode += `    gameType: ${JSON.stringify(String(slide.gameType))},\n`;
      }
      
      // options
      if (slide.options) {
        jsCode += `    options: \`${escapeTemplateLiteral(slide.options)}\`,\n`;
      }
      
      // answer
      if (slide.answer !== undefined && slide.answer !== null) {
        jsCode += `    answer: ${serializeJsValue(slide.answer)},\n`;
      }
      
      // content
      if (slide.content) {
        jsCode += `    content: \`${escapeTemplateLiteral(slide.content)}\`,\n`;
      }

      // layout (for info/content slides)
      if (slide.layout) {
        jsCode += `    layout: ${JSON.stringify(String(slide.layout))},\n`;
      }

      // layoutData (block-based content layouts)
      if (slide.layoutData && typeof slide.layoutData === 'object') {
        jsCode += `    layoutData: ${JSON.stringify(slide.layoutData)},\n`;
      }
      
      // placeholder
      if (slide.placeholder) {
        jsCode += `    placeholder: ${JSON.stringify(slide.placeholder)},\n`;
      }
      
      // url
      if (slide.url) {
        jsCode += `    url: ${JSON.stringify(slide.url)},\n`;
      }

      // media cue time (for mastermedia child slides)
      if (slide.timeSec !== undefined && slide.timeSec !== null && slide.timeSec !== '') {
        const t = Number(slide.timeSec);
        if (Number.isFinite(t) && t >= 0) {
          jsCode += `    timeSec: ${t},\n`;
        }
      }

      // Thời gian trả lời (câu hỏi)
      if (slide.timeLimitSec !== undefined && slide.timeLimitSec !== null && slide.timeLimitSec !== '') {
        const tl = Number(slide.timeLimitSec);
        if (Number.isFinite(tl) && tl > 0 && tl <= 3600) {
          jsCode += `    timeLimitSec: ${tl},\n`;
        }
      }

      // points (for cue questions / scoring)
      if (slide.points !== undefined && slide.points !== null && slide.points !== '') {
        const p = Number(slide.points);
        if (Number.isFinite(p) && p > 0) {
          jsCode += `    points: ${Math.floor(p)},\n`;
        }
      }

      // Slide infor (PowerPoint) design
      if (slide.design && typeof slide.design === 'object') {
        jsCode += `    design: ${JSON.stringify(slide.design)},\n`;
      }

      // Question canvas editor design (rich content for question slides)
      if (slide.questionDesign && typeof slide.questionDesign === 'object') {
        jsCode += `    questionDesign: ${JSON.stringify(slide.questionDesign)},\n`;
      }

      // mindmap (for mindmap slide type)
      if (slide.mindmap && typeof slide.mindmap === 'object') {
        jsCode += `    mindmap: ${JSON.stringify(slide.mindmap)},\n`;
      }

      // peergrade / rubric fields
      if (slide.peerTargetSlideNumber !== undefined && slide.peerTargetSlideNumber !== null && slide.peerTargetSlideNumber !== '') {
        const n = Number(slide.peerTargetSlideNumber);
        if (Number.isFinite(n)) {
          jsCode += `    peerTargetSlideNumber: ${n},\n`;
        }
      }

      if (slide.maxScore !== undefined && slide.maxScore !== null && slide.maxScore !== '') {
        const n = Number(slide.maxScore);
        if (Number.isFinite(n)) {
          jsCode += `    maxScore: ${n},\n`;
        }
      }

      if (Array.isArray(slide.criteria)) {
        const arr = slide.criteria.map((x) => String(x || '').trim()).filter(Boolean);
        if (arr.length) {
          jsCode += `    criteria: ${JSON.stringify(arr)},\n`;
        }
      } else if (typeof slide.criteria === 'string' && String(slide.criteria).trim()) {
        const arr = String(slide.criteria)
          .split(/\r?\n/)
          .map((s) => String(s || '').trim())
          .filter(Boolean);
        if (arr.length) {
          jsCode += `    criteria: ${JSON.stringify(arr)},\n`;
        }
      }

      if (slide.inputMode) {
        const m = String(slide.inputMode || '').trim();
        if (m) jsCode += `    inputMode: ${JSON.stringify(m)},\n`;
      }

      // Essay popup config
      if (slide.essayPopupPosition && typeof slide.essayPopupPosition === 'string') {
        jsCode += `    essayPopupPosition: ${JSON.stringify(slide.essayPopupPosition)},\n`;
      }
      if (slide.minLength && Number.isFinite(Number(slide.minLength))) {
        jsCode += `    minLength: ${Number(slide.minLength)},\n`;
      }
      if (slide.maxLength && Number.isFinite(Number(slide.maxLength))) {
        jsCode += `    maxLength: ${Number(slide.maxLength)},\n`;
      }
      if (slide.modelAnswer) {
        jsCode += `    modelAnswer: \`${escapeTemplateLiteral(slide.modelAnswer)}\`,\n`;
      }
      
      jsCode += `  }`;
      if (index < slides.length - 1) {
        jsCode += `,\n`;
      } else {
        jsCode += `\n`;
      }
    });
    
    jsCode += `];\n`;

    // Sanity check: avoid writing invalid JS that would break lesson loading
    try {
      const vm = require('vm');
      const sandbox = { window: {} };
      vm.createContext(sandbox);
      vm.runInContext(jsCode, sandbox, { timeout: 1000 });
      if (!Array.isArray(sandbox.window.questionsData)) {
        throw new Error('questionsData kh�ng h?p l? sau khi generate');
      }
    } catch (e) {
      console.error('❌ Sanity check failed (save-visual):', e);
      return res.json({ success: false, message: `Kh�ng th? luu v� d? li?u sinh ra kh�ng h?p l?: ${e.message}` });
    }
    
    // Lưu file
    fs.writeFileSync(fullPath, jsCode, 'utf8');
    console.log('? �� luu b�i gi?ng:', fullPath);

    // If this lesson is currently being taught, broadcast a revision bump so students reload.
    bumpLessonRevAndBroadcastIfCurrent(lessonPath);

    // Server-side guarantee: cleanup orphan assets in <lessonDir>/<lessonId>/
    try {
      const r = cleanupOrphanLessonAssetsOnSave(fullPath, slides);
      if (r && r.ok && r.deleted) {
        console.log(`🧹 Cleanup assets (save-visual): deleted=${r.deleted}, kept=${r.kept}, referenced=${r.referenced}`);
      }
    } catch {
      // ignore
    }
    
    res.json({ success: true, message: 'Luu th�nh c�ng' });
  } catch (error) {
    console.error('? L?i luu visual editor:', error);
    res.json({ success: false, message: error.message });
  }
});

// API: Lưu bài giảng mới từ visual editor (Save-As lần đầu)
app.post('/api/lesson/save-visual-as', (req, res) => {
  try {
    const { path: lessonPath, title, slides } = req.body;

    if (!lessonPath || !title || !Array.isArray(slides)) {
      return res.json({ success: false, message: 'Thi?u d? li?u' });
    }

    // Basic path validation (avoid traversal)
    if (typeof lessonPath !== 'string' || lessonPath.includes('..') || lessonPath.startsWith('/') || /^[a-zA-Z]:\\/.test(lessonPath)) {
      return res.json({ success: false, message: '�u?ng d?n kh�ng h?p l?' });
    }

    if (!lessonPath.startsWith('data/')) {
      return res.json({ success: false, message: 'Ch? cho ph�p luu trong thu m?c data/' });
    }

    if (!lessonPath.endsWith('.js')) {
      return res.json({ success: false, message: 'T�n file ph?i c� du�i .js' });
    }

    const fullPath = path.join(__dirname, lessonPath.replace(/\//g, path.sep));

    if (fs.existsSync(fullPath)) {
      return res.json({ success: false, message: 'File d� t?n t?i! Vui l�ng ch?n t�n kh�c.' });
    }

    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const escapeTemplateLiteral = (value) => {
      return String(value ?? '')
        .replace(/\\/g, '\\\\')
        .replace(/`/g, '\\`')
        .replace(/\$\{/g, '\\${');
    };

    const serializeJsValue = (value) => {
      if (value === undefined) return 'undefined';
      if (value === null) return 'null';
      if (Array.isArray(value)) return JSON.stringify(value);
      const t = typeof value;
      if (t === 'string') return `\`${escapeTemplateLiteral(value)}\``;
      if (t === 'boolean') return value ? 'true' : 'false';
      if (t === 'number') return Number.isFinite(value) ? String(value) : 'null';
      if (t === 'object') return JSON.stringify(value);
      return JSON.stringify(String(value));
    };

    // Generate JavaScript code
    let jsCode = `window.questionsData = [\n`;
    jsCode += `  \`${escapeTemplateLiteral(title)}\`,\n`;
    jsCode += `  //Tiêu đề bài học\n`;

    slides.forEach((slide, index) => {
      jsCode += `  {\n`;

      // text
      if (slide.text) {
        jsCode += `    text: \`${escapeTemplateLiteral(slide.text)}\`,\n`;
      }

      // type
      jsCode += `    type: "${slide.type}",\n`;

      // id (stable identifier for master/child relationships)
      if (slide.id) {
        jsCode += `    id: ${JSON.stringify(String(slide.id))},\n`;
      }

      // parent master link
      if (slide.parentMasterId) {
        jsCode += `    parentMasterId: ${JSON.stringify(String(slide.parentMasterId))},\n`;
      }

      // master game type (only meaningful when type === 'master')
      if (slide.gameType) {
        jsCode += `    gameType: ${JSON.stringify(String(slide.gameType))},\n`;
      }

      // options
      if (slide.options) {
        jsCode += `    options: \`${escapeTemplateLiteral(slide.options)}\`,\n`;
      }

      // answer
      if (slide.answer !== undefined && slide.answer !== null) {
        jsCode += `    answer: ${serializeJsValue(slide.answer)},\n`;
      }

      // content
      if (slide.content) {
        jsCode += `    content: \`${escapeTemplateLiteral(slide.content)}\`,\n`;
      }

      // layout (for info/content slides)
      if (slide.layout) {
        jsCode += `    layout: ${JSON.stringify(String(slide.layout))},\n`;
      }

      // layoutData (block-based content layouts)
      if (slide.layoutData && typeof slide.layoutData === 'object') {
        jsCode += `    layoutData: ${JSON.stringify(slide.layoutData)},\n`;
      }

      // placeholder
      if (slide.placeholder) {
        jsCode += `    placeholder: ${JSON.stringify(slide.placeholder)},\n`;
      }

      // url
      if (slide.url) {
        jsCode += `    url: ${JSON.stringify(slide.url)},\n`;
      }

      // media cue time (for mastermedia child slides)
      if (slide.timeSec !== undefined && slide.timeSec !== null && slide.timeSec !== '') {
        const t = Number(slide.timeSec);
        if (Number.isFinite(t) && t >= 0) {
          jsCode += `    timeSec: ${t},\n`;
        }
      }

      // Thời gian trả lời (câu hỏi)
      if (slide.timeLimitSec !== undefined && slide.timeLimitSec !== null && slide.timeLimitSec !== '') {
        const tl = Number(slide.timeLimitSec);
        if (Number.isFinite(tl) && tl > 0 && tl <= 3600) {
          jsCode += `    timeLimitSec: ${tl},\n`;
        }
      }

      // points (for cue questions / scoring)
      if (slide.points !== undefined && slide.points !== null && slide.points !== '') {
        const p = Number(slide.points);
        if (Number.isFinite(p) && p > 0) {
          jsCode += `    points: ${Math.floor(p)},\n`;
        }
      }

      // Slide infor (PowerPoint) design
      if (slide.design && typeof slide.design === 'object') {
        jsCode += `    design: ${JSON.stringify(slide.design)},\n`;
      }

      // Question canvas editor design (rich content for question slides)
      if (slide.questionDesign && typeof slide.questionDesign === 'object') {
        jsCode += `    questionDesign: ${JSON.stringify(slide.questionDesign)},\n`;
      }

      // mindmap (for mindmap slide type)
      if (slide.mindmap && typeof slide.mindmap === 'object') {
        jsCode += `    mindmap: ${JSON.stringify(slide.mindmap)},\n`;
      }

      // peergrade / rubric fields
      if (slide.peerTargetSlideNumber !== undefined && slide.peerTargetSlideNumber !== null && slide.peerTargetSlideNumber !== '') {
        const n = Number(slide.peerTargetSlideNumber);
        if (Number.isFinite(n)) {
          jsCode += `    peerTargetSlideNumber: ${n},\n`;
        }
      }

      if (slide.maxScore !== undefined && slide.maxScore !== null && slide.maxScore !== '') {
        const n = Number(slide.maxScore);
        if (Number.isFinite(n)) {
          jsCode += `    maxScore: ${n},\n`;
        }
      }

      if (Array.isArray(slide.criteria)) {
        const arr = slide.criteria.map((x) => String(x || '').trim()).filter(Boolean);
        if (arr.length) {
          jsCode += `    criteria: ${JSON.stringify(arr)},\n`;
        }
      } else if (typeof slide.criteria === 'string' && String(slide.criteria).trim()) {
        const arr = String(slide.criteria)
          .split(/\r?\n/)
          .map((s) => String(s || '').trim())
          .filter(Boolean);
        if (arr.length) {
          jsCode += `    criteria: ${JSON.stringify(arr)},\n`;
        }
      }

      if (slide.inputMode) {
        const m = String(slide.inputMode || '').trim();
        if (m) jsCode += `    inputMode: ${JSON.stringify(m)},\n`;
      }

      // Essay popup config
      if (slide.essayPopupPosition && typeof slide.essayPopupPosition === 'string') {
        jsCode += `    essayPopupPosition: ${JSON.stringify(slide.essayPopupPosition)},\n`;
      }
      if (slide.minLength && Number.isFinite(Number(slide.minLength))) {
        jsCode += `    minLength: ${Number(slide.minLength)},\n`;
      }
      if (slide.maxLength && Number.isFinite(Number(slide.maxLength))) {
        jsCode += `    maxLength: ${Number(slide.maxLength)},\n`;
      }
      if (slide.modelAnswer) {
        jsCode += `    modelAnswer: \`${escapeTemplateLiteral(slide.modelAnswer)}\`,\n`;
      }

      jsCode += `  }`;
      if (index < slides.length - 1) {
        jsCode += `,\n`;
      } else {
        jsCode += `\n`;
      }
    });

    jsCode += `];\n`;

    // Sanity check: avoid writing invalid JS that would break lesson loading
    try {
      const vm = require('vm');
      const sandbox = { window: {} };
      vm.createContext(sandbox);
      vm.runInContext(jsCode, sandbox, { timeout: 1000 });
      if (!Array.isArray(sandbox.window.questionsData)) {
        throw new Error('questionsData kh�ng h?p l? sau khi generate');
      }
    } catch (e) {
      console.error('❌ Sanity check failed (save-visual-as):', e);
      return res.json({ success: false, message: `Kh�ng th? luu v� d? li?u sinh ra kh�ng h?p l?: ${e.message}` });
    }

    fs.writeFileSync(fullPath, jsCode, 'utf8');
    console.log('? �� t?o & luu b�i gi?ng m?i:', fullPath);

    // Server-side guarantee: cleanup orphan assets in <lessonDir>/<lessonId>/
    try {
      const r = cleanupOrphanLessonAssetsOnSave(fullPath, slides);
      if (r && r.ok && r.deleted) {
        console.log(`🧹 Cleanup assets (save-visual-as): deleted=${r.deleted}, kept=${r.kept}, referenced=${r.referenced}`);
      }
    } catch {
      // ignore
    }

    res.json({ success: true, message: 'Luu th�nh c�ng', path: lessonPath });
  } catch (error) {
    console.error('? L?i save-visual-as:', error);
    res.json({ success: false, message: error.message });
  }
});

// API: Embed proxy - fetch external page, strip X-Frame-Options so it can be embedded in iframe
app.get('/api/embed-proxy', async (req, res) => {
  try {
    const targetUrl = String(req.query.url || '').trim();
    if (!targetUrl) return res.status(400).send('Missing url parameter');

    let parsed;
    try { parsed = new URL(targetUrl); } catch { return res.status(400).send('Invalid URL'); }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return res.status(400).send('Only http/https URLs are allowed');
    }

    const resp = await axios.get(targetUrl, {
      responseType: 'arraybuffer',
      timeout: 15000,
      maxRedirects: 5,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }
    });

    const ct = String(resp.headers['content-type'] || 'text/html');

    if (ct.includes('text/html')) {
      let body = Buffer.from(resp.data).toString('utf8');
      // Inject <base> tag so relative resources resolve to original server
      const baseHref = parsed.origin + parsed.pathname.replace(/[^\/]*$/, '');
      const baseTag = `<base href="${baseHref}">`;
      if (/<head[^>]*>/i.test(body)) {
        body = body.replace(/<head[^>]*>/i, '$&' + baseTag);
      } else {
        body = baseTag + body;
      }
      res.set('Content-Type', 'text/html; charset=utf-8');
      res.send(body);
    } else {
      res.set('Content-Type', ct);
      res.send(Buffer.from(resp.data));
    }
  } catch (err) {
    console.error('Embed proxy error:', err.message);
    res.status(502).send(`<html><body style="font-family:sans-serif;padding:40px;text-align:center;"><h3>Không thể tải trang</h3><p>${String(err.message || '')}</p><a href="${String(req.query.url || '')}" target="_blank">Mở trong tab mới</a></body></html>`);
  }
});

// API: Upload asset for lesson URL field -> saved into <lessonDir>/<lessonId>/
// IMPORTANT: Multer errors happen before handler; wrap to always return JSON
app.post('/api/native-screen-capture', async (req, res) => {
  let outputPath = '';
  try {
    const mode = String(req.query?.mode || req.body?.mode || '').trim().toLowerCase();
    if (mode !== 'region' && mode !== 'window') {
      return res.status(400).json({ success: false, message: 'Mode phải là region hoặc window' });
    }

    const result = await runWindowsNativeCapture(mode);
    outputPath = String(result.outputPath || '');
    const buf = fs.readFileSync(outputPath);
    const dataUrl = `data:image/png;base64,${buf.toString('base64')}`;

    return res.json({ success: true, mode, dataUrl });
  } catch (error) {
    console.error('❌ Lỗi native-screen-capture:', error);
    return res.json({ success: false, message: error.message });
  } finally {
    if (outputPath && fs.existsSync(outputPath)) {
      try { fs.unlinkSync(outputPath); } catch (_) {}
    }
  }
});

app.post('/api/lesson/upload-asset', runMulterJson(lessonAssetUpload.single('file')), (req, res) => {
  try {
    const lessonPath = req.body?.path;
    const oldUrl = req.body?.oldUrl;
    const file = req.file;

    if (!lessonPath || !file) {
      return res.json({ success: false, message: 'Thiếu path hoặc file' });
    }

    if (!isSafeLessonPath(lessonPath)) {
      return res.json({ success: false, message: 'Đường dẫn bài giảng không hợp lệ' });
    }

    const lessonFullPath = path.join(__dirname, lessonPath.replace(/\//g, path.sep));
    if (!fs.existsSync(lessonFullPath)) {
      return res.json({ success: false, message: 'Bài giảng chưa tồn tại. Vui lòng lưu trước.' });
    }

    const lessonDir = path.dirname(lessonFullPath);
    const lessonId = path.basename(lessonFullPath, '.js');
    const assetsDir = path.join(lessonDir, lessonId);
    if (!fs.existsSync(assetsDir)) {
      fs.mkdirSync(assetsDir, { recursive: true });
    }

    // IMPORTANT: Do NOT rely on file.originalname for the stored filename.
    // Multipart filename encoding is inconsistent across browsers/OS and can produce mojibake.
    // Use multer-generated filename (already sanitized) to guarantee we can later serve the file.
    const targetName = sanitizeFilename(path.basename(file.filename || 'file'));
    const targetPath = path.join(assetsDir, targetName);
    const existed = fs.existsSync(targetPath);

    if (!existed) {
      const fromPath = String(file.path || '');
      if (!fromPath || !fs.existsSync(fromPath)) {
        return res.json({ success: false, message: 'Kh�ng t�m th?y file t?m sau khi upload' });
      }

      // Robust move: copy then unlink (rename can fail across devices/locks).
      fs.copyFileSync(fromPath, targetPath);
      try { fs.unlinkSync(fromPath); } catch (_) {}
    } else {
      // Reused existing file: cleanup temp upload
      const fromPath = String(file.path || '');
      if (fromPath && fs.existsSync(fromPath)) {
        try { fs.unlinkSync(fromPath); } catch (_) {}
      }
    }

    // Return URL relative to server root (express.static(__dirname) will serve it)
    const rel = path.relative(__dirname, targetPath).split(path.sep).join('/');
    const newUrl = `/${rel}`;

    // Delete old asset (if any) after upload/reuse succeeds, but never delete if it's the same file
    if (oldUrl && String(oldUrl) !== String(newUrl)) {
      const del = tryDeleteLessonAssetFile(lessonFullPath, oldUrl);
      if (del.deleted) {
        console.log('🗑️ Đã xóa asset cũ:', oldUrl);
      }
    }

    res.json({ success: true, url: newUrl, reused: existed });
  } catch (error) {
    console.error('❌ Lỗi upload-asset:', error);
    res.json({ success: false, message: error.message });
  }
});

app.post('/api/pdf-tools/merge', verifyTeacherToken, runMulterJson(pdfToolUpload.array('files', 20)), async (req, res) => {
  try {
    if (!ensureTeacherAuthenticated(req, res)) return;

    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length < 2) {
      return res.status(400).json({ success: false, message: 'Can it nhat 2 file PDF de noi' });
    }

    const merged = await PDFDocument.create();
    for (const file of files) {
      const src = await PDFDocument.load(file.buffer, { ignoreEncryption: true });
      const copiedPages = await merged.copyPages(src, src.getPageIndices());
      copiedPages.forEach(p => merged.addPage(p));
    }

    const outBytes = await merged.save();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="merged.pdf"');
    return res.send(Buffer.from(outBytes));
  } catch (error) {
    console.error('❌ PDF merge error:', error);
    return res.status(500).json({ success: false, message: 'Khong the noi PDF: ' + String(error.message || error) });
  }
});

app.post('/api/pdf-tools/split', verifyTeacherToken, runMulterJson(pdfToolUpload.single('file')), async (req, res) => {
  try {
    if (!ensureTeacherAuthenticated(req, res)) return;

    const file = req.file;
    if (!file) {
      return res.status(400).json({ success: false, message: 'Thieu file PDF' });
    }

    const src = await PDFDocument.load(file.buffer, { ignoreEncryption: true });
    const totalPages = src.getPageCount();
    const pagesToExtract = parsePdfRanges(req.body && req.body.ranges, totalPages);

    const outPdf = await PDFDocument.create();
    const copiedPages = await outPdf.copyPages(src, pagesToExtract.map(p => p - 1));
    copiedPages.forEach(p => outPdf.addPage(p));

    const outBytes = await outPdf.save();
    const base = sanitizeOutputFileBase(file.originalname, 'split');
    const outputName = encodeURIComponent(base + '_split.pdf');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="' + outputName + '"');
    return res.send(Buffer.from(outBytes));
  } catch (error) {
    const msg = String(error && error.message ? error.message : error);
    const status = /Vui long|hop le|vuot qua/.test(msg) ? 400 : 500;
    console.error('❌ PDF split error:', error);
    return res.status(status).json({ success: false, message: msg });
  }
});

app.post('/api/pdf-tools/pdf-to-word', verifyTeacherToken, runMulterJson(pdfToolUpload.single('file')), async (req, res) => {
  try {
    if (!ensureTeacherAuthenticated(req, res)) return;

    const file = req.file;
    if (!file) {
      return res.status(400).json({ success: false, message: 'Thieu file PDF' });
    }

    const parsed = await pdfParse(file.buffer);
    const lines = String((parsed && parsed.text) || '')
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean);

    if (!lines.length) {
      lines.push('Khong trich xuat duoc van ban tu PDF nay.');
    }

    const doc = new Document({
      sections: [{
        properties: {},
        children: lines.map(line => new Paragraph({ text: line }))
      }]
    });

    const buffer = await Packer.toBuffer(doc);
    const base = sanitizeOutputFileBase(file.originalname, 'converted');
    const outputName = encodeURIComponent(base + '.docx');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', 'attachment; filename="' + outputName + '"');
    return res.send(buffer);
  } catch (error) {
    console.error('❌ PDF to Word error:', error);
    return res.status(500).json({ success: false, message: 'Khong the chuyen PDF sang Word: ' + String(error.message || error) });
  }
});

// API: Remote control camera capture upload
app.post('/api/control/capture', runMulterJson(lessonAssetUpload.single('file')), (req, res) => {
  try {
    const lessonPath = req.body?.path;
    const slideIndex = Number(req.body?.slideIndex);
    const targetType = String(req.body?.targetType || '').trim();
    const targetName = String(req.body?.targetName || '').trim();
    const file = req.file;

    if (!lessonPath || !file) {
      return res.json({ success: false, message: 'Thiếu path hoặc file' });
    }

    if (!isSafeLessonPath(lessonPath)) {
      return res.json({ success: false, message: 'Đường dẫn bài giảng không hợp lệ' });
    }

    const lessonFullPath = path.join(__dirname, lessonPath.replace(/\//g, path.sep));
    if (!fs.existsSync(lessonFullPath)) {
      return res.json({ success: false, message: 'Bài giảng chưa tồn tại. Vui lòng lưu trước.' });
    }

    const lessonDir = path.dirname(lessonFullPath);
    const lessonId = path.basename(lessonFullPath, '.js');
    const assetsDir = path.join(lessonDir, lessonId);
    if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

    const uploadName = sanitizeFilename(path.basename(file.filename || 'file'));
    const targetPath = path.join(assetsDir, uploadName);
    const fromPath = String(file.path || '');
    if (!fromPath || !fs.existsSync(fromPath)) {
      return res.json({ success: false, message: 'Không tìm thấy file tạm sau khi upload' });
    }

    fs.copyFileSync(fromPath, targetPath);
    try { fs.unlinkSync(fromPath); } catch (_) {}

    const rel = path.relative(__dirname, targetPath).split(path.sep).join('/');
    const url = `/${rel}`;

    // Save to submissions for grading/viewer
    try {
      const lp = String(lessonPath || '');
      const info = getLessonIdDirForLessonPath(lp);
      if (info && Number.isFinite(slideIndex) && slideIndex > 0) {
        const subDir = path.join(info.idDir, 'submissions');
        ensureDir(subDir);
        const ext = path.extname(uploadName || file.originalname || '') || path.extname(file.filename || '') || '.png';
        const safeName = (targetName || 'Unknown').replace(/[^a-zA-Z0-9_\-]/g, '_');
        const filename = `Slide${slideIndex}_${safeName}_camera${ext}`;
        const subPath = path.join(subDir, filename);
        fs.copyFileSync(targetPath, subPath);

        const isGroupTarget = String(targetType || '').toLowerCase() === 'group';
        const groupMembers = [];
        if (isGroupTarget) {
          const g = Array.isArray(rosterState?.groups)
            ? rosterState.groups.find(x => String(x?.name || '').trim() === targetName)
            : null;
          if (g && Array.isArray(g.members)) {
            g.members.forEach(m => {
              const nm = String(m || '').trim();
              if (nm) groupMembers.push(nm);
            });
          }
        }

        const rel2 = path.relative(__dirname, subPath).split(path.sep).join('/');
        const fileUrl = `/${rel2}`;

        if (targetName) {
          if (!studentAnswers[targetName]) studentAnswers[targetName] = {};
          studentAnswers[targetName][slideIndex] = {
            answer: filename,
            isCorrect: true,
            timestamp: new Date().toISOString(),
            type: 'camera',
            filePath: fileUrl,
            source: buildSubmissionSourceFromReq(req)
          };
        }

        if (isGroupTarget && targetName && groupMembers.length) {
          groupMembers.forEach((nm) => {
            if (!nm) return;
            if (!studentAnswers[nm]) studentAnswers[nm] = {};
            studentAnswers[nm][slideIndex] = {
              answer: filename,
              isCorrect: true,
              timestamp: new Date().toISOString(),
              type: 'camera',
              filePath: fileUrl,
              fromGroup: targetName,
              source: buildSubmissionSourceFromReq(req)
            };
          });
        }

        try {
          appendSubmissionAuditRecord(lp, {
            kind: 'camera',
            lessonPath: lp,
            slideNumber: slideIndex,
            studentName: targetName || 'camera',
            className: '',
            filename,
            mimeType: String(file.mimetype || ''),
            size: Number(file.size) || 0,
            filePath: (() => {
              const rel2 = path.relative(__dirname, subPath).split(path.sep).join('/');
              return `/${rel2}`;
            })(),
            submittedAt: new Date().toISOString(),
            source: buildSubmissionSourceFromReq(req)
          });
        } catch (_) {}

        io.emit('studentSubmitted', {
          studentName: targetName || 'camera',
          className: '',
          slideNumber: slideIndex,
          filename,
          camera: true,
          timestamp: new Date().toISOString()
        });
      }
    } catch (_) {}

    // Notify teacher for potential insertion (optional, best-effort)
    try {
      io.emit('control:capture', { url, slideIndex: Number.isFinite(slideIndex) ? slideIndex : null });
    } catch (_) {}

    return res.json({ success: true, url });
  } catch (e) {
    return res.status(500).json({ success: false, message: 'Upload failed' });
  }
});

// API: Import a local file path into a lesson's assets folder (server-side copy).
// Faster than browser upload when teacher runs on the same machine as the server.
// Body: { path: 'data/xxx.js', localPath: 'C:\\...', oldUrl?: '' }
app.post('/api/lesson/import-local-asset', (req, res) => {
  try {
    const lessonPath = String(req.body?.path || '').trim();
    const localPath = String(req.body?.localPath || '').trim();
    const oldUrl = String(req.body?.oldUrl || '').trim();

    if (!lessonPath || !localPath) {
      return res.json({ success: false, message: 'Thi?u path ho?c localPath' });
    }
    if (!isSafeLessonPath(lessonPath)) {
      return res.json({ success: false, message: '�u?ng d?n b�i gi?ng kh�ng h?p l?' });
    }
    if (!isAbsoluteWindowsPath(localPath)) {
      return res.json({ success: false, message: '�u?ng d?n local kh�ng h?p l?' });
    }
    if (!fs.existsSync(localPath)) {
      return res.json({ success: false, message: 'File kh�ng t?n t?i' });
    }

    const st = fs.lstatSync(localPath);
    if (!st.isFile()) {
      return res.json({ success: false, message: 'Kh�ng ph?i file' });
    }
    if (st.size > LESSON_ASSET_MAX_MB * 1024 * 1024) {
      return res.json({ success: false, message: `File qu� l?n (t?i da ${LESSON_ASSET_MAX_MB}MB)` });
    }

    // Validate extension (audio/video/image/docs/html) for safety/consistency.
    const originalName = sanitizeFilename(path.basename(localPath));
    const ext = String(path.extname(originalName) || '').toLowerCase();
    const allowedExt = new Set([
      '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.ico',
      '.mp4', '.webm', '.ogg', '.mov', '.avi', '.mkv', '.m4v',
      '.mp3', '.wav', '.m4a', '.aac', '.flac', '.opus', '.oga', '.weba',
      '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
      '.html', '.htm'
    ]);
    if (!allowedExt.has(ext)) {
      return res.json({ success: false, message: 'Chỉ chấp nhận: ảnh/video/audio/PDF/Office/HTML' });
    }

    const lessonFullPath = path.join(__dirname, lessonPath.replace(/\//g, path.sep));
    if (!fs.existsSync(lessonFullPath)) {
      return res.json({ success: false, message: 'B�i gi?ng chua t?n t?i. Vui l�ng luu tru?c.' });
    }

    const lessonDir = path.dirname(lessonFullPath);
    const lessonId = path.basename(lessonFullPath, '.js');
    const assetsDir = path.join(lessonDir, lessonId);
    ensureDir(assetsDir);

    const base0 = sanitizeFilename(path.basename(originalName, ext)).replace(/\.+/g, '.');
    const base = base0 || 'file';
    let targetName = `${base}${ext}`;
    let targetPath = path.join(assetsDir, targetName);
    if (fs.existsSync(targetPath)) {
      // Avoid overwrite; add counter
      for (let i = 2; i <= 999; i++) {
        targetName = `${base}_${i}${ext}`;
        targetPath = path.join(assetsDir, targetName);
        if (!fs.existsSync(targetPath)) break;
      }
    }

    fs.copyFileSync(localPath, targetPath);
    const rel = path.relative(__dirname, targetPath).split(path.sep).join('/');
    const newUrl = `/${rel}`;

    if (oldUrl && String(oldUrl) !== String(newUrl)) {
      const del = tryDeleteLessonAssetFile(lessonFullPath, oldUrl);
      if (del.deleted) {
        console.log('??? �� x�a asset cu (import-local-asset):', oldUrl);
      }
    }

    return res.json({ success: true, url: newUrl, filename: targetName });
  } catch (e) {
    console.error('? import-local-asset error:', e);
    return res.json({ success: false, message: e && e.message ? String(e.message) : 'Server error' });
  }
});

// API: Delete old asset for a lesson (used when URL changes to a new link/file)
app.post('/api/lesson/delete-asset', (req, res) => {
  try {
    const { path: lessonPath, url } = req.body || {};
    if (!lessonPath || !url) return res.json({ success: false, message: 'Thiếu path hoặc url' });
    if (!isSafeLessonPath(lessonPath)) return res.json({ success: false, message: 'Đường dẫn bài giảng không hợp lệ' });

    const lessonFullPath = path.join(__dirname, lessonPath.replace(/\//g, path.sep));
    if (!fs.existsSync(lessonFullPath)) {
      return res.json({ success: false, message: 'Bài giảng không tồn tại' });
    }

    const result = tryDeleteLessonAssetFile(lessonFullPath, url);
    res.json({ success: true, deleted: result.deleted, reason: result.reason || null });
  } catch (error) {
    console.error('❌ Lỗi delete-asset:', error);
    res.json({ success: false, message: error.message });
  }
});

// API: Publish a HtmlPage slide to a static HTML file.
// Body: { path: 'data/..../Lesson.js', slideId: '...', title?: '...', design: {..SlideInfor design..} }
// Output: writes to data/dataweb/pages/<lessonId>_page_<slideId>.html
app.post('/api/lesson/publish-htmlpage', (req, res) => {
  try {
    const lessonPath = String(req.body?.path || '').trim();
    const slideIdRaw = String(req.body?.slideId || '').trim();
    const titleRaw = String(req.body?.title || '').trim();
    const design = req.body?.design;

    if (!lessonPath || !slideIdRaw) {
      return res.json({ success: false, message: 'Thi?u path ho?c slideId' });
    }
    if (!isSafeLessonPath(lessonPath)) {
      return res.json({ success: false, message: '�u?ng d?n b�i gi?ng kh�ng h?p l?' });
    }

    const lessonFullPath = path.join(__dirname, lessonPath.replace(/\//g, path.sep));
    if (!fs.existsSync(lessonFullPath)) {
      return res.json({ success: false, message: 'B�i gi?ng chua t?n t?i. Vui l�ng luu tru?c.' });
    }

    const lessonId = path.basename(lessonFullPath, '.js');
    const outDir = path.join(__dirname, 'data', 'dataweb', 'pages');
    ensureDir(outDir);

    const sid = sanitizeFilename(slideIdRaw).replace(/\.+/g, '.');
    const base0 = sanitizeFilename(`${lessonId}_page_${sid || 'page'}`).replace(/\.html$/i, '');
    const base = base0 || 'page';

    let filename = `${base}.html`;
    let outPath = path.join(outDir, filename);
    if (fs.existsSync(outPath)) {
      for (let i = 2; i <= 999; i++) {
        filename = `${base}_${i}.html`;
        outPath = path.join(outDir, filename);
        if (!fs.existsSync(outPath)) break;
      }
    }

    const stripTags = (s) => String(s || '')
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const docTitle = stripTags(titleRaw) || `Trang n?i dung - ${lessonId}`;

    if (!design || typeof design !== 'object') {
      return res.json({ success: false, message: 'Thi?u design (SlideInfor JSON)' });
    }

    // Safer embedding: put JSON into a script tag and parse it in the browser.
    // Prevent closing script tags from breaking the document.
    const designJson = JSON.stringify(design).replace(/<\//g, '<\\/');

    const htmlDoc = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${docTitle.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, "Apple Color Emoji", "Segoe UI Emoji"; background: #0b1220; color: #0f172a; min-height: 100vh; }
    .host { width: 100%; min-height: 100vh; overflow: auto; background:#0b1220; }
    .sli-fit { position:relative !important; inset:auto !important; width:100% !important; height:auto !important; overflow:visible !important; }
    .sli-stage { position:relative !important; left:0 !important; top:0 !important; }
  </style>
</head>
<body>
  <div id="app" class="host"></div>

  <script id="designJson" type="application/json">${designJson}</script>
  <script src="/modules/slide-infor.js"></script>
  <script>
    (function(){
      const host = document.getElementById('app');
      const raw = document.getElementById('designJson');
      if (!host || !raw) return;

      let design = null;
      try { design = JSON.parse(String(raw.textContent || 'null')); } catch(_) { design = null; }
      if (!design || !window.SlideInfor || typeof window.SlideInfor.renderInto !== 'function') {
        host.innerHTML = '<div style="padding:14px; color:#94a3b8; font-weight:800;">(Kh�ng th? t?i SlideInfor)</div>';
        return;
      }

      // Render
      try { window.SlideInfor.renderInto(host, design, { showSafeGuides:false, mode:'present' }); } catch(e) { console.warn(e); }

      // Fit width only + allow long scroll
      function fitWidth(){
        const stage = host.querySelector('.sli-stage');
        if (!stage) return;
        const w = Number(stage.getAttribute('data-w')) || 1920;
        const h = Number(stage.getAttribute('data-h')) || 1080;
        const availW = host.clientWidth;
        const pad = 14;
        if (!availW) return;
        const s = Math.max(0.1, (availW - pad * 2) / w);
        stage.style.transformOrigin = 'top left';
        stage.style.transform = 'translate(' + pad + 'px,' + pad + 'px) scale(' + s + ')';
        const scaledH = h * s + pad * 2;
        let spacer = host.querySelector('.spacer');
        if (!spacer) { spacer = document.createElement('div'); spacer.className = 'spacer'; spacer.style.cssText = 'width:1px; height:1px; opacity:0; pointer-events:none;'; host.appendChild(spacer); }
        spacer.style.height = Math.ceil(scaledH) + 'px';
      }

      fitWidth();
      if ('ResizeObserver' in window) {
        try { new ResizeObserver(fitWidth).observe(host); } catch(_) {}
      } else {
        window.addEventListener('resize', fitWidth);
      }
    })();
  </script>
</body>
</html>
`;

    fs.writeFileSync(outPath, htmlDoc, 'utf8');
    const rel = path.relative(__dirname, outPath).split(path.sep).join('/');
    const url = `/${rel}`;
    return res.json({ success: true, url });
  } catch (e) {
    console.error('? publish-htmlpage error:', e);
    return res.json({ success: false, message: e && e.message ? String(e.message) : 'Server error' });
  }
});

// API: Export current visual lesson to PPTX
// If slideImages (data:image/*;base64,...) are provided, the PPTX will embed them full-slide
// to closely match the presentation view.
app.post('/api/lesson/export-pptx', async (req, res) => {
  try {
    const { title, slides, slideImages, mode } = req.body || {};
    const lessonTitle = String(title || '').trim();
    const items = Array.isArray(slides) ? slides : [];
    const images = Array.isArray(slideImages) ? slideImages : [];

    if (!lessonTitle) return res.status(400).json({ success: false, message: 'Thi?u ti�u d? b�i gi?ng' });
    if (!images.length && !items.length) return res.status(400).json({ success: false, message: 'Thi?u d? li?u export' });

    let PptxGenJS;
    try {
      PptxGenJS = require('pptxgenjs');
    } catch (e) {
      return res.status(500).json({ success: false, message: 'Thi?u thu vi?n pptxgenjs. H�y c�i: npm install pptxgenjs' });
    }

    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE';
    pptx.author = 'baigiang';
    pptx.title = lessonTitle;

    const isDataUrlImage = (s) => /^data:image\/(png|jpeg|jpg);base64,/i.test(String(s || '').trim());
    const toText = (v) => String(v ?? '').replace(/\r\n/g, '\n');
    const stripHtmlToText = (html) => {
      const s = String(html ?? '');
      if (!s) return '';
      return s
        .replace(/<\s*br\s*\/?>/gi, '\n')
        .replace(/<\s*\/p\s*>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\r\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    };

    const W = 13.333; // inches for LAYOUT_WIDE
    const H = 7.5;

    const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
    const toHex = (color) => {
      const c = String(color || '').trim();
      const m = c.match(/^#?([0-9a-fA-F]{6})$/);
      if (m) return m[1].toUpperCase();
      return '';
    };

    async function getImageDataFromUrl(url) {
      const u = String(url || '').trim();
      if (!u) return null;
      if (isDataUrlImage(u)) return { data: u };

      // Local file served by express.static(__dirname)
      if (u.startsWith('/')) {
        const abs = path.join(__dirname, u.replace(/\//g, path.sep));
        try {
          if (!fs.existsSync(abs)) return null;
          const buf = fs.readFileSync(abs);
          const ext = path.extname(abs).toLowerCase();
          const mime = (ext === '.jpg' || ext === '.jpeg') ? 'image/jpeg'
            : (ext === '.png') ? 'image/png'
            : (ext === '.webp') ? 'image/webp'
            : (ext === '.gif') ? 'image/gif'
            : '';
          if (!mime) return null;
          return { data: `data:${mime};base64,${buf.toString('base64')}` };
        } catch {
          return null;
        }
      }

      // Remote image
      if (isHttpUrl(u)) {
        try {
          const resp = await axios.get(u, { responseType: 'arraybuffer', timeout: 12000, maxContentLength: 12 * 1024 * 1024 });
          const ct = String(resp.headers && (resp.headers['content-type'] || resp.headers['Content-Type']) || '').split(';')[0].trim();
          const mime = ct && ct.startsWith('image/') ? ct : '';
          if (!mime) return null;
          const buf = Buffer.from(resp.data);
          return { data: `data:${mime};base64,${buf.toString('base64')}` };
        } catch {
          return null;
        }
      }

      return null;
    }

    function addTitleSlide() {
      const s = pptx.addSlide();
      s.addText(lessonTitle, {
        x: 0.6, y: 2.3, w: 12.1, h: 1.0,
        fontFace: 'Arial', fontSize: 40, bold: true,
        align: 'center', valign: 'middle'
      });
    }

    async function addStructuredSlideFromSlideInfor(slideObj) {
      let d = slideObj && typeof slideObj === 'object' ? slideObj.design : null;
      if (typeof d === 'string') {
        const s = String(d).trim();
        if (s) {
          try { d = JSON.parse(s); } catch { d = null; }
        }
      }
      if (!d || typeof d !== 'object') return false;

      const stageW = Number(d.stage && d.stage.width) || 1920;
      const stageH = Number(d.stage && d.stage.height) || 1080;
      const pages = Array.isArray(d.pages) ? d.pages : [];
      let pageIndex = Number.isFinite(Number(d.activePage)) ? Number(d.activePage) : 0;
      pageIndex = clamp(pageIndex, 0, Math.max(0, pages.length - 1));

      const page = pages[pageIndex] || pages[0] || {};
      const els = Array.isArray(page.elements) ? page.elements : (Array.isArray(d.elements) ? d.elements : []);

      const s = pptx.addSlide();
      const bg = toHex(d.background && d.background.color);
      if (bg) {
        try { s.background = { color: bg }; } catch {}
      }

      const sorted = els.slice().sort((a, b) => (Number(a?.z) || 0) - (Number(b?.z) || 0));
      for (const el of sorted) {
        const type = String(el && el.type || '').trim();
        const x = (Number(el?.x) || 0) / stageW * W;
        const y = (Number(el?.y) || 0) / stageH * H;
        const w = (Number(el?.w) || 0) / stageW * W;
        const h = (Number(el?.h) || 0) / stageH * H;
        if (!(w > 0) || !(h > 0)) continue;

        if (type === 'text') {
          const html = el && el.html != null ? String(el.html) : '';
          const txt = stripHtmlToText(html);
          const st = (el && el.style && typeof el.style === 'object') ? el.style : {};

          const color = toHex(st.color) || '0F172A';
          const alignRaw = String(st.align || 'left').toLowerCase();
          const align = (alignRaw === 'center') ? 'center' : (alignRaw === 'right') ? 'right' : 'left';

          const fontSizePx = Number(st.fontSize) || 30;
          // Convert px on stage to points on PPT (based on stage->slide scale)
          const ptPerPx = (72 * W) / stageW;
          const fontSize = clamp(fontSizePx * ptPerPx, 8, 96);

          const fill = toHex(st.bg);

          s.addText(txt || ' ', {
            x, y, w, h,
            fontFace: 'Arial',
            fontSize,
            color,
            align,
            valign: 'top',
            ...(fill ? { fill: { color: fill } } : {})
          });
          continue;
        }

        if (type === 'image') {
          const u = String(el?.url || '').trim();
          const img = await getImageDataFromUrl(u);
          if (img && img.data) {
            s.addImage({ data: img.data, x, y, w, h });
          } else if (u) {
            // Fallback: show URL as text if we can't embed
            s.addText('Image: ' + u, { x, y, w, h, fontFace: 'Arial', fontSize: 12, color: '334155' });
          }
          continue;
        }
      }

      return true;
    }

    async function addStructuredSlideGeneric(it) {
      const s = pptx.addSlide();
      const type = String(it?.type || '').trim();

      // Top title
      s.addText(type ? type : 'Slide', { x: 0.6, y: 0.35, w: 12.1, h: 0.5, fontFace: 'Arial', fontSize: 18, bold: true, color: '0F172A' });

      // Main text
      const lines = [];
      if (it?.text) lines.push(toText(it.text));
      if (it?.question && !it?.text) lines.push(toText(it.question));
      if (it?.content) lines.push('');
      if (it?.content) lines.push(toText(it.content));
      if (it?.options) {
        const opts = toText(it.options)
          .split(/\n/)
          .map((x) => String(x || '').trim())
          .filter(Boolean);
        if (opts.length) {
          lines.push('');
          opts.forEach((o, idx) => lines.push(`${idx + 1}. ${o}`));
        }
      }
      const body = lines.join('\n').trim();
      if (body) {
        s.addText(body, { x: 0.8, y: 1.1, w: 7.1, h: 6.1, fontFace: 'Arial', fontSize: 18, color: '0F172A', valign: 'top' });
      }

      // Right media (image only)
      const u = String(it?.url || '').trim();
      const looksImage = /\.(png|jpe?g|gif|webp)(\?|#|$)/i.test(u) || isDataUrlImage(u);
      if (u && looksImage) {
        const img = await getImageDataFromUrl(u);
        if (img && img.data) {
          s.addImage({ data: img.data, x: 8.2, y: 1.1, w: 4.6, h: 3.6 });
        }
      }
    }

    const exportMode = String(mode || '').toLowerCase() || 'structured';

    // Optional screenshot mode (full-slide images)
    if (exportMode === 'screenshot' && images.length) {
      for (let i = 0; i < images.length; i++) {
        const data = String(images[i] || '').trim();
        if (!isDataUrlImage(data)) continue;
        const s = pptx.addSlide();
        s.addImage({ data, x: 0, y: 0, w: W, h: H });
      }
    } else {
      // Structured export (text as text, images as images)
      addTitleSlide();

      for (let i = 0; i < items.length; i++) {
        const it = items[i] || {};
        const t = String(it.type || '').trim();
        const isInfo = (t === 'info' || t === 'masterinfor');
        if (isInfo && it.design) {
          const ok = await addStructuredSlideFromSlideInfor(it);
          if (ok) continue;
        }
        await addStructuredSlideGeneric(it);
      }
    }

    const out = await pptx.write('nodebuffer');
    const safeName = lessonTitle
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF _\-\.]/g, '')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '') || 'baigiang';

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(safeName + '.pptx')}`);
    return res.status(200).send(Buffer.from(out));
  } catch (e) {
    console.error('export-pptx error:', e);
    return res.status(500).json({ success: false, message: e && e.message ? String(e.message) : 'Export failed' });
  }
});

function guessImageExtFromContentType(contentType) {
  const ct = String(contentType || '').split(';')[0].trim().toLowerCase();
  const map = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/gif': '.gif',
    'image/webp': '.webp',
    'image/svg+xml': '.svg',
    'image/bmp': '.bmp',
    'image/tiff': '.tif'
  };
  return map[ct] || '';
}

function isHttpUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function isVideoLink(url) {
  const u = String(url || '').toLowerCase();
  if (u.includes('youtube.com/') || u.includes('youtu.be/')) return true;
  if (/\.(mp4|webm|ogg|mov|m3u8)(\?|#|$)/i.test(u)) return true;
  return false;
}

function detectImageExtFromMagic(buffer) {
  try {
    if (!buffer || buffer.length < 4) return '';
    // PNG
    if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return '.png';
    // JPEG
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
    // GIF
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) return '.gif';
    // WEBP (RIFF....WEBP)
    if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return '.webp';
    // BMP
    if (buffer[0] === 0x42 && buffer[1] === 0x4d) return '.bmp';
    // TIFF
    if (buffer.length >= 4) {
      const a = buffer.toString('ascii', 0, 4);
      if (a === 'II*\u0000' || a === 'MM\u0000*') return '.tif';
    }
    // SVG (text-based)
    const head = buffer.slice(0, Math.min(buffer.length, 2048)).toString('utf8').trim().toLowerCase();
    if (head.includes('<svg')) return '.svg';
  } catch {
    return '';
  }
  return '';
}

// API: Import image from internet URL into lesson assets (video links are kept as-is on client)
app.post('/api/lesson/import-image-url', async (req, res) => {
  try {
    const { path: lessonPath, url } = req.body || {};
    if (!lessonPath || !url) return res.json({ success: false, message: 'Thiếu path hoặc url' });
    if (!isSafeLessonPath(lessonPath)) return res.json({ success: false, message: 'Đường dẫn bài giảng không hợp lệ' });
    if (!isHttpUrl(url)) return res.json({ success: false, message: 'URL không hợp lệ' });
    if (isVideoLink(url)) return res.json({ success: false, message: 'Link video không tải về' });

    const parsed = new URL(url);
    const host = (parsed.hostname || '').toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host === '::1') {
      return res.json({ success: false, message: 'Không cho phép tải từ localhost' });
    }

    const lessonFullPath = path.join(__dirname, lessonPath.replace(/\//g, path.sep));
    if (!fs.existsSync(lessonFullPath)) {
      return res.json({ success: false, message: 'Bài giảng chưa tồn tại. Vui lòng lưu trước.' });
    }

    const lessonDir = path.dirname(lessonFullPath);
    const lessonId = path.basename(lessonFullPath, '.js');
    const assetsDir = path.join(lessonDir, lessonId);
    if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

    const MAX_BYTES = 25 * 1024 * 1024; // 25MB

    const resp = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 15000,
      maxContentLength: MAX_BYTES,
      maxBodyLength: MAX_BYTES,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
        'Accept': 'image/avif,image/webp,image/*,*/*;q=0.8'
      },
      validateStatus: (s) => s >= 200 && s < 400
    });

    const contentType = String(resp.headers?.['content-type'] || '').toLowerCase();
    const buffer = Buffer.from(resp.data);
    if (buffer.length > MAX_BYTES) {
      return res.json({ success: false, message: 'Ảnh quá lớn' });
    }

    // Many CDNs serve images as application/octet-stream; sniff magic bytes.
    const magicExt = detectImageExtFromMagic(buffer);
    const ctExt = guessImageExtFromContentType(contentType);
    const isImageByCt = contentType.startsWith('image/');
    if (!isImageByCt && !magicExt && !ctExt) {
      return res.json({ success: false, message: 'URL không phải ảnh' });
    }

    const urlPathName = path.basename(parsed.pathname || '') || 'image';
    const originalName = sanitizeFilename(urlPathName);
    let ext = path.extname(originalName) || '';
    if (!ext) ext = ctExt || magicExt || '.jpg';
    if (ext && !String(ext).startsWith('.')) ext = `.${ext}`;

    const base = path.basename(originalName, path.extname(originalName));
    let safeName = sanitizeFilename(base).replace(/\.+/g, '.');
    if (!safeName) safeName = 'image';

    let targetName = `${safeName}${ext}`;
    let targetPath = path.join(assetsDir, targetName);
    if (fs.existsSync(targetPath)) {
      targetName = `${safeName}_${Date.now()}${ext}`;
      targetPath = path.join(assetsDir, targetName);
    }

    fs.writeFileSync(targetPath, buffer);

    const rel = path.relative(__dirname, targetPath).split(path.sep).join('/');
    res.json({ success: true, url: `/${rel}` });
  } catch (error) {
    console.error('❌ Lỗi import-image-url:', error);
    res.json({ success: false, message: error.message });
  }
});

// API: Danh sách sọt rác
app.get('/api/trash/list', (req, res) => {
  try {
    const trashDir = path.join(__dirname, 'trash');
    
    if (!fs.existsSync(trashDir)) {
      return res.json({ success: true, items: [] });
    }
    
    const files = fs.readdirSync(trashDir);
    const metadataFiles = files.filter(f => f.endsWith('_metadata.json'));
    
    const items = metadataFiles.map(metaFile => {
      const content = fs.readFileSync(path.join(trashDir, metaFile), 'utf8');
      return JSON.parse(content);
    });
    
    // Sắp xếp theo thời gian xóa (mới nhất trước)
    items.sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt));
    
    res.json({ success: true, items });
  } catch (error) {
    console.error('❌ Lỗi đọc sọt rác:', error);
    res.json({ success: false, message: error.message });
  }
});

// API: Khôi phục từ sọt rác
app.post('/api/trash/restore', (req, res) => {
  try {
    const { id } = req.body;
    
    if (!id) {
      return res.json({ success: false, message: 'Thiếu ID' });
    }
    
    const trashDir = path.join(__dirname, 'trash');
    const metadataPath = path.join(trashDir, `${id}_metadata.json`);
    
    if (!fs.existsSync(metadataPath)) {
      return res.json({ success: false, message: 'Không tìm thấy file trong sọt rác' });
    }
    
    // Đọc metadata
    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
    const trashFilePath = path.join(trashDir, `${id}_${metadata.filename}`);
    const originalFullPath = path.join(__dirname, metadata.originalPath.replace(/\//g, path.sep));
    
    // Kiểm tra file gốc có tồn tại không (nếu có thì không khôi phục)
    if (fs.existsSync(originalFullPath)) {
      return res.json({ success: false, message: 'File đã tồn tại ở vị trí gốc!' });
    }
    
    // Tạo thư mục nếu chưa có
    const dir = path.dirname(originalFullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Kiểm tra trước thư mục asset ở vị trí gốc (tránh khôi phục dở dang)
    if (metadata.assets && metadata.assets.trashName) {
      const lessonDir = path.dirname(originalFullPath);
      const lessonId = path.basename(originalFullPath, '.js');
      const assetsOriginalPath = path.join(lessonDir, lessonId);
      if (fs.existsSync(assetsOriginalPath)) {
        return res.json({ success: false, message: 'Thư mục asset đã tồn tại ở vị trí gốc!' });
      }
    }
    
    // Khôi phục file
    fs.renameSync(trashFilePath, originalFullPath);

    // Khôi phục thư mục asset (nếu có)
    if (metadata.assets && metadata.assets.trashName) {
      const assetsTrashPath = path.join(trashDir, metadata.assets.trashName);
      const lessonDir = path.dirname(originalFullPath);
      const lessonId = path.basename(originalFullPath, '.js');
      const assetsOriginalPath = path.join(lessonDir, lessonId);

      if (fs.existsSync(assetsTrashPath)) {
        fs.renameSync(assetsTrashPath, assetsOriginalPath);
      }
    }
    
    // Xóa metadata
    fs.unlinkSync(metadataPath);
    
    console.log('✅ Đã khôi phục:', originalFullPath);
    res.json({ success: true, message: 'Khôi phục thành công' });
  } catch (error) {
    console.error('❌ Lỗi khôi phục:', error);
    res.json({ success: false, message: error.message });
  }
});

// API: Xóa vĩnh viễn
app.delete('/api/trash/delete-permanent', (req, res) => {
  try {
    const { id } = req.body;
    
    if (!id) {
      return res.json({ success: false, message: 'Thiếu ID' });
    }
    
    const trashDir = path.join(__dirname, 'trash');
    const metadataPath = path.join(trashDir, `${id}_metadata.json`);
    
    if (!fs.existsSync(metadataPath)) {
      return res.json({ success: false, message: 'Không tìm thấy file trong sọt rác' });
    }
    
    // Đọc metadata
    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
    const trashFilePath = path.join(trashDir, `${id}_${metadata.filename}`);
    
    // Xóa file và metadata
    if (fs.existsSync(trashFilePath)) {
      fs.unlinkSync(trashFilePath);
    }

    // Xóa thư mục asset trong trash (nếu có)
    if (metadata.assets && metadata.assets.trashName) {
      const assetsTrashPath = path.join(trashDir, metadata.assets.trashName);
      safeRmRecursive(assetsTrashPath);
    }

    fs.unlinkSync(metadataPath);
    
    console.log('✅ Đã xóa vĩnh viễn:', metadata.filename);
    res.json({ success: true, message: 'Xóa vĩnh viễn thành công' });
  } catch (error) {
    console.error('❌ Lỗi xóa vĩnh viễn:', error);
    res.json({ success: false, message: error.message });
  }
});

// API tạo bài giảng mới
app.post('/api/lesson/create', (req, res) => {
  try {
    const { path: lessonPath } = req.body;
    
    if (!lessonPath) {
      return res.json({ success: false, message: 'Thiếu đường dẫn file' });
    }
    
    // Chuyển đổi path từ URL format sang Windows format
    const fullPath = path.join(__dirname, lessonPath.replace(/\//g, path.sep));
    console.log('📝 Tạo file mới:', fullPath);
    
    // Kiểm tra file đã tồn tại chưa
    if (fs.existsSync(fullPath)) {
      return res.json({ success: false, message: 'File đã tồn tại! Vui lòng chọn tên khác.' });
    }
    
    // Tạo thư mục nếu chưa có
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    
    // Template mặc định cho bài giảng mới
    const template = `window.questionsData = [
  "TIÊU ĐỀ BÀI GIẢNG",
  // Tiêu đề bài học
  {
    text: "Câu hỏi mẫu đầu tiên?",
    type: "choice",
    options: \`Đáp án A
    Đáp án B
    Đáp án C
    Đáp án D\`,
    answer: 0
  },
  {
    text: "Câu hỏi đúng/sai mẫu?",
    type: "boolean",
    answer: true
  }
];
`;
    
    // Ghi file mới
    fs.writeFileSync(fullPath, template, 'utf8');
    console.log('✅ Đã tạo file mới thành công');
    
    res.json({ success: true, message: 'Tạo bài giảng thành công', path: lessonPath });
  } catch (error) {
    console.error('❌ Lỗi tạo bài giảng:', error);
    res.json({ success: false, message: error.message });
  }
});

// API lưu nội dung file bài giảng
app.post('/api/lesson/save', verifyTeacherToken, (req, res) => {
  try {
    const { path: lessonPath, content } = req.body;
    
    if (!lessonPath || content === undefined) {
      return res.status(400).json({ 
        success: false, 
        message: 'Thiếu tham số path hoặc content' 
      });
    }
    
    // Kiểm tra quyền truy cập thư mục
    const allowedFolders = req.teacherInfo?.allowedFolders || null;
    const isAdmin = req.teacherInfo?.isAdmin !== false;
    if (!isAdmin && allowedFolders && !isLessonPathAllowed(lessonPath, allowedFolders)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền chỉnh sửa bài giảng này' });
    }

    // Chuẩn hóa path: chuyển forward slash thành native path separator
    const normalizedPath = lessonPath.replace(/\//g, path.sep);
    const fullPath = path.join(__dirname, normalizedPath);
    
    console.log('💾 Lưu file bài giảng:', lessonPath);
    console.log('📂 Đường dẫn đầy đủ:', fullPath);
    
    // Kiểm tra file có tồn tại không
    if (!fs.existsSync(fullPath)) {
      console.error('❌ File không tồn tại:', fullPath);
      return res.status(404).json({ success: false, message: 'File không tồn tại' });
    }

    // Tạo backup trước khi lưu
    const backupPath = fullPath + '.backup';
    if (fs.existsSync(fullPath)) {
      fs.copyFileSync(fullPath, backupPath);
    }

    // Lưu nội dung mới
    fs.writeFileSync(fullPath, content, 'utf8');
    
    console.log('✅ Đã lưu file bài giảng:', lessonPath);

    // If this lesson is currently being taught, broadcast a revision bump so students reload.
    bumpLessonRevAndBroadcastIfCurrent(lessonPath);
    
    res.json({
      success: true,
      message: 'Lưu file thành công',
      path: lessonPath
    });
  } catch (error) {
    console.error('❌ Lỗi lưu file bài giảng:', error);
    res.status(500).json({
      success: false,
      message: 'Lỗi lưu file: ' + error.message
    });
  }
});

// ===== SET ROSTER API (gọi từ lessons.js trước khi chuyển trang) =====
app.post('/api/lesson/set-roster', (req, res) => {
  try {
    const { className, names, groups } = req.body;
    
    if (!Array.isArray(names)) {
      return res.status(400).json({ success: false, message: 'Thiếu names' });
    }
    
    // Cập nhật rosterState (giống như socket setRoster)
    const roster = names.map((name, idx) => ({ id: idx + 1, name: String(name || '').trim() })).filter(r => r.name);
    rosterState = { 
      active: roster.length > 0, 
      className: String(className || '').trim(), 
      roster,
      groups: Array.isArray(groups) ? groups : []
    };
    
    // Broadcast cho tất cả clients
    io.emit('rosterUpdated', rosterState);
    
    console.log(`📋 [API set-roster] Applied roster: ${roster.length} students, ${(groups || []).length} groups`);
    
    res.json({ success: true, count: roster.length });
  } catch (error) {
    console.error('[API set-roster] Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ===== LESSON SESSION HISTORY API =====
// Tạo session mới khi bắt đầu giảng (no-device mode)
app.post('/api/lesson/create-session', (req, res) => {
  try {
    const { lessonPath, lessonTitle, className, students, groups, teachMode } = req.body;
    
    console.log('[create-session] Request received:', { lessonPath, lessonTitle, className, studentsCount: students?.length, groupsCount: groups?.length, teachMode });
    
    if (!lessonPath) {
      console.log('[create-session] ❌ Missing lessonPath');
      return res.status(400).json({ success: false, message: 'Thiếu lessonPath' });
    }
    
    // Tạo session ID với timestamp
    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-');
    const sessionId = `session_${timestamp}`;
    
    console.log('[create-session] Generated sessionId:', sessionId);
    
    // Tạo tên session tự động dựa vào thông tin
    const hour = now.getHours();
    let sessionName = '';
    if (hour < 12) sessionName = 'Tiết sáng';
    else if (hour < 18) sessionName = 'Tiết chiều';
    else sessionName = 'Tiết tối';
    sessionName += ` - ${className || 'Lớp'}`;
    sessionName += ` (${now.toLocaleDateString('vi-VN')})`;
    
    // Chuẩn bị dữ liệu session
    const sessionData = {
      sessionId,
      sessionName,
      lessonPath,
      lessonTitle: lessonTitle || '',
      teachMode: teachMode || 'no-device',
      className: className || '',
      createdAt: now.toISOString(),
      endedAt: null,
      students: Array.isArray(students) ? students.map((name, idx) => ({
        rosterId: idx,
        name: String(name || '').trim(),
        groupName: null,
        groupIndex: null,
        score: 0,
        correct: 0,
        wrong: 0,
        answers: {}
      })) : [],
      groups: Array.isArray(groups) ? groups.map((g, idx) => ({
        name: String(g?.name || `Nhóm ${idx + 1}`).trim(),
        members: Array.isArray(g?.members) ? g.members : [],
        score: 0
      })) : []
    };
    
    console.log('[create-session] Session data prepared:', { 
      studentsCount: sessionData.students.length, 
      groupsCount: sessionData.groups.length,
      teachMode: sessionData.teachMode
    });
    
    // Gán groupName và groupIndex cho học sinh
    if (sessionData.groups.length > 0) {
      sessionData.students.forEach(s => {
        for (let i = 0; i < sessionData.groups.length; i++) {
          if (sessionData.groups[i].members.includes(s.name)) {
            s.groupName = sessionData.groups[i].name;
            s.groupIndex = i;
            break;
          }
        }
      });
    }
    
    // Tạo thư mục history trong thư mục assets của bài giảng
    // lessonPath = "data/Khối 9/Tin học/Bài 9a.js"
    // → lessonBasename = "Bài 9a" (bỏ .js)
    // → lessonParentDir = "data/Khối 9/Tin học"
    // → lessonAssetDir = "data/Khối 9/Tin học/Bài 9a" (thư mục chứa assets của bài)
    // → historyDir = "data/Khối 9/Tin học/Bài 9a/history"
    const lessonBasename = path.basename(lessonPath, '.js');
    const lessonParentDir = path.dirname(lessonPath);
    const lessonAssetDir = path.join(__dirname, lessonParentDir, lessonBasename);
    const historyDir = path.join(lessonAssetDir, 'history');
    
    console.log('[create-session] Paths:', { 
      lessonPath, 
      lessonBasename, 
      lessonParentDir,
      lessonAssetDir, 
      historyDir 
    });
    
    if (!fs.existsSync(historyDir)) {
      console.log('[create-session] Creating history directory:', historyDir);
      fs.mkdirSync(historyDir, { recursive: true });
    }
    
    // Lưu file session
    const sessionFile = path.join(historyDir, `${sessionId}.json`);
    console.log('[create-session] Writing session file:', sessionFile);
    fs.writeFileSync(sessionFile, JSON.stringify(sessionData, null, 2), 'utf8');
    
    console.log('[create-session] ✅ Đã tạo session giảng dạy:', sessionId, '- File:', sessionFile);
    
    // Lưu session hiện tại vào biến global để cập nhật sau
    global.currentTeachingSession = {
      sessionId,
      sessionFile,
      data: sessionData
    };
    
    // Cập nhật biến global currentTeachMode
    currentTeachMode = sessionData.teachMode;
    console.log('[create-session] 🎯 Chế độ giảng dạy:', currentTeachMode);
    
    res.json({
      success: true,
      sessionId,
      sessionName,
      sessionFile: sessionFile.replace(__dirname, '')
    });
  } catch (error) {
    console.error('[create-session] ❌ Lỗi tạo session:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Cập nhật điểm vào session hiện tại
app.post('/api/lesson/update-session', (req, res) => {
  try {
    const { sessionId, lessonPath, rosterId, score, correct, wrong } = req.body;
    
    if (!sessionId) {
      return res.status(400).json({ success: false, message: 'Thiếu sessionId' });
    }
    
    // Tìm session file - ưu tiên global cache, fallback đọc từ file
    let session = global.currentTeachingSession;
    
    if (!session || session.sessionId !== sessionId) {
      // Thử load từ file
      if (lessonPath) {
        const lessonDir = path.join(__dirname, path.dirname(lessonPath));
        const sessionFile = path.join(lessonDir, 'history', `${sessionId}.json`);
        if (fs.existsSync(sessionFile)) {
          session = {
            sessionId,
            sessionFile,
            data: JSON.parse(fs.readFileSync(sessionFile, 'utf8'))
          };
          global.currentTeachingSession = session;
        }
      }
    }
    
    if (!session) {
      return res.status(404).json({ success: false, message: 'Session không tồn tại' });
    }
    
    // Cập nhật điểm học sinh
    if (rosterId !== undefined) {
      const student = session.data.students.find(s => s.rosterId === Number(rosterId));
      if (student) {
        if (score !== undefined) student.score = Number(score) || 0;
        if (correct !== undefined) student.correct = Number(correct) || 0;
        if (wrong !== undefined) student.wrong = Number(wrong) || 0;
      }
    }
    
    // Lưu lại file
    fs.writeFileSync(session.sessionFile, JSON.stringify(session.data, null, 2), 'utf8');
    
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi cập nhật session:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Lấy danh sách session history của một bài giảng
app.get('/api/lesson/history', (req, res) => {
  try {
    const lessonPath = req.query.path;
    if (!lessonPath) {
      return res.status(400).json({ success: false, message: 'Thiếu path' });
    }
    
    const lessonDir = path.join(__dirname, path.dirname(lessonPath));
    const historyDir = path.join(lessonDir, 'history');
    
    if (!fs.existsSync(historyDir)) {
      return res.json({ success: true, sessions: [] });
    }
    
    const files = fs.readdirSync(historyDir)
      .filter(f => f.startsWith('session_') && f.endsWith('.json'))
      .sort()
      .reverse(); // Mới nhất trước
    
    const sessions = files.slice(0, 20).map(f => {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(historyDir, f), 'utf8'));
        return {
          sessionId: data.sessionId,
          sessionName: data.sessionName,
          className: data.className,
          studentCount: data.students?.length || 0,
          createdAt: data.createdAt
        };
      } catch (_) {
        return null;
      }
    }).filter(Boolean);
    
    res.json({ success: true, sessions });
  } catch (error) {
    console.error('❌ Lỗi lấy history:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Load một session cụ thể
app.get('/api/lesson/session', (req, res) => {
  try {
    const { path: lessonPath, sessionId } = req.query;
    console.log('📥 [GET session] path:', lessonPath, 'sessionId:', sessionId);
    if (!lessonPath || !sessionId) {
      return res.status(400).json({ success: false, message: 'Thiếu path hoặc sessionId' });
    }
    
    const lessonDir = path.join(__dirname, path.dirname(lessonPath));
    const sessionFile = path.join(lessonDir, 'history', `${sessionId}.json`);
    console.log('📂 [GET session] sessionFile:', sessionFile, 'exists:', fs.existsSync(sessionFile));
    
    if (!fs.existsSync(sessionFile)) {
      return res.status(404).json({ success: false, message: 'Session không tồn tại' });
    }
    
    const data = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
    res.json({ success: true, session: data });
  } catch (error) {
    console.error('❌ Lỗi load session:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Lưu kết quả ra file JSON
app.post('/api/save-results', (req, res) => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `results_${timestamp}.json`;
  const resultsDir = path.join(__dirname, 'results');
  
  if (!fs.existsSync(resultsDir)) {
    fs.mkdirSync(resultsDir);
  }
  
  // Tạo danh sách điểm cá nhân (tách nhóm thành từng người)
  const individualScores = [];
  
  // ===== MODE DEVICE: Lấy từ students array =====
  students.forEach(student => {
    if (student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
      // Nếu là nhóm, tách thành từng thành viên
      student.groupMembers.forEach(memberInfo => {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        const memberClass = memberInfo.match(/\((.*?)\)/)?.[1] || 'N/A';
        
        individualScores.push({
          name: memberName,
          class: memberClass,
          groupName: student.name,
          score: student.score,
          correct: student.correct,
          wrong: student.wrong,
          answers: studentAnswers[memberName] || {},
          source: 'device'
        });
      });
      
      console.log(`📊 Tách nhóm "${student.name}" thành ${student.groupMembers.length} cá nhân`);
    } else {
      // Cá nhân
      individualScores.push({
        name: student.name,
        class: student.class,
        groupName: null,
        score: student.score,
        correct: student.correct,
        wrong: student.wrong,
        answers: studentAnswers[student.name] || {},
        source: 'device'
      });
    }
  });

  // ===== MODE NO-DEVICE: Lấy từ rosterState + noDeviceScores =====
  if (rosterState && rosterState.active && Array.isArray(rosterState.roster)) {
    const hasGroups = Array.isArray(rosterState.groups) && rosterState.groups.length > 0;
    const className = rosterState.className || '';

    rosterState.roster.forEach(r => {
      const id = Number(r?.id);
      const name = String(r?.name || '').trim();
      if (!name) return;

      // Kiểm tra xem học sinh này đã có trong individualScores chưa (từ device mode)
      const exists = individualScores.some(s => 
        String(s.name || '').toLowerCase().trim() === name.toLowerCase().trim()
      );
      if (exists) return; // Ưu tiên dữ liệu từ device mode

      // Lấy điểm từ noDeviceScores
      const scores = noDeviceScores[id] || { score: 0, correct: 0, wrong: 0 };

      // Tìm nhóm của học sinh
      let groupName = null;
      if (hasGroups) {
        rosterState.groups.forEach(g => {
          const members = Array.isArray(g?.members) ? g.members : [];
          if (members.some(m => String(m || '').toLowerCase().trim() === name.toLowerCase().trim())) {
            groupName = String(g?.name || '').trim();
          }
        });
      }

      individualScores.push({
        name,
        class: className,
        groupName,
        rosterId: id,
        score: scores.score || 0,
        correct: scores.correct || 0,
        wrong: scores.wrong || 0,
        answers: {},
        source: 'no-device'
      });
    });

    console.log(`📊 Đã thêm ${rosterState.roster.length} học sinh từ roster (no-device mode)`);
  }
  
  const data = {
    timestamp: new Date().toISOString(),
    students: students, // Danh sách gốc (có cả nhóm)
    individualScores: individualScores, // Danh sách đã tách
    answers: studentAnswers,
    noDeviceScores: noDeviceScores, // Điểm từ no-device mode
    rosterState: rosterState // Thông tin roster
  };
  
  fs.writeFileSync(path.join(resultsDir, filename), JSON.stringify(data));
  console.log('💾 Đã lưu kết quả:', filename);
  console.log(`   ↳ ${students.length} entries (device), ${Object.keys(noDeviceScores).length} entries (no-device), ${individualScores.length} cá nhân (tổng)`);

  // Đồng thời lưu lịch sử giảng vào thư mục (id bài giảng)
  const historySaved = finalizeScoreSession('save-results');

  res.json({
    success: true,
    filename,
    individualCount: individualScores.length,
    history: historySaved
  });
});

// ===== SCORE HISTORY API =====
app.get('/api/lesson/history/list', (req, res) => {
  try {
    const lessonPath = req.query?.lessonPath;
    if (!lessonPath) return res.json({ success: false, message: 'Thiếu lessonPath' });

    const lessonFullPath = getLessonFullPathFromAnyPath(lessonPath);
    if (!lessonFullPath || !fs.existsSync(lessonFullPath)) {
      return res.json({ success: false, message: 'Bài giảng không tồn tại' });
    }

    const scoresDir = getScoresDirForLessonFullPath(lessonFullPath);
    const items = [];
    if (fs.existsSync(scoresDir)) {
      const files = fs.readdirSync(scoresDir)
        .filter(f => /^history_run_\d+_/.test(f) && f.endsWith('.json'))
        .sort();

      files.forEach(f => {
        const m = f.match(/^history_run_(\d+)_/);
        const runNumber = m ? parseInt(m[1], 10) : null;
        items.push({ filename: f, runNumber });
      });
    }

    // Also indicate if there are saved submissions/answers for verification
    const auditPath = getAuditJsonlPathForLessonFullPath(lessonFullPath);
    const hasSubmissions = fs.existsSync(auditPath) && (fs.statSync(auditPath).size > 0);
    res.json({ success: true, items, hasSubmissions });
  } catch (error) {
    console.error('❌ Lỗi history/list:', error);
    res.json({ success: false, message: error.message });
  }
});

app.get('/api/lesson/history/read', (req, res) => {
  try {
    const lessonPath = req.query?.lessonPath;
    const filename = req.query?.filename;
    if (!lessonPath || !filename) return res.json({ success: false, message: 'Thiếu lessonPath hoặc filename' });

    const lessonFullPath = getLessonFullPathFromAnyPath(lessonPath);
    if (!lessonFullPath || !fs.existsSync(lessonFullPath)) {
      return res.json({ success: false, message: 'Bài giảng không tồn tại' });
    }

    const scoresDir = getScoresDirForLessonFullPath(lessonFullPath);
    const safeName = path.basename(filename);
    const full = path.join(scoresDir, safeName);
    if (!fs.existsSync(full)) return res.json({ success: false, message: 'Không tìm thấy file lịch sử' });

    const content = decodeScorePayloadFromDisk(safeReadJsonFile(full, null));
    if (!content || typeof content !== 'object') {
      return res.json({ success: false, message: 'File l?ch s? kh�ng h?p l?' });
    }

    const submissions = readAuditJsonlForLessonFullPath(lessonFullPath, { maxLines: 2000, maxBytes: 2 * 1024 * 1024 });
    res.json({ success: true, data: content, submissions });
  } catch (error) {
    console.error('❌ Lỗi history/read:', error);
    res.json({ success: false, message: error.message });
  }
});

app.delete('/api/lesson/history/delete', verifyTeacherToken, (req, res) => {
  try {
    const lessonPath = String(req.body?.lessonPath || '').trim();
    const filename = String(req.body?.filename || '').trim();
    const startedAt = String(req.body?.startedAt || '').trim();
    const endedAtFromBody = String(req.body?.endedAt || '').trim();
    const isActivityOnly = req.body?.isActivityOnly === true || String(req.body?.isActivityOnly || '').trim() === '1';
    if (!lessonPath || !filename) {
      return res.status(400).json({ success: false, message: 'Thiếu lessonPath hoặc filename' });
    }

    const allowedFolders = req.teacherInfo?.allowedFolders || null;
    const isAdmin = req.teacherInfo?.isAdmin !== false;
    if (!isAdmin && allowedFolders && !isLessonPathAllowed(lessonPath, allowedFolders)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xóa lịch sử bài giảng này' });
    }

    const safeName = path.basename(filename);
    const isHistoryScoreFile = safeName === '_autosave.json' || /^history_run_\d+_.*\.json$/i.test(safeName);
    const isActivityPseudoFile = /^_activity_.*\.jsonl$/i.test(safeName);
    if (!isHistoryScoreFile && !isActivityPseudoFile) {
      return res.status(400).json({ success: false, message: 'Tên file lịch sử không hợp lệ' });
    }

    const lessonFullPath = getLessonFullPathFromAnyPath(lessonPath);
    if (!lessonFullPath || !fs.existsSync(lessonFullPath)) {
      return res.status(404).json({ success: false, message: 'Bài giảng không tồn tại' });
    }

    if (isActivityOnly || isActivityPseudoFile) {
      const removedActivityRecords = cleanupLessonActivityForRun(lessonPath, startedAt, endedAtFromBody || startedAt);
      const removedAuditRecords = cleanupSubmissionAuditForRun(lessonFullPath, startedAt, endedAtFromBody || startedAt);
      if (removedActivityRecords <= 0 && removedAuditRecords <= 0) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy dữ liệu lần giảng cần xóa' });
      }
      return res.json({
        success: true,
        removedFiles: ['activity.jsonl'],
        removedActivityRecords,
        removedAuditRecords,
        startedAt,
        endedAt: endedAtFromBody || startedAt
      });
    }

    const scoresDir = getScoresDirForLessonFullPath(lessonFullPath);
    const targetPath = path.join(scoresDir, safeName);
    if (!fs.existsSync(targetPath)) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy file điểm cần xóa' });
    }

    const payload = decodeScorePayloadFromDisk(safeReadJsonFile(targetPath, null));
    const runNumber = Number(payload?.runNumber) || null;
    const payloadStartedAt = String(payload?.startedAt || '').trim();
    const endedAt = String(payload?.endedAt || payload?.lastUpdatedAt || '').trim();
    const removedFiles = [];

    fs.unlinkSync(targetPath);
    removedFiles.push(safeName);

    const autosavePath = path.join(scoresDir, '_autosave.json');
    if (safeName !== '_autosave.json' && fs.existsSync(autosavePath)) {
      const autosavePayload = decodeScorePayloadFromDisk(safeReadJsonFile(autosavePath, null));
      if ((Number(autosavePayload?.runNumber) || null) === runNumber) {
        fs.unlinkSync(autosavePath);
        removedFiles.push('_autosave.json');
      }
    }

    const runtimePath = getRuntimeStateFilePathForScoresDir(scoresDir);
    if (fs.existsSync(runtimePath)) {
      const runtimePayload = safeReadJsonFile(runtimePath, null);
      if ((Number(runtimePayload?.runNumber) || null) === runNumber) {
        fs.unlinkSync(runtimePath);
        removedFiles.push('_runtime.json');
        if (activeScoreSession && String(activeScoreSession.lessonPath || '') === lessonPath && Number(activeScoreSession.runNumber) === runNumber) {
          activeScoreSession = null;
        }
      }
    }

    const removedAuditRecords = cleanupSubmissionAuditForRun(lessonFullPath, payloadStartedAt, endedAt);

    try {
      if (fs.existsSync(scoresDir) && fs.readdirSync(scoresDir).length === 0) fs.rmdirSync(scoresDir);
    } catch (_) {}

    res.json({
      success: true,
      removedFiles,
      removedAuditRecords,
      runNumber,
      startedAt: payloadStartedAt,
      endedAt
    });
  } catch (error) {
    console.error('❌ Lỗi history/delete:', error);
    res.status(500).json({ success: false, message: error.message || 'Không thể xóa lịch sử điểm' });
  }
});

app.get('/api/lesson/history/has', (req, res) => {
  try {
    const lessonPath = req.query?.lessonPath;
    if (!lessonPath) return res.json({ success: false, message: 'Thiếu lessonPath' });
    const lessonFullPath = getLessonFullPathFromAnyPath(lessonPath);
    if (!lessonFullPath || !fs.existsSync(lessonFullPath)) return res.json({ success: true, has: false });
    const scoresDir = getScoresDirForLessonFullPath(lessonFullPath);
    const hasHistory = fs.existsSync(scoresDir) && fs.readdirSync(scoresDir).some(f => /^history_run_\d+_/.test(f) && f.endsWith('.json'));
    const auditPath = getAuditJsonlPathForLessonFullPath(lessonFullPath);
    const hasSubmissions = fs.existsSync(auditPath) && (fs.statSync(auditPath).size > 0);
    res.json({ success: true, has: !!(hasHistory || hasSubmissions) });
  } catch (error) {
    res.json({ success: true, has: false });
  }
});

// API: Read submissions audit for a lesson (verification)
app.get('/api/lesson/submissions/audit', (req, res) => {
  try {
    const lessonPath = req.query?.lessonPath;
    if (!lessonPath) return res.json({ success: false, message: 'Thiếu lessonPath' });
    const lessonFullPath = getLessonFullPathFromAnyPath(lessonPath);
    if (!lessonFullPath || !fs.existsSync(lessonFullPath)) {
      return res.json({ success: false, message: 'Bài giảng không tồn tại' });
    }
    const submissions = readAuditJsonlForLessonFullPath(lessonFullPath, { maxLines: 2000, maxBytes: 2 * 1024 * 1024 });
    res.json({ success: true, submissions });
  } catch (error) {
    console.error('❌ Lỗi submissions/audit:', error);
    res.json({ success: false, message: error.message });
  }
});

// API: Read persisted runtime state + recent activity for a lesson (for querying later)
app.get('/api/lesson/runtime', (req, res) => {
  try {
    const lessonPath = String(req.query?.lessonPath || '').trim();
    if (!lessonPath) return res.json({ success: false, message: 'Thi?u lessonPath' });
    const lessonFullPath = getLessonFullPathFromAnyPath(lessonPath);
    if (!lessonFullPath || !fs.existsSync(lessonFullPath)) {
      return res.json({ success: false, message: 'B�i gi?ng kh�ng t?n t?i' });
    }

    const scoresDir = getScoresDirForLessonFullPath(lessonFullPath);
    const runtimePath = getRuntimeStateFilePathForScoresDir(scoresDir);
    const runtime = safeReadJsonFile(runtimePath, null);

    const submissions = readAuditJsonlForLessonFullPath(lessonFullPath, { maxLines: 2000, maxBytes: 2 * 1024 * 1024 });

    const activityPath = getActivityJsonlPathForLessonPath(lessonPath);
    let activity = [];
    try {
      if (activityPath && fs.existsSync(activityPath)) {
        const raw = fs.readFileSync(activityPath, 'utf8');
        const lines = String(raw || '').split(/\r?\n/).filter(Boolean);
        const recent = lines.slice(Math.max(0, lines.length - 2000));
        activity = recent.map((ln) => {
          try { return JSON.parse(ln); } catch { return null; }
        }).filter(Boolean);
      }
    } catch (_) {}

    res.json({
      success: true,
      lessonPath,
      runtime,
      submissions,
      activity
    });
  } catch (error) {
    console.error('? L?i lesson/runtime:', error);
    res.json({ success: false, message: error.message });
  }
});

function stripHtmlToText(html) {
  try {
    const s = String(html ?? '');
    return s
      .replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, ' ')
      .replace(/<\s*style[^>]*>[\s\S]*?<\s*\/\s*style\s*>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  } catch {
    return '';
  }
}

function sanitizeEssayHtml(raw) {
  try {
    let s = String(raw ?? '');
    if (!s) return '';

    // Remove script/style blocks
    s = s.replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '');
    s = s.replace(/<\s*style[^>]*>[\s\S]*?<\s*\/\s*style\s*>/gi, '');

    // Remove inline event handlers: onclick=..., onerror=..., etc.
    s = s.replace(/\son\w+\s*=\s*"[^"]*"/gi, '');
    s = s.replace(/\son\w+\s*=\s*'[^']*'/gi, '');
    s = s.replace(/\son\w+\s*=\s*[^\s>]+/gi, '');

    // Disallow javascript: URLs
    s = s.replace(/\b(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
    s = s.replace(/\b(href|src)\s*=\s*javascript:[^\s>]+/gi, '$1="#"');

    return s;
  } catch {
    return String(raw ?? '');
  }
}

function extractEssayAttachmentUrls(html) {
  try {
    const s = String(html ?? '');
    if (!s) return [];

    const out = new Set();
    // Extract src/href that points to our submissions folder
    const re = /\b(?:src|href)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi;
    let m;
    while ((m = re.exec(s))) {
      const url = String(m[1] || m[2] || m[3] || '').trim();
      if (!url) continue;
      if (url.startsWith('/submissions/')) out.add(url);
    }
    return Array.from(out);
  } catch {
    return [];
  }
}

function essayHasMeaningfulContent(raw) {
  try {
    const s = String(raw ?? '').trim();
    if (!s) return false;
    const text = stripHtmlToText(s);
    if (text && text.length > 0) return true;
    // Allow image-only or link-only submissions
    if (/<\s*img\b/i.test(s)) return true;
    if (/<\s*a\b/i.test(s)) return true;
    return false;
  } catch {
    return false;
  }
}

// ✍️ Submit essay (văn bản) từ học sinh
app.post('/api/submit-essay', (req, res) => {
  try {
    const { studentName, slideNumber, className, essayText } = req.body;

    const safeEssayText = sanitizeEssayHtml(essayText);
    if (!essayHasMeaningfulContent(safeEssayText)) {
      return res.status(400).json({ success: false, message: 'Bài viết không được để trống' });
    }
    
    console.log(`✍️ Học sinh ${studentName} (${className}) đã nộp bài essay cho Slide ${slideNumber}`);

    // Append audit trail to lesson folder for verification
    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) {
        const attachments = extractEssayAttachmentUrls(safeEssayText);
        appendSubmissionAuditRecord(lp, {
          kind: 'essay',
          lessonPath: lp,
          slideNumber,
          studentName,
          className,
          essayText: safeEssayText,
          attachments,
          submittedAt: new Date().toISOString(),
          source: buildSubmissionSourceFromReq(req)
        });
      }
    } catch (_) { /* ignore */ }
    
    // Tìm học sinh/nhóm trong danh sách
    const student = students.find(s => s.name === studentName);
    
    // Lưu thông tin vào studentAnswers
    if (!studentAnswers[studentName]) {
      studentAnswers[studentName] = {};
    }

    const attachments = extractEssayAttachmentUrls(safeEssayText);
    studentAnswers[studentName][slideNumber] = {
      answer: safeEssayText,
      isCorrect: true, // Đã nộp = 1 điểm
      timestamp: new Date().toISOString(),
      type: 'essay',
      attachments,
      source: buildSubmissionSourceFromReq(req)
    };
    
    // Nếu là nhóm, lưu cho tất cả thành viên
    if (student && student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
      student.groupMembers.forEach(memberInfo => {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        
        if (!studentAnswers[memberName]) studentAnswers[memberName] = {};
        studentAnswers[memberName][slideNumber] = {
          answer: safeEssayText,
          isCorrect: true,
          timestamp: new Date().toISOString(),
          type: 'essay',
          attachments,
          fromGroup: studentName,
          source: buildSubmissionSourceFromReq(req)
        };
        
        console.log(`   ↳ Lưu cho thành viên: ${memberName}`);
      });
    }
    
    // Broadcast cho teacher biết học sinh đã nộp
    io.emit('studentSubmitted', {
      studentName,
      className,
      slideNumber,
      essayText: (() => {
        const t = stripHtmlToText(safeEssayText);
        return (t.length > 100 ? (t.substring(0, 100) + '...') : t) || '(d�nh k�m)';
      })(),
      timestamp: new Date().toISOString()
    });

    scheduleAutosave();
    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) appendLessonActivityRecord(lp, { kind: 'submit', type: 'essay', slideNumber, studentName, className });
    } catch (_) {}
    
    res.json({ 
      success: true, 
      message: 'Nộp bài thành công'
    });
  } catch (error) {
    console.error('❌ Lỗi submit essay:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ?? Upload attachment for essay editor (paste image / attach file)
app.post('/api/essay/attachment', upload.single('file'), (req, res) => {
  try {
    const studentName = String(req.body?.studentName || '').trim();
    const className = String(req.body?.className || '').trim();
    const slideNumber = Number(req.body?.slideNumber);

    if (!studentName || !Number.isFinite(slideNumber) || slideNumber <= 0) {
      return res.status(400).json({ success: false, message: 'Thi?u studentName ho?c slideNumber' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Kh�ng c� file d�nh k�m' });
    }

    const ext = path.extname(req.file.originalname) || '';
    const sanitizedName = (studentName || 'Unknown').replace(/[^a-zA-Z0-9_\-]/g, '_');
    const newFilename = `Slide${slideNumber}_${sanitizedName}_essayatt_${Date.now()}${ext}`;
    const oldPath = req.file.path;

    const lp = currentLesson?.path ? String(currentLesson.path) : '';
    let targetDir = submissionsDir;
    if (lp) {
      const info = getLessonIdDirForLessonPath(lp);
      if (info) {
        targetDir = path.join(info.idDir, 'submissions');
        ensureDir(targetDir);
      }
    }

    const newPath = path.join(targetDir, newFilename);
    fs.renameSync(oldPath, newPath);

    const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
    const filePath = `/${rel}`;

    // Audit
    try {
      if (lp) {
        appendSubmissionAuditRecord(lp, {
          kind: 'essay_attachment',
          lessonPath: lp,
          slideNumber,
          studentName,
          className,
          filename: newFilename,
          originalName: String(req.file.originalname || ''),
          size: Number(req.file.size) || 0,
          mimeType: String(req.file.mimetype || ''),
          filePath,
          submittedAt: new Date().toISOString(),
          source: buildSubmissionSourceFromReq(req)
        });
      }
    } catch (_) { /* ignore */ }

    res.json({
      success: true,
      filename: newFilename,
      originalName: String(req.file.originalname || ''),
      size: Number(req.file.size) || 0,
      mimeType: String(req.file.mimetype || ''),
      filePath
    });
  } catch (error) {
    console.error('? L?i essay/attachment:', error);
    const status = multerErrorToStatus(error);
    res.status(status).json({ success: false, message: error.message });
  }
});

// ↩ Trả bài essay cho học sinh sửa lại
app.post('/api/essay/return', (req, res) => {
  try {
    const studentName = String(req.body?.studentName || '').trim();
    const slideNumber = String(req.body?.slideNumber || '').trim();
    if (!studentName || !slideNumber) {
      return res.status(400).json({ success: false, message: 'Thiếu studentName hoặc slideNumber' });
    }
    if (!studentAnswers[studentName] || !studentAnswers[studentName][slideNumber]) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài nộp' });
    }

    studentAnswers[studentName][slideNumber].returned = true;
    studentAnswers[studentName][slideNumber].returnedAt = new Date().toISOString();

    const student = students.find(s => s.name === studentName);
    if (student && student.id) {
      io.to(student.id).emit('essayReturned', { studentName, slideNumber, timestamp: new Date().toISOString() });
    }

    scheduleAutosave();
    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) appendLessonActivityRecord(lp, { kind: 'essay_return', slideNumber, studentName });
    } catch (_) {}

    console.log(`↩ Trả bài essay: ${studentName} - Slide ${slideNumber}`);
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi essay/return:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 🗑️ Từ chối/xóa bài essay
app.post('/api/essay/reject', (req, res) => {
  try {
    const studentName = String(req.body?.studentName || '').trim();
    const slideNumber = String(req.body?.slideNumber || '').trim();
    if (!studentName || !slideNumber) {
      return res.status(400).json({ success: false, message: 'Thiếu studentName hoặc slideNumber' });
    }
    if (!studentAnswers[studentName] || !studentAnswers[studentName][slideNumber]) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài nộp' });
    }

    delete studentAnswers[studentName][slideNumber];

    scheduleAutosave();
    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) appendLessonActivityRecord(lp, { kind: 'essay_reject', slideNumber, studentName });
    } catch (_) {}

    console.log(`🗑️ Từ chối bài essay: ${studentName} - Slide ${slideNumber}`);
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi essay/reject:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 🔄 Giao chấm chéo essay
app.post('/api/essay/assign-peer', (req, res) => {
  try {
    const slideNumber = String(req.body?.slideNumber || '').trim();
    if (!slideNumber) {
      return res.status(400).json({ success: false, message: 'Thiếu slideNumber' });
    }

    // Lấy danh sách bài đã nộp cho slide này
    const submitters = [];
    for (const [name, answers] of Object.entries(studentAnswers)) {
      if (answers[slideNumber] && answers[slideNumber].type === 'essay' && !answers[slideNumber].fromGroup) {
        submitters.push(name);
      }
    }

    if (submitters.length < 2) {
      return res.status(400).json({ success: false, message: 'Cần ít nhất 2 bài nộp để chấm chéo' });
    }

    // Xáo trộn rồi giao vòng tròn: A chấm B, B chấm C, C chấm A
    const shuffled = [...submitters].sort(() => Math.random() - 0.5);
    let assignedCount = 0;
    for (let i = 0; i < shuffled.length; i++) {
      const reviewer = shuffled[i];
      const target = shuffled[(i + 1) % shuffled.length];
      const student = students.find(s => s.name === reviewer);
      if (student && student.id) {
        io.to(student.id).emit('peerReviewAssigned', {
          slideNumber,
          targetStudentName: target,
          targetAnswer: studentAnswers[target]?.[slideNumber]?.answer || '',
          timestamp: new Date().toISOString()
        });
        assignedCount++;
      }
    }

    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) appendLessonActivityRecord(lp, { kind: 'essay_assign_peer', slideNumber, count: assignedCount });
    } catch (_) {}

    console.log(`🔄 Giao chấm chéo: Slide ${slideNumber} - ${assignedCount}/${submitters.length} học sinh`);
    res.json({ success: true, assignedCount });
  } catch (error) {
    console.error('❌ Lỗi essay/assign-peer:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 📋 Lịch sử bài essay đã lưu
app.get('/api/essay/history/:slideNumber', (req, res) => {
  try {
    const slideNumber = String(req.params.slideNumber || '').trim();
    if (!slideNumber) {
      return res.status(400).json({ success: false, message: 'Thiếu slideNumber' });
    }

    const lp = currentLesson?.path ? String(currentLesson.path) : '';
    if (!lp) return res.json({ success: true, files: [] });

    const info = getLessonIdDirForLessonPath(lp);
    if (!info) return res.json({ success: true, files: [] });

    const subDir = path.join(info.idDir, 'submissions');
    if (!fs.existsSync(subDir)) return res.json({ success: true, files: [] });

    const prefix = `Slide${slideNumber}_`;
    const files = fs.readdirSync(subDir)
      .filter(f => f.startsWith(prefix) && f.endsWith('.js'))
      .map(f => {
        try {
          const st = fs.statSync(path.join(subDir, f));
          return { name: f, date: st.mtime.toISOString(), size: st.size };
        } catch (_) {
          return { name: f, date: '', size: 0 };
        }
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    res.json({ success: true, files });
  } catch (error) {
    console.error('❌ Lỗi essay/history:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 🗑️ Xóa file lịch sử essay
app.post('/api/essay/history-delete', (req, res) => {
  try {
    const slideNumber = String(req.body?.slideNumber || '').trim();
    const fileName = String(req.body?.fileName || '').trim();
    if (!slideNumber || !fileName) {
      return res.status(400).json({ success: false, message: 'Thiếu slideNumber hoặc fileName' });
    }

    // Chỉ cho phép xóa file .js có prefix đúng
    const prefix = `Slide${slideNumber}_`;
    if (!fileName.startsWith(prefix) || !fileName.endsWith('.js') || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) {
      return res.status(400).json({ success: false, message: 'Tên file không hợp lệ' });
    }

    const lp = currentLesson?.path ? String(currentLesson.path) : '';
    if (!lp) return res.status(404).json({ success: false, message: 'Không tìm thấy bài giảng' });

    const info = getLessonIdDirForLessonPath(lp);
    if (!info) return res.status(404).json({ success: false, message: 'Không tìm thấy thư mục bài giảng' });

    const filePath = path.join(info.idDir, 'submissions', fileName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'File không tồn tại' });
    }

    fs.unlinkSync(filePath);

    try {
      if (lp) appendLessonActivityRecord(lp, { kind: 'essay_history_delete', slideNumber, fileName });
    } catch (_) {}

    console.log(`🗑️ Xóa lịch sử essay: ${fileName}`);
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi essay/history-delete:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 📤 Upload file từ học sinh
app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    const { studentName, slideNumber, className } = req.body;
    const link = (req.body && req.body.link) ? String(req.body.link).trim() : '';

    // Link submission (no file)
    if (!req.file && link) {
      let parsed;
      try {
        parsed = new URL(link);
      } catch (e) {
        return res.status(400).json({ success: false, message: 'Link không hợp lệ' });
      }
      if (!/^https?:$/.test(parsed.protocol)) {
        return res.status(400).json({ success: false, message: 'Chỉ hỗ trợ link http/https' });
      }

      const student = students.find(s => s.name === studentName);
      if (!studentAnswers[studentName]) {
        studentAnswers[studentName] = {};
      }

      studentAnswers[studentName][slideNumber] = {
        answer: link,
        isCorrect: true,
        timestamp: new Date().toISOString(),
        type: 'upload_link',
        filePath: link,
        source: buildSubmissionSourceFromReq(req)
      };

      // Nếu là nhóm, lưu cho tất cả thành viên
      if (student && student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
        student.groupMembers.forEach(memberInfo => {
          const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
          if (!studentAnswers[memberName]) studentAnswers[memberName] = {};
          studentAnswers[memberName][slideNumber] = {
            answer: link,
            isCorrect: true,
            timestamp: new Date().toISOString(),
            type: 'upload_link',
            filePath: link,
            fromGroup: studentName,
            source: buildSubmissionSourceFromReq(req)
          };
        });
      }

      io.emit('studentSubmitted', {
        studentName,
        className,
        slideNumber,
        link,
        timestamp: new Date().toISOString()
      });

      scheduleAutosave();
      try {
        const lp = currentLesson?.path ? String(currentLesson.path) : '';
        if (lp) appendLessonActivityRecord(lp, { kind: 'submit', type: 'upload_link', slideNumber, studentName, className, linkHost: parsed.host });
      } catch (_) {}
      const googleFormResult = await submitUnifiedGoogleFormRecord({
        studentName,
        studentClass: className,
        lessonPath: currentLesson?.path,
        lessonTitle: currentLesson?.title,
        slideNumber,
        questionType: 'upload_link',
        answerSummary: `Nộp link câu ${slideNumber}`,
        studentFile: link
      }, req);
      if (!googleFormResult.success && !googleFormResult.skipped) {
        console.warn('⚠️ Không lưu được link bài nộp lên Google Form:', googleFormResult.error || googleFormResult.message || 'Unknown error');
      }
      return res.json({
        success: true,
        message: 'Nộp link thành công',
        type: 'upload_link',
        link,
        displayName: `Link bài làm (${parsed.host})`
      });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Không có file được tải lên' });
    }
    
    // Đổi tên file để có tên học sinh
    const ext = path.extname(req.file.originalname);
    const sanitizedName = (studentName || 'Unknown').replace(/[^a-zA-Z0-9_\-]/g, '_');
    const newFilename = `Slide${slideNumber}_${sanitizedName}${ext}`;
    const oldPath = req.file.path;

    // Prefer saving into the current lessonId folder for verification
    const lp = currentLesson?.path ? String(currentLesson.path) : '';
    let targetDir = submissionsDir;
    if (lp) {
      const info = getLessonIdDirForLessonPath(lp);
      if (info) {
        targetDir = path.join(info.idDir, 'submissions');
        ensureDir(targetDir);
      }
    }

    const newPath = path.join(targetDir, newFilename);
    
    // Đổi tên file
    fs.renameSync(oldPath, newPath);
        // Append audit trail to lesson folder for verification
        try {
          if (lp) {
            const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
            appendSubmissionAuditRecord(lp, {
              kind: 'upload',
              lessonPath: lp,
              slideNumber,
              studentName,
              className,
              filename: newFilename,
              originalName: String(req.file.originalname || ''),
              size: Number(req.file.size) || 0,
              mimeType: String(req.file.mimetype || ''),
              filePath: `/${rel}`,
              submittedAt: new Date().toISOString(),
              source: buildSubmissionSourceFromReq(req)
            });
          }
        } catch (_) { /* ignore */ }
    
    const storedFilePath = (() => {
      const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
      return `/${rel}`;
    })();

    console.log(`📤 Học sinh ${studentName} (${className}) đã nộp file cho Slide ${slideNumber}: ${newFilename}`);
    
    // Tìm học sinh/nhóm trong danh sách
    const student = students.find(s => s.name === studentName);
    
    // Lưu thông tin vào studentAnswers để tính điểm
    if (!studentAnswers[studentName]) {
      studentAnswers[studentName] = {};
    }
    
    studentAnswers[studentName][slideNumber] = {
      answer: newFilename,
      isCorrect: true, // Đã nộp = 1 điểm
      timestamp: new Date().toISOString(),
      type: 'upload',
      filePath: storedFilePath,
      source: buildSubmissionSourceFromReq(req)
    };
    
    // Nếu là nhóm, lưu cho tất cả thành viên
    if (student && student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
      student.groupMembers.forEach(memberInfo => {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        
        if (!studentAnswers[memberName]) studentAnswers[memberName] = {};
        studentAnswers[memberName][slideNumber] = {
          answer: newFilename,
          isCorrect: true,
          timestamp: new Date().toISOString(),
          type: 'upload',
          filePath: storedFilePath,
          fromGroup: studentName,
          source: buildSubmissionSourceFromReq(req)
        };
        
        console.log(`   ↳ Lưu cho thành viên: ${memberName}`);
      });
    }

    // Broadcast cho teacher biết học sinh đã nộp
    io.emit('studentSubmitted', {
      studentName,
      className,
      slideNumber,
      filename: newFilename,
      filePath: storedFilePath,
      timestamp: new Date().toISOString()
    });

    scheduleAutosave();
    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) appendLessonActivityRecord(lp, { kind: 'submit', type: 'upload', slideNumber, studentName, className, filename: newFilename });
    } catch (_) {}
    const googleFormResult = await submitUnifiedGoogleFormRecord({
      studentName,
      studentClass: className,
      lessonPath: currentLesson?.path,
      lessonTitle: currentLesson?.title,
      slideNumber,
      questionType: 'upload',
      answerSummary: `Nộp file câu ${slideNumber}`,
      studentFile: storedFilePath
    }, req);
    if (!googleFormResult.success && !googleFormResult.skipped) {
      console.warn('⚠️ Không lưu được file bài nộp lên Google Form:', googleFormResult.error || googleFormResult.message || 'Unknown error');
    }

    res.json({ 
      success: true, 
      message: 'Nộp bài thành công',
      filename: newFilename,
      filePath: storedFilePath
    });
  } catch (error) {
    console.error('❌ Lỗi upload file:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 📝 Paint document: lưu/cập nhật văn bản soạn thảo từ paint tool
app.post('/api/paint-document/save', (req, res) => {
  try {
    const html = String(req.body?.html || '');
    const studentName = String(req.body?.studentName || '').trim();
    const className = String(req.body?.className || '').trim();
    const slideNumber = Number(req.body?.slideNumber);
    const docId = String(req.body?.docId || '').trim();

    if (!html) return res.status(400).json({ success: false, message: 'Nội dung trống' });
    if (!studentName) return res.status(400).json({ success: false, message: 'Thiếu tên' });
    if (!Number.isFinite(slideNumber) || slideNumber <= 0) return res.status(400).json({ success: false, message: 'Thiếu slideNumber' });

    const lp = currentLesson?.path ? String(currentLesson.path) : '';
    let targetDir = submissionsDir;
    if (lp) {
      const info = getLessonIdDirForLessonPath(lp);
      if (info) {
        targetDir = path.join(info.idDir, 'submissions');
        ensureDir(targetDir);
      }
    }

    const sanitizedName = studentName.replace(/[^a-zA-Z0-9_\-]/g, '_') || 'Unknown';
    const finalDocId = docId || `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const filename = `Slide${slideNumber}_${sanitizedName}_${finalDocId}.html`;
    const filePath = path.join(targetDir, filename);

    const fullHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bài làm - ${studentName} - Slide ${slideNumber}</title><style>body{font-family:system-ui,-apple-system,sans-serif;max-width:800px;margin:20px auto;padding:16px;color:#1e293b;line-height:1.6}img{max-width:100%;height:auto;border-radius:8px}</style></head><body>${html}</body></html>`;
    fs.writeFileSync(filePath, fullHtml, 'utf8');

    const relUrl = '/' + path.relative(__dirname, filePath).split(path.sep).join('/');

    // Lưu vào studentAnswers
    if (!studentAnswers[studentName]) studentAnswers[studentName] = {};
    studentAnswers[studentName][slideNumber] = {
      answer: filename,
      isCorrect: true,
      timestamp: new Date().toISOString(),
      type: 'paint-document',
      filePath: relUrl,
      docId: finalDocId,
      source: buildSubmissionSourceFromReq(req)
    };

    // Nhóm
    const student = students.find(s => s.name === studentName);
    if (student && student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
      student.groupMembers.forEach(memberInfo => {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        if (!memberName) return;
        if (!studentAnswers[memberName]) studentAnswers[memberName] = {};
        studentAnswers[memberName][slideNumber] = {
          answer: filename, isCorrect: true, timestamp: new Date().toISOString(),
          type: 'paint-document', filePath: relUrl, docId: finalDocId,
          fromGroup: studentName, source: buildSubmissionSourceFromReq(req)
        };
      });
    }

    io.emit('studentSubmitted', {
      studentName, className, slideNumber, filename,
      paintDocument: true, docId: finalDocId, docUrl: relUrl,
      timestamp: new Date().toISOString()
    });

    try {
      if (lp) appendSubmissionAuditRecord(lp, {
        kind: 'paint-document', lessonPath: lp, slideNumber,
        studentName, className, filename, filePath: relUrl,
        docId: finalDocId, submittedAt: new Date().toISOString(),
        source: buildSubmissionSourceFromReq(req)
      });
    } catch (_) {}

    try {
      if (lp) appendLessonActivityRecord(lp, { kind: 'submit', type: 'paint-document', slideNumber, studentName, className, filename });
    } catch (_) {}

    scheduleAutosave();
    res.json({ success: true, docId: finalDocId, docUrl: relUrl, filename });
  } catch (error) {
    console.error('❌ Lỗi save paint-document:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 📝 Paint document: đọc nội dung body HTML để sửa lại
app.get('/api/paint-document/content', (req, res) => {
  try {
    const docUrl = String(req.query?.docUrl || '').trim();
    if (!docUrl || docUrl.includes('..')) return res.status(400).json({ success: false, message: 'URL không hợp lệ' });
    const filePath = path.join(__dirname, docUrl.replace(/^\//, ''));
    if (!fs.existsSync(filePath)) return res.status(404).json({ success: false, message: 'Không tìm thấy tài liệu' });
    const raw = fs.readFileSync(filePath, 'utf8');
    const bodyMatch = raw.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    const bodyHtml = bodyMatch ? bodyMatch[1] : raw;
    res.json({ success: true, html: bodyHtml });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 📦 Submit combined: gửi 3 loại (văn bản + file đính kèm + ảnh paint) cùng lúc
app.post('/api/submit-combined', (req, res) => {
  try {
    const studentName = String(req.body?.studentName || '').trim();
    const className = String(req.body?.className || '').trim();
    const slideNumber = Number(req.body?.slideNumber);
    const docHtml = String(req.body?.docHtml || '');
    const attachments = Array.isArray(req.body?.attachments) ? req.body.attachments : [];
    const paintDataUrl = String(req.body?.paintDataUrl || '');

    if (!studentName) return res.status(400).json({ success: false, message: 'Thiếu tên' });
    if (!Number.isFinite(slideNumber) || slideNumber <= 0) return res.status(400).json({ success: false, message: 'Thiếu slideNumber' });
    if (!docHtml && attachments.length === 0 && !paintDataUrl) {
      return res.status(400).json({ success: false, message: 'Không có dữ liệu để gửi' });
    }

    const lp = currentLesson?.path ? String(currentLesson.path) : '';
    let targetDir = submissionsDir;
    if (lp) {
      const info = getLessonIdDirForLessonPath(lp);
      if (info) { targetDir = path.join(info.idDir, 'submissions'); ensureDir(targetDir); }
    }

    const sanitizedName = studentName.replace(/[^a-zA-Z0-9_\-]/g, '_') || 'Unknown';
    const result = { docUrl: '', docId: '', paintUrl: '', attachmentUrls: [] };

    // 1) Lưu văn bản HTML
    if (docHtml.trim() && docHtml.trim() !== '<br>') {
      const docId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const docFilename = `Slide${slideNumber}_${sanitizedName}_${docId}.html`;
      const docPath = path.join(targetDir, docFilename);
      const fullHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bài làm - ${studentName} - Slide ${slideNumber}</title><style>body{font-family:system-ui,-apple-system,sans-serif;max-width:800px;margin:20px auto;padding:16px;color:#1e293b;line-height:1.6}img{max-width:100%;height:auto;border-radius:8px}</style></head><body>${docHtml}</body></html>`;
      fs.writeFileSync(docPath, fullHtml, 'utf8');
      result.docUrl = '/' + path.relative(__dirname, docPath).split(path.sep).join('/');
      result.docId = docId;
    }

    // 2) Ghi nhận file đính kèm (đã upload sẵn)
    const safeAttachments = [];
    for (const att of attachments) {
      const name = String(att?.name || '').trim();
      const url = String(att?.url || '').trim();
      if (name && url && !url.includes('..')) safeAttachments.push({ name, url });
    }
    result.attachmentUrls = safeAttachments;

    // 3) Lưu ảnh paint PNG
    if (paintDataUrl && /^data:image\/png;base64,/.test(paintDataUrl)) {
      const base64 = paintDataUrl.split(',')[1] || '';
      const buf = Buffer.from(base64, 'base64');
      if (buf && buf.length) {
        const paintFilename = `Slide${slideNumber}_${sanitizedName}_paint.png`;
        const paintPath = path.join(targetDir, paintFilename);
        fs.writeFileSync(paintPath, buf);
        result.paintUrl = '/' + path.relative(__dirname, paintPath).split(path.sep).join('/');
      }
    }

    // Lưu vào studentAnswers
    if (!studentAnswers[studentName]) studentAnswers[studentName] = {};
    studentAnswers[studentName][slideNumber] = {
      answer: [result.docUrl, result.paintUrl, ...safeAttachments.map(a => a.url)].filter(Boolean).join(' | '),
      isCorrect: true,
      timestamp: new Date().toISOString(),
      type: 'combined',
      docUrl: result.docUrl || undefined,
      docId: result.docId || undefined,
      paintUrl: result.paintUrl || undefined,
      attachments: safeAttachments.length > 0 ? safeAttachments : undefined,
      source: buildSubmissionSourceFromReq(req)
    };

    // Nhóm
    const student = students.find(s => s.name === studentName);
    if (student && student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
      student.groupMembers.forEach(memberInfo => {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        if (!memberName) return;
        if (!studentAnswers[memberName]) studentAnswers[memberName] = {};
        studentAnswers[memberName][slideNumber] = {
          ...studentAnswers[studentName][slideNumber],
          fromGroup: studentName
        };
      });
    }

    io.emit('studentSubmitted', {
      studentName, className, slideNumber,
      combined: true,
      docUrl: result.docUrl || '',
      docId: result.docId || '',
      paintUrl: result.paintUrl || '',
      attachments: safeAttachments,
      timestamp: new Date().toISOString()
    });

    try {
      if (lp) appendSubmissionAuditRecord(lp, {
        kind: 'combined', lessonPath: lp, slideNumber,
        studentName, className,
        docUrl: result.docUrl, docId: result.docId,
        paintUrl: result.paintUrl, attachments: safeAttachments,
        submittedAt: new Date().toISOString(),
        source: buildSubmissionSourceFromReq(req)
      });
    } catch (_) {}
    try {
      if (lp) appendLessonActivityRecord(lp, { kind: 'submit', type: 'combined', slideNumber, studentName, className });
    } catch (_) {}

    scheduleAutosave();
    res.json({ success: true, ...result });
  } catch (error) {
    console.error('❌ Lỗi submit-combined:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 🎨 Submit paint (PNG dataUrl) từ học sinh
app.post('/api/submit-paint', (req, res) => {
  try {
    const studentName = String(req.body?.studentName || '').trim();
    const className = String(req.body?.className || '').trim();
    const slideNumber = Number(req.body?.slideNumber);
    const dataUrl = String(req.body?.dataUrl || '');

    if (!studentName || !Number.isFinite(slideNumber) || slideNumber <= 0) {
      return res.status(400).json({ success: false, message: 'Thiếu studentName hoặc slideNumber' });
    }
    if (!/^data:image\/png;base64,/.test(dataUrl)) {
      return res.status(400).json({ success: false, message: 'Dữ liệu ảnh không hợp lệ (PNG base64)' });
    }

    const base64 = dataUrl.split(',')[1] || '';
    const buf = Buffer.from(base64, 'base64');
    if (!buf || !buf.length) {
      return res.status(400).json({ success: false, message: 'Ảnh trống' });
    }

    const sanitizedName = studentName.replace(/[^a-zA-Z0-9_\-]/g, '_') || 'Unknown';
    const newFilename = `Slide${slideNumber}_${sanitizedName}_paint.png`;

    const lp = currentLesson?.path ? String(currentLesson.path) : '';
    let targetDir = submissionsDir;
    if (lp) {
      const info = getLessonIdDirForLessonPath(lp);
      if (info) {
        targetDir = path.join(info.idDir, 'submissions');
        ensureDir(targetDir);
      }
    }

    const newPath = path.join(targetDir, newFilename);
    fs.writeFileSync(newPath, buf);

    // Append audit trail
    try {
      if (lp) {
        const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
        appendSubmissionAuditRecord(lp, {
          kind: 'paint',
          lessonPath: lp,
          slideNumber,
          studentName,
          className,
          filename: newFilename,
          mimeType: 'image/png',
          size: buf.length,
          filePath: `/${rel}`,
          submittedAt: new Date().toISOString(),
          source: buildSubmissionSourceFromReq(req)
        });
      }
    } catch (_) { /* ignore */ }

    // Lưu thông tin vào studentAnswers
    if (!studentAnswers[studentName]) studentAnswers[studentName] = {};
    studentAnswers[studentName][slideNumber] = {
      answer: newFilename,
      isCorrect: true,
      timestamp: new Date().toISOString(),
      type: 'paint',
      filePath: (() => {
        const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
        return `/${rel}`;
      })(),
      source: buildSubmissionSourceFromReq(req)
    };

    // Nếu là nhóm, lưu cho tất cả thành viên
    const student = students.find(s => s.name === studentName);
    if (student && student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
      student.groupMembers.forEach(memberInfo => {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        if (!memberName) return;
        if (!studentAnswers[memberName]) studentAnswers[memberName] = {};
        studentAnswers[memberName][slideNumber] = {
          answer: newFilename,
          isCorrect: true,
          timestamp: new Date().toISOString(),
          type: 'paint',
          filePath: (() => {
            const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
            return `/${rel}`;
          })(),
          fromGroup: studentName,
          source: buildSubmissionSourceFromReq(req)
        };
      });
    }

    io.emit('studentSubmitted', {
      studentName,
      className,
      slideNumber,
      filename: newFilename,
      paint: true,
      filePath: (() => { try { return '/' + path.relative(__dirname, newPath).split(path.sep).join('/'); } catch(_){return '';} })(),
      timestamp: new Date().toISOString()
    });

    scheduleAutosave();
    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) appendLessonActivityRecord(lp, { kind: 'submit', type: 'paint', slideNumber, studentName, className, filename: newFilename });
    } catch (_) {}

    res.json({
      success: true,
      message: 'Nộp bài v? thành công',
      filename: newFilename,
      filePath: (() => {
        const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
        return `/${rel}`;
      })()
    });
  } catch (error) {
    console.error('❌ Lỗi submit paint:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 🧠 Submit mindmap (PNG dataUrl) từ học sinh
app.post('/api/submit-mindmap', (req, res) => {
  try {
    const studentName = String(req.body?.studentName || '').trim();
    const className = String(req.body?.className || '').trim();
    const slideNumber = Number(req.body?.slideNumber);
    const dataUrl = String(req.body?.dataUrl || '');

    if (!studentName || !Number.isFinite(slideNumber) || slideNumber < 0) {
      return res.status(400).json({ success: false, message: 'Thiếu studentName hoặc slideNumber' });
    }
    if (!/^data:image\/png;base64,/.test(dataUrl)) {
      return res.status(400).json({ success: false, message: 'Dữ liệu ảnh không hợp lệ (PNG base64)' });
    }

    const base64 = dataUrl.split(',')[1] || '';
    const buf = Buffer.from(base64, 'base64');
    if (!buf || !buf.length) {
      return res.status(400).json({ success: false, message: 'Ảnh trống' });
    }

    const sanitizedName = studentName.replace(/[^a-zA-Z0-9_\-]/g, '_') || 'Unknown';
    const newFilename = `Slide${slideNumber}_${sanitizedName}_mindmap.png`;

    const lp = currentLesson?.path ? String(currentLesson.path) : '';
    let targetDir = submissionsDir;
    if (lp) {
      const info = getLessonIdDirForLessonPath(lp);
      if (info) {
        targetDir = path.join(info.idDir, 'submissions');
        ensureDir(targetDir);
      }
    }

    const newPath = path.join(targetDir, newFilename);
    fs.writeFileSync(newPath, buf);

    // Append audit trail
    try {
      if (lp) {
        const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
        appendSubmissionAuditRecord(lp, {
          kind: 'mindmap',
          lessonPath: lp,
          slideNumber,
          studentName,
          className,
          filename: newFilename,
          mimeType: 'image/png',
          size: buf.length,
          filePath: `/${rel}`,
          submittedAt: new Date().toISOString(),
          source: buildSubmissionSourceFromReq(req)
        });
      }
    } catch (_) { /* ignore */ }

    // Lưu thông tin vào studentAnswers
    if (!studentAnswers[studentName]) studentAnswers[studentName] = {};
    studentAnswers[studentName][slideNumber] = {
      answer: newFilename,
      isCorrect: true,
      timestamp: new Date().toISOString(),
      type: 'mindmap',
      filePath: (() => {
        const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
        return `/${rel}`;
      })(),
      source: buildSubmissionSourceFromReq(req)
    };

    // Nếu là nhóm, lưu cho tất cả thành viên
    const student = students.find(s => s.name === studentName);
    if (student && student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
      student.groupMembers.forEach(memberInfo => {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        if (!memberName) return;
        if (!studentAnswers[memberName]) studentAnswers[memberName] = {};
        studentAnswers[memberName][slideNumber] = {
          answer: newFilename,
          isCorrect: true,
          timestamp: new Date().toISOString(),
          type: 'mindmap',
          filePath: (() => {
            const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
            return `/${rel}`;
          })(),
          fromGroup: studentName,
          source: buildSubmissionSourceFromReq(req)
        };
      });
    }

    io.emit('studentSubmitted', {
      studentName,
      className,
      slideNumber,
      filename: newFilename,
      mindmap: true,
      filePath: (() => { try { return '/' + path.relative(__dirname, newPath).split(path.sep).join('/'); } catch(_){return '';} })(),
      timestamp: new Date().toISOString()
    });

    scheduleAutosave();
    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) appendLessonActivityRecord(lp, { kind: 'submit', type: 'mindmap', slideNumber, studentName, className, filename: newFilename });
    } catch (_) {}

    res.json({
      success: true,
      message: 'Nộp biểu đồ tư duy thành công',
      filename: newFilename,
      filePath: (() => {
        const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
        return `/${rel}`;
      })()
    });
  } catch (error) {
    console.error('❌ Lỗi submit mindmap:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// � Submit screen capture (screenshot/video) từ học sinh
app.post('/api/submit-screen-capture', screenCaptureUpload.single('file'), (req, res) => {
  try {
    const studentName = String(req.body?.studentName || '').trim();
    const className = String(req.body?.className || '').trim();
    const slideNumber = Number(req.body?.slideNumber);
    const captureType = String(req.body?.type || 'screenshot'); // 'screenshot' | 'video'

    if (!studentName || !Number.isFinite(slideNumber) || slideNumber <= 0) {
      return res.status(400).json({ success: false, message: 'Thiếu studentName hoặc slideNumber' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Không có file' });
    }

    const sanitizedName = studentName.replace(/[^a-zA-Z0-9_\-]/g, '_') || 'Unknown';
    const ext = captureType === 'video' ? '.webm' : '.png';
    const newFilename = `Slide${slideNumber}_${sanitizedName}_screencap_${Date.now()}${ext}`;

    const lp = currentLesson?.path ? String(currentLesson.path) : '';
    let targetDir = submissionsDir;
    if (lp) {
      const info = getLessonIdDirForLessonPath(lp);
      if (info) {
        targetDir = path.join(info.idDir, 'submissions');
        ensureDir(targetDir);
      }
    }

    const newPath = path.join(targetDir, newFilename);
    fs.writeFileSync(newPath, req.file.buffer);

    // Append audit trail
    try {
      if (lp) {
        const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
        appendSubmissionAuditRecord(lp, {
          kind: 'screencapture',
          captureType,
          lessonPath: lp,
          slideNumber,
          studentName,
          className,
          filename: newFilename,
          mimeType: captureType === 'video' ? 'video/webm' : 'image/png',
          size: req.file.buffer.length,
          filePath: `/${rel}`,
          submittedAt: new Date().toISOString(),
          source: buildSubmissionSourceFromReq(req)
        });
      }
    } catch (_) { /* ignore */ }

    // Lưu thông tin vào studentAnswers
    if (!studentAnswers[studentName]) studentAnswers[studentName] = {};
    studentAnswers[studentName][slideNumber] = {
      answer: newFilename,
      isCorrect: true,
      timestamp: new Date().toISOString(),
      type: 'screencapture',
      captureType,
      filePath: (() => {
        const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
        return `/${rel}`;
      })(),
      source: buildSubmissionSourceFromReq(req)
    };

    // Nếu là nhóm, lưu cho tất cả thành viên
    const student = students.find(s => s.name === studentName);
    if (student && student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
      student.groupMembers.forEach(memberInfo => {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        if (!memberName) return;
        if (!studentAnswers[memberName]) studentAnswers[memberName] = {};
        studentAnswers[memberName][slideNumber] = {
          answer: newFilename,
          isCorrect: true,
          timestamp: new Date().toISOString(),
          type: 'screencapture',
          captureType,
          filePath: (() => {
            const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
            return `/${rel}`;
          })(),
          fromGroup: studentName,
          source: buildSubmissionSourceFromReq(req)
        };
      });
    }

    io.emit('studentSubmitted', {
      studentName,
      className,
      slideNumber,
      filename: newFilename,
      screencapture: true,
      captureType,
      filePath: (() => { try { return '/' + path.relative(__dirname, newPath).split(path.sep).join('/'); } catch(_){return '';} })(),
      timestamp: new Date().toISOString()
    });

    scheduleAutosave();
    try {
      if (lp) appendLessonActivityRecord(lp, { kind: 'submit', type: 'screencapture', captureType, slideNumber, studentName, className, filename: newFilename });
    } catch (_) {}

    res.json({
      success: true,
      message: 'Nộp ảnh/video màn hình thành công',
      filename: newFilename,
      filePath: (() => {
        const rel = path.relative(__dirname, newPath).split(path.sep).join('/');
        return `/${rel}`;
      })()
    });
  } catch (error) {
    console.error('❌ Lỗi submit screen capture:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// �📋 Lấy danh sách file đã nộp cho một slide
app.get('/api/submissions/:slideNumber', (req, res) => {
  const slideNumber = req.params.slideNumber;
  const submissions = [];
  
  // Duyệt qua studentAnswers để tìm các submission cho slide này
  for (const [studentName, answers] of Object.entries(studentAnswers)) {
    const submissionType = answers[slideNumber]?.type;
    if (answers[slideNumber] && (submissionType === 'upload' || submissionType === 'upload_link' || submissionType === 'essay' || submissionType === 'paint' || submissionType === 'mindmap' || submissionType === 'camera' || submissionType === 'screencapture')) {
      // Bỏ qua nếu là thành viên nhóm (đã có fromGroup)
      if (answers[slideNumber].fromGroup) {
        continue;
      }
      
      // Tìm thông tin nhóm nếu có
      const student = students.find(s => s.name === studentName);
      let isGroup = !!(student && student.isGroup);
      let groupMembers = (isGroup && Array.isArray(student.groupMembers)) ? student.groupMembers : [];

      if (!isGroup && Array.isArray(rosterState?.groups) && rosterState.groups.length) {
        const g = rosterState.groups.find(x => String(x?.name || '').trim() === String(studentName || '').trim());
        if (g && Array.isArray(g.members)) {
          isGroup = true;
          groupMembers = g.members;
        }
      }
      
      // Thêm vào danh sách (có thể là cá nhân hoặc nhóm)
      submissions.push({
        studentName,
        filename: answers[slideNumber].answer,
        answer: answers[slideNumber].answer, // Cho cả upload (filename) và essay (text)
        filePath: answers[slideNumber].filePath,
        timestamp: answers[slideNumber].timestamp,
        submittedAt: answers[slideNumber].submittedAt || answers[slideNumber].source?.receivedAt || null,
        type: submissionType, // Thêm type để phân biệt upload vs essay
        graded: answers[slideNumber].graded || false,
        score: answers[slideNumber].score,
        comment: answers[slideNumber].comment,
        rating: answers[slideNumber].rating || 0,
        returned: answers[slideNumber].returned || false,
        returnedAt: answers[slideNumber].returnedAt || null,
        gradedAt: answers[slideNumber].gradedAt || null,
        isGroup,
        groupMembers
      });
    }
  }
  
  res.json({ success: true, submissions });
});

// 📝 Chấm điểm cho bài nộp
app.post('/api/grade-submission', async (req, res) => {
  try {
    const { studentName, slideNumber, score, comment } = req.body;
    
    if (!studentName || !slideNumber) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin học sinh hoặc slide' });
    }
    
    if (score === undefined || score === null || isNaN(score)) {
      return res.status(400).json({ success: false, message: 'Điểm không hợp lệ' });
    }
    
    // Kiểm tra có bài nộp không
    if (!studentAnswers[studentName] || !studentAnswers[studentName][slideNumber]) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài nộp' });
    }
    
    // Tìm học sinh/nhóm
    const student = students.find(s => s.name === studentName);
    const affectedNames = new Set([String(studentName || '').trim()]);
    const gradedAt = new Date().toISOString();
    
    // Cập nhật điểm và nhận xét
    studentAnswers[studentName][slideNumber].graded = true;
    studentAnswers[studentName][slideNumber].score = parseFloat(score);
    studentAnswers[studentName][slideNumber].comment = comment || '';
    studentAnswers[studentName][slideNumber].gradedAt = gradedAt;
    studentAnswers[studentName][slideNumber].isCorrect = true;
    
    // Nếu là nhóm, cập nhật cho tất cả thành viên
    if (student && student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
      student.groupMembers.forEach(memberInfo => {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        if (memberName) affectedNames.add(memberName);
        
        if (studentAnswers[memberName] && studentAnswers[memberName][slideNumber]) {
          studentAnswers[memberName][slideNumber].graded = true;
          studentAnswers[memberName][slideNumber].score = parseFloat(score);
          studentAnswers[memberName][slideNumber].comment = comment || '';
          studentAnswers[memberName][slideNumber].gradedAt = gradedAt;
          studentAnswers[memberName][slideNumber].isCorrect = true;
        }
        
        console.log(`   ↳ Chấm cho thành viên: ${memberName} - ${score} điểm`);
      });
    }
    
    console.log(`📝 Teacher chấm bài: ${studentName} - Slide ${slideNumber} - ${score} điểm`);

    affectedNames.forEach((name) => emitStudentStatsUpdateByName(name));

    scheduleAutosave();
    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) appendLessonActivityRecord(lp, { kind: 'grade', slideNumber, studentName, score: Number(score) || 0 });
    } catch (_) {}

    const gradedEntry = studentAnswers[studentName]?.[slideNumber] || null;
    const aggregate = computeStudentAggregateFromAnswers(studentName);
    const googleFormResult = await submitUnifiedGoogleFormRecord({
      studentName,
      studentClass: String(student?.class || student?.className || '').trim(),
      lessonPath: currentLesson?.path,
      lessonTitle: currentLesson?.title,
      slideNumber,
      questionType: gradedEntry?.type || 'manual_score',
      scoreText: String(score),
      correct: aggregate.correct,
      wrong: aggregate.wrong,
      essayAnswer: gradedEntry?.type === 'essay' ? String(gradedEntry.answer || '') : '',
      studentFile: gradedEntry?.filePath || ''
    }, req);
    if (!googleFormResult.success && !googleFormResult.skipped) {
      console.warn('⚠️ Không lưu được điểm chấm bài lên Google Form:', googleFormResult.error || googleFormResult.message || 'Unknown error');
    }
    
    // Broadcast kết quả cho học sinh
    if (student && student.id) {
      const entry = studentAnswers[studentName]?.[slideNumber];
      io.to(student.id).emit('gradingResult', {
        studentName,
        slideNumber,
        score: parseFloat(score),
        comment: comment || '',
        filename: entry?.type === 'upload' ? entry?.answer : undefined,
        filePath: entry?.filePath,
        type: entry?.type,
        timestamp: gradedAt
      });
      io.to(student.id).emit('scoreTotalUpdate', { score: Number(student.score) || 0 });
    }
    
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi chấm bài:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ↺ Xóa bài nộp để học sinh nộp lại (upload/essay)
app.post('/api/delete-submission', (req, res) => {
  try {
    const { studentName, slideNumber } = req.body;

    if (!studentName || slideNumber === undefined || slideNumber === null) {
      return res.status(400).json({ success: false, message: 'Thiếu studentName hoặc slideNumber' });
    }

    const requestedStudentName = String(studentName);
    const requestedSlideKey = String(slideNumber);

    // Tìm đúng key học sinh (tolerant với thừa khoảng trắng)
    const studentKey = Object.prototype.hasOwnProperty.call(studentAnswers, requestedStudentName)
      ? requestedStudentName
      : Object.keys(studentAnswers).find(k => String(k).trim() === requestedStudentName.trim());

    if (!studentKey || !studentAnswers[studentKey]) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài nộp để xóa' });
    }

    // Tìm đúng key slide (tolerant với thừa khoảng trắng / khác kiểu string-number)
    const answersForStudent = studentAnswers[studentKey];
    let slideKey = Object.prototype.hasOwnProperty.call(answersForStudent, requestedSlideKey)
      ? requestedSlideKey
      : Object.keys(answersForStudent).find(k => String(k).trim() === requestedSlideKey.trim());

    const entry = slideKey ? answersForStudent[slideKey] : undefined;
    if (!entry || (entry.type !== 'upload' && entry.type !== 'upload_link' && entry.type !== 'essay')) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài nộp để xóa' });
    }

    // Xóa file vật lý nếu là upload (file)
    if (entry.type === 'upload' && entry.answer) {
      const fileDiskPath = path.join(submissionsDir, entry.answer);
      try {
        if (fs.existsSync(fileDiskPath)) fs.unlinkSync(fileDiskPath);
      } catch (e) {
        console.warn('⚠️ Không thể xóa file submissions:', e.message);
      }
    }

    // Tìm học sinh/nhóm
    const student = students.find(s => s.name === studentKey);
    const affectedNames = new Set([String(studentKey || '').trim()]);

    // Nếu là nhóm: xóa entry của thành viên
    if (student && student.isGroup && Array.isArray(student.groupMembers)) {
      student.groupMembers.forEach(memberInfo => {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        if (memberName) affectedNames.add(memberName);
        if (studentAnswers[memberName] && studentAnswers[memberName][slideKey]) {
          delete studentAnswers[memberName][slideKey];
          if (Object.keys(studentAnswers[memberName]).length === 0) {
            delete studentAnswers[memberName];
          }
        }
      });
    }

    // Xóa entry chính
    delete studentAnswers[studentKey][slideKey];
    if (studentAnswers[studentKey] && Object.keys(studentAnswers[studentKey]).length === 0) {
      delete studentAnswers[studentKey];
    }

    // Thông báo học sinh mở lại để nộp lại
    if (student && student.id) {
      io.to(student.id).emit('submissionReset', {
        studentName: studentKey,
        slideNumber: parseInt(slideKey, 10),
        type: entry.type,
        scoreDelta: 0
      });
      io.to(student.id).emit('scoreTotalUpdate', { score: Number(student.score) || 0 });
    }

    affectedNames.forEach((name) => emitStudentStatsUpdateByName(name));

    // Cập nhật teacher
    if (teacherSocket) {
      io.to(teacherSocket).emit('studentList', students);
    }

    scheduleAutosave();

    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi delete-submission:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ⭐ Rating cho bài nộp
app.post('/api/rate-submission', (req, res) => {
  try {
    const { studentName, slideNumber, rating } = req.body;
    
    if (!studentName || !slideNumber) {
      return res.status(400).json({ success: false, message: 'Thiếu thông tin học sinh hoặc slide' });
    }
    
    if (rating === undefined || rating < 0 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating phải từ 0-5 sao' });
    }
    
    // Kiểm tra có bài nộp không
    if (!studentAnswers[studentName] || !studentAnswers[studentName][slideNumber]) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy bài nộp' });
    }
    
    // Tìm học sinh/nhóm
    const student = students.find(s => s.name === studentName);
    
    // Lưu rating
    studentAnswers[studentName][slideNumber].rating = parseInt(rating);
    
    // Nếu là nhóm, cập nhật rating cho tất cả thành viên
    if (student && student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
      student.groupMembers.forEach(memberInfo => {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        
        if (studentAnswers[memberName] && studentAnswers[memberName][slideNumber]) {
          studentAnswers[memberName][slideNumber].rating = parseInt(rating);
        }
      });
    }

    scheduleAutosave();
    
    console.log(`⭐ Teacher đánh giá: ${studentName} - Slide ${slideNumber} - ${rating} sao`);
    
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi rating:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
});

// ===== PEER GRADING (chấm điểm bài làm của bạn/nhóm) =====
function getPeerGradesStoreForCurrentLesson() {
  const lp = currentLesson?.path ? String(currentLesson.path) : '';
  if (!lp) return null;
  const lessonFullPath = getLessonFullPathFromAnyPath(lp);
  if (!lessonFullPath || !fs.existsSync(lessonFullPath)) return null;
  const filePath = getPeerGradesFileForLessonFullPath(lessonFullPath);
  const store = safeReadJsonFile(filePath, { grades: [], overrides: [], shows: [] });
  if (!store || typeof store !== 'object') return null;
  if (!Array.isArray(store.grades)) store.grades = [];
  if (!Array.isArray(store.overrides)) store.overrides = [];
  if (!Array.isArray(store.shows)) store.shows = [];
  return { lp, lessonFullPath, filePath, store };
}

function peerKey(peerSlideNumber, targetSlideNumber, targetStudentName) {
  return `${Number(peerSlideNumber)}::${Number(targetSlideNumber)}::${String(targetStudentName || '').trim()}`;
}

function computePeerStatsForTarget(store, peerSlideNumber, targetSlideNumber, criteriaCount) {
  const ps = Number(peerSlideNumber);
  const ts = Number(targetSlideNumber);
  const grades = Array.isArray(store?.grades) ? store.grades : [];
  const overrides = Array.isArray(store?.overrides) ? store.overrides : [];

  const cCount = Number(criteriaCount);
  const useCriteria = Number.isFinite(cCount) && cCount > 0;

  // { [studentName]: { sum, count, criteriaSum[], criteriaCount[] } }
  const map = new Map();
  for (const g of grades) {
    if (!g || typeof g !== 'object') continue;
    if (Number(g.peerSlideNumber) !== ps) continue;
    if (Number(g.targetSlideNumber) !== ts) continue;
    const targetName = String(g.targetStudentName || '').trim();
    if (!targetName) continue;

    const cur = map.get(targetName) || {
      studentName: targetName,
      sum: 0,
      count: 0,
      criteriaSum: useCriteria ? Array.from({ length: cCount }, () => 0) : null,
      criteriaCount: useCriteria ? Array.from({ length: cCount }, () => 0) : null,
    };

    if (useCriteria) {
      const arr = Array.isArray(g.criteriaScores) ? g.criteriaScores : null;
      if (!arr) continue;

      let any = false;
      for (let i = 0; i < cCount; i++) {
        const v = Number(arr[i]);
        if (!Number.isFinite(v)) continue;
        cur.criteriaSum[i] += v;
        cur.criteriaCount[i] += 1;
        any = true;
      }
      if (any) cur.count += 1;
    } else {
      const score = Number(g.score);
      if (!Number.isFinite(score)) continue;
      cur.sum += score;
      cur.count += 1;
    }

    map.set(targetName, cur);
  }

  const overrideMap = new Map();
  for (const o of overrides) {
    if (!o || typeof o !== 'object') continue;
    if (Number(o.peerSlideNumber) !== ps) continue;
    if (Number(o.targetSlideNumber) !== ts) continue;
    const targetName = String(o.targetStudentName || '').trim();
    if (!targetName) continue;
    const v = o.overrideScore;
    if (v === null || v === undefined || v === '') {
      overrideMap.set(targetName, null);
      continue;
    }
    const score = Number(v);
    if (!Number.isFinite(score)) continue;
    overrideMap.set(targetName, score);
  }

  const items = Array.from(map.values()).map((x) => {
    let avg = 0;
    let criterionAvgs = null;
    let criterionCounts = null;

    if (useCriteria) {
      criterionAvgs = Array.from({ length: cCount }, (_, i) => {
        const cnt = Number(x.criteriaCount?.[i] || 0);
        const s = Number(x.criteriaSum?.[i] || 0);
        return cnt > 0 ? (s / cnt) : 0;
      });
      criterionCounts = Array.from({ length: cCount }, (_, i) => Number(x.criteriaCount?.[i] || 0));

      // Total = average across criteria that have at least 1 grade
      const used = criterionAvgs.filter((_, i) => (criterionCounts[i] || 0) > 0);
      avg = used.length ? (used.reduce((a, b) => a + b, 0) / used.length) : 0;
    } else {
      avg = x.count > 0 ? (x.sum / x.count) : 0;
    }

    const overrideScore = overrideMap.has(x.studentName) ? overrideMap.get(x.studentName) : null;
    return {
      studentName: x.studentName,
      avgScore: avg,
      count: x.count,
      overrideScore,
      criterionAvgs,
      criterionCounts
    };
  });

  // Include overrides for students with no grades yet
  for (const [name, ov] of overrideMap.entries()) {
    if (items.some((it) => it.studentName === name)) continue;
    items.push({ studentName: name, avgScore: 0, count: 0, overrideScore: ov });
  }

  return items;
}

// Student: get submissions + my grades (for locking)
app.get('/api/peergrade/state', async (req, res) => {
  try {
    const targetSlideNumber = Number(req.query?.targetSlideNumber);
    const peerSlideNumber = Number(req.query?.peerSlideNumber);
    const graderName = String(req.query?.graderName || '').trim();
    const criteriaCount = Number(req.query?.criteriaCount);

    if (!Number.isFinite(targetSlideNumber) || !Number.isFinite(peerSlideNumber)) {
      return res.json({ success: false, message: 'Thiếu slideNumber' });
    }
    if (!graderName) {
      return res.json({ success: false, message: 'Thiếu graderName' });
    }

    // Build submission list from studentAnswers.
    // Important: support group submissions.
    // Some lessons store a group submission under the group name, and also copy it to members with `fromGroup`.
    // If we simply skip `fromGroup`, we may end up with an empty list in edge cases.
    // So we collapse member copies into a single row for the group name (dedupe by display name).
    const submissionsResp = (() => {
      const slideKey = String(targetSlideNumber);
      const byName = new Map();

      const upsert = (displayName, ans, submissionType) => {
        if (!displayName) return;
        const cur = byName.get(displayName);
        const next = {
          studentName: displayName,
          filename: ans?.answer,
          answer: ans?.answer,
          filePath: ans?.filePath,
          timestamp: ans?.timestamp,
          type: submissionType
        };

        if (!cur) {
          byName.set(displayName, next);
          return;
        }

        // Keep the latest timestamp if both exist
        const tCur = Date.parse(cur.timestamp || '') || 0;
        const tNext = Date.parse(next.timestamp || '') || 0;
        if (tNext >= tCur) byName.set(displayName, next);
      };

      for (const [studentName, answers] of Object.entries(studentAnswers)) {
        const ans = answers?.[slideKey];
        const submissionType = ans?.type;
        if (!ans || (submissionType !== 'upload' && submissionType !== 'essay' && submissionType !== 'paint' && submissionType !== 'mindmap')) continue;

        const groupName = String(ans.fromGroup || '').trim();
        const displayName = groupName || String(studentName || '').trim();
        upsert(displayName, ans, submissionType);
      }

      return { success: true, submissions: Array.from(byName.values()) };
    })();

    // Determine the student's own "display name" on the target slide.
    // If the student submitted as a group, lock that group's row too.
    const myDisplayNameForTarget = (() => {
      try {
        const slideKey = String(targetSlideNumber);
        const ans = studentAnswers?.[graderName]?.[slideKey];
        const groupName = String(ans?.fromGroup || '').trim();
        return groupName || graderName;
      } catch {
        return graderName;
      }
    })();

    const storeInfo = getPeerGradesStoreForCurrentLesson();
    const store = storeInfo ? storeInfo.store : { grades: [], overrides: [] };

    const showInfo = (() => {
      const shows = Array.isArray(store?.shows) ? store.shows : [];
      const hit = shows.find((s) => s && Number(s.peerSlideNumber) === peerSlideNumber && Number(s.targetSlideNumber) === targetSlideNumber);
      return {
        showResults: !!hit?.showResults,
        inputMode: hit?.inputMode ? String(hit.inputMode) : null
      };
    })();

    const myGradesByTarget = {};
    const grades = Array.isArray(store.grades) ? store.grades : [];
    for (const g of grades) {
      if (!g || typeof g !== 'object') continue;
      if (Number(g.peerSlideNumber) !== peerSlideNumber) continue;
      if (Number(g.targetSlideNumber) !== targetSlideNumber) continue;
      if (String(g.graderName || '').trim() !== graderName) continue;
      const targetName = String(g.targetStudentName || '').trim();
      if (!targetName) continue;
      myGradesByTarget[targetName] = {
        score: g.score,
        comment: g.comment || '',
        criteriaScores: Array.isArray(g.criteriaScores) ? g.criteriaScores : null
      };
    }

    const items = computePeerStatsForTarget(store, peerSlideNumber, targetSlideNumber, criteriaCount);

    res.json({
      success: true,
      submissionsResp,
      myGradesByTarget,
      myDisplayNameForTarget,
      showResults: showInfo.showResults,
      inputMode: showInfo.inputMode,
      items
    });
  } catch (error) {
    console.error('❌ Lỗi peergrade/state:', error);
    res.json({ success: false, message: error.message });
  }
});

// Teacher: get submissions + stats + overrides
app.get('/api/peergrade/teacher-state', (req, res) => {
  try {
    const targetSlideNumber = Number(req.query?.targetSlideNumber);
    const peerSlideNumber = Number(req.query?.peerSlideNumber);
    const criteriaCount = Number(req.query?.criteriaCount);
    if (!Number.isFinite(targetSlideNumber) || !Number.isFinite(peerSlideNumber)) {
      return res.json({ success: false, message: 'Thiếu slideNumber' });
    }

    const submissionsResp = (() => {
      const slideKey = String(targetSlideNumber);
      const byName = new Map();

      const upsert = (displayName, ans, submissionType) => {
        if (!displayName) return;
        const cur = byName.get(displayName);
        const next = {
          studentName: displayName,
          filename: ans?.answer,
          answer: ans?.answer,
          filePath: ans?.filePath,
          timestamp: ans?.timestamp,
          type: submissionType
        };

        if (!cur) {
          byName.set(displayName, next);
          return;
        }

        const tCur = Date.parse(cur.timestamp || '') || 0;
        const tNext = Date.parse(next.timestamp || '') || 0;
        if (tNext >= tCur) byName.set(displayName, next);
      };

      for (const [studentName, answers] of Object.entries(studentAnswers)) {
        const ans = answers?.[slideKey];
        const submissionType = ans?.type;
        if (!ans || (submissionType !== 'upload' && submissionType !== 'essay' && submissionType !== 'paint')) continue;

        const groupName = String(ans.fromGroup || '').trim();
        const displayName = groupName || String(studentName || '').trim();
        upsert(displayName, ans, submissionType);
      }

      return { success: true, submissions: Array.from(byName.values()) };
    })();

    const storeInfo = getPeerGradesStoreForCurrentLesson();
    const store = storeInfo ? storeInfo.store : { grades: [], overrides: [] };
    const items = computePeerStatsForTarget(store, peerSlideNumber, targetSlideNumber, criteriaCount);

    const showInfo = (() => {
      const shows = Array.isArray(store?.shows) ? store.shows : [];
      const hit = shows.find((s) => s && Number(s.peerSlideNumber) === peerSlideNumber && Number(s.targetSlideNumber) === targetSlideNumber);
      return {
        showResults: !!hit?.showResults,
        inputMode: hit?.inputMode ? String(hit.inputMode) : null
      };
    })();

    res.json({ success: true, submissionsResp, items, showResults: showInfo.showResults, inputMode: showInfo.inputMode });
  } catch (error) {
    console.error('❌ Lỗi peergrade/teacher-state:', error);
    res.json({ success: false, message: error.message });
  }
});

// Student: submit (upsert) a peer grade
app.post('/api/peergrade/grade', (req, res) => {
  try {
    const targetStudentName = String(req.body?.targetStudentName || '').trim();
    const targetSlideNumber = Number(req.body?.targetSlideNumber);
    const peerSlideNumber = Number(req.body?.peerSlideNumber);
    const graderName = String(req.body?.graderName || '').trim();
    const comment = String(req.body?.comment || '').trim();

    const criteriaScoresRaw = req.body?.criteriaScores;
    const hasCriteriaScores = Array.isArray(criteriaScoresRaw);
    const criteriaScores = hasCriteriaScores
      ? criteriaScoresRaw.map((x) => {
        const v = Number(x);
        return Number.isFinite(v) ? v : null;
      })
      : null;

    const score = (() => {
      if (hasCriteriaScores) {
        const vals = (criteriaScores || []).filter((v) => Number.isFinite(v));
        if (!vals.length) return NaN;
        // Total = average of criteria scores (0..10)
        return vals.reduce((a, b) => a + b, 0) / vals.length;
      }
      return Number(req.body?.score);
    })();

    if (!targetStudentName || !graderName) {
      return res.status(400).json({ success: false, message: 'Thiếu tên' });
    }
    if (!Number.isFinite(targetSlideNumber) || !Number.isFinite(peerSlideNumber)) {
      return res.status(400).json({ success: false, message: 'Thiếu slideNumber' });
    }
    if (!Number.isFinite(score)) {
      return res.status(400).json({ success: false, message: 'Điểm không hợp lệ' });
    }

    if (hasCriteriaScores) {
      for (const v of criteriaScores) {
        if (v === null) continue;
        if (!Number.isFinite(v) || v < 0 || v > 10) {
          return res.status(400).json({ success: false, message: 'criteriaScores không hợp lệ (0-10)' });
        }
      }
    }

    // Prevent self grading (also handle group submissions)
    const myDisplayNameForTarget = (() => {
      try {
        const slideKey = String(targetSlideNumber);
        const ans = studentAnswers?.[graderName]?.[slideKey];
        const groupName = String(ans?.fromGroup || '').trim();
        return groupName || graderName;
      } catch {
        return graderName;
      }
    })();

    if (String(targetStudentName).trim() === String(myDisplayNameForTarget).trim()) {
      return res.status(400).json({ success: false, message: 'Không thể chấm bài của chính mình' });
    }

    const storeInfo = getPeerGradesStoreForCurrentLesson();
    if (!storeInfo) {
      return res.status(400).json({ success: false, message: 'Chưa có bài giảng đang giảng' });
    }

    const store = storeInfo.store;
    const now = new Date().toISOString();
    const grades = Array.isArray(store.grades) ? store.grades : [];

    // Upsert per (peerSlideNumber, targetSlideNumber, targetStudentName, graderName)
    const idx = grades.findIndex((g) =>
      g &&
      Number(g.peerSlideNumber) === peerSlideNumber &&
      Number(g.targetSlideNumber) === targetSlideNumber &&
      String(g.targetStudentName || '').trim() === targetStudentName &&
      String(g.graderName || '').trim() === graderName
    );

    const entry = {
      peerSlideNumber,
      targetSlideNumber,
      targetStudentName,
      graderName,
      score,
      comment,
      criteriaScores: hasCriteriaScores ? criteriaScores : undefined,
      updatedAt: now
    };

    if (idx >= 0) {
      grades[idx] = Object.assign({}, grades[idx], entry);
    } else {
      entry.createdAt = now;
      grades.push(entry);
    }

    store.grades = grades;
    writePeerGradesStores(storeInfo, store, targetSlideNumber);

    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi peergrade/grade:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Teacher: override average score per target
app.post('/api/peergrade/override', (req, res) => {
  try {
    const targetStudentName = String(req.body?.targetStudentName || '').trim();
    const targetSlideNumber = Number(req.body?.targetSlideNumber);
    const peerSlideNumber = Number(req.body?.peerSlideNumber);
    const overrideScore = (req.body?.overrideScore === null || req.body?.overrideScore === undefined || req.body?.overrideScore === '')
      ? null
      : Number(req.body?.overrideScore);

    if (!targetStudentName) return res.status(400).json({ success: false, message: 'Thiếu targetStudentName' });
    if (!Number.isFinite(targetSlideNumber) || !Number.isFinite(peerSlideNumber)) {
      return res.status(400).json({ success: false, message: 'Thiếu slideNumber' });
    }
    if (overrideScore !== null && !Number.isFinite(overrideScore)) {
      return res.status(400).json({ success: false, message: 'overrideScore không hợp lệ' });
    }

    const storeInfo = getPeerGradesStoreForCurrentLesson();
    if (!storeInfo) {
      return res.status(400).json({ success: false, message: 'Chưa có bài giảng đang giảng' });
    }

    const store = storeInfo.store;
    const now = new Date().toISOString();
    const overrides = Array.isArray(store.overrides) ? store.overrides : [];

    const idx = overrides.findIndex((o) =>
      o &&
      Number(o.peerSlideNumber) === peerSlideNumber &&
      Number(o.targetSlideNumber) === targetSlideNumber &&
      String(o.targetStudentName || '').trim() === targetStudentName
    );

    const entry = {
      peerSlideNumber,
      targetSlideNumber,
      targetStudentName,
      overrideScore,
      updatedAt: now
    };

    if (idx >= 0) {
      overrides[idx] = Object.assign({}, overrides[idx], entry);
    } else {
      entry.createdAt = now;
      overrides.push(entry);
    }

    store.overrides = overrides;
    writePeerGradesStores(storeInfo, store, targetSlideNumber);

    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi peergrade/override:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Teacher: apply peer averages into the target submission slide, only if not already graded by teacher
app.post('/api/peergrade/apply', (req, res) => {
  try {
    const targetSlideNumber = Number(req.body?.targetSlideNumber);
    const peerSlideNumber = Number(req.body?.peerSlideNumber);
    const criteriaCount = Number(req.body?.criteriaCount);
    if (!Number.isFinite(targetSlideNumber) || !Number.isFinite(peerSlideNumber)) {
      return res.status(400).json({ success: false, message: 'Thiếu slideNumber' });
    }

    const storeInfo = getPeerGradesStoreForCurrentLesson();
    if (!storeInfo) {
      return res.status(400).json({ success: false, message: 'Chưa có bài giảng đang giảng' });
    }

    const store = storeInfo.store;

    // Mark "show results" for this peergrade slide
    const shows = Array.isArray(store.shows) ? store.shows : [];
    const nowIso = new Date().toISOString();
    const sIdx = shows.findIndex((s) =>
      s &&
      Number(s.peerSlideNumber) === peerSlideNumber &&
      Number(s.targetSlideNumber) === targetSlideNumber
    );
    const showEntry = {
      peerSlideNumber,
      targetSlideNumber,
      showResults: true,
      updatedAt: nowIso
    };
    if (sIdx >= 0) shows[sIdx] = Object.assign({}, shows[sIdx], showEntry);
    else shows.push(Object.assign({ createdAt: nowIso }, showEntry));
    store.shows = shows;

    // Persist showResults flag
    writePeerGradesStores(storeInfo, store, targetSlideNumber);

    const items = computePeerStatsForTarget(store, peerSlideNumber, targetSlideNumber, criteriaCount);
    const effScore = (it) => {
      if (!it) return 0;
      if (it.overrideScore != null && it.overrideScore !== '' && Number.isFinite(Number(it.overrideScore))) return Number(it.overrideScore);
      return Number(it.avgScore) || 0;
    };

    let appliedCount = 0;
    const awarded = [];
    for (const it of items) {
      const name = String(it.studentName || '').trim();
      if (!name) continue;
      const slideKey = String(targetSlideNumber);
      const entry = studentAnswers?.[name]?.[slideKey];
      if (!entry) continue;

      // Skip if teacher already graded
      if (entry.graded) continue;

      const score = effScore(it);
      entry.graded = true;
      entry.score = score;
      entry.comment = entry.comment || '';
      entry.peerGraded = true;
      entry.peerGradedAt = new Date().toISOString();

      // Update global student score like teacher grading does
      const student = students.find(s => s.name === name);
      if (student) {
        student.score = (student.score || 0) + score;
        student.correct = (student.correct || 0) + 1;

        // Notify the student (popup) if online
        if (student.id) {
          try {
            io.to(student.id).emit('peergradeAwarded', {
              studentName: name,
              slideNumber: targetSlideNumber,
              score: score,
              scoreDelta: score,
              scoreTotal: student.score,
              kind: 'peergrade'
            });
          } catch (_) { /* ignore */ }
        }
      }

      awarded.push({ studentName: name, score });

      appliedCount += 1;
    }

    scheduleAutosave();
    if (teacherSocket) {
      io.to(teacherSocket).emit('studentList', students);
    }

    // Notify all students to refresh peergrade slide UI (show ranking/pie)
    try {
      io.emit('peergradeShowResults', { peerSlideNumber, targetSlideNumber });
    } catch (_) { /* ignore */ }

    res.json({ success: true, appliedCount, awarded });
  } catch (error) {
    console.error('❌ Lỗi peergrade/apply:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Teacher: set input mode for a peergrade/rubric slide (affects student UI)
app.post('/api/peergrade/input-mode', (req, res) => {
  try {
    const targetSlideNumber = Number(req.body?.targetSlideNumber);
    const peerSlideNumber = Number(req.body?.peerSlideNumber);
    const inputMode = String(req.body?.inputMode || '').trim();

    if (!Number.isFinite(targetSlideNumber) || !Number.isFinite(peerSlideNumber)) {
      return res.status(400).json({ success: false, message: 'Thiếu slideNumber' });
    }

    const allowed = new Set(['number', 'stars', 'slider', 'popup']);
    if (!allowed.has(inputMode)) {
      return res.status(400).json({ success: false, message: 'inputMode không hợp lệ' });
    }

    const storeInfo = getPeerGradesStoreForCurrentLesson();
    if (!storeInfo) {
      return res.status(400).json({ success: false, message: 'Chưa có bài giảng đang giảng' });
    }

    const store = storeInfo.store;
    const shows = Array.isArray(store.shows) ? store.shows : [];
    const nowIso = new Date().toISOString();
    const sIdx = shows.findIndex((s) =>
      s && Number(s.peerSlideNumber) === peerSlideNumber && Number(s.targetSlideNumber) === targetSlideNumber
    );

    const entry = { peerSlideNumber, targetSlideNumber, inputMode, updatedAt: nowIso };
    if (sIdx >= 0) shows[sIdx] = Object.assign({}, shows[sIdx], entry);
    else shows.push(Object.assign({ createdAt: nowIso, showResults: false }, entry));

    store.shows = shows;
    writePeerGradesStores(storeInfo, store, targetSlideNumber);

    try {
      io.emit('peergradeInputModeChanged', { peerSlideNumber, targetSlideNumber, inputMode });
    } catch (_) { /* ignore */ }

    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi peergrade/input-mode:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// =====================================================
// API: SUBMISSION ANSWER KEY (Đáp án mẫu cho bài nộp)
// =====================================================

// GET: Lấy đáp án mẫu cho kind + slideNumber
app.get('/api/submission-answer-key/:kind/:slideNumber', (req, res) => {
  try {
    const kind = String(req.params.kind || '').trim().toLowerCase();
    const slideNumber = Number(req.params.slideNumber);
    if (!kind || !Number.isFinite(slideNumber)) {
      return res.status(400).json({ success: false, message: 'Thiếu kind hoặc slideNumber' });
    }

    const lessonInfo = getCurrentLessonInfo();
    if (!lessonInfo || !lessonInfo.lessonFolder) {
      return res.status(400).json({ success: false, message: 'Chưa có bài giảng đang giảng' });
    }

    const answerKeyPath = path.join(lessonInfo.lessonFolder, '_answer_keys.json');
    let store = {};
    if (fs.existsSync(answerKeyPath)) {
      try { store = JSON.parse(fs.readFileSync(answerKeyPath, 'utf8')); } catch (_) { store = {}; }
    }

    const key = `${kind}_${slideNumber}`;
    const data = store[key] || { text: '', imageUrl: '' };
    res.json({ success: true, text: data.text || '', imageUrl: data.imageUrl || '' });
  } catch (error) {
    console.error('❌ Lỗi get answer-key:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST: Lưu đáp án mẫu
app.post('/api/submission-answer-key', (req, res) => {
  try {
    const kind = String(req.body?.kind || '').trim().toLowerCase();
    const slideNumber = Number(req.body?.slideNumber);
    const text = String(req.body?.text || '');
    const imageUrl = String(req.body?.imageUrl || '');

    if (!kind || !Number.isFinite(slideNumber)) {
      return res.status(400).json({ success: false, message: 'Thiếu kind hoặc slideNumber' });
    }

    const lessonInfo = getCurrentLessonInfo();
    if (!lessonInfo || !lessonInfo.lessonFolder) {
      return res.status(400).json({ success: false, message: 'Chưa có bài giảng đang giảng' });
    }

    const answerKeyPath = path.join(lessonInfo.lessonFolder, '_answer_keys.json');
    let store = {};
    if (fs.existsSync(answerKeyPath)) {
      try { store = JSON.parse(fs.readFileSync(answerKeyPath, 'utf8')); } catch (_) { store = {}; }
    }

    const key = `${kind}_${slideNumber}`;
    store[key] = { text, imageUrl, updatedAt: new Date().toISOString() };
    fs.writeFileSync(answerKeyPath, JSON.stringify(store, null, 2), 'utf8');

    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi save answer-key:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST: Upload ảnh đáp án mẫu
app.post('/api/submission-answer-key/upload-image', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Không có file' });
    }

    const kind = String(req.body?.kind || '').trim().toLowerCase();
    const slideNumber = Number(req.body?.slideNumber);

    if (!kind || !Number.isFinite(slideNumber)) {
      return res.status(400).json({ success: false, message: 'Thiếu kind hoặc slideNumber' });
    }

    const lessonInfo = getCurrentLessonInfo();
    if (!lessonInfo || !lessonInfo.lessonFolder) {
      return res.status(400).json({ success: false, message: 'Chưa có bài giảng đang giảng' });
    }

    // Lưu file vào thư mục bài giảng
    const ext = path.extname(req.file.originalname) || '.png';
    const filename = `_answer_${kind}_slide${slideNumber}${ext}`;
    const filePath = path.join(lessonInfo.lessonFolder, filename);
    fs.writeFileSync(filePath, req.file.buffer);

    // Tạo URL public
    const relativePath = path.relative(DATA_DIR, filePath).replace(/\\/g, '/');
    const imageUrl = `/data/${relativePath}`;

    // Cập nhật store
    const answerKeyPath = path.join(lessonInfo.lessonFolder, '_answer_keys.json');
    let store = {};
    if (fs.existsSync(answerKeyPath)) {
      try { store = JSON.parse(fs.readFileSync(answerKeyPath, 'utf8')); } catch (_) { store = {}; }
    }
    const key = `${kind}_${slideNumber}`;
    if (!store[key]) store[key] = { text: '' };
    store[key].imageUrl = imageUrl;
    store[key].updatedAt = new Date().toISOString();
    fs.writeFileSync(answerKeyPath, JSON.stringify(store, null, 2), 'utf8');

    res.json({ success: true, imageUrl });
  } catch (error) {
    console.error('❌ Lỗi upload answer-key image:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Gửi kết quả lên Google Form
app.post('/api/send-google-form', async (req, res) => {
  if (!GOOGLE_FORM_URL) {
    return res.json({ success: false, message: 'Google Form URL chưa được cấu hình' });
  }
  
  try {
    const { studentName, score, correct, wrong, timestamp } = req.body;
    const student = students.find((item) => item && item.name === studentName);
    const result = await submitUnifiedGoogleFormRecord({
      studentName,
      studentClass: String(student?.class || student?.className || '').trim(),
      lessonPath: currentLesson?.path,
      lessonTitle: currentLesson?.title,
      scoreText: score,
      correct,
      wrong,
      submittedDate: timestamp
    }, req);
    if (!result.success) {
      return res.json({ success: false, error: result.error || result.message || 'Không gửi được Google Form' });
    }
    console.log('📤 Đã gửi Google Form hợp nhất:', studentName);
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi gửi Google Form:', error.message);
    res.json({ success: false, error: error.message });
  }
});

// Gửi kết quả lên Telegram
app.post('/api/send-telegram', async (req, res) => {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    return res.json({ success: false, message: 'Telegram chưa được cấu hình' });
  }
  
  try {
    const { message } = req.body;
    const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
    await axios.post(url, {
      chat_id: TELEGRAM_CHAT_ID,
      text: message,
      parse_mode: 'HTML'
    });
    console.log('📤 Đã gửi Telegram');
    res.json({ success: true });
  } catch (error) {
    console.error('❌ Lỗi gửi Telegram:', error.message);
    res.json({ success: false, error: error.message });
  }
});

// Gửi kết quả lên Zalo OA/Chatbot
app.post('/api/send-zalo', async (req, res) => {
  if (!ZALO_ACCESS_TOKEN) {
    return res.json({ success: false, message: 'Zalo access token chưa được cấu hình' });
  }

  try {
    const { message, recipientId } = req.body || {};
    const targetRecipientId = String(recipientId || ZALO_RECIPIENT_ID || '').trim();

    if (!targetRecipientId) {
      return res.json({
        success: false,
        message: 'Thiếu Zalo recipientId/user_id để gửi tin nhắn',
        needRecipientId: true
      });
    }

    await axios.post(
      'https://openapi.zalo.me/v3.0/oa/message/cs',
      {
        recipient: { user_id: targetRecipientId },
        message: { text: String(message || '').slice(0, 1900) }
      },
      {
        headers: {
          access_token: ZALO_ACCESS_TOKEN,
          'Content-Type': 'application/json'
        },
        timeout: 15000
      }
    );

    console.log('📤 Đã gửi Zalo');
    res.json({ success: true });
  } catch (error) {
    const zaloError = error?.response?.data || error.message;
    console.error('❌ Lỗi gửi Zalo:', zaloError);
    res.json({
      success: false,
      error: typeof zaloError === 'string' ? zaloError : JSON.stringify(zaloError),
      hasRefreshToken: Boolean(ZALO_REFRESH_TOKEN)
    });
  }
});

// API xuất điểm dạng CSV (tách nhóm thành cá nhân)
app.get('/api/export-csv', (req, res) => {
  const individualScores = [];
  
  students.forEach(student => {
    if (student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
      // Tách nhóm
      student.groupMembers.forEach(memberInfo => {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        const memberClass = memberInfo.match(/\((.*?)\)/)?.[1] || '';
        
        individualScores.push({
          name: memberName,
          class: memberClass,
          groupName: student.name,
          score: student.score,
          correct: student.correct,
          wrong: student.wrong
        });
      });
    } else {
      individualScores.push({
        name: student.name,
        class: student.class,
        groupName: '',
        score: student.score,
        correct: student.correct,
        wrong: student.wrong
      });
    }
  });
  
  // Tạo CSV
  let csv = 'Tên,Lớp,Nhóm,Điểm,Đúng,Sai\n';
  individualScores.forEach(s => {
    csv += `"${s.name}","${s.class}","${s.groupName}",${s.score},${s.correct},${s.wrong}\n`;
  });
  
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename=diem_${new Date().toISOString().slice(0,10)}.csv`);
  res.send('\uFEFF' + csv); // BOM for Excel UTF-8
  
  console.log('📊 Đã xuất CSV:', individualScores.length, 'học sinh');
});

// Main routes
app.get('/teacher', (req, res) => {
  // #19: Ưu tiên trang quản lý bài giảng (soạn/chọn bài) thay vì vào lớp ngay
  res.redirect('/lessons.html');
});

// Live teacher classroom (old /teacher)
app.get('/teacher/live', (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  } catch (_) {}
  res.sendFile(path.join(__dirname, 'teacher.html'));
});

// Remote control page
app.get('/control', (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  } catch (_) {}
  res.sendFile(path.join(__dirname, 'public', 'pages', 'control.html'));
});

// Avoid noisy 404s in browser console
app.get('/favicon.ico', (req, res) => {
  res.status(204).end();
});

// Redirect /student về trang chủ để học sinh đăng nhập trước
app.get('/student', (req, res) => {
  res.redirect(302, '/');
});

// Serve student.html qua route riêng (chỉ dùng nội bộ sau khi đăng nhập)
app.get('/student.html', (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  } catch (_) {}
  res.sendFile(path.join(__dirname, 'student.html'));
});

// Backward compatibility for old student URL
app.get('/maucauhoi.html', (req, res) => {
  res.redirect(302, '/student');
});

app.get('/', (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  } catch (_) {}
  res.sendFile(path.join(__dirname, 'public', 'pages', 'home-login.html'));
});

// WebSocket events
let autoSlideLayoutState = { enabled: true, mediaSide: 'auto' };

// SlideInfor master (info/masterinfor + design.sliMaster): active child state (teacher -> students)
// { [parentSlideNumber: string]: { activeChildId: string, activeChildSlideNumber: number, ts: number } }
let sliMasterPresentStateByParentSlide = {};

// HtmlPage scroll sync (teacher -> students)
let currentHtmlPageScrollState = null; // { slideIndex, p, ts }

// HtmlPage drag state (teacher -> students)
// { [slideNumber: string]: { [elId: string]: { x:number, y:number, ts:number } } }
let htmlPageDragStateBySlide = Object.create(null);

// HtmlPage DOM event sync (teacher -> students)
// { slideIndex, kind, selector, value?, checked?, ts }

// ===== SETUP CALLBACKS CHO STUDENT SESSION MANAGER =====
studentSessionManager.setCallbacks({
  validateStudentPassword: validateStudentPassword,
  parseKhoiFromLesson: parseKhoiFromLessonPathOrTitle,
  parseKhoiFromStudent: parseKhoiFromStudentClass,
  buildSyncSlidePayload: buildSyncSlidePayload,
  getCountdownPayload: getCountdownPayload,
  onStudentAdded: (student, socket) => {
    // Gửi các state bổ sung cho học sinh mới join
    try {
      // Roster
      if (rosterState && rosterState.active && Array.isArray(rosterState.roster) && !student.isGroup) {
        const key = normalizeRosterNameKey(student.name);
        const hit = rosterState.roster.find(r => normalizeRosterNameKey(r.name) === key);
        if (hit) {
          student.rosterId = hit.id;
          socket.emit('rosterAssigned', { roster_id: hit.id });
        }
      }
      // Wordcloud
      socket.emit('quanTamInit', getQuanTamInitPayload());
      // Star vote
      const lessonFullPath = currentLesson?.path ? getLessonFullPathFromAnyPath(currentLesson.path) : null;
      socket.emit('starVoteInit', getStarVoteInitPayload(lessonFullPath));
      // Mindmap reveal
      socket.emit('mindmapRevealState', {
        slideNumber: currentSlide,
        step: Number(mindmapRevealStateBySlide[String(currentSlide)]) || 0
      });
      // Paint enable
      socket.emit('paintStudentEnable', { enabled: !!paintStudentsEnabled });
      // Mindmap interactive
      socket.emit('mindmapInteractiveState', { enabled: getMindmapInteractiveEnabled() });
      // Chat enable
      socket.emit('chatEnableState', { enabled: getChatEnabled() });
      // Video sync
      if (currentVideoSyncState) socket.emit('media:video:sync', currentVideoSyncState);
      // YouTube sync
      if (currentYoutubeSyncState) socket.emit('media:youtube:sync', currentYoutubeSyncState);
      // Mindmap view state
      const v = mindmapViewStateBySlide[String(currentSlide)];
      if (v && typeof v === 'object') socket.emit('mindmapViewState', { slideNumber: currentSlide, view: v });
      // SlideInfor drag state
      const dragState = slideInforDragStateBySlide[String(currentSlide)];
      if (dragState && typeof dragState === 'object') {
        for (const [elId, pos] of Object.entries(dragState)) {
          socket.emit('slideInforDragSync', { slideNumber: currentSlide, elId, x: pos.x, y: pos.y });
        }
      }
      // SlideInfor page index
      const pageIndex = infoPageIndexBySlide[String(currentSlide)];
      if (Number.isFinite(pageIndex) && pageIndex >= 0) {
        socket.emit('infoPageSync', { slideNumber: currentSlide, pageIndex });
      }
      // Peergrade popup
      if (currentPeergradePopupState && currentPeergradePopupState.open) {
        socket.emit('peergradePopupOpen', currentPeergradePopupState);
      }
      // Screen capture allowed state
      if (screenCaptureAllowedState && screenCaptureAllowedState.allowed) {
        socket.emit('screenCaptureAllowed', screenCaptureAllowedState);
      }
      // Raise hand enabled state
      if (raiseHandEnabled) {
        socket.emit('raiseHandEnabled', { enabled: true });
      }
      // Chat
      const chatLessonKey = getChatLessonKey();
      socket.emit('chatInit', {
        lessonPath: chatLessonKey,
        messages: buildChatInitMessagesForSocket(socket, chatLessonKey),
        locked: getChatLockedState(chatLessonKey)
      });
    } catch (_) {}
  }
});

// ============ PAPER GRADER API ============
const PG_DIR = path.join(__dirname, 'data', '_paper_grader');
if (!fs.existsSync(PG_DIR)) fs.mkdirSync(PG_DIR, { recursive: true });
const pgSessions = new Map(); // sessionId -> session data (in-memory cache)

function pgSessionDir(id) {
  const dir = path.join(PG_DIR, id);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function pgLoadSession(id) {
  if (!id || !/^pg_[A-Za-z0-9]{8}$/.test(id)) return null;
  if (pgSessions.has(id)) return pgSessions.get(id);
  const fp = path.join(pgSessionDir(id), 'session.json');
  if (!fs.existsSync(fp)) return null;
  try { const s = JSON.parse(fs.readFileSync(fp, 'utf8')); pgSessions.set(id, s); return s; } catch { return null; }
}
function pgSaveSession(s) {
  pgSessions.set(s.id, s);
  fs.writeFileSync(path.join(pgSessionDir(s.id), 'session.json'), JSON.stringify(s, null, 2), 'utf8');
}
function pgGenId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let r = 'pg_'; for (let i = 0; i < 8; i++) r += chars[Math.floor(Math.random() * chars.length)];
  return r;
}
function pgGenToken() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let r = ''; for (let i = 0; i < 16; i++) r += chars[Math.floor(Math.random() * chars.length)];
  return r;
}
// Xóa toàn bộ thư mục phiên (cascade)
function pgDeleteSessionFolder(id) {
  const dir = path.join(PG_DIR, id);
  if (fs.existsSync(dir)) {
    const files = fs.readdirSync(dir);
    for (const f of files) { try { fs.unlinkSync(path.join(dir, f)); } catch {} }
    try { fs.rmdirSync(dir); } catch {}
  }
  pgSessions.delete(id);
}

// Tạo phiên chấm bài mới
app.post('/api/paper-grader/session', verifyTeacherToken, (req, res) => {
  try {
    const { testName, className, totalPoints, masterMarks, masterImage } = req.body || {};
    const id = pgGenId();
    const scanToken = pgGenToken();
    const dir = pgSessionDir(id);
    // Lưu ảnh master ra file (nếu có)
    let masterFile = null;
    if (masterImage) {
      const match = masterImage.match(/^data:image\/(\w+);base64,(.+)$/);
      if (match) {
        masterFile = 'master.' + (match[1] === 'jpeg' ? 'jpg' : match[1]);
        fs.writeFileSync(path.join(dir, masterFile), Buffer.from(match[2], 'base64'));
      }
    }
    const session = {
      id, scanToken, createdAt: new Date().toISOString(),
      teacher: req.teacherInfo ? req.teacherInfo.email : 'unknown',
      teacherName: req.teacherInfo ? req.teacherInfo.name : '',
      testName: testName || 'Kiểm tra', className: className || '',
      totalPoints: totalPoints || 10, masterMarks: masterMarks || [], masterFile,
      ready: !!(masterMarks && masterMarks.length), results: []
    };
    pgSaveSession(session);
    res.json({ success: true, session: { id, scanToken, testName: session.testName, className: session.className } });
  } catch (e) { res.json({ success: false, message: e.message }); }
});

// Cập nhật đáp án + ảnh master cho phiên đã tạo (teacher hoặc mobile với scanToken)
app.patch('/api/paper-grader/session/:id', (req, res) => {
  try {
    const s = pgLoadSession(req.params.id);
    if (!s) return res.json({ success: false, message: 'Không tìm thấy phiên' });
    // Xác thực: teacher token HOẶC scanToken
    const bodyToken = (req.body || {}).token;
    const teacherToken = req.headers['x-teacher-token'];
    let authed = false;
    if (bodyToken && bodyToken === s.scanToken) authed = true;
    if (teacherToken) {
      try { const info = JSON.parse(Buffer.from(teacherToken, 'base64').toString('utf8')); if (info && info.email) authed = true; } catch {}
    }
    if (!authed) return res.status(403).json({ success: false, message: 'Không có quyền' });
    const { masterMarks, masterImage, totalPoints } = req.body || {};
    if (masterMarks && masterMarks.length) {
      s.masterMarks = masterMarks;
      s.ready = true;
    }
    if (totalPoints) s.totalPoints = totalPoints;
    if (masterImage) {
      if (s.masterFile) try { fs.unlinkSync(path.join(pgSessionDir(s.id), s.masterFile)); } catch {}
      const match = masterImage.match(/^data:image\/(\w+);base64,(.+)$/);
      if (match) {
        s.masterFile = 'master.' + (match[1] === 'jpeg' ? 'jpg' : match[1]);
        fs.writeFileSync(path.join(pgSessionDir(s.id), s.masterFile), Buffer.from(match[2], 'base64'));
      }
    }
    pgSaveSession(s);
    // Thông báo mobile đáp án đã sẵn sàng
    io.emit('paperGraderReady', { sessionId: s.id });
    res.json({ success: true });
  } catch (e) { res.json({ success: false, message: e.message }); }
});

// Lấy thông tin phiên (cho mobile - dùng scanToken)
app.get('/api/paper-grader/session/:id', (req, res) => {
  try {
    const s = pgLoadSession(req.params.id);
    if (!s) return res.json({ success: false, message: 'Không tìm thấy phiên' });
    const token = req.query.token;
    if (s.scanToken !== token) return res.status(403).json({ success: false, message: 'Token không hợp lệ' });
    let masterImageUrl = null;
    if (s.masterFile) masterImageUrl = '/api/paper-grader/master-image/' + s.id + '?token=' + encodeURIComponent(token);
    res.json({
      success: true,
      session: {
        id: s.id, testName: s.testName, className: s.className,
        totalPoints: s.totalPoints, masterMarks: s.masterMarks,
        masterImageUrl, resultsCount: s.results.length,
        ready: !!s.ready
      }
    });
  } catch (e) { res.json({ success: false, message: e.message }); }
});

// Trả ảnh master
app.get('/api/paper-grader/master-image/:id', (req, res) => {
  try {
    const s = pgLoadSession(req.params.id);
    if (!s || s.scanToken !== req.query.token) return res.status(403).end();
    if (!s.masterFile) return res.status(404).end();
    const fp = path.join(pgSessionDir(s.id), s.masterFile);
    if (!fs.existsSync(fp)) return res.status(404).end();
    res.sendFile(fp);
  } catch { res.status(500).end(); }
});

// Upload ảnh bài HS (từ mobile hoặc desktop)
const pgUpload = multer({ dest: path.join(PG_DIR, '_tmp'), limits: { fileSize: 10 * 1024 * 1024 } });
app.post('/api/paper-grader/session/:id/upload-image', pgUpload.single('image'), (req, res) => {
  try {
    const s = pgLoadSession(req.params.id);
    if (!s) return res.json({ success: false, message: 'Không tìm thấy phiên' });
    const token = req.body.token;
    if (s.scanToken !== token) { if (req.file) try { fs.unlinkSync(req.file.path); } catch {} return res.status(403).json({ success: false }); }
    if (!req.file) return res.json({ success: false, message: 'Thiếu file ảnh' });
    const ext = (req.file.originalname || '').split('.').pop() || 'jpg';
    const fname = 'student_' + Date.now() + '.' + ext;
    const dest = path.join(pgSessionDir(s.id), fname);
    fs.renameSync(req.file.path, dest);
    res.json({ success: true, filename: fname, url: '/api/paper-grader/image/' + s.id + '/' + fname + '?token=' + encodeURIComponent(token) });
  } catch (e) { res.json({ success: false, message: e.message }); }
});

// Trả ảnh bài HS
app.get('/api/paper-grader/image/:id/:filename', (req, res) => {
  try {
    const s = pgLoadSession(req.params.id);
    if (!s || s.scanToken !== req.query.token) return res.status(403).end();
    const fname = path.basename(req.params.filename); // sanitize
    const fp = path.join(pgSessionDir(s.id), fname);
    if (!fs.existsSync(fp)) return res.status(404).end();
    res.sendFile(fp);
  } catch { res.status(500).end(); }
});

// Gửi kết quả chấm bài
app.post('/api/paper-grader/session/:id/result', (req, res) => {
  try {
    const s = pgLoadSession(req.params.id);
    if (!s) return res.json({ success: false, message: 'Không tìm thấy phiên' });
    const { token, studentName, score, correctCount, totalMarks, details, imageFile } = req.body || {};
    if (s.scanToken !== token) return res.status(403).json({ success: false, message: 'Token không hợp lệ' });
    if (!studentName) return res.json({ success: false, message: 'Thiếu tên học sinh' });
    const result = {
      studentName, score: score || 0, correctCount: correctCount || 0,
      totalMarks: totalMarks || s.masterMarks.length,
      timestamp: new Date().toISOString(),
      details: details || [], imageFile: imageFile || null
    };
    s.results.push(result);
    pgSaveSession(s);
    io.emit('paperGradeResult', { sessionId: s.id, result });
    res.json({ success: true, result });
  } catch (e) { res.json({ success: false, message: e.message }); }
});

// Lấy danh sách tất cả phiên
app.get('/api/paper-grader/sessions', verifyTeacherToken, (req, res) => {
  try {
    const entries = fs.readdirSync(PG_DIR, { withFileTypes: true });
    const sessions = [];
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith('_')) continue;
      const fp = path.join(PG_DIR, e.name, 'session.json');
      if (!fs.existsSync(fp)) continue;
      try {
        const s = JSON.parse(fs.readFileSync(fp, 'utf8'));
        sessions.push({
          id: s.id, testName: s.testName, className: s.className,
          totalPoints: s.totalPoints, createdAt: s.createdAt,
          teacherName: s.teacherName, marksCount: (s.masterMarks || []).length,
          resultsCount: (s.results || []).length, ready: !!s.ready
        });
      } catch {}
    }
    sessions.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    res.json({ success: true, sessions });
  } catch (e) { res.json({ success: false, message: e.message }); }
});

// Lấy kết quả chi tiết một phiên
app.get('/api/paper-grader/session/:id/results', verifyTeacherToken, (req, res) => {
  try {
    const s = pgLoadSession(req.params.id);
    if (!s) return res.json({ success: false, message: 'Không tìm thấy phiên' });
    res.json({
      success: true, session: {
        id: s.id, testName: s.testName, className: s.className,
        totalPoints: s.totalPoints, masterMarks: s.masterMarks,
        createdAt: s.createdAt, teacherName: s.teacherName, scanToken: s.scanToken
      },
      results: s.results || []
    });
  } catch (e) { res.json({ success: false, message: e.message }); }
});

// Xóa một kết quả
app.delete('/api/paper-grader/session/:id/result/:idx', verifyTeacherToken, (req, res) => {
  try {
    const s = pgLoadSession(req.params.id);
    if (!s) return res.json({ success: false, message: 'Không tìm thấy phiên' });
    const idx = parseInt(req.params.idx);
    if (isNaN(idx) || idx < 0 || idx >= s.results.length) return res.json({ success: false, message: 'Index không hợp lệ' });
    // Xóa ảnh bài HS nếu có
    const r = s.results[idx];
    if (r && r.imageFile) { try { fs.unlinkSync(path.join(pgSessionDir(s.id), r.imageFile)); } catch {} }
    s.results.splice(idx, 1);
    pgSaveSession(s);
    res.json({ success: true });
  } catch (e) { res.json({ success: false, message: e.message }); }
});

// Xóa phiên chấm bài (cascade xóa toàn bộ thư mục + ảnh)
app.delete('/api/paper-grader/session/:id', verifyTeacherToken, (req, res) => {
  try {
    const s = pgLoadSession(req.params.id);
    if (!s) return res.json({ success: false, message: 'Không tìm thấy phiên' });
    pgDeleteSessionFolder(s.id);
    res.json({ success: true });
  } catch (e) { res.json({ success: false, message: e.message }); }
});

io.on('connection', (socket) => {
  // ===== Lazy Connection Optimization =====
  // Theo dõi thời gian hoạt động cuối cùng của socket
  socket.__lastActivity = Date.now();
  socket.__isIdle = false;
  
  // Heartbeat handler - client gửi để báo hiệu còn hoạt động
  socket.on('heartbeat', (data) => {
    socket.__lastActivity = Date.now();
    socket.__isIdle = false;
    // Phản hồi nhẹ để client biết server còn sống
    socket.emit('heartbeat:ack', { ts: Date.now() });
  });
  
  // Client báo hiệu chuyển sang idle mode
  socket.on('idle:enter', () => {
    socket.__isIdle = true;
    console.log('💤 Client chuyển idle:', socket.id);
  });
  
  // Client báo hiệu hoạt động trở lại
  socket.on('idle:exit', () => {
    socket.__isIdle = false;
    socket.__lastActivity = Date.now();
    console.log('🔄 Client hoạt động lại:', socket.id);
    // Chỉ gửi lại state nếu là teacher hoặc học sinh đã join
    if (isTeacherSocketId(socket.id)) {
      socket.emit('syncSlide', buildSyncSlidePayload());
    } else {
      const st = students.find(s => s.id === socket.id);
      if (st && st.hasJoinedLesson) {
        socket.emit('syncSlide', buildSyncSlidePayload());
      }
    }
  });
  
  socket.on('control:join', (payload) => {
    console.log('🎮 [CONTROL] control:join received from', socket.id, 'token:', payload?.token);
    try {
      const token = String(payload?.token || '').trim();
      
      // Kiểm tra token có phải là token hiện tại không
      if (token !== currentControlToken) {
        console.log('🎮 [CONTROL] Token không phải token hiện tại');
        socket.emit('control:error', { message: 'Token đã hết hạn (bài giảng đã thay đổi)' });
        return;
      }
      
      const info = controlTokens.get(token);
      if (!info) {
        console.log('🎮 [CONTROL] Token invalid or expired');
        socket.emit('control:error', { message: 'Token không hợp lệ' });
        return;
      }
      
      // Kiểm tra token có khớp với bài giảng hiện tại không
      if (!currentLesson || info.lessonPath !== currentLesson.path) {
        console.log('🎮 [CONTROL] Token không khớp với bài giảng hiện tại');
        socket.emit('control:error', { message: 'Bài giảng đã thay đổi, vui lòng quét QR mới' });
        return;
      }
      
      socket.__isControl = true;
      socket.__controlToken = token;
      console.log('🎮 [CONTROL] Control authenticated, socket marked as control');
      socket.emit('control:state', {
        lessonPath: info.lessonPath,
        lessonTitle: info.lessonTitle || '',
        slideIndex: currentSlide,
        rev: currentLessonRev
      });
    } catch (e) {
      console.log('🎮 [CONTROL] Error:', e.message);
      socket.emit('control:error', { message: 'Không thể kết nối điều khiển' });
    }
  });
  console.log('✅ Client kết nối:', socket.id);
  connectedClients.push(socket.id);

  // KHÔNG gửi syncSlide ngay khi connect - chờ sau khi joinTeacher hoặc joinStudent thành công
  // Học sinh cần nhập mã bài giảng trước khi được xem nội dung
  // socket.emit('syncSlide', buildSyncSlidePayload());

  // KHÔNG sync các state khác cho client chưa join
  // Sync sẽ được thực hiện trong joinTeacher/joinStudent

  // Sync latest HtmlPage drag state for the current slide (best-effort)
  try {
    const sn = Number(currentSlide);
    const map = htmlPageDragStateBySlide && typeof htmlPageDragStateBySlide === 'object'
      ? htmlPageDragStateBySlide[String(sn)]
      : null;
    if (sn > 0 && map && typeof map === 'object') {
      socket.emit('htmlpage:drag:init', { slideIndex: sn, byId: map, ts: Date.now() });
    }
  } catch (_) {}

  // Sync latest SlideInfor drag state for the current slide (best-effort)
  try {
    const sn = Number(currentSlide);
    const map = slideInforDragStateBySlide && typeof slideInforDragStateBySlide === 'object'
      ? slideInforDragStateBySlide[String(sn)]
      : null;
    if (sn > 0 && map && typeof map === 'object') {
      socket.emit('slideinfor:drag:init', { slideIndex: sn, byId: map, ts: Date.now() });
    }
  } catch (_) {}

  // Sync SlideInfor master active child state to new clients (best-effort)
  try {
    if (sliMasterPresentStateByParentSlide && typeof sliMasterPresentStateByParentSlide === 'object') {
      Object.keys(sliMasterPresentStateByParentSlide).forEach((k) => {
        const st = sliMasterPresentStateByParentSlide[k];
        const psn = Number(k);
        const csn = Number(st?.activeChildSlideNumber);
        if (!Number.isFinite(psn) || psn <= 0) return;
        if (!Number.isFinite(csn) || csn <= 0) return;
        const activeChildId = String(st?.activeChildId || '').trim();
        const ts = Number(st?.ts) || Date.now();

        // New format
        socket.emit('slideinfor:present:state:sync', {
          parentSlideNumber: psn,
          activeChildId,
          activeChildSlideNumber: csn,
          ts
        });

        // Legacy format (kept for backward compatibility)
        socket.emit('slideInforMasterActiveChild', {
          parentSlideNumber: psn,
          childSlideNumber: csn
        });
      });
    }
  } catch (_) {}

  // Sync leaderboard popup state to new clients (best-effort)
  try {
    if (currentLeaderboardPayload && typeof currentLeaderboardPayload === 'object') {
      socket.emit('leaderboard:show', currentLeaderboardPayload);
    }
  } catch (_) {}

  // Sync media quiz cues state to new clients (best-effort)
  try {
    if (mediaQuizCuesBySlide && typeof mediaQuizCuesBySlide === 'object') {
      socket.emit('mediaQuiz:cues:init', { bySlide: mediaQuizCuesBySlide });
    }
  } catch (_) {}

  // Teacher opens/closes leaderboard popup on students
  socket.on('leaderboard:show', (payload) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!payload || typeof payload !== 'object') return;
      currentLeaderboardPayload = payload;
      io.emit('leaderboard:show', payload);
    } catch (_) {}
  });

  socket.on('leaderboard:close', () => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      currentLeaderboardPayload = null;
      io.emit('leaderboard:close', { ts: Date.now() });
    } catch (_) {}
  });

  // SlideInfor note popup (teacher -> students)
  socket.on('sli:notePopup', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;

      const slideNumber = Number(data.slideNumber);
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

      const elId = String(data.elId || '').trim();
      // Allow special close-all marker
      if (!elId) return;

      const open = !!data.open;
      io.emit('sli:notePopup', {
        slideNumber,
        elId,
        open,
        ts: Date.now()
      });
    } catch (_) {}
  });

  // SlideInfor master: teacher selects which child is active (sync to students + other teacher tabs)
  socket.on('slideInforMasterSetActiveChild', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;

      const parentSlideNumber = Number(data.parentSlideNumber);
      const childSlideNumber = Number(data.childSlideNumber);
      if (!Number.isFinite(parentSlideNumber) || parentSlideNumber <= 0) return;
      if (!Number.isFinite(childSlideNumber) || childSlideNumber <= 0) return;

      const childId = String(data.childId || '').trim();
      const ts = Date.now();

      sliMasterPresentStateByParentSlide[String(parentSlideNumber)] = {
        activeChildId: childId,
        activeChildSlideNumber: childSlideNumber,
        ts
      };

      // Cập nhật currentSlide để đảm bảo student sync được đúng slide
      // Khi teacher chuyển child trong master, student cần biết parent slide là gì
      const slideIdx = parentSlideNumber - 1;
      if (slideIdx >= 0) {
        currentSlide = slideIdx;
        console.log('[slideInforMasterSetActiveChild] Cập nhật currentSlide =', currentSlide, '(parent slide:', parentSlideNumber, ', child slide:', childSlideNumber, ')');
      }

      // New format
      io.emit('slideinfor:present:state:sync', {
        parentSlideNumber,
        activeChildId: childId,
        activeChildSlideNumber: childSlideNumber,
        ts
      });

      // Legacy format
      io.emit('slideInforMasterActiveChild', {
        parentSlideNumber,
        childSlideNumber
      });

      // Broadcast syncSlide để student chuyển đến đúng parent slide nếu đang ở slide khác
      broadcastToJoinedSockets('syncSlide', buildSyncSlidePayload());
    } catch (_) {}
  });

  // HtmlPage scroll sync (teacher -> students)
  socket.on('htmlpage:scroll', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;

      const slideIndex = Number(data.slideIndex);
      if (!Number.isFinite(slideIndex) || slideIndex <= 0) return;

      const p0 = Number(data.p);
      const p = Number.isFinite(p0) ? Math.max(0, Math.min(1, p0)) : 0;

      const payload = { slideIndex, p, ts: Date.now() };
      currentHtmlPageScrollState = payload;
      broadcastToJoinedSockets('htmlpage:scroll', payload);
    } catch (_) {}
  });

  // SlideInfor (type: info/masterinfor) multi-page navigation (teacher -> students)
  socket.on('navigateInfoPage', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;

      const slideIndex = Number(data.slideIndex);
      const pageIndex0 = Number(data.pageIndex);
      if (!Number.isFinite(slideIndex) || slideIndex <= 0) return;
      if (!Number.isFinite(pageIndex0) || pageIndex0 < 0) return;

      const pageIndex = Math.floor(pageIndex0);
      infoPageIndexBySlide[String(slideIndex)] = pageIndex;

      io.emit('syncInfoPage', { slideIndex, pageIndex, ts: Date.now() });

      // If teacher is currently presenting this slide, also include in syncSlide state for late joiners.
      try {
        if (Number(currentSlide) === slideIndex) {
          broadcastToJoinedSockets('syncSlide', buildSyncSlidePayload());
        }
      } catch (_) {}
    } catch (_) {}
  });

  // SlideInfor DOM event sync (teacher -> students)
  socket.on('slideinfor:event', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;

      const slideIndex = Number(data.slideIndex);
      if (!Number.isFinite(slideIndex) || slideIndex <= 0) return;

      const kindRaw = String(data.kind || '').toLowerCase().trim();
      const kind = ['click'].includes(kindRaw) ? kindRaw : null;
      if (!kind) return;

      const elId = String(data.elId || '').trim();
      if (!elId || elId.length > 200) return;

      const selector = data.selector ? String(data.selector || '').trim() : '';
      if (selector && selector.length > 800) return;

      const payload = { slideIndex, kind, elId, selector, ts: Date.now() };
      io.emit('slideinfor:event', payload);
    } catch (_) {}
  });

  // SlideInfor drag sync (teacher -> students)
  socket.on('slideinfor:drag', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;

      const slideIndex = Number(data.slideIndex);
      if (!Number.isFinite(slideIndex) || slideIndex <= 0) return;

      const elId = String(data.elId || '').trim();
      if (!elId || elId.length > 200) return;

      const x0 = Number(data.x);
      const y0 = Number(data.y);
      if (!Number.isFinite(x0) || !Number.isFinite(y0)) return;
      // Hard bounds to avoid insane payloads
      const x = Math.max(-200000, Math.min(200000, x0));
      const y = Math.max(-200000, Math.min(200000, y0));

      const ts = Date.now();
      if (!slideInforDragStateBySlide[String(slideIndex)] || typeof slideInforDragStateBySlide[String(slideIndex)] !== 'object') {
        slideInforDragStateBySlide[String(slideIndex)] = Object.create(null);
      }
      slideInforDragStateBySlide[String(slideIndex)][String(elId)] = { x, y, ts };

      io.emit('slideinfor:drag', { slideIndex, elId, x, y, ts });
    } catch (_) {}
  });

  // HtmlPage DOM event sync (teacher -> students)
  socket.on('htmlpage:event', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;

      const slideIndex = Number(data.slideIndex);
      if (!Number.isFinite(slideIndex) || slideIndex <= 0) return;

      const kindRaw = String(data.kind || '').toLowerCase().trim();
      const kind = ['click', 'input', 'change'].includes(kindRaw) ? kindRaw : null;
      if (!kind) return;

      const selector = String(data.selector || '').trim();
      if (!selector || selector.length > 800) return;

      const payload = {
        slideIndex,
        kind,
        selector,
        ts: Date.now()
      };

      if (Object.prototype.hasOwnProperty.call(data, 'value')) {
        const v = (data.value == null) ? '' : String(data.value);
        payload.value = (v.length > 10000) ? v.slice(0, 10000) : v;
      }
      if (Object.prototype.hasOwnProperty.call(data, 'checked')) {
        payload.checked = !!data.checked;
      }

      io.emit('htmlpage:event', payload);
    } catch (_) {}
  });

  // HtmlPage drag sync (teacher -> students)
  socket.on('htmlpage:drag', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;

      const slideIndex = Number(data.slideIndex);
      if (!Number.isFinite(slideIndex) || slideIndex <= 0) return;

      const elId = String(data.elId || '').trim();
      if (!elId || elId.length > 200) return;

      const x0 = Number(data.x);
      const y0 = Number(data.y);
      if (!Number.isFinite(x0) || !Number.isFinite(y0)) return;
      const x = Math.max(-200000, Math.min(200000, x0));
      const y = Math.max(-200000, Math.min(200000, y0));
      const ts = Date.now();

      if (!htmlPageDragStateBySlide[String(slideIndex)] || typeof htmlPageDragStateBySlide[String(slideIndex)] !== 'object') {
        htmlPageDragStateBySlide[String(slideIndex)] = Object.create(null);
      }
      htmlPageDragStateBySlide[String(slideIndex)][String(elId)] = { x, y, ts };

      io.emit('htmlpage:drag', { slideIndex, elId, x, y, ts });
    } catch (_) {}
  });

  // Teacher video control -> broadcast to students (play/pause/seek/rate/tick)
  socket.on('media:video:sync', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;

      const actionRaw = String(data.action || '').toLowerCase().trim();
      const action = ['play', 'pause', 'seek', 'rate', 'tick', 'state'].includes(actionRaw) ? actionRaw : 'state';

      const slideIndex = (data.slideIndex == null) ? null : Number(data.slideIndex);
      const src = String(data.src || '').trim();
      if (!src || src.length > 2048) return;

      const currentTime = Number(data.currentTime || 0);
      const playbackRate = Number(data.playbackRate || 1);
      const paused = !!data.paused;

      const payload = {
        action,
        slideIndex: (slideIndex != null && Number.isFinite(slideIndex)) ? slideIndex : null,
        src,
        currentTime: Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0,
        paused,
        playbackRate: Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1,
        sentAt: Date.now()
      };

      currentVideoSyncState = payload;
      broadcastToJoinedSockets('media:video:sync', payload);
    } catch (_) {}
  });

  // ===== Media quiz cues (teacher -> students) =====
  socket.on('mediaQuiz:cues:set', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;
      const slideNumber = Number(data.slideNumber);
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

      const cues = Array.isArray(data.cues) ? data.cues : [];
      const safe = [];
      for (const c of cues) {
        if (!c || typeof c !== 'object') continue;
        const id = String(c.id || '').trim();
        if (!id || id.length > 80) continue;
        const timeSec = Number(c.timeSec);
        if (!Number.isFinite(timeSec) || timeSec < 0 || timeSec > 24 * 3600) continue;

        const mediaSrc = c.mediaSrc ? String(c.mediaSrc).trim() : '';
        if (mediaSrc && mediaSrc.length > 2048) continue;

        const points = Number(c.points);
        const q = c.question && typeof c.question === 'object' ? c.question : null;
        if (!q) continue;

        const type = String(q.type || '').trim().toLowerCase();
        const text = String(q.text || '').trim();
        if (!type || !text) continue;

        safe.push({
          id,
          slideNumber,
          timeSec,
          mediaSrc,
          points: Number.isFinite(points) && points > 0 ? points : 1,
          question: {
            type,
            text,
            options: q.options,
            answer: q.answer
          }
        });
      }

      mediaQuizCuesBySlide[String(slideNumber)] = safe;
      scheduleRuntimeSave();

      io.emit('mediaQuiz:cues', { slideNumber, cues: safe });
    } catch (_) {}
  });

  // Teacher fires a cue at current timeline progress
  socket.on('mediaQuiz:cue:fire', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;

      const slideNumber = Number(data.slideNumber);
      const cueId = String(data.cueId || '').trim();
      const firedAt = Number(data.firedAt || Date.now());
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;
      if (!cueId || cueId.length > 80) return;

      io.emit('mediaQuiz:cue:fire', {
        slideNumber,
        cueId,
        firedAt: Number.isFinite(firedAt) ? firedAt : Date.now()
      });
    } catch (_) {}
  });

  // Student submits answer to a cue
  socket.on('mediaQuiz:answer', (data) => {
    try {
      if (!data || typeof data !== 'object') return;
      const studentName = String(data.studentName || '').trim();
      const cueId = String(data.cueId || '').trim();
      const slideNumber = Number(data.slideNumber);
      const isCorrect = !!data.isCorrect;
      const points = Number(data.points);

      if (!studentName || !cueId) return;
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

      const st = students.find(s => s.name === studentName);
      if (!st) return;

      // Prevent double scoring: one score per cue per student
      if (!mediaQuizAnswersByCueId[cueId]) mediaQuizAnswersByCueId[cueId] = {};
      if (mediaQuizAnswersByCueId[cueId][studentName]) {
        // Already answered; still notify teacher best-effort
        if (teacherSocket) {
          io.to(teacherSocket).emit('mediaQuiz:answered', {
            studentName,
            cueId,
            slideNumber,
            already: true,
            ts: Date.now()
          });
        }
        return;
      }

      const pts = (Number.isFinite(points) && points > 0) ? points : 1;
      const awarded = isCorrect ? pts : 0;

      // Update score counters
      if (isCorrect) {
        st.correct = (Number(st.correct) || 0) + 1;
        st.score = (Number(st.score) || 0) + awarded;
      } else {
        st.wrong = (Number(st.wrong) || 0) + 1;
      }

      // Store answer record for runtime recovery / audits
      mediaQuizAnswersByCueId[cueId][studentName] = {
        studentName,
        cueId,
        slideNumber,
        answer: data.answer,
        isCorrect,
        points: pts,
        pointsAwarded: awarded,
        submittedAt: new Date().toISOString(),
        source: buildSubmissionSourceFromSocket(socket)
      };

      // Append audit trail (optional)
      try {
        const lp = currentLesson?.path ? String(currentLesson.path) : '';
        if (lp) {
          appendSubmissionAuditRecord(lp, {
            kind: 'mediaQuizCue',
            lessonPath: lp,
            slideNumber,
            studentName,
            cueId,
            answer: data.answer,
            isCorrect,
            points: pts,
            pointsAwarded: awarded,
            submittedAt: new Date().toISOString(),
            source: buildSubmissionSourceFromSocket(socket)
          });
        }
      } catch (_) {}

      scheduleRuntimeSave();
      scheduleAutosave();

      // Notify teacher
      if (teacherSocket) {
        io.to(teacherSocket).emit('mediaQuiz:answered', {
          studentName,
          cueId,
          slideNumber,
          already: false,
          ts: Date.now()
        });
      }
    } catch (_) {}
  });

  // Teacher reveals a cue result (deferred reveal -> students show correct/incorrect)
  socket.on('mediaQuiz:reveal', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;

      const slideNumber = Number(data.slideNumber);
      const cueId = String(data.cueId || '').trim();
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;
      if (!cueId || cueId.length > 80) return;

      io.emit('mediaQuiz:reveal', { slideNumber, cueId, revealedAt: Date.now() });
    } catch (_) {}
  });

  // Teacher YouTube control -> broadcast to students (play/pause/seek/rate/tick/state)
  socket.on('media:youtube:sync', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      if (!data || typeof data !== 'object') return;

      const actionRaw = String(data.action || '').toLowerCase().trim();
      const action = ['play', 'pause', 'seek', 'rate', 'tick', 'state'].includes(actionRaw) ? actionRaw : 'state';

      const slideIndex = (data.slideIndex == null) ? null : Number(data.slideIndex);
      const ytKey = String(data.ytKey || '').trim();
      const videoId = String(data.videoId || '').trim();

      if ((!ytKey && !videoId) || ytKey.length > 128 || videoId.length > 64) return;

      const currentTime = Number(data.currentTime || 0);
      const playbackRate = Number(data.playbackRate || 1);
      const paused = !!data.paused;

      const payload = {
        action,
        slideIndex: (slideIndex != null && Number.isFinite(slideIndex)) ? slideIndex : null,
        ytKey: ytKey || null,
        videoId: videoId || null,
        currentTime: Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0,
        paused,
        playbackRate: Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1,
        sentAt: Date.now()
      };

      currentYoutubeSyncState = payload;
      broadcastToJoinedSockets('media:youtube:sync', payload);
    } catch (_) {}
  });

  // Teacher updates AutoSlideLayout state
  socket.on('setAutoSlideLayoutState', (data) => {
    try {
      // Only accept from teacher sockets
      const isTeacher = (socket.id === teacherSocket) || (typeof teacherSockets?.has === 'function' && teacherSockets.has(socket.id));
      if (!isTeacher) return;

      const enabled = (typeof data?.enabled === 'boolean') ? data.enabled : autoSlideLayoutState.enabled;
      const sideRaw = String(data?.mediaSide || 'auto').toLowerCase();
      const mediaSide = (sideRaw === 'left' || sideRaw === 'right') ? sideRaw : 'auto';
      autoSlideLayoutState = { enabled, mediaSide };
      io.emit('syncAutoSlideLayoutState', autoSlideLayoutState);
    } catch (_) {}
  });

  socket.on('clearRoster', () => {
    try {
      const isTeacher = (socket.id === teacherSocket) || (typeof teacherSockets?.has === 'function' && teacherSockets.has(socket.id));
      if (!isTeacher) return;
      rosterState = { active: false, className: '', roster: [] };
      io.emit('rosterUpdated', rosterState);
      try {
        students.forEach((s) => {
          if (!s || s.isGroup) return;
          s.rosterId = null;
          io.to(s.id).emit('rosterAssigned', { roster_id: null });
        });
      } catch (_) {}
    } catch (_) {}
  });

  // Teacher kết nối
  socket.on('joinTeacher', (data) => {
    teacherSocket = socket.id;
    try { teacherSockets.add(socket.id); } catch (_) {}
    try { teacherSockets.add(socket.id); } catch (_) {}
    console.log('👨‍🏫 TEACHER KẾT NỐI:', socket.id);
    console.log('📋 Hiện có', students.length, 'học sinh:', students.map(s => s.name).join(', '));
    
    // Lưu tên giáo viên
    if (data.teacherName) global._currentTeacherName = data.teacherName;
    
    // Cập nhật reference cho StudentSessionManager
    studentSessionManager.setReferences({ teacherSocket });
    
    // Lưu thông tin bài giảng hiện tại
    if (data.lessonPath) {
      const normalizedLessonState = resolveSavedCurrentLessonState({
        path: data.lessonPath,
        title: data.lessonTitle
      });
      const lessonPath = String(normalizedLessonState?.path || data.lessonPath || '').trim();
      const lessonTitle = String(data.lessonTitle || '').trim();

      // Nếu đổi bài giảng thì kết thúc phiên trước (nếu có dữ liệu)
      if (currentLesson?.path && currentLesson.path !== lessonPath) {
        finalizeScoreSession('lesson-changed');
        currentLessonRev = Date.now();
        // Tạo mã bài giảng mới khi đổi bài
        currentLessonCode = generateLessonCode();
        
        // Hủy token điều khiển cũ khi chuyển bài giảng
        if (currentControlToken) {
          console.log('🎮 [CONTROL] Hủy token cũ do chuyển bài giảng');
          controlTokens.delete(currentControlToken);
          currentControlToken = null;
        }
      } else if (!currentLessonCode) {
        // Tạo mã bài giảng nếu chưa có
        currentLessonCode = generateLessonCode();
      }
      currentLesson = {
        path: lessonPath,
        title: lessonTitle
      };
      
      // Cập nhật reference cho StudentSessionManager
      studentSessionManager.setReferences({ 
        currentLesson, 
        currentLessonCode, 
        currentLessonRev 
      });
      
      saveCurrentLessonState();
      console.log('💾 Đã lưu thông tin bài giảng:', currentLesson.title, '| Mã:', currentLessonCode);

      // Kick students whose class kh?i doesn't match this lesson's kh?i.
      kickStudentsMismatchedLessonKhoi();

      try {
        appendLessonActivityRecord(String(currentLesson.path), { kind: 'lessonStart', via: 'joinTeacher', lessonTitle: String(currentLesson.title || '') });
      } catch (_) {}

      // Ensure a score session exists for this lesson.
      // If this is a re-teach after saving results, ensureScoreSession() will
      // start a new run and clear stale runtime data.
      ensureScoreSession();
      
      // Nếu chưa có session teaching, mặc định là device mode (học sinh có thiết bị)
      if (!currentTeachMode) {
        currentTeachMode = 'device';
        console.log('🎯 [joinTeacher] Mặc định teachMode:', currentTeachMode);
      }

      // Reset wordcloud state when switching lesson
      quanTamStateBySlide = {};

      // Reset star vote state when switching lesson
      starVoteStateBySlide = {};

      // Reset mindmap reveal state when switching lesson
      mindmapRevealStateBySlide = {};

      // Reset mindmap view state when switching lesson
      mindmapViewStateBySlide = {};

      // Reset SlideInfor master active child state when switching lesson
      sliMasterPresentStateByParentSlide = {};

      // Paint: default lock student paint when switching lessons
      paintStudentsEnabled = false;
      try { io.emit('paintStudentEnable', { enabled: false }); } catch (_) {}
    }
    
    // Gửi danh sách học sinh hiện tại cho teacher
    socket.emit('studentList', students);
    // Gửi roster hiện tại nếu có
    try { socket.emit('rosterUpdated', rosterState); } catch (_) {}

    // DISABLED: ClassroomControl tạm vô hiệu để debug black screen
    // try {
    //   classroomControl.registerSocket(socket, currentLessonCode || '', { students, teacherSockets });
    // } catch (e) {
    //   console.log('⚠️ [ClassroomControl] Error registering teacher:', e.message);
    // }

    // Paint: let teacher know current student paint state
    try { socket.emit('paintStudentEnable', { enabled: !!paintStudentsEnabled }); } catch (_) {}

    // Mindmap interactive: let teacher know current state
    try { socket.emit('mindmapInteractiveState', { enabled: getMindmapInteractiveEnabled() }); } catch (_) {}

    // Chat: let teacher know current state
    try { socket.emit('chatEnableState', { enabled: getChatEnabled() }); } catch (_) {}
    
    // Broadcast thông báo có bài giảng mới cho học sinh CHƯA join hoặc join bài giảng KHÁC
    if (data.lessonPath) {
      console.log('📚 Thông báo bài giảng mới tới học sinh:', data.lessonTitle, '| Mã:', currentLessonCode);
      
      // Chỉ gửi lessonAvailable cho học sinh CHƯA join bài giảng này
      // Học sinh đã join đúng bài giảng sẽ không bị ảnh hưởng
      students.forEach(student => {
        if (student.id && student.joinedLessonPath !== currentLesson.path) {
          // Học sinh chưa join hoặc join bài khác - thông báo có bài mới
          try {
            io.to(student.id).emit('lessonAvailable', {
              lessonPath: currentLesson.path,
              lessonTitle: currentLesson.title,
              lessonCode: currentLessonCode,
              rev: currentLessonRev
            });
          } catch (_) {}
        }
      });

      // Chat: broadcast history for the current lesson
      const chatLessonKey = getChatLessonKey();
      // Chat: default lock for students on new/re-joined lesson
      setChatLockedState(chatLessonKey, true);
      io.emit('chatInit', {
        lessonPath: chatLessonKey,
        messages: buildChatInitMessagesForSocket(socket, chatLessonKey),
        locked: getChatLockedState(chatLessonKey)
      });
    }
    
    // Broadcast trạng thái hiện tại cho học sinh khi teacher kết nối lại
    console.log('📡 Broadcast trạng thái hiện tại cho tất cả học sinh:', currentSlide);
    const lessonFullPath = currentLesson?.path ? getLessonFullPathFromAnyPath(currentLesson.path) : null;
    if (lessonFullPath && isMasterSlide(lessonFullPath, currentSlide)) {
      broadcastToJoinedSockets('masterWaiting', { masterSlideNumber: currentSlide, gameType: getMasterSlideGameType(lessonFullPath, currentSlide) });
    } else {
      broadcastToJoinedSockets('syncSlide', buildSyncSlidePayload());
    }

      // Always broadcast mindmap reveal state for the newly selected slide
      io.emit('mindmapRevealState', {
        slideNumber: currentSlide,
        step: Number(mindmapRevealStateBySlide[String(currentSlide)]) || 0
      });

    // Send countdown timer state to teacher
    socket.emit('timerState', getCountdownPayload());

    // Chat: init history for teacher
    {
      const chatLessonKey = getChatLessonKey();
      setChatLockedState(chatLessonKey, true);
      socket.emit('chatInit', {
        lessonPath: chatLessonKey,
        messages: buildChatInitMessagesForSocket(socket, chatLessonKey),
        locked: getChatLockedState(chatLessonKey)
      });
    }

    // Send current wordcloud state
    socket.emit('quanTamInit', getQuanTamInitPayload());

    // Send current star vote state
    socket.emit('starVoteInit', getStarVoteInitPayload(lessonFullPath));

    // Send current mindmap reveal step for current slide
    socket.emit('mindmapRevealState', {
      slideNumber: currentSlide,
      step: Number(mindmapRevealStateBySlide[String(currentSlide)]) || 0
    });
    // Send current mindmap view (pan/zoom) for current slide if available
    try {
      const v = mindmapViewStateBySlide[String(currentSlide)];
      if (v && typeof v === 'object') {
        socket.emit('mindmapViewState', { slideNumber: currentSlide, view: v });
      }
    } catch {}
  });

  // Teacher broadcast bài giảng
  socket.on('broadcastLesson', (data) => {
    console.log('📚 Teacher broadcast bài giảng:', data.lessonTitle);

    if (data.lessonPath) {
      if (currentLesson?.path && currentLesson.path !== data.lessonPath) {
        finalizeScoreSession('lesson-changed');
        
        // Hủy token điều khiển cũ khi chuyển bài giảng
        if (currentControlToken) {
          console.log('🎮 [CONTROL] Hủy token cũ do chuyển bài giảng (broadcast)');
          controlTokens.delete(currentControlToken);
          currentControlToken = null;
        }
      }
      currentLesson = { path: data.lessonPath, title: data.lessonTitle };
      currentLessonRev = Date.now();
      saveCurrentLessonState();

      // Kick students whose class khối doesn't match this lesson's khối.
      kickStudentsMismatchedLessonKhoi();

      try {
        appendLessonActivityRecord(String(currentLesson.path), { kind: 'lessonBroadcast', lessonTitle: String(currentLesson.title || '') });
      } catch (_) {}
    }

    // Reset wordcloud state on new/broadcasted lesson
    quanTamStateBySlide = {};

    // Reset star vote state on new/broadcasted lesson
    starVoteStateBySlide = {};

    // Reset mindmap reveal state
    mindmapRevealStateBySlide = {};

    // Reset mindmap view state
    mindmapViewStateBySlide = {};

    // Thông báo cho học sinh đã join về bài giảng mới
    // KHÔNG broadcast loadLesson cho tất cả - học sinh chưa nhập mã sẽ không nhận được
    // Học sinh đã join bài cũ sẽ bị invalidate và cần nhập mã mới
    for (const st of students) {
      try {
        if (!st || !st.id || st.online === false) continue;
        const sock = io.sockets.sockets.get(st.id);
        if (!sock) continue;
        
        if (st.hasJoinedLesson && st.joinedLessonPath === data.lessonPath) {
          // Học sinh đã join bài giảng này → gửi loadLesson
          sock.emit('loadLesson', {
            lessonPath: data.lessonPath,
            lessonTitle: data.lessonTitle,
            rev: currentLessonRev
          });
        } else {
          // Học sinh chưa join hoặc join bài khác → thông báo cần nhập mã
          st.hasJoinedLesson = false;
          st.joinedLessonPath = null;
          sock.emit('lessonChanged', {
            message: 'Giáo viên đã chuyển bài giảng mới. Vui lòng nhập mã để tham gia.',
            lessonTitle: data.lessonTitle,
            newCode: currentLessonCode
          });
        }
      } catch (_) {}
    }

    // Chat: broadcast history for the current lesson
    {
      const chatLessonKey = getChatLessonKey();
      setChatLockedState(chatLessonKey, true);
      io.emit('chatInit', {
        lessonPath: chatLessonKey,
        messages: buildChatInitMessagesForSocket(socket, chatLessonKey),
        locked: getChatLockedState(chatLessonKey)
      });
    }
  });

  // Yêu cầu danh sách học sinh
  socket.on('requestStudentList', () => {
    console.log('📤 Teacher yêu cầu danh sách, gửi', students.length, 'học sinh');
    socket.emit('studentList', students);
  });

  socket.on('setRoster', (data) => {
    if (!isTeacherSocketId(socket.id)) return;
    try {
      const className = String(data?.className || '').trim();
      const names = Array.isArray(data?.names) ? data.names.map(n => String(n || '').trim()).filter(Boolean) : [];
      const roster = names.map((name, idx) => ({ id: idx + 1, name }));
      const groups = Array.isArray(data?.groups) ? data.groups : [];
      rosterState = { active: true, className, roster, groups };
      applyRosterToConnectedStudents();
      io.emit('rosterUpdated', rosterState);
      
      // Tự động tạo session history khi setRoster cho no-device mode
      if (names.length > 0 && currentLesson?.path) {
        const lessonPath = currentLesson.path;
        const lessonTitle = currentLesson.title || '';
        
        // Tạo session data
        const now = new Date();
        const timestamp = now.toISOString().replace(/[:.]/g, '-');
        const sessionId = `session_${timestamp}`;
        
        const hour = now.getHours();
        let sessionName = hour < 12 ? 'Tiết sáng' : (hour < 18 ? 'Tiết chiều' : 'Tiết tối');
        sessionName += ` - ${className || 'Lớp'} (${now.toLocaleDateString('vi-VN')})`;
        
        const sessionData = {
          sessionId,
          sessionName,
          lessonPath,
          lessonTitle,
          teachMode: 'no-device',
          className,
          createdAt: now.toISOString(),
          endedAt: null,
          students: names.map((name, idx) => {
            let groupName = null, groupIndex = null;
            for (let gi = 0; gi < groups.length; gi++) {
              if (groups[gi]?.members?.includes(name)) {
                groupName = groups[gi].name;
                groupIndex = gi;
                break;
              }
            }
            return { rosterId: idx, name, groupName, groupIndex, score: 0, correct: 0, wrong: 0, answers: {} };
          }),
          groups: groups.map((g, idx) => ({
            name: String(g?.name || `Nhóm ${idx + 1}`).trim(),
            members: Array.isArray(g?.members) ? g.members : [],
            score: 0
          }))
        };
        
        // Lưu file session
        try {
          const lessonDir = path.dirname(path.join(__dirname, lessonPath));
          const historyDir = path.join(lessonDir, 'history');
          if (!fs.existsSync(historyDir)) fs.mkdirSync(historyDir, { recursive: true });
          
          const sessionFile = path.join(historyDir, `${sessionId}.json`);
          fs.writeFileSync(sessionFile, JSON.stringify(sessionData, null, 2), 'utf8');
          
          global.currentTeachingSession = { sessionId, sessionFile, data: sessionData };
          console.log('✅ Đã tạo session từ setRoster:', sessionId);
        } catch (sessErr) {
          console.warn('⚠️ Không thể tạo session file:', sessErr.message);
        }
      }
    } catch (e) {
      console.warn('setRoster failed', e);
    }
  });

  socket.on('clearRoster', () => {
    if (!isTeacherSocketId(socket.id)) return;
    rosterState = { active: false, className: '', roster: [], groups: [] };
    noDeviceScores = {}; // Clear no-device scores
    try {
      students.forEach((s) => {
        if (!s) return;
        s.rosterId = null;
        if (s.id) io.to(s.id).emit('rosterAssigned', { roster_id: null });
      });
    } catch (_) {}
    try { io.to(teacherSocket).emit('rosterUpdated', rosterState); } catch (_) {}
  });

  // No-device mode: GV chấm điểm thủ công cho học sinh
  socket.on('adjustStudentScore', (data) => {
    if (!isTeacherSocketId(socket.id)) return;
    try {
      const name = String(data?.name || '').trim();
      const delta = Number(data?.delta) || 0;
      if (!name) return;
      const st = students.find(s => s.name === name);
      if (st) {
        st.score = Number(data?.score) || ((st.score || 0) + delta);
        st.correct = Number(data?.correct) || st.correct || 0;
        st.wrong = Number(data?.wrong) || st.wrong || 0;
        io.to(teacherSocket).emit('studentStatsUpdate', {
          name: st.name,
          score: st.score,
          correct: st.correct,
          wrong: st.wrong
        });
        // Notify student
        if (st.id) {
          io.to(st.id).emit('scoreTotalUpdate', { score: st.score });
        }
        // Propagate to group members
        if (st.isGroup && Array.isArray(st.groupMembers)) {
          st.groupMembers.forEach(memberInfo => {
            const memberName = String(memberInfo || '').replace(/\s*\(.*\)/, '').trim();
            if (!memberName) return;
            const member = students.find(s => s.name === memberName);
            if (!member) return;
            member.score = (member.score || 0) + delta;
            io.to(teacherSocket).emit('studentStatsUpdate', {
              name: member.name, score: member.score,
              correct: member.correct || 0, wrong: member.wrong || 0
            });
            if (member.id) io.to(member.id).emit('scoreTotalUpdate', { score: member.score });
          });
        }
      }
    } catch (e) {
      console.warn('adjustStudentScore failed', e);
    }
  });

  socket.on('noDeviceScoreUpdate', (data) => {
    if (!isTeacherSocketId(socket.id)) return;
    try {
      const rosterId = Number(data?.rosterId);
      const studentName = String(data?.studentName || '').trim();
      const score = Number(data?.score) || 0;
      const correct = Number(data?.correct) || 0;
      const wrong = Number(data?.wrong) || 0;
      const slideNumber = Number(data?.slideNumber) || 0;

      if (!Number.isFinite(rosterId) || rosterId <= 0) return;

      // Lưu điểm vào state
      noDeviceScores[rosterId] = { score, correct, wrong, studentName };

      // Trigger autosave để không mất điểm no-device
      scheduleAutosave();

      // Cập nhật vào session history nếu có
      if (global.currentTeachingSession?.data) {
        const sess = global.currentTeachingSession;
        const student = sess.data.students.find(s => s.rosterId === rosterId - 1 || s.name === studentName);
        if (student) {
          student.score = score;
          student.correct = correct;
          student.wrong = wrong;
          // Lưu lại file (debounced để tránh ghi quá nhiều)
          clearTimeout(global._sessionSaveTimer);
          global._sessionSaveTimer = setTimeout(() => {
            try {
              fs.writeFileSync(sess.sessionFile, JSON.stringify(sess.data, null, 2), 'utf8');
            } catch (_) {}
          }, 1000);
        }
      }

      // Append audit trail
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) {
        appendSubmissionAuditRecord(lp, {
          kind: 'noDeviceScore',
          lessonPath: lp,
          slideNumber,
          studentName,
          rosterId,
          score,
          correct,
          wrong,
          submittedAt: new Date().toISOString(),
          source: { type: 'teacher-manual' }
        });
      }

      console.log(`📝 [NO-DEVICE] Score update: ${studentName} (ID: ${rosterId}) = ${score} điểm`);
    } catch (e) {
      console.warn('noDeviceScoreUpdate failed', e);
    }
  });

  // Request no-device scores init
  socket.on('requestNoDeviceScores', () => {
    if (!isTeacherSocketId(socket.id)) return;
    socket.emit('noDeviceScoresInit', { scores: noDeviceScores });
  });

  // Student yêu cầu bài giảng hiện tại khi kết nối
  socket.on('requestCurrentLesson', () => {
    if (currentLesson && currentLesson.path) {
      console.log('📚 Gửi bài giảng hiện tại cho socket:', currentLesson.title);
      socket.emit('loadLesson', {
        lessonPath: currentLesson.path,
        lessonTitle: currentLesson.title,
        rev: currentLessonRev
      });
      // Gửi slide hiện tại để học sinh đồng bộ ngay
      // if (currentSlide > 0) {
      //   console.log('📡 Gửi syncSlide cho socket - slide:', currentSlide);
      //   socket.emit('syncSlide', buildSyncSlidePayload());
      // }
    }
  });

  // Học sinh kết nối
  socket.on('joinStudent', (data) => {
    const displayInfo = data.isGroup 
      ? `${data.name} (Nhóm: ${data.groupMembers.join(', ')})`
      : `${data.name} - ${data.class}`;
    const avatarSelection = resolveStudentAvatarSelection(data?.avatarFileName);
    
    console.log('👨‍🎓 HỌC SINH KẾT NỐI:', displayInfo);
    
    // Kiểm tra mã phòng/mã bài giảng
    const studentCode = String(data.roomCode || '').trim().toUpperCase();
    const lessonCode = String(currentLessonCode || '').trim().toUpperCase();
    
    console.log('🔑 [DEBUG] studentCode từ client:', JSON.stringify(studentCode));
    console.log('🔑 [DEBUG] lessonCode trên server:', JSON.stringify(lessonCode));
    
    // Lấy roomCode của giáo viên từ roomManager (nếu có)
    let teacherRoomCode = '';
    try {
      const rooms = roomManager.getActiveRooms();
      console.log('🔑 [DEBUG] Rooms từ roomManager:', rooms.length);
      if (rooms.length === 1) {
        teacherRoomCode = String(rooms[0].roomCode || '').trim().toUpperCase();
        console.log('🔑 [DEBUG] teacherRoomCode:', JSON.stringify(teacherRoomCode));
      }
    } catch (_) {}
    
    // Kiểm tra mã hợp lệ: khớp với lessonCode HOẶC teacherRoomCode
    let hasValidCode = false;
    
    // Xác định xem server có mã nào để validate không
    const hasServerCode = !!(lessonCode || teacherRoomCode);
    
    if (studentCode) {
      if (lessonCode && studentCode === lessonCode) {
        hasValidCode = true;
        console.log(`✅ Mã bài giảng khớp: ${studentCode}`);
      } else if (teacherRoomCode && studentCode === teacherRoomCode) {
        hasValidCode = true;
        console.log(`✅ Mã phòng giáo viên khớp: ${studentCode}`);
      } else if (hasServerCode) {
        // Có mã server nhưng học sinh nhập sai → reject
        console.log(`❌ Mã không khớp: nhập "${studentCode}", lessonCode="${lessonCode}", roomCode="${teacherRoomCode}"`);
        socket.emit('loginError', {
          message: 'Mã bài giảng không đúng. Vui lòng kiểm tra lại mã.'
        });
        return;
      } else {
        // Server chưa có mã nào → yêu cầu nhập lại khi có bài giảng
        console.log(`⚠️ Server chưa có bài giảng đang hoạt động, từ chối mã "${studentCode}"`);
        socket.emit('noActiveLesson', { message: 'Chưa có bài giảng nào đang hoạt động. Vui lòng chờ giáo viên mở bài giảng.' });
        return;
      }
    } else if (!hasServerCode) {
      // Học sinh không gửi mã và server cũng chưa có mã → từ chối
      console.log(`⚠️ Không có mã bài giảng và server chưa có bài giảng hoạt động`);
      socket.emit('noActiveLesson', { message: 'Chưa có bài giảng nào đang hoạt động. Vui lòng nhập mã bài giảng.' });
      return;
    } else {
      // Học sinh KHÔNG gửi mã nhưng server CÓ bài giảng → yêu cầu nhập mã
      console.log(`⚠️ Học sinh không gửi mã, server có bài giảng đang hoạt động`);
      socket.emit('noActiveLesson', { message: 'Vui lòng nhập mã bài giảng để tham gia.' });
      return;
    }
    
    console.log('🔑 [DEBUG] hasValidCode:', hasValidCode, '| hasServerCode:', hasServerCode);
    
    // Đánh dấu học sinh đã join thành công nếu có mã đúng
    const hasValidRoomCode = hasValidCode;

    // Trap: reject login if student's class khối doesn't match current lesson khối.
    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      const lt = currentLesson?.title ? String(currentLesson.title) : '';
      const lessonKhoi = parseKhoiFromLessonPathOrTitle(lp, lt);
      const studentKhoi = parseKhoiFromStudentClass(data?.class);
      if (lessonKhoi && studentKhoi && lessonKhoi !== studentKhoi) {
        socket.emit('loginError', {
          message: `Bài giảng hiện tại dành cho Khối ${lessonKhoi}. Bạn đang đăng nhập lớp "${String(data?.class || '')}" nên không thể vào. Vui lòng đăng nhập đúng khối.`
        });
        return;
      }
    } catch (_) {}
    
    // Kiểm tra mật khẩu học sinh (nếu học sinh có trong danh sách và có mật khẩu)
    // Skip nếu đang reconnect (đã validate trước đó)
    if (!data.isGroup && !data.isReconnecting) {
      const pwdCheck = validateStudentPassword(data.name, data.class, data.password);
      if (!pwdCheck.valid) {
        socket.emit('loginError', {
          message: pwdCheck.error || 'Sai mật khẩu',
          requirePassword: pwdCheck.requirePassword
        });
        console.log(`🔐 Học sinh "${data.name}" nhập sai mật khẩu`);
        return;
      }
    }
    
    // Hàm kiểm tra tên có tồn tại không (cả cá nhân và trong nhóm)
    const checkNameExists = (nameToCheck) => {
      // Kiểm tra trong danh sách cá nhân
      const individualExists = students.find(s => s.name === nameToCheck);
      if (individualExists) {
        return { exists: true, type: 'individual', in: individualExists.name, student: individualExists };
      }
      
      // Kiểm tra trong các nhóm
      for (const student of students) {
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
    };
    
    // Nếu đăng nhập NHÓM: kiểm tra tên nhóm và từng thành viên
    if (data.isGroup && data.groupMembers && data.groupMembers.length > 0) {
      // Kiểm tra tên nhóm
      const groupCheck = checkNameExists(data.name);
      if (groupCheck.exists) {
        // Nếu nhóm đã có nhưng đang offline -> reconnect
        if (groupCheck.student && groupCheck.student.online === false && groupCheck.student.isGroup) {
          // Kiểm tra mã bài giảng khi reconnect
          if (!hasValidRoomCode && hasServerCode) {
            console.log(`⚠️ Nhóm "${data.name}" reconnect nhưng mã không khớp với bài giảng hiện tại`);
            socket.emit('noActiveLesson', { message: 'Bài giảng đã thay đổi. Vui lòng nhập mã mới.' });
            return;
          }
          
          groupCheck.student.id = socket.id;
          groupCheck.student.online = true;
          groupCheck.student.lastSeen = new Date().toISOString();
          groupCheck.student.avatarFileName = avatarSelection.fileName;
          groupCheck.student.avatarUrl = avatarSelection.url;

          // gửi bài giảng/slide hiện tại (chỉ khi mã khớp)
          if (currentLesson && hasValidRoomCode) {
            socket.emit('loadLesson', { lessonPath: currentLesson.path, lessonTitle: currentLesson.title, rev: currentLessonRev });
          } else if (!currentLesson) {
            socket.emit('noActiveLesson', { message: 'Chưa có bài giảng nào đang hoạt động.' });
            return;
          }
          const lessonFullPath = currentLesson?.path ? getLessonFullPathFromAnyPath(currentLesson.path) : null;
          if (lessonFullPath && isMasterSlide(lessonFullPath, currentSlide)) {
            if (masterGame && masterGame.started && Number(masterGame.masterSlideNumber) === Number(currentSlide)) {
              const st = ensureMasterPlayerState(data.name);
              socket.emit('masterStart', {
                masterSlideNumber: currentSlide,
                totalQuestions: masterGame.childSlideNumbers.length,
                nextSlideNumber: st?.current || null
              });
            } else {
              socket.emit('masterWaiting', { masterSlideNumber: currentSlide });
            }
          } else {
            socket.emit('syncSlide', buildSyncSlidePayload());
          }

          if (teacherSocket) {
            io.to(teacherSocket).emit('studentList', students);
          }
          console.log(`🔁 Nhóm "${data.name}" reconnect`);
          return;
        }

        // Nếu trùng tên nhóm đang online: báo "đã đăng nhập ở thiết bị khác"
        if (groupCheck.student && groupCheck.student.isGroup && groupCheck.student.online !== false) {
          console.log(`⚠️ Nhóm "${data.name}" đã đăng nhập ở thiết bị khác`);
          socket.emit('loginError', {
            message: `Nhóm "${data.name}" đã đăng nhập ở thiết bị khác (vị trí khác). Không thể đăng nhập thêm với tên này.`
          });
          return;
        }

        console.log(`⚠️ Tên nhóm "${data.name}" đã được sử dụng!`);
        socket.emit('loginError', {
          message: `Tên nhóm "${data.name}" đã được sử dụng. Vui lòng chọn tên khác.`
        });
        return;
      }
      
      // Kiểm tra từng thành viên
      for (const memberInfo of data.groupMembers) {
        const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
        const memberCheck = checkNameExists(memberName);
        
        if (memberCheck.exists) {
          const location = memberCheck.type === 'individual' 
            ? 'đã đăng nhập cá nhân' 
            : `đã có trong nhóm "${memberCheck.in}"`;
          
          console.log(`⚠️ Thành viên "${memberName}" ${location}`);
          socket.emit('loginError', { 
            message: `Thành viên "${memberName}" ${location}. Vui lòng kiểm tra lại danh sách nhóm.`
          });
          return;
        }
      }
    } else {
      // Nếu đăng nhập CÁ NHÂN: kiểm tra tên
      const nameCheck = checkNameExists(data.name);
      if (nameCheck.exists) {
        // Nếu đã có nhưng offline -> reconnect
        if (nameCheck.student && nameCheck.student.online === false && !nameCheck.student.isGroup) {
          // Kiểm tra mã bài giảng khi reconnect
          if (!hasValidRoomCode && hasServerCode) {
            console.log(`⚠️ Học sinh "${data.name}" reconnect nhưng mã không khớp với bài giảng hiện tại`);
            socket.emit('noActiveLesson', { message: 'Bài giảng đã thay đổi. Vui lòng nhập mã mới.' });
            return;
          }
          
          nameCheck.student.id = socket.id;
          nameCheck.student.online = true;
          nameCheck.student.lastSeen = new Date().toISOString();
          nameCheck.student.avatarFileName = avatarSelection.fileName;
          nameCheck.student.avatarUrl = avatarSelection.url;
          // Cập nhật trạng thái join lesson khi reconnect
          nameCheck.student.hasJoinedLesson = hasValidRoomCode;
          nameCheck.student.joinedLessonPath = hasValidRoomCode && currentLesson ? currentLesson.path : null;

          // Gửi bài giảng (chỉ khi mã khớp)
          if (currentLesson && hasValidRoomCode) {
            socket.emit('loadLesson', { lessonPath: currentLesson.path, lessonTitle: currentLesson.title, rev: currentLessonRev });
          } else if (!currentLesson) {
            socket.emit('noActiveLesson', { message: 'Chưa có bài giảng nào đang hoạt động.' });
            return;
          }
          const lessonFullPath = currentLesson?.path ? getLessonFullPathFromAnyPath(currentLesson.path) : null;
          if (lessonFullPath && isMasterSlide(lessonFullPath, currentSlide)) {
            if (masterGame && masterGame.started && Number(masterGame.masterSlideNumber) === Number(currentSlide)) {
              const st = ensureMasterPlayerState(data.name);
              socket.emit('masterStart', {
                masterSlideNumber: currentSlide,
                totalQuestions: masterGame.childSlideNumbers.length,
                nextSlideNumber: st?.current || null
              });
            } else {
              socket.emit('masterWaiting', { masterSlideNumber: currentSlide, gameType: getMasterSlideGameType(lessonFullPath, currentSlide), gameType: getMasterSlideGameType(lessonFullPath, currentSlide) });
            }
          } else {
            socket.emit('syncSlide', buildSyncSlidePayload());
          }

          if (teacherSocket) {
            io.to(teacherSocket).emit('studentList', students);
          }
          console.log(`🔁 Học sinh "${data.name}" reconnect`);
          return;
        }

        // Trùng tên cá nhân đang online
        if (nameCheck.type === 'individual' && nameCheck.student && nameCheck.student.online !== false) {
          // Nếu đây là reconnect (reload trang sau khi nhập mã bài giảng) → kick socket cũ, cho socket mới vào
          if (data.isReconnecting === true) {
            console.log(`🔄 Reconnect: Kick socket cũ của "${data.name}" và cho socket mới vào`);
            const oldSocketId = nameCheck.student.id;
            // Cập nhật socket id mới
            nameCheck.student.id = socket.id;
            nameCheck.student.online = true;
            nameCheck.student.lastSeen = new Date().toISOString();
            nameCheck.student.avatarFileName = avatarSelection.fileName;
            nameCheck.student.avatarUrl = avatarSelection.url;
            nameCheck.student.hasJoinedLesson = !!data.hasJoinedLesson;
            nameCheck.student.joinedLessonPath = data.joinedLessonPath || null;
            
            // Disconnect socket cũ nếu còn tồn tại
            try {
              const oldSocket = io.sockets.sockets.get(oldSocketId);
              if (oldSocket) {
                oldSocket.disconnect(true);
              }
            } catch (_) {}
            
            // Kiểm tra mã bài giảng có khớp không khi reconnect
            if (!hasValidRoomCode && hasServerCode) {
              // Mã không khớp với bài giảng hiện tại → yêu cầu nhập lại
              console.log(`⚠️ Reconnect nhưng mã "${studentCode}" không khớp với bài giảng hiện tại`);
              socket.emit('noActiveLesson', { message: 'Bài giảng đã thay đổi. Vui lòng nhập mã mới.' });
              return;
            }
            
            // Gửi bài giảng hiện tại nếu mã khớp
            if (currentLesson && hasValidRoomCode) {
              socket.emit('loadLesson', { lessonPath: currentLesson.path, lessonTitle: currentLesson.title, rev: currentLessonRev });
            } else if (!currentLesson) {
              socket.emit('noActiveLesson', { message: 'Chưa có bài giảng nào đang hoạt động.' });
              return;
            }
            socket.emit('syncSlide', buildSyncSlidePayload());
            
            if (teacherSocket) {
              io.to(teacherSocket).emit('studentList', students);
            }
            return;
          }
          
          console.log(`⚠️ Học sinh "${data.name}" đã đăng nhập ở thiết bị khác`);
          socket.emit('loginError', {
            message: `Tên "${data.name}" đã đăng nhập ở thiết bị khác (vị trí khác). Không thể đăng nhập thêm với tên này.`
          });
          return;
        }

        const location = nameCheck.type === 'individual'
          ? 'đã đăng nhập cá nhân'
          : `đã có trong nhóm "${nameCheck.in}"`;

        console.log(`⚠️ Học sinh "${data.name}" ${location}`);
        socket.emit('loginError', {
          message: `Tên "${data.name}" ${location}. Vui lòng chọn tên khác.`
        });
        return;
      }
    }
    
    // Thêm học sinh vào danh sách với stats
    // Nếu reconnect và client có hasJoinedLesson = true, kiểm tra bài giảng có khớp không
    let hasJoined = hasValidRoomCode; // Đánh dấu đã join nếu nhập đúng mã
    let joinedPath = hasValidRoomCode && currentLesson ? currentLesson.path : null;
    
    if (data.isReconnecting && data.hasJoinedLesson && data.joinedLessonPath) {
      // Chỉ giữ hasJoinedLesson nếu bài giảng khớp với bài hiện tại
      if (currentLesson && data.joinedLessonPath === currentLesson.path) {
        hasJoined = true;
        joinedPath = data.joinedLessonPath;
      }
    }
    const student = { 
      id: socket.id, 
      name: data.name, 
      class: data.class,
      avatarFileName: avatarSelection.fileName,
      avatarUrl: avatarSelection.url,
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
    try {
      if (student.hasJoinedLesson && student.joinedLessonPath) {
        appendLessonActivityRecord(String(student.joinedLessonPath), {
          kind: 'studentJoin',
          studentName: student.name,
          className: student.class || '',
          isGroup: !!student.isGroup,
          groupMembersCount: Array.isArray(student.groupMembers) ? student.groupMembers.length : 0,
          source: 'joinStudent'
        });
      }
    } catch (_) {}
    // Assign roster id if applicable
    try {
      if (rosterState && rosterState.active && Array.isArray(rosterState.roster) && !student.isGroup) {
        const key = normalizeRosterNameKey(student.name);
        const hit = rosterState.roster.find(r => normalizeRosterNameKey(r.name) === key);
        if (hit) {
          student.rosterId = hit.id;
          socket.emit('rosterAssigned', { roster_id: hit.id });
        }
      }
    } catch (_) {}
    students.push(student);
    
    console.log('✅ Đã thêm vào danh sách. Tổng:', students.length);
    console.log('📋 Danh sách:', students.map(s => s.name).join(', '));
    console.log('🔑 [DEBUG] Student hasJoinedLesson:', student.hasJoinedLesson, 'joinedLessonPath:', student.joinedLessonPath);
    
    // Gửi bài giảng hiện tại cho học sinh mới (chỉ khi mã khớp)
    console.log('💾 currentLesson:', currentLesson, '| hasJoined:', hasJoined);
    if (currentLesson && hasJoined) {
      console.log('📚 Gửi bài giảng hiện tại cho học sinh mới:', currentLesson.title);
      socket.emit('loadLesson', {
        lessonPath: currentLesson.path,
        lessonTitle: currentLesson.title,
        rev: currentLessonRev
      });
    } else if (!currentLesson) {
      console.log('⚠️ Không có thông tin bài giảng hiện tại để gửi cho student');
    } else {
      console.log('⚠️ Học sinh chưa có mã hợp lệ, không gửi loadLesson');
    }
    
    // Gửi trạng thái hiện tại cho học sinh mới
    const lessonFullPath = currentLesson?.path ? getLessonFullPathFromAnyPath(currentLesson.path) : null;
    if (lessonFullPath && isMasterSlide(lessonFullPath, currentSlide)) {
      if (masterGame && masterGame.started && Number(masterGame.masterSlideNumber) === Number(currentSlide)) {
        const st = ensureMasterPlayerState(data.name);
        socket.emit('masterStart', {
          masterSlideNumber: currentSlide,
          totalQuestions: masterGame.childSlideNumbers.length,
          nextSlideNumber: st?.current || null
        });
      } else {
        socket.emit('masterWaiting', { masterSlideNumber: currentSlide, gameType: getMasterSlideGameType(lessonFullPath, currentSlide) });
      }
    } else {
      socket.emit('syncSlide', buildSyncSlidePayload());
    }

    // Send countdown timer state to the student
    socket.emit('timerState', getCountdownPayload());

    // Send current wordcloud state
    socket.emit('quanTamInit', getQuanTamInitPayload());

    // Send current star vote state
    socket.emit('starVoteInit', getStarVoteInitPayload(lessonFullPath));

    // Send current mindmap reveal step for current slide
    socket.emit('mindmapRevealState', {
      slideNumber: currentSlide,
      step: Number(mindmapRevealStateBySlide[String(currentSlide)]) || 0
    });

    // Paint: push current enable state to the newly joined student
    try { socket.emit('paintStudentEnable', { enabled: !!paintStudentsEnabled }); } catch (_) {}

    // Join lock: push current lock state to the newly joined student
    try { socket.emit('lesson:joinLockStatus', { locked: !!lessonJoinLocked }); } catch (_) {}

    // Mindmap interactive: push current enable state to the newly joined student
    try { socket.emit('mindmapInteractiveState', { enabled: getMindmapInteractiveEnabled() }); } catch (_) {}

    // Chat: push current enable state to the newly joined student
    try { socket.emit('chatEnableState', { enabled: getChatEnabled() }); } catch (_) {}

    // Video sync: push current video state to the newly joined student
    try {
      if (currentVideoSyncState) {
        socket.emit('media:video:sync', currentVideoSyncState);
      }
    } catch (_) {}

    // YouTube sync: push current YouTube state to the newly joined student
    try {
      if (currentYoutubeSyncState) {
        socket.emit('media:youtube:sync', currentYoutubeSyncState);
      }
    } catch (_) {}

    // Mindmap view state: push current mindmap view to the newly joined student
    try {
      const v = mindmapViewStateBySlide[String(currentSlide)];
      if (v && typeof v === 'object') {
        socket.emit('mindmapViewState', { slideNumber: currentSlide, view: v });
      }
    } catch (_) {}

    // SlideInfor drag state: push current drag positions to the newly joined student
    try {
      const dragState = slideInforDragStateBySlide[String(currentSlide)];
      if (dragState && typeof dragState === 'object') {
        for (const [elId, pos] of Object.entries(dragState)) {
          socket.emit('slideInforDragSync', {
            slideNumber: currentSlide,
            elId,
            x: pos.x,
            y: pos.y
          });
        }
      }
    } catch (_) {}

    // SlideInfor page index: push current page to the newly joined student
    try {
      const pageIndex = infoPageIndexBySlide[String(currentSlide)];
      if (Number.isFinite(pageIndex) && pageIndex >= 0) {
        socket.emit('infoPageSync', { slideNumber: currentSlide, pageIndex });
      }
    } catch (_) {}

    // Peergrade popup: push current open popup state to the newly joined student
    try {
      if (currentPeergradePopupState && currentPeergradePopupState.open) {
        socket.emit('peergradePopupOpen', currentPeergradePopupState);
      }
    } catch (_) {}
    
    // Gửi cho teacher nếu có
    if (teacherSocket) {
      console.log('📤 Gửi cập nhật cho teacher:', teacherSocket);
      io.to(teacherSocket).emit('studentJoined', {
        name: data.name,
        class: data.class,
        avatarFileName: student.avatarFileName || '',
        avatarUrl: student.avatarUrl || '',
        isGroup: data.isGroup || false,
        groupMembers: data.groupMembers || [],
        score: 0,
        correct: 0,
        wrong: 0,
        hasJoinedLesson: student.hasJoinedLesson || false,
        joinedLessonPath: student.joinedLessonPath || null
      });
      io.to(teacherSocket).emit('studentList', students);
    } else {
      console.log('⚠️ Chưa có teacher kết nối');
    }

    // Classroom Control cho học sinh - tạm disable để debug
    // try {
    //   classroomControl.registerSocket(socket, currentLessonCode || '', { students, teacherSockets });
    // } catch (e) {
    //   console.log('⚠️ [ClassroomControl] Error registering student:', e.message);
    // }

    // Chat: init history for the newly joined student
    {
      const chatLessonKey = getChatLessonKey();
      socket.emit('chatInit', {
        lessonPath: chatLessonKey,
        messages: buildChatInitMessagesForSocket(socket, chatLessonKey),
        locked: getChatLockedState(chatLessonKey)
      });
    }
  });

  socket.on('updateStudentAvatar', (data) => {
    const student = students.find((s) => s.id === socket.id);
    if (!student) return;

    const avatarSelection = resolveStudentAvatarSelection(data?.avatarFileName);
    student.avatarFileName = avatarSelection.fileName;
    student.avatarUrl = avatarSelection.url;

    socket.emit('studentAvatarUpdated', {
      avatarFileName: student.avatarFileName || '',
      avatarUrl: student.avatarUrl || ''
    });

    if (teacherSocket) {
      io.to(teacherSocket).emit('studentList', students);
    }
  });

  // ===== HỌC SINH YÊU CẦU THAM GIA BÀI GIẢNG (cần GV duyệt) =====
  socket.on('student:requestJoin', (data) => {
    console.log('📥 student:requestJoin from', data?.name);
    if (!currentLesson || !currentLessonCode) {
      socket.emit('student:joinResult', { approved: false, message: 'Chưa có bài giảng nào đang hoạt động.' });
      return;
    }
    if (lessonJoinLocked) {
      socket.emit('student:joinResult', { approved: false, message: 'Giáo viên đã khóa tham gia.' });
      return;
    }
    const requestId = Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    pendingJoinRequests.set(requestId, {
      socketId: socket.id,
      name: data.name,
      class: data.class || '',
      isGroup: data.isGroup || false,
      groupMembers: data.groupMembers || [],
      password: data.password || '',
      timestamp: Date.now()
    });
    // Gửi cho giáo viên popup duyệt
    if (teacherSocket) {
      io.to(teacherSocket).emit('teacher:joinRequest', {
        requestId,
        name: data.name,
        class: data.class || '',
        isGroup: data.isGroup || false,
        groupMembers: data.groupMembers || [],
        lessonTitle: currentLesson.title
      });
    } else {
      socket.emit('student:joinResult', { approved: false, message: 'Giáo viên chưa kết nối.' });
      pendingJoinRequests.delete(requestId);
    }
    // Timeout 60s
    setTimeout(() => {
      if (pendingJoinRequests.has(requestId)) {
        const req = pendingJoinRequests.get(requestId);
        pendingJoinRequests.delete(requestId);
        try { io.to(req.socketId).emit('student:joinResult', { approved: false, message: 'Hết thời gian chờ duyệt.' }); } catch (_) {}
      }
    }, 60000);
  });

  // ===== GIÁO VIÊN DUYỆT/TỪ CHỐI HỌC SINH =====
  socket.on('teacher:approveJoin', (data) => {
    const isTeacher = (socket.id === teacherSocket) || (typeof teacherSockets?.has === 'function' && teacherSockets.has(socket.id));
    if (!isTeacher) return;
    const { requestId, approved } = data || {};
    const req = pendingJoinRequests.get(requestId);
    if (!req) return;
    pendingJoinRequests.delete(requestId);
    if (approved) {
      // Emit joinResult approved + gửi mã bài giảng để client tự join
      try {
        io.to(req.socketId).emit('student:joinResult', {
          approved: true,
          lessonCode: currentLessonCode,
          lessonPath: currentLesson?.path,
          lessonTitle: currentLesson?.title,
          rev: currentLessonRev,
          message: 'Giáo viên đã chấp nhận!'
        });
      } catch (_) {}
    } else {
      try {
        io.to(req.socketId).emit('student:joinResult', { approved: false, message: 'Giáo viên đã từ chối.' });
      } catch (_) {}
    }
  });

  // ===== GIÁO VIÊN KHÓA/MỞ THAM GIA =====
  socket.on('teacher:toggleJoinLock', (data) => {
    const isTeacher = (socket.id === teacherSocket) || (typeof teacherSockets?.has === 'function' && teacherSockets.has(socket.id));
    if (!isTeacher) return;
    lessonJoinLocked = !!data?.locked;
    console.log('🔒 [teacher] Join lock:', lessonJoinLocked);
    // Broadcast cho tất cả học sinh
    io.emit('lesson:joinLockStatus', { locked: lessonJoinLocked });
    // Confirm cho teacher
    socket.emit('teacher:joinLockUpdated', { locked: lessonJoinLocked });
  });

  // ===== HỌC SINH XÁC NHẬN ĐÃ JOIN BÀI GIẢNG =====
  socket.on('studentJoinedLesson', (data) => {
    console.log('📥 studentJoinedLesson from socket:', socket.id, data);
    const student = students.find(s => s.id === socket.id);
    if (!student) {
      console.log('⚠️ Không tìm thấy student với socket.id:', socket.id);
      console.log('📋 Danh sách students:', students.map(s => ({ name: s.name, id: s.id })));
      return;
    }
    student.hasJoinedLesson = true;
    student.joinedLessonPath = data.lessonPath || null;
    console.log(`✅ Học sinh "${student.name}" đã join bài giảng:`, data.lessonPath);
    try {
      if (student.joinedLessonPath) {
        appendLessonActivityRecord(String(student.joinedLessonPath), {
          kind: 'studentJoin',
          studentName: student.name,
          className: student.class || '',
          isGroup: !!student.isGroup,
          groupMembersCount: Array.isArray(student.groupMembers) ? student.groupMembers.length : 0,
          source: 'studentJoinedLesson'
        });
      }
    } catch (_) {}
    
    // Thêm học sinh vào session (chế độ có thiết bị)
    if (global.currentTeachingSession && global.currentTeachingSession.data) {
      const sess = global.currentTeachingSession.data;
      if (sess.teachMode === 'device') {
        const exists = sess.students.find(s => s.name === student.name);
        if (!exists) {
          sess.students.push({
            rosterId: sess.students.length,
            name: student.name,
            groupName: null,
            groupIndex: null,
            score: 0,
            correct: 0,
            wrong: 0,
            answers: {},
            socketId: socket.id,
            joinedAt: new Date().toISOString()
          });
          // Lưu file
          fs.writeFileSync(global.currentTeachingSession.sessionFile, JSON.stringify(sess, null, 2), 'utf8');
          console.log(`📝 Đã thêm "${student.name}" vào session`);
        }
      }
    }
    
    // Cập nhật danh sách cho giáo viên
    if (teacherSocket) {
      // Gửi thông báo học sinh đã join (hasJoinedLesson = true)
      io.to(teacherSocket).emit('studentJoined', {
        name: student.name,
        class: student.class || '',
        avatarFileName: student.avatarFileName || '',
        avatarUrl: student.avatarUrl || '',
        isGroup: student.isGroup || false,
        groupMembers: student.groupMembers || [],
        score: student.score || 0,
        correct: student.correct || 0,
        wrong: student.wrong || 0,
        hasJoinedLesson: true,
        joinedLessonPath: data.lessonPath || null
      });
      io.to(teacherSocket).emit('studentList', students);
    }
    
    // Gửi bài giảng và trạng thái hiện tại cho học sinh
    if (currentLesson) {
      socket.emit('loadLesson', {
        lessonPath: currentLesson.path,
        lessonTitle: currentLesson.title,
        rev: currentLessonRev
      });
      
      // Gửi trạng thái slide hiện tại
      const lessonFullPath = currentLesson.path ? getLessonFullPathFromAnyPath(currentLesson.path) : null;
      if (lessonFullPath && isMasterSlide(lessonFullPath, currentSlide)) {
        if (masterGame && masterGame.started && Number(masterGame.masterSlideNumber) === Number(currentSlide)) {
          const st = ensureMasterPlayerState(student.name);
          socket.emit('masterStart', {
            masterSlideNumber: currentSlide,
            totalQuestions: masterGame.childSlideNumbers.length,
            nextSlideNumber: st?.current || null
          });
        } else {
          socket.emit('masterWaiting', { masterSlideNumber: currentSlide, gameType: getMasterSlideGameType(lessonFullPath, currentSlide) });
        }
      } else {
        socket.emit('syncSlide', buildSyncSlidePayload());
      }
      
      // Gửi các trạng thái đồng bộ khác
      socket.emit('timerState', getCountdownPayload());
      try { if (currentVideoSyncState) socket.emit('media:video:sync', currentVideoSyncState); } catch (_) {}
      try { if (currentYoutubeSyncState) socket.emit('media:youtube:sync', currentYoutubeSyncState); } catch (_) {}
      try { socket.emit('paintStudentEnable', { enabled: !!paintStudentsEnabled }); } catch (_) {}
      try { socket.emit('mindmapInteractiveState', { enabled: getMindmapInteractiveEnabled() }); } catch (_) {}
      try { socket.emit('chatEnableState', { enabled: getChatEnabled() }); } catch (_) {}
      socket.emit('mindmapRevealState', { slideNumber: currentSlide, step: Number(mindmapRevealStateBySlide[String(currentSlide)]) || 0 });
    }
  });

  // ===== HỌC SINH THOÁT BÀI GIẢNG (NHƯNG VẪN ONLINE) =====
  socket.on('leaveLesson', () => {
    const student = students.find(s => s.id === socket.id);
    if (student) {
      const oldPath = student.joinedLessonPath;
      student.hasJoinedLesson = false;
      student.joinedLessonPath = null;
      
      console.log(`🚪 Học sinh "${student.name}" thoát bài giảng: ${oldPath}`);
      
      // Cập nhật danh sách cho giáo viên
      if (teacherSocket) {
        io.to(teacherSocket).emit('studentList', students);
      }
    }
  });

  // ===== HỌC SINH ĐĂNG XUẤT =====
  socket.on('studentLogout', (data) => {
    console.log('📥 studentLogout:', data);
    const studentIndex = students.findIndex(s => s.id === socket.id);
    if (studentIndex !== -1) {
      const removed = students[studentIndex];
      console.log(`🚪 Học sinh "${removed.name}" đã đăng xuất`);
      
      // Xóa học sinh khỏi danh sách
      students.splice(studentIndex, 1);
      
      // Cập nhật danh sách cho giáo viên
      if (teacherSocket) {
        io.to(teacherSocket).emit('studentList', students);
        io.to(teacherSocket).emit('studentLeft', { name: removed.name, totalStudents: students.length });
      }
    } else {
      console.log('⚠️ Không tìm thấy học sinh để xóa, socket.id:', socket.id);
    }
  });

  // ===== GIÁO VIÊN XÓA HỌC SINH KHỎI BÀI GIẢNG =====
  socket.on('removeStudentFromLesson', (data) => {
    if (!isTeacherSocketId(socket.id)) return;
    
    const studentName = data?.name;
    if (!studentName) return;
    
    const student = students.find(s => s.name === studentName);
    if (student) {
      console.log(`🗑️ Giáo viên xóa học sinh "${studentName}" khỏi bài giảng`);
      
      // Reset trạng thái tham gia bài giảng
      student.hasJoinedLesson = false;
      student.joinedLessonPath = null;
      
      // Thông báo cho học sinh đó (nếu đang online)
      if (student.id) {
        io.to(student.id).emit('removedFromLesson', {
          message: 'Giáo viên đã xóa bạn khỏi bài giảng. Vui lòng nhập lại mã bài giảng.'
        });
      }
      
      // Cập nhật danh sách cho giáo viên
      io.to(teacherSocket).emit('studentList', students);
    }
  });

  // ===== CHAT =====
  socket.on('chatRequestInit', () => {
    const chatLessonKey = getChatLessonKey();
    socket.emit('chatInit', {
      lessonPath: chatLessonKey,
      messages: buildChatInitMessagesForSocket(socket, chatLessonKey),
      locked: getChatLockedState(chatLessonKey)
    });
  });

  socket.on('chatLockSet', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      const chatLessonKey = getChatLessonKey();
      const locked = (typeof data?.locked === 'boolean') ? data.locked : true;
      setChatLockedState(chatLessonKey, locked);
      io.emit('chatLockState', { lessonPath: chatLessonKey, locked: getChatLockedState(chatLessonKey) });
    } catch (_) {}
  });

  // ===== MINDMAP INTERACTIVE TOGGLE (teacher controls student button) =====
  socket.on('mindmapInteractiveToggle', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      const enabled = (typeof data?.enabled === 'boolean') ? data.enabled : false;
      setMindmapInteractiveEnabled(enabled);
      io.emit('mindmapInteractiveState', { enabled: getMindmapInteractiveEnabled() });
      console.log('?? Mindmap interactive:', enabled ? 'enabled' : 'disabled');
    } catch (_) {}
  });

  // ===== CHAT ENABLE TOGGLE (teacher controls student chat button) =====
  socket.on('chatEnableSet', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      const enabled = (typeof data?.enabled === 'boolean') ? data.enabled : false;
      setChatEnabled(enabled);
      io.emit('chatEnableState', { enabled: getChatEnabled() });
      console.log('💬 Chat:', enabled ? 'enabled' : 'disabled');
    } catch (_) {}
  });

  socket.on('chatSend', (data) => {
    const chatLessonKey = getChatLessonKey();

    // Student messages are blocked while chat is locked (teacher can always send).
    if (!isTeacherSocketId(socket.id) && getChatLockedState(chatLessonKey)) {
      try { socket.emit('chatLockState', { lessonPath: chatLessonKey, locked: true }); } catch (_) {}
      return;
    }

    // Teacher-only: create a True/False poll
    if (isTeacherSocketId(socket.id) && data && typeof data === 'object' && data.pollCreate && typeof data.pollCreate === 'object') {
      const pc = data.pollCreate;
      const type = String(pc.type || '').trim();
      if (type !== 'tf') return;
      const title = clampChatText(pc.title, 200);
      if (!title) return;
      const correct = !!pc.correct;

      const pollId = `poll_${Date.now()}_${Math.random().toString(16).slice(2)}`;
      const store = getChatPollStore(chatLessonKey);
      store.polls[pollId] = {
        id: pollId,
        type: 'tf',
        title,
        correct,
        createdAtMs: Date.now(),
        answersByActor: {},
        savedAtMs: 0
      };

      const msg = {
        id: `msg_${Date.now()}_${Math.random().toString(16).slice(2)}`,
        ts: Date.now(),
        role: 'teacher',
        name: 'Gi�o vi�n',
        text: '',
        likes: 0,
        poll: { type: 'tf', id: pollId, title }
      };

      appendChatMessage(chatLessonKey, msg);
      io.emit('chatMessage', { lessonPath: chatLessonKey, message: msg });
      return;
    }
    const text = normalizeChatText(data?.text);

    const replyToRaw = String(data?.replyTo || '').trim();
    const replyTo = (replyToRaw && replyToRaw.length <= 80) ? replyToRaw : '';

    const attachmentUrl = String(data?.attachmentUrl || '').trim();
    const attachmentLabelRaw = String(data?.attachmentLabel || '').trim();
    const hasAttachment = !!attachmentUrl;
    if (!text && !hasAttachment) return;

    // Validate attachment (link only; no auto-download)
    let attachment = null;
    if (hasAttachment) {
      if (attachmentUrl.length > 600) return;
      const label = (attachmentLabelRaw && attachmentLabelRaw.length <= 120)
        ? attachmentLabelRaw
        : (attachmentUrl.split(/[\\/]/).pop() || attachmentUrl);
      attachment = { url: attachmentUrl, label };
    }

    // chatLessonKey already resolved at the top of this handler

    let role = 'student';
    let name = 'H?c sinh';
    let groupMembers = null;

    if (isTeacherSocketId(socket.id)) {
      role = 'teacher';
      name = 'Gi�o vi�n';
    } else {
      const st = students.find(s => s && s.id === socket.id);
      if (st && st.name) {
        name = String(st.name);
        if (st.isGroup && Array.isArray(st.groupMembers) && st.groupMembers.length) {
          groupMembers = st.groupMembers.slice(0, 30);
        }
      } else {
        // Fallback: allow client to provide its own display name ONLY if the server
        // doesn't recognize the socket yet (e.g., chat opened before joinStudent).
        const cn = String(data?.clientName || '').replace(/\s+/g, ' ').trim();
        if (cn && cn.length <= 80) name = cn;
      }
    }

    const msg = {
      id: `${Date.now()}_${Math.random().toString(16).slice(2)}`,
      ts: Date.now(),
      role,
      name,
      text,
      likes: 0
    };

    if (attachment) msg.attachment = attachment;

    if (replyTo) {
      const history = getChatHistory(chatLessonKey);
      const ref = Array.isArray(history) ? history.find(m => m && m.id === replyTo) : null;
      if (ref && typeof ref === 'object') {
        const refText = String(ref.text || '').replace(/\s+/g, ' ').trim();
        const refAttachLabel = (ref.attachment && typeof ref.attachment === 'object')
          ? String(ref.attachment.label || ref.attachment.url || '')
          : '';
        const snippetSrc = refText || refAttachLabel;
        const snippet = snippetSrc.length > 160 ? (snippetSrc.slice(0, 157) + '...') : snippetSrc;
        msg.reply = {
          id: String(ref.id || ''),
          role: String(ref.role || 'student'),
          name: String(ref.name || ''),
          text: snippet
        };
      }
    }

    if (groupMembers) msg.groupMembers = groupMembers;

    appendChatMessage(chatLessonKey, msg);
    io.emit('chatMessage', { lessonPath: chatLessonKey, message: msg });

    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) appendLessonActivityRecord(lp, { kind: 'chatMessage', role: msg.role, name: msg.name, text: clampChatText(msg.text, 500) });
    } catch (_) {}
  });

  socket.on('chatLikeToggle', (data) => {
    const chatLessonKey = getChatLessonKey();
    const messageId = String(data?.messageId || '').trim();
    if (!messageId || messageId.length > 80) return;

    const history = getChatHistory(chatLessonKey);
    if (!Array.isArray(history) || !history.length) return;
    const msg = history.find(m => m && m.id === messageId);
    if (!msg || typeof msg !== 'object') return;

    let actorKey = '';
    if (isTeacherSocketId(socket.id)) {
      actorKey = 'teacher';
    } else {
      const st = students.find(s => s && s.id === socket.id);
      if (st && st.name) actorKey = `student:${String(st.name)}`;
      else actorKey = `sock:${socket.id}`;
    }

    let likeSet = msg.__likeSet;
    if (!(likeSet instanceof Set)) {
      likeSet = new Set();
      try {
        Object.defineProperty(msg, '__likeSet', { value: likeSet, enumerable: false, configurable: false, writable: false });
      } catch {
        msg.__likeSet = likeSet;
      }
    }

    let liked = false;
    if (likeSet.has(actorKey)) {
      likeSet.delete(actorKey);
      liked = false;
    } else {
      likeSet.add(actorKey);
      liked = true;
    }

    msg.likes = likeSet.size;
    io.emit('chatMessageUpdate', { lessonPath: chatLessonKey, messageId, likes: msg.likes });
    socket.emit('chatLikeAck', { lessonPath: chatLessonKey, messageId, liked });
  });

  // ===== CHAT POLLS (True/False) =====
  socket.on('chatPollAnswer', (data) => {
    const chatLessonKey = getChatLessonKey();
    if (isTeacherSocketId(socket.id)) return;
    const pollId = String(data?.pollId || '').trim();
    if (!pollId || pollId.length > 120) return;
    const answer = data?.answer;
    if (typeof answer !== 'boolean') return;

    const store = getChatPollStore(chatLessonKey);
    const poll = store.polls ? store.polls[pollId] : null;
    if (!poll || String(poll.type || '') !== 'tf') return;

    const actorKey = getChatActorKeyForSocket(socket);
    if (!poll.answersByActor) poll.answersByActor = {};

    if (Object.prototype.hasOwnProperty.call(poll.answersByActor, actorKey)) {
      const prev = poll.answersByActor[actorKey];
      if (prev && typeof prev.answer === 'boolean') {
        socket.emit('chatPollAnswerAck', { lessonPath: chatLessonKey, pollId, answer: prev.answer });
      }
      return;
    }

    const info = getChatStudentInfoBySocket(socket);
    const ts = Date.now();
    poll.answersByActor[actorKey] = {
      answer,
      ts,
      name: info?.name ? String(info.name) : '',
      class: info?.class ? String(info.class) : ''
    };

    socket.emit('chatPollAnswerAck', { lessonPath: chatLessonKey, pollId, answer });
  });

  socket.on('chatPollStats', (data) => {
    if (!isTeacherSocketId(socket.id)) return;
    const chatLessonKey = getChatLessonKey();
    const pollId = String(data?.pollId || '').trim();
    if (!pollId || pollId.length > 120) return;

    const store = getChatPollStore(chatLessonKey);
    const poll = store.polls ? store.polls[pollId] : null;
    if (!poll || String(poll.type || '') !== 'tf') return;

    const answers = poll.answersByActor && typeof poll.answersByActor === 'object'
      ? Object.values(poll.answersByActor)
      : [];

    const rows = answers.map((a) => {
      const ans = (a && typeof a.answer === 'boolean') ? a.answer : null;
      const isCorrect = (typeof ans === 'boolean') ? (ans === !!poll.correct) : false;
      const deltaMs = Math.max(0, Number(a?.ts) - Number(poll.createdAtMs || 0));
      return {
        name: String(a?.name || '').trim(),
        class: String(a?.class || '').trim(),
        answer: typeof ans === 'boolean' ? ans : null,
        isCorrect,
        deltaMs
      };
    });

    rows.sort((a, b) => {
      const ac = a.isCorrect ? 1 : 0;
      const bc = b.isCorrect ? 1 : 0;
      if (bc !== ac) return bc - ac;
      const dt = (Number(a.deltaMs) || 0) - (Number(b.deltaMs) || 0);
      if (dt !== 0) return dt;
      return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
    });

    const totalAnswers = rows.length;
    const correct = rows.filter(r => r && r.isCorrect).length;
    const wrong = Math.max(0, totalAnswers - correct);
    const percentCorrect = totalAnswers ? (correct * 100) / totalAnswers : 0;

    socket.emit('chatPollStatsResult', {
      lessonPath: chatLessonKey,
      pollId,
      title: String(poll.title || ''),
      totalAnswers,
      totalStudents: Array.isArray(students) ? students.length : 0,
      correct,
      wrong,
      percentCorrect,
      ranking: rows,
      saved: !!poll.savedAtMs
    });
  });

  socket.on('chatPollSaveScore', (data) => {
    if (!isTeacherSocketId(socket.id)) return;
    const chatLessonKey = getChatLessonKey();
    const pollId = String(data?.pollId || '').trim();
    if (!pollId || pollId.length > 120) return;

    const store = getChatPollStore(chatLessonKey);
    const poll = store.polls ? store.polls[pollId] : null;
    if (!poll || String(poll.type || '') !== 'tf') {
      socket.emit('chatPollSaveScoreResult', { lessonPath: chatLessonKey, pollId, success: false, message: 'Kh�ng t�m th?y phi?u' });
      return;
    }

    if (poll.savedAtMs) {
      socket.emit('chatPollSaveScoreResult', { lessonPath: chatLessonKey, pollId, success: true });
      return;
    }

    const answers = poll.answersByActor && typeof poll.answersByActor === 'object'
      ? Object.values(poll.answersByActor)
      : [];

    const correctRows = answers
      .map((a) => {
        const ans = (a && typeof a.answer === 'boolean') ? a.answer : null;
        const isCorrect = (typeof ans === 'boolean') ? (ans === !!poll.correct) : false;
        const deltaMs = Math.max(0, Number(a?.ts) - Number(poll.createdAtMs || 0));
        return { name: String(a?.name || '').trim(), class: String(a?.class || '').trim(), isCorrect, deltaMs };
      })
      .filter(r => r && r.isCorrect && r.name);

    correctRows.sort((a, b) => {
      const dt = (Number(a.deltaMs) || 0) - (Number(b.deltaMs) || 0);
      if (dt !== 0) return dt;
      return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
    });

    const awards = [3, 2, 1];
    let awarded = 0;
    for (let i = 0; i < Math.min(3, correctRows.length); i++) {
      const r = correctRows[i];
      const st = students.find(s => s && String(s.name || '') === r.name);
      if (!st) continue;
      const pts = awards[i] || 0;
      st.score = (Number(st.score) || 0) + pts;
      awarded += 1;
    }

    poll.savedAtMs = Date.now();
    try { scheduleAutosave(); } catch (_) {}

    if (teacherSocket) {
      io.to(teacherSocket).emit('studentList', students);
    }

    socket.emit('chatPollSaveScoreResult', { lessonPath: chatLessonKey, pollId, success: true, awarded });
  });

  // ===== CHAT POLLS (True/False) =====
  socket.on('chatPollAnswer', (data) => {
    const chatLessonKey = getChatLessonKey();
    if (isTeacherSocketId(socket.id)) return;
    const pollId = String(data?.pollId || '').trim();
    if (!pollId || pollId.length > 120) return;
    const answer = data?.answer;
    if (typeof answer !== 'boolean') return;

    const store = getChatPollStore(chatLessonKey);
    const poll = store.polls ? store.polls[pollId] : null;
    if (!poll || String(poll.type || '') !== 'tf') return;

    const actorKey = getChatActorKeyForSocket(socket);
    if (!poll.answersByActor) poll.answersByActor = {};

    if (Object.prototype.hasOwnProperty.call(poll.answersByActor, actorKey)) {
      const prev = poll.answersByActor[actorKey];
      if (prev && typeof prev.answer === 'boolean') {
        socket.emit('chatPollAnswerAck', { lessonPath: chatLessonKey, pollId, answer: prev.answer });
      }
      return;
    }

    const info = getChatStudentInfoBySocket(socket);
    const ts = Date.now();
    poll.answersByActor[actorKey] = {
      answer,
      ts,
      name: info?.name ? String(info.name) : '',
      class: info?.class ? String(info.class) : ''
    };

    socket.emit('chatPollAnswerAck', { lessonPath: chatLessonKey, pollId, answer });
  });

  socket.on('chatPollStats', (data) => {
    if (!isTeacherSocketId(socket.id)) return;
    const chatLessonKey = getChatLessonKey();
    const pollId = String(data?.pollId || '').trim();
    if (!pollId || pollId.length > 120) return;

    const store = getChatPollStore(chatLessonKey);
    const poll = store.polls ? store.polls[pollId] : null;
    if (!poll || String(poll.type || '') !== 'tf') return;

    const answers = poll.answersByActor && typeof poll.answersByActor === 'object'
      ? Object.values(poll.answersByActor)
      : [];

    const rows = answers.map((a) => {
      const ans = (a && typeof a.answer === 'boolean') ? a.answer : null;
      const isCorrect = (typeof ans === 'boolean') ? (ans === !!poll.correct) : false;
      const deltaMs = Math.max(0, Number(a?.ts) - Number(poll.createdAtMs || 0));
      return {
        name: String(a?.name || '').trim(),
        class: String(a?.class || '').trim(),
        answer: typeof ans === 'boolean' ? ans : null,
        isCorrect,
        deltaMs
      };
    });

    rows.sort((a, b) => {
      const ac = a.isCorrect ? 1 : 0;
      const bc = b.isCorrect ? 1 : 0;
      if (bc !== ac) return bc - ac;
      const dt = (Number(a.deltaMs) || 0) - (Number(b.deltaMs) || 0);
      if (dt !== 0) return dt;
      return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
    });

    const totalAnswers = rows.length;
    const correct = rows.filter(r => r && r.isCorrect).length;
    const wrong = Math.max(0, totalAnswers - correct);
    const percentCorrect = totalAnswers ? (correct * 100) / totalAnswers : 0;

    socket.emit('chatPollStatsResult', {
      lessonPath: chatLessonKey,
      pollId,
      title: String(poll.title || ''),
      totalAnswers,
      totalStudents: Array.isArray(students) ? students.length : 0,
      correct,
      wrong,
      percentCorrect,
      ranking: rows,
      saved: !!poll.savedAtMs
    });
  });

  socket.on('chatPollSaveScore', (data) => {
    if (!isTeacherSocketId(socket.id)) return;
    const chatLessonKey = getChatLessonKey();
    const pollId = String(data?.pollId || '').trim();
    if (!pollId || pollId.length > 120) return;

    const store = getChatPollStore(chatLessonKey);
    const poll = store.polls ? store.polls[pollId] : null;
    if (!poll || String(poll.type || '') !== 'tf') {
      socket.emit('chatPollSaveScoreResult', { lessonPath: chatLessonKey, pollId, success: false, message: 'Không tìm thấy phiếu' });
      return;
    }

    if (poll.savedAtMs) {
      socket.emit('chatPollSaveScoreResult', { lessonPath: chatLessonKey, pollId, success: true });
      return;
    }

    const answers = poll.answersByActor && typeof poll.answersByActor === 'object'
      ? Object.values(poll.answersByActor)
      : [];

    const correctRows = answers
      .map((a) => {
        const ans = (a && typeof a.answer === 'boolean') ? a.answer : null;
        const isCorrect = (typeof ans === 'boolean') ? (ans === !!poll.correct) : false;
        const deltaMs = Math.max(0, Number(a?.ts) - Number(poll.createdAtMs || 0));
        return { name: String(a?.name || '').trim(), class: String(a?.class || '').trim(), isCorrect, deltaMs };
      })
      .filter(r => r && r.isCorrect && r.name);

    correctRows.sort((a, b) => {
      const dt = (Number(a.deltaMs) || 0) - (Number(b.deltaMs) || 0);
      if (dt !== 0) return dt;
      return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
    });

    const awards = [3, 2, 1];
    let awarded = 0;
    for (let i = 0; i < Math.min(3, correctRows.length); i++) {
      const r = correctRows[i];
      const st = students.find(s => s && String(s.name || '') === r.name);
      if (!st) continue;
      const pts = awards[i] || 0;
      st.score = (Number(st.score) || 0) + pts;
      awarded += 1;
    }

    poll.savedAtMs = Date.now();
    try { scheduleAutosave(); } catch (_) {}

    if (teacherSocket) {
      io.to(teacherSocket).emit('studentList', students);
    }

    socket.emit('chatPollSaveScoreResult', { lessonPath: chatLessonKey, pollId, success: true, awarded });
  });
  // ===== Countdown timer controls (teacher only) =====
  socket.on('timerStart', (data) => {
    if (socket.id !== teacherSocket) return;

    const minutes = Number(data?.minutes);
    const seconds = Number(data?.seconds);
    const hasNewDuration = Number.isFinite(minutes) || Number.isFinite(seconds);
    const totalSeconds = (Number.isFinite(minutes) ? minutes : 0) * 60 + (Number.isFinite(seconds) ? seconds : 0);
    const requestedMs = Math.max(0, Math.floor(totalSeconds * 1000));

    // If teacher provided a duration > 0, start a new timer
    if (hasNewDuration && requestedMs > 0) {
      countdownTimer.running = true;
      countdownTimer.durationMs = requestedMs;
      countdownTimer.remainingMs = requestedMs;
      countdownTimer.endAtMs = Date.now() + requestedMs;
      startCountdownInterval();
      broadcastCountdownState();
      return;
    }

    // Otherwise, resume if paused and still has remaining
    if (!countdownTimer.running && (countdownTimer.remainingMs > 0)) {
      countdownTimer.running = true;
      countdownTimer.endAtMs = Date.now() + Number(countdownTimer.remainingMs);
      startCountdownInterval();
      broadcastCountdownState();
    }
  });

  socket.on('timerPause', () => {
    if (socket.id !== teacherSocket) return;
    if (!countdownTimer.running) return;
    const remaining = Math.max(0, Number(countdownTimer.endAtMs) - Date.now());
    countdownTimer.running = false;
    countdownTimer.remainingMs = remaining;
    countdownTimer.endAtMs = 0;
    stopCountdownInterval();
    broadcastCountdownState();
  });

  socket.on('timerReset', () => {
    if (socket.id !== teacherSocket) return;
    countdownTimer.running = false;
    countdownTimer.durationMs = 0;
    countdownTimer.remainingMs = 0;
    countdownTimer.endAtMs = 0;
    stopCountdownInterval();
    broadcastCountdownState();
  });

  // Học sinh yêu cầu slide hiện tại
  socket.on('requestCurrentSlide', () => {
    console.log('📡 Học sinh yêu cầu slide hiện tại:', currentSlide);
    
    // Kiểm tra xem có giáo viên đang trình chiếu không
    if (!teacherSocket || !currentLesson || !currentLesson.path) {
      console.log('⚠️ Không có giáo viên đang trình chiếu');
      socket.emit('noActiveLesson', { message: 'Không có giáo viên đang trình chiếu' });
      return;
    }
    
    const lessonFullPath = currentLesson?.path ? getLessonFullPathFromAnyPath(currentLesson.path) : null;
    if (lessonFullPath && isMasterSlide(lessonFullPath, currentSlide)) {
      if (masterGame && masterGame.started && Number(masterGame.masterSlideNumber) === Number(currentSlide)) {
        if (isWebMasterGameType(masterGame.gameType)) {
          socket.emit('masterWebGameStart', {
            masterSlideNumber: currentSlide,
            gameType: masterGame.gameType
          });
        } else {
          const st = ensureMasterPlayerState(students.find(s => s.id === socket.id)?.name);
          socket.emit('masterStart', {
            masterSlideNumber: currentSlide,
            totalQuestions: masterGame.childSlideNumbers.length,
            nextSlideNumber: st?.current || null
          });
        }
      } else {
        socket.emit('masterWaiting', { masterSlideNumber: currentSlide, gameType: getMasterSlideGameType(lessonFullPath, currentSlide) });
      }
    } else {
      socket.emit('syncSlide', buildSyncSlidePayload());
    }

    socket.emit('mindmapRevealState', {
      slideNumber: currentSlide,
      step: Number(mindmapRevealStateBySlide[String(currentSlide)]) || 0
    });
  });

  // ===== Mindmap reveal controls (teacher only) =====
  socket.on('setMindmapReveal', (data) => {
    if (socket.id !== teacherSocket) return;
    const slideNumber = Number(data?.slideNumber);
    if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;
    const stepRaw = Number(data?.step);
    const step = Number.isFinite(stepRaw) ? Math.max(0, Math.floor(stepRaw)) : 0;
    mindmapRevealStateBySlide[String(slideNumber)] = step;
    io.emit('mindmapRevealState', { slideNumber, step });
  });

  // ===== Mindmap view controls (teacher only): broadcast pan/zoom =====
  socket.on('setMindmapView', (data) => {
    if (socket.id !== teacherSocket) return;
    const slideNumber = Number(data?.slideNumber);
    if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;
    const v = data?.view && typeof data.view === 'object' ? data.view : null;
    if (!v) return;
    const panX = Number(v.panX);
    const panY = Number(v.panY);
    const zoom = Number(v.zoom);
    if (!Number.isFinite(panX) || !Number.isFinite(panY) || !Number.isFinite(zoom)) return;
    const view = {
      panX: Math.max(-20000, Math.min(20000, panX)),
      panY: Math.max(-20000, Math.min(20000, panY)),
      zoom: Math.max(0.35, Math.min(3.0, zoom))
    };
    mindmapViewStateBySlide[String(slideNumber)] = view;
    io.emit('mindmapViewState', { slideNumber, view });
  });

  // Teacher start master game
  socket.on('startMasterGame', (data) => {
    if (socket.id !== teacherSocket) return;
    if (!masterGame) return;
    if (masterGame.ended) return;
    if (data && data.masterSlideNumber && Number(data.masterSlideNumber) !== Number(masterGame.masterSlideNumber)) return;
    if (masterGame.started) return;

    // WebGame mode (iframe-based game; no child slides)
    if (isWebMasterGameType(masterGame.gameType)) {
      masterGame.started = true;
      masterGame.startedAt = new Date().toISOString();
      masterGame.players = {};
      masterGame.finishOrder = [];
      masterGame.ended = false;
      masterGame.web = {
        expectedNames: [],
        scoresByName: {}
      };

      // Freeze expected participants at start (per-individual, even for groups)
      const expected = [];
      students
        .filter(s => s && s.online !== false)
        .forEach((s) => {
          expandStudentToIndividuals(s).forEach((p) => {
            const n = String(p.name || '').trim();
            if (n) expected.push({ name: n, class: p.class || '' });
          });
        });
      // de-dup by name
      const seen = new Set();
      const expectedDedup = [];
      expected.forEach((p) => {
        const k = String(p.name || '').trim();
        if (!k || seen.has(k)) return;
        seen.add(k);
        expectedDedup.push(p);
      });
      masterGame.web.expectedNames = expectedDedup;

      io.emit('masterWebGameStart', {
        masterSlideNumber: masterGame.masterSlideNumber,
        gameType: masterGame.gameType
      });

      emitMasterProgress();
      return;
    }

    masterGame.started = true;
    masterGame.startedAt = new Date().toISOString();
    masterGame.players = {};
    masterGame.finishOrder = [];

    const total = masterGame.childSlideNumbers.length;

    // Initialize and push first question to each online player
    students
      .filter(s => s && s.online !== false)
      .forEach((s) => {
        const st = ensureMasterPlayerState(s.name);
        if (s.id) {
          io.to(s.id).emit('masterStart', {
            masterSlideNumber: masterGame.masterSlideNumber,
            totalQuestions: total,
            nextSlideNumber: st.current
          });
        }
      });

    emitMasterProgress();
  });

  // ===== PAINT TOOL (teacher -> students) =====
  // Payloads use normalized coordinates (0..1) so each client can render with its own canvas size.
  socket.on('paintSegment', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) {
        try {
          const lp = currentLesson?.path ? String(currentLesson.path) : '';
          if (lp) appendLessonActivityRecord(lp, { kind: 'navigateSlide', slideIndex: Number(data?.slideIndex) || 0 });
        } catch (_) {}
        // Grace period: if no teacher is registered yet, accept the first paint sender as teacher.
        const noTeacherYet = !teacherSocket && (teacherSockets instanceof Set) && teacherSockets.size === 0;
        if (!noTeacherYet) return;
        teacherSocket = socket.id;
        try { teacherSockets.add(socket.id); } catch (_) {}
      }

      const slideNumber = Number(data?.slideNumber);
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

      const from = data?.from || {};
      const to = data?.to || {};
      const fx = Number(from.x), fy = Number(from.y);
      const tx = Number(to.x), ty = Number(to.y);
      if (![fx, fy, tx, ty].every((n) => Number.isFinite(n))) return;
      if ([fx, fy, tx, ty].some((n) => n < 0 || n > 1)) return;

      const width = Number(data?.width);
      const safeWidth = Number.isFinite(width) ? Math.max(0.5, Math.min(24, width)) : 3;
      const color = String(data?.color || '#ef4444');
      const mode = String(data?.mode || 'draw') === 'erase' ? 'erase' : 'draw';

      const strokeIdRaw = String(data?.strokeId || '').trim();
      const strokeId = strokeIdRaw && /^[a-zA-Z0-9_\-]{1,80}$/.test(strokeIdRaw) ? strokeIdRaw : '';

      socket.broadcast.emit('paintSegment', {
        slideNumber,
        from: { x: fx, y: fy },
        to: { x: tx, y: ty },
        width: safeWidth,
        color,
        mode,
        strokeId
      });
    } catch (_) {}
  });

  socket.on('paintText', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;

      const slideNumber = Number(data?.slideNumber);
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

      const x = Number(data?.x);
      const y = Number(data?.y);
      if (![x, y].every((n) => Number.isFinite(n))) return;
      if ([x, y].some((n) => n < 0 || n > 1)) return;

      const text = String(data?.text || '').trim();
      if (!text || text.length > 200) return;

      const size = Number(data?.size);
      const safeSize = Number.isFinite(size) ? Math.max(10, Math.min(72, size)) : 22;
      const color = String(data?.color || '#ef4444');

      const idRaw = String(data?.id || '').trim();
      const id = idRaw && /^[a-zA-Z0-9_\-]{1,80}$/.test(idRaw) ? idRaw : '';

      socket.broadcast.emit('paintText', {
        id,
        slideNumber,
        x,
        y,
        text,
        size: safeSize,
        color
      });
    } catch (_) {}
  });

  // Drag-move: teacher moves a stroke/text; students update their buffered ops.
  socket.on('paintObjectMove', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;

      const slideNumber = Number(data?.slideNumber);
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

      const kind = String(data?.kind || '').trim();
      if (kind !== 'stroke' && kind !== 'text') return;

      const idRaw = String(data?.id || '').trim();
      const id = idRaw && /^[a-zA-Z0-9_\-]{1,80}$/.test(idRaw) ? idRaw : '';
      if (!id) return;

      const dx = Number(data?.dx);
      const dy = Number(data?.dy);
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) return;

      socket.broadcast.emit('paintObjectMove', { slideNumber, kind, id, dx, dy });
    } catch (_) {}
  });

  socket.on('paintClear', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) {
        const noTeacherYet = !teacherSocket && (teacherSockets instanceof Set) && teacherSockets.size === 0;
        if (!noTeacherYet) return;
        teacherSocket = socket.id;
        try { teacherSockets.add(socket.id); } catch (_) {}
      }
      const slideNumber = Number(data?.slideNumber);
      if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;
      socket.broadcast.emit('paintClear', { slideNumber });
    } catch (_) {}
  });

  // Paint: teacher enables/disables student paint usage
  socket.on('paintStudentEnableSet', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      const enabled = !!data?.enabled;
      paintStudentsEnabled = enabled;
      io.emit('paintStudentEnable', { enabled });
    } catch (_) {}
  });

  // Paint: GV trả bài cho HS sửa lại
  socket.on('paintDocReturn', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      io.emit('paintDocReturn', data);
    } catch (_) {}
  });

  // Question Timer: GV bắt đầu tính giờ cho slide câu hỏi
  socket.on('questionTimerStart', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      const slideNumber = Number(data?.slideNumber);
      const durationSec = Number(data?.durationSec);
      if (!Number.isFinite(slideNumber) || !Number.isFinite(durationSec)) return;
      markQuestionSlideStart(slideNumber);
      io.emit('questionTimerStart', { slideNumber, durationSec });
    } catch (_) {}
  });

  // Question Timer: hết giờ → khoá trả lời + broadcast kết quả
  socket.on('questionTimerExpired', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      const slideNumber = Number(data?.slideNumber);
      if (!Number.isFinite(slideNumber)) return;
      io.emit('questionTimerExpired', { slideNumber });
    } catch (_) {}
  });

  // Question Timer: GV thêm thời gian
  socket.on('questionTimerExtend', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      const slideNumber = Number(data?.slideNumber);
      const extraSec = Number(data?.extraSec);
      if (!Number.isFinite(slideNumber) || !Number.isFinite(extraSec)) return;
      io.emit('questionTimerExtend', { slideNumber, extraSec });
    } catch (_) {}
  });

  // Question Timer: GV cho phép/khoá trả lời thêm sau khi hết giờ
  socket.on('questionTimerAllowLate', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      const slideNumber = Number(data?.slideNumber);
      const allow = !!data?.allow;
      if (!Number.isFinite(slideNumber)) return;
      io.emit('questionTimerAllowLate', { slideNumber, allow });
    } catch (_) {}
  });

  // ===== PEERGRADE POPUP (independent from slides) =====
  socket.on('peergradePopupOpen', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      const targetSlideNumber = Number(data?.targetSlideNumber);
      const peerSlideNumber = Number(data?.peerSlideNumber);
      const kind = String(data?.kind || '').trim() || 'peergrade';
      if (!Number.isFinite(targetSlideNumber) || !Number.isFinite(peerSlideNumber)) return;
      if (targetSlideNumber <= 0 || peerSlideNumber <= 0) return;
      
      // Save state for late-joining students
      currentPeergradePopupState = { open: true, kind, targetSlideNumber, peerSlideNumber };
      
      io.emit('peergradePopupOpen', { kind, targetSlideNumber, peerSlideNumber });
    } catch (_) {}
  });

  socket.on('peergradePopupClose', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      const targetSlideNumber = Number(data?.targetSlideNumber);
      const peerSlideNumber = Number(data?.peerSlideNumber);
      const kind = String(data?.kind || '').trim() || 'peergrade';
      if (!Number.isFinite(targetSlideNumber) || !Number.isFinite(peerSlideNumber)) return;
      if (targetSlideNumber <= 0 || peerSlideNumber <= 0) return;
      
      // Clear state when popup closed
      currentPeergradePopupState = null;
      
      io.emit('peergradePopupClose', { kind, targetSlideNumber, peerSlideNumber });
    } catch (_) {}
  });

  // ===== SCREEN CAPTURE (giáo viên cho phép học sinh chụp/quay màn hình) =====
  socket.on('screenCaptureToggle', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      const allowed = !!data?.allowed;
      const slideNumber = Number(data?.slideNumber) || 0;
      
      // Save state
      screenCaptureAllowedState = { allowed, slideNumber };
      
      // Broadcast to all students
      io.emit('screenCaptureAllowed', { allowed, slideNumber });
      console.log(`📸 Screen capture ${allowed ? 'ENABLED' : 'DISABLED'} for slide ${slideNumber}`);
    } catch (_) {}
  });

  // ===== DƠ TAY (Raise Hand) =====
  socket.on('raiseHandToggle', (data) => {
    try {
      if (!isTeacherSocketId(socket.id)) return;
      raiseHandEnabled = !!data?.enabled;
      io.emit('raiseHandEnabled', { enabled: raiseHandEnabled });
      console.log(`✋ Raise hand ${raiseHandEnabled ? 'ENABLED' : 'DISABLED'}`);
    } catch (_) {}
  });

  socket.on('studentRaiseHand', (data) => {
    try {
      if (isTeacherSocketId(socket.id)) return;
      if (!raiseHandEnabled) return;
      const studentName = String(data?.studentName || '').trim();
      if (!studentName) return;
      // Gửi đến tất cả giáo viên
      for (const tid of (teacherSockets || [])) {
        io.to(tid).emit('raiseHandNotify', { studentName, time: Date.now() });
      }
      if (teacherSocket && !teacherSockets?.has(teacherSocket)) {
        io.to(teacherSocket).emit('raiseHandNotify', { studentName, time: Date.now() });
      }
      console.log(`✋ ${studentName} dơ tay`);
    } catch (_) {}
  });

  // ===== BẮT ĐẦU BÀI GIẢNG VỚI ĐẾM NGƯỢC =====
  socket.on('lessonStartCountdown', (data) => {
    if (!isTeacherSocketId(socket.id)) return;
    
    console.log('🚀 [SERVER] Giáo viên bắt đầu bài giảng với đếm ngược');
    
    // Gửi tín hiệu đếm ngược đến học sinh đã join
    broadcastToJoinedSockets('lessonCountdown', {
      lessonTitle: data.lessonTitle || currentLesson?.title || 'Bài giảng',
      lessonCode: data.lessonCode || '',
      lessonPath: currentLesson?.path || null,
      currentSlide: currentSlide || 1, // Slide hiện tại để sync
      countdown: 3 // Bắt đầu đếm từ 3
    });
  });

  // ===== KẾT THÚC BÀI GIẢNG =====
  socket.on('lessonEnded', (data) => {
    if (!isTeacherSocketId(socket.id)) return;
    
    console.log('🛑 [SERVER] Giáo viên kết thúc bài giảng:', data.lessonTitle);
    
    // Tự động lưu lịch sử điểm khi kết thúc bài giảng (tránh mất dữ liệu nếu GV quên bấm lưu)
    const autoHistory = finalizeScoreSession('lesson-ended');
    if (autoHistory) {
      console.log('💾 [SERVER] Tự động lưu lịch sử khi kết thúc:', autoHistory.filename);
    }
    
    // Gửi tín hiệu kết thúc đến tất cả học sinh
    io.emit('lessonEnded', {
      lessonPath: data.lessonPath || '',
      lessonTitle: data.lessonTitle || 'Bài giảng'
    });
    
    // Reset trạng thái hasJoinedLesson của tất cả học sinh
    Object.values(students).forEach(student => {
      student.hasJoinedLesson = false;
      student.joinedLessonPath = null;
    });
  });

  // Giáo viên điều khiển slide
  socket.on('navigateSlide', (data) => {
    console.log(`📥 [SERVER] Nhận navigateSlide từ socket ${socket.id}:`, data);
    console.log(`👨‍🏫 [SERVER] Teacher socket ID: ${teacherSocket}`);
    console.log(`✅ [SERVER] Is teacher? ${socket.id === teacherSocket}, isControl? ${socket.__isControl === true}`);
    if (isTeacherSocketId(socket.id) || socket.__isControl === true) {
      const nextSlide = Number(data.slideIndex);
      currentSlide = nextSlide;
      currentSlideMeta = normalizeSlideMetaFromNavigate(data);
      markQuestionSlideStart(nextSlide);
      try {
        const lp = currentLesson?.path ? String(currentLesson.path) : '';
        if (lp) {
          appendLessonActivityRecord(lp, {
            kind: 'navigateSlide',
            slideIndex: nextSlide,
            slideId: String(data?.slideId || '').trim(),
            slideType: String(data?.slideType || '').trim()
          });
        }
      } catch (_) {}
      console.log(`📊 [SERVER] Giáo viên chuyển tới slide: ${currentSlide}`);

      const lessonFullPath = currentLesson?.path ? getLessonFullPathFromAnyPath(currentLesson.path) : null;

      // Leaving an active master game
      if (masterGame && Number(masterGame.masterSlideNumber) !== nextSlide) {
        clearMasterGame('teacher-navigate');
      }

      // Enter master mode (do NOT sync slide to students; they will wait for start)
      if (lessonFullPath && isMasterSlide(lessonFullPath, nextSlide)) {
        const built = buildMasterChildren(lessonFullPath, nextSlide);
        masterGame = {
          lessonPath: currentLesson?.path || '',
          lessonFullPath,
          masterSlideNumber: nextSlide,
          masterId: built?.masterId || `master_${nextSlide}`,
          gameType: built?.gameType || 'race',
          childSlideNumbers: built?.childSlideNumbers || [],
          started: false,
          ended: false,
          startedAt: null,
          players: {},
          finishOrder: []
        };

        if (teacherSocket) {
          io.to(teacherSocket).emit('masterEntered', {
            masterSlideNumber: nextSlide,
            gameType: masterGame.gameType,
            childCount: masterGame.childSlideNumbers.length
          });
        }

        broadcastToJoinedSockets('masterWaiting', {
          masterSlideNumber: nextSlide,
          gameType: masterGame.gameType,
          childCount: masterGame.childSlideNumbers.length
        });

        emitMasterProgress();
        
        // VẪN cần broadcast syncSlide để teacher.html cập nhật khi control điều khiển
        console.log(`📡 [SERVER] Broadcasting syncSlide (master) tới học sinh đã join...`);
        broadcastToJoinedSockets('syncSlide', buildSyncSlidePayload());
        console.log(`✅ [SERVER] Đã broadcast xong (master)`);
        return;
      }

      console.log(`📡 [SERVER] Broadcasting syncSlide tới học sinh đã join...`);
      broadcastToJoinedSockets('syncSlide', buildSyncSlidePayload());
      console.log(`✅ [SERVER] Đã broadcast xong`);
    } else {
      console.warn(`⚠️ [SERVER] Socket ${socket.id} không phải teacher, bỏ qua navigateSlide`);
    }
  });

  // Học sinh gửi kết quả (lưu và thông báo cho teacher)
  socket.on('submitAnswer', async (data) => {
    // Client gửi slideNumber, fallback questionNumber cho tương thích ngược
    const slideNum = data.slideNumber || data.questionNumber;
    console.log(`📝 ${data.studentName} đã nộp đáp án câu ${slideNum}: ${data.answer}`);
    const submittedAtIso = new Date().toISOString();
    const submittedAtClock = new Date().toLocaleTimeString('vi-VN');
    const questionStartedAt = String(questionSlideStartTimes[slideNum] || '').trim();
    const questionStartedMs = Date.parse(questionStartedAt);
    const submittedAtMs = Date.parse(submittedAtIso);
    const responseTimeMs = Number.isFinite(questionStartedMs) && Number.isFinite(submittedAtMs) && submittedAtMs >= questionStartedMs
      ? submittedAtMs - questionStartedMs
      : null;

    // Append audit trail to lesson folder for verification
    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) {
        appendSubmissionAuditRecord(lp, {
          kind: 'submitAnswer',
          lessonPath: lp,
          slideNumber: slideNum,
          studentName: data.studentName,
          answer: data.answer,
          isCorrect: !!data.isCorrect,
          submittedAt: submittedAtIso,
          source: buildSubmissionSourceFromSocket(socket)
        });
      }
    } catch (_) { /* ignore */ }
    
    // Lưu vào server
    const qType = String(data.questionType || '').trim();
    if (!studentAnswers[data.studentName]) studentAnswers[data.studentName] = {};
    const entry = {
      answer: (qType === 'essay') ? sanitizeEssayHtml(data.answer) : data.answer,
      isCorrect: data.isCorrect,
      timestamp: submittedAtClock,
      submittedAt: submittedAtIso,
      source: buildSubmissionSourceFromSocket(socket)
    };
    if (qType) entry.type = qType;
    if (questionStartedAt) entry.questionStartedAt = questionStartedAt;
    if (Number.isFinite(responseTimeMs) && responseTimeMs >= 0) entry.responseTimeMs = responseTimeMs;
    studentAnswers[data.studentName][slideNum] = entry;
    
    // Tìm học sinh/nhóm
    const student = students.find(s => s.name === data.studentName);
    
    // Gửi thông báo về teacher (KHÔNG có isCorrect để giấu kết quả)
    if (teacherSocket) {
      io.to(teacherSocket).emit('studentAnswered', {
        studentName: data.studentName,
        questionNumber: slideNum,
        timestamp: submittedAtClock,
        submittedAt: entry.submittedAt,
        questionStartedAt: entry.questionStartedAt || null,
        responseTimeMs: entry.responseTimeMs,
        isGroup: student?.isGroup || false,
        groupMembers: student?.groupMembers || []
      });
    }

    // Essay/upload qua socket: cũng emit studentSubmitted để teacher cập nhật danh sách
    if (qType === 'essay' || qType === 'upload') {
      io.emit('studentSubmitted', {
        studentName: data.studentName,
        className: data.className || '',
        slideNumber: slideNum,
        essayText: qType === 'essay' ? String(data.answer || '').substring(0, 200) : undefined,
        timestamp: new Date().toISOString()
      });
    }
    
    if (student) {
      // Lưu vào session file (chế độ có thiết bị)
      if (global.currentTeachingSession && global.currentTeachingSession.data) {
        const sess = global.currentTeachingSession.data;
        if (sess.teachMode === 'device') {
          const sessStudent = sess.students.find(s => s.name === data.studentName);
          if (sessStudent) {
            sessStudent.answers[slideNum] = {
              answer: data.answer,
              isCorrect: data.isCorrect,
              timestamp: submittedAtIso
            };
            fs.writeFileSync(global.currentTeachingSession.sessionFile, JSON.stringify(sess, null, 2), 'utf8');
          }
        }
      }
      
      // Nếu là nhóm, cộng điểm cho tất cả thành viên
      if (student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
        student.groupMembers.forEach(memberInfo => {
          // memberInfo format: "Tên (Lớp)"
          const memberName = memberInfo.replace(/\s*\(.*\)/, '').trim();
          
          if (!studentAnswers[memberName]) studentAnswers[memberName] = {};
          const memberEntry = {
            answer: data.answer,
            isCorrect: data.isCorrect,
            timestamp: submittedAtClock,
            submittedAt: submittedAtIso,
            fromGroup: data.studentName,
            source: buildSubmissionSourceFromSocket(socket)
          };
          if (qType) memberEntry.type = qType;
          if (questionStartedAt) memberEntry.questionStartedAt = questionStartedAt;
          if (Number.isFinite(responseTimeMs) && responseTimeMs >= 0) memberEntry.responseTimeMs = responseTimeMs;
          studentAnswers[memberName][slideNum] = memberEntry;
          
          console.log(`   ↳ Cộng điểm cho thành viên: ${memberName}`);
        });
      }
    }

    if (qType !== 'essay' && qType !== 'upload') {
      recalculateAutoScorePointsForSlide(slideNum).forEach((name) => emitStudentStatsUpdateByName(name));
    }

    scheduleAutosave();

    if (qType === 'essay') {
      const googleFormResult = await submitUnifiedGoogleFormRecord({
        studentName: data.studentName,
        studentClass: String(student?.class || student?.className || data.className || '').trim(),
        lessonPath: currentLesson?.path,
        lessonTitle: currentLesson?.title,
        slideNumber: slideNum,
        questionType: qType,
        answerSummary: `Tự luận câu ${slideNum}`,
        essayAnswer: entry.answer
      });
      if (!googleFormResult.success && !googleFormResult.skipped) {
        console.warn('⚠️ Không lưu được bài tự luận lên Google Form:', googleFormResult.error || googleFormResult.message || 'Unknown error');
      }
    }

    // Master progression (race-to-finish)
    handleMasterAfterAnswer(data.studentName, slideNum, !!data.isCorrect);

    maybeAutoRevealSlideAfterSubmission(slideNum, qType);
  });

  // ===== QUAN TÂM (WORDCLOUD) =====
  socket.on('submitQuanTam', (data) => {
    const studentName = String(data?.studentName || '').trim();
    const slideNumber = Number(data?.slideNumber);
    const text = normalizeQuanTamText(data?.text);
    if (!studentName || !slideNumber) return;
    if (!text) return;

    const key = String(slideNumber);
    if (!quanTamStateBySlide[key]) {
      quanTamStateBySlide[key] = { byStudent: {}, counts: {} };
    }
    // allow resubmit/update
    quanTamStateBySlide[key].byStudent[studentName] = text;
    const counts = rebuildQuanTamCounts(slideNumber);
    io.emit('quanTamUpdate', { slideNumber, counts });
  });

  // ===== BÌNH CHỌN SAO (STAR VOTING) =====
  socket.on('submitStarVote', (data) => {
    const studentName = String(data?.studentName || '').trim();
    const slideNumber = Number(data?.slideNumber);
    const stars = Number(data?.stars);
    if (!studentName || !slideNumber) return;

    const lessonFullPath = currentLesson?.path ? getLessonFullPathFromAnyPath(currentLesson.path) : null;
    const slideObj = lessonFullPath ? getSlideObjectBySlideNumber(lessonFullPath, slideNumber) : null;
    if (!slideObj || String(slideObj.type || '').toLowerCase() !== 'binhchonsao') return;

    const maxStars = getStarVoteMaxStarsFromLesson(lessonFullPath, slideNumber);
    if (!Number.isFinite(stars) || stars < 1 || stars > maxStars) return;

    const key = String(slideNumber);
    if (!starVoteStateBySlide[key]) {
      starVoteStateBySlide[key] = { byStudent: {}, counts: {}, totalVotes: 0, avg: 0, maxStars };
    }
    starVoteStateBySlide[key].maxStars = maxStars;
    starVoteStateBySlide[key].byStudent[studentName] = stars;

    const stats = rebuildStarVoteStats(lessonFullPath, slideNumber);
    if (!stats) return;

    io.emit('starVoteUpdate', {
      slideNumber,
      counts: stats.counts,
      totalVotes: stats.totalVotes,
      avg: stats.avg,
      maxStars: stats.maxStars
    });
  });

  // Master câu hỏi: học sinh gửi kết quả để server điều phối hàng đợi
  socket.on('masterAnswer', (data) => {
    const studentName = String(data?.studentName || '').trim();
    const questionNumber = Number(data?.questionNumber);
    const isCorrect = !!data?.isCorrect;
    if (!studentName || !Number.isFinite(questionNumber)) return;

    console.log(`🏁 [MASTER] ${studentName} trả lời câu ${questionNumber}: ${isCorrect ? 'Đúng' : 'Sai'}`);

    // Append audit trail to lesson folder for verification
    try {
      const lp = currentLesson?.path ? String(currentLesson.path) : '';
      if (lp) {
        appendSubmissionAuditRecord(lp, {
          kind: 'masterAnswer',
          lessonPath: lp,
          slideNumber: questionNumber,
          studentName,
          answer: isCorrect ? 'Đúng' : 'Sai',
          isCorrect,
          submittedAt: new Date().toISOString(),
          source: buildSubmissionSourceFromSocket(socket)
        });
      }
    } catch (_) { /* ignore */ }

    // Lưu vào server (để có lịch sử nếu cần)
    if (!studentAnswers[studentName]) studentAnswers[studentName] = {};
    studentAnswers[studentName][questionNumber] = {
      answer: isCorrect ? 'Đúng' : 'Sai',
      isCorrect,
      timestamp: new Date().toLocaleTimeString('vi-VN'),
      master: true,
      submittedAt: new Date().toISOString(),
      source: buildSubmissionSourceFromSocket(socket)
    };

    // Cập nhật stats của học sinh/nhóm
    const student = students.find(s => s.name === studentName);
    if (student) {
      const qNum = Number(questionNumber);
      const isMasterChildQuestion = !!(
        masterGame &&
        masterGame.started &&
        !masterGame.ended &&
        Array.isArray(masterGame.childSlideNumbers) &&
        masterGame.childSlideNumbers.includes(qNum)
      );

      if (isCorrect) {
        student.correct++;
        // Master c�u h?i (race-to-finish): v?n c?ng di?m theo c�u d�ng d? hi?n th?/ghi nh?n di?m d?t du?c khi choi.
        student.score = (student.score || 0) + 1;
      } else {
        student.wrong++;
      }

      // Notify teacher for live score display (especially in Master race view).
      if (teacherSocket) {
        io.to(teacherSocket).emit('studentStatsUpdate', {
          name: student.name,
          score: student.score || 0,
          correct: student.correct || 0,
          wrong: student.wrong || 0
        });
      }

      // Nếu là nhóm, lưu kết quả cho tất cả thành viên
      if (student.isGroup && student.groupMembers && student.groupMembers.length > 0) {
        student.groupMembers.forEach(memberInfo => {
          const memberName = String(memberInfo || '').replace(/\s*\(.*\)/, '').trim();
          if (!memberName) return;

          if (!studentAnswers[memberName]) studentAnswers[memberName] = {};
          studentAnswers[memberName][questionNumber] = {
            answer: isCorrect ? 'Đúng' : 'Sai',
            isCorrect,
            timestamp: new Date().toLocaleTimeString('vi-VN'),
            fromGroup: studentName,
            master: true,
            submittedAt: new Date().toISOString(),
            source: buildSubmissionSourceFromSocket(socket)
          };
        });
      }
    }

    scheduleAutosave();

    // Master progression (race-to-finish)
    handleMasterAfterAnswer(studentName, questionNumber, isCorrect);
  });

  // Master câu hỏi WebGame: submit score (per-individual even when group)
  socket.on('masterWebGameSubmitScore', (data) => {
    if (!masterGame) return;
    if (!isWebMasterGameType(masterGame.gameType)) return;
    if (!masterGame.started || masterGame.ended) return;
    const ms = Number(data?.masterSlideNumber);
    if (!Number.isFinite(ms) || Number(masterGame.masterSlideNumber) !== ms) return;

    const score = Number(data?.score);
    if (!Number.isFinite(score) || score < 0) return;

    const st = students.find(s => s && s.id === socket.id) || null;
    const individuals = expandStudentToIndividuals(st);
    if (!individuals.length) return;

    const submittedAt = new Date().toISOString();
    masterGame.web = masterGame.web || { expectedNames: [], scoresByName: {} };
    masterGame.web.scoresByName = masterGame.web.scoresByName || {};

    individuals.forEach((p) => {
      const name = String(p.name || '').trim();
      if (!name) return;
      masterGame.web.scoresByName[name] = {
        score,
        class: String(p.class || '').trim(),
        submittedAt
      };
    });

    const scoresArr = buildWebMasterScoresArray(masterGame);
    if (teacherSocket) {
      io.to(teacherSocket).emit('masterWebGameScoresUpdate', {
        masterSlideNumber: masterGame.masterSlideNumber,
        gameType: masterGame.gameType,
        scores: scoresArr
      });
    }

    // Mark ended if all expected names have submitted
    const expected = Array.isArray(masterGame.web.expectedNames) ? masterGame.web.expectedNames : [];
    if (expected.length) {
      const submittedNames = new Set(Object.keys(masterGame.web.scoresByName || {}));
      const allFinished = expected.every(p => submittedNames.has(String(p.name || '').trim()));
      if (allFinished) {
        masterGame.ended = true;
        io.emit('masterAllFinished', { masterSlideNumber: masterGame.masterSlideNumber });
        emitMasterProgress();
      }
    }
  });

  // WebGame: iframe requests a question pack (built from the master slide's child questions)
  socket.on('masterWebGameRequestQuestionPack', (data, cb) => {
    try {
      const ms = Number(data?.masterSlideNumber);
      if (!Number.isFinite(ms) || ms <= 0) {
        if (typeof cb === 'function') cb({ success: false, error: 'invalid_masterSlideNumber' });
        return;
      }

      const lessonFullPath = currentLesson?.path ? getLessonFullPathFromAnyPath(currentLesson.path) : null;
      if (!lessonFullPath) {
        if (typeof cb === 'function') cb({ success: false, error: 'no_current_lesson' });
        return;
      }

      const pack = buildWebGameQuestionPackFromLesson(lessonFullPath, ms);

      // Always return something so iframe can render an error instead of blank.
      if (typeof cb === 'function') {
        cb(pack);
      }
    } catch (e) {
      try {
        if (typeof cb === 'function') cb({ success: false, error: 'exception' });
      } catch (_) {}
    }
  });

  // WebGame (maze-quest): realtime state updates from students -> broadcast to all (teacher + students)
  socket.on('masterWebGameStateUpdate', (data) => {
    try {
      const ms = Number(data?.masterSlideNumber);
      const game = String(data?.game || '').trim();
      if (!Number.isFinite(ms) || ms <= 0) return;
      if (!game) return;

      // Only relay while the matching web master game is active.
      if (!masterGame || !isWebMasterGameType(masterGame.gameType)) return;
      if (Number(masterGame.masterSlideNumber) !== ms) return;

      const student = students.find(s => s && s.id === socket.id) || null;
      const name = student ? String(student.name || '').trim() : '';
      if (!name) return;

      // Keep state by name (per-student). Teacher is observer; still fine.
      masterGame.webState = masterGame.webState || { byName: {} };
      masterGame.webState.byName = masterGame.webState.byName || {};

      const prev = masterGame.webState.byName[name] || null;
      const prevFinished = !!prev?.finished;
      const nextFinished = !!data?.finished;

      masterGame.webState.byName[name] = {
        name,
        class: student?.class || '',
        x: Number(data?.x) || 0,
        y: Number(data?.y) || 0,
        avatar: String(data?.avatar || ''),
        keys: Number(data?.keys || 0),
        totalKeys: Number(data?.totalKeys || 0),
        doorOpen: !!data?.doorOpen,
        finished: !!data?.finished,
        score: Number(data?.score || 0),
        ts: Date.now()
      };

      // Completion event (student-side fireworks + history log). Only on transition false -> true.
      if (!prevFinished && nextFinished) {
        try {
          io.to(socket.id).emit('missionCompleted', {
            kind: 'master:webgame',
            masterSlideNumber: ms,
            gameType: masterGame.gameType,
            ts: Date.now(),
            message: '?? B?n d� ho�n th�nh tr� choi!'
          });
        } catch (_) {}

        try {
          const lp = currentLesson?.path ? String(currentLesson.path) : '';
          if (lp) {
            appendLessonActivityRecord(lp, {
              kind: 'missionCompleted',
              subKind: 'master:webgame',
              masterSlideNumber: ms,
              gameType: masterGame.gameType,
              studentName: name,
              score: Number(data?.score || 0),
              keys: Number(data?.keys || 0),
              totalKeys: Number(data?.totalKeys || 0)
            });
          }
        } catch (_) {}

        try { scheduleAutosave(); } catch (_) {}
      }

      // Prune stale entries (>12s)
      const cutoff = Date.now() - 12000;
      Object.keys(masterGame.webState.byName).forEach((k) => {
        const v = masterGame.webState.byName[k];
        if (!v || (Number(v.ts) || 0) < cutoff) delete masterGame.webState.byName[k];
      });

      const states = Object.keys(masterGame.webState.byName).map((k) => masterGame.webState.byName[k]);

      io.emit('masterWebGameStateUpdate', {
        masterSlideNumber: ms,
        gameType: masterGame.gameType,
        states
      });
    } catch (_) {}
  });

  // WebGame (maze-quest): effects (explosion/flower) relay
  socket.on('masterWebGameEffect', (data) => {
    try {
      const ms = Number(data?.masterSlideNumber);
      const game = String(data?.game || '').trim();
      if (!Number.isFinite(ms) || ms <= 0) return;
      if (!game) return;

      if (!masterGame || !isWebMasterGameType(masterGame.gameType)) return;
      if (Number(masterGame.masterSlideNumber) !== ms) return;

      io.emit('masterWebGameEffect', {
        masterSlideNumber: ms,
        gameType: masterGame.gameType,
        effect: String(data?.effect || ''),
        name: String(data?.name || ''),
        x: Number(data?.x),
        y: Number(data?.y),
        ttlMs: Number(data?.ttlMs),
        ts: Number(data?.ts) || Date.now()
      });
    } catch (_) {}
  });

  // Khi tất cả người chơi về đích: cho phép bấm "Xem kết quả" để hiện xếp hạng + phân phát điểm
  socket.on('requestMasterResults', (data) => {
    if (!masterGame) return;
    const requestedMasterSlideNumber = Number(data?.masterSlideNumber);
    if (Number.isFinite(requestedMasterSlideNumber) && Number(masterGame.masterSlideNumber) !== requestedMasterSlideNumber) {
      return;
    }

    // WebGame results
    if (isWebMasterGameType(masterGame.gameType)) {
      if (!masterGame.started || !masterGame.ended) return;

      const scoresArr = buildWebMasterScoresArray(masterGame);
      const finishOrder = scoresArr.map(x => x.name);
      const podium = {
        first: finishOrder[0] ? [finishOrder[0]] : [],
        second: finishOrder[1] ? [finishOrder[1]] : [],
        third: finishOrder[2] ? [finishOrder[2]] : []
      };

      // Award points for webgame results (same policy as race): 3/2/1/0.5
      const awards = buildMasterAwardsFromResults({ finishOrder, podium });
      applyMasterAwardsOnce(awards);

      const payload = {
        masterSlideNumber: masterGame.masterSlideNumber,
        gameType: masterGame.gameType,
        podium,
        finishOrder,
        awards,
        scores: scoresArr
      };

      if (teacherSocket) {
        io.to(teacherSocket).emit('masterResults', payload);
      }

      Object.keys(masterGame.players || {}).forEach((name) => {
        const st = students.find(s => s.name === name);
        if (st?.id) {
          io.to(st.id).emit('masterResults', payload);
        }
      });

      // Also send to all online students (simple + safe)
      students.filter(s => s && s.id).forEach((s) => {
        io.to(s.id).emit('masterResults', payload);
      });

      return;
    }

    const totalPlayers = Object.keys(masterGame.players || {}).length;
    const finishedCount = Array.isArray(masterGame.finishOrder) ? masterGame.finishOrder.length : 0;
    const allFinished = totalPlayers > 0 && finishedCount >= totalPlayers;
    if (!masterGame.started || !masterGame.ended || !allFinished) return;

    const groups = getMasterResultsGroups();
    const awards = buildMasterAwardsFromResults(groups);
    applyMasterAwardsOnce(awards);

    const payload = {
      masterSlideNumber: masterGame.masterSlideNumber,
      gameType: masterGame.gameType,
      podium: groups?.podium || { first: [], second: [], third: [] },
      finishOrder: groups?.finishOrder || [],
      awards
    };

    if (teacherSocket) {
      io.to(teacherSocket).emit('masterResults', payload);
    }

    Object.keys(masterGame.players || {}).forEach((name) => {
      const st = students.find(s => s.name === name);
      if (st?.id) {
        io.to(st.id).emit('masterResults', payload);
      }
    });
  });

  // Giáo viên hoặc Control bấm "Xem đáp án" - gửi kết quả về tất cả
  socket.on('revealAnswer', (data) => {
    console.log(`🔓 revealAnswer từ socket ${socket.id} (isControl: ${!!socket.__isControl}, isTeacher: ${socket.id === teacherSocket}), slide ${data?.slideNumber}`);
    
    // Chỉ cho phép từ teacher hoặc control
    if (socket.id !== teacherSocket && !socket.__isControl) {
      console.log(`🔓 Từ chối revealAnswer từ socket không phải teacher/control`);
      return;
    }
    
    console.log(`🔓 Xử lý revealAnswer slide ${data.slideNumber}`);
    revealAnswersForSlide(data.slideNumber, {
      modelAnswer: data.modelAnswer
    });
  });

  socket.on('finishQuiz', (data) => {
    console.log('🏁 Học sinh kết thúc bài thi:', data.name, '- Điểm:', data.score);
    
    // Tìm và cập nhật thông tin học sinh
    const student = students.find(s => s.name === data.name);
    if (student) {
      student.score = data.score;
      student.correct = data.correct;
      student.wrong = data.wrong;
      student.totalQuestions = Number.isFinite(Number(data.totalQuestions)) ? Number(data.totalQuestions) : student.totalQuestions;
      student.finishedAt = student.finishedAt || new Date().toISOString();
      student.lastSeen = new Date().toISOString();
      if (student.online !== false) student.online = true;
      
      // Gửi cập nhật cho teacher
      if (teacherSocket) {
        io.to(teacherSocket).emit('studentList', students);
        io.to(teacherSocket).emit('studentFinished', {
          name: data.name,
          score: data.score,
          correct: data.correct,
          wrong: data.wrong,
          totalQuestions: Number.isFinite(Number(data.totalQuestions)) ? Number(data.totalQuestions) : null,
          finishedAt: student.finishedAt
        });
      }
    }

    scheduleAutosave();
    
    // TODO: Có thể tự động gọi API export ở đây nếu muốn
    // Ví dụ: saveResultsToFile() hoặc sendToGoogleForm()
  });

  // Teacher triggers end-of-lesson summary for all
  socket.on('broadcastLessonSummary', (data) => {
    if (socket.id !== teacherSocket) return;
    const payload = buildLessonSummaryPayload(data?.sortMode);
    io.emit('lessonSummary', payload);
  });

  // Peergrade live update: student informs server => server forwards to teacher
  socket.on('peergradeChanged', (data) => {
    try {
      if (!teacherSocket) return;
      const targetSlideNumber = Number(data?.targetSlideNumber);
      const peerSlideNumber = Number(data?.peerSlideNumber);
      if (!Number.isFinite(targetSlideNumber) || !Number.isFinite(peerSlideNumber)) return;
      io.to(teacherSocket).emit('peergradeChanged', { targetSlideNumber, peerSlideNumber });
    } catch (e) {
      // ignore
    }
  });

  socket.on('disconnect', () => {
    connectedClients = connectedClients.filter(id => id !== socket.id);
    if (isTeacherSocketId(socket.id)) {
      try { teacherSockets.delete(socket.id); } catch (_) {}
      getActiveTeacherSocketIds();
      teacherSocket = null;
      io.emit('teacherDisconnected');
      if (getActiveTeacherSocketIds().length === 0) {
        markActiveRuntimeEnded('teacher-disconnected');
      }
      console.log('❌ Giáo viên đã ngắt kết nối');
    } else {
      const studentIndex = students.findIndex(s => s.id === socket.id);
      if (studentIndex !== -1) {
        const removed = students[studentIndex];
        console.log(`❌ Học sinh "${removed.name}" đã ngắt kết nối - xóa khỏi danh sách`);
        
        // Xóa học sinh khỏi danh sách
        students.splice(studentIndex, 1);
        
        // Cập nhật danh sách cho giáo viên
        if (teacherSocket) {
          io.to(teacherSocket).emit('studentList', students);
          io.to(teacherSocket).emit('studentLeft', { name: removed.name, totalStudents: students.length });
        }
      }
    }
  });
});

const MAX_PORT_RETRIES = 20;

function getServerIP() {
  const os = require('os');
  const networkInterfaces = os.networkInterfaces();
  for (const name of Object.keys(networkInterfaces)) {
    for (const net of networkInterfaces[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}

function logServerUrls(port) {
  const ip = getServerIP();
  const portStr = port === 80 ? '' : `:${port}`;
  const hostname = require('os').hostname();
  
  console.log(`\n${'═'.repeat(60)}`);
  console.log(`  🚀 SERVER ĐÃ KHỞI ĐỘNG THÀNH CÔNG!`);
  console.log(`${'═'.repeat(60)}`);
  console.log(`\n📍 ĐỊA CHỈ TRUY CẬP:`);
  console.log(`   ┌─────────────────────────────────────────────────────┐`);
  console.log(`   │  🖥️  Máy này:     http://localhost${portStr}            │`);
  console.log(`   │  🌐 Mạng LAN:    http://${ip}${portStr.padEnd(20)}│`);
  console.log(`   │  🏷️  Tên máy:     http://${hostname}.local${portStr.padEnd(8)}│`);
  console.log(`   └─────────────────────────────────────────────────────┘`);
  if (httpsPort) {
    const hps = httpsPort === 443 ? '' : `:${httpsPort}`;
    console.log(`   ┌─────────────────────────────────────────────────────┐`);
    console.log(`   │  🔒 HTTPS LAN:   https://${ip}${hps.padEnd(20)}│`);
    console.log(`   └─────────────────────────────────────────────────────┘`);
    console.log(`   📱 Điện thoại quét QR: dùng HTTPS để camera hoạt động`);
  }
  console.log(`\n👨‍🏫 GIÁO VIÊN: http://localhost${portStr}/lessons.html`);
  console.log(`👨‍🎓 HỌC SINH:  Quét QR trên trang chủ hoặc gõ http://${ip}${portStr}`);
  console.log(`\n💡 Mẹo: Đổi tên máy tính thành "baigiang" để học sinh gõ http://baigiang.local`);
  console.log(`${'═'.repeat(60)}\n`);
}

function listenOnce(port) {
  return new Promise((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      server.off('error', onError);
      server.off('listening', onListening);
    };

    const onError = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onListening = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    server.once('error', onError);
    server.once('listening', onListening);

    try {
      server.listen(port, '0.0.0.0');
    } catch (e) {
      onError(e);
    }
  });
}

async function startServerWithPortRetry(startPort) {
  let port = Number(startPort);
  if (!Number.isFinite(port) || port <= 0) port = 80;

  // Khôi phục bài giảng và dữ liệu từ phiên trước (nếu có)
  try {
    restoreCurrentLessonState();
  } catch (e) {
    console.warn('⚠️ Lỗi khi khôi phục lesson state:', e.message);
  }

  // Load danh sách học sinh từ Excel vào cache
  loadStudentExcelCache();

  for (let attempt = 0; attempt <= MAX_PORT_RETRIES; attempt += 1) {
    try {
      await listenOnce(port);
      await ensureSelfSignedCert();
      startHttpsServer(port);
      logServerUrls(port);
      
      // ===== Lazy Connection: Periodic cleanup idle connections =====
      setInterval(() => {
        const now = Date.now();
        const IDLE_THRESHOLD = 15 * 60 * 1000; // 15 phút
        let idleCount = 0;
        let activeCount = 0;
        
        io.sockets.sockets.forEach((s) => {
          const lastActivity = s.__lastActivity || now;
          const isIdle = s.__isIdle || false;
          const idleTime = now - lastActivity;
          
          if (isIdle && idleTime > IDLE_THRESHOLD) {
            // Ngắt kết nối idle quá lâu
            console.log('🧹 Cleanup idle socket:', s.id, '- idle', Math.round(idleTime/1000/60), 'phút');
            s.disconnect(true);
            idleCount++;
          } else if (!isIdle) {
            activeCount++;
          }
        });
        
        if (idleCount > 0 || activeCount > 0) {
          console.log(`📊 Connection stats: ${activeCount} active, ${idleCount} cleaned`);
        }
      }, 5 * 60 * 1000); // Chạy mỗi 5 phút
      
      return;
    } catch (err) {
      if (err && err.code === 'EADDRINUSE') {
        const nextPort = port + 1;
        console.warn(`⚠️ Port ${port} đang bận (EADDRINUSE). Thử port ${nextPort}...`);
        port = nextPort;
        continue;
      }
      console.error('❌ Lỗi server:', err);
      process.exit(1);
    }
  }

  console.error(`❌ Đã thử quá nhiều port liên tiếp (tối đa ${MAX_PORT_RETRIES + 1} lần). Hãy tắt chương trình đang dùng port hoặc chạy với PORT khác.`);
  console.error(`   Ví dụ: set PORT=3005 && npm start`);
  process.exit(1);
}

startServerWithPortRetry(BASE_PORT);



