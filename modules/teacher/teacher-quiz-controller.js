/**
 * Teacher Quiz Controller Module
 * Version: 1.0.0
 * 
 * Điều khiển quiz: chuyển slide, chấm điểm, hiển thị kết quả
 */

(function(window) {
  'use strict';

  const TeacherQuizController = {
    initialized: false,
    
    // State
    currentSlide: 1,
    totalSlides: 0,
    questions: [],
    
    // Grading
    autoGrade: true,
    showAnswersToStudents: false,
    
    // Master mode
    inMasterMode: false,
    masterConfig: null
  };

  // ==================== INITIALIZATION ====================

  TeacherQuizController.init = function(questions) {
    if (this.initialized) return this;
    
    console.log('📝 [QuizController] Initializing...');
    
    this.questions = questions || window.questions || [];
    this.totalSlides = this.questions.length;
    
    // Build slide thumbnails
    this.buildSlideThumbnails();
    
    // Setup keyboard navigation
    this.setupKeyboardNav();
    
    this.initialized = true;
    console.log('✅ [QuizController] Initialized with', this.totalSlides, 'slides');
    
    return this;
  };

  // ==================== NAVIGATION ====================

  TeacherQuizController.goToSlide = function(slideNumber) {
    if (slideNumber < 1 || slideNumber > this.totalSlides) {
      console.warn('Invalid slide number:', slideNumber);
      return;
    }
    
    const oldSlide = this.currentSlide;
    this.currentSlide = slideNumber;
    
    // Update global
    window.selectedSlide = slideNumber;
    
    // Hide old slide
    const oldEl = document.getElementById(`slide${oldSlide}`);
    if (oldEl) {
      oldEl.style.display = 'none';
      oldEl.classList.remove('active');
    }
    
    // Show new slide
    const newEl = document.getElementById(`slide${slideNumber}`);
    if (newEl) {
      newEl.style.display = 'block';
      newEl.classList.add('active');
    }
    
    // Update thumbnail selection
    this.updateThumbnailSelection(slideNumber);
    
    // Emit to students
    this.syncSlideToStudents(slideNumber);
    
    // Update UI
    this.updateSlideInfo(slideNumber);
    
    // Special handling for different slide types
    this.handleSlideTypeChange(slideNumber);
    
    console.log('📍 Navigated to slide', slideNumber);
  };

  TeacherQuizController.nextSlide = function() {
    if (this.currentSlide < this.totalSlides) {
      this.goToSlide(this.currentSlide + 1);
    }
  };

  TeacherQuizController.prevSlide = function() {
    if (this.currentSlide > 1) {
      this.goToSlide(this.currentSlide - 1);
    }
  };

  TeacherQuizController.goToFirst = function() {
    this.goToSlide(1);
  };

  TeacherQuizController.goToLast = function() {
    this.goToSlide(this.totalSlides);
  };

  TeacherQuizController.syncSlideToStudents = function(slideNumber) {
    const q = this.questions[slideNumber - 1];
    const slideId = (q && typeof q === 'object') ? String(q.id || '') : '';
    const slideType = (q && typeof q === 'object') ? String(q.type || '') : '';
    
    if (window.TeacherSocketHandlers) {
      window.TeacherSocketHandlers.navigateSlide(slideNumber, slideId, slideType);
    }
  };

  // ==================== SLIDE THUMBNAILS ====================

  TeacherQuizController.buildSlideThumbnails = function() {
    const container = document.getElementById('slideThumbnails');
    if (!container) return;
    
    container.innerHTML = '';
    
    this.questions.forEach((q, idx) => {
      const slideNum = idx + 1;
      const thumb = this.createThumbnail(q, slideNum);
      container.appendChild(thumb);
    });
  };

  TeacherQuizController.createThumbnail = function(question, slideNum) {
    const div = document.createElement('div');
    div.className = 'slide-thumbnail';
    div.id = `slide-thumb-${slideNum}`;
    
    // Get slide type and icon
    const typeInfo = this.getSlideTypeInfo(question);
    
    div.innerHTML = `
      <div class="thumb-number">${slideNum}</div>
      <div class="thumb-icon">${typeInfo.icon}</div>
      <div class="thumb-title">${this.truncate(typeInfo.title, 30)}</div>
      <div class="thumb-type">${typeInfo.type}</div>
      <div class="answer-badge" style="display:none;">0</div>
    `;
    
    div.addEventListener('click', () => this.goToSlide(slideNum));
    
    return div;
  };

  TeacherQuizController.getSlideTypeInfo = function(q) {
    if (typeof q === 'string') {
      return { icon: '📌', title: q, type: 'Tiêu đề' };
    }
    
    const type = String(q.type || '').toLowerCase();
    const title = q.question || q.title || q.content || '';
    
    const typeMap = {
      'boolean': { icon: '✓✗', type: 'Đúng/Sai' },
      'multiple': { icon: '🔘', type: 'Trắc nghiệm' },
      'fill': { icon: '✏️', type: 'Điền từ' },
      'fillkeotha': { icon: '🔤', type: 'Kéo thả từ' },
      'sort': { icon: '↕️', type: 'Sắp xếp' },
      'sapxepcau': { icon: '📝', type: 'Sắp xếp câu' },
      'ghepnoi': { icon: '🔗', type: 'Ghép nối' },
      'ghephinh': { icon: '🖼️', type: 'Ghép hình' },
      'essay': { icon: '📄', type: 'Tự luận' },
      'upload': { icon: '📤', type: 'Nộp file' },
      'peergrade': { icon: '👥', type: 'Chấm chéo' },
      'mindmap': { icon: '🧠', type: 'Mindmap' },
      'master': { icon: '🎮', type: 'Master' },
      'mastermedia': { icon: '🎬', type: 'Master Media' },
      'htmlpage': { icon: '🌐', type: 'HTML Page' },
      'infor': { icon: 'ℹ️', type: 'Thông tin' },
      'video': { icon: '🎥', type: 'Video' },
      'image': { icon: '🖼️', type: 'Hình ảnh' }
    };
    
    const info = typeMap[type] || { icon: '📋', type: type || 'Khác' };
    return { ...info, title };
  };

  TeacherQuizController.updateThumbnailSelection = function(slideNum) {
    // Remove old selection
    document.querySelectorAll('.slide-thumbnail.selected').forEach(el => {
      el.classList.remove('selected');
    });
    
    // Add new selection
    const thumb = document.getElementById(`slide-thumb-${slideNum}`);
    if (thumb) {
      thumb.classList.add('selected');
      thumb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  // ==================== GRADING ====================

  TeacherQuizController.revealAnswers = function(slideIndex) {
    const idx = slideIndex || this.currentSlide;
    
    this.showAnswersToStudents = true;
    
    if (window.TeacherSocketHandlers) {
      window.TeacherSocketHandlers.revealAnswers(idx);
    }
    
    console.log('👁️ Revealed answers for slide', idx);
  };

  TeacherQuizController.gradeManually = function(studentName, slideIndex, score, comment) {
    const data = {
      studentName,
      slideIndex: slideIndex || this.currentSlide,
      score,
      comment: comment || ''
    };
    
    if (window.TeacherSocketHandlers) {
      window.TeacherSocketHandlers.gradeSubmission(data);
    }
    
    console.log('📝 Graded:', studentName, 'Score:', score);
  };

  TeacherQuizController.getSlideResults = function(slideIndex) {
    const idx = slideIndex || this.currentSlide;
    return window.TeacherCore?.studentAnswers[idx] || [];
  };

  TeacherQuizController.showSlideResults = function(slideIndex) {
    const results = this.getSlideResults(slideIndex);
    
    if (window.TeacherUI?.showResultsModal) {
      window.TeacherUI.showResultsModal(results, slideIndex);
    }
  };

  // ==================== MASTER MODE ====================

  TeacherQuizController.startMasterMode = function(config) {
    this.inMasterMode = true;
    this.masterConfig = config || {};
    
    if (window.TeacherSocketHandlers) {
      window.TeacherSocketHandlers.startMaster(this.currentSlide, this.masterConfig);
    }
    
    console.log('🎮 Master mode started');
  };

  TeacherQuizController.endMasterMode = function() {
    this.inMasterMode = false;
    this.masterConfig = null;
    
    if (window.TeacherSocketHandlers) {
      window.TeacherSocketHandlers.endMaster();
    }
    
    console.log('🔚 Master mode ended');
  };

  TeacherQuizController.isInMasterMode = function() {
    return this.inMasterMode;
  };

  // ==================== TIMER ====================

  TeacherQuizController.startTimer = function(seconds) {
    if (window.TeacherSocketHandlers) {
      window.TeacherSocketHandlers.startTimer(seconds);
    }
  };

  TeacherQuizController.stopTimer = function() {
    if (window.TeacherSocketHandlers) {
      window.TeacherSocketHandlers.stopTimer();
    }
  };

  // ==================== KEYBOARD NAVIGATION ====================

  TeacherQuizController.setupKeyboardNav = function() {
    document.addEventListener('keydown', (e) => {
      // Skip if typing in input
      if (e.target.matches('input, textarea, [contenteditable]')) return;
      
      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
        case ' ':
          e.preventDefault();
          this.nextSlide();
          break;
          
        case 'ArrowLeft':
        case 'PageUp':
          e.preventDefault();
          this.prevSlide();
          break;
          
        case 'Home':
          e.preventDefault();
          this.goToFirst();
          break;
          
        case 'End':
          e.preventDefault();
          this.goToLast();
          break;
          
        case 'f':
        case 'F':
          if (!e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            this.toggleFullscreen();
          }
          break;
          
        case 'Escape':
          if (this.inMasterMode) {
            this.endMasterMode();
          }
          break;
      }
    });
  };

  // ==================== FULLSCREEN ====================

  TeacherQuizController.toggleFullscreen = function() {
    const elem = document.documentElement;
    
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (elem.requestFullscreen) {
        elem.requestFullscreen();
      } else if (elem.webkitRequestFullscreen) {
        elem.webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    }
  };

  // ==================== SLIDE TYPE HANDLING ====================

  TeacherQuizController.handleSlideTypeChange = function(slideNum) {
    const q = this.questions[slideNum - 1];
    if (!q || typeof q !== 'object') return;
    
    const type = String(q.type || '').toLowerCase();
    
    // Load lazy modules if needed
    switch (type) {
      case 'peergrade':
        window.ensureModuleLoaded?.('peergrade');
        break;
        
      case 'mindmap':
        window.ensureModuleLoaded?.('mindmap');
        break;
        
      case 'video':
      case 'mastermedia':
        window.ensureModuleLoaded?.('video');
        break;
    }
    
    // Special init for certain types
    if (type === 'mastermedia' && window.initMasterMedia) {
      window.initMasterMedia(slideNum);
    }
    
    if (type === 'mindmap' && window.initMindmap) {
      window.initMindmap(slideNum);
    }
  };

  // ==================== UTILITIES ====================

  TeacherQuizController.updateSlideInfo = function(slideNum) {
    const q = this.questions[slideNum - 1];
    const typeInfo = this.getSlideTypeInfo(q);
    
    const numEl = document.getElementById('currentSlideNumber');
    const totalEl = document.getElementById('totalSlides');
    const typeEl = document.getElementById('currentSlideType');
    
    if (numEl) numEl.textContent = slideNum;
    if (totalEl) totalEl.textContent = this.totalSlides;
    if (typeEl) typeEl.textContent = typeInfo.type;
  };

  TeacherQuizController.truncate = function(str, maxLen) {
    str = String(str || '');
    if (str.length <= maxLen) return str;
    return str.substring(0, maxLen - 3) + '...';
  };

  TeacherQuizController.getQuestionByIndex = function(idx) {
    return this.questions[idx - 1] || null;
  };

  TeacherQuizController.findSlideByType = function(type) {
    return this.questions.findIndex(q => 
      q && typeof q === 'object' && q.type === type
    ) + 1;
  };

  // ==================== END LESSON ====================

  TeacherQuizController.endLesson = function() {
    if (!confirm('Bạn có chắc muốn kết thúc bài giảng?')) return;
    
    if (window.TeacherSocketHandlers) {
      window.TeacherSocketHandlers.endLesson();
    }
    
    // Redirect to lessons page
    setTimeout(() => {
      window.location.href = '/lessons.html';
    }, 500);
  };

  // Backward compatibility
  window.goDirect = (n) => TeacherQuizController.goToSlide(n);
  window.nextSlide = () => TeacherQuizController.nextSlide();
  window.prevSlide = () => TeacherQuizController.prevSlide();
  window.revealAnswers = (n) => TeacherQuizController.revealAnswers(n);
  window.startMaster = (c) => TeacherQuizController.startMasterMode(c);
  window.endMaster = () => TeacherQuizController.endMasterMode();
  window.toggleFullscreen = () => TeacherQuizController.toggleFullscreen();

  // Export
  window.TeacherQuizController = TeacherQuizController;

})(window);
