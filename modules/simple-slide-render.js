/**
 * Simple Slide Renderer - Module render slide đơn giản
 * Độc lập, không phụ thuộc vào các module phức tạp khác
 * Version: 1.0.0 - 2026-01-28
 */
(function() {
  'use strict';

  const SimpleSlideRender = {
    version: '1.0.0',

    /**
     * Render slide vào container
     * @param {HTMLElement} container - Element chứa slide
     * @param {Object} slide - Dữ liệu slide
     * @param {Object} opts - { slideNumber, mode: 'teacher'|'student' }
     */
    render(container, slide, opts = {}) {
      if (!container || !slide) return;
      
      const q = slide;
      const type = q.type || 'unknown';
      const num = opts.slideNumber || 1;
      const mode = opts.mode || 'teacher';
      const title = q.title || q.hint || this.getDefaultTitle(type);
      
      // Build elements HTML
      let elementsHtml = this.renderQuestionContent(q);
      
      // Build options HTML
      let optionsHtml = this.renderOptions(q, num, mode);
      
      // Check if has real content
      const hasContent = elementsHtml && elementsHtml.trim() && !elementsHtml.includes('Không có nội dung');
      
      // Inline styles - đảm bảo layout đúng
      const slideStyle = 'display:flex; flex-direction:column; width:100%; height:100%; padding:0; margin:0;';
      const titleStyle = 'background:linear-gradient(135deg,#475569,#64748b); color:white; padding:16px 24px 16px 48px; font-size:20px; font-style:italic; font-weight:600; flex-shrink:0;';
      const layout2colStyle = 'display:flex; flex-direction:row; flex:1; gap:0; width:100%; min-height:0;';
      const contentColStyle = 'flex:6; min-width:0; padding:16px; background:#f8fafc; overflow:auto;';
      const optionsColStyle = 'flex:4; min-width:0; padding:16px; display:flex; flex-direction:column; background:#fff;';
      const optionsCol1Style = 'flex:1; padding:16px; display:flex; flex-direction:column; background:#fff;';
      
      // Render layout
      let html = '';
      html += '<div class="slide-content ' + type + '-slide" style="' + slideStyle + '">';
      html += '<div class="question-title default-hint" style="' + titleStyle + '">' + this.esc(title) + '</div>';
      
      if (hasContent) {
        // Layout 2 cột: 60-40
        html += '<div class="question-layout-2col" style="' + layout2colStyle + '">';
        html += '<div class="question-content-col" style="' + contentColStyle + '">' + elementsHtml + '</div>';
        html += '<div class="question-options-col" style="' + optionsColStyle + '">';
        html += '<div class="options-scroll" style="flex:1; overflow-y:auto;"><div class="options-list" style="display:flex; flex-direction:column; gap:12px;">' + optionsHtml + '</div></div>';
        html += '<div class="question-footer" style="padding:16px 0 0; border-top:1px solid #e2e8f0; margin-top:auto;">';
        html += '<div class="feedback" id="fb' + num + '"></div>';
        html += this.renderButton(num, mode, type);
        html += '</div></div></div>';
      } else {
        // Layout 1 cột - chỉ options
        html += '<div class="question-options-col" style="' + optionsCol1Style + '">';
        html += '<div class="options-scroll" style="flex:1; overflow-y:auto;"><div class="options-list" style="display:flex; flex-direction:column; gap:12px;">' + optionsHtml + '</div></div>';
        html += '<div class="question-footer" style="padding:16px 0 0; border-top:1px solid #e2e8f0; margin-top:auto;">';
        html += '<div class="feedback" id="fb' + num + '"></div>';
        html += this.renderButton(num, mode, type);
        html += '</div></div>';
      }
      
      html += '</div>';
      
      container.innerHTML = html;
      
      // Scale canvas sau khi DOM sẵn sàng - delay để layout được tính
      const self = this;
      requestAnimationFrame(function() {
        self.scaleCanvas(container);
        setTimeout(function() { self.scaleCanvas(container); }, 100);
        setTimeout(function() { self.scaleCanvas(container); }, 300);
      });
      
      // Bind click handlers
      if (mode === 'teacher') {
        this.bindTeacherHandlers(container, q, num);
      } else {
        this.bindStudentHandlers(container, q, num);
      }
    },

    /**
     * Render nội dung câu hỏi (questionDesign hoặc text)
     */
    renderQuestionContent(q) {
      const design = q.questionDesign;
      
      if (design && design.elements && design.elements.length > 0) {
        const stageW = (design.stage && design.stage.width) || 960;
        const stageH = (design.stage && design.stage.height) || 280;
        
        let html = '<div class="simple-canvas-wrapper">';
        html += '<div class="simple-canvas-stage" data-w="' + stageW + '" data-h="' + stageH + '" style="width:' + stageW + 'px; height:' + stageH + 'px; position:relative; background:#fff;">';
        
        let hasRealEl = false;
        for (let i = 0; i < design.elements.length; i++) {
          const elHtml = this.renderElement(design.elements[i]);
          if (elHtml) {
            html += elHtml;
            hasRealEl = true;
          }
        }
        
        html += '</div></div>';
        
        if (hasRealEl) return html;
      }
      
      // Fallback to text
      if (q.text) {
        return '<div class="question-text-simple">' + this.esc(q.text) + '</div>';
      }
      
      return '';
    },

    /**
     * Render một element
     */
    renderElement(el) {
      if (!el || !el.type) return '';
      
      // Skip placeholders
      if (el.id && el.id.indexOf('placeholder') >= 0) return '';
      
      const x = el.x || 0;
      const y = el.y || 0;
      const w = el.w || 100;
      const h = el.h || 50;
      const baseStyle = 'position:absolute; left:' + x + 'px; top:' + y + 'px; width:' + w + 'px; height:' + h + 'px;';
      
      // TEXT
      if (el.type === 'text' || el.type === 'richtext') {
        const content = el.html || el.text || '';
        const plain = content.replace(/<[^>]*>/g, '').trim();
        // Skip empty/placeholder text
        if (!plain || /nhập.*nội.*dung/i.test(plain) || /nhập.*câu.*hỏi/i.test(plain)) {
          return '';
        }
        const ts = el.style || {};
        const fontSize = ts.fontSize || 22;
        const color = ts.color || '#1e293b';
        const align = ts.align || 'left';
        const bg = ts.bg || 'transparent';
        const fontWeight = ts.bold ? 700 : 500;
        return '<div class="ssr-el ssr-text" style="' + baseStyle + 'font-size:' + fontSize + 'px; color:' + color + '; text-align:' + align + '; background:' + bg + '; font-weight:' + fontWeight + '; overflow:hidden; padding:10px; line-height:1.4; word-break:break-word;">' + content + '</div>';
      }
      
      // IMAGE
      if (el.type === 'image') {
        const url = el.url || '';
        if (!url || el.placeholder) return '';
        if (url.indexOf('data:') === 0 && url.length < 500) return '';
        return '<div class="ssr-el ssr-image" style="' + baseStyle + '"><img src="' + this.esc(url) + '" style="width:100%; height:100%; object-fit:contain;" /></div>';
      }
      
      // VIDEO
      if (el.type === 'video') {
        const vurl = el.url || '';
        const embedHtml = el.embedHtml || '';
        let inner = '';
        if (embedHtml) {
          inner = embedHtml;
        } else if (vurl) {
          const ytMatch = vurl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&]+)/);
          if (ytMatch) {
            inner = '<iframe src="https://www.youtube.com/embed/' + ytMatch[1] + '" style="width:100%; height:100%; border:none;" allowfullscreen></iframe>';
          } else {
            inner = '<video src="' + this.esc(vurl) + '" controls style="width:100%; height:100%;"></video>';
          }
        } else {
          inner = '<div style="color:#94a3b8; display:flex; align-items:center; justify-content:center; height:100%;">🎬 Video</div>';
        }
        return '<div class="ssr-el ssr-video" style="' + baseStyle + 'background:#1e293b; border-radius:8px; overflow:hidden;">' + inner + '</div>';
      }
      
      // MATH
      if (el.type === 'math') {
        const latex = el.latex || '';
        // Nếu có KaTeX, render công thức
        let inner = '📐 ' + this.esc(latex);
        if (window.katex && latex) {
          try {
            inner = window.katex.renderToString(latex, { throwOnError: false });
          } catch (e) {
            inner = '📐 ' + this.esc(latex);
          }
        }
        return '<div class="ssr-el ssr-math" style="' + baseStyle + 'display:flex; align-items:center; justify-content:center; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; font-size:18px; padding:8px;">' + inner + '</div>';
      }
      
      // GEOMETRY
      if (el.type === 'geometry') {
        const gurl = el.url || '';
        if (gurl) {
          return '<div class="ssr-el ssr-geometry" style="' + baseStyle + '"><img src="' + this.esc(gurl) + '" style="width:100%; height:100%; object-fit:contain;" /></div>';
        }
        return '<div class="ssr-el ssr-geometry" style="' + baseStyle + 'background:#e2e8f0; display:flex; align-items:center; justify-content:center;">📐 Hình học</div>';
      }
      
      // SHAPE
      if (el.type === 'shape') {
        const sbg = (el.style && el.style.bg) || '#e2e8f0';
        const radius = el.shape === 'ellipse' ? '50%' : '8px';
        return '<div class="ssr-el ssr-shape" style="' + baseStyle + 'background:' + sbg + '; border-radius:' + radius + ';"></div>';
      }
      
      // Unknown - hiển thị type để debug
      return '<div class="ssr-el ssr-unknown" style="' + baseStyle + 'background:#fef3c7; border:1px dashed #f59e0b; display:flex; align-items:center; justify-content:center; font-size:12px;">' + el.type + '</div>';
    },

    /**
     * Render options
     */
    renderOptions(q, slideNumber, mode) {
      const type = q.type || 'choice';
      
      // Xử lý riêng cho các loại câu hỏi đặc biệt
      if (type === 'boolean') {
        return this.renderBooleanOptions(slideNumber, mode);
      }
      if (type === 'fill') {
        return this.renderFillOptions(q, slideNumber, mode);
      }
      if (type === 'fillkeotha') {
        return this.renderFillKeoThaOptions(q, slideNumber, mode);
      }
      if (type === 'sort') {
        return this.renderSortOptions(q, slideNumber, mode);
      }
      if (type === 'sapxepcau') {
        return this.renderSapXepCauOptions(q, slideNumber, mode);
      }
      if (type === 'ghepnoi') {
        return this.renderGhepNoiOptions(q, slideNumber, mode);
      }
      if (type === 'ghephinh') {
        return this.renderGhepHinhOptions(q, slideNumber, mode);
      }
      if (type === 'quantam') {
        return this.renderQuanTamOptions(q, slideNumber, mode);
      }
      if (type === 'binhchonsao') {
        return this.renderBinhChonSaoOptions(q, slideNumber, mode);
      }
      if (type === 'essay') {
        return this.renderEssayOptions(q, slideNumber, mode);
      }
      if (type === 'upload') {
        return this.renderUploadOptions(q, slideNumber, mode);
      }
      if (type === 'master') {
        return this.renderMasterOptions(q, slideNumber, mode);
      }
      if (type === 'mastermedia') {
        return this.renderMasterMediaOptions(q, slideNumber, mode);
      }
      
      const options = this.parseOptions(q.options);
      if (options.length === 0) return '';
      
      // Lấy media bổ sung
      const optionLatex = q.optionLatex || {};
      const optionImages = q.optionImages || {};
      const optionHtml = q.optionHtml || {};
      
      const inputType = type === 'multiple' ? 'checkbox' : 'radio';
      
      // Inline styles cho options
      const itemStyle = 'display:flex; align-items:center; gap:12px; padding:14px 16px; background:#f1f5f9; border-radius:12px; cursor:pointer; transition:all 0.2s;';
      const letterStyle = 'width:36px; height:36px; background:#3b82f6; color:white; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:16px; flex-shrink:0;';
      const textStyle = 'flex:1; font-size:16px; color:#1e293b;';
      
      let html = '';
      for (let i = 0; i < options.length; i++) {
        const letter = 'ABCDEFGHIJ'.charAt(i) || String(i + 1);
        const opt = options[i];
        const text = typeof opt === 'string' ? opt : (opt.text || opt.label || '');
        const image = typeof opt === 'object' ? opt.image : null;
        
        html += '<label class="option-item" style="' + itemStyle + '" data-slide="' + slideNumber + '" data-idx="' + i + '" data-type="' + type + '">';
        html += '<input type="' + inputType + '" name="q' + slideNumber + '" value="' + i + '" style="display:none;">';
        html += '<span class="option-letter" style="' + letterStyle + '">' + letter + '</span>';
        html += '<span class="option-text" style="' + textStyle + '">';
        if (image || optionImages[i]) {
          html += '<img src="' + this.esc(image || optionImages[i]) + '" style="max-height:60px; margin-right:8px; vertical-align:middle;" />';
        }
        html += optionHtml[i] || this.esc(text);
        // Công thức toán (KaTeX)
        if (optionLatex[i]) {
          html += ' <span class="srs-option-latex" data-latex="' + this.esc(optionLatex[i]) + '"></span>';
        }
        html += '</span>';
        html += '</label>';
      }
      
      return html;
    },

    /**
     * Render options cho câu hỏi boolean (Đúng/Sai)
     */
    renderBooleanOptions(slideNumber, mode) {
      const itemStyle = 'display:flex; align-items:center; gap:12px; padding:14px 16px; background:#f1f5f9; border-radius:12px; cursor:pointer; transition:all 0.2s;';
      const letterStyle = 'width:36px; height:36px; background:#3b82f6; color:white; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:16px; flex-shrink:0;';
      const textStyle = 'flex:1; font-size:16px; color:#1e293b;';
      
      let html = '';
      
      // Option Đúng (index 0)
      html += '<label class="option-item" style="' + itemStyle + '" data-slide="' + slideNumber + '" data-idx="0" data-type="boolean">';
      html += '<input type="radio" name="q' + slideNumber + '" value="0" style="display:none;">';
      html += '<span class="option-letter" style="' + letterStyle + '; background:#10b981;">✓</span>';
      html += '<span class="option-text" style="' + textStyle + '">Đúng</span>';
      html += '</label>';
      
      // Option Sai (index 1)
      html += '<label class="option-item" style="' + itemStyle + '" data-slide="' + slideNumber + '" data-idx="1" data-type="boolean">';
      html += '<input type="radio" name="q' + slideNumber + '" value="1" style="display:none;">';
      html += '<span class="option-letter" style="' + letterStyle + '; background:#ef4444;">✗</span>';
      html += '<span class="option-text" style="' + textStyle + '">Sai</span>';
      html += '</label>';
      
      return html;
    },

    /**
     * Render câu hỏi điền vào chỗ trống (fill)
     */
    renderFillOptions(q, slideNumber, mode) {
      const text = q.text || '';
      const parts = text.split('_');
      const numBlanks = parts.length - 1;
      
      if (numBlanks <= 0) {
        return '<div style="padding:16px; background:#f8fafc; border-radius:12px;"><input type="text" class="fill-input" data-slide="' + slideNumber + '" placeholder="Nhập đáp án..." style="width:100%; padding:12px 16px; border:2px solid #e2e8f0; border-radius:8px; font-size:16px;"></div>';
      }
      
      let html = '<div class="fill-question" style="padding:16px; background:#f8fafc; border-radius:12px; font-size:18px; line-height:2;">';
      for (let i = 0; i < parts.length; i++) {
        html += this.esc(parts[i]);
        if (i < numBlanks) {
          html += '<input type="text" class="fill-input fill-blank" data-slide="' + slideNumber + '" data-blank="' + i + '" style="width:120px; padding:6px 12px; margin:0 4px; border:2px dashed #3b82f6; border-radius:6px; font-size:16px; text-align:center; background:#fff;">';
        }
      }
      html += '</div>';
      return html;
    },

    /**
     * Render câu hỏi điền kéo thả (fillkeotha)
     */
    renderFillKeoThaOptions(q, slideNumber, mode) {
      const text = q.text || q.question || '';
      const parts = text.split(/_{2,}|\[\.{2,}\]/g);
      const numBlanks = parts.length - 1;
      const options = this.parseOptions(q.options);
      
      let html = '<div class="fillkeotha-question" style="padding:16px; background:#f8fafc; border-radius:12px; font-size:18px; line-height:2; margin-bottom:16px;">';
      for (let i = 0; i < parts.length; i++) {
        html += this.esc(parts[i]);
        if (i < numBlanks) {
          html += '<span class="fill-slot droppable" data-slide="' + slideNumber + '" data-blank="' + i + '" style="display:inline-block; min-width:100px; min-height:32px; padding:4px 12px; margin:0 4px; border:2px dashed #3b82f6; border-radius:6px; background:#e0f2fe; vertical-align:middle;"></span>';
        }
      }
      html += '</div>';
      
      // Options để kéo
      html += '<div class="fill-options" style="display:flex; flex-wrap:wrap; gap:8px;">';
      for (let i = 0; i < options.length; i++) {
        html += '<div class="fill-option draggable" data-slide="' + slideNumber + '" data-value="' + this.esc(options[i]) + '" style="padding:8px 16px; background:#fff; border:2px solid #3b82f6; border-radius:20px; cursor:grab; font-size:14px; transition:all 0.2s;">' + this.esc(options[i]) + '</div>';
      }
      html += '</div>';
      return html;
    },

    /**
     * Render câu hỏi sắp xếp (sort)
     */
    renderSortOptions(q, slideNumber, mode) {
      let items = this.parseOptions(q.options);
      if (!items.length) {
        items = this.parseOptions(q.answer);
      }
      
      // Trộn ngẫu nhiên
      const shuffled = items.slice();
      for (let k = shuffled.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        const tmp = shuffled[k]; shuffled[k] = shuffled[r]; shuffled[r] = tmp;
      }
      
      let html = '<ul class="sortable-list" data-slide="' + slideNumber + '" style="list-style:none; padding:0; margin:0;">';
      for (let i = 0; i < shuffled.length; i++) {
        var displayText = String(shuffled[i]).replace(/^\d+\.\s*/, '');
        html += '<li class="sortable-item" data-slide="' + slideNumber + '" data-value="' + this.esc(shuffled[i]) + '" style="display:flex; align-items:center; gap:12px; padding:12px 16px; background:#f1f5f9; border-radius:10px; margin-bottom:8px; cursor:grab; transition:all 0.2s;">';
        html += '<span style="color:#64748b; font-size:18px;">☰</span>';
        html += '<span style="flex:1; font-size:16px;">' + this.esc(displayText) + '</span>';
        html += '</li>';
      }
      html += '</ul>';
      return html;
    },

    /**
     * Render câu hỏi sắp xếp câu (sapxepcau)
     */
    renderSapXepCauOptions(q, slideNumber, mode) {
      let sentence = '';
      if (typeof q.answer === 'string') {
        sentence = q.answer.trim();
      } else if (Array.isArray(q.answer)) {
        sentence = q.answer.join(' ').trim();
      }
      
      let words = [];
      if (sentence.includes('/')) {
        words = sentence.split(/\s*\/\s*/).filter(Boolean);
      } else {
        words = sentence.split(/\s+/).filter(Boolean);
      }
      
      // Trộn ngẫu nhiên
      const shuffled = words.slice();
      for (let k = shuffled.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        const tmp = shuffled[k]; shuffled[k] = shuffled[r]; shuffled[r] = tmp;
      }
      
      let html = '<div class="sapxepcau-container" data-slide="' + slideNumber + '" style="display:flex; flex-wrap:wrap; gap:8px; padding:16px; background:#f8fafc; border-radius:12px;">';
      for (let i = 0; i < shuffled.length; i++) {
        html += '<span class="word-chip sortable-word" data-slide="' + slideNumber + '" data-value="' + this.esc(shuffled[i]) + '" style="padding:10px 18px; background:#fff; border:2px solid #3b82f6; border-radius:20px; cursor:grab; font-size:16px; transition:all 0.2s;">' + this.esc(shuffled[i]) + '</span>';
      }
      html += '</div>';
      html += '<div class="sentence-result" data-slide="' + slideNumber + '" style="margin-top:16px; padding:16px; min-height:50px; background:#e0f2fe; border:2px dashed #3b82f6; border-radius:12px; font-size:16px; color:#64748b;">Kéo thả từ vào đây để tạo câu...</div>';
      return html;
    },

    /**
     * Render câu hỏi ghép nối (ghepnoi)
     * Hỗ trợ:
     * - Hoán đổi right-side items
     * - SVG line kết nối cho reveal
     * - Tracking vị trí items cho vẽ line
     */
    renderGhepNoiOptions(q, slideNumber, mode) {
      let leftArr = Array.isArray(q.left) ? q.left.slice() : [];
      let rightArr = Array.isArray(q.right) ? q.right.slice() : [];
      
      // Parse từ answer nếu không có left/right
      if (!leftArr.length || !rightArr.length) {
        const pairs = this.parseOptions(q.answer);
        const leftSet = new Set();
        const rightSet = new Set();
        for (let i = 0; i < pairs.length; i++) {
          const p = String(pairs[i]);
          const idx = p.indexOf('_');
          if (idx > 0) {
            leftSet.add(p.substring(0, idx).trim());
            rightSet.add(p.substring(idx + 1).trim());
          }
        }
        if (!leftArr.length) leftArr = Array.from(leftSet);
        if (!rightArr.length) rightArr = Array.from(rightSet);
      }
      
      // Trộn bên phải (hoán đổi các đáp án)
      const rightShuffled = rightArr.slice();
      for (let k = rightShuffled.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        const tmp = rightShuffled[k]; rightShuffled[k] = rightShuffled[r]; rightShuffled[r] = tmp;
      }
      
      // Container chính với position relative để SVG line có thể absolute
      let html = '<div class="ghepnoi-container" data-slide="' + slideNumber + '" style="display:flex; gap:24px; position:relative;">';
      
      // SVG canvas cho line kết nối (ẩn ban đầu, hiện khi reveal)
      html += '<svg class="ghepnoi-lines" style="position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; display:none;"></svg>';
      
      // Cột trái (cố định)
      html += '<div class="ghep-left" style="flex:1; position:relative;" data-side="left">';
      for (let i = 0; i < leftArr.length; i++) {
        html += '<div class="ghep-item ghep-left-item" data-slide="' + slideNumber + '" data-idx="' + i + '" data-value="' + this.esc(leftArr[i]) + '" data-side="left" style="display:flex; align-items:center; gap:12px; padding:12px 16px; background:#dbeafe; border:2px solid #3b82f6; border-radius:10px; margin-bottom:8px; position:relative;">';
        html += '<span class="ghep-badge" style="width:28px; height:28px; background:#3b82f6; color:white; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:14px;">' + (i + 1) + '</span>';
        html += '<span style="flex:1; font-size:15px;">' + this.esc(leftArr[i]) + '</span>';
        html += '</div>';
      }
      html += '</div>';
      
      // Cột phải (kéo được/hoán đổi)
      html += '<div class="ghep-right" style="flex:1; position:relative;" data-side="right">';
      for (let i = 0; i < rightShuffled.length; i++) {
        const letter = String.fromCharCode(65 + i);
        // data-orig-idx: vị trí gốc trong mảng rightArr
        const origIdx = rightArr.indexOf(rightShuffled[i]);
        html += '<div class="ghep-item ghep-right-item" data-slide="' + slideNumber + '" data-idx="' + i + '" data-orig-idx="' + origIdx + '" data-value="' + this.esc(rightShuffled[i]) + '" data-side="right" style="display:flex; align-items:center; gap:12px; padding:12px 16px; background:#fef3c7; border:2px solid #f59e0b; border-radius:10px; margin-bottom:8px; cursor:grab; position:relative;">';
        html += '<span class="ghep-badge" style="width:28px; height:28px; background:#f59e0b; color:white; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:14px;">' + letter + '</span>';
        html += '<span style="flex:1; font-size:15px;">' + this.esc(rightShuffled[i]) + '</span>';
        html += '</div>';
      }
      html += '</div>';
      
      html += '</div>';
      return html;
    },

    /**
     * Render câu hỏi ghép hình (ghephinh)
     */
    renderGhepHinhOptions(q, slideNumber, mode) {
      const leftImages = [];
      const rightTexts = [];
      
      const pairs = this.parseOptions(q.answer);
      for (let i = 0; i < pairs.length; i++) {
        const p = String(pairs[i]);
        const idx = p.indexOf('_');
        if (idx > 0) {
          const text = p.substring(0, idx).trim();
          const url = p.substring(idx + 1).trim();
          if (url) leftImages.push(url);
          if (text) rightTexts.push(text);
        }
      }
      
      // Trộn bên phải
      const rightShuffled = rightTexts.slice();
      for (let k = rightShuffled.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        const tmp = rightShuffled[k]; rightShuffled[k] = rightShuffled[r]; rightShuffled[r] = tmp;
      }
      
      let html = '<div class="ghephinh-container" data-slide="' + slideNumber + '" style="display:flex; gap:24px;">';
      
      // Cột trái - hình ảnh
      html += '<div class="ghep-left" style="flex:1;">';
      for (let i = 0; i < leftImages.length; i++) {
        html += '<div class="ghep-item ghep-image-item" data-slide="' + slideNumber + '" data-idx="' + i + '" data-expected="' + this.esc(rightTexts[i] || '') + '" style="padding:8px; background:#f1f5f9; border:2px solid #e2e8f0; border-radius:10px; margin-bottom:8px; text-align:center;">';
        html += '<span class="ghep-badge" style="display:inline-block; width:24px; height:24px; background:#3b82f6; color:white; border-radius:50%; font-weight:700; font-size:12px; line-height:24px; margin-bottom:6px;">' + (i + 1) + '</span>';
        html += '<img src="' + this.esc(leftImages[i]) + '" style="max-width:100%; max-height:80px; object-fit:contain; display:block; margin:0 auto;" onerror="this.style.display=\'none\'">';
        html += '</div>';
      }
      html += '</div>';
      
      // Cột phải - text
      html += '<div class="ghep-right" style="flex:1;">';
      for (let i = 0; i < rightShuffled.length; i++) {
        const letter = String.fromCharCode(65 + i);
        html += '<div class="ghep-item ghep-text-item" data-slide="' + slideNumber + '" data-idx="' + i + '" data-value="' + this.esc(rightShuffled[i]) + '" style="display:flex; align-items:center; gap:12px; padding:12px 16px; background:#fef3c7; border:2px solid #f59e0b; border-radius:10px; margin-bottom:8px; cursor:grab;">';
        html += '<span class="ghep-badge" style="width:24px; height:24px; background:#f59e0b; color:white; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:12px;">' + letter + '</span>';
        html += '<span style="flex:1; font-size:15px;">' + this.esc(rightShuffled[i]) + '</span>';
        html += '</div>';
      }
      html += '</div>';
      
      html += '</div>';
      return html;
    },

    /**
     * Render quan tâm (word cloud input)
     */
    renderQuanTamOptions(q, slideNumber, mode) {
      let html = '<div class="quantam-container" data-slide="' + slideNumber + '" style="height:100%; display:flex; flex-direction:column; padding:12px;">';
      
      if (mode === 'teacher') {
        // Teacher: Focus vào hiển thị word cloud lớn + có thể phóng to
        html += '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">';
        html += '<span style="font-size:14px; color:#64748b;">💭 Đám mây từ khóa</span>';
        html += '<button class="quantam-fullscreen" onclick="window.toggleQuantamFullscreen && window.toggleQuantamFullscreen(' + slideNumber + ')" style="background:#3b82f6; color:white; border:none; padding:6px 12px; border-radius:6px; font-size:12px; cursor:pointer;">⛶ Phóng to</button>';
        html += '</div>';
        html += '<div class="quantam-cloud" id="wordcloud-' + slideNumber + '" style="flex:1; min-height:250px; background:linear-gradient(135deg,#f0f9ff 0%,#e0f2fe 100%); border-radius:16px; display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:12px; padding:24px; overflow:auto;">';
        html += '<span style="color:#94a3b8; font-size:14px;">Chờ học sinh gửi từ khóa...</span>';
        html += '</div>';
        html += '<div class="quantam-stats" style="margin-top:12px; font-size:13px; color:#64748b; text-align:center;">0 từ khóa từ 0 học sinh</div>';
      } else {
        // Student: Focus vào nhập từ khóa
        html += '<div class="quantam-cloud" id="wordcloud-' + slideNumber + '" style="flex:1; min-height:150px; background:linear-gradient(135deg,#f0f9ff 0%,#e0f2fe 100%); border-radius:16px; display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:10px; padding:20px; margin-bottom:16px;">';
        html += '<span style="color:#94a3b8; font-size:14px;">Đám mây từ khóa</span>';
        html += '</div>';
        html += '<div class="quantam-input-area" style="display:flex; gap:10px; justify-content:center;">';
        html += '<input type="text" class="quantam-input" id="quantamInput' + slideNumber + '" placeholder="Nhập từ khóa của bạn..." style="padding:12px 20px; border:2px solid #e2e8f0; border-radius:25px; font-size:15px; width:250px; outline:none;">';
        html += '<button class="quantam-submit" onclick="StudentApp.submitQuantam(' + slideNumber + ')" style="background:linear-gradient(135deg,#6366f1,#8b5cf6); color:white; border:none; padding:12px 24px; border-radius:25px; font-size:15px; font-weight:600; cursor:pointer;">Gửi</button>';
        html += '</div>';
      }
      
      html += '</div>';
      return html;
    },

    /**
     * Render bình chọn sao
     */
    renderBinhChonSaoOptions(q, slideNumber, mode) {
      const maxStars = q.maxStars || 5;
      
      let html = '<div class="binhchonsao-container" data-slide="' + slideNumber + '" style="height:100%; display:flex; flex-direction:column; padding:12px;">';
      
      if (mode === 'teacher') {
        // Teacher: Hiển thị dạng scoreboard/dashboard
        html += '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">';
        html += '<span style="font-size:14px; color:#64748b;">⭐ Bình chọn sao</span>';
        html += '<button class="star-fullscreen" onclick="window.toggleStarFullscreen && window.toggleStarFullscreen(' + slideNumber + ')" style="background:#3b82f6; color:white; border:none; padding:6px 12px; border-radius:6px; font-size:12px; cursor:pointer;">⛶ Phóng to</button>';
        html += '</div>';
        
        // Star distribution chart
        html += '<div class="star-distribution" id="starDistribution-' + slideNumber + '" style="flex:1; background:#f8fafc; border-radius:12px; padding:16px; display:flex; flex-direction:column; gap:8px;">';
        for (let i = maxStars; i >= 1; i--) {
          html += '<div class="star-bar-row" data-star="' + i + '" style="display:flex; align-items:center; gap:10px;">';
          html += '<span style="width:30px; text-align:right; font-weight:600; color:#f59e0b;">' + i + '★</span>';
          html += '<div style="flex:1; height:24px; background:#e2e8f0; border-radius:4px; overflow:hidden;">';
          html += '<div class="star-bar" data-star="' + i + '" style="height:100%; width:0%; background:linear-gradient(90deg,#fbbf24,#f59e0b); transition:width 0.5s ease;"></div>';
          html += '</div>';
          html += '<span class="star-count" data-star="' + i + '" style="width:40px; font-size:13px; color:#475569; font-weight:600;">0</span>';
          html += '</div>';
        }
        html += '</div>';
        
        // Summary stats
        html += '<div class="star-stats" style="margin-top:12px; display:flex; justify-content:center; gap:20px; font-size:14px; color:#64748b;">';
        html += '<span>Tổng: <strong id="starTotal-' + slideNumber + '">0</strong> phiếu</span>';
        html += '<span>Trung bình: <strong id="starAvg-' + slideNumber + '">0.0</strong>★</span>';
        html += '</div>';
      } else {
        // Student: Focus vào chọn sao
        html += '<div style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center;">';
        html += '<div class="star-voting" style="display:flex; gap:16px; margin-bottom:20px;">';
        for (let i = 1; i <= maxStars; i++) {
          html += '<span class="star-option" data-value="' + i + '" style="font-size:48px; cursor:pointer; transition:all 0.2s; color:#cbd5e1;" onclick="StudentApp.selectStar(' + slideNumber + ',' + i + ')" onmouseenter="this.style.transform=\'scale(1.2)\'" onmouseleave="this.style.transform=\'scale(1)\'">★</span>';
        }
        html += '</div>';
        html += '<div class="selected-stars" style="font-size:15px; color:#64748b; margin-bottom:16px;">Chọn số sao để đánh giá</div>';
        html += '<button class="star-submit" id="starSubmit' + slideNumber + '" onclick="StudentApp.submitStars(' + slideNumber + ')" style="background:linear-gradient(135deg,#6366f1,#8b5cf6); color:white; border:none; padding:12px 24px; border-radius:25px; font-size:15px; font-weight:600; cursor:pointer; display:none;">Gửi đánh giá</button>';
        html += '</div>';
      }
      
      html += '</div>';
      return html;
    },

    /**
     * Render essay (tự luận)
     */
    renderEssayOptions(q, slideNumber, mode) {
      let html = '<div class="essay-container" data-slide="' + slideNumber + '" style="height:100%; display:flex; flex-direction:column;">';
      
      if (mode === 'student') {
        // Student: Focus vào việc viết
        html += '<div style="flex:1; display:flex; flex-direction:column;">';
        html += '<textarea id="essayInput' + slideNumber + '" class="essay-input" placeholder="Nhập câu trả lời của bạn..." style="flex:1; width:100%; min-height:200px; padding:16px; border:2px solid #e2e8f0; border-radius:12px; font-size:15px; line-height:1.8; resize:none; outline:none;"></textarea>';
        html += '<div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px;">';
        html += '<span class="essay-counter" style="font-size:13px; color:#94a3b8;">0 ký tự</span>';
        html += '<button class="essay-submit" onclick="StudentApp.submitEssay(' + slideNumber + ')" style="background:linear-gradient(135deg,#6366f1,#8b5cf6); color:white; border:none; padding:12px 24px; border-radius:25px; font-size:15px; font-weight:600; cursor:pointer;">Gửi bài</button>';
        html += '</div></div>';
      } else {
        // Teacher: Focus vào hiển thị + chấm bài
        html += '<div class="essay-teacher-view" style="flex:1; display:flex; flex-direction:column;">';
        html += '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">';
        html += '<span style="font-size:14px; color:#64748b;">📝 Học sinh sẽ viết bài tự luận</span>';
        html += '<button class="essay-view-submissions" onclick="window.openEssaySubmissionsPanel && window.openEssaySubmissionsPanel(' + slideNumber + ')" style="background:#3b82f6; color:white; border:none; padding:8px 16px; border-radius:8px; font-size:13px; font-weight:600; cursor:pointer;">📋 Xem bài nộp</button>';
        html += '</div>';
        html += '<div class="essay-submissions-preview" id="essayPreview' + slideNumber + '" style="flex:1; background:#f8fafc; border-radius:12px; padding:16px; overflow-y:auto; min-height:150px;">';
        html += '<div style="color:#94a3b8; text-align:center;">Chưa có bài nộp</div>';
        html += '</div></div>';
      }
      
      html += '</div>';
      return html;
    },

    /**
     * Render upload (nộp file)
     */
    renderUploadOptions(q, slideNumber, mode) {
      let html = '<div class="upload-container" data-slide="' + slideNumber + '" style="height:100%; display:flex; flex-direction:column;">';
      
      if (mode === 'student') {
        // Student: Focus vào nộp file
        html += '<div class="upload-dropzone" id="uploadDropzone' + slideNumber + '" style="flex:1; min-height:180px; border:3px dashed #cbd5e1; border-radius:16px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; cursor:pointer; transition:all 0.3s; background:#f8fafc;">';
        html += '<div style="font-size:48px;">📁</div>';
        html += '<div style="font-size:15px; color:#475569; font-weight:600;">Kéo thả file hoặc nhấn để chọn</div>';
        html += '<div style="font-size:13px; color:#94a3b8;">Hỗ trợ: ảnh, PDF, Word, Excel...</div>';
        html += '<input type="file" id="uploadInput' + slideNumber + '" style="display:none;" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx">';
        html += '</div>';
        html += '<div class="upload-preview" id="uploadPreview' + slideNumber + '" style="margin-top:12px; display:none;"></div>';
        html += '<div style="display:flex; justify-content:flex-end; margin-top:12px;">';
        html += '<button class="upload-submit" id="uploadSubmitBtn' + slideNumber + '" onclick="StudentApp.submitUpload(' + slideNumber + ')" style="background:linear-gradient(135deg,#6366f1,#8b5cf6); color:white; border:none; padding:12px 24px; border-radius:25px; font-size:15px; font-weight:600; cursor:pointer; display:none;">Nộp bài</button>';
        html += '</div>';
      } else {
        // Teacher: Focus vào xem + chấm bài
        html += '<div class="upload-teacher-view" style="flex:1; display:flex; flex-direction:column;">';
        html += '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">';
        html += '<span style="font-size:14px; color:#64748b;">📁 Học sinh sẽ nộp file</span>';
        html += '<button class="upload-view-submissions" onclick="window.openUploadSubmissionsPanel && window.openUploadSubmissionsPanel(' + slideNumber + ')" style="background:#3b82f6; color:white; border:none; padding:8px 16px; border-radius:8px; font-size:13px; font-weight:600; cursor:pointer;">📋 Xem bài nộp</button>';
        html += '</div>';
        html += '<div class="upload-submissions-list" id="uploadList' + slideNumber + '" style="flex:1; background:#f8fafc; border-radius:12px; padding:16px; overflow-y:auto; min-height:150px;">';
        html += '<div style="color:#94a3b8; text-align:center;">Chưa có bài nộp</div>';
        html += '</div></div>';
      }
      
      html += '</div>';
      return html;
    },

    /**
     * Render Master slide (chứa nhiều slide con)
     */
    renderMasterOptions(q, slideNumber, mode) {
      const self = this;
      const childSlides = q.childSlides || [];
      const gameType = q.gameType || 'race';
      const gameTypeLabels = { 'race': '🏃 Đua tốc độ', 'survival': '💀 Sinh tồn', 'random': '🎲 Ngẫu nhiên' };
      const gameLabel = gameTypeLabels[gameType] || '🎮 Master';
      
      let html = '<div class="master-container" data-slide="' + slideNumber + '" data-gametype="' + gameType + '" style="height:100%; display:flex; flex-direction:column;">';
      
      // Header với game type
      html += '<div class="master-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; padding:12px 16px; background:linear-gradient(135deg,#6366f1,#8b5cf6); border-radius:12px; color:white;">';
      html += '<div style="display:flex; align-items:center; gap:10px;">';
      html += '<span style="font-size:28px;">🎮</span>';
      html += '<div><div style="font-weight:700; font-size:16px;">Master câu hỏi</div>';
      html += '<div style="font-size:13px; opacity:0.9;">' + gameLabel + '</div></div>';
      html += '</div>';
      html += '<div class="master-child-count" style="background:rgba(255,255,255,0.2); padding:6px 14px; border-radius:20px; font-weight:700;">' + childSlides.length + ' câu hỏi</div>';
      html += '</div>';
      
      // Danh sách slide con trong iframe container
      html += '<div class="master-slides-list" style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:10px;">';
      
      if (childSlides.length === 0) {
        html += '<div style="text-align:center; padding:30px; color:#94a3b8;">';
        html += '<div style="font-size:40px; margin-bottom:12px;">📋</div>';
        html += '<div>Chưa có câu hỏi con</div>';
        html += '<div style="font-size:13px; margin-top:8px;">Thêm câu hỏi với parentMasterId để gắn vào Master này</div>';
        html += '</div>';
      } else {
        // Render từng slide con dạng card
        for (let i = 0; i < childSlides.length; i++) {
          const child = childSlides[i];
          const childNum = child.slideNumber || (i + 1);
          const childType = child.type || 'choice';
          const childText = child.text || child.title || ('Câu ' + (i + 1));
          const typeIcons = { 'choice': '🔘', 'multiple': '☑️', 'boolean': '✅', 'fill': '✏️', 'fillkeotha': '🎯', 'sort': '🔢', 'ghepnoi': '🔗' };
          const icon = typeIcons[childType] || '📝';
          
          html += '<div class="master-child-card" data-child-idx="' + i + '" data-child-slide="' + childNum + '" style="display:flex; align-items:center; gap:12px; padding:14px 16px; background:#f1f5f9; border-radius:12px; cursor:pointer; transition:all 0.2s; border:2px solid transparent;">';
          html += '<div class="child-number" style="width:36px; height:36px; background:#3b82f6; color:white; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:14px; flex-shrink:0;">' + (i + 1) + '</div>';
          html += '<div style="flex:1; min-width:0;">';
          html += '<div style="font-weight:600; color:#1e293b; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + self.esc(childText.substring(0, 50)) + '</div>';
          html += '<div style="font-size:12px; color:#64748b; margin-top:2px;">' + icon + ' ' + childType + '</div>';
          html += '</div>';
          html += '<div class="child-status" style="font-size:18px;">⏳</div>';
          html += '</div>';
        }
      }
      
      html += '</div>';
      
      // Footer với nút điều khiển
      html += '<div class="master-footer" style="padding-top:16px; border-top:1px solid #e2e8f0; margin-top:12px;">';
      
      if (mode === 'teacher') {
        html += '<div style="display:flex; gap:10px; flex-wrap:wrap;">';
        html += '<button class="master-start-btn" onclick="window.startMasterGame && window.startMasterGame(' + slideNumber + ')" style="flex:1; padding:12px 20px; background:linear-gradient(135deg,#22c55e,#16a34a); color:white; border:none; border-radius:12px; font-weight:700; cursor:pointer; font-size:15px;">▶ Bắt đầu</button>';
        html += '<button class="master-results-btn" onclick="window.viewMasterResults && window.viewMasterResults(' + slideNumber + ')" style="flex:1; padding:12px 20px; background:linear-gradient(135deg,#3b82f6,#2563eb); color:white; border:none; border-radius:12px; font-weight:700; cursor:pointer; font-size:15px;">📊 Kết quả</button>';
        html += '</div>';
      } else {
        html += '<div class="master-student-status" id="masterStudentStatus' + slideNumber + '" style="text-align:center; padding:16px; color:#64748b;">';
        html += '<div style="font-size:32px; margin-bottom:8px;">⏳</div>';
        html += '<div>Chờ giáo viên bắt đầu trò chơi...</div>';
        html += '</div>';
      }
      
      html += '</div>';
      html += '</div>';
      
      return html;
    },

    /**
     * Render MasterMedia slide (video/audio với câu hỏi theo thời điểm)
     */
    renderMasterMediaOptions(q, slideNumber, mode) {
      const self = this;
      const url = q.url || q.mediaUrl || '';
      const cues = q.cues || [];
      
      let html = '<div class="mastermedia-container" data-slide="' + slideNumber + '" style="height:100%; display:flex; flex-direction:column;">';
      
      // Media player
      html += '<div class="mastermedia-player" style="flex-shrink:0; margin-bottom:16px;">';
      if (url) {
        const isVideo = /\.(mp4|webm|ogg|mov)$/i.test(url) || url.includes('youtube') || url.includes('youtu.be');
        if (isVideo) {
          if (url.includes('youtube') || url.includes('youtu.be')) {
            const ytId = this.extractYoutubeId(url);
            html += '<div style="position:relative; padding-bottom:56.25%; height:0; overflow:hidden; border-radius:12px;">';
            html += '<iframe src="https://www.youtube.com/embed/' + ytId + '?enablejsapi=1" style="position:absolute; top:0; left:0; width:100%; height:100%; border:none; border-radius:12px;" allowfullscreen></iframe>';
            html += '</div>';
          } else {
            html += '<video id="mastermediaVideo' + slideNumber + '" src="' + self.esc(url) + '" controls style="width:100%; border-radius:12px; max-height:300px;"></video>';
          }
        } else {
          html += '<audio id="mastermediaAudio' + slideNumber + '" src="' + self.esc(url) + '" controls style="width:100%;"></audio>';
        }
      } else {
        html += '<div style="padding:30px; text-align:center; background:#f1f5f9; border-radius:12px; color:#64748b;">';
        html += '<div style="font-size:40px; margin-bottom:8px;">🎬</div>';
        html += '<div>Chưa có media</div>';
        html += '</div>';
      }
      html += '</div>';
      
      // Cue points (các câu hỏi theo thời điểm)
      html += '<div class="mastermedia-cues-list" style="flex:1; overflow-y:auto;">';
      html += '<div style="font-weight:700; color:#475569; margin-bottom:12px;">📍 Các câu hỏi theo thời điểm (' + cues.length + ')</div>';
      
      if (cues.length === 0) {
        html += '<div style="text-align:center; padding:20px; color:#94a3b8;">Chưa có câu hỏi cue point</div>';
      } else {
        for (let i = 0; i < cues.length; i++) {
          const cue = cues[i];
          const time = cue.time || 0;
          const text = cue.text || cue.question || ('Câu hỏi ' + (i + 1));
          const mins = Math.floor(time / 60);
          const secs = Math.floor(time % 60);
          const timeStr = mins + ':' + (secs < 10 ? '0' : '') + secs;
          
          html += '<div class="mastermedia-cue-item" data-cue-idx="' + i + '" data-time="' + time + '" style="display:flex; align-items:center; gap:12px; padding:12px; background:#f8fafc; border-radius:10px; margin-bottom:8px; cursor:pointer; border:2px solid transparent; transition:all 0.2s;">';
          html += '<div style="background:#6366f1; color:white; padding:4px 10px; border-radius:6px; font-weight:700; font-size:13px; flex-shrink:0;">' + timeStr + '</div>';
          html += '<div style="flex:1; font-size:14px; color:#334155;">' + self.esc(text.substring(0, 60)) + '</div>';
          html += '</div>';
        }
      }
      html += '</div>';
      
      html += '</div>';
      return html;
    },

    /**
     * Extract YouTube video ID
     */
    extractYoutubeId(url) {
      const match = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
      return match ? match[1] : '';
    },

    /**
     * Render button submit/xem đáp án
     */
    renderButton(slideNumber, mode, qType) {
      const studentBtnStyle = 'background:linear-gradient(135deg,#6366f1,#8b5cf6); color:white; border:none; padding:12px 24px; border-radius:25px; font-size:16px; font-weight:600; cursor:pointer; float:right;';
      const teacherBtnStyle = 'background:linear-gradient(135deg,#10b981,#059669); color:white; border:none; padding:12px 24px; border-radius:25px; font-size:16px; font-weight:600; cursor:pointer; float:right;';
      if (mode === 'student') {
        return '<button class="submit-btn" style="' + studentBtnStyle + '" onclick="window.checkAnswer(' + slideNumber + ')">Gửi</button>';
      }
      return '<button class="submit-btn view-answer-btn" style="' + teacherBtnStyle + '" data-slide="' + slideNumber + '">✓ Kiểm tra đáp án</button>';
    },

    /**
     * Parse options từ nhiều format
     */
    parseOptions(opts) {
      if (!opts) return [];
      if (Array.isArray(opts)) {
        const result = [];
        for (let i = 0; i < opts.length; i++) {
          const o = opts[i];
          result.push(typeof o === 'string' ? o : o);
        }
        return result;
      }
      if (typeof opts === 'string') {
        return opts.split('\n').map(function(s) { return s.trim(); }).filter(function(s) { return s; });
      }
      return [];
    },

    /**
     * Get default title theo type
     */
    getDefaultTitle(type) {
      const titles = {
        'choice': 'Trắc nghiệm: Chọn 1 đáp án đúng nhất',
        'multiple': 'Nhiều đáp án: Chọn tất cả các đáp án đúng',
        'boolean': 'Đúng/Sai',
        'fill': 'Điền vào chỗ trống',
        'fillkeotha': 'Điền vào chỗ trống (kéo thả)',
        'essay': 'Tự luận',
        'upload': 'Nộp bài',
        'sort': 'Sắp xếp',
        'ghepnoi': 'Ghép nối',
        'master': 'Master câu hỏi',
        'mastermedia': 'Video/Audio với câu hỏi'
      };
      return titles[type] || 'Câu hỏi';
    },

    /**
     * Escape HTML
     */
    esc(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },

    triggerAnswerExplosion(targetEl, intensity) {
      if (!targetEl || typeof targetEl.getBoundingClientRect !== 'function') return;

      const rect = targetEl.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const count = intensity === 'strong' ? 70 : intensity === 'soft' ? 26 : 42;
      const durationMs = intensity === 'strong' ? 1400 : intensity === 'soft' ? 800 : 1100;

      const fire = function() {
        if (window.CelebrationFx && typeof window.CelebrationFx.burstAt === 'function') {
          window.CelebrationFx.burstAt(x, y, { count: count, durationMs: durationMs });
          return;
        }
        if (window.CelebrationFx && typeof window.CelebrationFx.play === 'function') {
          window.CelebrationFx.play({ durationMs: durationMs });
        }
      };

      if (window.CelebrationFx) {
        fire();
        return;
      }

      if (typeof window.loadCelebration === 'function') {
        window.loadCelebration().then(fire).catch(function() {});
      }
    },

    /**
     * Bind click handlers cho teacher mode
     */
    bindTeacherHandlers(container, q, slideNumber) {
      const self = this;
      const type = q.type || 'choice';
      
      // Bind click cho các option items (choice, multiple, boolean)
      const optionItems = container.querySelectorAll('.option-item');
      optionItems.forEach(function(item) {
        item.addEventListener('click', function(e) {
          e.preventDefault();
          const idx = parseInt(item.getAttribute('data-idx'));
          const input = item.querySelector('input');
          
          if (type === 'choice' || type === 'boolean') {
            // Single choice: bỏ chọn tất cả, chọn item này
            optionItems.forEach(function(el) {
              el.classList.remove('selected');
              const inp = el.querySelector('input');
              if (inp) inp.checked = false;
            });
            item.classList.add('selected');
            if (input) input.checked = true;
          } else if (type === 'multiple') {
            // Multiple choice: toggle
            item.classList.toggle('selected');
            if (input) input.checked = item.classList.contains('selected');
          }
        });
      });
      
      // Bind Sortable cho sort, sapxepcau
      if (type === 'sort') {
        this.initSortable(container.querySelector('.sortable-list'));
      }
      if (type === 'sapxepcau') {
        this.initSortable(container.querySelector('.sapxepcau-container'));
      }
      
      // Bind Sortable cho ghepnoi/ghephinh (chỉ cột phải)
      if (type === 'ghepnoi' || type === 'ghephinh') {
        this.initSortable(container.querySelector('.ghep-right'));
      }
      
      // Bind drag & drop cho fillkeotha
      if (type === 'fillkeotha') {
        this.initFillKeoTha(container);
      }
      
      // Bind click cho master child cards
      if (type === 'master') {
        this.initMasterChildCards(container, q, slideNumber);
      }
      
      // Bind click cho mastermedia cue items
      if (type === 'mastermedia') {
        this.initMasterMediaCues(container, q, slideNumber);
      }
      
      // Bind click cho nút "Xem đáp án" / "Kiểm tra"
      const viewBtn = container.querySelector('.view-answer-btn');
      if (viewBtn) {
        viewBtn.addEventListener('click', function() {
          self.checkTeacherAnswer(container, q, slideNumber);
        });
      }
    },

    /**
     * Bind click handlers cho student mode
     */
    bindStudentHandlers(container, q, slideNumber) {
      var self = this;
      var type = q.type || 'choice';

      // Click chọn option (choice, multiple, boolean)
      var optionItems = container.querySelectorAll('.option-item');
      optionItems.forEach(function(item) {
        item.addEventListener('click', function(e) {
          e.preventDefault();
          var input = item.querySelector('input');
          var selectedBefore = item.classList.contains('selected');

          if (type === 'choice' || type === 'boolean') {
            optionItems.forEach(function(el) {
              el.classList.remove('selected');
              el.style.background = '#f1f5f9';
              el.style.borderColor = 'transparent';
              var inp = el.querySelector('input');
              if (inp) inp.checked = false;
            });
            item.classList.add('selected');
            item.style.background = '#dbeafe';
            item.style.borderColor = '#3b82f6';
            if (input) input.checked = true;
          } else if (type === 'multiple') {
            var wasSelected = item.classList.contains('selected');
            item.classList.toggle('selected');
            if (wasSelected) {
              item.style.background = '#f1f5f9';
              item.style.borderColor = 'transparent';
            } else {
              item.style.background = '#dbeafe';
              item.style.borderColor = '#3b82f6';
            }
            if (input) input.checked = !wasSelected;
          }

          if ((type === 'choice' || type === 'boolean') && !selectedBefore) {
            self.triggerAnswerExplosion(item, 'strong');
          } else if (type === 'multiple' && !selectedBefore && item.classList.contains('selected')) {
            self.triggerAnswerExplosion(item, 'soft');
          }
        });
      });

      // Sortable
      if (type === 'sort') {
        this.initSortable(container.querySelector('.sortable-list'));
      }
      if (type === 'sapxepcau') {
        this.initSortable(container.querySelector('.sapxepcau-container'));
      }
      if (type === 'ghepnoi' || type === 'ghephinh') {
        this.initSortable(container.querySelector('.ghep-right'));
      }
      if (type === 'fillkeotha') {
        this.initFillKeoTha(container);
      }
    },

    /**
     * Khởi tạo Sortable nếu có thư viện
     */
    initSortable(container) {
      if (!container) return;
      if (typeof Sortable !== 'undefined') {
        new Sortable(container, {
          animation: 150,
          ghostClass: 'sortable-ghost',
          chosenClass: 'sortable-chosen',
          dragClass: 'sortable-drag'
        });
      } else {
        // Fallback: simple drag & drop
        this.initSimpleDragDrop(container);
      }
    },

    /**
     * Simple drag & drop fallback
     */
    initSimpleDragDrop(container) {
      if (!container) return;
      const items = container.children;
      
      Array.from(items).forEach(function(item) {
        item.setAttribute('draggable', 'true');
        
        item.addEventListener('dragstart', function(e) {
          e.dataTransfer.setData('text/plain', Array.from(items).indexOf(item));
          item.style.opacity = '0.5';
        });
        
        item.addEventListener('dragend', function() {
          item.style.opacity = '1';
        });
        
        item.addEventListener('dragover', function(e) {
          e.preventDefault();
          item.style.background = '#e2e8f0';
        });
        
        item.addEventListener('dragleave', function() {
          item.style.background = '';
        });
        
        item.addEventListener('drop', function(e) {
          e.preventDefault();
          item.style.background = '';
          const fromIdx = parseInt(e.dataTransfer.getData('text/plain'));
          const toIdx = Array.from(items).indexOf(item);
          
          if (fromIdx !== toIdx && !isNaN(fromIdx)) {
            const fromItem = items[fromIdx];
            if (fromIdx < toIdx) {
              item.parentNode.insertBefore(fromItem, item.nextSibling);
            } else {
              item.parentNode.insertBefore(fromItem, item);
            }
          }
        });
      });
    },

    /**
     * Init drag & drop cho fillkeotha
     */
    initFillKeoTha(container) {
      const options = container.querySelectorAll('.fill-option');
      const slots = container.querySelectorAll('.fill-slot');
      
      options.forEach(function(opt) {
        opt.setAttribute('draggable', 'true');
        
        opt.addEventListener('dragstart', function(e) {
          e.dataTransfer.setData('text/plain', opt.getAttribute('data-value'));
          opt.style.opacity = '0.5';
        });
        
        opt.addEventListener('dragend', function() {
          opt.style.opacity = '1';
        });
        
        // Click để chọn và điền vào slot trống tiếp theo
        opt.addEventListener('click', function() {
          if (opt.classList.contains('used')) return;
          
          // Tìm slot trống tiếp theo
          for (let i = 0; i < slots.length; i++) {
            if (!slots[i].textContent.trim()) {
              slots[i].textContent = opt.getAttribute('data-value');
              slots[i].style.background = '#dbeafe';
              opt.classList.add('used');
              break;
            }
          }
        });
      });
      
      slots.forEach(function(slot) {
        slot.addEventListener('dragover', function(e) {
          e.preventDefault();
          slot.style.background = '#bfdbfe';
        });
        
        slot.addEventListener('dragleave', function() {
          slot.style.background = slot.textContent ? '#dbeafe' : '#e0f2fe';
        });
        
        slot.addEventListener('drop', function(e) {
          e.preventDefault();
          const value = e.dataTransfer.getData('text/plain');
          slot.textContent = value;
          slot.style.background = '#dbeafe';
          
          // Đánh dấu option đã dùng
          options.forEach(function(opt) {
            if (opt.getAttribute('data-value') === value) {
              opt.classList.add('used');
            }
          });
        });
        
        // Click vào slot để xóa
        slot.addEventListener('click', function() {
          const value = slot.textContent.trim();
          if (value) {
            slot.textContent = '';
            slot.style.background = '#e0f2fe';
            
            // Bỏ đánh dấu option
            options.forEach(function(opt) {
              if (opt.getAttribute('data-value') === value) {
                opt.classList.remove('used');
              }
            });
          }
        });
      });
    },

    /**
     * Init click handlers cho Master child cards
     */
    initMasterChildCards(container, q, slideNumber) {
      const self = this;
      const cards = container.querySelectorAll('.master-child-card');
      const childSlides = q.childSlides || [];
      
      cards.forEach(function(card) {
        card.addEventListener('click', function() {
          const childIdx = parseInt(card.getAttribute('data-child-idx'));
          const childSlideNum = parseInt(card.getAttribute('data-child-slide'));
          
          // Toggle selected state
          const wasSelected = card.classList.contains('selected');
          
          // Clear all selections
          cards.forEach(function(c) {
            c.classList.remove('selected');
            c.style.borderColor = 'transparent';
            c.style.background = '#f1f5f9';
          });
          
          if (!wasSelected) {
            card.classList.add('selected');
            card.style.borderColor = '#3b82f6';
            card.style.background = '#dbeafe';
            
            // Emit event để hiển thị slide con (nếu cần)
            if (window.dispatchEvent) {
              window.dispatchEvent(new CustomEvent('masterChildSelected', {
                detail: { 
                  masterSlide: slideNumber, 
                  childIdx: childIdx, 
                  childSlide: childSlideNum,
                  childData: childSlides[childIdx] || null
                }
              }));
            }
          }
        });
      });
    },

    /**
     * Init click handlers cho MasterMedia cue items
     */
    initMasterMediaCues(container, q, slideNumber) {
      const cueItems = container.querySelectorAll('.mastermedia-cue-item');
      const video = container.querySelector('video');
      const audio = container.querySelector('audio');
      const media = video || audio;
      
      cueItems.forEach(function(item) {
        item.addEventListener('click', function() {
          const time = parseFloat(item.getAttribute('data-time')) || 0;
          
          // Highlight item
          cueItems.forEach(function(c) {
            c.style.borderColor = 'transparent';
            c.style.background = '#f8fafc';
          });
          item.style.borderColor = '#6366f1';
          item.style.background = '#e0e7ff';
          
          // Seek media to cue time
          if (media) {
            media.currentTime = time;
            media.play().catch(function() {});
          }
          
          // Emit event
          if (window.dispatchEvent) {
            window.dispatchEvent(new CustomEvent('masterMediaCueSelected', {
              detail: { slideNumber: slideNumber, cueIdx: parseInt(item.getAttribute('data-cue-idx')), time: time }
            }));
          }
        });
      });
    },

    /**
     * Kiểm tra đáp án và hiển thị hiệu ứng đúng/sai cho teacher
     */
    checkTeacherAnswer(container, q, slideNumber) {
      const type = q.type || 'choice';
      const feedbackEl = container.querySelector('.feedback') || container.querySelector('#fb' + slideNumber);
      
      // Xử lý theo loại câu hỏi
      if (type === 'fill') {
        this.checkFillAnswer(container, q, slideNumber, feedbackEl);
        return;
      }
      if (type === 'fillkeotha') {
        this.checkFillKeoThaAnswer(container, q, slideNumber, feedbackEl);
        return;
      }
      if (type === 'sort') {
        this.checkSortAnswer(container, q, slideNumber, feedbackEl);
        return;
      }
      if (type === 'sapxepcau') {
        this.checkSapXepCauAnswer(container, q, slideNumber, feedbackEl);
        return;
      }
      if (type === 'ghepnoi' || type === 'ghephinh') {
        this.checkGhepNoiAnswer(container, q, slideNumber, feedbackEl, type);
        return;
      }
      if (type === 'master') {
        this.checkMasterAnswer(container, q, slideNumber, feedbackEl);
        return;
      }
      if (type === 'mastermedia') {
        // MasterMedia không có đáp án cố định
        if (feedbackEl) {
          feedbackEl.innerHTML = '<div style="padding:12px; background:#dbeafe; border-radius:8px; color:#1e40af; text-align:center;">🎬 Click vào thời điểm để xem câu hỏi</div>';
        }
        return;
      }
      
      // Choice, multiple, boolean
      const optionItems = container.querySelectorAll('.option-item');
      
      // Clear trạng thái cũ
      optionItems.forEach(function(el) {
        el.classList.remove('correct', 'wrong', 'correct-answer');
        const oldIcon = el.querySelector('.answer-icon');
        if (oldIcon) oldIcon.remove();
      });
      
      // Lấy đáp án đúng
      let correctIndices = [];
      if (type === 'choice') {
        const ans = q.answer;
        if (typeof ans === 'number') {
          correctIndices = [ans];
        } else if (typeof ans === 'string' && !isNaN(parseInt(ans))) {
          correctIndices = [parseInt(ans)];
        } else if (Array.isArray(ans) && ans.length > 0) {
          correctIndices = [parseInt(ans[0])];
        }
      } else if (type === 'multiple') {
        if (Array.isArray(q.answer)) {
          correctIndices = q.answer.map(function(a) { return parseInt(a); }).filter(function(n) { return !isNaN(n); });
        }
      } else if (type === 'boolean') {
        const boolAns = q.answer;
        if (boolAns === true || boolAns === 'true' || boolAns === 1 || boolAns === '1' || String(boolAns).toLowerCase() === 'đúng') {
          correctIndices = [0]; // Đúng = index 0
        } else {
          correctIndices = [1]; // Sai = index 1
        }
      }
      
      // Lấy đáp án đã chọn
      const selectedIndices = [];
      optionItems.forEach(function(el, i) {
        if (el.classList.contains('selected')) {
          selectedIndices.push(i);
        }
      });
      
      // Kiểm tra đúng sai
      let isCorrect = false;
      if (type === 'choice' || type === 'boolean') {
        isCorrect = selectedIndices.length === 1 && correctIndices.includes(selectedIndices[0]);
      } else if (type === 'multiple') {
        const sortedSelected = selectedIndices.slice().sort();
        const sortedCorrect = correctIndices.slice().sort();
        isCorrect = sortedSelected.length === sortedCorrect.length && 
                    sortedSelected.every(function(v, i) { return v === sortedCorrect[i]; });
      }
      
      // Hiển thị hiệu ứng cho từng option
      optionItems.forEach(function(el, i) {
        const isThisCorrect = correctIndices.includes(i);
        const isThisSelected = selectedIndices.includes(i);
        
        // Đánh dấu đáp án đúng
        if (isThisCorrect) {
          el.classList.add('correct');
          const icon = document.createElement('span');
          icon.className = 'answer-icon correct-icon';
          icon.innerHTML = ' ✓';
          icon.style.cssText = 'margin-left:8px; font-weight:bold; font-size:18px; color:#10b981;';
          el.querySelector('.option-text').appendChild(icon);
        }
        
        // Đánh dấu đáp án sai đã chọn
        if (isThisSelected && !isThisCorrect) {
          el.classList.add('wrong');
          const icon = document.createElement('span');
          icon.className = 'answer-icon wrong-icon';
          icon.innerHTML = ' ✗';
          icon.style.cssText = 'margin-left:8px; font-weight:bold; font-size:18px; color:#ef4444;';
          el.querySelector('.option-text').appendChild(icon);
        }
      });
      
      // Hiển thị feedback
      if (feedbackEl) {
        if (selectedIndices.length === 0) {
          // Hiển thị đáp án đúng khi không chọn
          const correctLabels = correctIndices.map(function(idx) {
            const letter = 'ABCDEFGHIJ'.charAt(idx) || String(idx + 1);
            const opt = optionItems[idx];
            const text = opt ? (opt.querySelector('.option-text')?.textContent || '').trim() : '';
            return '<span style="display:inline-block; background:#10b981; color:white; padding:4px 12px; border-radius:16px; margin:2px 4px; font-weight:600;">' + letter + (text ? ': ' + text.substring(0, 30) : '') + '</span>';
          }).join('');
          feedbackEl.innerHTML = '<div style="padding:14px; background:linear-gradient(135deg,#ecfdf5,#d1fae5); border:2px solid #10b981; border-radius:12px; text-align:center;">' +
            '<div style="color:#065f46; font-weight:700; margin-bottom:8px;">📋 Đáp án đúng:</div>' +
            '<div>' + correctLabels + '</div>' +
          '</div>';
        } else if (isCorrect) {
          feedbackEl.innerHTML = '<div style="padding:12px; background:#d1fae5; border-radius:8px; color:#065f46; text-align:center; animation:pulse 0.5s;">🎉 Chính xác!</div>';
        } else {
          // Hiển thị đáp án đúng khi sai
          const correctLabels = correctIndices.map(function(idx) {
            return '<span style="background:#10b981; color:white; padding:2px 8px; border-radius:12px; margin:0 2px; font-weight:600;">' + ('ABCDEFGHIJ'.charAt(idx) || String(idx + 1)) + '</span>';
          }).join('');
          feedbackEl.innerHTML = '<div style="padding:12px; background:#fef2f2; border-radius:8px; color:#991b1b; text-align:center;">❌ Chưa đúng<br><small style="color:#065f46;">Đáp án đúng: ' + correctLabels + '</small></div>';
        }
      }
      
      // Emit socket để học sinh thấy đáp án (nếu có)
      if (window.socket && typeof window.socket.emit === 'function') {
        window.socket.emit('revealAnswer', { slideNumber: slideNumber });
      }
    },

    /**
     * Kiểm tra đáp án điền vào chỗ trống (fill)
     */
    checkFillAnswer(container, q, slideNumber, feedbackEl) {
      const inputs = container.querySelectorAll('.fill-input');
      const correctAnswers = this.parseOptions(q.answer);
      
      const normText = function(s) { return String(s || '').normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' '); };
      
      let allCorrect = true;
      let hasInput = false;
      
      inputs.forEach(function(input, i) {
        const userVal = normText(input.value);
        hasInput = hasInput || userVal.length > 0;
        
        // Tìm đáp án đúng cho ô này - hỗ trợ | cho nhiều đáp án
        const correctRaw = correctAnswers[i] || correctAnswers[0] || '';
        const acceptables = correctRaw.split('|').map(function(a) { return normText(a); });
        const isCorrect = acceptables.includes(userVal);
        
        input.classList.remove('correct', 'wrong');
        if (userVal) {
          if (isCorrect) {
            input.classList.add('correct');
            input.style.borderColor = '#10b981';
            input.style.background = '#d1fae5';
          } else {
            input.classList.add('wrong');
            input.style.borderColor = '#ef4444';
            input.style.background = '#fef2f2';
            allCorrect = false;
          }
        } else {
          allCorrect = false;
        }
      });
      
      // Hiển thị đáp án đúng
      if (feedbackEl) {
        const ansText = correctAnswers.join(' / ');
        if (!hasInput) {
          // Hiển thị đáp án đúng rõ ràng cho fill
          const answerHtml = correctAnswers.map(function(ans, i) {
            return '<span style="display:inline-block; background:#10b981; color:white; padding:6px 14px; border-radius:20px; margin:4px; font-weight:600; font-size:15px;">' + (i + 1) + '. ' + ans + '</span>';
          }).join('');
          feedbackEl.innerHTML = '<div style="padding:16px; background:linear-gradient(135deg,#ecfdf5,#d1fae5); border:2px solid #10b981; border-radius:12px; text-align:center;">' +
            '<div style="color:#065f46; font-weight:700; margin-bottom:10px;">✏️ Đáp án đúng:</div>' +
            '<div>' + answerHtml + '</div>' +
          '</div>';
        } else if (allCorrect) {
          feedbackEl.innerHTML = '<div style="padding:12px; background:#d1fae5; border-radius:8px; color:#065f46; text-align:center;">🎉 Chính xác!</div>';
        } else {
          feedbackEl.innerHTML = '<div style="padding:12px; background:#fef2f2; border-radius:8px; color:#991b1b; text-align:center;">❌ Chưa đúng<br><small>Đáp án: ' + this.esc(ansText) + '</small></div>';
        }
      }
    },

    /**
     * Kiểm tra đáp án điền kéo thả (fillkeotha)
     */
    checkFillKeoThaAnswer(container, q, slideNumber, feedbackEl) {
      const slots = container.querySelectorAll('.fill-slot');
      const correctAnswers = this.parseOptions(q.answer);
      
      const normText = function(s) { return String(s || '').normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' '); };
      
      let allCorrect = true;
      let hasInput = false;
      
      slots.forEach(function(slot, i) {
        const userVal = normText(slot.textContent);
        hasInput = hasInput || userVal.length > 0;
        
        const correctRaw = correctAnswers[i] || '';
        const acceptables = correctRaw.split('|').map(function(a) { return normText(a); });
        const isCorrect = acceptables.includes(userVal);
        
        slot.classList.remove('correct', 'wrong');
        if (userVal) {
          if (isCorrect) {
            slot.classList.add('correct');
            slot.style.borderColor = '#10b981';
            slot.style.background = '#d1fae5';
          } else {
            slot.classList.add('wrong');
            slot.style.borderColor = '#ef4444';
            slot.style.background = '#fef2f2';
            allCorrect = false;
          }
        } else {
          // Hiển thị đáp án đúng trong slot trống
          slot.textContent = correctAnswers[i] || '';
          slot.style.borderColor = '#10b981';
          slot.style.background = '#d1fae5';
          allCorrect = false;
        }
      });
      
      if (feedbackEl) {
        const ansText = correctAnswers.join(' / ');
        if (!hasInput) {
          // Hiển thị đáp án đúng rõ ràng
          const answerHtml = correctAnswers.map(function(ans, i) {
            return '<span style="display:inline-block; background:#10b981; color:white; padding:6px 14px; border-radius:20px; margin:4px; font-weight:600;">' + (i + 1) + '. ' + ans + '</span>';
          }).join('');
          feedbackEl.innerHTML = '<div style="padding:16px; background:linear-gradient(135deg,#ecfdf5,#d1fae5); border:2px solid #10b981; border-radius:12px; text-align:center;">' +
            '<div style="color:#065f46; font-weight:700; margin-bottom:10px;">🎯 Đáp án đúng (đã điền tự động):</div>' +
            '<div>' + answerHtml + '</div>' +
          '</div>';
        } else if (allCorrect) {
          feedbackEl.innerHTML = '<div style="padding:12px; background:#d1fae5; border-radius:8px; color:#065f46; text-align:center;">🎉 Chính xác!</div>';
        } else {
          feedbackEl.innerHTML = '<div style="padding:12px; background:#fef2f2; border-radius:8px; color:#991b1b; text-align:center;">❌ Chưa đúng - Đáp án đúng đã hiển thị</div>';
        }
      }
    },

    /**
     * Kiểm tra đáp án sắp xếp (sort)
     */
    checkSortAnswer(container, q, slideNumber, feedbackEl) {
      const items = container.querySelectorAll('.sortable-item');
      let correctOrder = this.parseOptions(q.answer);
      if (!correctOrder.length) {
        correctOrder = this.parseOptions(q.options);
      }
      
      let allCorrect = true;
      const self = this;
      
      items.forEach(function(item, i) {
        const userVal = item.getAttribute('data-value') || item.textContent.trim();
        const correctVal = correctOrder[i] || '';
        const isCorrect = self.normalizeText(userVal) === self.normalizeText(correctVal);
        
        item.classList.remove('correct', 'wrong');
        if (isCorrect) {
          item.classList.add('correct');
          item.style.borderColor = '#10b981';
          item.style.background = '#d1fae5';
        } else {
          item.classList.add('wrong');
          item.style.borderColor = '#ef4444';
          item.style.background = '#fef2f2';
          allCorrect = false;
        }
      });
      
      if (feedbackEl) {
        if (allCorrect) {
          feedbackEl.innerHTML = '<div style="padding:12px; background:#d1fae5; border-radius:8px; color:#065f46; text-align:center;">🎉 Chính xác!</div>';
        } else {
          // Hiển thị thứ tự đúng rõ ràng
          const orderHtml = correctOrder.map(function(x, i) {
            return '<span style="display:inline-block; background:#10b981; color:white; padding:6px 12px; border-radius:8px; margin:3px; font-weight:600;">' + (i + 1) + '. ' + self.esc(x) + '</span>';
          }).join('<span style="color:#10b981; font-size:18px; margin:0 2px;">→</span>');
          feedbackEl.innerHTML = '<div style="padding:16px; background:linear-gradient(135deg,#ecfdf5,#d1fae5); border:2px solid #10b981; border-radius:12px; text-align:center;">' +
            '<div style="color:#065f46; font-weight:700; margin-bottom:10px;">🔢 Thứ tự đúng:</div>' +
            '<div style="display:flex; flex-wrap:wrap; justify-content:center; align-items:center; gap:4px;">' + orderHtml + '</div>' +
          '</div>';
        }
      }
    },

    /**
     * Kiểm tra đáp án sắp xếp câu (sapxepcau)
     */
    checkSapXepCauAnswer(container, q, slideNumber, feedbackEl) {
      const chips = container.querySelectorAll('.word-chip, .sortable-word');
      let correctSentence = '';
      
      if (typeof q.answer === 'string') {
        correctSentence = q.answer.trim();
      } else if (Array.isArray(q.answer)) {
        correctSentence = q.answer.join(' ').trim();
      }
      
      let correctWords = [];
      if (correctSentence.includes('/')) {
        correctWords = correctSentence.split(/\s*\/\s*/).filter(Boolean);
      } else {
        correctWords = correctSentence.split(/\s+/).filter(Boolean);
      }
      
      let allCorrect = true;
      const self = this;
      
      chips.forEach(function(chip, i) {
        const userVal = chip.getAttribute('data-value') || chip.textContent.trim();
        const correctVal = correctWords[i] || '';
        const isCorrect = self.normalizeText(userVal) === self.normalizeText(correctVal);
        
        chip.classList.remove('correct', 'wrong');
        if (isCorrect) {
          chip.style.borderColor = '#10b981';
          chip.style.background = '#d1fae5';
        } else {
          chip.style.borderColor = '#ef4444';
          chip.style.background = '#fef2f2';
          allCorrect = false;
        }
      });
      
      if (feedbackEl) {
        if (allCorrect) {
          feedbackEl.innerHTML = '<div style="padding:12px; background:#d1fae5; border-radius:8px; color:#065f46; text-align:center;">🎉 Chính xác!</div>';
        } else {
          // Hiển thị câu đúng rõ ràng
          const wordsHtml = correctWords.map(function(w) {
            return '<span style="display:inline-block; background:#10b981; color:white; padding:6px 12px; border-radius:8px; margin:3px; font-weight:600;">' + w + '</span>';
          }).join(' ');
          feedbackEl.innerHTML = '<div style="padding:16px; background:linear-gradient(135deg,#ecfdf5,#d1fae5); border:2px solid #10b981; border-radius:12px; text-align:center;">' +
            '<div style="color:#065f46; font-weight:700; margin-bottom:10px;">📝 Câu đúng:</div>' +
            '<div style="display:flex; flex-wrap:wrap; justify-content:center; gap:4px;">' + wordsHtml + '</div>' +
          '</div>';
        }
      }
    },

    /**
     * Kiểm tra đáp án ghép nối (ghepnoi/ghephinh)
     * Tính năng mới:
     * - Vẽ SVG line kết nối đúng
     * - Hiển thị line persistent sau reveal
     * - Highlight đúng/sai
     */
    checkGhepNoiAnswer(container, q, slideNumber, feedbackEl, type) {
      const pairs = this.parseOptions(q.answer);
      const correctPairs = {}; // left -> right (normalized)
      const self = this;
      
      // Parse các cặp đúng
      for (let i = 0; i < pairs.length; i++) {
        const p = String(pairs[i]);
        const idx = p.indexOf('_');
        if (idx > 0) {
          const left = p.substring(0, idx).trim();
          const right = p.substring(idx + 1).trim();
          correctPairs[this.normalizeText(left)] = this.normalizeText(right);
        }
      }
      
      const leftItems = container.querySelectorAll('.ghep-left-item, .ghep-image-item');
      const rightItems = container.querySelectorAll('.ghep-right-item, .ghep-text-item');
      
      let allCorrect = true;
      
      // Clear styles
      leftItems.forEach(function(el) { el.style.borderColor = ''; el.style.background = ''; });
      rightItems.forEach(function(el) { el.style.borderColor = ''; el.style.background = ''; });
      
      // Kiểm tra từng cặp dựa trên vị trí
      leftItems.forEach(function(leftEl, i) {
        const leftVal = leftEl.getAttribute('data-value') || leftEl.getAttribute('data-expected') || '';
        const rightEl = rightItems[i];
        
        if (rightEl) {
          const rightVal = rightEl.getAttribute('data-value') || rightEl.textContent.trim();
          const expectedRight = correctPairs[self.normalizeText(leftVal)];
          const isCorrect = expectedRight && self.normalizeText(rightVal) === expectedRight;
          
          if (isCorrect) {
            leftEl.style.borderColor = '#10b981';
            leftEl.style.background = '#d1fae5';
            rightEl.style.borderColor = '#10b981';
            rightEl.style.background = '#d1fae5';
          } else {
            leftEl.style.borderColor = '#ef4444';
            leftEl.style.background = '#fef2f2';
            rightEl.style.borderColor = '#ef4444';
            rightEl.style.background = '#fef2f2';
            allCorrect = false;
          }
        }
      });
      
      // Vẽ SVG line kết nối đúng
      if (type === 'ghepnoi') {
        self.drawGhepNoiLines(container, leftItems, rightItems, correctPairs);
      }
      
      if (feedbackEl) {
        if (allCorrect) {
          feedbackEl.innerHTML = '<div style="padding:12px; background:#d1fae5; border-radius:8px; color:#065f46; text-align:center;">🎉 Chính xác!</div>';
        } else {
          // Hiển thị các cặp ghép đúng
          const pairsHtml = pairs.map(function(p) {
            const idx = String(p).indexOf('_');
            if (idx > 0) {
              const left = String(p).substring(0, idx).trim();
              const right = String(p).substring(idx + 1).trim();
              return '<div style="display:flex; align-items:center; justify-content:center; gap:8px; margin:4px;">' +
                '<span style="background:#3b82f6; color:white; padding:6px 12px; border-radius:8px; font-weight:600;">' + self.esc(left) + '</span>' +
                '<span style="color:#10b981; font-size:18px;">↔</span>' +
                '<span style="background:#10b981; color:white; padding:6px 12px; border-radius:8px; font-weight:600;">' + self.esc(right) + '</span>' +
              '</div>';
            }
            return '';
          }).filter(function(x) { return x; }).join('');
          feedbackEl.innerHTML = '<div style="padding:16px; background:linear-gradient(135deg,#ecfdf5,#d1fae5); border:2px solid #10b981; border-radius:12px; text-align:center;">' +
            '<div style="color:#065f46; font-weight:700; margin-bottom:10px;">🔗 Các cặp ghép đúng:</div>' +
            '<div>' + pairsHtml + '</div>' +
          '</div>';
        }
      }
    },

    /**
     * Vẽ các đường line kết nối ghép nối
     * Tính toán từ vị trí (bounding box) của left items và right items
     */
    drawGhepNoiLines(container, leftItems, rightItems, correctPairs) {
      const svg = container.querySelector('.ghepnoi-lines');
      if (!svg) return;

      // Xóa các line cũ
      while (svg.firstChild) svg.removeChild(svg.firstChild);

      // Lấy kích thước container để tính tọa độ relative
      const rect = container.getBoundingClientRect();
      const containerWidth = rect.width;
      const containerHeight = rect.height;

      // Lấy vị trí của cột left và right
      const leftCol = container.querySelector('.ghep-left');
      const rightCol = container.querySelector('.ghep-right');
      if (!leftCol || !rightCol) return;

      const leftColRect = leftCol.getBoundingClientRect();
      const rightColRect = rightCol.getBoundingClientRect();

      // Tính offset tương đối
      const leftColOffsetX = leftColRect.left - rect.left;
      const rightColOffsetX = rightColRect.left - rect.left;

      // Vẽ line cho mỗi cặp đúng
      leftItems.forEach(function(leftEl, i) {
        const leftVal = leftEl.getAttribute('data-value') || leftEl.getAttribute('data-expected') || '';
        const rightEl = rightItems[i];
        
        if (!rightEl) return;

        const rightVal = rightEl.getAttribute('data-value') || '';
        const expectedRight = correctPairs[this.normalizeText(leftVal)];
        const isCorrect = expectedRight && this.normalizeText(rightVal) === expectedRight;

        if (!isCorrect) return; // Chỉ vẽ line cho cặp đúng

        // Tính tọa độ điểm giữa của left item
        const leftRect = leftEl.getBoundingClientRect();
        const leftY = leftRect.top - rect.top + leftRect.height / 2;
        const leftX = leftColOffsetX + leftColRect.width;

        // Tính tọa độ điểm giữa của right item
        const rightRect = rightEl.getBoundingClientRect();
        const rightY = rightRect.top - rect.top + rightRect.height / 2;
        const rightX = rightColOffsetX;

        // Vẽ curved line (quadratic bezier)
        const midX = (leftX + rightX) / 2;
        const pathD = 'M ' + leftX + ' ' + leftY + ' Q ' + midX + ' ' + (leftY + rightY) / 2 + ' ' + rightX + ' ' + rightY;
        
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        line.setAttribute('d', pathD);
        line.setAttribute('stroke', '#10b981');
        line.setAttribute('stroke-width', '2.5');
        line.setAttribute('fill', 'none');
        line.setAttribute('stroke-linecap', 'round');
        line.setAttribute('opacity', '0.8');
        svg.appendChild(line);
      }, this);

      // Hiển thị SVG
      svg.style.display = 'block';
    },

    /**
     * Kiểm tra đáp án Master slide (hiển thị tổng quan các câu con)
     */
    checkMasterAnswer(container, q, slideNumber, feedbackEl) {
      const self = this;
      const childSlides = q.childSlides || [];
      const cards = container.querySelectorAll('.master-child-card');
      
      if (childSlides.length === 0) {
        if (feedbackEl) {
          feedbackEl.innerHTML = '<div style="padding:12px; background:#fef3c7; border-radius:8px; color:#92400e; text-align:center;">⚠️ Chưa có câu hỏi con</div>';
        }
        return;
      }
      
      // Hiển thị đáp án của tất cả câu hỏi con
      let answersHtml = '';
      childSlides.forEach(function(child, i) {
        const childType = child.type || 'choice';
        const childText = (child.text || child.title || ('Câu ' + (i + 1))).substring(0, 40);
        const typeIcons = { 'choice': '🔘', 'multiple': '☑️', 'boolean': '✅', 'fill': '✏️', 'fillkeotha': '🎯', 'sort': '🔢', 'ghepnoi': '🔗' };
        const icon = typeIcons[childType] || '📝';
        
        // Lấy đáp án
        let answerDisplay = '';
        if (childType === 'choice' || childType === 'multiple') {
          const opts = self.parseOptions(child.options);
          const ans = child.answer;
          if (Array.isArray(ans)) {
            answerDisplay = ans.map(function(a) {
              const idx = parseInt(a);
              return '<span style="background:#10b981; color:white; padding:2px 8px; border-radius:10px; margin:0 2px; font-weight:600;">' + ('ABCDEFGHIJ'.charAt(idx) || opts[idx] || a) + '</span>';
            }).join('');
          } else if (typeof ans === 'number' || !isNaN(parseInt(ans))) {
            const idx = parseInt(ans);
            answerDisplay = '<span style="background:#10b981; color:white; padding:2px 8px; border-radius:10px; font-weight:600;">' + ('ABCDEFGHIJ'.charAt(idx) || opts[idx] || ans) + '</span>';
          }
        } else if (childType === 'boolean') {
          const bAns = child.answer;
          if (bAns === true || bAns === 'true' || bAns === 1 || bAns === '1') {
            answerDisplay = '<span style="background:#10b981; color:white; padding:2px 8px; border-radius:10px; font-weight:600;">✓ Đúng</span>';
          } else {
            answerDisplay = '<span style="background:#ef4444; color:white; padding:2px 8px; border-radius:10px; font-weight:600;">✗ Sai</span>';
          }
        } else if (childType === 'fill' || childType === 'fillkeotha') {
          const fillAns = self.parseOptions(child.answer);
          answerDisplay = fillAns.map(function(a) {
            return '<span style="background:#10b981; color:white; padding:2px 8px; border-radius:10px; margin:0 2px; font-weight:600;">' + self.esc(a) + '</span>';
          }).join(' ');
        } else if (childType === 'sort' || childType === 'sapxepcau') {
          const sortAns = self.parseOptions(child.answer);
          answerDisplay = sortAns.map(function(a, idx) {
            return '<span style="background:#3b82f6; color:white; padding:2px 6px; border-radius:6px; margin:0 1px; font-size:12px;">' + (idx + 1) + '. ' + self.esc(a).substring(0, 15) + '</span>';
          }).join(' → ');
        } else {
          answerDisplay = '<span style="color:#64748b; font-style:italic;">Xem chi tiết</span>';
        }
        
        // Update card status
        if (cards[i]) {
          const statusEl = cards[i].querySelector('.child-status');
          if (statusEl) statusEl.innerHTML = '✅';
          cards[i].style.borderColor = '#10b981';
          cards[i].style.background = '#ecfdf5';
        }
        
        answersHtml += '<div style="display:flex; align-items:center; gap:10px; padding:10px 12px; background:#f8fafc; border-radius:8px; margin-bottom:6px;">';
        answersHtml += '<div style="width:28px; height:28px; background:#6366f1; color:white; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:13px; flex-shrink:0;">' + (i + 1) + '</div>';
        answersHtml += '<div style="flex:1; min-width:0;">';
        answersHtml += '<div style="font-size:13px; color:#475569; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + icon + ' ' + self.esc(childText) + '</div>';
        answersHtml += '<div style="margin-top:4px;">' + answerDisplay + '</div>';
        answersHtml += '</div></div>';
      });
      
      if (feedbackEl) {
        feedbackEl.innerHTML = '<div style="padding:16px; background:linear-gradient(135deg,#ecfdf5,#d1fae5); border:2px solid #10b981; border-radius:12px;">' +
          '<div style="color:#065f46; font-weight:700; margin-bottom:12px; text-align:center;">🎮 Đáp án các câu hỏi trong Master:</div>' +
          '<div style="max-height:200px; overflow-y:auto;">' + answersHtml + '</div>' +
        '</div>';
      }
    },

    /**
     * Chuẩn hóa text để so sánh
     */
    normalizeText(s) {
      return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
    },

    /**
     * Scale canvas to fit container - căn giữa
     */
    scaleCanvas(container) {
      if (!container) return;
      
      const stages = container.querySelectorAll('.simple-canvas-stage');
      for (let i = 0; i < stages.length; i++) {
        const stage = stages[i];
        const w = parseInt(stage.dataset.w) || 960;
        const h = parseInt(stage.dataset.h) || 280;
        let parent = stage.parentElement;
        if (!parent) continue;
        
        // Lấy size từ parent hoặc fallback
        let parentW = parent.offsetWidth || 0;
        let parentH = parent.offsetHeight || 0;
        
        // Fallback nếu parent chưa có size
        if (parentW <= 50 || parentH <= 50) {
          const slideContent = stage.closest('.slide-content') || stage.closest('.slide');
          if (slideContent) {
            parentW = slideContent.clientWidth - 32;
            parentH = (slideContent.clientHeight * 0.8) - 100;
          }
        }
        if (parentW <= 50) parentW = Math.min(window.innerWidth * 0.55, 800);
        if (parentH <= 50) parentH = Math.min(window.innerHeight * 0.6, 500);
        
        const scaleW = parentW / w;
        const scaleH = parentH / h;
        const scale = Math.min(scaleW, scaleH, 1);
        
        if (scale > 0.1) {
          stage.style.transform = 'scale(' + scale + ')';
          stage.style.transformOrigin = 'center center';
          
          // Set size cho wrapper
          const scaledW = w * scale;
          const scaledH = h * scale;
          parent.style.width = scaledW + 'px';
          parent.style.height = scaledH + 'px';
        }
      }
    }
  };

  // CSS styles - Đảm bảo layout 60-40 và full width
  const styles = `
    /* Layout 2 cột cho SimpleSlideRender */
    .slide-present-wrapper .slide-content {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      padding: 0;
    }
    .slide-present-wrapper .question-layout-2col {
      display: flex;
      flex-direction: row;
      flex: 1;
      gap: 0;
      width: 100%;
      height: 100%;
      min-height: 0;
    }
    .slide-present-wrapper .question-content-col {
      flex: 6;
      min-width: 0;
      height: 100%;
      padding: 16px;
      background: #f8fafc;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      overflow: hidden;
    }
    .slide-present-wrapper .question-options-col {
      flex: 4;
      min-width: 0;
      padding: 16px;
      display: flex;
      flex-direction: column;
      background: #fff;
    }
    /* Canvas wrapper */
    .simple-canvas-wrapper { display: flex; justify-content: center; align-items: center; }
    .simple-canvas-stage { transform-origin: center center; position: relative; background: #fff; }
    .question-text-simple { font-size: 20px; font-weight: 600; color: #1e293b; padding: 20px; }
    .ssr-el { position: absolute; }
    /* Title */
    .slide-present-wrapper .question-title {
      background: linear-gradient(135deg, #475569, #64748b);
      color: white;
      padding: 16px 24px;
      font-size: clamp(18px, 2.5vw, 24px);
      font-style: italic;
      font-weight: 600;
      flex-shrink: 0;
    }
    /* Options */
    .slide-present-wrapper .options-scroll {
      flex: 1;
      overflow-y: auto;
    }
    .slide-present-wrapper .options-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .slide-present-wrapper .option-item {
      position: relative;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 16px;
      background: #f1f5f9;
      border-radius: 12px;
      cursor: pointer;
      transition: all 0.2s;
    }
    .slide-present-wrapper .option-item:hover {
      background: #e2e8f0;
    }
    .slide-present-wrapper .option-letter {
      width: 36px;
      height: 36px;
      background: #3b82f6;
      color: white;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 16px;
      flex-shrink: 0;
    }
    .slide-present-wrapper .option-text {
      flex: 1;
      font-size: 16px;
      color: #1e293b;
    }
    /* Footer */
    .slide-present-wrapper .question-footer {
      padding: 16px 0 0;
      border-top: 1px solid #e2e8f0;
      margin-top: auto;
    }
    .slide-present-wrapper .submit-btn,
    .slide-present-wrapper .view-answer-btn {
      background: linear-gradient(135deg, #6366f1, #8b5cf6);
      color: white;
      border: none;
      padding: 12px 24px;
      border-radius: 25px;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      float: right;
    }
    /* Option states - selected, correct, wrong */
    .option-item.selected {
      background: #dbeafe !important;
      border: 2px solid #3b82f6;
    }
    .option-item.selected .option-letter {
      background: #2563eb;
    }
    .option-item.correct {
      background: #d1fae5 !important;
      border: 2px solid #10b981;
      box-shadow: 0 8px 24px rgba(16, 185, 129, 0.18);
    }
    .option-item.correct::after {
      content: '✓';
      position: absolute;
      top: 10px;
      right: 12px;
      width: 28px;
      height: 28px;
      border-radius: 999px;
      background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      font-weight: 900;
      box-shadow: 0 8px 18px rgba(22, 163, 74, 0.28);
    }
    .option-item.correct .option-letter {
      background: linear-gradient(135deg, #22c55e, #16a34a);
    }
    .option-item.wrong {
      background: linear-gradient(135deg, #fee2e2, #fecaca) !important;
      border: 2px solid #ef4444;
      box-shadow: 0 8px 24px rgba(239, 68, 68, 0.18);
    }
    .option-item.wrong .option-letter {
      background: linear-gradient(135deg, #ef4444, #dc2626);
    }
    /* Animation for feedback */
    @keyframes pulse {
      0% { transform: scale(1); }
      50% { transform: scale(1.02); }
      100% { transform: scale(1); }
    }
    .feedback > div {
      animation: pulse 0.3s ease-out;
    }
    /* Sortable items */
    .sortable-item {
      transition: all 0.2s;
      border: 2px solid transparent;
    }
    .sortable-item:hover {
      background: #e2e8f0 !important;
    }
    .sortable-item.correct {
      border-color: #10b981 !important;
      background: #d1fae5 !important;
    }
    .sortable-item.wrong {
      border-color: #ef4444 !important;
      background: #fef2f2 !important;
    }
    /* Fill inputs */
    .fill-input.correct {
      border-color: #10b981 !important;
      background: #d1fae5 !important;
    }
    .fill-input.wrong {
      border-color: #ef4444 !important;
      background: #fef2f2 !important;
    }
    /* Fill slots */
    .fill-slot.correct {
      border-color: #10b981 !important;
      background: #d1fae5 !important;
      border-style: solid !important;
    }
    .fill-slot.wrong {
      border-color: #ef4444 !important;
      background: #fef2f2 !important;
    }
    /* Word chips for sapxepcau */
    .word-chip {
      transition: all 0.2s;
    }
    .word-chip:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    }
    /* Ghep noi items */
    .ghep-item {
      transition: all 0.2s;
    }
    .ghep-item:hover {
      transform: translateX(4px);
    }
    /* Fill options */
    .fill-option {
      transition: all 0.2s;
    }
    .fill-option:hover {
      background: #dbeafe !important;
      border-color: #2563eb !important;
    }
    .fill-option.used {
      opacity: 0.5;
      pointer-events: none;
    }
    /* Sortable states */
    .sortable-ghost {
      opacity: 0.4;
      background: #dbeafe !important;
    }
    .sortable-chosen {
      background: #e0f2fe !important;
      box-shadow: 0 8px 20px rgba(0,0,0,0.15);
    }
    .sortable-drag {
      background: #fff !important;
      box-shadow: 0 12px 28px rgba(0,0,0,0.2);
    }
  `;

  // Inject styles
  if (!document.getElementById('simple-slide-render-styles')) {
    const styleEl = document.createElement('style');
    styleEl.id = 'simple-slide-render-styles';
    styleEl.textContent = styles;
    document.head.appendChild(styleEl);
  }

  // Export
  window.SimpleSlideRender = SimpleSlideRender;

  console.log('[SimpleSlideRender] Module loaded v' + SimpleSlideRender.version);
})();
