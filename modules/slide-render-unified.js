/**
 * SLIDE RENDER UNIFIED - Module orchestrator đã tinh gọn
 * 
 * Mục đích: Entry point duy nhất để render slides cho cả teacher và student
 * Tất cả logic render đã được delegate cho SlideRenderers modules
 * 
 * Version: 2.0.0 (Tinh gọn - loại bỏ code trùng lặp)
 */

(function(window) {
  'use strict';

  const SlideRenderUnified = {
    version: '2.0.0'
  };

  // ==================== UTILITIES (tối thiểu) ====================
  
  const escapeHtml = (str) => {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  // ==================== SLIDE CREATION ====================

  /**
   * Tạo slide element hoàn chỉnh
   * @param {HTMLElement} container - Container để append slide
   * @param {Object} question - Dữ liệu câu hỏi
   * @param {number} slideNumber - Số thứ tự slide
   * @param {string} mode - 'student' hoặc 'teacher'
   * @returns {HTMLElement} Slide element đã tạo
   */
  SlideRenderUnified.createSlide = function(container, question, slideNumber, mode = 'student') {
    const q = question || {};
    const qType = String(q.type || '').trim().toLowerCase();
    
    // Tạo div slide
    const div = document.createElement('div');
    div.className = 'slide question';
    div.id = `slide${slideNumber}`;
    div.dataset.qtype = qType;

    // Tạo host element bên trong
    const host = document.createElement('div');
    host.className = 'slide-host';
    host.id = `slideHost${slideNumber}`;
    host.style.cssText = 'display:flex; flex-direction:column; flex:1 1 auto; min-height:0; width:100%; height:100%;';
    div.appendChild(host);

    // Render content vào host - DELEGATE cho SlideRenderers
    this.renderIntoHost(host, q, slideNumber, mode);

    // Append vào container
    if (container) {
      container.appendChild(div);
    }

    return div;
  };

  /**
   * Render nội dung vào host element
   * Delegate hoàn toàn cho SlideRenderers modules
   * @param {HTMLElement} host - Element để render vào
   * @param {Object} question - Dữ liệu câu hỏi
   * @param {number} slideNumber - Số thứ tự slide
   * @param {string} mode - 'student' hoặc 'teacher'
   */
  SlideRenderUnified.renderIntoHost = function(host, question, slideNumber, mode = 'student') {
    if (!host) return;
    
    const q = question || {};
    const qType = String(q.type || 'choice').trim().toLowerCase();

    // Các type câu hỏi sử dụng renderer đơn giản
    const simpleRenderTypes = ['choice', 'multiple', 'boolean', 'fill', 'fillkeotha', 'sort', 'sapxepcau', 
                               'ghepnoi', 'ghephinh', 'quantam', 'binhchonsao', 'upload'];
    
    // Ưu tiên SlideRenderSimple (module mới - full width, no scroll)
    if (simpleRenderTypes.includes(qType) && window.SlideRenderSimple && typeof window.SlideRenderSimple.render === 'function') {
      try {
        window.SlideRenderSimple.render(host, q, { mode, slideNumber });
        this.postRender(host, q, slideNumber, mode);
        return;
      } catch (e) {
        console.error('[SlideRenderUnified] SlideRenderSimple error:', e);
      }
    }
    
    // Fallback 1: SimpleSlideRender (module cũ)
    if (simpleRenderTypes.includes(qType) && window.SimpleSlideRender && typeof window.SimpleSlideRender.render === 'function') {
      try {
        window.SimpleSlideRender.render(host, q, { mode, slideNumber });
        this.postRender(host, q, slideNumber, mode);
        return;
      } catch (e) {
        console.error('[SlideRenderUnified] SimpleSlideRender error:', e);
      }
    }

    // Fallback 2: DELEGATE cho SlideRenderers
    if (window.SlideRenderers && typeof window.SlideRenderers.render === 'function') {
      try {
        const result = window.SlideRenderers.render(host, q, { mode, slideNumber });
        if (result) {
          this.postRender(host, q, slideNumber, mode);
          return;
        }
      } catch (e) {
        console.error('[SlideRenderUnified] SlideRenderers.render error:', e);
      }
    }

    // Fallback cuối cùng nếu không có renderer nào khả dụng
    host.innerHTML = `
      <div class="slide-content slide-fallback" style="text-align:center; padding:40px;">
        <div style="font-size:48px; margin-bottom:16px;">⚠️</div>
        <h3 style="color:#f59e0b; margin-bottom:12px;">Không thể hiển thị slide</h3>
        <p style="color:#64748b;">Loại: ${escapeHtml(qType)}</p>
        <p style="color:#94a3b8; font-size:14px;">Renderer module chưa được tải</p>
        <button onclick="location.reload()" style="margin-top:16px; padding:10px 20px; background:#3b82f6; color:white; border:none; border-radius:8px; cursor:pointer;">Tải lại trang</button>
      </div>
    `;
  };

  /**
   * Post-render hooks - xử lý sau khi render
   */
  SlideRenderUnified.postRender = function(host, q, slideNumber, mode) {
    // Math formulas
    if (window.MathFormula && typeof window.MathFormula.renderAll === 'function') {
      try { window.MathFormula.renderAll(host); } catch (_) {}
    }

    // Text formatting
    if (window.TextFormat && typeof window.TextFormat.processElement === 'function') {
      try { window.TextFormat.processElement(host); } catch (_) {}
    }

    // Auto-fit - delay để DOM sẵn sàng
    if (window.SlideRenderUtils && typeof window.SlideRenderUtils.mountQuestionCanvasScale === 'function') {
      requestAnimationFrame(function() {
        try { window.SlideRenderUtils.mountQuestionCanvasScale(host); } catch (_) {}
      });
    }
  };

  // ==================== TITLE SLIDE ====================

  SlideRenderUnified.createTitleSlide = function(container, title) {
    const div = document.createElement('div');
    div.className = 'slide question title-slide';
    div.id = 'slide1';
    div.innerHTML = `
      <div class="title-slide-content">
        <div class="title-icon">📚</div>
        <h1 class="title-text">${escapeHtml(title)}</h1>
        <p class="title-subtitle">Bài giảng điện tử</p>
      </div>
    `;
    if (container) {
      container.appendChild(div);
    }
    return div;
  };

  // ==================== BUILD ALL SLIDES ====================

  /**
   * Tạo tất cả slides từ questions array
   * @param {HTMLElement} container - Container element (quizForm)
   * @param {Array} questionsRaw - Mảng câu hỏi raw (có thể bao gồm title ở phần tử đầu)
   * @param {Object} options - { isStudent, isTeacher, hasTitleSlide, titleText, onSlideCreated }
   */
  SlideRenderUnified.buildAllSlides = function(container, questionsRaw, options = {}) {
    if (!container) return;

    container.innerHTML = '';
    
    const mode = options.isStudent ? 'student' : (options.isTeacher ? 'teacher' : 'student');
    const onSlideCreated = typeof options.onSlideCreated === 'function' ? options.onSlideCreated : null;
    
    // Xử lý dữ liệu: phần tử đầu có thể là title (string)
    let questions = [];
    let hasTitleSlide = options.hasTitleSlide || false;
    let titleText = options.titleText || '';
    
    if (Array.isArray(questionsRaw)) {
      questionsRaw.forEach((item, i) => {
        if (i === 0 && typeof item === 'string') {
          // Phần tử đầu là title
          hasTitleSlide = true;
          titleText = item;
        } else if (item && typeof item === 'object') {
          questions.push(item);
        }
      });
    }

    // Tạo title slide nếu có
    if (hasTitleSlide && titleText) {
      const titleSlide = this.createTitleSlide(container, titleText);
      if (titleSlide) titleSlide.classList.add('active');
    }

    // Tạo các slide câu hỏi
    questions.forEach((q, i) => {
      const slideNumber = hasTitleSlide ? i + 2 : i + 1;
      const slideEl = this.createSlide(container, q, slideNumber, mode);
      
      // Nếu không có title slide, slide đầu tiên cần active
      if (!hasTitleSlide && slideNumber === 1 && slideEl) {
        slideEl.classList.add('active');
      }
      
      if (onSlideCreated && slideEl) {
        try { onSlideCreated(slideEl, q, slideNumber); } catch (e) { console.warn('onSlideCreated error', e); }
      }
    });

    console.log(`[SlideRenderUnified] Built ${questions.length} slides for ${mode}`);
  };

  // ==================== UTILITY EXPORTS ====================
  
  SlideRenderUnified.escapeHtml = escapeHtml;

  // Export
  window.SlideRenderUnified = SlideRenderUnified;
  console.log('[SlideRenderUnified] Module loaded v' + SlideRenderUnified.version);

})(window);
