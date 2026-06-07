/**
 * QuestionCanvas - Mini SlideInfor editor/renderer cho nội dung câu hỏi
 * Cho phép bố trí nội dung tự do giống slide
 * Khi hiển thị sẽ scale như hình ảnh để fit màn hình
 */
(function() {
  'use strict';

  // Kích thước chuẩn của canvas nội dung câu hỏi (16:9 nhỏ gọn)
  const CANVAS_WIDTH = 800;
  const CANVAS_HEIGHT = 450;

  const QuestionCanvas = {
    CANVAS_WIDTH,
    CANVAS_HEIGHT,

    /**
     * Tạo design mặc định cho nội dung câu hỏi
     */
    createDefaultDesign() {
      return {
        stage: { width: CANVAS_WIDTH, height: CANVAS_HEIGHT },
        background: { color: 'transparent' },
        elements: [],
        version: 1
      };
    },

    /**
     * Parse design từ slide.questionDesign hoặc slide.text
     * Backward compatible: nếu slide.text là string thì convert sang design
     */
    parseDesign(slide) {
      // Ưu tiên questionDesign
      if (slide.questionDesign && typeof slide.questionDesign === 'object') {
        return this.ensureDesign(slide.questionDesign);
      }
      
      // Fallback: convert text cũ thành design với 1 text element
      const text = String(slide.text || '').trim();
      if (!text) return null;

      const design = this.createDefaultDesign();
      design.elements = [{
        id: 'txt_legacy_1',
        type: 'text',
        x: 20,
        y: 20,
        w: CANVAS_WIDTH - 40,
        h: CANVAS_HEIGHT - 40,
        z: 1,
        html: text,
        style: {
          fontSize: 32,
          color: '#1e293b',
          align: 'left',
          bold: false
        }
      }];
      return design;
    },

    /**
     * Đảm bảo design có đủ các trường cần thiết
     */
    ensureDesign(design) {
      const d = design && typeof design === 'object' ? { ...design } : {};
      if (!d.stage) d.stage = { width: CANVAS_WIDTH, height: CANVAS_HEIGHT };
      if (!d.background) d.background = { color: 'transparent' };
      if (!Array.isArray(d.elements)) d.elements = [];
      return d;
    },

    /**
     * Render design thành HTML (read-only, scaled to fit)
     * @param {Object} design - questionDesign object
     * @param {Object} opts - { containerWidth, containerHeight, interactive }
     * @returns {string} HTML string
     */
    renderHtml(design, opts = {}) {
      if (!design) return '';
      
      const d = this.ensureDesign(design);
      
      // Kiểm tra xem có elements thực sự không (bỏ qua placeholder)
      const hasReal = (d.elements || []).some(el => {
        if (!el || !el.type) return false;
        if (el.id && el.id.includes('placeholder') && el.type !== 'image' && el.type !== 'video') return false;
        const t = el.type;
        if (t === 'text' || t === 'richtext') {
          const content = (el.html || el.text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
          if (!content) return false;
          if (/nhập.*nội.*dung/i.test(content) || /nhập.*câu.*hỏi/i.test(content)) return false;
          return true;
        }
        if (t === 'image') return el.url && !el.placeholder;
        if (t === 'video') return (el.url && el.url.trim()) || (el.embedHtml && el.embedHtml.trim());
        if (t === 'math') return el.latex && el.latex.trim();
        if (t === 'geometry') return el.url || el.svgData || el.points;
        if (t === 'shape') return el.url || el.svgData || el.shapeType;
        if (t === 'chart') return el.url || el.chartData;
        if (t === 'audio') return el.url && el.url.trim();
        return false;
      });
      
      // Nếu không có elements thực → trả về rỗng để fallback
      if (!hasReal) return '';
      
      const stageW = d.stage.width || CANVAS_WIDTH;
      const stageH = d.stage.height || CANVAS_HEIGHT;
      
      // Render bằng SlideInfor nếu có
      let innerHtml = '';
      if (window.SlideInfor && typeof window.SlideInfor.renderHtml === 'function') {
        // Convert elements sang pages format cho SlideInfor
        const slideInforDesign = {
          stage: d.stage,
          background: d.background,
          safeArea: { top: 0, bottom: 0 },
          pages: [{ elements: d.elements || [] }],
          activePage: 0
        };
        innerHtml = window.SlideInfor.renderHtml(slideInforDesign, { 
          mode: 'present',
          showSafeGuides: false,
          hideSafeGuides: true
        });
        
        // Nếu SlideInfor trả về rỗng hoặc không có nội dung thực, fallback sang renderSimple
        if (!innerHtml || !innerHtml.trim()) {
          innerHtml = this.renderSimple(d);
        }
      } else {
        // Fallback: render đơn giản
        innerHtml = this.renderSimple(d);
      }
      
      // Kiểm tra innerHtml có nội dung thực không
      const tmp = document.createElement('div');
      tmp.innerHTML = innerHtml;
      const hasContent = tmp.querySelector('img, video, iframe, svg, canvas, audio, .sli-math-content, .math-element, [data-latex]') || tmp.textContent.trim().length > 0;
      if (!hasContent) return '';

      // Wrap trong container có transform scale
      return `
        <div class="question-canvas-container" 
             data-stage-w="${stageW}" data-stage-h="${stageH}" style="position:relative; width:100%; overflow:hidden;">
          <div class="question-canvas-inner" 
               style="width:${stageW}px; height:${stageH}px; position:relative;">
            ${innerHtml}
          </div>
        </div>
      `;
    },

    /**
     * Render đơn giản khi không có SlideInfor
     */
    renderSimple(design) {
      const els = design.elements || [];
      const bg = design.background?.color || 'transparent';
      const esc = (s) => (s || '').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      
      let html = `<div style="width:100%; height:100%; background:${bg}; position:relative;">`;
      
      els.forEach(el => {
        if (!el || !el.type) return;
        // Skip text placeholder
        if (el.type === 'text' || el.type === 'richtext') {
          const content = (el.html || el.text || '').replace(/<[^>]*>/g, ' ').trim();
          if (!content || /nhập.*nội.*dung/i.test(content) || /nhập.*câu.*hỏi/i.test(content)) return;
        }
        
        const style = [
          `position:absolute`,
          `left:${el.x || 0}px`,
          `top:${el.y || 0}px`,
          `width:${el.w || 100}px`,
          `height:${el.h || 50}px`
        ].join(';');

        if (el.type === 'text' || el.type === 'richtext') {
          const textStyle = el.style || {};
          html += `<div style="${style}; font-size:${textStyle.fontSize || 24}px; color:${textStyle.color || '#000'};">${el.html || ''}</div>`;
        } else if (el.type === 'image' && el.url && !el.placeholder) {
          html += `<img src="${esc(el.url)}" style="${style}; object-fit:contain;" />`;
        } else if (el.type === 'video') {
          if (el.embedHtml) {
            let embed = el.embedHtml.replace(/width=["'][^"']*["']/gi, 'width="100%"').replace(/height=["'][^"']*["']/gi, 'height="100%"');
            html += `<div style="${style}; overflow:hidden;">${embed}</div>`;
          } else if (el.url) {
            html += `<video src="${esc(el.url)}" controls style="${style}; object-fit:contain;"></video>`;
          }
        } else if (el.type === 'math' && el.latex) {
          html += `<div style="${style}; display:flex; align-items:center; justify-content:center;" class="math-element" data-latex="${esc(el.latex)}">\\(${el.latex}\\)</div>`;
        } else if (el.type === 'geometry') {
          if (el.url) html += `<img src="${esc(el.url)}" style="${style}; object-fit:contain;" />`;
          else if (el.svgData) html += `<div style="${style}; overflow:hidden;">${el.svgData}</div>`;
        } else if (el.type === 'shape') {
          if (el.url) html += `<img src="${esc(el.url)}" style="${style}; object-fit:contain;" />`;
          else if (el.svgData) html += `<div style="${style}; overflow:hidden;">${el.svgData}</div>`;
        } else if (el.type === 'chart' && el.url) {
          html += `<img src="${esc(el.url)}" style="${style}; object-fit:contain;" />`;
        } else if (el.type === 'audio' && el.url) {
          html += `<audio src="${esc(el.url)}" controls style="${style};"></audio>`;
        }
      });
      
      html += '</div>';
      return html;
    },

    /**
     * Render vào host element và auto-scale
     */
    renderInto(hostEl, design, opts = {}) {
      if (!hostEl) return;
      
      const d = this.ensureDesign(design);
      hostEl.innerHTML = this.renderHtml(d, opts);
      
      // Auto-scale sau khi render
      requestAnimationFrame(() => {
        this.autoScale(hostEl);
      });
    },

    /**
     * Auto-scale canvas để fit container
     */
    autoScale(hostEl) {
      if (!hostEl) return;
      
      const container = hostEl.querySelector('.question-canvas-container');
      const inner = hostEl.querySelector('.question-canvas-inner');
      if (!container || !inner) return;

      const stageW = parseInt(container.dataset.stageW) || CANVAS_WIDTH;
      const stageH = parseInt(container.dataset.stageH) || CANVAS_HEIGHT;
      
      const containerW = container.offsetWidth || 400;
      const scale = containerW / stageW;

      container.style.width = '100%';
      container.style.position = 'relative';
      container.style.overflow = 'hidden';
      inner.style.position = 'absolute';
      inner.style.left = '0';
      inner.style.top = '0';
      inner.style.transformOrigin = 'top left';
      inner.style.transform = `scale(${scale})`;
      container.style.height = `${stageH * scale}px`;
    },

    /**
     * Mount auto-scale listener cho responsive
     */
    mountAutoScale(hostEl) {
      if (!hostEl) return;
      
      const doScale = () => this.autoScale(hostEl);
      
      // Scale ngay lập tức
      doScale();
      
      // Scale khi resize
      const resizeObserver = new ResizeObserver(doScale);
      const container = hostEl.querySelector('.question-canvas-container');
      if (container) {
        resizeObserver.observe(container);
      }
      
      // Cleanup function
      return () => resizeObserver.disconnect();
    },

    /**
     * Mở editor để chỉnh sửa questionDesign
     * @param {Object} design - Current design
     * @param {Function} onSave - Callback khi lưu
     */
    openEditor(design, onSave) {
      const d = design ? this.ensureDesign(design) : this.createDefaultDesign();
      
      // Tạo modal overlay
      const overlay = document.createElement('div');
      overlay.className = 'qcanvas-editor-overlay';
      overlay.innerHTML = `
        <div class="qcanvas-editor-modal">
          <div class="qcanvas-editor-header">
            <span class="qcanvas-editor-title">✏️ Chỉnh sửa nội dung câu hỏi</span>
            <div class="qcanvas-editor-actions">
              <button class="qcanvas-btn-save" title="Lưu">💾 Lưu</button>
              <button class="qcanvas-btn-close" title="Đóng">✕</button>
            </div>
          </div>
          <div class="qcanvas-editor-toolbar">
            <button class="qcanvas-tool" data-tool="text" title="Thêm văn bản">📝 Văn bản</button>
            <button class="qcanvas-tool" data-tool="image" title="Thêm hình ảnh">🖼️ Hình ảnh</button>
            <button class="qcanvas-tool" data-tool="shape" title="Thêm hình khối">⬜ Hình khối</button>
            <button class="qcanvas-tool" data-tool="geometry" title="Vẽ hình học">📐 Hình học</button>
            <button class="qcanvas-tool" data-tool="math" title="Công thức toán">∑ Công thức</button>
          </div>
          <div class="qcanvas-editor-canvas" id="qcanvasEditorCanvas">
            <div class="qcanvas-stage" id="qcanvasStage"></div>
          </div>
        </div>
      `;
      
      document.body.appendChild(overlay);
      
      // Inject styles nếu chưa có
      this.injectEditorStyles();
      
      // Khởi tạo SlideInfor editor trong stage
      const stage = overlay.querySelector('#qcanvasStage');
      let currentDesign = JSON.parse(JSON.stringify(d));
      
      // Render preview
      const renderPreview = () => {
        if (window.SlideInfor && typeof window.SlideInfor.renderHtml === 'function') {
          stage.innerHTML = window.SlideInfor.renderHtml(currentDesign, { mode: 'editor' });
        }
      };
      renderPreview();
      
      // Toolbar events
      overlay.querySelectorAll('.qcanvas-tool').forEach(btn => {
        btn.addEventListener('click', () => {
          const tool = btn.dataset.tool;
          this.addElement(currentDesign, tool, () => {
            renderPreview();
          });
        });
      });
      
      // Close
      const close = () => {
        overlay.remove();
      };
      
      overlay.querySelector('.qcanvas-btn-close').addEventListener('click', close);
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) close();
      });
      
      // Save
      overlay.querySelector('.qcanvas-btn-save').addEventListener('click', () => {
        if (typeof onSave === 'function') {
          onSave(currentDesign);
        }
        close();
      });
    },

    /**
     * Thêm element vào design
     */
    addElement(design, type, callback) {
      const id = `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const cx = (design.stage.width / 2) - 100;
      const cy = (design.stage.height / 2) - 50;
      
      let el = null;
      
      switch (type) {
        case 'text':
          el = {
            id, type: 'text',
            x: cx, y: cy, w: 300, h: 100, z: design.elements.length + 1,
            html: 'Nhập văn bản...',
            style: { fontSize: 28, color: '#1e293b', align: 'center', bold: false }
          };
          break;
          
        case 'image':
          // Mở file picker
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = 'image/*';
          input.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            
            // Upload và lấy URL
            const url = await this.uploadImage(file);
            if (url) {
              design.elements.push({
                id, type: 'image',
                x: cx, y: cy, w: 200, h: 150, z: design.elements.length + 1,
                url
              });
              if (callback) callback();
            }
          };
          input.click();
          return; // Không thêm ngay, chờ upload
          
        case 'shape':
          el = {
            id, type: 'shape',
            x: cx, y: cy, w: 150, h: 100, z: design.elements.length + 1,
            shapeType: 'rect',
            style: { fill: '#3b82f6', stroke: '#1e40af', strokeWidth: 2 }
          };
          break;
          
        case 'geometry':
          if (window.GeometryEditorModule && typeof window.GeometryEditorModule.open === 'function') {
            window.GeometryEditorModule.open((dataUrl) => {
              if (dataUrl) {
                design.elements.push({
                  id, type: 'image',
                  x: cx, y: cy, w: 300, h: 200, z: design.elements.length + 1,
                  url: dataUrl
                });
                if (callback) callback();
              }
            });
          }
          return;
          
        case 'math':
          if (window.MathFormulaModule && typeof window.MathFormulaModule.open === 'function') {
            window.MathFormulaModule.open({
              onInsert: (latex, imgUrl) => {
                if (imgUrl) {
                  design.elements.push({
                    id, type: 'image',
                    x: cx, y: cy, w: 200, h: 60, z: design.elements.length + 1,
                    url: imgUrl
                  });
                  if (callback) callback();
                }
              }
            });
          }
          return;
      }
      
      if (el) {
        design.elements.push(el);
        if (callback) callback();
      }
    },

    /**
     * Upload image file
     */
    async uploadImage(file) {
      try {
        const reader = new FileReader();
        return new Promise((resolve) => {
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(file);
        });
      } catch {
        return null;
      }
    },

    /**
     * Inject editor styles
     */
    injectEditorStyles() {
      if (document.getElementById('qcanvas-editor-styles')) return;
      
      const style = document.createElement('style');
      style.id = 'qcanvas-editor-styles';
      style.textContent = `
        .qcanvas-editor-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.7);
          z-index: 99999;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .qcanvas-editor-modal {
          background: #1e293b;
          border-radius: 12px;
          width: 90vw;
          max-width: 1000px;
          max-height: 90vh;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          box-shadow: 0 20px 60px rgba(0,0,0,0.5);
        }
        .qcanvas-editor-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 12px 16px;
          background: #0f172a;
          border-bottom: 1px solid #334155;
        }
        .qcanvas-editor-title {
          font-size: 16px;
          font-weight: 600;
          color: #f1f5f9;
        }
        .qcanvas-editor-actions {
          display: flex;
          gap: 8px;
        }
        .qcanvas-btn-save {
          padding: 6px 16px;
          background: #22c55e;
          color: white;
          border: none;
          border-radius: 6px;
          cursor: pointer;
          font-weight: 500;
        }
        .qcanvas-btn-save:hover { background: #16a34a; }
        .qcanvas-btn-close {
          padding: 6px 12px;
          background: #475569;
          color: white;
          border: none;
          border-radius: 6px;
          cursor: pointer;
        }
        .qcanvas-btn-close:hover { background: #64748b; }
        .qcanvas-editor-toolbar {
          display: flex;
          gap: 8px;
          padding: 10px 16px;
          background: #334155;
          border-bottom: 1px solid #475569;
          flex-wrap: wrap;
        }
        .qcanvas-tool {
          padding: 6px 12px;
          background: #475569;
          color: #e2e8f0;
          border: none;
          border-radius: 6px;
          cursor: pointer;
          font-size: 13px;
        }
        .qcanvas-tool:hover { background: #64748b; }
        .qcanvas-editor-canvas {
          flex: 1;
          overflow: auto;
          padding: 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #0f172a;
        }
        .qcanvas-stage {
          width: ${CANVAS_WIDTH}px;
          height: ${CANVAS_HEIGHT}px;
          background: white;
          border-radius: 8px;
          box-shadow: 0 4px 20px rgba(0,0,0,0.3);
          position: relative;
          overflow: hidden;
        }
      `;
      document.head.appendChild(style);
    }
  };

  // Export
  window.QuestionCanvas = QuestionCanvas;
})();
