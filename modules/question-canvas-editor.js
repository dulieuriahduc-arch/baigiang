/**
 * QuestionCanvasEditor - Rich Content Editor like Word/PowerPoint
 * - Rich text với contenteditable (như Word)
 * - Chèn ảnh/video có thể resize (như PowerPoint)
 * - Công thức toán học
 * - Nền trắng/trong suốt
 */
(function() {
  'use strict';

  // Kích thước canvas cố định theo trang slide
  const CANVAS_WIDTH = 960;
  const CANVAS_HEIGHT = 540;

  const QuestionCanvasEditor = {
    currentDesign: null,
    currentSlideIdx: -1,
    selectedElId: null,
    _resizeObserver: null,
    _windowResizeHandler: null,
    _resizeRafId: null,
    _lastRenderBox: null,

    /**
     * Khởi tạo canvas editor
     */
    init(containerEl, slideIdx) {
      if (!containerEl) return;
      
      this.currentSlideIdx = slideIdx;
      const slide = window.slides?.[slideIdx];
      
      // Parse hoặc tạo design mới
      this.currentDesign = this.parseDesign(slide);
      
      // Render canvas
      this.renderCanvas(containerEl);

      // Auto-fit lại khi khung chứa thay đổi kích thước
      this.bindAutoFitResize(containerEl);
      
      // Bind toolbar events
      this.bindToolbar();
      
      // Bind format toolbar (chỉ 1 lần)
      this.bindFormatToolbar(containerEl);
    },

    bindAutoFitResize(containerEl) {
      if (!containerEl) return;

      if (this._resizeObserver) {
        try { this._resizeObserver.disconnect(); } catch (_) {}
        this._resizeObserver = null;
      }

      if (this._windowResizeHandler) {
        window.removeEventListener('resize', this._windowResizeHandler);
        this._windowResizeHandler = null;
      }

      const self = this;
      const requestRefit = function() {
        if (self._resizeRafId) cancelAnimationFrame(self._resizeRafId);
        self._resizeRafId = requestAnimationFrame(() => {
          self._resizeRafId = null;
          if (!containerEl.isConnected) return;
          const w = Math.round(containerEl.clientWidth || containerEl.offsetWidth || 0);
          const h = Math.round(containerEl.clientHeight || containerEl.offsetHeight || 0);
          const last = self._lastRenderBox || { w: 0, h: 0 };
          if (Math.abs(w - last.w) < 2 && Math.abs(h - last.h) < 2) return;
          self.renderCanvas(containerEl);
        });
      };

      if (typeof ResizeObserver === 'function') {
        this._resizeObserver = new ResizeObserver(requestRefit);
        this._resizeObserver.observe(containerEl);
      }

      this._windowResizeHandler = requestRefit;
      window.addEventListener('resize', this._windowResizeHandler);
    },

    /**
     * Parse design từ slide
     */
    parseDesign(slide) {
      if (slide?.questionDesign && typeof slide.questionDesign === 'object') {
        const design = JSON.parse(JSON.stringify(slide.questionDesign));
        design.stage = { width: CANVAS_WIDTH, height: CANVAS_HEIGHT };
        design.background = design.background || {};
        if (!design.background.color || String(design.background.color).toLowerCase() === 'transparent') {
          design.background.color = '#ffffff';
        }
        design.layout = design.layout || 'text-only';
        design.elements = Array.isArray(design.elements) ? design.elements : [];
        return design;
      }
      
      // Tạo design mới với text cũ nếu có
      const design = {
        stage: { width: CANVAS_WIDTH, height: CANVAS_HEIGHT },
        background: { color: '#ffffff' },
        layout: 'text-only', // Layout mặc định
        elements: []
      };
      
      // Convert text cũ thành element hoặc tạo textbox mặc định
      const oldText = String(slide?.text || '').trim();
      design.elements.push({
        id: 'txt_main',
        type: 'text',
        x: 20, y: 20,
        w: CANVAS_WIDTH - 40, h: 80,
        z: 1,
        html: oldText || 'Nhập nội dung câu hỏi...',
        style: { fontSize: 24, color: '#1e293b', align: 'left' }
      });
      
      // Convert URL cũ thành image element
      const oldUrl = String(slide?.url || '').trim();
      if (oldUrl && /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(oldUrl)) {
        design.elements.push({
          id: 'img_legacy',
          type: 'image',
          x: 20, y: 120,
          w: 200, h: 140,
          z: 2,
          url: oldUrl
        });
      }
      
      return design;
    },

    /**
     * Render canvas vào container
     */
    renderCanvas(containerEl) {
      const d = this.currentDesign;
      const stageW = CANVAS_WIDTH;
      const stageH = CANVAS_HEIGHT;
      const bg = '#ffffff';
      d.stage = { width: CANVAS_WIDTH, height: CANVAS_HEIGHT };
      d.background = d.background || {};
      d.background.color = '#ffffff';
      
      // Tính scale để luôn hiển thị đầy đủ toàn bộ slide, phóng lớn theo vùng chứa,
      // và chừa viền nhỏ để người dùng thấy rõ mép canvas.
      const containerW = containerEl.clientWidth || containerEl.offsetWidth || 600;
      const containerH = containerEl.clientHeight || containerEl.offsetHeight || 420;
      const fitMargin = 10;
      const innerW = Math.max(1, containerW - fitMargin * 2);
      const innerH = Math.max(1, containerH - fitMargin * 2);
      const scale = Math.max(0.1, Math.min(innerW / stageW, innerH / stageH));
      this._lastRenderBox = {
        w: Math.round(containerW),
        h: Math.round(containerH)
      };
      
      // Render elements
      const els = (d.elements || []).slice().sort((a, b) => (a.z || 0) - (b.z || 0));
      
      let elsHtml = '';
      els.forEach(el => {
        elsHtml += this.renderElement(el);
      });
      
      containerEl.innerHTML = `
        <div class="qce-stage" style="width:${stageW}px; height:${stageH}px; background:${bg}; transform:scale(${scale}); transform-origin:center center;">
          ${elsHtml}
          <div class="qce-empty-hint" style="display:${els.length ? 'none' : 'flex'}">
            Click các nút phía trên để thêm nội dung
          </div>
        </div>
      `;
      
      // Bind element events
      this.bindElementEvents(containerEl);
    },

    /**
     * Bind height resize bar events - kéo lề dưới để thay đổi chiều cao
     */
    bindHeightResizeBar(containerEl) {
      const bar = containerEl.querySelector('.qce-height-resize-bar');
      if (!bar) return;
      
      const self = this;
      let startY = 0;
      let startH = 0;
      
      bar.addEventListener('mousedown', function(e) {
        e.preventDefault();
        startY = e.clientY;
        startH = self.currentDesign.stage?.height || CANVAS_HEIGHT;
        
        document.body.style.cursor = 'ns-resize';
        
        function onMove(ev) {
          const deltaY = ev.clientY - startY;
          let newH = Math.round(startH + deltaY);
          newH = Math.max(100, Math.min(800, newH));
          
          // Update stage height
          const stage = containerEl.querySelector('.qce-stage');
          const valueSpan = bar.querySelector('.qce-height-value');
          if (stage) stage.style.height = newH + 'px';
          if (valueSpan) valueSpan.textContent = newH + 'px';
          
          // Update container
          const stageW = self.currentDesign.stage?.width || CANVAS_WIDTH;
          const containerW = containerEl.offsetWidth || 600;
          const scale = Math.min(1, containerW / stageW);
          containerEl.style.height = (newH * scale + 24) + 'px';
        }
        
        function onUp(ev) {
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
          document.body.style.cursor = '';
          
          const deltaY = ev.clientY - startY;
          let newH = Math.round(startH + deltaY);
          newH = Math.max(100, Math.min(800, newH));
          
          // Save height
          self.currentDesign.stage = self.currentDesign.stage || { width: CANVAS_WIDTH };
          self.currentDesign.stage.height = newH;
          self.saveDesign();
        }
        
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
      });
    },

    /**
     * Render một element
     */
    renderElement(el) {
      const selected = el.id === this.selectedElId ? 'selected' : '';
      const baseStyle = `
        position: absolute;
        left: ${el.x || 0}px;
        top: ${el.y || 0}px;
        width: ${el.w || 100}px;
        height: ${el.h || 50}px;
        cursor: move;
      `;
      
      // Resize handles cho tất cả element (text, image, video)
      const resizeHandles = `
        <div class="qce-resize-handle qce-resize-se" data-dir="se"></div>
        <div class="qce-resize-handle qce-resize-sw" data-dir="sw"></div>
        <div class="qce-resize-handle qce-resize-ne" data-dir="ne"></div>
        <div class="qce-resize-handle qce-resize-nw" data-dir="nw"></div>
        <button type="button" class="qce-delete-btn" data-id="${el.id}">✕</button>
      `;
      
      // Icon element - chỉ icon, không nền
      if (el.type === 'icon') {
        const scale = el.scale || 1;
        return `
          <div class="qce-el qce-icon ${selected}" data-id="${el.id}" style="
            position:absolute;
            left:${el.x || 0}px;
            top:${el.y || 0}px;
            cursor:move;
            display:inline-flex; align-items:center; justify-content:center;
            background:transparent;
            border:${selected ? '1px dashed #4f87f7' : 'none'};
            padding:2px;
          ">
            <span class="qce-icon-content" style="pointer-events:none; font-size:${(el.fontSize || 48) * scale}px;">${el.icon || '⭐'}</span>
            ${selected ? `
              <div class="qce-scale-controls">
                <button type="button" class="qce-scale-btn" data-action="scale-down" title="Thu nhỏ">−</button>
                <button type="button" class="qce-scale-btn" data-action="scale-up" title="Phóng to">+</button>
              </div>
            ` : ''}
            <button type="button" class="qce-delete-btn" data-id="${el.id}">✕</button>
          </div>
        `;
      }
      
      // Math element - render KaTeX, có thể scale
      if (el.type === 'math') {
        const scale = el.scale || 1;
        let mathHtml = '';
        try {
          if (window.katex && el.latex) {
            mathHtml = window.katex.renderToString(el.latex, { throwOnError: false, displayMode: true });
          } else {
            mathHtml = el.latex || '$$';
          }
        } catch (e) {
          mathHtml = el.latex || '$$';
        }
        return `
          <div class="qce-el qce-math ${selected}" data-id="${el.id}" style="
            position:absolute;
            left:${el.x || 0}px;
            top:${el.y || 0}px;
            cursor:move;
            display:inline-flex; align-items:center; justify-content:center;
            background:transparent;
            border:${selected ? '1px dashed #4f87f7' : 'none'};
            padding:2px;
            transform:scale(${scale});
            transform-origin:top left;
            overflow:visible;
          ">
            <div class="qce-math-content" style="pointer-events:none;">${mathHtml}</div>
            ${selected ? `
              <div class="qce-scale-controls">
                <button type="button" class="qce-scale-btn" data-action="scale-down" title="Thu nhỏ">−</button>
                <button type="button" class="qce-scale-btn" data-action="scale-up" title="Phóng to">+</button>
              </div>
            ` : ''}
            <button type="button" class="qce-delete-btn" data-id="${el.id}">✕</button>
          </div>
        `;
      }
      
      // Geometry element - hình vẽ, có scale và caption
      if (el.type === 'geometry') {
        const scale = el.scale || 1;
        const showCaption = el.showCaption !== false;
        const imgW = (el.w || 100) * scale;
        return `
          <div class="qce-el qce-geometry ${selected}" data-id="${el.id}" style="
            position:absolute;
            left:${el.x || 0}px;
            top:${el.y || 0}px;
            cursor:move;
          ">
            <img src="${el.url}" style="display:block; width:${imgW}px; height:auto; pointer-events:none;" draggable="false">
            ${el.caption && showCaption ? `<div class="qce-caption">${el.caption}</div>` : ''}
            <div class="qce-resize-handle qce-resize-se" data-dir="se"></div>
            <div class="qce-resize-handle qce-resize-sw" data-dir="sw"></div>
            <div class="qce-resize-handle qce-resize-ne" data-dir="ne"></div>
            <div class="qce-resize-handle qce-resize-nw" data-dir="nw"></div>
            ${selected ? `
              <div class="qce-scale-controls">
                <button type="button" class="qce-scale-btn" data-action="scale-down" title="Thu nhỏ">−</button>
                <button type="button" class="qce-scale-btn" data-action="scale-up" title="Phóng to">+</button>
                <button type="button" class="qce-scale-btn" data-action="toggle-caption" title="Chú thích">💬</button>
              </div>
            ` : ''}
            <button type="button" class="qce-delete-btn" data-id="${el.id}">✕</button>
          </div>
        `;
      }
      
      // Text element
      if (el.type === 'text') {
        const st = el.style || {};
        const isOption = st._qRole === 'option';
        const isPrompt = st._qRole === 'prompt';
        const borderW = st.strokeWidth || 2;
        const borderColor = selected ? '#4f87f7' : (st.stroke || '#cbd5e1');
        const useVCenter = st.vAlign === 'center' || isOption || isPrompt;
        const contentStyle = useVCenter
          ? 'outline:none;min-height:24px;display:flex;flex-direction:column;justify-content:center;height:100%;'
          : 'outline:none;min-height:24px;';
        const hoverCls = isOption ? ' qce-option-hover' : '';
        return `
          <div class="qce-el qce-text${hoverCls} ${selected}" data-id="${el.id}" style="${baseStyle}
            font-size:${st.fontSize || 20}px;
            color:${st.color || '#1e293b'};
            text-align:${st.align || 'left'};
            font-weight:${st.bold ? 700 : 400};
            padding:8px 10px;
            border:${borderW}px solid ${borderColor};
            border-radius:4px;
            background:${st.bg || '#fff'};
            box-sizing:border-box;
            overflow:hidden;
          ">
            <div class="qce-text-content" contenteditable="true" style="${contentStyle}">${el.html || ''}</div>
            ${resizeHandles}
          </div>
        `;
      }
      
      // Image element - có scale và caption  
      if (el.type === 'image') {
        const isPlaceholder = el.placeholder || !el.url;
        const scale = el.scale || 1;
        const showCaption = el.showCaption !== false;
        if (isPlaceholder) {
          return `
            <div class="qce-el qce-image ${selected}" data-id="${el.id}" style="${baseStyle}" data-placeholder="true">
              <div class="qce-placeholder" style="width:100%; height:100%; display:flex; align-items:center; justify-content:center; background:#f1f5f9; border:2px dashed #cbd5e1; border-radius:6px; color:#64748b; font-size:13px;">🖼️ Click Ảnh để thêm</div>
              ${resizeHandles}
            </div>
          `;
        }
        return `
          <div class="qce-el qce-image ${selected}" data-id="${el.id}" style="
            position:absolute;
            left:${el.x || 0}px;
            top:${el.y || 0}px;
            cursor:move;
            display:inline-block;
            border:${selected ? '1px dashed #4f87f7' : 'none'};
            padding:2px;
            overflow:visible;
          " data-placeholder="false">
            <img src="${el.url}" style="display:block; width:${Math.min((el.w || 200) * scale, 400)}px; height:auto; pointer-events:none;" draggable="false" onerror="this.style.display='none'">
            ${el.caption && showCaption ? `<div class="qce-caption">${el.caption}</div>` : ''}
            ${selected ? `
              <div class="qce-scale-controls">
                <button type="button" class="qce-scale-btn" data-action="scale-down" title="Thu nhỏ">−</button>
                <button type="button" class="qce-scale-btn" data-action="scale-up" title="Phóng to">+</button>
                <button type="button" class="qce-scale-btn" data-action="toggle-caption" title="Chú thích">💬</button>
              </div>
            ` : ''}
            <button type="button" class="qce-delete-btn" data-id="${el.id}">✕</button>
          </div>
        `;
      }
      
      if (el.type === 'video') {
        const videoHtml = el.embedHtml ? el.embedHtml :
          (el.url ? `<video src="${el.url}" style="width:100%; height:100%; object-fit:contain;" controls></video>` : '');
        return `
          <div class="qce-el qce-video ${selected}" data-id="${el.id}" style="${baseStyle}">
            <div class="qce-video-content" style="width:100%; height:100%; pointer-events:none;">${videoHtml}</div>
            ${resizeHandles}
          </div>
        `;
      }
      
      if (el.type === 'shape') {
        const st = el.style || {};
        return `
          <div class="qce-el qce-shape ${selected}" data-id="${el.id}" style="${baseStyle}
            background:${st.fill || '#3b82f6'};
            border:${st.strokeWidth || 2}px solid ${st.stroke || '#1e40af'};
            border-radius:${el.shapeType === 'circle' ? '50%' : '4px'};
          ">
            <button type="button" class="qce-delete-btn" data-id="${el.id}">✕</button>
          </div>
        `;
      }
      
      return '';
    },

    /**
     * Bind element events (click, drag, resize)
     */
    bindElementEvents(containerEl) {
      const stage = containerEl.querySelector('.qce-stage');
      if (!stage) return;
      
      const self = this;
      
      // Click to select
      stage.querySelectorAll('.qce-el').forEach(elDiv => {
        elDiv.addEventListener('mousedown', function(e) {
          // Nếu click vào resize handle
          if (e.target.classList.contains('qce-resize-handle')) {
            e.stopPropagation();
            const id = this.dataset.id;
            const dir = e.target.dataset.dir;
            self.selectElement(id, containerEl);
            self.startResize(e, id, dir, containerEl);
            return;
          }
          
          // Nếu click vào delete button
          if (e.target.classList.contains('qce-delete-btn')) {
            e.stopPropagation();
            self.deleteElement(e.target.dataset.id, containerEl);
            return;
          }
          
          // Nếu click vào scale button
          if (e.target.classList.contains('qce-scale-btn')) {
            e.stopPropagation();
            const id = this.dataset.id;
            const action = e.target.dataset.action;
            self.handleScaleAction(id, action, containerEl);
            return;
          }
          
          // Nếu click vào format button
          if (e.target.classList.contains('qce-fmt-btn')) {
            e.stopPropagation();
            self.handleFormatClick(e.target, this);
            return;
          }
          
          // Nếu thay đổi color input
          if (e.target.type === 'color' && e.target.dataset.cmd) {
            e.stopPropagation();
            return; // Xử lý bởi change event
          }
          
          // Nếu click vào placeholder, mở file picker
          if (e.target.classList.contains('qce-placeholder')) {
            e.stopPropagation();
            const id = this.dataset.id;
            self.replacePlaceholderWithImage(id, containerEl);
            return;
          }
          
          // Nếu click vào contenteditable, cho phép edit
          if (e.target.classList.contains('qce-text-content')) {
            self.selectElement(this.dataset.id, containerEl);
            return; // Không drag
          }
          
          e.stopPropagation();
          const id = this.dataset.id;
          self.selectElement(id, containerEl);
          
          // Start drag
          self.startDrag(e, id, containerEl);
        });
        
        // Text blur -> save
        const textContent = elDiv.querySelector('.qce-text-content');
        if (textContent) {
          // Save khi blur + auto-sync font cho đáp án
          textContent.addEventListener('blur', function() {
            const id = elDiv.dataset.id;
            const el = self.currentDesign.elements.find(x => x.id === id);
            if (el && el.type === 'text') {
              el.html = this.innerHTML;
              // Nếu là đáp án, đồng bộ font/size tất cả options
              if (el.style?._qRole === 'option' && el.bundleId) {
                self._syncOptionBundle(el.bundleId);
              }
              self.saveDesign();
            }
          });
          
          // Save khi input (debounced) để không mất dữ liệu
          let inputTimeout = null;
          textContent.addEventListener('input', function() {
            const id = elDiv.dataset.id;
            const el = self.currentDesign.elements.find(x => x.id === id);
            if (el && el.type === 'text') {
              el.html = this.innerHTML;
              // Debounce save để tránh gọi quá nhiều
              clearTimeout(inputTimeout);
              inputTimeout = setTimeout(() => {
                self.saveDesign();
              }, 300);
            }
          });
          
          // Paste handler cho text
          textContent.addEventListener('paste', function(e) {
            self.handlePaste(e, containerEl);
          });

          // Keyboard shortcuts inside text box: Ctrl+[ and Ctrl+] to change font size
          textContent.addEventListener('keydown', function(e) {
            if (e.ctrlKey && !e.altKey && !e.shiftKey) {
              if (e.key === '[') {
                e.preventDefault();
                self.changeFontSizeByDelta(-1, containerEl);
              } else if (e.key === ']') {
                e.preventDefault();
                self.changeFontSizeByDelta(1, containerEl);
              }
            }
          });
        }
        
        // Color input change
        elDiv.querySelectorAll('input[type="color"]').forEach(colorInput => {
          colorInput.addEventListener('input', function() {
            const textEl = elDiv.querySelector('.qce-text-content');
            if (textEl) {
              textEl.focus();
              document.execCommand(this.dataset.cmd, false, this.value);
            }
          });
        });
      });
      
      // Paste handler cho stage (ảnh/video từ clipboard)
      stage.addEventListener('paste', function(e) {
        self.handlePaste(e, containerEl);
      });
      
      // Click stage to deselect
      stage.addEventListener('mousedown', function(e) {
        if (e.target === stage || e.target.classList.contains('qce-empty-hint')) {
          self.selectElement(null, containerEl);
        }
      });
      
      // Keyboard delete
      document.addEventListener('keydown', function(e) {
        if (self.selectedElId && (e.key === 'Delete' || e.key === 'Backspace')) {
          // Check if we're not editing text
          if (document.activeElement?.contentEditable !== 'true' && 
              document.activeElement?.tagName !== 'INPUT' &&
              document.activeElement?.tagName !== 'TEXTAREA') {
            e.preventDefault();
            self.deleteElement(self.selectedElId, containerEl);
          }
        }
      });
    },

    /**
     * Start resize từ góc
     */
    startResize(e, elId, dir, containerEl) {
      const stage = containerEl.querySelector('.qce-stage');
      const elDiv = stage.querySelector(`.qce-el[data-id="${elId}"]`);
      if (!elDiv) return;
      
      const el = this.currentDesign.elements.find(x => x.id === elId);
      if (!el) return;
      
      e.preventDefault();
      
      const scale = stage.offsetWidth / (this.currentDesign.stage?.width || CANVAS_WIDTH);
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = el.x || 0;
      const origY = el.y || 0;
      const origW = el.w || 100;
      const origH = el.h || 100;
      const aspectRatio = origW / origH;
      
      const self = this;
      
      const onMove = (ev) => {
        const dx = (ev.clientX - startX) / scale;
        const dy = (ev.clientY - startY) / scale;
        
        let newW = origW, newH = origH, newX = origX, newY = origY;
        
        // Giữ Shift để giữ tỉ lệ
        const keepRatio = ev.shiftKey;
        
        if (dir === 'se') {
          newW = Math.max(50, origW + dx);
          newH = keepRatio ? newW / aspectRatio : Math.max(50, origH + dy);
        } else if (dir === 'sw') {
          newW = Math.max(50, origW - dx);
          newH = keepRatio ? newW / aspectRatio : Math.max(50, origH + dy);
          newX = origX + (origW - newW);
        } else if (dir === 'ne') {
          newW = Math.max(50, origW + dx);
          newH = keepRatio ? newW / aspectRatio : Math.max(50, origH - dy);
          newY = origY + (origH - newH);
        } else if (dir === 'nw') {
          newW = Math.max(50, origW - dx);
          newH = keepRatio ? newW / aspectRatio : Math.max(50, origH - dy);
          newX = origX + (origW - newW);
          newY = origY + (origH - newH);
        }
        
        el.x = newX; el.y = newY; el.w = newW; el.h = newH;
        elDiv.style.left = newX + 'px';
        elDiv.style.top = newY + 'px';
        elDiv.style.width = newW + 'px';
        elDiv.style.height = newH + 'px';
      };
      
      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        self.saveDesign();
      };
      
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    },

    /**
     * Select element và hiện/ẩn format toolbar
     */
    selectElement(id, containerEl) {
      this.selectedElId = id;
      
      // Update visual
      containerEl.querySelectorAll('.qce-el').forEach(el => {
        el.classList.toggle('selected', el.dataset.id === id);
      });
      
      // Hiện/ẩn format group trên toolbar chính
      const formatGroup = document.getElementById('qceFormatGroup');
      const selectedEl = this.currentDesign?.elements?.find(x => x.id === id);
      
      if (formatGroup) {
        if (selectedEl && selectedEl.type === 'text') {
          formatGroup.style.display = 'flex';
          // Cập nhật giá trị hiện tại của text
          const st = selectedEl.style || {};
          const fontSizeInput = document.getElementById('qceFontSize');
          const foreColorInput = document.getElementById('qceForeColor');
          const bgColorInput = document.getElementById('qceBgColor');
          if (fontSizeInput) fontSizeInput.value = st.fontSize || 20;
          if (foreColorInput) foreColorInput.value = st.color || '#1e293b';
          if (bgColorInput) bgColorInput.value = st.bg || '#ffffff';
        } else {
          formatGroup.style.display = 'none';
        }
      }
    },

    /**
     * Bind format toolbar events (gọi 1 lần)
     */
    bindFormatToolbar(containerEl) {
      const formatGroup = document.getElementById('qceFormatGroup');
      if (!formatGroup || formatGroup.dataset.bound) return;
      formatGroup.dataset.bound = '1';
      
      const self = this;
      
      // Format buttons (B/I/U, align)
      formatGroup.querySelectorAll('.qce-fmt-btn').forEach(btn => {
        btn.addEventListener('click', () => self.applyFormat(btn.dataset.cmd, containerEl));
      });
      
      // Font size
      const fontSizeInput = document.getElementById('qceFontSize');
      if (fontSizeInput) {
        fontSizeInput.addEventListener('change', () => self.applyFormat('fontSize', containerEl, fontSizeInput.value));
      }
      
      // Fore color
      const foreColorInput = document.getElementById('qceForeColor');
      if (foreColorInput) {
        foreColorInput.addEventListener('input', () => self.applyFormat('foreColor', containerEl, foreColorInput.value));
      }
      
      // Bg color
      const bgColorInput = document.getElementById('qceBgColor');
      if (bgColorInput) {
        bgColorInput.addEventListener('input', () => self.applyFormat('bgColor', containerEl, bgColorInput.value));
      }
    },

    changeFontSizeByDelta(delta, containerEl) {
      if (!this.selectedElId) return;
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      const textContent = containerEl.querySelector(`.qce-el[data-id="${this.selectedElId}"] .qce-text-content`);
      if (!textContent || !textContent.contains(sel.anchorNode)) return;

      // Nếu chưa bôi đen, select all text trong textbox
      if (sel.isCollapsed) {
        const range = document.createRange();
        range.selectNodeContents(textContent);
        sel.removeAllRanges();
        sel.addRange(range);
      }

      // Lấy computed fontSize từ node thực tế chứa selection
      const node = sel.anchorNode;
      const el = node && node.nodeType === 1 ? node : node?.parentElement;
      const computed = window.getComputedStyle(el || textContent);
      let currentSize = parseInt(computed.fontSize) || 20;
      let newSize = Math.max(8, Math.min(200, currentSize + delta * 2));
      this.applyFormat('fontSize', containerEl, newSize);
    },

    /**
     * Apply format command
     */
    applyFormat(cmd, containerEl, value) {
      if (!this.selectedElId) return;
      
      const el = this.currentDesign?.elements?.find(x => x.id === this.selectedElId);
      if (!el || el.type !== 'text') return;
      
      const st = el.style || (el.style = {});
      const textContent = containerEl.querySelector(`.qce-el[data-id="${this.selectedElId}"] .qce-text-content`);
      
      if (textContent) textContent.focus();
      
      switch (cmd) {
        case 'bold':
        case 'italic':
        case 'underline':
          document.execCommand(cmd, false, null);
          break;
        case 'justifyLeft':
          st.align = 'left';
          this.renderCanvas(containerEl);
          break;
        case 'justifyCenter':
          st.align = 'center';
          this.renderCanvas(containerEl);
          break;
        case 'justifyRight':
          st.align = 'right';
          this.renderCanvas(containerEl);
          break;
        case 'fontSize':
          // Đổi cỡ chữ inline cho text đang chọn
          if (textContent) {
            const sel = window.getSelection();
            if (sel && sel.rangeCount && !sel.isCollapsed && textContent.contains(sel.anchorNode)) {
              textContent.focus();
              document.execCommand('fontSize', false, '7');
              const px = Math.max(8, Math.min(200, parseInt(value, 10) || 20));
              // Thay <font size="7"> bằng span style
              textContent.querySelectorAll('font[size="7"]').forEach(f => {
                f.removeAttribute('size');
                f.style.fontSize = px + 'px';
              });

              // Lưu HTML mà không renderCanvas để giữ selection
              const elObj = this.currentDesign.elements.find(x => x.id === this.selectedElId);
              if (elObj) elObj.html = textContent.innerHTML;
              this.saveDesign();
              break;
            }
          }

          // Không có selection → đổi cỡ chữ toàn element
          st.fontSize = Math.max(8, Math.min(200, parseInt(value, 10) || 20));
          this.renderCanvas(containerEl);
          break;
        case 'foreColor':
          document.execCommand('foreColor', false, value);
          st.color = value;
          break;
        case 'bgColor':
          st.bg = value;
          this.renderCanvas(containerEl);
          break;
      }
      
      this.saveDesign();
    },

    /**
     * Handle format button/input click (deprecated - giữ lại cho backward compat)
     */
    handleFormatClick(target, elDiv) {
      // Không còn dùng - toolbar đã chuyển lên trên
    },

    /**
     * Show icon picker (mở rộng với nhiều nhóm icon)
     */
    showIconPicker(textContent) {
      // Đóng picker cũ nếu có
      document.querySelectorAll('.qce-emoji-picker').forEach(p => p.remove());
      
      const ICONS = {
        'Đánh dấu': ['✓','✗','○','●','◯','★','☆','❤️','💚','💙','🔴','🟢','🔵','🟡','✅','❌','⭕'],
        'Mũi tên': ['→','←','↑','↓','↔','↕','⇒','⇐','⇔','➡️','⬅️','⬆️','⬇️','↗','↘','↙','↖'],
        'Số': ['①','②','③','④','⑤','⑥','⑦','⑧','⑨','⑩','1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','🅰️','🅱️'],
        'Toán': ['±','×','÷','≠','≈','≤','≥','∞','√','∑','∏','∫','π','α','β','γ','θ','△','□','○'],
        'Dạy học': ['📚','✏️','📝','📖','🎓','💡','❓','❗','⚠️','🔔','📌','📍','🎯','🏆','🥇','👍','👎','😀','😊','🤔']
      };
      
      let activeGroup = 'Đánh dấu';
      
      const picker = document.createElement('div');
      picker.className = 'qce-emoji-picker qce-icon-picker-ext';
      
      const renderPicker = () => {
        picker.innerHTML = `
          <div class="qce-ip-tabs">${Object.keys(ICONS).map(g => `<span class="qce-ip-tab ${g === activeGroup ? 'active' : ''}" data-group="${g}">${g}</span>`).join('')}</div>
          <div class="qce-ip-grid">${ICONS[activeGroup].map(ic => `<span class="qce-emoji-item">${ic}</span>`).join('')}</div>
        `;
      };
      renderPicker();
      
      textContent.parentElement.appendChild(picker);
      
      picker.addEventListener('click', (e) => {
        if (e.target.classList.contains('qce-ip-tab')) {
          activeGroup = e.target.dataset.group;
          renderPicker();
          return;
        }
        if (e.target.classList.contains('qce-emoji-item')) {
          textContent.focus();
          document.execCommand('insertText', false, e.target.textContent);
          picker.remove();
        }
      });
      
      // Đóng khi click ra ngoài
      setTimeout(() => {
        document.addEventListener('click', function closeIcon(ev) {
          if (!picker.contains(ev.target)) {
            picker.remove();
            document.removeEventListener('click', closeIcon);
          }
        });
      }, 100);
    },

    /**
     * Handle paste (text, image, video từ clipboard)
     */
    handlePaste(e, containerEl) {
      const clipboardData = e.clipboardData || window.clipboardData;
      if (!clipboardData) return;

      if (e.target && e.target.classList && e.target.classList.contains('qce-text-content')) {
        e.preventDefault();
        let text = String(clipboardData.getData('text/plain') || '');
        if (!text) {
          const html = String(clipboardData.getData('text/html') || '');
          if (html) {
            const div = document.createElement('div');
            div.innerHTML = html;
            text = String(div.textContent || div.innerText || '');
          }
        }
        if (text) {
          try {
            document.execCommand('insertText', false, text.replace(/\r\n/g, '\n').replace(/\r/g, '\n'));
          } catch (_) {}
        }
        return;
      }
      
      const self = this;
      const stageW = this.currentDesign.stage?.width || CANVAS_WIDTH;
      const stageH = this.currentDesign.stage?.height || CANVAS_HEIGHT;
      const cx = stageW / 2 - 100;
      const cy = stageH / 2 - 40;
      
      // Check for image
      const items = clipboardData.items;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.indexOf('image') !== -1) {
          e.preventDefault();
          const blob = item.getAsFile();
          const reader = new FileReader();
          reader.onload = function() {
            const id = `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
            self.currentDesign.elements.push({
              id, type: 'image',
              x: cx, y: cy, w: 200, h: 150,
              z: self.currentDesign.elements.length + 1,
              url: reader.result
            });
            self.renderCanvas(containerEl);
            self.saveDesign();
          };
          reader.readAsDataURL(blob);
          return;
        }
      }
      
      // Check for video URL in text
      const text = clipboardData.getData('text/plain');
      if (text) {
        const ytMatch = text.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
        if (ytMatch && !e.target.classList.contains('qce-text-content')) {
          e.preventDefault();
          const id = `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
          const ytId = ytMatch[1];
          this.currentDesign.elements.push({
            id, type: 'video',
            x: cx, y: cy, w: 320, h: 180,
            z: this.currentDesign.elements.length + 1,
            url: '',
            embedHtml: `<iframe width="100%" height="100%" src="https://www.youtube.com/embed/${ytId}" frameborder="0" allowfullscreen style="pointer-events:auto;"></iframe>`
          });
          this.renderCanvas(containerEl);
          this.saveDesign();
          return;
        }
      }
      
      // Cho phép paste text bình thường vào contenteditable
    },

    /**
     * Start dragging
     */
    startDrag(e, elId, containerEl) {
      const stage = containerEl.querySelector('.qce-stage');
      const elDiv = stage.querySelector(`.qce-el[data-id="${elId}"]`);
      if (!elDiv) return;
      
      const el = this.currentDesign.elements.find(x => x.id === elId);
      if (!el) return;
      
      const stageRect = stage.getBoundingClientRect();
      const scale = stage.offsetWidth / (this.currentDesign.stage?.width || CANVAS_WIDTH);
      
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = el.x || 0;
      const origY = el.y || 0;
      
      const onMove = (ev) => {
        const dx = (ev.clientX - startX) / scale;
        const dy = (ev.clientY - startY) / scale;
        el.x = Math.max(0, origX + dx);
        el.y = Math.max(0, origY + dy);
        elDiv.style.left = el.x + 'px';
        elDiv.style.top = el.y + 'px';
      };
      
      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        this.saveDesign();
      };
      
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    },

    /**
     * Delete element
     */
    deleteElement(elId, containerEl) {
      const idx = this.currentDesign.elements.findIndex(x => x.id === elId);
      if (idx >= 0) {
        this.currentDesign.elements.splice(idx, 1);
        this.selectedElId = null;
        this.renderCanvas(containerEl);
        this.saveDesign();
      }
    },

    /**
     * Handle scale action (+/- zoom, toggle caption)
     */
    handleScaleAction(elId, action, containerEl) {
      const el = this.currentDesign.elements.find(x => x.id === elId);
      if (!el) return;
      
      if (action === 'scale-up') {
        el.scale = Math.min((el.scale || 1) + 0.1, 3);
      } else if (action === 'scale-down') {
        el.scale = Math.max((el.scale || 1) - 0.1, 0.3);
      } else if (action === 'toggle-caption') {
        if (!el.caption) {
          const text = prompt('Nhập chú thích:', el.caption || '');
          if (text !== null) {
            el.caption = text;
            el.showCaption = true;
          }
        } else {
          el.showCaption = !el.showCaption;
        }
      }
      
      this.renderCanvas(containerEl);
      this.saveDesign();
    },

    /**
     * Bind toolbar events
     */
    bindToolbar() {
      const toolbar = document.getElementById('qceToolbar');
      if (!toolbar) return;
      
      const self = this;
      toolbar.querySelectorAll('.qce-tool').forEach(btn => {
        btn.addEventListener('click', function() {
          const tool = this.dataset.tool;
          const canvas = document.getElementById('qceCanvas');
          self.addElement(tool, canvas);
        });
      });
      
      // Layout buttons
      toolbar.querySelectorAll('.qce-layout-btn').forEach(btn => {
        btn.addEventListener('click', function() {
          const layout = this.dataset.layout;
          const canvas = document.getElementById('qceCanvas');
          self.applyLayout(layout, canvas);
        });
      });
      
      // Đánh dấu đã bind để visual-editor.js không bind lại
      this._toolbarBound = true;
    },

    /**
     * Apply layout preset
     */
    applyLayout(layoutName, containerEl) {
      const stageW = this.currentDesign.stage?.width || CANVAS_WIDTH;
      const stageH = this.currentDesign.stage?.height || CANVAS_HEIGHT;
      
      // Giữ lại text element đầu tiên nếu có
      const existingText = this.currentDesign.elements.find(e => e.type === 'text');
      const textHtml = existingText?.html || 'Nhập nội dung câu hỏi...';
      
      // Giữ lại media element nếu có
      const existingMedia = this.currentDesign.elements.find(e => e.type === 'image' || e.type === 'video');
      
      // Reset elements theo layout
      this.currentDesign.layout = layoutName;
      this.currentDesign.elements = [];
      
      const layouts = {
        'text-only': () => {
          this.currentDesign.elements.push({
            id: 'txt_main', type: 'text',
            x: 20, y: 20, w: stageW - 40, h: stageH - 40, z: 1,
            html: textHtml,
            style: { fontSize: 32, color: '#1e293b', align: 'left', fontWeight: 'bold' }
          });
        },
        'text-big': () => {
          // Chữ to chiếm full, phù hợp trình chiếu
          this.currentDesign.elements.push({
            id: 'txt_main', type: 'text',
            x: 10, y: 10, w: stageW - 20, h: stageH - 20, z: 1,
            html: textHtml,
            style: { fontSize: 40, color: '#1e293b', align: 'center', fontWeight: 'bold' }
          });
        },
        'big-image-text': () => {
          // Ảnh to + chữ to bên dưới, phù hợp trình chiếu
          if (existingMedia) {
            existingMedia.x = stageW * 0.1;
            existingMedia.y = 10;
            existingMedia.w = stageW * 0.8;
            existingMedia.h = stageH * 0.6;
            existingMedia.z = 1;
            this.currentDesign.elements.push(existingMedia);
          } else {
            this.currentDesign.elements.push({
              id: 'media_placeholder', type: 'image',
              x: stageW * 0.1, y: 10, w: stageW * 0.8, h: stageH * 0.6, z: 1,
              url: '', placeholder: true
            });
          }
          this.currentDesign.elements.push({
            id: 'txt_main', type: 'text',
            x: 20, y: stageH * 0.65, w: stageW - 40, h: stageH * 0.3, z: 2,
            html: textHtml,
            style: { fontSize: 32, color: '#1e293b', align: 'center', fontWeight: 'bold' }
          });
        },
        'text-media-right': () => {
          this.currentDesign.elements.push({
            id: 'txt_main', type: 'text',
            x: 20, y: 20, w: stageW * 0.55, h: stageH - 40, z: 1,
            html: textHtml,
            style: { fontSize: 28, color: '#1e293b', align: 'left' }
          });
          if (existingMedia) {
            existingMedia.x = stageW * 0.58;
            existingMedia.y = 20;
            existingMedia.w = stageW * 0.38;
            existingMedia.h = stageH - 40;
            existingMedia.z = 2;
            this.currentDesign.elements.push(existingMedia);
          } else {
            this.currentDesign.elements.push({
              id: 'media_placeholder', type: 'image',
              x: stageW * 0.58, y: 20, w: stageW * 0.38, h: stageH - 40, z: 2,
              url: '', placeholder: true
            });
          }
        },
        'text-media-left': () => {
          if (existingMedia) {
            existingMedia.x = 20;
            existingMedia.y = 20;
            existingMedia.w = stageW * 0.38;
            existingMedia.h = stageH - 40;
            existingMedia.z = 1;
            this.currentDesign.elements.push(existingMedia);
          } else {
            this.currentDesign.elements.push({
              id: 'media_placeholder', type: 'image',
              x: 20, y: 20, w: stageW * 0.38, h: stageH - 40, z: 1,
              url: '', placeholder: true
            });
          }
          this.currentDesign.elements.push({
            id: 'txt_main', type: 'text',
            x: stageW * 0.42, y: 20, w: stageW * 0.55, h: stageH - 40, z: 2,
            html: textHtml,
            style: { fontSize: 28, color: '#1e293b', align: 'left' }
          });
        },
        'media-top': () => {
          if (existingMedia) {
            existingMedia.x = stageW * 0.2;
            existingMedia.y = 10;
            existingMedia.w = stageW * 0.6;
            existingMedia.h = stageH * 0.5;
            existingMedia.z = 1;
            this.currentDesign.elements.push(existingMedia);
          } else {
            this.currentDesign.elements.push({
              id: 'media_placeholder', type: 'image',
              x: stageW * 0.2, y: 10, w: stageW * 0.6, h: stageH * 0.5, z: 1,
              url: '', placeholder: true
            });
          }
          this.currentDesign.elements.push({
            id: 'txt_main', type: 'text',
            x: 20, y: stageH * 0.55, w: stageW - 40, h: stageH * 0.4, z: 2,
            html: textHtml,
            style: { fontSize: 28, color: '#1e293b', align: 'left' }
          });
        },
        'media-bottom': () => {
          this.currentDesign.elements.push({
            id: 'txt_main', type: 'text',
            x: 20, y: 10, w: stageW - 40, h: stageH * 0.35, z: 1,
            html: textHtml,
            style: { fontSize: 28, color: '#1e293b', align: 'left' }
          });
          if (existingMedia) {
            existingMedia.x = stageW * 0.2;
            existingMedia.y = stageH * 0.4;
            existingMedia.w = stageW * 0.6;
            existingMedia.h = stageH * 0.55;
            existingMedia.z = 2;
            this.currentDesign.elements.push(existingMedia);
          } else {
            this.currentDesign.elements.push({
              id: 'media_placeholder', type: 'image',
              x: stageW * 0.2, y: stageH * 0.4, w: stageW * 0.6, h: stageH * 0.55, z: 2,
              url: '', placeholder: true
            });
          }
        }
      };
      
      const applyFn = layouts[layoutName] || layouts['text-only'];
      applyFn();
      
      this.renderCanvas(containerEl);
      this.saveDesign();
    },

    /**
     * Add new element
     */
    addElement(type, containerEl) {
      const id = `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const stageW = this.currentDesign.stage?.width || CANVAS_WIDTH;
      const stageH = this.currentDesign.stage?.height || CANVAS_HEIGHT;
      const cx = stageW / 2 - 100;
      const cy = stageH / 2 - 40;
      
      switch (type) {
        case 'text':
          // Text mặc định, user sẽ nhập trực tiếp trong contenteditable
          this.currentDesign.elements.push({
            id, type: 'text',
            x: cx, y: cy, w: 300, h: 60,
            z: this.currentDesign.elements.length + 1,
            html: 'Nhập văn bản...',
            style: { fontSize: 22, color: '#1e293b', align: 'left' }
          });
          this.renderCanvas(containerEl);
          this.saveDesign();
          // Focus vào text vừa tạo
          setTimeout(() => {
            const textEl = containerEl.querySelector(`.qce-el[data-id="${id}"] .qce-text-content`);
            if (textEl) {
              textEl.focus();
              document.execCommand('selectAll', false, null);
            }
          }, 50);
          break;
          
        case 'image':
          this.addImageElement(id, cx, cy, containerEl);
          return; // async
          
        case 'video':
          this.addVideoElement(id, cx, cy, containerEl);
          return; // async
          
        case 'geometry':
          this.addGeometryElement(id, cx, cy, containerEl);
          return; // async
          
        case 'math':
          this.addMathElement(id, cx, cy, containerEl);
          return; // async
          
        case 'icon':
          this.addIconElement(id, cx, cy, containerEl);
          return; // async
          
        case 'shape':
          this.currentDesign.elements.push({
            id, type: 'shape',
            x: cx, y: cy, w: 120, h: 80,
            z: this.currentDesign.elements.length + 1,
            shapeType: 'rect',
            style: { fill: '#3b82f6', stroke: '#1e40af', strokeWidth: 2 }
          });
          this.renderCanvas(containerEl);
          this.saveDesign();
          break;
          
        default:
          return;
      }
    },

    /**
     * Add image element
     */
    addImageElement(id, cx, cy, containerEl) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      
      const self = this;
      input.onchange = async function(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        
        console.log('[QCE] addImageElement - file selected:', file.name);
        
        // Thử upload lên server trước
        try {
          const formData = new FormData();
          formData.append('file', file);
          // Sửa: dùng cả currentLessonPath và lessonPath
          formData.append('path', window.currentLessonPath || window.lessonPath || 'data/dataweb');
          formData.append('oldUrl', '');
          
          const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: formData });
          console.log('[QCE] Upload response:', resp.status);
          if (resp.ok) {
            const data = await resp.json();
            console.log('[QCE] Upload data:', data);
            if (data.url) {
              self.currentDesign.elements.push({
                id, type: 'image',
                x: cx, y: cy, w: 200, h: 150,
                z: self.currentDesign.elements.length + 1,
                url: data.url
              });
              self.renderCanvas(containerEl);
              self.saveDesign();
              if (typeof showToast === 'function') showToast('Đã chèn hình ảnh');
              return;
            }
          }
        } catch (err) {
          console.warn('[QCE] Upload failed, using data URL:', err);
        }
        
        // Fallback: đọc base64
        console.log('[QCE] Using fallback base64');
        const reader = new FileReader();
        reader.onload = function() {
          self.currentDesign.elements.push({
            id, type: 'image',
            x: cx, y: cy, w: 200, h: 150,
            z: self.currentDesign.elements.length + 1,
            url: reader.result
          });
          self.renderCanvas(containerEl);
          self.saveDesign();
          if (typeof showToast === 'function') showToast('Đã chèn hình ảnh');
        };
        reader.readAsDataURL(file);
      };
      input.click();
    },

    /**
     * Replace placeholder image với ảnh thực
     */
    replacePlaceholderWithImage(elId, containerEl) {
      const el = this.currentDesign.elements.find(x => x.id === elId);
      if (!el || el.type !== 'image') return;
      
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      
      const self = this;
      input.onchange = async function(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        
        // Thử upload lên server
        try {
          const formData = new FormData();
          formData.append('file', file);
          formData.append('path', window.currentLessonPath || '');
          formData.append('oldUrl', '');
          
          const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: formData });
          if (resp.ok) {
            const data = await resp.json();
            if (data.url) {
              el.url = data.url;
              el.placeholder = false;
              self.renderCanvas(containerEl);
              self.saveDesign();
              return;
            }
          }
        } catch (err) {
          console.warn('Upload failed, using data URL:', err);
        }
        
        // Fallback: đọc base64
        const reader = new FileReader();
        reader.onload = function() {
          el.url = reader.result;
          el.placeholder = false;
          self.renderCanvas(containerEl);
          self.saveDesign();
        };
        reader.readAsDataURL(file);
      };
      input.click();
    },

    /**
     * Add video element - hỗ trợ cả upload file và YouTube URL
     */
    addVideoElement(id, cx, cy, containerEl) {
      // Hiện dialog chọn: Upload file hoặc nhập URL
      const choice = confirm('Chọn OK để upload video từ máy tính\nChọn Cancel để nhập URL YouTube');
      
      if (choice) {
        // Upload video file
        this.uploadVideoFile(id, cx, cy, containerEl);
      } else {
        // Nhập YouTube URL
        const url = prompt('Nhập URL video (YouTube):', '');
        if (!url) return;
        
        let embedHtml = '';
        let videoUrl = '';
        
        // Detect YouTube
        const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
        if (ytMatch) {
          const ytId = ytMatch[1];
          embedHtml = `<iframe width="100%" height="100%" src="https://www.youtube.com/embed/${ytId}" frameborder="0" allowfullscreen style="pointer-events:auto;"></iframe>`;
        } else {
          videoUrl = url;
        }
        
        this.currentDesign.elements.push({
          id, type: 'video',
          x: cx, y: cy, w: 320, h: 180,
          z: this.currentDesign.elements.length + 1,
          url: videoUrl,
          embedHtml: embedHtml
        });
        
        this.renderCanvas(containerEl);
        this.saveDesign();
      }
    },

    /**
     * Upload video file từ máy tính
     */
    uploadVideoFile(id, cx, cy, containerEl) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'video/*';
      
      const self = this;
      input.onchange = async function(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        
        // Kiểm tra kích thước file (max 50MB)
        if (file.size > 50 * 1024 * 1024) {
          alert('Video quá lớn! Tối đa 50MB.');
          return;
        }
        
        // Thử upload lên server
        try {
          const formData = new FormData();
          formData.append('file', file);
          formData.append('path', window.currentLessonPath || '');
          formData.append('oldUrl', '');
          
          const resp = await fetch('/api/lesson/upload-asset', { method: 'POST', body: formData });
          if (resp.ok) {
            const data = await resp.json();
            if (data.url) {
              self.currentDesign.elements.push({
                id, type: 'video',
                x: cx, y: cy, w: 320, h: 180,
                z: self.currentDesign.elements.length + 1,
                url: data.url,
                embedHtml: ''
              });
              self.renderCanvas(containerEl);
              self.saveDesign();
              return;
            }
          }
        } catch (err) {
          console.warn('Video upload failed:', err);
        }
        
        // Fallback: đọc base64 (không khuyến khích cho video lớn)
        if (file.size < 5 * 1024 * 1024) {
          const reader = new FileReader();
          reader.onload = function() {
            self.currentDesign.elements.push({
              id, type: 'video',
              x: cx, y: cy, w: 320, h: 180,
              z: self.currentDesign.elements.length + 1,
              url: reader.result,
              embedHtml: ''
            });
            self.renderCanvas(containerEl);
            self.saveDesign();
          };
          reader.readAsDataURL(file);
        } else {
          alert('Không thể upload video. Vui lòng thử lại hoặc dùng video nhỏ hơn 5MB.');
        }
      };
      input.click();
    },

    /**
     * Add geometry element (using Paint tool)
     */
    addGeometryElement(id, cx, cy, containerEl) {
      if (window.GeometryEditorModule && typeof window.GeometryEditorModule.open === 'function') {
        const self = this;
        window.GeometryEditorModule.open(function(dataUrl) {
          if (dataUrl) {
            self.currentDesign.elements.push({
              id, type: 'geometry',
              x: cx, y: cy, w: 200, h: 150,
              z: self.currentDesign.elements.length + 1,
              url: dataUrl
            });
            self.renderCanvas(containerEl);
            self.saveDesign();
          }
        });
      } else {
        alert('Công cụ vẽ hình học chưa được tải.');
      }
    },

    /**
     * Add math element - render LaTeX trực tiếp bằng KaTeX
     */
    addMathElement(id, cx, cy, containerEl) {
      if (window.MathFormulaModule && typeof window.MathFormulaModule.open === 'function') {
        const self = this;
        window.MathFormulaModule.open({
          onInsert: function(latex) {
            if (!latex) return;
            
            // Lưu trực tiếp latex, sẽ render bằng KaTeX khi hiển thị
            self.currentDesign.elements.push({
              id, type: 'math',
              x: cx, y: cy, w: 200, h: 60,
              z: self.currentDesign.elements.length + 1,
              latex: latex,
              fontSize: 24
            });
            self.renderCanvas(containerEl);
            self.saveDesign();
          }
        });
      } else {
        alert('Công cụ công thức toán chưa được tải.');
      }
    },

    /**
     * Add icon/symbol element - chọn icon thường dùng trong dạy học
     */
    addIconElement(id, cx, cy, containerEl) {
      const self = this;
      
      // Nếu popup đã tồn tại thì bỏ qua
      if (document.querySelector('.qce-icon-popup')) return;
      
      // Danh sách icon/ký hiệu thường dùng theo nhóm
      const ICON_GROUPS = {
        'Đánh dấu': ['✓', '✗', '○', '●', '◯', '◉', '☐', '☑', '☒', '★', '☆', '❤', '💚', '💙', '🔴', '🟢', '🔵', '🟡'],
        'Mũi tên': ['→', '←', '↑', '↓', '↔', '↕', '⇒', '⇐', '⇔', '⬆', '⬇', '⬅', '➡', '↗', '↘', '↙', '↖'],
        'Số thứ tự': ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⓪', 'Ⓐ', 'Ⓑ', 'Ⓒ', 'Ⓓ', 'Ⓔ'],
        'Hình học': ['△', '▽', '◇', '□', '■', '▲', '▼', '◆', '⬡', '⬠', '⬢', '⭐', '✦', '✧', '⊙', '⊕'],
        'Dạy học': ['📚', '✏️', '📝', '📖', '🎓', '💡', '❓', '❗', '⚠️', '🔔', '📌', '📍', '🎯', '🏆', '🥇', '🥈', '🥉'],
        'Tay/Cử chỉ': ['👆', '👇', '👈', '👉', '✋', '👍', '👎', '👏', '🤔', '😀', '😊', '😢', '😃', '🙂', '🙁', '😡'],
        'Toán học': ['±', '×', '÷', '≠', '≈', '≤', '≥', '∞', '√', '∑', '∏', '∫', '∂', 'π', 'α', 'β', 'γ', 'θ'],
        'Khác': ['⚡', '🔥', '❄', '☀', '🌙', '⭕', '❌', '✔', '💯', '🎵', '🎶', '⏰', '📅', '📊', '📈', '📉']
      };
      
      // Tạo popup chọn icon
      const popup = document.createElement('div');
      popup.className = 'qce-icon-popup';
      popup.innerHTML = `
        <div class="qce-icon-backdrop"></div>
        <div class="qce-icon-modal">
          <div class="qce-icon-header">
            <span>⭐ Chọn icon/ký hiệu</span>
            <button type="button" class="qce-icon-close">✕</button>
          </div>
          <div class="qce-icon-tabs">
            ${Object.keys(ICON_GROUPS).map((g, i) => `<button type="button" class="qce-icon-tab ${i === 0 ? 'active' : ''}" data-group="${g}">${g}</button>`).join('')}
          </div>
          <div class="qce-icon-grid" id="qceIconGrid">
            ${ICON_GROUPS['Đánh dấu'].map(ic => `<button type="button" class="qce-icon-item" data-icon="${ic}">${ic}</button>`).join('')}
          </div>
        </div>
      `;
      
      // CSS cho popup
      const style = document.createElement('style');
      style.textContent = `
        .qce-icon-popup { position:fixed; inset:0; z-index:10000; display:flex; align-items:center; justify-content:center; }
        .qce-icon-backdrop { position:absolute; inset:0; background:rgba(0,0,0,0.4); }
        .qce-icon-modal { position:relative; background:#fff; border-radius:12px; width:90%; max-width:520px; box-shadow:0 10px 40px rgba(0,0,0,0.3); overflow:hidden; }
        .qce-icon-header { display:flex; justify-content:space-between; align-items:center; padding:12px 16px; background:linear-gradient(135deg,#6366f1,#8b5cf6); color:#fff; font-weight:600; }
        .qce-icon-close { background:none; border:none; color:#fff; font-size:20px; cursor:pointer; padding:4px 8px; border-radius:4px; }
        .qce-icon-close:hover { background:rgba(255,255,255,0.2); }
        .qce-icon-tabs { display:flex; flex-wrap:wrap; gap:4px; padding:10px 12px; background:#f1f5f9; border-bottom:1px solid #e2e8f0; }
        .qce-icon-tab { background:#fff; border:1px solid #e2e8f0; border-radius:6px; padding:5px 10px; font-size:12px; cursor:pointer; white-space:nowrap; transition:all 0.2s; }
        .qce-icon-tab:hover { background:#e0e7ff; border-color:#6366f1; }
        .qce-icon-tab.active { background:#6366f1; color:#fff; border-color:#6366f1; }
        .qce-icon-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(44px, 1fr)); gap:6px; padding:12px; max-height:280px; overflow-y:auto; }
        .qce-icon-item { background:#fff; border:1px solid #e2e8f0; border-radius:8px; font-size:24px; width:44px; height:44px; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:all 0.15s; }
        .qce-icon-item:hover { background:#e0e7ff; border-color:#6366f1; transform:scale(1.1); }
      `;
      popup.appendChild(style);
      document.body.appendChild(popup);
      
      // Tab switching
      popup.querySelectorAll('.qce-icon-tab').forEach(tab => {
        tab.addEventListener('click', function() {
          popup.querySelectorAll('.qce-icon-tab').forEach(t => t.classList.remove('active'));
          this.classList.add('active');
          const group = this.dataset.group;
          const grid = popup.querySelector('#qceIconGrid');
          grid.innerHTML = ICON_GROUPS[group].map(ic => `<button type="button" class="qce-icon-item" data-icon="${ic}">${ic}</button>`).join('');
        });
      });
      
      // Click icon
      popup.addEventListener('click', function(e) {
        const item = e.target.closest('.qce-icon-item');
        if (item) {
          const icon = item.dataset.icon;
          // Thêm icon element riêng, không nền
          self.currentDesign.elements.push({
            id, type: 'icon',
            x: cx, y: cy, w: 80, h: 80,
            z: self.currentDesign.elements.length + 1,
            icon: icon,
            fontSize: 48
          });
          self.renderCanvas(containerEl);
          self.saveDesign();
          popup.remove();
        }
      });
      
      // Close popup
      popup.querySelector('.qce-icon-backdrop').addEventListener('click', () => popup.remove());
      popup.querySelector('.qce-icon-close').addEventListener('click', () => popup.remove());
      document.addEventListener('keydown', function escHandler(e) {
        if (e.key === 'Escape') {
          popup.remove();
          document.removeEventListener('keydown', escHandler);
        }
      });
    },

    /**
     * Đồng bộ font size các đáp án trong cùng bundle (lấy font nhỏ nhất khớp tất cả)
     */
    _syncOptionBundle(bundleId) {
      const els = this.currentDesign?.elements;
      if (!Array.isArray(els)) return;
      const opts = els.filter(e => e.type === 'text' && e.style?._qRole === 'option' && String(e.bundleId || '') === String(bundleId));
      if (opts.length < 2) return;
      const DEF = 75, PAD_X = 24, PAD_Y = 20;
      let minFont = DEF;
      opts.forEach(o => {
        const text = String(o.html || '').replace(/<[^>]*>/g, '');
        const charCount = Math.max(1, text.length);
        const boxW = Math.max(80, (o.w || 300) - PAD_X);
        const boxH = Math.max(40, (o.h || 200) - PAD_Y);
        let sz = DEF;
        while (sz > 16) {
          const charsPerLine = Math.max(1, Math.floor(boxW / (sz * 0.58)));
          const linesAvail = Math.max(1, Math.floor(boxH / (sz * 1.5)));
          if (charsPerLine * linesAvail >= charCount) break;
          sz -= 2;
        }
        if (sz < minFont) minFont = Math.max(16, sz);
      });
      opts.forEach(o => { o.style.fontSize = minFont; });
    },

    /**
     * Save design to slide
     */
    saveDesign() {
      console.log('[QCE] saveDesign - currentSlideIdx:', this.currentSlideIdx);
      if (this.currentSlideIdx < 0) {
        console.warn('[QCE] saveDesign - invalid slideIdx');
        return;
      }
      const slide = window.slides?.[this.currentSlideIdx];
      if (!slide) {
        console.warn('[QCE] saveDesign - slide not found');
        return;
      }
      
      console.log('[QCE] saveDesign - saving design with', this.currentDesign.elements.length, 'elements');
      slide.questionDesign = JSON.parse(JSON.stringify(this.currentDesign));
      
      // Clear old text/url since now integrated
      delete slide.text;
      delete slide.url;
      
      // Mark dirty
      if (typeof window.isDirty !== 'undefined') {
        window.isDirty = true;
      }
      if (typeof window.markDirty === 'function') {
        window.markDirty();
      }
      
      // Chỉ cập nhật preview, KHÔNG re-render editor (tránh mất focus khi đang nhập)
      if (typeof window.renderPreview === 'function') {
        window.renderPreview();
      }
    },

    /**
     * Get current design - sync từ DOM trước khi trả về
     * Filter bỏ các text elements chỉ chứa placeholder
     */
    getDesign() {
      // Sync text content từ DOM vào currentDesign trước khi trả về
      const stage = document.getElementById('qceCanvas');
      if (stage && this.currentDesign) {
        stage.querySelectorAll('.qce-element').forEach(elDiv => {
          const id = elDiv.dataset.id;
          const el = this.currentDesign.elements.find(x => x.id === id);
          if (el && el.type === 'text') {
            const textContent = elDiv.querySelector('.qce-text-content');
            if (textContent) {
              el.html = textContent.innerHTML;
            }
          }
        });
      }
      
      // Clone design để không modify in-place
      if (!this.currentDesign) return null;
      const designCopy = JSON.parse(JSON.stringify(this.currentDesign));
      
      // Filter bỏ placeholder text trước khi return
      if (Array.isArray(designCopy.elements)) {
        designCopy.elements = designCopy.elements.filter(el => {
          if (!el || !el.type) return false;
          
          if (el.type === 'text' || el.type === 'richtext') {
            // Strip HTML và normalize whitespace
            const content = (el.html || el.text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
            if (!content) return false;
            // Bỏ qua các placeholder text mặc định
            if (/^nhập.*nội.*dung/i.test(content) || /^nhập.*câu.*hỏi/i.test(content)) return false;
            return true;
          }
          
          // Image - phải có url
          if (el.type === 'image') return el.url && el.url.trim();
          
          // Video - phải có url hoặc embedHtml  
          if (el.type === 'video') return (el.url && el.url.trim()) || (el.embedHtml && el.embedHtml.trim());
          
          // Math - phải có latex
          if (el.type === 'math') return el.latex && el.latex.trim();
          
          // Các loại khác - giữ lại
          return true;
        });
      }
      
      return designCopy;
    }
  };

  // Export
  window.QuestionCanvasEditor = QuestionCanvasEditor;

  // Stage đã cố định, không cần thanh kéo đổi chiều cao.

  // Auto-init when DOM changes
  const observer = new MutationObserver(function() {
    const canvas = document.getElementById('qceCanvas');
    if (canvas && !canvas.dataset.inited) {
      canvas.dataset.inited = 'true';
      const slideIdx = parseInt(canvas.dataset.slideIdx);
      if (!isNaN(slideIdx)) {
        QuestionCanvasEditor.init(canvas, slideIdx);
      }
    }
  });
  
  observer.observe(document.body, { childList: true, subtree: true });
})();
