/**
 * Student Navigation Module
 * Điều hướng slide
 * 
 * @module StudentNavigation
 * @version 1.0.0
 * @requires StudentState
 */
(function() {
  'use strict';

  const Navigation = {
    
    /**
     * Khởi tạo navigation
     */
    init() {
      this._bindKeyboard();
      this._bindSwipe();
      this._bindButtons();
      console.log('✅ StudentNavigation initialized');
    },
    
    /**
     * Chuyển đến slide
     * @param {number} slideNumber - Số slide (1-based)
     * @param {Object} options - Tùy chọn
     */
    goToSlide(slideNumber, options = {}) {
      const state = window.StudentState;
      if (!state) return;
      
      const total = state.totalSlides || document.querySelectorAll('#slides-container > .slide').length;
      
      // Validate
      if (slideNumber < 1 || slideNumber > total) {
        console.warn('Slide number out of range:', slideNumber);
        return;
      }
      
      // Kiểm tra sync mode
      if (state.isSyncMode && !options.force) {
        if (slideNumber > state.teacherMaxSlide) {
          console.warn('Sync mode: không thể vượt slide giáo viên');
          this._showSyncWarning();
          return;
        }
      }
      
      const oldSlide = state.currentSlide;
      state.currentSlide = slideNumber;
      
      // Ẩn tất cả slide
      const allSlides = document.querySelectorAll('#slides-container > .slide');
      console.log('🧭 [Nav] goToSlide:', slideNumber, 'total slides in DOM:', allSlides.length);
      
      allSlides.forEach((slide, i) => {
        const isActive = (i + 1) === slideNumber;
        slide.classList.toggle('active', isActive);
        slide.style.display = isActive ? 'block' : 'none';
        if (isActive) {
          console.log('🧭 [Nav] Activated slide:', slide.id);
        }
      });
      
      // Cập nhật UI
      this._updateNavUI(slideNumber, total);
      
      // Scroll lên đầu
      const slideEl = document.getElementById('slide' + slideNumber);
      if (slideEl) {
        slideEl.scrollTop = 0;
      }
      
      // Dispatch event
      document.dispatchEvent(new CustomEvent('student:slide:changed', {
        detail: { from: oldSlide, to: slideNumber, total }
      }));
      
      // Trigger các module post-render
      this._triggerPostRender(slideNumber);
    },
    
    /**
     * Slide tiếp theo
     */
    next() {
      const state = window.StudentState;
      if (!state) return;
      this.goToSlide(state.currentSlide + 1);
    },
    
    /**
     * Slide trước
     */
    prev() {
      const state = window.StudentState;
      if (!state) return;
      this.goToSlide(state.currentSlide - 1);
    },
    
    /**
     * Slide đầu tiên
     */
    first() {
      this.goToSlide(1);
    },
    
    /**
     * Slide cuối cùng
     */
    last() {
      const state = window.StudentState;
      const max = state?.isSyncMode ? state.teacherMaxSlide : state.totalSlides;
      this.goToSlide(max);
    },
    
    /**
     * Toggle sync mode
     */
    toggleSyncMode() {
      const state = window.StudentState;
      if (!state) return;
      
      state.isSyncMode = !state.isSyncMode;
      
      // Cập nhật UI
      const syncBtn = document.getElementById('syncModeBtn');
      if (syncBtn) {
        syncBtn.classList.toggle('active', state.isSyncMode);
        syncBtn.textContent = state.isSyncMode ? '🔗 Sync ON' : '🔓 Sync OFF';
      }
      
      document.dispatchEvent(new CustomEvent('student:sync:toggled', {
        detail: { isSyncMode: state.isSyncMode }
      }));
    },
    
    /**
     * Bind keyboard navigation
     */
    _bindKeyboard() {
      document.addEventListener('keydown', (e) => {
        // Không xử lý nếu đang focus vào input
        if (e.target.matches('input, textarea, [contenteditable]')) return;
        
        switch (e.key) {
          case 'ArrowRight':
          case 'PageDown':
          case ' ':
            e.preventDefault();
            this.next();
            break;
            
          case 'ArrowLeft':
          case 'PageUp':
            e.preventDefault();
            this.prev();
            break;
            
          case 'Home':
            e.preventDefault();
            this.first();
            break;
            
          case 'End':
            e.preventDefault();
            this.last();
            break;
        }
      });
    },
    
    /**
     * Bind swipe navigation
     */
    _bindSwipe() {
      let touchStartX = 0;
      let touchStartY = 0;
      
      document.addEventListener('touchstart', (e) => {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }, { passive: true });
      
      document.addEventListener('touchend', (e) => {
        const touchEndX = e.changedTouches[0].clientX;
        const touchEndY = e.changedTouches[0].clientY;
        
        const deltaX = touchEndX - touchStartX;
        const deltaY = touchEndY - touchStartY;
        
        // Chỉ xử lý swipe ngang
        if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 50) {
          if (deltaX < 0) {
            this.next();
          } else {
            this.prev();
          }
        }
      }, { passive: true });
    },
    
    /**
     * Bind navigation buttons
     */
    _bindButtons() {
      document.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-nav]');
        if (!btn) return;
        
        const action = btn.dataset.nav;
        switch (action) {
          case 'prev':
            this.prev();
            break;
          case 'next':
            this.next();
            break;
          case 'first':
            this.first();
            break;
          case 'last':
            this.last();
            break;
          case 'sync':
            this.toggleSyncMode();
            break;
        }
      });
    },
    
    /**
     * Cập nhật UI navigation
     */
    _updateNavUI(current, total) {
      // Counter
      const counter = document.getElementById('slideCounter');
      if (counter) {
        counter.textContent = `${current} / ${total}`;
      }
      
      // Progress bar
      const progress = document.getElementById('slideProgress');
      if (progress) {
        progress.style.width = `${(current / total) * 100}%`;
      }
      
      // Prev/Next buttons
      const prevBtn = document.querySelector('[data-nav="prev"]');
      const nextBtn = document.querySelector('[data-nav="next"]');
      
      if (prevBtn) {
        prevBtn.disabled = current <= 1;
      }
      
      if (nextBtn) {
        const state = window.StudentState;
        const max = state?.isSyncMode ? state.teacherMaxSlide : total;
        nextBtn.disabled = current >= max;
      }
    },
    
    /**
     * Hiển thị cảnh báo sync mode
     */
    _showSyncWarning() {
      // Có thể dùng toast hoặc notification
      console.info('📌 Đang ở chế độ đồng bộ. Chờ giáo viên chuyển slide.');
    },
    
    /**
     * Trigger post-render hooks
     */
    _triggerPostRender(slideNumber) {
      const state = window.StudentState;
      if (!state) return;
      
      const qIndex = state.getQuestionIndex(slideNumber);
      const question = state.questions[qIndex];
      
      const slideEl = document.getElementById('slide' + slideNumber);
      
      // SlideInfor - LUÔN gọi để xử lý cả entering và leaving info slides
      // Kể cả khi question là null (title slide), vẫn phải gọi để gỡ class sli-present-info
      if (window.SlideInforPresent?.applyStudent) {
        try {
          SlideInforPresent.applyStudent({ slideEl, question: question || null });
        } catch (e) {}
      }
      
      if (!question || !slideEl) return;
      
      // Mindmap
      if (question.type === 'mindmap') {
        if (window.MindmapInteractive) {
          try {
            MindmapInteractive.init(slideEl, question);
          } catch (e) {}
        }
      }
      
      // Math formulas
      if (window.MathFormulaModule) {
        try {
          MathFormulaModule.renderAll(slideEl);
        } catch (e) {}
      }
    }
  };

  // Export
  window.StudentNavigation = Navigation;
  
  console.log('✅ StudentNavigation module loaded');
})();
