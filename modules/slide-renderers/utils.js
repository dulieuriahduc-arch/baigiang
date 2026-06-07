/**
 * Slide Renderers - Utilities
 * Các hàm tiện ích dùng chung cho tất cả renderers
 */
(function() {
  'use strict';

  // Tiêu đề mặc định theo loại câu hỏi
  const defaultTitles = {
    'choice': 'Trắc nghiệm: Chọn 1 đáp án đúng nhất',
    'multiple': 'Nhiều đáp án: Chọn tất cả các đáp án đúng',
    'boolean': 'Đúng/Sai: Xác định phát biểu đúng hay sai',
    'fill': 'Điền từ: Điền từ còn thiếu vào chỗ trống',
    'fillkeotha': 'Kéo thả: Kéo từ vào chỗ trống phù hợp',
    'sort': 'Sắp xếp: Kéo để sắp xếp theo thứ tự đúng',
    'sapxepcau': 'Sắp xếp câu: Kéo để sắp xếp các từ thành câu hoàn chỉnh',
    'ghepnoi': 'Ghép nối: Kéo thả để ghép các cặp tương ứng',
    'quantam': 'Quan tâm: Nhập từ khóa bạn quan tâm',
    'binhchonsao': 'Bình chọn: Chọn số sao để đánh giá',
    'essay': 'Tự luận: Viết câu trả lời của bạn',
    'upload': 'Nộp file: Tải lên bài làm của bạn',
    'mindmap': 'Bản đồ tư duy: Xây dựng sơ đồ tư duy'
  };

  const SlideRenderUtils = {
    /**
     * Lấy tiêu đề mặc định theo loại câu hỏi
     * @param {string} type - Loại câu hỏi
     * @returns {string} - Tiêu đề mặc định
     */
    getDefaultTitle(type) {
      return defaultTitles[type] || 'Câu hỏi';
    },

    /**
     * Kiểm tra HTML có chứa real content hay không (không chỉ là wrapper rỗng)
     * @param {string} html - HTML string
     * @returns {boolean} - true nếu có nội dung thực
     */
    hasRealContent(html) {
      if (!html || !html.trim()) return false;
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      // Có hình ảnh, video, iframe, svg, canvas?
      if (tmp.querySelector('img, video, iframe, svg, canvas')) return true;
      // Có text thực sự?
      const text = tmp.textContent.trim();
      return text.length > 0;
    },

    /**
     * Render tiêu đề câu hỏi với fallback mặc định (style mờ)
     * @param {Object} slide - Slide object
     * @returns {string} - HTML tiêu đề
     */
    renderTitle(slide) {
      const type = slide?.type || 'choice';
      const userTitle = String(slide?.title || '').trim();
      if (userTitle) {
        return `<div class="question-title">${this.escapeHtml(userTitle)}</div>`;
      }
      const defaultTitle = this.getDefaultTitle(type);
      return `<div class="question-title default-hint">${this.escapeHtml(defaultTitle)}</div>`;
    },

    /**
     * Escape HTML để tránh XSS
     */
    escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    triggerCelebrationFx(targetEl, intensity) {
      if (!targetEl || typeof targetEl.getBoundingClientRect !== 'function') return;
      if (!window.CelebrationFx || typeof window.CelebrationFx.burstAt !== 'function') return;

      const rect = targetEl.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const count = intensity === 'strong' ? 70 : intensity === 'soft' ? 26 : 42;
      const durationMs = intensity === 'strong' ? 1400 : intensity === 'soft' ? 800 : 1100;

      window.CelebrationFx.burstAt(x, y, { count: count, durationMs: durationMs });
    },

    /**
     * Render rich text - cho phép HTML an toàn (img, br, b, i, u, span, div, a, katex, etc.)
     * Chỉ sanitize các tag nguy hiểm như script, iframe, object, embed
     * @param {string} html - HTML string
     * @returns {string} - Safe HTML string
     */
    renderRichText(html) {
      const s = String(html ?? '');
      if (!s) return '';
      // Remove dangerous tags but keep safe ones
      return s
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
        .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, '')
        .replace(/<embed\b[^>]*>/gi, '')
        .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '')
        .replace(/javascript:/gi, '');
    },

    /**
     * Render nội dung câu hỏi từ questionDesign hoặc text
     * Nếu có questionDesign -> render như mini slide (scaled)
     * Nếu chỉ có text -> render rich text
     * @param {Object} slide - Slide object
     * @param {Object} opts - Options: { mode: 'student'|'teacher', slideNumber }
     * @returns {string} - HTML string
     */
    renderQuestionContent(slide, opts = {}) {
      if (!slide) return '';
      
      let html = '';
      
      // Ưu tiên questionDesign (mini slide) - CHỈ nếu có elements thực sự
      if (slide.questionDesign && typeof slide.questionDesign === 'object') {
        const els = slide.questionDesign.elements;
        if (els && Array.isArray(els) && els.length > 0) {
          html += this.renderQuestionDesign(slide.questionDesign, slide, opts);
        }
      }
      
      // Text đơn thuần (CHỈ slide.text, không dùng title vì title đã render riêng)
      const text = slide.text || '';
      if (text && !html) {
        // Cho loại fill/fillkeotha, parse blanks từ text (format cũ dùng _)
        if (slide.type === 'fill' || slide.type === 'fillkeotha') {
          html += this.renderTextWithBlanks(text, slide, opts);
        } else {
          html += `<div class="question-text">${this.renderRichText(text)}</div>`;
        }
      }
      
      // Render media từ Question Content Editor (QCE)
      // questionImage
      if (slide.questionImage) {
        const images = Array.isArray(slide.questionImage) ? slide.questionImage : [slide.questionImage];
        images.forEach(imgUrl => {
          if (imgUrl && typeof imgUrl === 'string') {
            html += `<div class="qce-media"><img src="${this.escapeHtml(imgUrl)}" style="max-width:100%; max-height:300px; object-fit:contain;" /></div>`;
          }
        });
      }
      
      // questionVideo
      if (slide.questionVideo) {
        if (slide.questionVideo.embedHtml) {
          let embedHtml = slide.questionVideo.embedHtml.replace(/width=["'][^"']*["']/gi, 'width="100%"').replace(/height=["'][^"']*["']/gi, 'height="315"');
          html += `<div class="qce-media qce-video">${embedHtml}</div>`;
        } else if (typeof slide.questionVideo === 'string') {
          const ytMatch = slide.questionVideo.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
          if (ytMatch) {
            html += `<div class="qce-media qce-video"><iframe src="https://www.youtube.com/embed/${ytMatch[1]}" style="width:100%; height:315px; border:none;" allowfullscreen></iframe></div>`;
          } else {
            html += `<div class="qce-media"><video src="${this.escapeHtml(slide.questionVideo)}" controls style="max-width:100%;"></video></div>`;
          }
        }
      }
      
      // questionGeometry (dataUrl)
      if (slide.questionGeometry && String(slide.questionGeometry).startsWith('data:image/')) {
        html += `<div class="qce-media qce-geometry"><img src="${slide.questionGeometry}" style="max-width:100%; max-height:250px; object-fit:contain;" /></div>`;
      }
      
      // questionLatex
      if (slide.questionLatex) {
        const latex = this.escapeHtml(slide.questionLatex);
        html += `<div class="qce-math math-element" data-latex="${latex}" style="font-size:24px; text-align:center; padding:10px;">\\(${latex}\\)</div>`;
      }
      
      return html;
    },

    /**
     * Render text có blanks (format cũ dùng dấu _)
     */
    renderTextWithBlanks(text, slide, opts = {}) {
      const mode = opts.mode || 'student';
      const slideNumber = opts.slideNumber || 1;
      const isFillKeoTha = slide.type === 'fillkeotha';
      
      // Parse blanks từ dấu gạch dưới (2+ liên tiếp hoặc đơn lẻ có khoảng trắng quanh)
      const parts = String(text).split(/_{2,}|(?<=\s)_(?=\s)/g);
      if (parts.length <= 1) {
        return `<div class="question-text">${this.renderRichText(text)}</div>`;
      }
      
      let html = '<div class="question-text-blanks">';
      let blankIdx = 0;
      parts.forEach((part, i) => {
        html += this.renderRichText(part);
        if (i < parts.length - 1) {
          if (mode === 'student') {
            if (isFillKeoTha) {
              html += `<span class="fill-slot" data-blank-index="${blankIdx}" data-slide="${slideNumber}"></span>`;
            } else {
              html += `<input type="text" class="fill-input-inline" name="fill${slideNumber}_${blankIdx}" data-slide="${slideNumber}" data-blank-index="${blankIdx}" placeholder="..." autocomplete="off">`;
            }
          } else {
            html += `<span class="fill-slot preview" data-blank-index="${blankIdx}"></span>`;
          }
          blankIdx++;
        }
      });
      html += '</div>';
      return html;
    },

    /**
     * Render questionDesign thành HTML có scale
     * Xử lý qce-blank cho fill/fillkeotha
     */
    renderQuestionDesign(design, slide, opts = {}) {
      if (!design) return '';
      
      // Kiểm tra có elements thực sự không
      const elements = design.elements;
      if (!elements || !Array.isArray(elements) || elements.length === 0) {
        return '';
      }
      
      // Kiểm tra xem có element nào có nội dung thực không (bỏ qua placeholder/template)
      const hasRealContent = elements.some(el => {
        // Bỏ qua element có id chứa "placeholder"
        if (el.id && el.id.includes('placeholder')) return false;
        
        if (el.type === 'text' || el.type === 'richtext') {
          // Strip HTML và normalize whitespace
          const content = (el.html || el.text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
          if (!content || content.length === 0) return false;
          const lower = content.toLowerCase();
          // Dùng regex để match linh hoạt hơn (có thể có space/ký tự thừa giữa các từ)
          if (/nhập.*nội.*dung/i.test(lower) || 
              /nhập.*câu.*hỏi/i.test(lower) || 
              /nội.*dung.*câu.*hỏi/i.test(lower) || 
              /^tiêu\s*đề$/i.test(lower) ||
              /nội.*dung.*(trái|phải)/i.test(lower)) {
            return false;
          }
          return true;
        }
        if (el.type === 'image') {
          // Bỏ qua placeholder images
          if (el.placeholder) return false;
          if (!el.url) return false;
          // Tăng ngưỡng để filter placeholder images (thường là icon nhỏ)
          if (el.url.startsWith('data:') && el.url.length < 5000) return false;
          return true;
        }
        // Video - chỉ có nội dung thực nếu có url hoặc embedHtml thực
        if (el.type === 'video') {
          if (el.url && el.url.trim()) return true;
          if (el.embedHtml && el.embedHtml.trim()) return true;
          return false;
        }
        // Math - chỉ có nội dung thực nếu có latex
        if (el.type === 'math') {
          if (el.latex && el.latex.trim()) return true;
          return false;
        }
        // Geometry/Shape - chỉ có nội dung thực nếu có url hoặc không phải placeholder
        if (el.type === 'geometry' || el.type === 'shape') {
          if (el.editorOnly) return false;
          if (el.url && el.url.trim()) return true;
          return false;
        }
        // Các loại khác - mặc định không có nội dung (an toàn hơn)
        return false;
      });
      
      if (!hasRealContent) return '';
      
      const mode = opts.mode || 'student';
      const slideNumber = opts.slideNumber || 1;
      const isFill = slide && (slide.type === 'fill' || slide.type === 'fillkeotha');
      const isFillKeoTha = slide && slide.type === 'fillkeotha';
      
      const QC = window.QuestionCanvas;
      if (QC && typeof QC.renderHtml === 'function') {
        let html = QC.renderHtml(design);
        // Sau khi render, thay thế qce-blank thành fill-slot cho student
        if (isFill && mode === 'student') {
          html = this.convertBlanksForStudent(html, slideNumber, isFillKeoTha);
        }
        return html;
      }
      
      // Fallback nếu QuestionCanvas chưa load
      const stageW = design.stage?.width || 960;
      const stageH = design.stage?.height || 280;
      const bg = design.background?.color || 'transparent';
      const els = design.elements || [];
      
      let blankIdx = 0;
      let elementsHtml = '';
      els.forEach(el => {
        // Skip placeholder text
        if (el.type === 'text' || el.type === 'richtext') {
          const content = (el.html || el.text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
          if (!content) return;
          if (/nhập.*nội.*dung/i.test(content) || /nhập.*câu.*hỏi/i.test(content)) return;
        }
        
        const style = `position:absolute; left:${el.x || 0}px; top:${el.y || 0}px; width:${el.w || 100}px; height:${el.h || 50}px;`;
        if (el.type === 'text' || el.type === 'richtext') {
          const ts = el.style || {};
          let content = el.html || '';
          
          // Xử lý qce-blank cho fill/fillkeotha
          if (isFill && content.includes('qce-blank')) {
            content = this.convertBlanksInHtml(content, slideNumber, isFillKeoTha, mode, () => blankIdx++);
          }
          
          elementsHtml += `<div style="${style} font-size:${ts.fontSize || 22}px; color:${ts.color || '#1e293b'}; text-align:${ts.align || 'left'}; overflow:hidden; padding:4px;">${content}</div>`;
        } else if (el.type === 'image') {
          const url = this.escapeHtml(el.url || '');
          if (url && !el.placeholder) {
            elementsHtml += `<img src="${url}" style="${style} object-fit:contain; cursor:zoom-in;" class="qd-zoomable" data-zoom-url="${url}" onclick="window.SlideRendererUtils?.openLightbox?.(this)" />`;
          }
        } else if (el.type === 'video') {
          if (el.embedHtml) {
            elementsHtml += `<div style="${style} cursor:pointer;" class="qd-video-wrap" onclick="window.SlideRendererUtils?.openVideoLightbox?.(this)">${el.embedHtml}</div>`;
          } else if (el.url) {
            elementsHtml += `<video src="${this.escapeHtml(el.url)}" style="${style} object-fit:contain; cursor:pointer;" controls class="qd-zoomable" onclick="window.SlideRendererUtils?.openVideoLightbox?.(this)"></video>`;
          }
        }
      });
      
      // Chỉ return wrapper nếu có elements thực
      if (!elementsHtml.trim()) return '';
      
      return `
        <div class="question-canvas-container" data-stage-w="${stageW}" data-stage-h="${stageH}">
          <div class="question-canvas-inner" style="width:${stageW}px; height:${stageH}px; position:relative;">
            <div style="width:100%; height:100%; background:${bg}; position:relative;">
              ${elementsHtml}
            </div>
          </div>
        </div>
      `;
    },

    /**
     * Convert blanks trong HTML string cho student view
     */
    convertBlanksForStudent(html, slideNumber, isFillKeoTha) {
      const div = document.createElement('div');
      div.innerHTML = html;
      let blankIdx = 0;
      div.querySelectorAll('.qce-blank').forEach(blank => {
        const idx = blankIdx++;
        if (isFillKeoTha) {
          const slot = document.createElement('span');
          slot.className = 'fill-slot';
          slot.dataset.blankIndex = idx;
          slot.dataset.slide = slideNumber;
          blank.replaceWith(slot);
        } else {
          const input = document.createElement('input');
          input.type = 'text';
          input.className = 'fill-input-inline';
          input.name = `fill${slideNumber}_${idx}`;
          input.dataset.slide = slideNumber;
          input.dataset.blankIndex = idx;
          input.placeholder = '...';
          input.autocomplete = 'off';
          blank.replaceWith(input);
        }
      });
      return div.innerHTML;
    },

    /**
     * Convert blanks trong HTML element string
     */
    convertBlanksInHtml(html, slideNumber, isFillKeoTha, mode, getNextIdx) {
      if (mode !== 'student') {
        // Teacher preview: chỉ thay style
        return html.replace(/<span class="qce-blank"[^>]*data-answer="([^"]*)"[^>]*>[^<]*<\/span>/gi, 
          '<span class="fill-slot preview">$1</span>');
      }
      
      // Student: thay thành input hoặc fill-slot
      const div = document.createElement('div');
      div.innerHTML = html;
      div.querySelectorAll('.qce-blank').forEach(blank => {
        const idx = getNextIdx();
        if (isFillKeoTha) {
          const slot = document.createElement('span');
          slot.className = 'fill-slot';
          slot.dataset.blankIndex = idx;
          slot.dataset.slide = slideNumber;
          blank.replaceWith(slot);
        } else {
          const input = document.createElement('input');
          input.type = 'text';
          input.className = 'fill-input-inline';
          input.name = `fill${slideNumber}_${idx}`;
          input.dataset.slide = slideNumber;
          input.dataset.blankIndex = idx;
          input.placeholder = '...';
          input.autocomplete = 'off';
          blank.replaceWith(input);
        }
      });
      return div.innerHTML;
    },

    /**
     * Đếm số blanks trong questionDesign
     */
    countBlanksInDesign(design) {
      if (!design || !design.elements) return 0;
      let count = 0;
      design.elements.forEach(el => {
        if ((el.type === 'text' || el.type === 'richtext') && el.html) {
          const matches = el.html.match(/class="qce-blank"/g);
          if (matches) count += matches.length;
        }
      });
      return count;
    },

    /**
     * Lấy danh sách đáp án từ blanks trong questionDesign
     */
    getAnswersFromDesign(design) {
      if (!design || !design.elements) return [];
      const answers = [];
      design.elements.forEach(el => {
        if ((el.type === 'text' || el.type === 'richtext') && el.html) {
          const div = document.createElement('div');
          div.innerHTML = el.html;
          div.querySelectorAll('.qce-blank').forEach(b => {
            const ans = b.dataset?.answer || b.getAttribute('data-answer') || '';
            if (ans) answers.push(ans);
          });
        }
      });
      return answers;
    },

    /**
     * Mở lightbox phóng to ảnh
     */
    openLightbox(imgEl) {
      if (!imgEl) return;
      const url = imgEl.dataset.zoomUrl || imgEl.src;
      if (!url) return;
      
      // Đóng lightbox cũ nếu có
      document.querySelectorAll('.qd-lightbox').forEach(lb => lb.remove());
      
      const lightbox = document.createElement('div');
      lightbox.className = 'qd-lightbox';
      lightbox.innerHTML = `
        <div class="qd-lightbox-backdrop"></div>
        <div class="qd-lightbox-content">
          <img src="${url}" style="max-width:90vw; max-height:90vh; object-fit:contain; border-radius:8px; box-shadow:0 8px 32px rgba(0,0,0,0.3);" />
          <button class="qd-lightbox-close">✕</button>
        </div>
      `;
      
      document.body.appendChild(lightbox);
      
      // Close handlers
      lightbox.querySelector('.qd-lightbox-backdrop').onclick = () => lightbox.remove();
      lightbox.querySelector('.qd-lightbox-close').onclick = () => lightbox.remove();
      document.addEventListener('keydown', function closeOnEsc(e) {
        if (e.key === 'Escape') {
          lightbox.remove();
          document.removeEventListener('keydown', closeOnEsc);
        }
      });
    },

    /**
     * Mở lightbox phóng to video
     */
    openVideoLightbox(videoEl) {
      if (!videoEl) return;
      
      // Đóng lightbox cũ nếu có
      document.querySelectorAll('.qd-lightbox').forEach(lb => lb.remove());
      
      let videoHtml = '';
      if (videoEl.tagName === 'VIDEO') {
        videoHtml = `<video src="${videoEl.src}" style="max-width:90vw; max-height:85vh;" controls autoplay></video>`;
      } else {
        // YouTube iframe
        const iframe = videoEl.querySelector('iframe');
        if (iframe) {
          let src = iframe.src;
          if (!src.includes('autoplay=1')) {
            src += (src.includes('?') ? '&' : '?') + 'autoplay=1';
          }
          videoHtml = `<iframe src="${src}" style="width:80vw; height:45vw; max-height:80vh;" frameborder="0" allowfullscreen></iframe>`;
        }
      }
      
      if (!videoHtml) return;
      
      const lightbox = document.createElement('div');
      lightbox.className = 'qd-lightbox';
      lightbox.innerHTML = `
        <div class="qd-lightbox-backdrop"></div>
        <div class="qd-lightbox-content">
          ${videoHtml}
          <button class="qd-lightbox-close">✕</button>
        </div>
      `;
      
      document.body.appendChild(lightbox);
      
      // Close handlers
      lightbox.querySelector('.qd-lightbox-backdrop').onclick = () => lightbox.remove();
      lightbox.querySelector('.qd-lightbox-close').onclick = () => lightbox.remove();
      document.addEventListener('keydown', function closeOnEsc(e) {
        if (e.key === 'Escape') {
          lightbox.remove();
          document.removeEventListener('keydown', closeOnEsc);
        }
      });
    },

    /**
     * Mount auto-scale cho tất cả question-canvas-container trong host
     * Scale fit vào container, căn giữa nội dung
     */
    mountQuestionCanvasScale(hostEl) {
      if (!hostEl) return;
      const containers = hostEl.querySelectorAll('.question-canvas-container');
      containers.forEach(container => {
        const inner = container.querySelector('.question-canvas-inner');
        if (!inner) return;
        
        const doScale = () => {
          const stageW = parseInt(container.dataset.stageW) || 800;
          const stageH = parseInt(container.dataset.stageH) || 450;
          
          // Lấy kích thước từ parent hoặc fallback lên các container cha
          let parent = container.parentElement;
          let parentW = parent ? parent.clientWidth - 32 : 0;
          let parentH = parent ? parent.clientHeight - 32 : 0;
          
          // Nếu parent không có size, thử tìm slide-content hoặc slide-host
          if (parentW <= 50 || parentH <= 50) {
            const slideContent = container.closest('.slide-content') || container.closest('.slide-host') || container.closest('.slide');
            if (slideContent) {
              parentW = slideContent.clientWidth - 32;
              // Lấy tối đa 60% chiều cao cho cột nội dung
              parentH = (slideContent.clientHeight * 0.8) - 100;
            }
          }
          
          // Fallback cuối cùng
          if (parentW <= 50) parentW = Math.min(window.innerWidth * 0.55, 800);
          if (parentH <= 50) parentH = Math.min(window.innerHeight * 0.6, 500);
          
          // Scale theo cả width và height để fit
          const scaleW = parentW / stageW;
          const scaleH = parentH / stageH;
          const scale = Math.min(scaleW, scaleH, 1);
          
          if (scale > 0.1) {
            inner.style.transform = `scale(${scale})`;
            inner.style.transformOrigin = 'center center';
            
            // Set size cho container (đã scaled)
            const scaledW = stageW * scale;
            const scaledH = stageH * scale;
            container.style.width = `${scaledW}px`;
            container.style.height = `${scaledH}px`;
          }
        };
        
        // Delay để DOM sẵn sàng - chạy nhiều lần để đảm bảo
        requestAnimationFrame(() => {
          doScale();
          setTimeout(doScale, 100);
          setTimeout(doScale, 300);
          
          // ResizeObserver để scale khi parent thay đổi kích thước
          try {
            const parent = container.parentElement;
            if (parent) {
              const ro = new ResizeObserver(() => requestAnimationFrame(doScale));
              ro.observe(parent);
            }
          } catch {}
        });
      });
    },

    /**
     * Normalize options từ nhiều định dạng khác nhau
     * @param {string|array} input - Options dạng array hoặc string phân cách
     * @returns {string[]} - Mảng options đã chuẩn hóa
     */
    normalizeOptions(input) {
      if (Array.isArray(input)) {
        return input.map(x => String(x ?? '').trim()).filter(Boolean);
      }
      const s = String(input ?? '').trim();
      if (!s) return [];
      return s.split(/\r?\n|\s*;\s*|\s*,\s*/g).map(x => x.trim()).filter(Boolean);
    },

    /**
     * Chuyển đổi đường dẫn local thành URL
     */
    convertLocalPath(path) {
      if (!path) return '';
      let p = String(path);
      if (/^https?:\/\//i.test(p)) return p;
      if (/^data:/i.test(p)) return p;
      p = p.replace(/\\/g, '/');
      if (!p.startsWith('/') && !p.startsWith('data/')) {
        p = 'data/' + p;
      }
      return p;
    },

    /**
     * Render media (image, video, audio, youtube, pdf)
     * @param {string} url - URL của media
     * @param {number} maxWidth - Chiều rộng tối đa (px)
     * @returns {string} - HTML string
     */
    renderMedia(url, maxWidth) {
      if (!url) return '';
      const src = this.convertLocalPath(url);
      const lower = src.toLowerCase();
      const mw = maxWidth || 500;

      // YouTube
      const ytMatch = src.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
      if (ytMatch) {
        return `<iframe src="https://www.youtube.com/embed/${ytMatch[1]}" style="width:100%; max-width:${mw}px; aspect-ratio:16/9; border:0; border-radius:12px;" allowfullscreen></iframe>`;
      }

      // Video
      if (/\.(mp4|webm|ogg|mov)$/i.test(lower)) {
        return `<video src="${this.escapeHtml(src)}" controls style="max-width:100%; max-height:400px; border-radius:12px;"></video>`;
      }

      // Audio
      if (/\.(mp3|wav|ogg|m4a)$/i.test(lower)) {
        return `<audio src="${this.escapeHtml(src)}" controls style="width:100%; max-width:${mw}px;"></audio>`;
      }

      // Image
      if (/\.(jpg|jpeg|png|gif|webp|svg|bmp)$/i.test(lower)) {
        return `<img src="${this.escapeHtml(src)}" alt="" style="max-width:100%; max-height:500px; border-radius:12px; object-fit:contain;" onerror="this.style.display='none'">`;
      }

      // PDF
      if (/\.pdf$/i.test(lower)) {
        return `<iframe src="${this.escapeHtml(src)}" style="width:100%; height:500px; border:none; border-radius:8px;"></iframe>`;
      }

      // Default: link
      return `<a href="${this.escapeHtml(src)}" target="_blank" style="color:#60a5fa;">${this.escapeHtml(src.substring(0, 50))}...</a>`;
    },

    /**
     * Tạo ID duy nhất
     */
    uid(prefix) {
      return `${prefix || 'id'}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    },

    /**
     * Shuffle array (Fisher-Yates)
     */
    shuffle(arr) {
      const result = [...arr];
      for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
      }
      return result;
    },

    /**
     * Lấy chữ cái option (A, B, C, D...)
     */
    getOptionLetter(index) {
      return String.fromCharCode(65 + index);
    },

    /**
     * Render nội dung option (hỗ trợ ảnh, emoji, text, HTML)
     * Format:
     * - Text thuần: "Đáp án A"
     * - Emoji: "🍎 Táo"
     * - Ảnh: "[img]url.jpg" hoặc {text: "Mô tả", image: "url.jpg"}
     * - HTML: "<b>Bold</b>" (nếu chứa tag HTML)
     * @param {string|object} option - Nội dung option
     * @param {number} maxImgHeight - Chiều cao tối đa ảnh (px)
     * @returns {string} HTML string
     */
    renderOption(option, maxImgHeight = 60) {
      if (!option) return '';
      
      // Object format: { text: "...", image: "..." }
      if (typeof option === 'object') {
        const text = option.text || option.label || '';
        const img = option.image || option.img || option.url || '';
        
        if (img) {
          const src = this.convertLocalPath(img);
          return `
            <span class="option-with-image">
              <img src="${this.escapeHtml(src)}" alt="" style="max-height:${maxImgHeight}px; border-radius:6px; vertical-align:middle;">
              ${text ? `<span class="option-label">${this.escapeHtml(text)}</span>` : ''}
            </span>`;
        }
        return this.escapeHtml(text);
      }
      
      const str = String(option);
      
      // Check [img]url format
      const imgMatch = str.match(/^\[img\](.+)$/i);
      if (imgMatch) {
        const src = this.convertLocalPath(imgMatch[1].trim());
        return `<img src="${this.escapeHtml(src)}" alt="" style="max-height:${maxImgHeight}px; border-radius:6px; vertical-align:middle;">`;
      }
      
      // Check if contains HTML tags (for advanced users)
      if (/<[a-z][\s\S]*>/i.test(str)) {
        // Sanitize basic XSS but allow safe tags
        return str.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
      }
      
      // Plain text (may contain emoji)
      return this.escapeHtml(str);
    },

    /**
     * Kiểm tra option có phải là ảnh không
     */
    isImageOption(option) {
      if (!option) return false;
      if (typeof option === 'object' && (option.image || option.img || option.url)) return true;
      if (typeof option === 'string' && /\[img\]/i.test(option)) return true;
      return false;
    },

    /**
     * Parse option để tách text và image
     */
    parseOptionImage(option) {
      if (window.OptionImageHelper?.parseOption) {
        return window.OptionImageHelper.parseOption(option);
      }
      // Fallback
      if (!option) return { text: '', image: '' };
      if (typeof option === 'object') {
        return {
          text: String(option.text || option.label || '').trim(),
          image: String(option.image || option.img || option.url || '').trim()
        };
      }
      const str = String(option);
      const imgMatch = str.match(/\[img\](.+?)(?:\s|$)/i);
      if (imgMatch) {
        const img = imgMatch[1].trim();
        const text = str.replace(/\[img\].+?(?:\s|$)/i, '').trim();
        return { text, image: img };
      }
      return { text: str.trim(), image: '' };
    },

    /**
     * Render option với hình ảnh thu nhỏ, có thể bấm phóng to
     */
    renderOptionWithImage(option, maxImgHeight = 48) {
      const { text, image } = this.parseOptionImage(option);
      
      let imgHtml = '';
      if (image) {
        const src = this.convertLocalPath(image);
        imgHtml = `<img src="${this.escapeHtml(src)}" class="option-thumb" alt="" 
          style="max-height:${maxImgHeight}px; max-width:80px; border-radius:4px; 
          object-fit:contain; vertical-align:middle; cursor:pointer; flex-shrink:0;"
          onclick="SlideRenderUtils.showOptionImage(this.src, event)"
          onerror="this.style.display='none'">`;
      }
      
      const textHtml = text ? `<span class="option-label">${this.escapeHtml(text)}</span>` : '';
      
      if (!imgHtml && !textHtml) return '';
      if (!imgHtml) return textHtml;
      if (!textHtml) return imgHtml;
      
      return `<span class="option-with-image" style="display:inline-flex; align-items:center; gap:8px;">${imgHtml}${textHtml}</span>`;
    },

    /**
     * Hiển thị popup phóng to hình đáp án
     */
    showOptionImage(src, event) {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      
      if (window.OptionImageHelper?.showImagePopup) {
        window.OptionImageHelper.showImagePopup(src, event);
        return;
      }
      
      // Fallback: tạo popup đơn giản
      let overlay = document.getElementById('optImgOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'optImgOverlay';
        overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.85);z-index:100000;display:flex;align-items:center;justify-content:center;';
        overlay.innerHTML = `
          <div style="position:relative;max-width:90vw;max-height:85vh;">
            <button onclick="this.parentElement.parentElement.remove();document.body.style.overflow=''" 
              style="position:absolute;top:-12px;right:-12px;width:32px;height:32px;border-radius:50%;background:#ef4444;border:none;color:#fff;font-size:18px;cursor:pointer;display:flex;align-items:center;justify-content:center;">×</button>
            <img src="" style="max-width:100%;max-height:80vh;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,0.5);">
          </div>
        `;
        overlay.addEventListener('click', (e) => {
          if (e.target === overlay) {
            overlay.remove();
            document.body.style.overflow = '';
          }
        });
      }
      
      overlay.querySelector('img').src = src;
      document.body.appendChild(overlay);
      document.body.style.overflow = 'hidden';
    },

    /**
     * Tạo layout 2 cột cho slide có ảnh
     * Layout: Tiêu đề trên, [Ảnh trái | Nội dung phải], Footer dưới
     * Responsive: chuyển dọc khi màn hình nhỏ
     */
    createQuestionLayout(opts = {}) {
      const { text, content, mediaUrl, mediaHtml, typeLabel, hasMedia } = opts;
      const mediaExists = hasMedia || mediaUrl || mediaHtml;
      
      // Header: tiêu đề câu hỏi hoặc loại câu hỏi
      let headerHtml = '';
      if (text) {
        headerHtml = `<div class="question-header"><div class="question-text">${this.renderRichText(text)}</div></div>`;
      } else if (typeLabel) {
        headerHtml = `<div class="question-header"><div class="question-type-label">${this.escapeHtml(typeLabel)}</div></div>`;
      }
      
      // Content (nếu có)
      const contentHtml = content ? `<div class="question-content">${content}</div>` : '';
      
      return { headerHtml, contentHtml, hasMedia: !!mediaExists };
    },

    /**
     * Render media column với khả năng phóng to
     */
    renderMediaColumn(url, slideNumber) {
      if (!url) return '';
      const src = this.convertLocalPath(url);
      const lower = src.toLowerCase();
      
      // Chỉ hỗ trợ popup cho ảnh và video
      const isImage = /\.(jpg|jpeg|png|gif|webp|svg|bmp)$/i.test(lower);
      const isVideo = /\.(mp4|webm|ogg|mov)$/i.test(lower);
      
      let mediaTag = '';
      if (isImage) {
        mediaTag = `<img src="${this.escapeHtml(src)}" alt="" data-zoomable="true">`;
      } else if (isVideo) {
        mediaTag = `<video src="${this.escapeHtml(src)}" controls data-zoomable="true"></video>`;
      } else {
        // Các loại khác: iframe, audio...
        return `<div class="question-media">${this.renderMedia(url)}</div>`;
      }
      
      return `
        <div class="slide-media-col">
          <div class="media-wrapper" onclick="SlideRenderUtils.openMediaPopup(this)" data-slide="${slideNumber}">
            ${mediaTag}
            <span class="zoom-hint">🔍 Phóng to</span>
          </div>
        </div>`;
    },

    /**
     * Mở popup phóng to ảnh/video
     */
    openMediaPopup(wrapper) {
      if (!wrapper) return;
      const media = wrapper.querySelector('img, video');
      if (!media) return;
      
      // Tạo overlay nếu chưa có
      let overlay = document.getElementById('mediaPopupOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'mediaPopupOverlay';
        overlay.className = 'media-popup-overlay';
        overlay.innerHTML = `
          <div class="popup-content">
            <button class="close-popup" onclick="SlideRenderUtils.closeMediaPopup()">×</button>
            <div class="popup-media"></div>
          </div>`;
        document.body.appendChild(overlay);
        
        // Click ngoài để đóng
        overlay.addEventListener('click', (e) => {
          if (e.target === overlay) this.closeMediaPopup();
        });
        
        // ESC để đóng
        document.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') this.closeMediaPopup();
        });
      }
      
      const popupMedia = overlay.querySelector('.popup-media');
      if (media.tagName === 'IMG') {
        popupMedia.innerHTML = `<img src="${media.src}" alt="">`;
      } else if (media.tagName === 'VIDEO') {
        popupMedia.innerHTML = `<video src="${media.src}" controls autoplay></video>`;
      }
      
      overlay.classList.add('show');
      document.body.style.overflow = 'hidden';
    },

    /**
     * Đóng popup phóng to
     */
    closeMediaPopup() {
      const overlay = document.getElementById('mediaPopupOverlay');
      if (overlay) {
        overlay.classList.remove('show');
        document.body.style.overflow = '';
        // Dừng video nếu đang chạy
        const video = overlay.querySelector('video');
        if (video) video.pause();
      }
    },

    /**
     * Tạo cấu trúc HTML layout 2 cột hoàn chỉnh
     */
    buildTwoColumnLayout(opts = {}) {
      const { headerHtml, mediaUrl, contentHtml, slideNumber } = opts;
      const hasMedia = !!mediaUrl;
      
      const mediaColHtml = hasMedia ? this.renderMediaColumn(mediaUrl, slideNumber) : '';
      const layoutClass = hasMedia ? 'slide-question-layout' : 'slide-question-layout no-media';
      
      return `
        ${headerHtml || ''}
        <div class="${layoutClass}">
          ${mediaColHtml}
          <div class="slide-content-col">
            <div class="content-scroll">
              ${contentHtml || ''}
              <div class="options-wrapper"></div>
            </div>
          </div>
        </div>`;
    }
  };

  // Export
  window.SlideRenderUtils = SlideRenderUtils;
})();
