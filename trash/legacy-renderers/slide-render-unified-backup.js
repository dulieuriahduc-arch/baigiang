/**
 * SLIDE RENDER UNIFIED - Module đơn giản để render slides cho cả teacher và student
 * 
 * Mục đích: Thống nhất cách render, sửa 1 chỗ chạy 2 nơi
 * Sử dụng: SlideRenderUnified.createSlide(container, question, slideNumber, mode)
 * 
 * Version: 1.0.0
 */

(function(window) {
  'use strict';

  const SlideRenderUnified = {
    version: '1.0.0'
  };

  // ==================== UTILITIES ====================
  
  const escapeHtml = (str) => {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  const normalizeOptions = (input) => {
    if (Array.isArray(input)) {
      return input.map(x => String(x ?? '').trim()).filter(Boolean);
    }
    const s = String(input ?? '').trim();
    if (!s) return [];
    return s.split(/\r?\n|\s*;\s*|\s*,\s*/g).map(x => x.trim()).filter(Boolean);
  };

  const convertLocalPath = (path) => {
    if (!path) return '';
    let p = String(path);
    if (/^https?:\/\//i.test(p)) return p;
    if (/^data:/i.test(p)) return p;
    p = p.replace(/\\/g, '/');
    if (!p.startsWith('/') && !p.startsWith('data/')) {
      p = 'data/' + p;
    }
    return p;
  };

  // ==================== MEDIA RENDERER ====================

  const renderMedia = (url, maxWidth = 500) => {
    if (!url) return '';
    const src = convertLocalPath(url);
    const lower = src.toLowerCase();

    // YouTube
    const ytMatch = src.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch) {
      return `<iframe src="https://www.youtube.com/embed/${ytMatch[1]}" style="width:100%; max-width:${maxWidth}px; aspect-ratio:16/9; border:0; border-radius:12px;" allowfullscreen></iframe>`;
    }

    // Video
    if (/\.(mp4|webm|ogg|mov)$/i.test(lower)) {
      return `<video src="${escapeHtml(src)}" controls style="max-width:100%; max-height:400px; border-radius:12px;"></video>`;
    }

    // Audio
    if (/\.(mp3|wav|ogg|m4a)$/i.test(lower)) {
      return `<audio src="${escapeHtml(src)}" controls style="width:100%; max-width:${maxWidth}px;"></audio>`;
    }

    // Image
    if (/\.(jpg|jpeg|png|gif|webp|svg|bmp)$/i.test(lower)) {
      return `<img src="${escapeHtml(src)}" alt="" style="max-width:100%; max-height:500px; border-radius:12px; object-fit:contain;" onerror="this.style.display='none'">`;
    }

    // PDF
    if (/\.pdf$/i.test(lower)) {
      return `<iframe src="${escapeHtml(src)}" style="width:100%; height:500px; border:none; border-radius:8px;"></iframe>`;
    }

    return '';
  };

  // ==================== SLIDE CREATORS ====================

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

    // Render content vào host
    this.renderIntoHost(host, q, slideNumber, mode);

    // Append vào container
    if (container) {
      container.appendChild(div);
    }

    return div;
  };

  /**
   * Render nội dung vào host element
   * @param {HTMLElement} host - Element để render vào
   * @param {Object} question - Dữ liệu câu hỏi
   * @param {number} slideNumber - Số thứ tự slide
   * @param {string} mode - 'student' hoặc 'teacher'
   */
  SlideRenderUnified.renderIntoHost = function(host, question, slideNumber, mode = 'student') {
    const q = question || {};
    const qType = String(q.type || '').trim().toLowerCase();

    // Thử sử dụng SlideRenderers nếu có
    if (window.SlideRenderers && typeof window.SlideRenderers.render === 'function') {
      const result = window.SlideRenderers.render(host, q, { mode, slideNumber });
      if (result) {
        this.postRender(host, q, slideNumber, mode);
        return;
      }
    }

    // Fallback: Render cơ bản
    const html = this.generateBasicHtml(q, slideNumber, mode);
    host.innerHTML = html;
    this.postRender(host, q, slideNumber, mode);
  };

  /**
   * Generate HTML cơ bản cho các loại slide
   */
  SlideRenderUnified.generateBasicHtml = function(q, slideNumber, mode) {
    const qType = String(q.type || '').trim().toLowerCase();
    const text = q.text || q.content || '';
    const url = q.url || '';
    const options = normalizeOptions(q.options);
    const mediaHtml = url ? `<div style="margin:16px 0; text-align:center;">${renderMedia(url)}</div>` : '';

    switch (qType) {
      // ========== CHOICE (Trắc nghiệm 1 đáp án) ==========
      case 'choice':
        return this.renderChoice(q, slideNumber, mode, options, text, mediaHtml);

      // ========== MULTIPLE (Nhiều đáp án) ==========
      case 'multiple':
        return this.renderMultiple(q, slideNumber, mode, options, text, mediaHtml);

      // ========== BOOLEAN (Đúng/Sai) ==========
      case 'boolean':
        return this.renderBoolean(q, slideNumber, mode, text, mediaHtml);

      // ========== FILL (Điền từ) ==========
      case 'fill':
        return this.renderFill(q, slideNumber, mode, text, mediaHtml);

      // ========== FILLKEOTHA (Điền từ kéo thả) ==========
      case 'fillkeotha':
        return this.renderFillKeoTha(q, slideNumber, mode, options, text);

      // ========== SORT (Sắp xếp) ==========
      case 'sort':
        return this.renderSort(q, slideNumber, mode, options, text);

      // ========== SAPXEPCAU (Sắp xếp câu) ==========
      case 'sapxepcau':
        return this.renderSapXepCau(q, slideNumber, mode, options, text);

      // ========== GHEPNOI (Ghép nối) ==========
      case 'ghepnoi':
        return this.renderGhepNoi(q, slideNumber, mode, text);

      // ========== GHEPHINH (Ghép hình) ==========
      case 'ghephinh':
        return this.renderGhepHinh(q, slideNumber, mode, options, text);

      // ========== ESSAY (Tự luận) ==========
      case 'essay':
        return this.renderEssay(q, slideNumber, mode, text, mediaHtml);

      // ========== UPLOAD (Nộp file) ==========
      case 'upload':
        return this.renderUpload(q, slideNumber, mode, text, mediaHtml);

      // ========== QUANTAM (Word cloud) ==========
      case 'quantam':
        return this.renderQuantam(q, slideNumber, mode, text);

      // ========== BINHCHONSAO (Bình chọn sao) ==========
      case 'binhchonsao':
        return this.renderBinhChonSao(q, slideNumber, mode, text);

      // ========== INFO/MASTERINFOR (Slide thông tin) ==========
      case 'info':
      case 'masterinfor':
        return this.renderInfo(q, slideNumber, mode, text, mediaHtml);

      // ========== CONTENT ==========
      case 'content':
        return this.renderContent(q, slideNumber, mode, text, mediaHtml);

      // ========== MASTER (Game) ==========
      case 'master':
        return this.renderMaster(q, slideNumber, mode);

      // ========== MASTERMEDIA ==========
      case 'mastermedia':
        return this.renderMasterMedia(q, slideNumber, mode, text, mediaHtml);

      // ========== MINDMAP ==========
      case 'mindmap':
        return this.renderMindmap(q, slideNumber, mode, text);

      // ========== PEERGRADE / RUBRIC ==========
      case 'peergrade':
      case 'rubric':
        return this.renderPeergrade(q, slideNumber, mode, text);

      // ========== DEFAULT ==========
      default:
        // Fallback cho loại không xác định - có thể là choice với options
        if (options.length > 0) {
          return this.renderChoice(q, slideNumber, mode, options, text, mediaHtml);
        }
        return `
          <div class="slide-content" style="padding:20px; text-align:center;">
            ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : ''}
            ${mediaHtml}
            <div style="color:#94a3b8; margin-top:20px;">Loại slide: ${escapeHtml(qType || 'không xác định')}</div>
          </div>
        `;
    }
  };

  // ==================== RENDER METHODS ====================

  SlideRenderUnified.renderChoice = function(q, slideNumber, mode, options, text, mediaHtml) {
    const name = `q${slideNumber}`;
    const optionsHtml = options.map((opt, i) => {
      if (mode === 'student') {
        // Sử dụng label/input như code hiện tại trong student.html
        return `<label><input type="radio" name="${name}" value="${i}"><span>${escapeHtml(opt)}</span></label>`;
      } else {
        const letter = String.fromCharCode(65 + i);
        return `
          <div class="opt-item clickable" data-slide="${slideNumber}" data-idx="${i}" data-type="choice" onclick="teacherSelectOption && teacherSelectOption(this, ${slideNumber}, ${i})">
            <input type="radio" name="tq${slideNumber}">
            <span>${escapeHtml(opt)}</span>
          </div>`;
      }
    }).join('');

    const submitBtn = mode === 'student' 
      ? `<button type="button" onclick="checkAnswer && checkAnswer(${slideNumber})">Nộp bài</button>`
      : '';

    return `
      <div class="slide-content choice-slide">
        ${text ? `<div class="question-text">${escapeHtml(text)}</div>` : ''}
        ${mediaHtml}
        <div class="options-grid">${optionsHtml}</div>
        <div id="feedback${slideNumber}"></div>
        ${submitBtn}
      </div>
    `;
  };

  SlideRenderUnified.renderMultiple = function(q, slideNumber, mode, options, text, mediaHtml) {
    const name = `q${slideNumber}`;
    const optionsHtml = options.map((opt, i) => {
      if (mode === 'student') {
        // Sử dụng label/checkbox như code hiện tại
        return `<label><input type="checkbox" name="${name}" value="${i}"><span>${escapeHtml(opt)}</span></label>`;
      } else {
        return `
          <div class="opt-item clickable" data-slide="${slideNumber}" data-idx="${i}" data-type="multiple" onclick="teacherSelectOption && teacherSelectOption(this, ${slideNumber}, ${i})">
            <input type="checkbox">
            <span>${escapeHtml(opt)}</span>
          </div>`;
      }
    }).join('');

    const submitBtn = mode === 'student' 
      ? `<button type="button" onclick="checkAnswer && checkAnswer(${slideNumber})">Nộp bài</button>`
      : '';

    return `
      <div class="slide-content multiple-slide">
        ${text ? `<div class="question-text">${escapeHtml(text)}</div>` : ''}
        ${mediaHtml}
        <div class="options-grid">${optionsHtml}</div>
        <div id="feedback${slideNumber}"></div>
        ${submitBtn}
      </div>
    `;
  };

  SlideRenderUnified.renderBoolean = function(q, slideNumber, mode, text, mediaHtml) {
    const name = `q${slideNumber}`;
    
    if (mode === 'student') {
      return `
        <div class="slide-content boolean-slide">
          ${text ? `<div class="question-text">${escapeHtml(text)}</div>` : ''}
          ${mediaHtml}
          <div class="options-grid">
            <label><input type="radio" name="${name}" value="true"><span>Đúng</span></label>
            <label><input type="radio" name="${name}" value="false"><span>Sai</span></label>
          </div>
          <div id="feedback${slideNumber}"></div>
          <button type="button" onclick="checkAnswer && checkAnswer(${slideNumber})">Nộp bài</button>
        </div>
      `;
    } else {
      return `
        <div class="slide-content boolean-slide">
          ${text ? `<div class="question-text">${escapeHtml(text)}</div>` : ''}
          ${mediaHtml}
          <div class="options-list">
            <div class="opt-item clickable" data-slide="${slideNumber}" data-val="true" data-type="boolean" onclick="teacherSelectBoolean && teacherSelectBoolean(this, ${slideNumber}, true)">
              <input type="radio" name="tq${slideNumber}">
              <span>Đúng</span>
            </div>
            <div class="opt-item clickable" data-slide="${slideNumber}" data-val="false" data-type="boolean" onclick="teacherSelectBoolean && teacherSelectBoolean(this, ${slideNumber}, false)">
              <input type="radio" name="tq${slideNumber}">
              <span>Sai</span>
            </div>
          </div>
        </div>
      `;
    }
  };

  SlideRenderUnified.renderFill = function(q, slideNumber, mode, text, mediaHtml) {
    // Parse text với dấu _ là chỗ trống
    const parts = String(text).split('_');
    let fillHtml = '<p class="fill-text" style="font-size:18px; line-height:2;">';
    parts.forEach((part, idx) => {
      fillHtml += escapeHtml(part);
      if (idx < parts.length - 1) {
        if (mode === 'student') {
          fillHtml += `<input type="text" class="fill-input" id="fill${slideNumber}_${idx}" style="width:120px; padding:4px 8px; border:2px solid #3b82f6; border-radius:4px; text-align:center; font-size:16px; margin:0 4px;" autocomplete="off">`;
        } else {
          fillHtml += `<span style="display:inline-block; width:120px; border-bottom:2px dashed #3b82f6; margin:0 4px;">____</span>`;
        }
      }
    });
    fillHtml += '</p>';

    const submitBtn = mode === 'student' 
      ? `<button class="submit-btn" onclick="checkFill && checkFill(${slideNumber})" style="margin-top:16px; padding:12px 24px; background:#3b82f6; color:white; border:none; border-radius:8px; font-weight:600; cursor:pointer;">Nộp đáp án</button>`
      : '';

    return `
      <div class="slide-content fill-slide" style="padding:20px;">
        <h3 style="color:#64748b; margin-bottom:16px;">Điền từ còn thiếu vào chỗ trống:</h3>
        ${fillHtml}
        ${mediaHtml}
        ${submitBtn}
        <div class="feedback" id="feedback${slideNumber}"></div>
      </div>
    `;
  };

  SlideRenderUnified.renderFillKeoTha = function(q, slideNumber, mode, options, text) {
    // Regex: 2+ dấu gạch dưới hoặc [...] để tạo chỗ trống
    const parts = String(text).split(/_{2,}|\[\.{2,}\]/g);
    const numBlanks = Math.max(0, parts.length - 1);
    
    // Get options: from options, or compute from answer + distractors
    let displayOptions = options.slice();
    if (!displayOptions.length) {
      // Fallback: build from answer + distractors
      const answers = Array.isArray(q.answer) ? q.answer : 
                      (typeof q.answer === 'string' ? q.answer.split(/\r?\n|;|,/).map(s => s.trim()).filter(Boolean) : []);
      const distractors = typeof q.distractors === 'string' 
                          ? q.distractors.split(/\r?\n|;|,/).map(s => s.trim()).filter(Boolean) 
                          : [];
      displayOptions = [...answers, ...distractors].filter(Boolean);
    }
    
    let slotsHtml = `<div style="font-weight:600; margin-bottom:12px;">Kéo thả đáp án vào chỗ trống:</div>`;
    slotsHtml += '<div class="fillkeotha-text" style="font-size:1.1rem; line-height:2.2; white-space:pre-wrap;">';
    parts.forEach((part, idx) => {
      slotsHtml += escapeHtml(part);
      if (idx < numBlanks) {
        slotsHtml += `<span class="fill-slot" data-blank-index="${idx}"></span>`;
      }
    });
    slotsHtml += '</div>';

    // Shuffle options cho student
    if (mode === 'student') {
      for (let k = displayOptions.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        [displayOptions[k], displayOptions[r]] = [displayOptions[r], displayOptions[k]];
      }
    }
    
    const optionsHtml = displayOptions.map(opt => 
      `<div class="fill-option" draggable="true" data-value="${escapeHtml(opt)}">${escapeHtml(opt)}</div>`
    ).join('');

    const submitBtn = mode === 'student' 
      ? `<button class="submit-btn" onclick="checkFillKeoTha && checkFillKeoTha(${slideNumber})">Nộp đáp án</button>`
      : '';

    return `
      <div class="slide-content fillkeotha-slide" style="padding:20px;">
        ${slotsHtml}
        <div class="fill-options" style="display:flex; flex-wrap:wrap; gap:10px; margin:16px 0;">${optionsHtml}</div>
        <div style="text-align:center; margin-top:16px;">${submitBtn}</div>
        <div class="feedback" id="feedback${slideNumber}"></div>
      </div>
    `;
  };

  SlideRenderUnified.renderSort = function(q, slideNumber, mode, options, text) {
    // Lấy items từ options hoặc answer
    let sortItems = [];
    if (Array.isArray(options) && options.length) {
      sortItems = options.slice();
    } else if (Array.isArray(q.answer) && q.answer.length) {
      sortItems = q.answer.slice();
    }
    
    // Shuffle cho student
    if (mode === 'student') {
      for (let k = sortItems.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        [sortItems[k], sortItems[r]] = [sortItems[r], sortItems[k]];
      }
    }
    
    const itemsHtml = sortItems.map((opt, i) => 
      `<li class="sort-item" draggable="true" data-idx="${i}">${escapeHtml(opt)}</li>`
    ).join('');

    const submitBtn = mode === 'student' 
      ? `<button class="submit-btn" onclick="checkSort && checkSort(${slideNumber})">Nộp đáp án</button>`
      : '';

    return `
      <div class="slide-content sort-slide" style="padding:20px;">
        ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : '<h3 style="color:#64748b; margin-bottom:16px;">Sắp xếp theo thứ tự đúng:</h3>'}
        <ul id="sortable${slideNumber}" class="sortable-list">${itemsHtml}</ul>
        <div style="text-align:center; margin-top:16px;">${submitBtn}</div>
        <div class="feedback" id="feedback${slideNumber}"></div>
      </div>
    `;
  };

  SlideRenderUnified.renderSapXepCau = function(q, slideNumber, mode, options, text) {
    // Lấy câu từ answer
    const sentence = (typeof q.answer === 'string') ? q.answer.trim() : (Array.isArray(q.answer) ? String(q.answer[0] || '') : '');
    let words;
    if (sentence.includes('/')) {
      words = sentence.split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean);
    } else {
      words = sentence.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    }
    
    // Lưu words gốc vào q để check đáp án
    q._words = words.slice();
    
    // Shuffle cho student
    const shuffled = words.slice();
    if (mode === 'student') {
      for (let k = shuffled.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        [shuffled[k], shuffled[r]] = [shuffled[r], shuffled[k]];
      }
    }
    
    const itemsHtml = shuffled.map(w => 
      `<li class="sapxepcau-item">${escapeHtml(w)}</li>`
    ).join('');

    const submitBtn = mode === 'student' 
      ? `<button class="submit-btn" onclick="checkSapXepCau && checkSapXepCau(${slideNumber})">Nộp đáp án</button>`
      : '';

    return `
      <div class="slide-content sapxepcau-slide" style="padding:20px;">
        ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : '<h3 style="color:#64748b; margin-bottom:16px;">Sắp xếp thành câu hoàn chỉnh:</h3>'}
        <ul id="sortableTu${slideNumber}" class="sapxepcau-list horizontal">${itemsHtml}</ul>
        <div style="text-align:center; margin-top:16px;">${submitBtn}</div>
        <div class="feedback" id="feedback${slideNumber}"></div>
      </div>
    `;
  };

  SlideRenderUnified.renderGhepNoi = function(q, slideNumber, mode, text) {
    // Parse left/right từ q.left, q.right hoặc q.answer
    let leftArr = Array.isArray(q.left) ? q.left.slice() : null;
    let rightArr = Array.isArray(q.right) ? q.right.slice() : null;
    
    if ((!leftArr || !rightArr) && Array.isArray(q.answer)) {
      const parsed = q.answer.map(p => String(p));
      const leftKeys = Array.from(new Set(parsed.map(x => x.split('_')[0].trim())));
      const rightKeys = Array.from(new Set(parsed.map(x => x.split('_').slice(1).join('_').trim())));
      if (!leftArr) leftArr = leftKeys;
      if (!rightArr) rightArr = rightKeys;
    }
    leftArr = leftArr || [];
    rightArr = rightArr || [];
    
    // Shuffle right items cho student
    const shuffledRight = mode === 'student' ? [...rightArr].sort(() => Math.random() - 0.5) : rightArr;

    const leftHtml = leftArr.map((lbl, idx) => `
      <div class="match-left-item" data-left-index="${idx}">
        <span class="match-text">${escapeHtml(lbl)}</span>
        <span class="match-slot" data-slot="${idx}"></span>
      </div>
    `).join('');

    const rightHtml = shuffledRight.map(rt => 
      `<div class="match-right-item" draggable="true" data-value="${escapeHtml(rt)}">${escapeHtml(rt)}</div>`
    ).join('');

    const resetBtn = mode === 'student' 
      ? `<button type="button" onclick="resetGhepnoi && resetGhepnoi(${slideNumber})" style="margin-right:10px; padding:10px 20px; background:#f1f5f9; border:2px solid #e2e8f0; border-radius:8px; cursor:pointer;">Làm lại</button>`
      : '';
    const submitBtn = mode === 'student' 
      ? `<button type="button" onclick="checkGhepNoi && checkGhepNoi(${slideNumber})" style="padding:10px 20px; background:#3b82f6; color:white; border:none; border-radius:8px; font-weight:600; cursor:pointer;">Nộp đáp án</button>`
      : '';

    return `
      <div class="slide-content ghepnoi-slide" style="padding:20px;">
        ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : '<h3 style="color:#64748b; margin-bottom:16px;">Ghép nối các mục tương ứng:</h3>'}
        <div class="ghepnoi-wrap" style="display:flex; gap:40px; justify-content:center; flex-wrap:wrap;">
          <div class="match-left" style="display:flex; flex-direction:column; gap:12px;">${leftHtml}</div>
          <div class="match-right" style="display:flex; flex-direction:column; gap:12px;">${rightHtml}</div>
        </div>
        <div style="display:flex; gap:8px; justify-content:center; margin-top:16px;">
          ${resetBtn}${submitBtn}
        </div>
        <div class="feedback" id="feedback${slideNumber}"></div>
      </div>
    `;
  };

  SlideRenderUnified.renderGhepHinh = function(q, slideNumber, mode, options, text) {
    // Parse từ q.answer: mỗi item là "text_url" hoặc "url_text"
    let leftArr = [];
    let rightArr = [];
    
    if (Array.isArray(q.answer)) {
      q.answer.forEach(pair => {
        const p = String(pair);
        const firstUnderscore = p.indexOf('_');
        if (firstUnderscore > 0) {
          const firstPart = p.substring(0, firstUnderscore).trim();
          const secondPart = p.substring(firstUnderscore + 1).trim();
          // Nếu firstPart là URL (chứa / hoặc .jpg, .png, ...)
          if (/\.(jpg|jpeg|png|gif|webp|svg)/i.test(firstPart) || firstPart.includes('/')) {
            leftArr.push(firstPart); // URL
            rightArr.push(secondPart); // Text
          } else {
            leftArr.push(secondPart); // URL
            rightArr.push(firstPart); // Text
          }
        }
      });
    }
    
    // Shuffle right items cho student
    const shuffledRight = mode === 'student' ? [...rightArr].sort(() => Math.random() - 0.5) : rightArr;

    const leftHtml = leftArr.map((url, idx) => `
      <li class="ghep-slot" data-right-index="${idx}">
        <div class="slot-label" style="text-align:center;">
          <img src="${escapeHtml(convertLocalPath(url))}" alt="Hình ${idx + 1}" style="max-width:100%; max-height:100px; border-radius:6px;" onerror="this.style.display='none';">
        </div>
        <div class="slot-body"></div>
      </li>
    `).join('');

    const rightHtml = shuffledRight.map(rt => 
      `<li class="ghep-item" data-key="${escapeHtml(rt)}">${escapeHtml(rt)}</li>`
    ).join('');

    const resetBtn = mode === 'student' 
      ? `<button type="button" onclick="resetGhephinh && resetGhephinh(${slideNumber})" style="margin-right:10px; padding:10px 20px; background:#f1f5f9; border:2px solid #e2e8f0; border-radius:8px; cursor:pointer;">Làm lại</button>`
      : '';
    const submitBtn = mode === 'student' 
      ? `<button type="button" onclick="checkGhepHinh && checkGhepHinh(${slideNumber})" style="padding:10px 20px; background:#3b82f6; color:white; border:none; border-radius:8px; font-weight:600; cursor:pointer;">Nộp đáp án</button>`
      : '';

    return `
      <div class="slide-content ghephinh-slide" style="padding:20px;">
        ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : '<h3 style="color:#64748b; margin-bottom:16px;">Ghép hình đúng vị trí:</h3>'}
        <div class="ghepnoi-wrap">
          <ul id="ghep-left-${slideNumber}" class="ghep-left">${leftHtml}</ul>
          <ul id="ghep-right-${slideNumber}" class="ghep-right">${rightHtml}</ul>
        </div>
        <div style="display:flex; gap:8px; justify-content:center; margin-top:16px;">
          ${resetBtn}${submitBtn}
        </div>
        <div class="feedback" id="feedback${slideNumber}"></div>
      </div>
    `;
  };

  SlideRenderUnified.renderEssay = function(q, slideNumber, mode, text, mediaHtml) {
    if (mode === 'student') {
      return `
        <div class="slide-content essay-slide" style="padding:20px; display:flex; flex-direction:column; flex:1;">
          ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : ''}
          ${mediaHtml}
          <textarea class="essay-input" id="essayInput${slideNumber}" rows="10" placeholder="Viết câu trả lời của bạn..." style="flex:1; min-height:200px; padding:16px; border:2px solid #e2e8f0; border-radius:12px; font-size:16px; line-height:1.6; resize:vertical;"></textarea>
          <button class="submit-btn" onclick="submitEssay && submitEssay(${slideNumber})" style="margin-top:16px; padding:12px 24px; background:#f59e0b; color:white; border:none; border-radius:8px; font-weight:600; cursor:pointer;">Nộp bài</button>
          <div class="feedback" id="feedback${slideNumber}"></div>
        </div>
      `;
    } else {
      return `
        <div class="slide-content essay-slide teacher-view" style="padding:20px;">
          ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : ''}
          ${mediaHtml}
          <div class="essay-submissions" id="essaySubmissions${slideNumber}" style="background:#f8fafc; border-radius:12px; padding:20px; min-height:200px;">
            <div style="color:#94a3b8; text-align:center;">Chờ học sinh nộp bài...</div>
          </div>
        </div>
      `;
    }
  };

  SlideRenderUnified.renderUpload = function(q, slideNumber, mode, text, mediaHtml) {
    if (mode === 'student') {
      return `
        <div class="slide-content upload-slide" style="padding:20px;">
          ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : ''}
          ${mediaHtml}
          <div class="upload-zone" id="uploadZone${slideNumber}" style="border:3px dashed #e2e8f0; border-radius:16px; padding:40px; text-align:center; background:#f8fafc; cursor:pointer;">
            <input type="file" id="uploadFile${slideNumber}" style="display:none;" onchange="handleUploadFile && handleUploadFile(${slideNumber}, this)">
            <label for="uploadFile${slideNumber}" style="cursor:pointer;">
              <div style="font-size:48px; margin-bottom:12px;">📁</div>
              <div style="font-size:16px; color:#64748b;">Chọn hoặc kéo thả file vào đây</div>
            </label>
          </div>
          <div class="upload-preview" id="uploadPreview${slideNumber}" style="margin-top:16px;"></div>
          <button class="submit-btn" onclick="submitUpload && submitUpload(${slideNumber})" style="margin-top:16px; padding:12px 24px; background:#3b82f6; color:white; border:none; border-radius:8px; font-weight:600; cursor:pointer;">Nộp file</button>
          <div class="feedback" id="feedback${slideNumber}"></div>
        </div>
      `;
    } else {
      return `
        <div class="slide-content upload-slide teacher-view" style="padding:20px;">
          ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : ''}
          ${mediaHtml}
          <div class="upload-submissions" id="uploadSubmissions${slideNumber}" style="background:#f8fafc; border-radius:12px; padding:20px; min-height:200px;">
            <div style="color:#94a3b8; text-align:center;">Chờ học sinh nộp file...</div>
          </div>
        </div>
      `;
    }
  };

  SlideRenderUnified.renderQuantam = function(q, slideNumber, mode, text) {
    if (mode === 'student') {
      return `
        <div class="slide-content quantam-slide" style="padding:20px;">
          ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : '<h3>🧠 Bạn quan tâm đến điều gì?</h3>'}
          <div style="display:flex; gap:12px; margin:20px 0;">
            <input type="text" class="quantam-input" id="quantamInput${slideNumber}" placeholder="Nhập từ khóa..." maxlength="50" style="flex:1; padding:12px 16px; border:2px solid #e2e8f0; border-radius:8px; font-size:16px;">
            <button onclick="submitQuantam && submitQuantam(${slideNumber})" style="padding:12px 24px; background:#8b5cf6; color:white; border:none; border-radius:8px; font-weight:600; cursor:pointer;">Gửi</button>
          </div>
          <div class="quantam-cloud" id="quantamCloud${slideNumber}" style="min-height:200px; background:#0b1220; border-radius:12px; padding:20px;"></div>
        </div>
      `;
    } else {
      return `
        <div class="slide-content quantam-slide teacher-view" style="padding:20px;">
          ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : '<h3>🧠 Quan Tâm</h3>'}
          <div class="quantam-cloud" id="quantamCloud${slideNumber}" style="min-height:300px; background:#0b1220; border-radius:12px; padding:20px;">
            <div style="color:#94a3b8; text-align:center;">Chờ học sinh gửi từ khóa...</div>
          </div>
        </div>
      `;
    }
  };

  SlideRenderUnified.renderBinhChonSao = function(q, slideNumber, mode, text) {
    const maxStars = q.maxStars || 5;
    const starsHtml = Array.from({ length: maxStars }, (_, i) => 
      `<span class="star" data-star="${i + 1}" onclick="selectStar && selectStar(${slideNumber}, ${i + 1})" style="font-size:36px; cursor:pointer; color:#d1d5db; transition:color 0.2s;">☆</span>`
    ).join('');

    if (mode === 'student') {
      return `
        <div class="slide-content binhchonsao-slide" style="padding:20px; text-align:center;">
          ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : '<h3>⭐ Đánh giá của bạn:</h3>'}
          <div class="star-rating" id="starRating${slideNumber}" style="margin:20px 0;">${starsHtml}</div>
          <button onclick="submitStarVote && submitStarVote(${slideNumber})" style="padding:12px 24px; background:#f59e0b; color:white; border:none; border-radius:8px; font-weight:600; cursor:pointer;">Gửi đánh giá</button>
          <div class="feedback" id="feedback${slideNumber}"></div>
        </div>
      `;
    } else {
      return `
        <div class="slide-content binhchonsao-slide teacher-view" style="padding:20px; text-align:center;">
          ${text ? `<div class="question-text" style="font-size:20px; font-weight:600; margin-bottom:16px;">${escapeHtml(text)}</div>` : '<h3>⭐ Bình Chọn Sao</h3>'}
          <div class="star-summary" id="starSummary${slideNumber}" style="min-height:200px;">
            <div style="color:#94a3b8;">Chờ học sinh bình chọn...</div>
          </div>
        </div>
      `;
    }
  };

  SlideRenderUnified.renderInfo = function(q, slideNumber, mode, text, mediaHtml) {
    // Nếu có design, tạo host cho SlideInfor
    // Use sliStudentHost for student mode, sliTeacherHost for teacher mode (required by SlideInforPresent)
    if (q.design) {
      const hostId = mode === 'teacher' ? `sliTeacherHost${slideNumber}` : `sliStudentHost${slideNumber}`;
      return `<div id="${hostId}" class="slide-infor-host" style="width:100%; height:100%; min-height:400px;"></div>`;
    }

    const content = q.content || '';
    return `
      <div class="slide-content info-slide" style="padding:20px;">
        ${text ? `<h2 style="font-size:28px; font-weight:700; margin-bottom:20px;">${escapeHtml(text)}</h2>` : ''}
        ${content ? `<div class="info-content" style="font-size:18px; line-height:1.8;">${content}</div>` : ''}
        ${mediaHtml}
      </div>
    `;
  };

  SlideRenderUnified.renderContent = function(q, slideNumber, mode, text, mediaHtml) {
    const content = q.content || '';
    return `
      <div class="slide-content content-slide" style="padding:20px;">
        ${text ? `<h2 style="font-size:28px; font-weight:700; margin-bottom:20px;">${escapeHtml(text)}</h2>` : ''}
        ${content ? `<div class="content-body" style="font-size:18px; line-height:1.8;">${content}</div>` : ''}
        ${mediaHtml}
      </div>
    `;
  };

  SlideRenderUnified.renderMaster = function(q, slideNumber, mode) {
    const isWebGame = q.gameType && String(q.gameType).startsWith('web:');
    const text = q.text || '';
    
    if (mode === 'student') {
      if (isWebGame) {
        // Web game sẽ được inject bởi socket handler
        return `
          <div id="masterWebGameWrap${slideNumber}" data-fullscreen="1" style="display:none; position:fixed; inset:0; z-index:99999; background:#0b1220;">
            <iframe id="masterWebGameFrame${slideNumber}" style="width:100%; height:100%; border:none;"></iframe>
          </div>
          <div class="master-waiting" id="masterStatus${slideNumber}" style="padding:30px; text-align:center;">
            <div style="font-size:48px; margin-bottom:16px;">🎮</div>
            <h2>Master câu hỏi</h2>
            <p style="color:#94a3b8;">Chờ giáo viên bắt đầu trò chơi...</p>
          </div>
        `;
      } else {
        return `
          <div class="slide-content master-slide" style="padding:30px; text-align:center;">
            <div style="font-size:48px; margin-bottom:16px;">🎮</div>
            <h2>Master câu hỏi</h2>
            ${text ? `<div class="master-text">${escapeHtml(text)}</div>` : ''}
            <div id="masterStatus${slideNumber}" style="margin-top:20px;">
              <p style="color:#94a3b8;">Chờ giáo viên bắt đầu...</p>
            </div>
            <div id="masterResultsWrap${slideNumber}"></div>
          </div>
        `;
      }
    } else {
      // Teacher view
      return `
        <div class="slide-content master-slide teacher-view" style="padding:30px; text-align:center;">
          <div style="font-size:48px; margin-bottom:16px;">🎮</div>
          <h2>Master câu hỏi</h2>
          ${text ? `<div class="master-text" style="margin:16px 0;">${escapeHtml(text)}</div>` : ''}
          <div id="masterTeacherPanel${slideNumber}" style="margin-top:20px;">
            <button onclick="startMasterGame && startMasterGame(${slideNumber})" style="padding:16px 32px; background:#22c55e; color:white; border:none; border-radius:12px; font-size:18px; font-weight:700; cursor:pointer; margin:8px;">▶ Bắt đầu</button>
            <button onclick="viewMasterResults && viewMasterResults(${slideNumber})" style="padding:16px 32px; background:#3b82f6; color:white; border:none; border-radius:12px; font-size:18px; font-weight:700; cursor:pointer; margin:8px;">📊 Xem kết quả</button>
          </div>
          <div id="masterResultsWrap${slideNumber}"></div>
        </div>
      `;
    }
  };

  SlideRenderUnified.renderMasterMedia = function(q, slideNumber, mode, text, mediaHtml) {
    const url = q.url || '';
    const media = url ? renderMedia(url, 800) : '<div style="color:#94a3b8;">Chưa có media</div>';

    return `
      <div class="slide-content mastermedia-slide" style="padding:20px;">
        ${text ? `<h2 style="font-size:24px; font-weight:700; margin-bottom:16px;">${escapeHtml(text)}</h2>` : ''}
        <div class="mastermedia-player" style="margin:20px 0; text-align:center;">
          ${media}
        </div>
        <div id="mastermediaCues${slideNumber}" class="mastermedia-cues"></div>
      </div>
    `;
  };

  SlideRenderUnified.renderMindmap = function(q, slideNumber, mode, text) {
    return `
      <div class="slide-content mindmap-slide" style="padding:20px;">
        ${text ? `<h2 style="font-size:24px; font-weight:700; margin-bottom:16px;">${escapeHtml(text)}</h2>` : ''}
        <div class="mindmap-container" id="mindmap${slideNumber}" style="min-height:400px; background:#0b1220; border-radius:12px;">
          <!-- Mindmap sẽ được render bởi MindmapModule -->
        </div>
      </div>
    `;
  };

  SlideRenderUnified.renderPeergrade = function(q, slideNumber, mode, text) {
    return `
      <div class="slide-content peergrade-slide" style="padding:20px;">
        ${text ? `<h2 style="font-size:24px; font-weight:700; margin-bottom:16px;">${escapeHtml(text)}</h2>` : '<h2>Chấm điểm bài làm</h2>'}
        <div id="peergrade${slideNumber}" class="peergrade-container" style="min-height:300px; background:#f8fafc; border-radius:12px; padding:20px;">
          <p style="color:#94a3b8; text-align:center;">Chờ giáo viên phát bài để chấm...</p>
        </div>
      </div>
    `;
  };

  // ==================== POST RENDER HOOKS ====================

  SlideRenderUnified.postRender = function(host, q, slideNumber, mode) {
    const qType = String(q.type || '').trim().toLowerCase();

    // SlideInfor / Info với design
    if ((qType === 'info' || qType === 'masterinfor') && q.design) {
      this.initSlideInfor(host, q, slideNumber, mode);
    }

    // Mindmap
    if (qType === 'mindmap' && q.mindmapData) {
      this.initMindmap(host, q, slideNumber, mode);
    }

    // Sort drag-drop
    if (qType === 'sort' || qType === 'sapxepcau') {
      this.initSortDragDrop(slideNumber, qType);
    }

    // FillKeoTha drag-drop
    if (qType === 'fillkeotha' && mode === 'student') {
      this.initFillKeoThaDragDrop(host, slideNumber);
    }

    // GhepNoi drag-drop
    if (qType === 'ghepnoi' && mode === 'student') {
      this.initGhepNoiDragDrop(host, slideNumber);
    }
  };

  SlideRenderUnified.initSlideInfor = function(host, q, slideNumber, mode) {
    // Find host with correct id pattern based on mode
    const hostId = mode === 'teacher' ? `sliTeacherHost${slideNumber}` : `sliStudentHost${slideNumber}`;
    const infoHost = host.querySelector(`#${hostId}`);
    if (!infoHost) return;

    let design = q.design;
    if (typeof design === 'string') {
      try { design = JSON.parse(design); } catch (_) { return; }
    }

    if (window.SlideInforPresent && typeof window.SlideInforPresent.renderIntoHost === 'function') {
      window.SlideInforPresent.renderIntoHost(infoHost, design, { mode, slideNumber });
    } else if (window.SlideInfor && typeof window.SlideInfor.renderInto === 'function') {
      window.SlideInfor.renderInto(infoHost, design, { mode, slideNumber });
    }
  };

  SlideRenderUnified.initMindmap = function(host, q, slideNumber, mode) {
    if (window.MindmapModule && typeof window.MindmapModule.render === 'function') {
      setTimeout(() => window.MindmapModule.render(slideNumber, q), 100);
    }
  };

  SlideRenderUnified.initSortDragDrop = function(slideNumber, qType) {
    setTimeout(() => {
      const listId = qType === 'sort' ? `sortList${slideNumber}` : `sentenceWords${slideNumber}`;
      const list = document.getElementById(listId);
      if (!list) return;

      let draggedItem = null;
      list.querySelectorAll('.sort-item, .sentence-word').forEach(item => {
        item.addEventListener('dragstart', () => { 
          draggedItem = item; 
          item.style.opacity = '0.5';
        });
        item.addEventListener('dragend', () => { 
          draggedItem = null; 
          item.style.opacity = '1';
        });
        item.addEventListener('dragover', (e) => e.preventDefault());
        item.addEventListener('drop', (e) => {
          e.preventDefault();
          if (draggedItem && draggedItem !== item) {
            const items = [...list.children];
            const fromIdx = items.indexOf(draggedItem);
            const toIdx = items.indexOf(item);
            if (fromIdx < toIdx) {
              list.insertBefore(draggedItem, item.nextSibling);
            } else {
              list.insertBefore(draggedItem, item);
            }
          }
        });
      });
    }, 100);
  };

  SlideRenderUnified.initFillKeoThaDragDrop = function(host, slideNumber) {
    setTimeout(() => {
      const options = host.querySelectorAll('.fill-option');
      const slots = host.querySelectorAll('.fill-slot');
      let draggedEl = null;

      options.forEach(opt => {
        opt.addEventListener('dragstart', (e) => {
          draggedEl = opt;
          opt.classList.add('dragging');
          opt.style.opacity = '0.5';
          e.dataTransfer.effectAllowed = 'move';
        });
        opt.addEventListener('dragend', () => {
          if (draggedEl) draggedEl.style.opacity = '1';
          draggedEl = null;
          opt.classList.remove('dragging');
        });
      });

      slots.forEach(slot => {
        slot.addEventListener('dragover', (e) => {
          e.preventDefault();
          slot.classList.add('drag-over');
        });
        slot.addEventListener('dragleave', () => {
          slot.classList.remove('drag-over');
        });
        slot.addEventListener('drop', (e) => {
          e.preventDefault();
          slot.classList.remove('drag-over');
          if (draggedEl) {
            const value = draggedEl.getAttribute('data-value') || draggedEl.textContent;
            slot.textContent = value;
            slot.setAttribute('data-value', value);
            slot.classList.add('filled');
            draggedEl.style.display = 'none';
          }
        });
        // Click to remove
        slot.addEventListener('click', () => {
          if (slot.classList.contains('filled')) {
            const val = slot.getAttribute('data-value');
            slot.textContent = '';
            slot.removeAttribute('data-value');
            slot.classList.remove('filled');
            // Show option back
            options.forEach(opt => {
              if ((opt.getAttribute('data-value') || opt.textContent) === val) {
                opt.style.display = '';
              }
            });
          }
        });
      });
    }, 100);
  };

  SlideRenderUnified.initGhepNoiDragDrop = function(host, slideNumber) {
    setTimeout(() => {
      const rightItems = host.querySelectorAll('.match-right-item');
      const leftSlots = host.querySelectorAll('.match-left-item .match-slot');
      let draggedEl = null;

      rightItems.forEach(item => {
        item.addEventListener('dragstart', (e) => {
          draggedEl = item;
          item.classList.add('dragging');
          item.style.opacity = '0.5';
        });
        item.addEventListener('dragend', () => {
          if (draggedEl) draggedEl.style.opacity = '1';
          draggedEl = null;
          item.classList.remove('dragging');
        });
      });

      leftSlots.forEach(slot => {
        slot.addEventListener('dragover', (e) => {
          e.preventDefault();
          slot.classList.add('drag-over');
        });
        slot.addEventListener('dragleave', () => {
          slot.classList.remove('drag-over');
        });
        slot.addEventListener('drop', (e) => {
          e.preventDefault();
          slot.classList.remove('drag-over');
          if (draggedEl) {
            const value = draggedEl.getAttribute('data-value') || draggedEl.textContent.trim();
            slot.textContent = value;
            slot.setAttribute('data-value', value);
            slot.classList.add('filled');
            draggedEl.style.display = 'none';
          }
        });
      });
    }, 100);
  };

  // ==================== TITLE SLIDE ====================

  SlideRenderUnified.createTitleSlide = function(container, title) {
    const div = document.createElement('div');
    div.className = 'slide question title-slide';
    div.id = 'slide1';
    div.innerHTML = `
      <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:calc(100vh - 92px); height:100%; width:100%; text-align:center; padding:40px 20px; background:linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius:20px; box-shadow:0 8px 32px rgba(0,0,0,0.3);">
        <div style="font-size:64px; margin-bottom:20px;">📚</div>
        <div style="font-size:clamp(24px, 4vw, 36px); font-weight:700; color:white; line-height:1.4; margin-bottom:15px; text-shadow:2px 2px 4px rgba(0,0,0,0.2);">${escapeHtml(title)}</div>
        <div style="font-size:clamp(14px, 2vw, 18px); color:rgba(255,255,255,0.9); font-weight:500;">Bài giảng điện tử</div>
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
      // Thêm class active cho slide đầu tiên để hiển thị ngay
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

  // Export
  window.SlideRenderUnified = SlideRenderUnified;
  console.log('[SlideRenderUnified] Module loaded v' + SlideRenderUnified.version);

})(window);
