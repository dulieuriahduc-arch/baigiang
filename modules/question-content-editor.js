/**
 * QuestionContentEditor - Editor nội dung câu hỏi kiểu Word/PowerPoint
 * - Rich text editing như Word
 * - Chèn ảnh/video resize được như PowerPoint
 * - Công thức toán học
 * - Không hình nền (transparent/white)
 */
(function() {
  'use strict';

  const CANVAS_WIDTH = 960;
  const CANVAS_HEIGHT = 400;

  const QuestionContentEditor = {
    currentDesign: null,
    currentSlideIdx: -1,
    selectedElId: null,
    resizing: false,

    /**
     * Khởi tạo editor
     */
    init(containerEl, slideIdx) {
      if (!containerEl) return;
      
      this.currentSlideIdx = slideIdx;
      const slide = window.slides?.[slideIdx];
      
      this.currentDesign = this.parseDesign(slide);
      this.renderEditor(containerEl);
      this.bindToolbar(containerEl);
    },

    /**
     * Parse design từ slide
     */
    parseDesign(slide) {
      if (slide?.questionDesign && typeof slide.questionDesign === 'object') {
        return JSON.parse(JSON.stringify(slide.questionDesign));
      }
      
      const design = {
        stage: { width: CANVAS_WIDTH, height: CANVAS_HEIGHT },
        background: { color: '#ffffff' },
        elements: []
      };
      
      // Convert text cũ
      const oldText = String(slide?.text || '').trim();
      if (oldText) {
        design.elements.push({
          id: 'txt_legacy',
          type: 'richtext',
          x: 0, y: 0,
          w: CANVAS_WIDTH, h: 'auto',
          z: 1,
          html: oldText
        });
      }
      
      // Convert URL cũ
      const oldUrl = String(slide?.url || '').trim();
      if (oldUrl) {
        const isVideo = /\.(mp4|webm|ogg|mov)$/i.test(oldUrl) || oldUrl.includes('youtube') || oldUrl.includes('vimeo');
        design.elements.push({
          id: 'media_legacy',
          type: isVideo ? 'video' : 'image',
          x: 20, y: 80,
          w: 300, h: 200,
          z: 2,
          url: oldUrl
        });
      }
      
      return design;
    },

    /**
     * Render editor vào container
     */
    renderEditor(containerEl) {
      const d = this.currentDesign;
      
      // Render elements
      let contentHtml = '';
      const els = (d.elements || []).slice().sort((a, b) => (a.z || 0) - (b.z || 0));
      
      els.forEach(el => {
        contentHtml += this.renderElement(el);
      });
      
      // Empty state
      if (!els.length) {
        contentHtml = `<div class="qce-empty-placeholder">Click các nút phía trên để thêm nội dung</div>`;
      }
      
      // Lấy chiều cao từ design hoặc mặc định
      const stageHeight = d.stage?.height || CANVAS_HEIGHT;
      
      containerEl.innerHTML = `
        <div class="qce-content-area" id="qceContentArea" style="background:${d.background?.color || '#fff'}; height:${stageHeight}px;">
          ${contentHtml}
          <div class="qce-resize-handle" title="Kéo để thay đổi chiều cao"></div>
        </div>
      `;
      
      this.bindElementEvents(containerEl);
      this.bindResizeEvents(containerEl);
    },

    /**
     * Bind resize events - lưu chiều cao khi kéo thả
     */
    bindResizeEvents(containerEl) {
      const contentArea = containerEl.querySelector('.qce-content-area');
      if (!contentArea) return;
      
      const self = this;
      let resizeTimer;
      
      // ResizeObserver để detect thay đổi kích thước
      const resizeObserver = new ResizeObserver(function(entries) {
        for (const entry of entries) {
          const newHeight = Math.round(entry.contentRect.height);
          
          // Debounce để không save liên tục
          clearTimeout(resizeTimer);
          resizeTimer = setTimeout(function() {
            if (newHeight >= 100 && newHeight <= 600) {
              self.setHeight(newHeight);
            }
          }, 300);
        }
      });
      
      resizeObserver.observe(contentArea);
    },

    /**
     * Render một element
     */
    renderElement(el) {
      const selected = el.id === this.selectedElId ? 'qce-selected' : '';
      
      if (el.type === 'richtext' || el.type === 'text') {
        return `
          <div class="qce-element qce-richtext ${selected}" data-id="${el.id}">
            <div class="qce-richtext-content" contenteditable="true" 
              data-placeholder="Nhập nội dung...">${el.html || ''}</div>
          </div>
        `;
      }
      
      if (el.type === 'image') {
        const style = `width:${el.w || 300}px; height:${el.h || 200}px;`;
        return `
          <div class="qce-element qce-media ${selected}" data-id="${el.id}" style="${style}">
            <img src="${el.url || ''}" draggable="false" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2280%22>🖼️</text></svg>'">
            <div class="qce-resize-handles">
              <div class="qce-resize-handle qce-resize-se" data-dir="se"></div>
              <div class="qce-resize-handle qce-resize-sw" data-dir="sw"></div>
              <div class="qce-resize-handle qce-resize-ne" data-dir="ne"></div>
              <div class="qce-resize-handle qce-resize-nw" data-dir="nw"></div>
            </div>
            <button class="qce-delete-btn" title="Xóa">×</button>
          </div>
        `;
      }
      
      if (el.type === 'video') {
        const style = `width:${el.w || 400}px; height:${el.h || 225}px;`;
        // Check if YouTube
        const ytMatch = (el.url || '').match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]+)/);
        if (ytMatch) {
          return `
            <div class="qce-element qce-media qce-video ${selected}" data-id="${el.id}" style="${style}">
              <iframe src="https://www.youtube.com/embed/${ytMatch[1]}" frameborder="0" allowfullscreen style="width:100%;height:100%;"></iframe>
              <div class="qce-resize-handles">
                <div class="qce-resize-handle qce-resize-se" data-dir="se"></div>
              </div>
              <button class="qce-delete-btn" title="Xóa">×</button>
            </div>
          `;
        }
        return `
          <div class="qce-element qce-media qce-video ${selected}" data-id="${el.id}" style="${style}">
            <video src="${el.url || ''}" controls style="width:100%;height:100%;"></video>
            <div class="qce-resize-handles">
              <div class="qce-resize-handle qce-resize-se" data-dir="se"></div>
            </div>
            <button class="qce-delete-btn" title="Xóa">×</button>
          </div>
        `;
      }
      
      if (el.type === 'math') {
        return `
          <div class="qce-element qce-math ${selected}" data-id="${el.id}">
            <img src="${el.url || ''}" alt="Math" draggable="false">
            <button class="qce-delete-btn" title="Xóa">×</button>
          </div>
        `;
      }
      
      if (el.type === 'shape') {
        const st = el.style || {};
        const style = `width:${el.w || 100}px; height:${el.h || 80}px; background:${st.fill || '#3b82f6'}; border:${st.strokeWidth || 2}px solid ${st.stroke || '#1e40af'}; border-radius:${el.shapeType === 'circle' ? '50%' : '4px'};`;
        return `
          <div class="qce-element qce-shape ${selected}" data-id="${el.id}" style="${style}">
            <div class="qce-resize-handles">
              <div class="qce-resize-handle qce-resize-se" data-dir="se"></div>
            </div>
            <button class="qce-delete-btn" title="Xóa">×</button>
          </div>
        `;
      }
      
      return '';
    },

    /**
     * Bind events cho elements
     */
    bindElementEvents(containerEl) {
      const self = this;
      const area = containerEl.querySelector('.qce-content-area');
      if (!area) return;
      
      // Rich text change
      area.querySelectorAll('.qce-richtext-content').forEach(el => {
        el.addEventListener('input', () => {
          const elId = el.closest('.qce-element')?.dataset.id;
          const elData = self.currentDesign.elements.find(x => x.id === elId);
          if (elData) {
            elData.html = el.innerHTML;
            self.saveDesign();
          }
        });
        
        el.addEventListener('focus', () => {
          el.closest('.qce-element')?.classList.add('qce-selected');
        });
      });
      
      // Select/Delete buttons
      area.querySelectorAll('.qce-element').forEach(elDiv => {
        // Click to select
        elDiv.addEventListener('click', (e) => {
          area.querySelectorAll('.qce-element').forEach(x => x.classList.remove('qce-selected'));
          elDiv.classList.add('qce-selected');
          self.selectedElId = elDiv.dataset.id;
        });
        
        // Delete button
        const delBtn = elDiv.querySelector('.qce-delete-btn');
        if (delBtn) {
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            self.deleteElement(elDiv.dataset.id, containerEl);
          });
        }
        
        // Resize handles
        elDiv.querySelectorAll('.qce-resize-handle').forEach(handle => {
          handle.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            self.startResize(e, elDiv.dataset.id, handle.dataset.dir, containerEl);
          });
        });
      });
    },

    /**
     * Start resizing element
     */
    startResize(e, elId, dir, containerEl) {
      e.preventDefault();
      this.resizing = true;
      
      const el = this.currentDesign.elements.find(x => x.id === elId);
      if (!el) return;
      
      const elDiv = containerEl.querySelector(`.qce-element[data-id="${elId}"]`);
      if (!elDiv) return;
      
      const startX = e.clientX;
      const startY = e.clientY;
      const startW = el.w || elDiv.offsetWidth;
      const startH = el.h || elDiv.offsetHeight;
      
      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        
        let newW = startW;
        let newH = startH;
        
        if (dir.includes('e')) newW = Math.max(50, startW + dx);
        if (dir.includes('w')) newW = Math.max(50, startW - dx);
        if (dir.includes('s')) newH = Math.max(50, startH + dy);
        if (dir.includes('n')) newH = Math.max(50, startH - dy);
        
        // Keep aspect ratio with shift
        if (ev.shiftKey) {
          const ratio = startW / startH;
          newH = newW / ratio;
        }
        
        el.w = Math.round(newW);
        el.h = Math.round(newH);
        elDiv.style.width = el.w + 'px';
        elDiv.style.height = el.h + 'px';
      };
      
      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        this.resizing = false;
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
        this.renderEditor(containerEl);
        this.saveDesign();
      }
    },

    /**
     * Bind toolbar
     */
    bindToolbar(containerEl) {
      const toolbar = containerEl.closest('.question-canvas-editor')?.querySelector('.qce-toolbar');
      if (!toolbar) return;
      
      const self = this;
      toolbar.querySelectorAll('.qce-tool').forEach(btn => {
        // Remove old listeners
        const newBtn = btn.cloneNode(true);
        btn.parentNode.replaceChild(newBtn, btn);
        
        newBtn.addEventListener('click', function() {
          const tool = this.dataset.tool;
          self.addElement(tool, containerEl);
        });
      });
    },

    /**
     * Đặt chiều cao vùng nội dung
     * @param {number} height - Chiều cao mới (px)
     */
    setHeight(height) {
      const h = Math.max(100, Math.min(800, parseInt(height) || 280));
      
      // Cập nhật design
      if (!this.currentDesign) {
        this.currentDesign = { stage: { width: CANVAS_WIDTH }, elements: [] };
      }
      if (!this.currentDesign.stage) {
        this.currentDesign.stage = { width: CANVAS_WIDTH };
      }
      this.currentDesign.stage.height = h;
      
      // Cập nhật UI
      const contentArea = document.getElementById('qceContentArea');
      if (contentArea) {
        contentArea.style.minHeight = h + 'px';
      }
      
      // Lưu vào slide
      this.saveDesign();
      
      console.log('[QuestionContentEditor] setHeight:', h);
    },

    /**
     * Add new element
     */
    addElement(type, containerEl) {
      const id = `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      
      switch (type) {
        case 'text':
          // Add rich text block
          this.currentDesign.elements.push({
            id, type: 'richtext',
            x: 0, y: 0,
            w: CANVAS_WIDTH, h: 'auto',
            z: this.currentDesign.elements.length + 1,
            html: ''
          });
          this.renderEditor(containerEl);
          this.saveDesign();
          // Focus vào text mới
          setTimeout(() => {
            const newEl = containerEl.querySelector(`.qce-element[data-id="${id}"] .qce-richtext-content`);
            if (newEl) newEl.focus();
          }, 50);
          break;
          
        case 'image':
          this.addImageElement(id, containerEl);
          break;
          
        case 'video':
          this.addVideoElement(id, containerEl);
          break;
          
        case 'geometry':
          this.addGeometryElement(id, containerEl);
          break;
          
        case 'math':
          this.addMathElement(id, containerEl);
          break;
          
        case 'shape':
          this.currentDesign.elements.push({
            id, type: 'shape',
            x: 0, y: 0,
            w: 150, h: 100,
            z: this.currentDesign.elements.length + 1,
            shapeType: 'rect',
            style: { fill: '#3b82f6', stroke: '#1e40af', strokeWidth: 2 }
          });
          this.renderEditor(containerEl);
          this.saveDesign();
          break;
      }
    },

    /**
     * Add image element
     */
    addImageElement(id, containerEl) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      
      const self = this;
      input.onchange = async function(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        
        // Try upload to server first
        try {
          const formData = new FormData();
          const lessonPath = window.currentLessonPath || 'data/dataweb';
          formData.append('path', lessonPath);
          formData.append('oldUrl', '');
          formData.append('file', file);
          
          const res = await fetch('/api/lesson/upload-asset', { method: 'POST', body: formData });
          if (res.ok) {
            const data = await res.json();
            if (data.url) {
              self.insertImage(id, data.url, containerEl);
              return;
            }
          }
        } catch (_) {}
        
        // Fallback: read as data URL
        const reader = new FileReader();
        reader.onload = () => self.insertImage(id, reader.result, containerEl);
        reader.readAsDataURL(file);
      };
      input.click();
    },

    insertImage(id, url, containerEl) {
      // Detect image size
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        // Scale down if too large
        const maxW = 400;
        if (w > maxW) {
          h = h * (maxW / w);
          w = maxW;
        }
        
        this.currentDesign.elements.push({
          id, type: 'image',
          x: 0, y: 0,
          w: Math.round(w), h: Math.round(h),
          z: this.currentDesign.elements.length + 1,
          url: url
        });
        this.renderEditor(containerEl);
        this.saveDesign();
      };
      img.onerror = () => {
        this.currentDesign.elements.push({
          id, type: 'image',
          x: 0, y: 0, w: 300, h: 200,
          z: this.currentDesign.elements.length + 1,
          url: url
        });
        this.renderEditor(containerEl);
        this.saveDesign();
      };
      img.src = url;
    },

    /**
     * Add video element
     */
    addVideoElement(id, containerEl) {
      const url = prompt('Nhập URL video (YouTube, Vimeo, hoặc link trực tiếp):', '');
      if (!url) return;
      
      this.currentDesign.elements.push({
        id, type: 'video',
        x: 0, y: 0,
        w: 480, h: 270,
        z: this.currentDesign.elements.length + 1,
        url: url.trim()
      });
      this.renderEditor(containerEl);
      this.saveDesign();
    },

    /**
     * Add geometry element
     */
    addGeometryElement(id, containerEl) {
      if (window.GeometryEditorModule && typeof window.GeometryEditorModule.open === 'function') {
        const self = this;
        window.GeometryEditorModule.open(function(dataUrl) {
          if (dataUrl) {
            self.currentDesign.elements.push({
              id, type: 'image',
              x: 0, y: 0,
              w: 300, h: 220,
              z: self.currentDesign.elements.length + 1,
              url: dataUrl
            });
            self.renderEditor(containerEl);
            self.saveDesign();
          }
        });
      } else {
        alert('Công cụ vẽ hình học chưa được tải.');
      }
    },

    /**
     * Add math element
     */
    addMathElement(id, containerEl) {
      if (window.MathFormulaModule && typeof window.MathFormulaModule.open === 'function') {
        const self = this;
        window.MathFormulaModule.open({
          onInsert: function(latex, imgUrl) {
            if (imgUrl) {
              self.currentDesign.elements.push({
                id, type: 'math',
                x: 0, y: 0,
                w: 200, h: 60,
                z: self.currentDesign.elements.length + 1,
                url: imgUrl,
                latex: latex
              });
              self.renderEditor(containerEl);
              self.saveDesign();
            }
          }
        });
      } else {
        alert('Công cụ công thức toán chưa được tải.');
      }
    },

    /**
     * Save design
     */
    saveDesign() {
      if (this.currentSlideIdx < 0) return;
      const slide = window.slides?.[this.currentSlideIdx];
      if (!slide) return;
      
      slide.questionDesign = JSON.parse(JSON.stringify(this.currentDesign));
      
      // Clear old fields
      delete slide.text;
      delete slide.url;
      
      if (typeof window.markDirty === 'function') {
        window.markDirty();
      }
    },

    /**
     * Get design
     */
    getDesign() {
      return this.currentDesign;
    }
  };

  // CSS
  const style = document.createElement('style');
  style.textContent = `
    .qce-content-area {
      position: relative;
      padding: 12px;
      padding-bottom: 24px;
      border: 2px dashed #cbd5e1;
      border-radius: 0 0 8px 8px;
      min-height: 150px;
      max-height: 600px;
      background: #fff;
      resize: vertical;
      overflow: auto;
    }
    
    .qce-content-area::-webkit-resizer {
      background: linear-gradient(135deg, transparent 40%, #6366f1 40%, #6366f1 60%, transparent 60%),
                  linear-gradient(135deg, transparent 60%, #6366f1 60%);
      width: 16px;
      height: 16px;
    }
    
    /* Resize handle indicator */
    .qce-resize-handle {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      height: 20px;
      background: linear-gradient(to bottom, transparent, rgba(99, 102, 241, 0.1));
      border-top: 1px dashed #cbd5e1;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: ns-resize;
      font-size: 10px;
      color: #6366f1;
    }
    
    .qce-resize-handle::before {
      content: '⋮⋮⋮';
      letter-spacing: 2px;
      transform: rotate(90deg);
      font-size: 12px;
    }
    
    .qce-empty-placeholder {
      position: absolute;
      inset: 0;
      bottom: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #94a3b8;
      font-size: 14px;
      pointer-events: none;
    }
    
    .qce-element {
      position: relative;
      margin-bottom: 12px;
    }
    
    .qce-element.qce-selected {
      outline: 2px solid #6366f1;
      outline-offset: 2px;
    }
    
    /* Rich Text */
    .qce-richtext-content {
      min-height: 40px;
      padding: 8px 12px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      background: #fff;
      font-size: 16px;
      line-height: 1.6;
      outline: none;
      transition: border-color 0.2s;
    }
    
    .qce-richtext-content:focus {
      border-color: #6366f1;
    }
    
    .qce-richtext-content:empty:before {
      content: attr(data-placeholder);
      color: #94a3b8;
    }
    
    /* Media */
    .qce-media {
      display: inline-block;
      position: relative;
      border: 2px solid transparent;
      border-radius: 6px;
      overflow: hidden;
      vertical-align: top;
      margin: 4px;
    }
    
    .qce-media.qce-selected {
      border-color: #6366f1;
    }
    
    .qce-media img,
    .qce-media video {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }
    
    /* Resize handles */
    .qce-resize-handles {
      display: none;
    }
    
    .qce-media.qce-selected .qce-resize-handles {
      display: block;
    }
    
    .qce-resize-handle {
      position: absolute;
      width: 12px;
      height: 12px;
      background: #6366f1;
      border: 2px solid #fff;
      border-radius: 2px;
      z-index: 10;
    }
    
    .qce-resize-se { bottom: -6px; right: -6px; cursor: se-resize; }
    .qce-resize-sw { bottom: -6px; left: -6px; cursor: sw-resize; }
    .qce-resize-ne { top: -6px; right: -6px; cursor: ne-resize; }
    .qce-resize-nw { top: -6px; left: -6px; cursor: nw-resize; }
    
    /* Delete button */
    .qce-delete-btn {
      position: absolute;
      top: 4px;
      right: 4px;
      width: 24px;
      height: 24px;
      background: rgba(239, 68, 68, 0.9);
      color: #fff;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-size: 16px;
      line-height: 1;
      opacity: 0;
      transition: opacity 0.2s;
      z-index: 11;
    }
    
    .qce-element:hover .qce-delete-btn,
    .qce-element.qce-selected .qce-delete-btn {
      opacity: 1;
    }
    
    .qce-delete-btn:hover {
      background: #dc2626;
    }
    
    /* Math */
    .qce-math {
      display: inline-block;
      padding: 8px;
      background: #f8fafc;
      border-radius: 6px;
      margin: 4px;
    }
    
    .qce-math img {
      max-width: 100%;
      height: auto;
    }
    
    /* Shape */
    .qce-shape {
      display: inline-block;
      margin: 4px;
      vertical-align: top;
    }
    
    /* Toolbar styles */
    .qce-toolbar {
      display: flex;
      gap: 6px;
      padding: 10px 12px;
      background: linear-gradient(to bottom, #f8fafc, #f1f5f9);
      border: 1px solid #e2e8f0;
      border-radius: 8px 8px 0 0;
      flex-wrap: wrap;
    }
    
    .qce-tool {
      padding: 6px 12px;
      background: #fff;
      border: 1px solid #d1d5db;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      color: #374151;
      transition: all 0.15s;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    
    .qce-tool:hover {
      background: #eff6ff;
      border-color: #6366f1;
      color: #4f46e5;
    }
    
    .qce-tool:active {
      transform: scale(0.97);
    }
    
    /* Height control */
    .qce-height-group {
      display: flex;
      align-items: center;
      margin-left: auto;
    }
    
    .qce-height-label {
      font-size: 12px;
      color: #64748b;
      display: flex;
      align-items: center;
      gap: 4px;
      cursor: default;
    }
    
    .qce-height-label input {
      padding: 4px 6px;
      border: 1px solid #d1d5db;
      border-radius: 4px;
      font-size: 12px;
      text-align: center;
    }
    
    .qce-height-label input:focus {
      border-color: #6366f1;
      outline: none;
    }
  `;
  document.head.appendChild(style);

  // Export
  window.QuestionContentEditor = QuestionContentEditor;

  // Auto-init
  const observer = new MutationObserver(function() {
    const canvas = document.getElementById('qceCanvas');
    if (canvas && !canvas.dataset.inited) {
      canvas.dataset.inited = 'true';
      const slideIdx = parseInt(canvas.dataset.slideIdx);
      if (!isNaN(slideIdx)) {
        QuestionContentEditor.init(canvas, slideIdx);
      }
    }
  });
  
  observer.observe(document.body, { childList: true, subtree: true });
})();
