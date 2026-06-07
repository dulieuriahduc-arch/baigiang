/**
 * Teacher Core Module - State management & Authentication
 * Version: 1.0.0
 * 
 * Quản lý trạng thái, đăng nhập, phòng học của giáo viên
 */

(function(window) {
  'use strict';

  const TeacherCore = {
    initialized: false,
    
    // ===== STATE =====
    teacherName: '',
    teacherSchool: '',
    roomCode: '',
    lessonCode: '',
    currentLesson: '',
    currentLessonTitle: '',
    currentGrade: '',
    currentSubject: '',
    
    // Quiz state
    selectedSlide: 1,
    studentList: [],
    studentAnswers: {},
    slideStats: {},
    
    // Settings
    settings: {
      autoHideSidebar: true,
      showStudentNames: true,
      soundEnabled: true,
      animationsEnabled: true
    }
  };

  // ==================== INITIALIZATION ====================

  TeacherCore.init = function() {
    if (this.initialized) return this;
    
    console.log('🎓 [TeacherCore] Initializing...');
    
    // Restore login data
    this.restoreLoginData();
    
    // Restore settings
    this.restoreSettings();
    
    // Restore lesson data
    this.restoreLessonData();
    
    // Register Service Worker
    this.registerServiceWorker();
    
    this.initialized = true;
    console.log('✅ [TeacherCore] Initialized');
    
    return this;
  };

  // ==================== LOGIN ====================

  TeacherCore.restoreLoginData = function() {
    try {
      const saved = localStorage.getItem('teacherLoginData');
      if (saved) {
        const data = JSON.parse(saved);
        this.teacherName = data.name || '';
        this.teacherSchool = data.school || '';
        this.roomCode = data.roomCode || '';
        console.log('🔐 [TeacherCore] Restored login:', this.teacherName);
      }
    } catch (e) {
      console.warn('Failed to restore teacher login:', e);
    }
  };

  TeacherCore.saveLoginData = function(data) {
    this.teacherName = data.name || '';
    this.teacherSchool = data.school || '';
    this.roomCode = data.roomCode || '';
    
    localStorage.setItem('teacherLoginData', JSON.stringify({
      name: this.teacherName,
      school: this.teacherSchool,
      roomCode: this.roomCode
    }));
    
    sessionStorage.setItem('teacherLoggedIn', 'true');
  };

  TeacherCore.isLoggedIn = function() {
    return !!this.teacherName && sessionStorage.getItem('teacherLoggedIn') === 'true';
  };

  TeacherCore.logout = function() {
    this.teacherName = '';
    this.teacherSchool = '';
    this.roomCode = '';
    
    localStorage.removeItem('teacherLoginData');
    sessionStorage.removeItem('teacherLoggedIn');
    
    // Emit logout to server
    if (window.TeacherSocketHandlers?.socket) {
      window.TeacherSocketHandlers.socket.emit('teacherLogout');
    }
    
    // Reload to show login
    location.reload();
  };

  // ==================== LESSON ====================

  TeacherCore.restoreLessonData = function() {
    try {
      this.currentLesson = localStorage.getItem('currentLesson') || '';
      this.currentLessonTitle = localStorage.getItem('currentLessonTitle') || '';
      this.currentGrade = localStorage.getItem('currentGrade') || '';
      this.currentSubject = localStorage.getItem('currentSubject') || '';
      
      if (this.currentLesson) {
        console.log('📖 [TeacherCore] Restored lesson:', this.currentLessonTitle || this.currentLesson);
      }
    } catch (e) {
      console.warn('Failed to restore lesson data:', e);
    }
  };

  TeacherCore.setCurrentLesson = function(path, title, grade, subject) {
    this.currentLesson = path || '';
    this.currentLessonTitle = title || '';
    this.currentGrade = grade || '';
    this.currentSubject = subject || '';
    
    localStorage.setItem('currentLesson', this.currentLesson);
    localStorage.setItem('currentLessonTitle', this.currentLessonTitle);
    localStorage.setItem('currentGrade', this.currentGrade);
    localStorage.setItem('currentSubject', this.currentSubject);
  };

  TeacherCore.generateLessonCode = function() {
    // Generate 6-digit lesson code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    this.lessonCode = code;
    return code;
  };

  // ==================== STUDENTS ====================

  TeacherCore.addStudent = function(student) {
    const exists = this.studentList.find(s => 
      s.name === student.name && s.class === student.class
    );
    
    if (!exists) {
      this.studentList.push({
        name: student.name,
        class: student.class || '',
        rosterId: student.rosterId || null,
        joinedAt: Date.now(),
        score: 0,
        answered: 0,
        correct: 0
      });
    }
    
    return this.studentList;
  };

  TeacherCore.removeStudent = function(studentName) {
    this.studentList = this.studentList.filter(s => s.name !== studentName);
    return this.studentList;
  };

  TeacherCore.updateStudentStats = function(studentName, stats) {
    const student = this.studentList.find(s => s.name === studentName);
    if (student) {
      Object.assign(student, stats);
    }
  };

  TeacherCore.getStudentCount = function() {
    return this.studentList.length;
  };

  // ==================== SLIDE STATS ====================

  TeacherCore.updateSlideStats = function(slideIndex, stats) {
    this.slideStats[slideIndex] = {
      ...(this.slideStats[slideIndex] || {}),
      ...stats,
      updatedAt: Date.now()
    };
  };

  TeacherCore.getSlideStats = function(slideIndex) {
    return this.slideStats[slideIndex] || {
      answered: 0,
      correct: 0,
      wrong: 0
    };
  };

  // ==================== SETTINGS ====================

  TeacherCore.restoreSettings = function() {
    try {
      const saved = localStorage.getItem('teacherSettings');
      if (saved) {
        this.settings = { ...this.settings, ...JSON.parse(saved) };
      }
    } catch (e) {
      console.warn('Failed to restore settings:', e);
    }
  };

  TeacherCore.saveSettings = function(newSettings) {
    this.settings = { ...this.settings, ...newSettings };
    localStorage.setItem('teacherSettings', JSON.stringify(this.settings));
  };

  TeacherCore.getSetting = function(key) {
    return this.settings[key];
  };

  // ==================== SERVICE WORKER ====================

  TeacherCore.registerServiceWorker = function() {
    if (!('serviceWorker' in navigator)) {
      console.log('⚠️ Service Worker not supported');
      return;
    }

    navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .then(reg => {
        console.log('✅ Service Worker registered:', reg.scope);
        
        // Check for updates
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              console.log('📦 New version available!');
              this.showUpdateNotification();
            }
          });
        });
      })
      .catch(err => {
        console.warn('Service Worker registration failed:', err);
      });
  };

  TeacherCore.showUpdateNotification = function() {
    if (window.TeacherUI?.showToast) {
      window.TeacherUI.showToast('Có phiên bản mới! Reload để cập nhật.', 'info', 10000);
    }
  };

  // ==================== CACHE MANAGEMENT ====================

  TeacherCore.clearCache = async function() {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(key => caches.delete(key)));
      console.log('🗑️ Cache cleared');
    }
    
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_CACHE' });
    }
  };

  TeacherCore.getCacheStats = async function() {
    if (!('caches' in window)) return null;
    
    const stats = { totalSize: 0, entries: 0, caches: [] };
    const keys = await caches.keys();
    
    for (const key of keys) {
      const cache = await caches.open(key);
      const requests = await cache.keys();
      stats.caches.push({ name: key, entries: requests.length });
      stats.entries += requests.length;
    }
    
    return stats;
  };

  // ==================== UTILITIES ====================

  TeacherCore.formatTime = function(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  TeacherCore.generateId = function() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
  };

  // Backward compatibility
  window.getTeacherName = () => TeacherCore.teacherName;
  window.getTeacherSchool = () => TeacherCore.teacherSchool;
  window.getRoomCode = () => TeacherCore.roomCode;
  window.getLessonCode = () => TeacherCore.lessonCode;

  // Export
  window.TeacherCore = TeacherCore;

})(window);
