/**
 * Student Quiz Renderer Module - Lazy rendering slides
 * Chỉ render slide khi cần thiết để tối ưu performance
 * Version: 1.0.0
 */

(function(window) {
  'use strict';

  const StudentQuizRenderer = {
    quizForm: null,
    renderedSlides: new Set(),
    slideElements: new Map(),
    pendingRenders: new Map()
  };

  /**
   * Escape HTML để tránh XSS
   */
  StudentQuizRenderer.escapeHtml = function(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  // ==================== INITIALIZATION ====================

  /**
   * Khởi tạo renderer
   */
  StudentQuizRenderer.init = function(quizFormId = 'quizForm') {
    this.quizForm = document.getElementById(quizFormId);
    if (!this.quizForm) {
      console.error('[QuizRenderer] quizForm not found');
      return this;
    }
    
    console.log('🎨 [QuizRenderer] Initializing...');
    
    // Tạo placeholder cho tất cả slides
    this.createPlaceholders();
    
    console.log('✅ [QuizRenderer] Created placeholders for', 
      window.StudentCore?.questions?.length || 0, 'slides');
    
    return this;
  };

  /**
   * Tạo placeholder elements cho tất cả slides (không render content)
   */
  StudentQuizRenderer.createPlaceholders = function() {
    const core = window.StudentCore;
    if (!core || !core.questions) return;
    
    // Clear existing
    this.quizForm.innerHTML = '';
    this.renderedSlides.clear();
    this.slideElements.clear();
    
    // Tạo title slide nếu có
    if (core.hasTitleSlide && window.questionsData?.[0]) {
      this.createTitleSlide(window.questionsData[0]);
    }
    
    // Tạo placeholder cho mỗi question
    core.questions.forEach((q, i) => {
      const slideNumber = core.getSlideNumber(i);
      this.createSlidePlaceholder(slideNumber, q);
    });
  };

  /**
   * Tạo title slide
   */
  StudentQuizRenderer.createTitleSlide = function(title) {
    const div = document.createElement('div');
    div.className = 'slide question title-slide';
    div.id = 'slide1';
    div.dataset.rendered = 'true';
    
    div.innerHTML = `
      <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:calc(100vh - 92px); height:100%; width:100%; text-align:center; padding:40px 20px; background:linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius:20px; box-shadow:0 8px 32px rgba(0,0,0,0.3);">
        <div style="font-size:64px; margin-bottom:20px;">📚</div>
        <div style="font-size:clamp(24px, 4vw, 36px); font-weight:700; color:white; line-height:1.4; margin-bottom:15px; text-shadow:2px 2px 4px rgba(0,0,0,0.2);">${title}</div>
        <div style="font-size:clamp(14px, 2vw, 18px); color:rgba(255,255,255,0.9); font-weight:500;">Bài giảng điện tử</div>
      </div>
    `;
    
    this.quizForm.appendChild(div);
    this.slideElements.set(1, div);
    this.renderedSlides.add(1);
  };

  /**
   * Tạo placeholder slide (chưa render content)
   */
  StudentQuizRenderer.createSlidePlaceholder = function(slideNumber, q) {
    const div = document.createElement('div');
    div.className = 'slide question';
    div.id = `slide${slideNumber}`;
    div.dataset.qtype = q?.type || '';
    div.dataset.rendered = 'false';
    
    // Placeholder loading
    div.innerHTML = `
      <div class="slide-loading" style="display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:200px; color:#64748b;">
        <div style="font-size:32px; margin-bottom:12px;">⏳</div>
        <div style="font-weight:600;">Đang tải slide ${slideNumber}...</div>
      </div>
    `;
    
    this.quizForm.appendChild(div);
    this.slideElements.set(slideNumber, div);
  };

  // ==================== LAZY RENDERING ====================

  /**
   * Render slide khi cần (lazy)
   */
  StudentQuizRenderer.ensureRendered = function(slideNumber) {
    if (this.renderedSlides.has(slideNumber)) {
      return Promise.resolve(true);
    }
    
    // Check if already pending
    if (this.pendingRenders.has(slideNumber)) {
      return this.pendingRenders.get(slideNumber);
    }
    
    const promise = this.renderSlide(slideNumber);
    this.pendingRenders.set(slideNumber, promise);
    
    promise.finally(() => {
      this.pendingRenders.delete(slideNumber);
    });
    
    return promise;
  };

  /**
   * Render một slide
   */
  StudentQuizRenderer.renderSlide = async function(slideNumber) {
    const core = window.StudentCore;
    if (!core) return false;
    
    // Title slide đã render
    if (core.isTitleSlide(slideNumber)) {
      return true;
    }
    
    const q = core.getQuestionBySlide(slideNumber);
    if (!q) {
      console.warn('[QuizRenderer] Question not found for slide:', slideNumber);
      return false;
    }
    
    const div = this.slideElements.get(slideNumber);
    if (!div) {
      console.warn('[QuizRenderer] Slide element not found:', slideNumber);
      return false;
    }
    
    console.log('🎨 [QuizRenderer] Rendering slide:', slideNumber, 'type:', q.type);
    
    try {
      // Ưu tiên sử dụng SlideRenderSimple - module đơn giản, full width
      if (window.SlideRenderSimple && typeof window.SlideRenderSimple.render === 'function') {
        console.log('[QuizRenderer] Using SlideRenderSimple for slide:', slideNumber);
        window.SlideRenderSimple.render(div, q, { mode: 'student', slideNumber });
        div.dataset.rendered = 'true';
        this.renderedSlides.add(slideNumber);
        return true;
      }
      
      // Fallback: Sử dụng SlideRenderers nếu có (render trực tiếp vào host)
      if (window.SlideRenderers && typeof window.SlideRenderers.render === 'function') {
        const result = window.SlideRenderers.render(div, q, { mode: 'student', slideNumber });
        if (result) {
          div.dataset.rendered = 'true';
          await this.postRenderSlide(slideNumber, q, div);
          this.renderedSlides.add(slideNumber);
          return true;
        }
      }
      
      // Fallback: Generate HTML theo cách cũ
      const html = await this.generateSlideHtml(slideNumber, q);
      div.innerHTML = html;
      div.dataset.rendered = 'true';
      
      // Post-render hooks
      await this.postRenderSlide(slideNumber, q, div);
      
      this.renderedSlides.add(slideNumber);
      return true;
      
    } catch (e) {
      console.error('[QuizRenderer] Failed to render slide:', slideNumber, e);
      div.innerHTML = `
        <div style="padding:20px; color:#ef4444; text-align:center;">
          <div style="font-size:32px; margin-bottom:12px;">❌</div>
          <div>Lỗi tải slide ${slideNumber}</div>
          <button onclick="StudentQuizRenderer.renderSlide(${slideNumber})" style="margin-top:12px; padding:8px 16px; background:#3b82f6; color:white; border:none; border-radius:6px; cursor:pointer;">Thử lại</button>
        </div>
      `;
      return false;
    }
  };

  /**
   * Pre-render các slides kế tiếp (background)
   */
  StudentQuizRenderer.preRenderAdjacent = function(currentSlide, count = 2) {
    const core = window.StudentCore;
    if (!core) return;
    
    const total = core.getTotalSlides();
    
    // Pre-render next slides
    for (let i = 1; i <= count; i++) {
      const next = currentSlide + i;
      if (next <= total && !this.renderedSlides.has(next)) {
        // Render in background with low priority
        requestIdleCallback?.(() => {
          this.ensureRendered(next);
        }) || setTimeout(() => {
          this.ensureRendered(next);
        }, 100 * i);
      }
    }
    
    // Pre-render previous slide
    const prev = currentSlide - 1;
    if (prev >= 1 && !this.renderedSlides.has(prev)) {
      requestIdleCallback?.(() => {
        this.ensureRendered(prev);
      }) || setTimeout(() => {
        this.ensureRendered(prev);
      }, 300);
    }
  };

  // ==================== HTML GENERATION ====================

  /**
   * Generate HTML cho slide
   */
  StudentQuizRenderer.generateSlideHtml = async function(slideNumber, q) {
    const qType = String(q.type || '').trim();
    const name = `q${slideNumber}`;
    
    // Delegate to type-specific renderer
    const renderer = this.typeRenderers[qType];
    if (renderer) {
      return await renderer.call(this, slideNumber, q, name);
    }
    
    // Default: single/multiple choice
    return this.renderDefaultQuestion(slideNumber, q, name);
  };

  /**
   * Type-specific renderers
   */
  StudentQuizRenderer.typeRenderers = {
    // Info/Content slides
    info: function(slideNumber, q) {
      return this.renderInfoSlide(slideNumber, q);
    },
    
    masterinfor: function(slideNumber, q) {
      return this.renderInfoSlide(slideNumber, q);
    },
    
    content: function(slideNumber, q) {
      return this.renderInfoSlide(slideNumber, q);
    },
    
    // Master câu hỏi
    master: function(slideNumber, q) {
      return this.renderMasterSlide(slideNumber, q);
    },
    
    // Mindmap
    mindmap: function(slideNumber, q) {
      return this.renderMindmapSlide(slideNumber, q);
    },
    
    // Boolean
    boolean: function(slideNumber, q, name) {
      return this.renderBooleanQuestion(slideNumber, q, name);
    },
    
    // Multiple choice
    multiple: function(slideNumber, q, name) {
      return this.renderMultipleQuestion(slideNumber, q, name);
    },
    
    // Fill in blank
    fill: function(slideNumber, q) {
      return this.renderFillQuestion(slideNumber, q);
    },
    
    // Fill kéo thả
    fillkeotha: function(slideNumber, q) {
      return this.renderFillKeoThaQuestion(slideNumber, q);
    },
    
    // Sort
    sort: function(slideNumber, q) {
      return this.renderSortQuestion(slideNumber, q);
    },
    
    // Sắp xếp câu
    sapxepcau: function(slideNumber, q) {
      return this.renderSapXepCauQuestion(slideNumber, q);
    },
    
    // Ghép nối
    ghepnoi: function(slideNumber, q) {
      return this.renderGhepNoiQuestion(slideNumber, q);
    },
    
    // Ghép hình
    ghephinh: function(slideNumber, q) {
      return this.renderGhepHinhQuestion(slideNumber, q);
    },
    
    // Essay
    essay: function(slideNumber, q) {
      return this.renderEssayQuestion(slideNumber, q);
    },
    
    // Upload
    upload: function(slideNumber, q) {
      return `<div id="uploadQuestionHost${slideNumber}" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0; min-width:0; width:100%; box-sizing:border-box;"></div>`;
    },
    
    // Peer grade
    peergrade: function(slideNumber, q) {
      return `<div id="peergradeStudent${slideNumber}"></div>`;
    },
    
    rubric: function(slideNumber, q) {
      return `<div id="peergradeStudent${slideNumber}"></div>`;
    },
    
    // Quan tâm
    quantam: function(slideNumber, q) {
      return this.renderQuanTamQuestion(slideNumber, q);
    },
    
    // Bình chọn sao
    binhchonsao: function(slideNumber, q) {
      return this.renderBinhChonSaoQuestion(slideNumber, q);
    },
    
    // HTML Page
    htmlpage: function(slideNumber, q) {
      return `<div id="shpStudentHost${slideNumber}" style="width:100%; min-height:100%; box-sizing:border-box;"></div>`;
    },
    
    // Master media
    mastermedia: function(slideNumber, q) {
      return this.renderMasterMediaSlide(slideNumber, q);
    }
  };

  // ==================== SPECIFIC RENDERERS ====================

  /**
   * Render default question (single choice)
   */
  StudentQuizRenderer.renderDefaultQuestion = function(slideNumber, q, name) {
    let html = '';
    
    // Question text
    if (q.text) {
      html += `<p style="white-space: pre-wrap; line-height: 1.8;"><strong>${q.text}</strong></p>`;
    }
    
    // Content
    if (q.content) {
      html += `<div class="question-content" style="background:#f0f9ff; padding:15px; border-radius:8px; margin:15px 0; border-left:4px solid #667eea; white-space: pre-wrap; line-height: 1.8; text-align:left;">${q.content}</div>`;
    }
    
    // Media
    html += this.renderMedia(q.url);
    
    // Options
    const opts = window.StudentCore?.normalizeOptions(q.options) || [];
    if (opts.length > 0) {
      html += `<div class="options-grid">`;
      opts.forEach((opt, idx) => {
        const parsed = window.OptionImageHelper?.parseOption(opt) || { text: opt, image: '' };
        const hasImg = !!parsed.image;
        let optContent = this.escapeHtml(parsed.text);
        if (hasImg) {
          optContent = `<span style="display:inline-flex;align-items:center;gap:8px;"><img src="${this.escapeHtml(parsed.image)}" style="max-height:48px;max-width:80px;border-radius:6px;object-fit:contain;cursor:pointer;" onclick="window.OptionImageHelper?.showImagePopup(this.src,event);event.stopPropagation();" onerror="this.style.display='none'">${optContent ? `<span>${optContent}</span>` : ''}</span>`;
        }
        html += `<label class="${hasImg ? 'has-image' : ''}"><input type="radio" name="${name}" value="${idx}"><span>${optContent}</span></label>`;
      });
      html += `</div>`;
    }
    
    // Feedback and button
    html += `<div id="feedback${slideNumber}"></div>`;
    html += `<button type="button" onclick="checkAnswer(${slideNumber})">Nộp bài</button>`;
    
    return html;
  };

  /**
   * Render boolean question
   */
  StudentQuizRenderer.renderBooleanQuestion = function(slideNumber, q, name) {
    let html = '';
    
    if (q.text) {
      html += `<p style="white-space: pre-wrap; line-height: 1.8;"><strong>${q.text}</strong></p>`;
    }
    
    if (q.content) {
      html += `<div class="question-content" style="background:#f0f9ff; padding:15px; border-radius:8px; margin:15px 0; border-left:4px solid #667eea; white-space: pre-wrap; line-height: 1.8; text-align:left;">${q.content}</div>`;
    }
    
    html += this.renderMedia(q.url);
    
    html += `<div class="options-grid">`;
    html += `<label><input type="radio" name="${name}" value="true"><span>Đúng</span></label>`;
    html += `<label><input type="radio" name="${name}" value="false"><span>Sai</span></label>`;
    html += `</div>`;
    
    html += `<div id="feedback${slideNumber}"></div>`;
    html += `<button type="button" onclick="checkAnswer(${slideNumber})">Nộp bài</button>`;
    
    return html;
  };

  /**
   * Render multiple choice question
   */
  StudentQuizRenderer.renderMultipleQuestion = function(slideNumber, q, name) {
    let html = '';
    
    if (q.text) {
      html += `<p style="white-space: pre-wrap; line-height: 1.8;"><strong>${q.text}</strong></p>`;
    }
    
    if (q.content) {
      html += `<div class="question-content" style="background:#f0f9ff; padding:15px; border-radius:8px; margin:15px 0; border-left:4px solid #667eea; white-space: pre-wrap; line-height: 1.8; text-align:left;">${q.content}</div>`;
    }
    
    html += this.renderMedia(q.url);
    
    const opts = window.StudentCore?.normalizeOptions(q.options) || [];
    html += `<div class="options-grid">`;
    opts.forEach((opt, idx) => {
      const parsed = window.OptionImageHelper?.parseOption(opt) || { text: opt, image: '' };
      const hasImg = !!parsed.image;
      let optContent = this.escapeHtml(parsed.text);
      if (hasImg) {
        optContent = `<span style="display:inline-flex;align-items:center;gap:8px;"><img src="${this.escapeHtml(parsed.image)}" style="max-height:48px;max-width:80px;border-radius:6px;object-fit:contain;cursor:pointer;" onclick="window.OptionImageHelper?.showImagePopup(this.src,event);event.stopPropagation();" onerror="this.style.display='none'">${optContent ? `<span>${optContent}</span>` : ''}</span>`;
      }
      html += `<label class="${hasImg ? 'has-image' : ''}"><input type="checkbox" name="${name}" value="${idx}"><span>${optContent}</span></label>`;
    });
    html += `</div>`;
    
    html += `<div id="feedback${slideNumber}"></div>`;
    html += `<button type="button" onclick="checkAnswer(${slideNumber})">Nộp bài</button>`;
    
    return html;
  };

  /**
   * Render fill question
   */
  StudentQuizRenderer.renderFillQuestion = function(slideNumber, q) {
    const parts = String(q.text || '').split('_');
    let html = `<h3>Điền từ còn thiếu vào ô trống.</h3><p style="font-size:1.2rem; line-height:2.5;"><strong>`;
    
    parts.forEach((part, idx) => {
      html += part;
      if (idx < parts.length - 1) {
        html += `<input type="text" name="q${slideNumber}_${idx}" style="font-size:1.2rem; padding:8px 12px; margin:0 8px; border:2px solid #667eea; border-radius:6px; width:150px; text-align:center;" placeholder="...">`;
      }
    });
    
    html += `</strong></p>`;
    html += `<div id="feedback${slideNumber}"></div>`;
    html += `<button type="button" onclick="checkAnswer(${slideNumber})">Nộp bài</button>`;
    
    return html;
  };

  /**
   * Render fill kéo thả question
   */
  StudentQuizRenderer.renderFillKeoThaQuestion = function(slideNumber, q) {
    const parts = String(q.text || '').split('_');
    const numBlanks = parts.length - 1;
    
    let html = `<p><strong>`;
    parts.forEach((part, idx) => {
      html += part;
      if (idx < numBlanks) {
        html += `<span class="fill-slot" data-blank-index="${idx}"></span>`;
      }
    });
    html += `</strong></p>`;
    
    // Options
    const opts = window.StudentCore?.shuffleArray(
      window.StudentCore?.normalizeOptions(q.options) || []
    ) || [];
    
    html += `<div class="fill-options">`;
    opts.forEach(opt => {
      html += `<div class="fill-option">${opt}</div>`;
    });
    html += `</div>`;
    
    html += `<div id="feedback${slideNumber}"></div>`;
    html += `<button type="button" onclick="checkAnswer(${slideNumber})">Nộp bài</button>`;
    
    return html;
  };

  /**
   * Render sort question
   */
  StudentQuizRenderer.renderSortQuestion = function(slideNumber, q) {
    let html = '';
    
    if (q.text) {
      html += `<p style="white-space: pre-wrap; line-height: 1.8;"><strong>${q.text}</strong></p>`;
    }
    
    let sortItems = [];
    if (Array.isArray(q.options) && q.options.length) {
      sortItems = q.options.slice();
    } else if (Array.isArray(q.answer)) {
      sortItems = q.answer.slice();
    }
    
    // Shuffle
    sortItems = window.StudentCore?.shuffleArray(sortItems) || sortItems;
    
    html += `<div class="sort-wrap">
      <div id="sortSource${slideNumber}" class="sort-source">
        ${sortItems.map(opt => `<div class="sort-item" data-value="${String(opt).replace(/"/g,'&quot;')}" onclick="sortItemClick(this,${slideNumber})">
          <span class="sort-text">${opt}</span>
          <span class="sort-btn">&#9654;</span>
        </div>`).join('')}
      </div>
      <div id="sortTarget${slideNumber}" class="sort-target empty"></div>
    </div>`;
    
    html += `<div id="feedback${slideNumber}"></div>`;
    html += `<button type="button" onclick="checkAnswer(${slideNumber})">Nộp bài</button>`;
    
    return html;
  };

  /**
   * Render sắp xếp câu question
   */
  StudentQuizRenderer.renderSapXepCauQuestion = function(slideNumber, q) {
    const sentence = typeof q.answer === 'string' ? q.answer.trim() : 
                    (Array.isArray(q.answer) ? String(q.answer[0] || '') : '');
    
    let words;
    if (sentence.includes('/')) {
      words = sentence.split(/\s*\/\s*/).filter(Boolean);
    } else {
      words = sentence.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    }
    
    const shuffled = window.StudentCore?.shuffleArray(words) || words;
    
    let html = '';
    if (q.text) {
      html += `<p style="white-space: pre-wrap; line-height: 1.8;"><strong>${q.text}</strong></p>`;
    }
    
    html += `<ul id="sortableTu${slideNumber}" class="sapxepcau-list horizontal">`;
    shuffled.forEach(w => {
      html += `<li class="sapxepcau-item">${w}</li>`;
    });
    html += `</ul>`;
    
    html += `<div id="feedback${slideNumber}"></div>`;
    html += `<button id="checkSortTuBtn${slideNumber}" type="button" onclick="checkSortTu(${slideNumber})">Nộp bài</button>`;
    
    return html;
  };

  /**
   * Render ghép nối question
   */
  StudentQuizRenderer.renderGhepNoiQuestion = function(slideNumber, q) {
    let leftArr = Array.isArray(q.left) ? q.left.slice() : null;
    let rightArr = Array.isArray(q.right) ? q.right.slice() : null;
    
    if ((!leftArr || !rightArr) && Array.isArray(q.answer)) {
      const parsed = q.answer.map(p => String(p));
      leftArr = leftArr || [...new Set(parsed.map(x => x.split('_')[0].trim()))];
      rightArr = rightArr || [...new Set(parsed.map(x => x.split('_').slice(1).join('_').trim()))];
    }
    
    leftArr = leftArr || [];
    rightArr = window.StudentCore?.shuffleArray(rightArr || []) || rightArr || [];
    
    let html = '';
    if (q.text) {
      html += `<p style="white-space: pre-wrap; line-height: 1.8;"><strong>${q.text}</strong></p>`;
    }
    
    html += `<div class="ghepnoi-wrap">
      <ul id="ghep-left-${slideNumber}" class="ghep-left">
        ${leftArr.map((lbl, idx) => `
          <li class="ghep-slot" data-right-index="${idx}">
            <div class="slot-label">${lbl}</div>
            <div class="slot-body"></div>
          </li>
        `).join('')}
      </ul>
      <ul id="ghep-right-${slideNumber}" class="ghep-right">
        ${rightArr.map(rt => `<li class="ghep-item" data-key="${String(rt).replace(/"/g,'&quot;')}">${rt}</li>`).join('')}
      </ul>
    </div>`;
    
    html += `<div id="feedback${slideNumber}"></div>`;
    html += `<div style="display:flex;gap:8px;justify-content:center;margin-top:8px;">
      <button id="resetGhepnoiBtn${slideNumber}" type="button" onclick="resetGhepnoi(${slideNumber})">Làm lại</button>
      <button id="checkGhepnoiBtn${slideNumber}" type="button" onclick="checkAnswer(${slideNumber})">Nộp bài</button>
    </div>`;
    
    return html;
  };

  /**
   * Render ghép hình question
   */
  StudentQuizRenderer.renderGhepHinhQuestion = function(slideNumber, q) {
    let leftArr = [];
    let rightArr = [];
    
    if (Array.isArray(q.answer)) {
      q.answer.forEach(pair => {
        const p = String(pair);
        const idx = p.indexOf('_');
        if (idx > 0) {
          rightArr.push(p.substring(0, idx).trim());
          leftArr.push(p.substring(idx + 1).trim());
        }
      });
    }
    
    const rightItems = window.StudentCore?.shuffleArray(rightArr) || rightArr;
    
    let html = '';
    if (q.text) {
      html += `<p style="white-space: pre-wrap; line-height: 1.8;"><strong>${q.text}</strong></p>`;
    }
    
    html += `<div class="ghepnoi-wrap">
      <ul id="ghep-left-${slideNumber}" class="ghep-left">
        ${leftArr.map((url, idx) => `
          <li class="ghep-slot" data-right-index="${idx}">
            <div class="slot-label" style="text-align:center;">
              <img src="${url}" alt="Hình ${idx+1}" style="max-width:100%; max-height:100px; border-radius:6px;" onerror="this.style.display='none';">
            </div>
            <div class="slot-body"></div>
          </li>
        `).join('')}
      </ul>
      <ul id="ghep-right-${slideNumber}" class="ghep-right">
        ${rightItems.map(rt => `<li class="ghep-item" data-key="${String(rt).replace(/"/g,'&quot;')}">${rt}</li>`).join('')}
      </ul>
    </div>`;
    
    html += `<div id="feedback${slideNumber}"></div>`;
    html += `<div style="display:flex;gap:8px;justify-content:center;margin-top:8px;">
      <button id="resetGhephinhBtn${slideNumber}" type="button" onclick="resetGhephinh(${slideNumber})">Làm lại</button>
      <button id="checkGhephinhBtn${slideNumber}" type="button" onclick="checkAnswer(${slideNumber})">Nộp bài</button>
    </div>`;
    
    return html;
  };

  /**
   * Render essay question
   */
  StudentQuizRenderer.renderEssayQuestion = function(slideNumber, q) {
    const placeholder = q.placeholder || 'Nhập bài viết của bạn vào đây...';
    const promptMediaHtml = this.renderMedia(q.url);
    const hasPromptMedia = !!promptMediaHtml;
    const promptText = q.content || '';
    
    const toolbarHtml = `
      <div id="essayToolbar${slideNumber}" style="display:flex; gap:6px; padding:10px; background:#f8fafc; border-bottom:1px solid #cbd5e1; flex-wrap:wrap; align-items:center;">
        <button type="button" onclick="(window.MathFormulaModule && MathFormulaModule.open) ? MathFormulaModule.open({ targetEl: document.getElementById('essayInput${slideNumber}') }) : alert('Chưa tải module công thức')" title="Chèn công thức toán học"
          style="padding:8px 14px; background:#ffffff; border:2px solid #94a3b8; border-radius:6px; cursor:pointer; font-size:14px; color:#1e293b; font-weight:900;">∑</button>
        <div id="essayFormatHost${slideNumber}" style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;"></div>
        <div style="flex:1;"></div>
        <input id="essayAttachInput${slideNumber}" type="file" multiple style="display:none;" onchange="handleEssayFileAttach(${slideNumber})" />
        <button type="button" onclick="document.getElementById('essayAttachInput${slideNumber}').click()" title="Đính kèm tệp (≤10MB)"
          style="padding:8px 12px; background:#ffffff; border:2px solid #94a3b8; border-radius:6px; cursor:pointer;">📎</button>
        <span id="wordCount${slideNumber}" style="font-size:13px; color:#475569; padding:8px 12px; background:#e2e8f0; border-radius:6px;">0 từ</span>
      </div>`;
    
    const editorHtml = `
      <div id="essayInput${slideNumber}" contenteditable="true" data-placeholder="${placeholder}"
        style="flex:1 1 auto; min-height:0; overflow-y:auto; padding:16px; font-size:15px; line-height:1.8; color:#1e293b; outline:none; background:white;"
        oninput="updateEssayWordCount(${slideNumber})"
        onpaste="handleEssayPaste(event, ${slideNumber})"></div>
      <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; background:#f8fafc; border-top:1px solid #e2e8f0;">
        <div id="essayStatus${slideNumber}" style="font-size:13px; font-weight:500;"></div>
        <button id="essayBtn${slideNumber}" type="button" onclick="submitEssay(${slideNumber})"
          style="padding:8px 20px; background:#f59e0b; color:white; border:none; border-radius:6px; font-weight:600; cursor:pointer;">Nộp bài</button>
      </div>`;
    
    if (hasPromptMedia) {
      return `
        <div style="background:#fafafa; border:1px solid #e2e8f0; border-radius:10px; padding:16px; display:flex; flex-direction:column; flex:1 1 auto; min-height:0;">
          <div class="qa-media-op is-two-col">
            <div class="qa-left" style="display:flex; flex-direction:column; gap:12px;">
              ${promptText ? `<div style="background:white; border:1px solid #e2e8f0; border-radius:8px; padding:12px; font-weight:800; font-size:19px;">${promptText}</div>` : ''}
              <div style="background:white; border:1px solid #e2e8f0; border-radius:8px; padding:12px; flex:1; display:flex; align-items:center; justify-content:center;">${promptMediaHtml}</div>
            </div>
            <div class="qa-right" style="background:white; border:1px solid #e2e8f0; border-radius:8px; display:flex; flex-direction:column; flex:1;">
              ${toolbarHtml}
              ${editorHtml}
            </div>
          </div>
        </div>`;
    } else {
      return `
        <div style="background:#fafafa; border:1px solid #e2e8f0; border-radius:10px; padding:16px; display:flex; flex-direction:column; flex:1 1 auto; min-height:0; gap:12px;">
          ${promptText ? `<div style="background:white; border:1px solid #e2e8f0; border-radius:8px; padding:12px; font-weight:800; font-size:19px;">${promptText}</div>` : ''}
          <div style="background:white; border:1px solid #e2e8f0; border-radius:8px;">${toolbarHtml}</div>
          <div style="background:white; border:1px solid #e2e8f0; border-radius:8px; display:flex; flex-direction:column; flex:1;">${editorHtml}</div>
        </div>`;
    }
  };

  /**
   * Render info slide
   */
  StudentQuizRenderer.renderInfoSlide = function(slideNumber, q) {
    // Luôn tạo host element nếu có design - SlideInfor sẽ render sau
    if (q.design) {
      return `<div id="sliStudentHost${slideNumber}" class="slide-infor-host" style="width:100%; height:100%; min-height:300px; background:#f8fafc;"></div>`;
    }
    
    let html = '';
    if (q.text) {
      html += `<h2 style="text-align: left;">${q.text}</h2>`;
    }
    if (q.content) {
      html += `<div class="question-content" style="background:#f0f9ff; padding:15px; border-radius:8px; margin:15px 0; border-left:4px solid #667eea; white-space: pre-wrap; line-height: 1.8; text-align:left;">${q.content}</div>`;
    }
    html += this.renderMedia(q.url);
    
    return html;
  };

  /**
   * Render master slide
   */
  StudentQuizRenderer.renderMasterSlide = function(slideNumber, q) {
    const gameType = String(q.gameType || '');
    const isWeb = gameType.startsWith('web:');
    
    if (gameType === 'web:maze-quest') {
      const diff = Number(q.mazeDifficulty || 0);
      const url = `/games/maze-quest/student.html?role=student&master=${slideNumber}${diff ? `&difficulty=${diff}` : ''}`;
      return `
        <div id="masterWebGameWrap${slideNumber}" data-fullscreen="1" style="display:none; position:fixed; inset:0; z-index:99999; background:#0b1220;">
          <iframe id="masterWebGameFrame${slideNumber}" src="${url}" style="width:100%; height:100%; border:none;"></iframe>
        </div>`;
    }
    
    let html = `
      <div style="text-align:center; padding: 10px 0;">
        <div style="font-size:42px;">🎮</div>
        <div style="font-size: 18px; font-weight: 700; margin: 10px 0;">Master câu hỏi</div>
        <div style="font-size: 14px; color: #555;">Chờ giáo viên bấm <strong>Bắt đầu</strong></div>
        <div style="margin-top:12px;">
          <button id="masterViewResultsBtn${slideNumber}" type="button" onclick="requestMasterResults(${slideNumber})" style="display:none; background:#0ea5e9; color:#fff; border:none; padding:10px 16px; border-radius:10px; font-weight:800; cursor:pointer;">
            👁️ Xem kết quả
          </button>
        </div>
      </div>`;
    
    if (isWeb) {
      const urls = {
        'web:demo-clickspeed': '/games/demo-clickspeed/student.html',
        'web:quiz-sprint': '/games/quiz-sprint/student.html'
      };
      const url = urls[gameType];
      if (url) {
        html += `
          <div id="masterWebGameWrap${slideNumber}" style="display:none; margin-top:12px; border-radius:12px; overflow:hidden; border:1px solid #e2e8f0;">
            <iframe id="masterWebGameFrame${slideNumber}" src="${url}?role=student&master=${slideNumber}" style="width:100%; height:520px; border:none;"></iframe>
          </div>`;
      }
    }
    
    html += `<div id="masterResultsWrap${slideNumber}" style="display:none;"></div>`;
    
    if (q.text) {
      html += `<div style="margin-top: 12px; text-align:left; white-space: pre-wrap; line-height: 1.8;">${q.text}</div>`;
    }
    
    return html;
  };

  /**
   * Render mindmap slide
   */
  StudentQuizRenderer.renderMindmapSlide = function(slideNumber, q) {
    let html = '';
    if (q.text) {
      html += `<h2 style="text-align: left;">${q.text}</h2>`;
    }
    html += `<div id="mindmapStudent${slideNumber}" class="mindmap-container"></div>`;
    return html;
  };

  /**
   * Render quan tâm question
   */
  StudentQuizRenderer.renderQuanTamQuestion = function(slideNumber, q) {
    const placeholder = q.placeholder || 'Ví dụ: Em đang quan tâm đến...';
    return `
      <div style="background:#f3f4f6; border:1px solid #e5e7eb; border-radius:10px; padding:14px; margin:14px 0; display:flex; flex-direction:column; flex:1 1 auto; min-height:0;">
        <div style="font-weight:700; color:#334155; margin-bottom:8px;">🧠 Em đang quan tâm đến:</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <input id="quantamInput${slideNumber}" type="text" placeholder="${placeholder}" style="flex:1; min-width:220px; padding:10px 12px; border:1px solid #cbd5e1; border-radius:8px;" />
          <button type="button" onclick="submitQuanTam(${slideNumber})">Gửi</button>
        </div>
        <div id="quantamStatus${slideNumber}" style="margin-top:8px;"></div>
        <div style="margin-top:12px; display:flex; flex-direction:column; gap:8px; flex:1 1 auto; min-height:0;">
          <div style="font-weight:700; color:#475569; margin-bottom:8px;">Tổng hợp (wordcloud)</div>
          <div id="quantamCloud${slideNumber}" style="flex:1; overflow:auto; padding:10px 12px; background:#ffffff; border-radius:10px; border:1px solid #e2e8f0;"></div>
        </div>
      </div>`;
  };

  /**
   * Render bình chọn sao question
   */
  StudentQuizRenderer.renderBinhChonSaoQuestion = function(slideNumber, q) {
    const maxStars = Number(q.maxStars) || 5;
    let stars = '';
    for (let i = 1; i <= maxStars; i++) {
      stars += `<button type="button" class="star-btn" data-slide="${slideNumber}" data-value="${i}" onclick="setStarVote(${slideNumber}, ${i})" style="font-size:26px; background:transparent; border:none; cursor:pointer; padding:4px;">☆</button>`;
    }
    
    return `
      <div style="background:#f3f4f6; border:1px solid #e5e7eb; border-radius:10px; padding:14px; margin:14px 0; display:flex; flex-direction:column; flex:1 1 auto; min-height:0;">
        <div style="font-weight:700; color:#334155; margin-bottom:10px;">⭐ Bình chọn bằng sao</div>
        <div style="display:flex; gap:6px; justify-content:center; align-items:center; flex-wrap:wrap;">${stars}</div>
        <div id="starVoteStatus${slideNumber}" style="margin-top:10px;"></div>
        <div style="margin-top:10px; display:flex; gap:8px; justify-content:center;">
          <button type="button" onclick="submitStarVote(${slideNumber})">Gửi</button>
        </div>
        <div style="margin-top:12px; display:flex; flex-direction:column; gap:8px; flex:1 1 auto; min-height:0;">
          <div style="font-weight:700; color:#475569; margin-bottom:8px;">Tổng hợp (tỉ lệ sao)</div>
          <div id="starVoteSummary${slideNumber}" style="flex:1; overflow:auto; padding:10px 12px; background:#ffffff; border-radius:10px; border:1px solid #e2e8f0;"></div>
        </div>
      </div>`;
  };

  /**
   * Render master media slide
   */
  StudentQuizRenderer.renderMasterMediaSlide = function(slideNumber, q) {
    let html = '';
    
    if (q.text) {
      html += `<h2 style="text-align:left; white-space:pre-wrap; line-height:1.4;">${q.text}</h2>`;
    }
    
    if (q.content) {
      html += `<div class="question-content" style="background:#f0f9ff; padding:15px; border-radius:8px; margin:15px 0; border-left:4px solid #667eea; white-space: pre-wrap; line-height: 1.8; text-align:left;">${q.content}</div>`;
    }
    
    html += this.renderMedia(q.url);
    
    return html;
  };

  // ==================== MEDIA RENDERING ====================

  /**
   * Render media from URL
   */
  StudentQuizRenderer.renderMedia = function(rawUrl) {
    if (!rawUrl) return '';
    
    const core = window.StudentCore;
    const fileUrl = core ? core.convertLocalPath(rawUrl) : rawUrl;
    const url = String(fileUrl || '').toLowerCase();
    
    const isPublicUrl = /^https?:\/\//i.test(fileUrl) && 
                       !/localhost|127\.0\.0\.1/i.test(fileUrl);
    
    // Video
    if (/\.(mp4|webm|ogg|mov|avi)$/i.test(url)) {
      return `<div class="question-url"><video controls style="max-width:100%; max-height:400px; border-radius:8px;"><source src="${fileUrl}">Trình duyệt không hỗ trợ video.</video></div>`;
    }
    
    // YouTube
    const ytMatch = fileUrl.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/);
    if (ytMatch) {
      return `<div class="question-url"><iframe width="100%" height="315" src="https://www.youtube.com/embed/${ytMatch[1]}" frameborder="0" allowfullscreen style="border-radius:8px;"></iframe></div>`;
    }
    
    // PDF
    if (/\.pdf$/i.test(url)) {
      return `<div class="question-url"><iframe src="${fileUrl}" style="width:100%; height:500px; border:none; border-radius:8px;"></iframe></div>`;
    }
    
    // Office files
    if (/\.(docx?|xlsx?|pptx?)$/i.test(url)) {
      if (isPublicUrl) {
        const viewerUrl = `https://docs.google.com/gview?url=${encodeURIComponent(fileUrl)}&embedded=true`;
        return `<div class="question-url"><iframe src="${viewerUrl}" style="width:100%; height:600px; border:none; border-radius:8px;"></iframe></div>`;
      }
      return `<div class="question-url" style="padding:20px; text-align:center;"><a href="${fileUrl}" download style="background:#10b981; color:white; padding:10px 20px; border-radius:6px; text-decoration:none; font-weight:600;">📄 Tải file</a></div>`;
    }
    
    // Audio
    if (/\.(mp3|wav|ogg|m4a)$/i.test(url)) {
      return `<div class="question-url"><audio controls style="width:100%; max-width:500px; margin:20px auto; display:block;"><source src="${fileUrl}">Trình duyệt không hỗ trợ audio.</audio></div>`;
    }
    
    // Image
    if (/\.(jpg|jpeg|png|gif|webp|svg|bmp)$/i.test(url)) {
      return `<div class="question-url"><img src="${fileUrl}" alt="minh họa" data-zoom-src="${fileUrl}" style="max-width:100%; border-radius:8px; cursor:zoom-in;" onerror="this.style.display='none';"></div>`;
    }
    
    // Default: try image
    return `<div class="question-url"><img src="${fileUrl}" alt="content" style="max-width:100%; border-radius:8px;" onerror="this.style.display='none';"></div>`;
  };

  // ==================== POST-RENDER HOOKS ====================

  /**
   * Post-render processing
   */
  StudentQuizRenderer.postRenderSlide = async function(slideNumber, q, div) {
    const qType = String(q.type || '').trim();
    
    // Init Sortable for drag-drop types
    if (['sort', 'sapxepcau', 'fillkeotha', 'ghepnoi', 'ghephinh'].includes(qType)) {
      await this.initSortableForSlide(slideNumber, q, qType);
    }
    
    // Render math formulas
    if (window.MathFormulaModule?.renderAll) {
      try { window.MathFormulaModule.renderAll(div); } catch (e) {}
    }
    
    // Auto slide layout
    if (window.AutoSlideLayout?.applyToSlideElement) {
      try { window.AutoSlideLayout.applyToSlideElement(div, { mode: 'student', questionType: qType }); } catch (e) {}
    }
    
    // SlideInfor - render với retry nếu SlideInfor chưa sẵn sàng
    if ((qType === 'info' || qType === 'masterinfor') && q.design) {
      const host = div.querySelector(`#sliStudentHost${slideNumber}`) || div.querySelector('.slide-infor-host');
      if (host) {
        const renderSlideInfor = () => {
          if (window.SlideInforPresent?.renderIntoHost && window.SlideInfor?.renderInto) {
            try { 
              window.SlideInforPresent.renderIntoHost(host, q.design, { mode: 'student', slideNumber }); 
              // Kiểm tra đã render thành công
              if (host.querySelector('.sli-stage')) return true;
            } catch (e) { console.warn('[QuizRenderer] SlideInforPresent error:', e); }
          }
          if (window.SlideInfor?.renderInto) {
            try { 
              let design = q.design;
              if (typeof design === 'string') design = JSON.parse(design);
              window.SlideInfor.renderInto(host, design, { mode: 'student', slideNumber }); 
              if (host.querySelector('.sli-stage')) return true;
            } catch (e) { console.warn('[QuizRenderer] SlideInfor error:', e); }
          }
          return false;
        };
        
        // Thử render ngay
        if (!renderSlideInfor()) {
          // Retry sau 200ms và 500ms
          setTimeout(() => renderSlideInfor(), 200);
          setTimeout(() => renderSlideInfor(), 500);
        }
      }
    }
  };

  /**
   * Init Sortable cho slide
   */
  StudentQuizRenderer.initSortableForSlide = async function(slideNumber, q, qType) {
    // Wait for Sortable to be available
    if (typeof Sortable === 'undefined') {
      console.warn('[QuizRenderer] Sortable not available');
      return;
    }
    
    const sortableConfig = {
      animation: 150,
      touchStartThreshold: 5,
      forceFallback: true,
      fallbackTolerance: 8,
      delay: 60,
      delayOnTouchOnly: true,
      scroll: true,
      scrollSensitivity: 60,
      scrollSpeed: 18
    };
    
    if (qType === 'sort') {
      // sort dùng click-to-move, không cần Sortable
    }
    
    if (qType === 'sapxepcau') {
      const el = document.getElementById(`sortableTu${slideNumber}`);
      if (el && !el._sortableInited) {
        new Sortable(el, sortableConfig);
        el._sortableInited = true;
      }
    }
    
    if (qType === 'fillkeotha') {
      this.initFillKeoThaSortable(slideNumber);
    }
    
    if (qType === 'ghepnoi' || qType === 'ghephinh') {
      this.initGhepNoiSortable(slideNumber, qType);
    }
  };

  /**
   * Init Sortable cho fillkeotha
   */
  StudentQuizRenderer.initFillKeoThaSortable = function(slideNumber) {
    const slideEl = document.getElementById(`slide${slideNumber}`);
    if (!slideEl) return;
    
    const optionsEl = slideEl.querySelector('.fill-options');
    const slots = slideEl.querySelectorAll('.fill-slot');
    const groupName = 'fillkeotha-' + slideNumber;
    
    const config = {
      group: { name: groupName, pull: true, put: true },
      animation: 150,
      sort: false,
      draggable: '.fill-option',
      touchStartThreshold: 5,
      forceFallback: true,
      fallbackTolerance: 8,
      emptyInsertThreshold: 35,
      delay: 60,
      delayOnTouchOnly: true
    };
    
    if (optionsEl && !optionsEl._sortableInited) {
      new Sortable(optionsEl, config);
      optionsEl._sortableInited = true;
    }
    
    slots.forEach(slotEl => {
      if (!slotEl._sortableInited) {
        new Sortable(slotEl, {
          ...config,
          onAdd: (evt) => {
            // Ensure single item in slot
            const items = Array.from(slotEl.querySelectorAll('.fill-option'));
            if (items.length > 1) {
              items.slice(0, -1).forEach(it => optionsEl.appendChild(it));
            }
          }
        });
        slotEl._sortableInited = true;
      }
    });
  };

  /**
   * Init Sortable cho ghepnoi/ghephinh
   */
  StudentQuizRenderer.initGhepNoiSortable = function(slideNumber, qType) {
    const rightList = document.getElementById(`ghep-right-${slideNumber}`);
    const leftList = document.getElementById(`ghep-left-${slideNumber}`);
    const groupName = qType + '-' + slideNumber;
    
    const config = {
      group: { name: groupName, pull: true, put: true },
      animation: 150,
      sort: true,
      delay: 0,
      delayOnTouchOnly: false,
      touchStartThreshold: 10,
      forceFallback: true,
      fallbackTolerance: 8,
      fallbackOnBody: true
    };
    
    if (rightList && !rightList._sortableInited) {
      new Sortable(rightList, config);
      rightList._sortableInited = true;
    }
    
    if (leftList && !leftList._sortableInited) {
      leftList.querySelectorAll('.ghep-slot .slot-body').forEach((slotBody, idx) => {
        if (!slotBody._sortableInited) {
          new Sortable(slotBody, {
            ...config,
            onAdd: (evt) => {
              evt.item.classList.add('from-target');
              evt.item.setAttribute('data-slot-index', idx);
            }
          });
          slotBody._sortableInited = true;
        }
      });
      leftList._sortableInited = true;
    }
  };

  // Export
  window.StudentQuizRenderer = StudentQuizRenderer;

  // Sort: click-to-move global function
  if (!window.sortItemClick) {
    window.sortItemClick = function(el, qNum) {
      const source = document.getElementById('sortSource' + qNum);
      const target = document.getElementById('sortTarget' + qNum);
      if (!source || !target) return;
      if (el.parentElement === source) {
        target.appendChild(el);
        el.classList.add('in-target', 'anim-in');
        el.querySelector('.sort-btn').innerHTML = '&#10006;';
        setTimeout(function() { el.classList.remove('anim-in'); }, 300);
      } else {
        source.appendChild(el);
        el.classList.remove('in-target');
        el.querySelector('.sort-btn').innerHTML = '&#9654;';
      }
      target.classList.toggle('empty', target.children.length === 0);
    };
  }

})(window);
