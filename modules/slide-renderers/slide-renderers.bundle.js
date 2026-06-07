/**
 * SLIDE RENDERERS BUNDLE
 * Auto-generated: 2026-03-24 23:40
 * 
 * Bundle nÃƒÆ’Ã‚Â y gÃƒÂ¡Ã‚Â»Ã¢â€žÂ¢p tÃƒÂ¡Ã‚ÂºÃ‚Â¥t cÃƒÂ¡Ã‚ÂºÃ‚Â£ renderer modules thÃƒÆ’Ã‚Â nh 1 file duy nhÃƒÂ¡Ã‚ÂºÃ‚Â¥t
 * Ãƒâ€žÃ¢â‚¬ËœÃƒÂ¡Ã‚Â»Ã†â€™ giÃƒÂ¡Ã‚ÂºÃ‚Â£m sÃƒÂ¡Ã‚Â»Ã¢â‚¬Ëœ HTTP requests tÃƒÂ¡Ã‚Â»Ã‚Â« 22 xuÃƒÂ¡Ã‚Â»Ã¢â‚¬Ëœng cÃƒÆ’Ã‚Â²n 1
 * 
 * Files included: 22
 */
// ========== utils.js ==========
/**
 * Slide Renderers - Utilities
 * CÃƒÂ¡c hÃƒÂ m ti?n ÃƒÂ­ch dÃƒÂ¹ng chung cho t?t c? renderers
 */
(function() {
  'use strict';

  // TiÃƒÂªu d? m?c d?nh theo lo?i cÃƒÂ¢u h?i
  const defaultTitles = {
    'choice': 'Tr?c nghi?m: Ch?n 1 dÃƒÂ¡p ÃƒÂ¡n dÃƒÂºng nh?t',
    'multiple': 'Nhi?u dÃƒÂ¡p ÃƒÂ¡n: Ch?n t?t c? cÃƒÂ¡c dÃƒÂ¡p ÃƒÂ¡n dÃƒÂºng',
    'boolean': 'ÃƒÂÃƒÂºng/Sai: XÃƒÂ¡c d?nh phÃƒÂ¡t bi?u dÃƒÂºng hay sai',
    'fill': 'ÃƒÂi?n t?: ÃƒÂi?n t? cÃƒÂ²n thi?u vÃƒÂ o ch? tr?ng',
    'fillkeotha': 'KÃƒÂ©o th?: KÃƒÂ©o t? vÃƒÂ o ch? tr?ng phÃƒÂ¹ h?p',
    'sort': 'S?p x?p: KÃƒÂ©o d? s?p x?p theo th? t? dÃƒÂºng',
    'sapxepcau': 'S?p x?p cÃƒÂ¢u: KÃƒÂ©o d? s?p x?p cÃƒÂ¡c t? thÃƒÂ nh cÃƒÂ¢u hoÃƒÂ n ch?nh',
    'ghepnoi': 'GhÃƒÂ©p n?i: KÃƒÂ©o th? d? ghÃƒÂ©p cÃƒÂ¡c c?p tuong ?ng',
    'quantam': 'Quan tÃƒÂ¢m: Nh?p t? khÃƒÂ³a b?n quan tÃƒÂ¢m',
    'binhchonsao': 'BÃƒÂ¬nh ch?n: Ch?n s? sao d? dÃƒÂ¡nh giÃƒÂ¡',
    'essay': 'T? lu?n: Vi?t cÃƒÂ¢u tr? l?i c?a b?n',
    'upload': 'N?p file: T?i lÃƒÂªn bÃƒÂ i lÃƒÂ m c?a b?n',
    'mindmap': 'B?n d? tu duy: XÃƒÂ¢y d?ng so d? tu duy'
  };

  const SlideRenderUtils = {
    /**
     * L?y tiÃƒÂªu d? m?c d?nh theo lo?i cÃƒÂ¢u h?i
     * @param {string} type - Lo?i cÃƒÂ¢u h?i
     * @returns {string} - TiÃƒÂªu d? m?c d?nh
     */
    getDefaultTitle(type) {
      return defaultTitles[type] || 'CÃƒÂ¢u h?i';
    },

    /**
     * Ki?m tra HTML cÃƒÂ³ ch?a real content hay khÃƒÂ´ng (khÃƒÂ´ng ch? lÃƒÂ  wrapper r?ng)
     * @param {string} html - HTML string
     * @returns {boolean} - true n?u cÃƒÂ³ n?i dung th?c
     */
    hasRealContent(html) {
      if (!html || !html.trim()) return false;
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      // CÃƒÂ³ hÃƒÂ¬nh ?nh, video, iframe, svg, canvas?
      if (tmp.querySelector('img, video, iframe, svg, canvas')) return true;
      // CÃƒÂ³ text th?c s??
      const text = tmp.textContent.trim();
      return text.length > 0;
    },

    /**
     * Render tiÃƒÂªu d? cÃƒÂ¢u h?i v?i fallback m?c d?nh (style m?)
     * @param {Object} slide - Slide object
     * @returns {string} - HTML tiÃƒÂªu d?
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
     * Escape HTML d? trÃƒÂ¡nh XSS
     */
    escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    /**
     * Render rich text - cho phÃƒÂ©p HTML an toÃƒÂ n (img, br, b, i, u, span, div, a, katex, etc.)
     * Ch? sanitize cÃƒÂ¡c tag nguy hi?m nhu script, iframe, object, embed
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
     * Render n?i dung cÃƒÂ¢u h?i t? questionDesign ho?c text
     * N?u cÃƒÂ³ questionDesign -> render nhu mini slide (scaled)
     * N?u ch? cÃƒÂ³ text -> render rich text
     * @param {Object} slide - Slide object
     * @param {Object} opts - Options: { mode: 'student'|'teacher', slideNumber }
     * @returns {string} - HTML string
     */
    renderQuestionContent(slide, opts = {}) {
      if (!slide) return '';
      
      let html = '';
      
      // Uu tiÃƒÂªn questionDesign (mini slide) - CH? n?u cÃƒÂ³ elements th?c s?
      if (slide.questionDesign && typeof slide.questionDesign === 'object') {
        const els = slide.questionDesign.elements;
        if (els && Array.isArray(els) && els.length > 0) {
          html += this.renderQuestionDesign(slide.questionDesign, slide, opts);
        }
      }
      
      // Text don thu?n (CH? slide.text, khÃƒÂ´ng dÃƒÂ¹ng title vÃƒÂ¬ title dÃƒÂ£ render riÃƒÂªng)
      const text = slide.text || '';
      if (text && !html) {
        // Cho lo?i fill/fillkeotha, parse blanks t? text (format cu dÃƒÂ¹ng _)
        if (slide.type === 'fill' || slide.type === 'fillkeotha') {
          html += this.renderTextWithBlanks(text, slide, opts);
        } else {
          html += `<div class="question-text">${this.renderRichText(text)}</div>`;
        }
      }
      
      // Render media t? Question Content Editor (QCE)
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
     * Render text cÃƒÂ³ blanks (format cu dÃƒÂ¹ng d?u _)
     */
    renderTextWithBlanks(text, slide, opts = {}) {
      const mode = opts.mode || 'student';
      const slideNumber = opts.slideNumber || 1;
      const isFillKeoTha = slide.type === 'fillkeotha';
      
      // Parse blanks t? d?u g?ch du?i (2+ liÃƒÂªn ti?p ho?c don l? cÃƒÂ³ kho?ng tr?ng quanh)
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
     * Render questionDesign thÃƒÂ nh HTML cÃƒÂ³ scale
     * X? lÃƒÂ½ qce-blank cho fill/fillkeotha
     */
    renderQuestionDesign(design, slide, opts = {}) {
      if (!design) return '';
      
      // Ki?m tra cÃƒÂ³ elements th?c s? khÃƒÂ´ng
      const elements = design.elements;
      if (!elements || !Array.isArray(elements) || elements.length === 0) {
        return '';
      }
      
      // Ki?m tra xem cÃƒÂ³ element nÃƒÂ o cÃƒÂ³ n?i dung th?c khÃƒÂ´ng (b? qua placeholder/template)
      const hasRealContent = elements.some(el => {
        // B? qua element cÃƒÂ³ id ch?a "placeholder"
        if (el.id && el.id.includes('placeholder')) return false;
        
        if (el.type === 'text' || el.type === 'richtext') {
          // Strip HTML vÃƒÂ  normalize whitespace
          const content = (el.html || el.text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
          if (!content || content.length === 0) return false;
          const lower = content.toLowerCase();
          // DÃƒÂ¹ng regex d? match linh ho?t hon (cÃƒÂ³ th? cÃƒÂ³ space/kÃƒÂ½ t? th?a gi?a cÃƒÂ¡c t?)
          if (/nh?p.*n?i.*dung/i.test(lower) || 
              /nh?p.*cÃƒÂ¢u.*h?i/i.test(lower) || 
              /n?i.*dung.*cÃƒÂ¢u.*h?i/i.test(lower) || 
              /^tiÃƒÂªu\s*d?$/i.test(lower) ||
              /n?i.*dung.*(trÃƒÂ¡i|ph?i)/i.test(lower)) {
            return false;
          }
          return true;
        }
        if (el.type === 'image') {
          // B? qua placeholder images
          if (el.placeholder) return false;
          if (!el.url) return false;
          // Tang ngu?ng d? filter placeholder images (thu?ng lÃƒÂ  icon nh?)
          if (el.url.startsWith('data:') && el.url.length < 5000) return false;
          return true;
        }
        // Video - ch? cÃƒÂ³ n?i dung th?c n?u cÃƒÂ³ url ho?c embedHtml th?c
        if (el.type === 'video') {
          if (el.url && el.url.trim()) return true;
          if (el.embedHtml && el.embedHtml.trim()) return true;
          return false;
        }
        // Math - ch? cÃƒÂ³ n?i dung th?c n?u cÃƒÂ³ latex
        if (el.type === 'math') {
          if (el.latex && el.latex.trim()) return true;
          return false;
        }
        // Geometry/Shape - ch? cÃƒÂ³ n?i dung th?c n?u cÃƒÂ³ url ho?c khÃƒÂ´ng ph?i placeholder
        if (el.type === 'geometry' || el.type === 'shape') {
          if (el.editorOnly) return false;
          if (el.url && el.url.trim()) return true;
          return false;
        }
        // CÃƒÂ¡c lo?i khÃƒÂ¡c - m?c d?nh khÃƒÂ´ng cÃƒÂ³ n?i dung (an toÃƒÂ n hon)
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
        // Sau khi render, thay th? qce-blank thÃƒÂ nh fill-slot cho student
        if (isFill && mode === 'student') {
          html = this.convertBlanksForStudent(html, slideNumber, isFillKeoTha);
        }
        return html;
      }
      
      // Fallback n?u QuestionCanvas chua load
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
          if (/nh?p.*n?i.*dung/i.test(content) || /nh?p.*cÃƒÂ¢u.*h?i/i.test(content)) return;
        }
        
        const style = `position:absolute; left:${el.x || 0}px; top:${el.y || 0}px; width:${el.w || 100}px; height:${el.h || 50}px;`;
        if (el.type === 'text' || el.type === 'richtext') {
          const ts = el.style || {};
          let content = el.html || '';
          
          // X? lÃƒÂ½ qce-blank cho fill/fillkeotha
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
      
      // Ch? return wrapper n?u cÃƒÂ³ elements th?c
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
        // Teacher preview: ch? thay style
        return html.replace(/<span class="qce-blank"[^>]*data-answer="([^"]*)"[^>]*>[^<]*<\/span>/gi, 
          '<span class="fill-slot preview">$1</span>');
      }
      
      // Student: thay thÃƒÂ nh input ho?c fill-slot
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
     * ÃƒÂ?m s? blanks trong questionDesign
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
     * L?y danh sÃƒÂ¡ch dÃƒÂ¡p ÃƒÂ¡n t? blanks trong questionDesign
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
     * M? lightbox phÃƒÂ³ng to ?nh
     */
    openLightbox(imgEl) {
      if (!imgEl) return;
      const url = imgEl.dataset.zoomUrl || imgEl.src;
      if (!url) return;
      
      // ÃƒÂÃƒÂ³ng lightbox cu n?u cÃƒÂ³
      document.querySelectorAll('.qd-lightbox').forEach(lb => lb.remove());
      
      const lightbox = document.createElement('div');
      lightbox.className = 'qd-lightbox';
      lightbox.innerHTML = `
        <div class="qd-lightbox-backdrop"></div>
        <div class="qd-lightbox-content">
          <img src="${url}" style="max-width:90vw; max-height:90vh; object-fit:contain; border-radius:8px; box-shadow:0 8px 32px rgba(0,0,0,0.3);" />
          <button class="qd-lightbox-close">?</button>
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
     * M? lightbox phÃƒÂ³ng to video
     */
    openVideoLightbox(videoEl) {
      if (!videoEl) return;
      
      // ÃƒÂÃƒÂ³ng lightbox cu n?u cÃƒÂ³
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
          <button class="qd-lightbox-close">?</button>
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
     * Mount auto-scale cho t?t c? question-canvas-container trong host
     * Scale fit vÃƒÂ o container, can gi?a n?i dung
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
          
          // L?y kÃƒÂ­ch thu?c t? parent ho?c fallback lÃƒÂªn cÃƒÂ¡c container cha
          let parent = container.parentElement;
          let parentW = parent ? parent.clientWidth - 32 : 0;
          let parentH = parent ? parent.clientHeight - 32 : 0;
          
          // N?u parent khÃƒÂ´ng cÃƒÂ³ size, th? tÃƒÂ¬m slide-content ho?c slide-host
          if (parentW <= 50 || parentH <= 50) {
            const slideContent = container.closest('.slide-content') || container.closest('.slide-host') || container.closest('.slide');
            if (slideContent) {
              parentW = slideContent.clientWidth - 32;
              // L?y t?i da 60% chi?u cao cho c?t n?i dung
              parentH = (slideContent.clientHeight * 0.8) - 100;
            }
          }
          
          // Fallback cu?i cÃƒÂ¹ng
          if (parentW <= 50) parentW = Math.min(window.innerWidth * 0.55, 800);
          if (parentH <= 50) parentH = Math.min(window.innerHeight * 0.6, 500);
          
          // Scale theo c? width vÃƒÂ  height d? fit
          const scaleW = parentW / stageW;
          const scaleH = parentH / stageH;
          const scale = Math.min(scaleW, scaleH, 1);
          
          if (scale > 0.1) {
            inner.style.transform = `scale(${scale})`;
            inner.style.transformOrigin = 'center center';
            
            // Set size cho container (dÃƒÂ£ scaled)
            const scaledW = stageW * scale;
            const scaledH = stageH * scale;
            container.style.width = `${scaledW}px`;
            container.style.height = `${scaledH}px`;
          }
        };
        
        // Delay d? DOM s?n sÃƒÂ ng - ch?y nhi?u l?n d? d?m b?o
        requestAnimationFrame(() => {
          doScale();
          setTimeout(doScale, 100);
          setTimeout(doScale, 300);
          
          // ResizeObserver d? scale khi parent thay d?i kÃƒÂ­ch thu?c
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
     * Normalize options t? nhi?u d?nh d?ng khÃƒÂ¡c nhau
     * @param {string|array} input - Options d?ng array ho?c string phÃƒÂ¢n cÃƒÂ¡ch
     * @returns {string[]} - M?ng options dÃƒÂ£ chu?n hÃƒÂ³a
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
     * Chuy?n d?i du?ng d?n local thÃƒÂ nh URL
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
     * @param {string} url - URL c?a media
     * @param {number} maxWidth - Chi?u r?ng t?i da (px)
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
     * T?o ID duy nh?t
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
     * L?y ch? cÃƒÂ¡i option (A, B, C, D...)
     */
    getOptionLetter(index) {
      return String.fromCharCode(65 + index);
    },

    /**
     * Render n?i dung option (h? tr? ?nh, emoji, text, HTML)
     * Format:
     * - Text thu?n: "ÃƒÂÃƒÂ¡p ÃƒÂ¡n A"
     * - Emoji: "?? TÃƒÂ¡o"
     * - ?nh: "[img]url.jpg" ho?c {text: "MÃƒÂ´ t?", image: "url.jpg"}
     * - HTML: "<b>Bold</b>" (n?u ch?a tag HTML)
     * @param {string|object} option - N?i dung option
     * @param {number} maxImgHeight - Chi?u cao t?i da ?nh (px)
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
     * Ki?m tra option cÃƒÂ³ ph?i lÃƒÂ  ?nh khÃƒÂ´ng
     */
    isImageOption(option) {
      if (!option) return false;
      if (typeof option === 'object' && (option.image || option.img || option.url)) return true;
      if (typeof option === 'string' && /\[img\]/i.test(option)) return true;
      return false;
    },

    /**
     * Parse option d? tÃƒÂ¡ch text vÃƒÂ  image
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
     * Render option v?i hÃƒÂ¬nh ?nh thu nh?, cÃƒÂ³ th? b?m phÃƒÂ³ng to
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
     * Hi?n th? popup phÃƒÂ³ng to hÃƒÂ¬nh dÃƒÂ¡p ÃƒÂ¡n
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
      
      // Fallback: t?o popup don gi?n
      let overlay = document.getElementById('optImgOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'optImgOverlay';
        overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.85);z-index:100000;display:flex;align-items:center;justify-content:center;';
        overlay.innerHTML = `
          <div style="position:relative;max-width:90vw;max-height:85vh;">
            <button onclick="this.parentElement.parentElement.remove();document.body.style.overflow=''" 
              style="position:absolute;top:-12px;right:-12px;width:32px;height:32px;border-radius:50%;background:#ef4444;border:none;color:#fff;font-size:18px;cursor:pointer;display:flex;align-items:center;justify-content:center;">Ãƒâ€”</button>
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
     * T?o layout 2 c?t cho slide cÃƒÂ³ ?nh
     * Layout: TiÃƒÂªu d? trÃƒÂªn, [?nh trÃƒÂ¡i | N?i dung ph?i], Footer du?i
     * Responsive: chuy?n d?c khi mÃƒÂ n hÃƒÂ¬nh nh?
     */
    createQuestionLayout(opts = {}) {
      const { text, content, mediaUrl, mediaHtml, typeLabel, hasMedia } = opts;
      const mediaExists = hasMedia || mediaUrl || mediaHtml;
      
      // Header: tiÃƒÂªu d? cÃƒÂ¢u h?i ho?c lo?i cÃƒÂ¢u h?i
      let headerHtml = '';
      if (text) {
        headerHtml = `<div class="question-header"><div class="question-text">${this.renderRichText(text)}</div></div>`;
      } else if (typeLabel) {
        headerHtml = `<div class="question-header"><div class="question-type-label">${this.escapeHtml(typeLabel)}</div></div>`;
      }
      
      // Content (n?u cÃƒÂ³)
      const contentHtml = content ? `<div class="question-content">${content}</div>` : '';
      
      return { headerHtml, contentHtml, hasMedia: !!mediaExists };
    },

    /**
     * Render media column v?i kh? nang phÃƒÂ³ng to
     */
    renderMediaColumn(url, slideNumber) {
      if (!url) return '';
      const src = this.convertLocalPath(url);
      const lower = src.toLowerCase();
      
      // Ch? h? tr? popup cho ?nh vÃƒÂ  video
      const isImage = /\.(jpg|jpeg|png|gif|webp|svg|bmp)$/i.test(lower);
      const isVideo = /\.(mp4|webm|ogg|mov)$/i.test(lower);
      
      let mediaTag = '';
      if (isImage) {
        mediaTag = `<img src="${this.escapeHtml(src)}" alt="" data-zoomable="true">`;
      } else if (isVideo) {
        mediaTag = `<video src="${this.escapeHtml(src)}" controls data-zoomable="true"></video>`;
      } else {
        // CÃƒÂ¡c lo?i khÃƒÂ¡c: iframe, audio...
        return `<div class="question-media">${this.renderMedia(url)}</div>`;
      }
      
      return `
        <div class="slide-media-col">
          <div class="media-wrapper" onclick="SlideRenderUtils.openMediaPopup(this)" data-slide="${slideNumber}">
            ${mediaTag}
            <span class="zoom-hint">?? PhÃƒÂ³ng to</span>
          </div>
        </div>`;
    },

    /**
     * M? popup phÃƒÂ³ng to ?nh/video
     */
    openMediaPopup(wrapper) {
      if (!wrapper) return;
      const media = wrapper.querySelector('img, video');
      if (!media) return;
      
      // T?o overlay n?u chua cÃƒÂ³
      let overlay = document.getElementById('mediaPopupOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'mediaPopupOverlay';
        overlay.className = 'media-popup-overlay';
        overlay.innerHTML = `
          <div class="popup-content">
            <button class="close-popup" onclick="SlideRenderUtils.closeMediaPopup()">Ãƒâ€”</button>
            <div class="popup-media"></div>
          </div>`;
        document.body.appendChild(overlay);
        
        // Click ngoÃƒÂ i d? dÃƒÂ³ng
        overlay.addEventListener('click', (e) => {
          if (e.target === overlay) this.closeMediaPopup();
        });
        
        // ESC d? dÃƒÂ³ng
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
     * ÃƒÂÃƒÂ³ng popup phÃƒÂ³ng to
     */
    closeMediaPopup() {
      const overlay = document.getElementById('mediaPopupOverlay');
      if (overlay) {
        overlay.classList.remove('show');
        document.body.style.overflow = '';
        // D?ng video n?u dang ch?y
        const video = overlay.querySelector('video');
        if (video) video.pause();
      }
    },

    /**
     * T?o c?u trÃƒÂºc HTML layout 2 c?t hoÃƒÂ n ch?nh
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


// ========== styles.js ==========
/**
 * Slide Renderers - CSS Styles
 * Styles cho t?t c? cÃƒÂ¡c slide renderers
 */
(function() {
  'use strict';

  const STYLE_ID = 'slide-renderers-styles';
  
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    /* ========== RESET & BOX-SIZING ========== */
    .slide-content *,
    .slide-content *::before,
    .slide-content *::after {
      box-sizing: border-box;
    }

    /* ========== COMMON STYLES - FULL HD 1920x1080 ========== */
    .slide-content {
      padding: 0;
      min-height: 100%;
      height: 100%;
      width: 100%;
      display: flex;
      flex-direction: column;
      overflow-x: hidden;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      gap: 0;
    }

    /* ========== LAYOUT 2 C?T - ?NH TRÃƒÂI, N?I DUNG PH?I ========== */
    .slide-question-layout {
      display: flex;
      flex-direction: row;
      gap: 0;
      flex: 1;
      min-height: 0;
      width: 100%;
    }

    /* C?t trÃƒÂ¡i - ?nh */
    .slide-media-col {
      flex: 0 0 auto;
      width: clamp(200px, 40%, 600px);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 0;
    }

    .slide-media-col .media-wrapper {
      position: relative;
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f8fafc;
      border-radius: 12px;
      overflow: hidden;
      cursor: pointer;
      transition: box-shadow 0.2s;
    }

    .slide-media-col .media-wrapper:hover {
      box-shadow: 0 8px 24px rgba(0,0,0,0.12);
    }

    .slide-media-col .media-wrapper img,
    .slide-media-col .media-wrapper video {
      max-width: 100%;
      max-height: 100%;
      width: auto;
      height: auto;
      object-fit: contain;
      border-radius: 10px;
    }

    .slide-media-col .zoom-hint {
      position: absolute;
      bottom: 8px;
      right: 8px;
      background: rgba(0,0,0,0.6);
      color: #fff;
      font-size: 11px;
      padding: 4px 8px;
      border-radius: 6px;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.2s;
    }

    .slide-media-col .media-wrapper:hover .zoom-hint {
      opacity: 1;
    }

    /* C?t ph?i - N?i dung */
    .slide-content-col {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
      min-width: 0;
      overflow: hidden;
    }

    .slide-content-col .content-scroll {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding-right: 4px;
      -webkit-overflow-scrolling: touch;
    }

    /* Custom scrollbar cho content */
    .slide-content-col .content-scroll::-webkit-scrollbar {
      width: 5px;
    }
    .slide-content-col .content-scroll::-webkit-scrollbar-track {
      background: #f1f5f9;
      border-radius: 4px;
    }
    .slide-content-col .content-scroll::-webkit-scrollbar-thumb {
      background: #cbd5e1;
      border-radius: 4px;
    }
    .slide-content-col .content-scroll::-webkit-scrollbar-thumb:hover {
      background: #94a3b8;
    }

    /* Responsive: mÃƒÂ n hÃƒÂ¬nh nh? -> chuy?n d?c */
    @media (max-width: 600px), (max-aspect-ratio: 4/5) {
      .slide-question-layout {
        flex-direction: column;
        gap: clamp(8px, 2vw, 14px);
      }
      .slide-media-col {
        width: 100%;
        max-height: 35vh;
        flex: 0 0 auto;
      }
      .slide-content-col {
        flex: 1;
        min-height: 120px;
      }
    }

    /* Layout khÃƒÂ´ng cÃƒÂ³ ?nh - ch? 1 c?t */
    .slide-question-layout.no-media {
      flex-direction: column;
    }
    .slide-question-layout.no-media .slide-content-col {
      width: 100%;
    }

    /* ========== POPUP ?NH PHÃƒâ€œNG TO ========== */
    .media-popup-overlay {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.85);
      z-index: 99999;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.25s, visibility 0.25s;
    }
    .media-popup-overlay.show {
      opacity: 1;
      visibility: visible;
    }
    .media-popup-overlay .popup-content {
      position: relative;
      max-width: 85vw;
      max-height: 85vh;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .media-popup-overlay .popup-content img,
    .media-popup-overlay .popup-content video {
      max-width: 100%;
      max-height: 85vh;
      object-fit: contain;
      border-radius: 12px;
      box-shadow: 0 12px 48px rgba(0,0,0,0.4);
    }
    .media-popup-overlay .close-popup {
      position: absolute;
      top: -40px;
      right: -10px;
      width: 36px;
      height: 36px;
      background: rgba(255,255,255,0.15);
      border: none;
      border-radius: 50%;
      color: #fff;
      font-size: 22px;
      cursor: pointer;
      transition: background 0.2s;
    }
    .media-popup-overlay .close-popup:hover {
      background: rgba(255,255,255,0.3);
    }

    /* Auto-fit layout */
    .slide-content.auto-fit {
      justify-content: space-between;
    }

    .slide-content .slide-body {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .slide-content .slide-footer {
      margin-top: auto;
      padding-top: 10px;
      flex-shrink: 0;
    }

    /* ========== TIÃƒÅ U ÃƒÂ? CÃƒâ€šU H?I - NHÃƒÆ’N NH? G?N ========== */
    .question-header {
      flex-shrink: 0;
      margin-bottom: clamp(6px, 1.5vw, 12px);
    }

    .question-text {
      font-size: clamp(15px, 3vw, 20px);
      font-weight: 600;
      color: #1e293b;
      line-height: 1.45;
      word-wrap: break-word;
      overflow-wrap: break-word;
      margin: 0;
    }

    /* Question Canvas - n?i dung scaled vÃƒÂ  can gi?a */
    .question-canvas-container {
      position: relative;
      overflow: visible;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .question-canvas-inner {
      transform-origin: center center;
      position: relative;
    }
    .question-canvas-inner .sli-stage {
      background: transparent !important;
    }
    /* Zoomable media trong question */
    .qd-zoomable {
      cursor: zoom-in !important;
      transition: transform 0.15s;
    }
    .qd-zoomable:hover {
      transform: scale(1.02);
    }
    .qd-video-wrap {
      cursor: pointer;
    }
    .qd-video-wrap iframe {
      pointer-events: none;
    }
    /* Lightbox cho phÃƒÂ³ng to ?nh/video */
    .qd-lightbox {
      position: fixed;
      inset: 0;
      z-index: 99999;
      display: flex;
      align-items: center;
      justify-content: center;
      animation: qdLbFadeIn 0.2s ease;
    }
    @keyframes qdLbFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .qd-lightbox-backdrop {
      position: absolute;
      inset: 0;
      background: rgba(0,0,0,0.85);
    }
    .qd-lightbox-content {
      position: relative;
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .qd-lightbox-close {
      position: absolute;
      top: -40px;
      right: -40px;
      width: 36px;
      height: 36px;
      background: rgba(255,255,255,0.9);
      border: none;
      border-radius: 50%;
      font-size: 18px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
    }
    .qd-lightbox-close:hover {
      background: #fff;
    }

    /* ========== TIÃƒÅ U ÃƒÂ? CÃƒâ€šU H?I M?I - NHÃƒÆ’N G?N, N?N M? - FULL HD ========== */
    .question-title {
      display: inline-block;
      font-size: clamp(18px, 2.8vw, 28px);
      font-weight: 700;
      color: #f8fafc;
      padding: 14px 28px;
      background: linear-gradient(135deg, rgba(99, 102, 241, 0.9), rgba(79, 70, 229, 0.85));
      border-radius: 12px;
      margin-bottom: 20px;
      text-shadow: 0 1px 3px rgba(0,0,0,0.2);
      box-shadow: 0 4px 16px rgba(99, 102, 241, 0.4);
      letter-spacing: 0.4px;
    }

    /* TiÃƒÂªu d? m?c d?nh (hu?ng d?n) - n?n m?, ÃƒÂ­t n?i b?t hon */
    .question-title.default-hint {
      font-weight: 500;
      font-style: italic;
      background: linear-gradient(135deg, rgba(100, 116, 139, 0.5), rgba(71, 85, 105, 0.45));
      box-shadow: 0 2px 8px rgba(0,0,0,0.12);
      opacity: 0.85;
    }

    /* ========== LAYOUT M?I: 2 C?T (N?I DUNG | TÃƒâ„¢Y CH?N) - T? L? 60-40 ========== */
    .question-layout-2col {
      display: flex;
      flex-direction: row;
      gap: 0;
      flex: 1;
      min-height: 0;
      height: 100%;
      width: 100%;
    }

    /* C?t trÃƒÂ¡i - N?i dung cÃƒÂ¢u h?i - 60% */
    .question-content-col {
      flex: 6;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      min-width: 0;
      min-height: 0;
      height: 100%;
      background: #f8fafc;
      border-radius: 0;
      padding: 16px;
      border: 0;
      box-shadow: none;
      overflow: hidden;
    }

    /* Khi c?t n?i dung tr?ng - ?n di */
    .question-content-col:empty {
      display: none;
    }
    /* Khi c?t n?i dung khÃƒÂ´ng cÃƒÂ³ visible content - ?n di */
    .question-content-col:not(:has(img, video, iframe, svg, canvas, .question-text, .question-canvas-container > *, .simple-canvas-stage > *, .ssr-el)) {
      display: none;
    }
    /* Khi c?t trÃƒÂ¡i ?n, c?t ph?i chi?m 100% */
    .question-layout-2col:has(.question-content-col:empty) .question-options-col,
    .question-layout-2col:has(.question-content-col[style*="display: none"]) .question-options-col,
    .question-layout-2col > .question-options-col:only-child {
      flex: 1;
      max-width: none;
    }

    .question-content-col .question-canvas-container,
    .question-content-col .question-text-content {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      width: 100%;
      height: 100%;
    }

    /* Question Canvas - can gi?a vÃƒÂ  fit d?y mÃƒÂ n hÃƒÂ¬nh */
    .question-canvas-container {
      display: flex;
      justify-content: center;
      align-items: center;
      max-width: 100%;
      max-height: 100%;
    }
    .question-canvas-inner {
      display: block;
    }

    .question-text-content {
      font-size: clamp(20px, 3.5vw, 36px);
      line-height: 1.6;
      color: #1e293b;
      word-wrap: break-word;
    }

    /* C?t ph?i - CÃƒÂ¡c tÃƒÂ¹y ch?n/dÃƒÂ¡p ÃƒÂ¡n - 40% */
    .question-options-col {
      flex: 4;
      display: flex;
      flex-direction: column;
      min-width: 0;
      background: #fff;
      border-radius: 0;
      padding: 16px;
      border: 0;
    }

    /* Khi ch? cÃƒÂ³ 1 c?t (khÃƒÂ´ng cÃƒÂ³ content) - chi?m full width */
    .slide-content > .question-options-col {
      max-width: none;
      margin: 0;
      width: 100%;
    }

    .question-options-col .options-scroll {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding-right: 6px;
      -webkit-overflow-scrolling: touch;
    }

    .question-options-col .options-scroll::-webkit-scrollbar {
      width: 4px;
    }
    .question-options-col .options-scroll::-webkit-scrollbar-track {
      background: transparent;
    }
    .question-options-col .options-scroll::-webkit-scrollbar-thumb {
      background: #cbd5e1;
      border-radius: 4px;
    }

    /* Footer v?i nÃƒÂºt g?i - gÃƒÂ³c du?i ph?i */
    .question-footer {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 10px;
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px solid rgba(226, 232, 240, 0.6);
      flex-shrink: 0;
    }

    /* Responsive: mÃƒÂ n hÃƒÂ¬nh nh? -> chuy?n d?c */
    @media (max-width: 650px), (max-aspect-ratio: 3/4) {
      .question-layout-2col {
        flex-direction: column;
        gap: clamp(12px, 2vw, 16px);
      }
      .question-content-col {
        flex: 0 0 auto;
        max-height: 40vh;
        overflow-y: auto;
        width: 100%;
      }
      .question-options-col {
        flex: 1;
        min-height: 0;
        width: 100%;
      }
    }

    /* ========== TEACHER VIEW: B? c?c 60-40 ========== */
    .slide-present-wrapper .question-layout-2col {
      width: 100%;
    }
    .slide-present-wrapper .question-content-col {
      flex: 6;
    }
    .slide-present-wrapper .question-options-col {
      flex: 4;
    }

    /* Khu v?c n?i dung cÃƒÂ¢u h?i (canvas) - deprecated nhung gi? backward compat */
    .question-content-area {
      margin-bottom: 16px;
      min-height: 60px;
    }
    .question-content-area:empty {
      display: none;
    }

    /* Khu v?c cÃƒÂ¡c tÃƒÂ¹y ch?n - deprecated */
    .options-area {
      flex: 1;
      display: flex;
      flex-direction: column;
    }

    /* Khi khÃƒÂ´ng cÃƒÂ³ tiÃƒÂªu d?, hi?n th? lo?i cÃƒÂ¢u h?i */
    .question-type-label {
      font-size: 13px;
      color: #64748b;
      font-weight: 500;
      margin-bottom: 4px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .question-content {
      background: #f8fafc;
      padding: clamp(10px, 2vw, 16px);
      border-radius: 10px;
      border-left: 3px solid #3b82f6;
      margin-bottom: clamp(8px, 1.5vw, 14px);
      line-height: 1.55;
      word-wrap: break-word;
      overflow-wrap: break-word;
      font-size: clamp(14px, 2.5vw, 16px);
    }

    /* ========== MEDIA CU (fallback) ========== */
    .question-media {
      text-align: center;
      margin: clamp(6px, 1.5vw, 12px) 0;
      overflow: hidden;
      flex-shrink: 0;
    }

    .question-media img,
    .question-media video {
      max-width: 100%;
      max-height: clamp(140px, 35vh, 350px);
      width: auto;
      height: auto;
      border-radius: 10px;
      object-fit: contain;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.08);
      background: #f1f5f9;
      cursor: pointer;
    }

    .question-media.large-media img,
    .question-media.large-media video {
      max-height: clamp(180px, 50vh, 450px);
    }

    .question-media.small-media img,
    .question-media.small-media video {
      max-height: clamp(90px, 22vh, 180px);
    }

    .question-media iframe {
      max-width: 100%;
      border-radius: 10px;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.08);
    }

    .question-media audio {
      width: 100%;
      max-width: 400px;
    }

    .submit-btn {
      background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);
      color: white;
      border: none;
      padding: clamp(16px, 3.5vw, 28px) clamp(32px, 7vw, 60px);
      border-radius: 16px;
      font-size: clamp(18px, 3vw, 28px);
      font-weight: 700;
      cursor: pointer;
      transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      flex-shrink: 0;
      box-shadow: 0 6px 24px rgba(37, 99, 235, 0.45);
      text-shadow: 0 1px 3px rgba(0,0,0,0.15);
    }

    .submit-btn:hover {
      transform: translateY(-4px);
      box-shadow: 0 12px 36px rgba(37, 99, 235, 0.55);
      background: linear-gradient(135deg, #2563eb 0%, #1e40af 100%);
    }

    .submit-btn:active {
      transform: translateY(-2px);
      box-shadow: 0 6px 18px rgba(37, 99, 235, 0.4);
    }

    .submit-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
      transform: none;
    }

    .feedback {
      margin-top: 18px;
      padding: 18px 28px;
      border-radius: 14px;
      display: none;
      font-size: clamp(18px, 2.8vw, 24px);
      font-weight: 500;
      animation: feedbackSlideIn 0.3s ease;
    }

    @keyframes feedbackSlideIn {
      from {
        opacity: 0;
        transform: translateY(-8px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    .feedback.correct {
      display: flex;
      align-items: center;
      gap: 8px;
      background: linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%);
      color: #166534;
      border: 1px solid #86efac;
    }

    .feedback.wrong {
      display: flex;
      align-items: center;
      gap: 8px;
      background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
      color: #991b1b;
      border: 1px solid #fca5a5;
    }

    .feedback.partial {
      display: flex;
      align-items: center;
      gap: 8px;
      background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
      color: #92400e;
      border: 1px solid #fbbf24;
    }

    .question-hint {
      color: #64748b;
      font-size: clamp(12px, 2vw, 14px);
      margin-bottom: 10px;
      font-style: italic;
    }

    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 30px;
      color: #94a3b8;
      text-align: center;
    }

    .hint-text {
      color: #64748b;
      font-size: clamp(12px, 2vw, 14px);
      margin-bottom: 10px;
    }

    /* ========== CHOICE / MULTIPLE ========== */
    .options-list {
      display: flex;
      flex-direction: column;
      gap: clamp(16px, 2.5vw, 28px);
    }

    .option-item {
      display: flex;
      align-items: center;
      gap: clamp(16px, 3vw, 28px);
      padding: clamp(20px, 3.5vw, 36px);
      background: linear-gradient(135deg, #ffffff 0%, #f8fafc 100%);
      border: 3px solid #e2e8f0;
      border-radius: clamp(16px, 3vw, 28px);
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
      box-shadow: 0 4px 12px rgba(0,0,0,0.08);
      min-height: clamp(70px, 10vw, 100px);
    }

    .option-item:hover {
      border-color: #60a5fa;
      background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%);
      transform: translateY(-4px);
      box-shadow: 0 10px 28px rgba(59, 130, 246, 0.25);
    }

    .option-item.selected {
      border-color: #2563eb;
      background: linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%);
      box-shadow: 0 10px 32px rgba(37, 99, 235, 0.35);
      transform: translateY(-2px);
    }

    .option-item input {
      display: none;
    }

    .option-letter {
      width: clamp(48px, 7vw, 72px);
      height: clamp(48px, 7vw, 72px);
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #e2e8f0, #cbd5e1);
      border-radius: 50%;
      font-weight: 800;
      font-size: clamp(22px, 3.5vw, 34px);
      color: #475569;
      flex-shrink: 0;
      transition: all 0.2s;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }

    .option-item.selected .option-letter {
      background: linear-gradient(135deg, #3b82f6, #2563eb);
      color: white;
      box-shadow: 0 4px 12px rgba(37, 99, 235, 0.4);
    }

    .option-item.correct {
      border-color: #22c55e !important;
      background: linear-gradient(135deg, #dcfce7, #bbf7d0) !important;
      box-shadow: 0 8px 24px rgba(34, 197, 94, 0.35);
    }

    .option-item.correct .option-letter {
      background: linear-gradient(135deg, #22c55e, #16a34a) !important;
      color: white !important;
    }

    .option-item.wrong {
      border-color: #ef4444 !important;
      background: linear-gradient(135deg, #fee2e2, #fecaca) !important;
      box-shadow: 0 8px 24px rgba(239, 68, 68, 0.35);
    }

    .option-item.wrong .option-letter {
      background: linear-gradient(135deg, #ef4444, #dc2626) !important;
      color: white !important;
    }

    .option-text {
      flex: 1;
      font-size: clamp(22px, 3.8vw, 38px);
      line-height: 1.5;
      word-break: break-word;
      font-weight: 500;
    }

    /* Option cÃƒÂ³ ?nh */
    .option-item.has-image {
      flex-wrap: wrap;
      min-height: 80px;
    }

    .option-item.has-image .option-text {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .option-with-image {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .option-with-image img {
      max-height: 70px;
      border-radius: 8px;
      box-shadow: 0 3px 10px rgba(0,0,0,0.12);
    }

    .option-label {
      font-size: 18px;
    }

    /* Thumbnail hÃƒÂ¬nh trong dÃƒÂ¡p ÃƒÂ¡n */
    .option-thumb {
      max-height: 48px;
      max-width: 80px;
      border-radius: 6px;
      object-fit: contain;
      cursor: pointer;
      transition: transform 0.15s, box-shadow 0.15s;
      box-shadow: 0 2px 6px rgba(0,0,0,0.1);
      flex-shrink: 0;
    }

    .option-thumb:hover {
      transform: scale(1.05);
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    }

    /* HÃƒÂ¬nh ?nh inline trong cÃƒÂ¢u h?i */
    .question-inline-img {
      display: inline-block;
      margin: 8px 0;
      vertical-align: middle;
    }

    .question-inline-img img {
      max-height: 80px;
      max-width: 150px;
      border-radius: 8px;
      cursor: pointer;
      border: 1px solid rgba(255,255,255,0.2);
      transition: transform 0.15s, box-shadow 0.15s;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    }

    .question-inline-img img:hover {
      transform: scale(1.05);
      box-shadow: 0 4px 16px rgba(0,0,0,0.2);
    }

    /* Grid options cho nhi?u ?nh */
    .options-list.grid-options {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 12px;
    }

    .options-list.grid-options .option-item {
      flex-direction: column;
      text-align: center;
      padding: 12px;
    }

    .options-list.grid-options .option-item .option-text img {
      max-height: 80px;
      max-width: 100%;
    }

    /* ========== BOOLEAN ========== */
    .boolean-buttons {
      display: flex;
      gap: clamp(16px, 4vw, 32px);
      justify-content: center;
      flex-wrap: wrap;
      padding: clamp(24px, 5vw, 48px) 0;
    }

    .bool-btn {
      padding: clamp(24px, 4.5vw, 40px) clamp(48px, 10vw, 80px);
      font-size: clamp(24px, 4vw, 36px);
      font-weight: 800;
      border: 4px solid #e2e8f0;
      border-radius: clamp(18px, 3vw, 28px);
      cursor: pointer;
      transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      background: linear-gradient(135deg, #ffffff 0%, #f8fafc 100%);
      min-width: clamp(160px, 25vw, 220px);
      box-shadow: 0 4px 12px rgba(0,0,0,0.08);
    }

    .bool-btn:hover {
      transform: translateY(-5px);
      box-shadow: 0 12px 28px rgba(0,0,0,0.15);
    }

    .bool-btn.true-btn:hover {
      background: linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%);
      border-color: #22c55e;
      color: #15803d;
      box-shadow: 0 12px 28px rgba(34, 197, 94, 0.3);
    }

    .bool-btn.true-btn.selected {
      background: linear-gradient(135deg, #bbf7d0 0%, #86efac 100%);
      border-color: #16a34a;
      color: #166534;
      box-shadow: 0 6px 16px rgba(22, 163, 74, 0.3);
      transform: translateY(-2px);
    }

    .bool-btn.false-btn:hover {
      background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
      border-color: #ef4444;
      color: #b91c1c;
      box-shadow: 0 8px 20px rgba(239, 68, 68, 0.25);
    }

    .bool-btn.false-btn.selected {
      background: linear-gradient(135deg, #fecaca 0%, #fca5a5 100%);
      border-color: #dc2626;
      color: #991b1b;
      box-shadow: 0 6px 16px rgba(220, 38, 38, 0.3);
      transform: translateY(-2px);
    }

    .bool-btn.correct {
      background: linear-gradient(135deg, #bbf7d0 0%, #86efac 100%) !important;
      border-color: #16a34a !important;
      color: #166534 !important;
      box-shadow: 0 8px 24px rgba(22, 163, 74, 0.35) !important;
    }

    .bool-btn.wrong {
      background: linear-gradient(135deg, #fecaca 0%, #fca5a5 100%) !important;
      border-color: #dc2626 !important;
      color: #991b1b !important;
      box-shadow: 0 8px 24px rgba(220, 38, 38, 0.35) !important;
    }

    @media (max-width: 400px) {
      .boolean-buttons {
        flex-direction: column;
        align-items: stretch;
      }
      .bool-btn {
        width: 100%;
      }
    }

    /* ========== FILL ========== */
    .fill-text {
      font-size: clamp(15px, 2.5vw, 18px);
      line-height: 2.2;
    }

    .fill-input {
      border: none;
      border-bottom: 3px solid #3b82f6;
      background: #eff6ff;
      padding: 10px 18px;
      font-size: clamp(20px, 3vw, 28px);
      min-width: clamp(100px, 25vw, 180px);
      text-align: center;
      border-radius: 8px 8px 0 0;
      transition: border-color 0.2s, background 0.2s;
      font-weight: 500;
    }

    .fill-input:focus {
      outline: none;
      border-color: #2563eb;
      background: #dbeafe;
    }

    .fill-input.large {
      width: 100%;
      padding: clamp(18px, 3.5vw, 28px);
      font-size: clamp(22px, 3.5vw, 32px);
      border-radius: 16px;
      border: 3px solid #e2e8f0;
      background: #f8fafc;
      font-weight: 500;
    }

    .fill-input.large:focus {
      border-color: #3b82f6;
      background: #f0f9ff;
    }

    /* Fill input inline (trong content) */
    .fill-input-inline {
      display: inline-block;
      min-width: 100px;
      max-width: 250px;
      padding: 8px 16px;
      border: none;
      border-bottom: 3px solid #7c3aed;
      background: #f5f3ff;
      font-size: inherit;
      text-align: center;
      border-radius: 8px 8px 0 0;
      margin: 0 6px;
      vertical-align: baseline;
      transition: all 0.2s;
      font-weight: 500;
    }

    .fill-input-inline:focus {
      outline: none;
      border-color: #a855f7;
      background: #ede9fe;
      box-shadow: 0 4px 12px rgba(139, 92, 246, 0.2);
    }

    .fill-input-inline::placeholder {
      color: #a78bfa;
    }

    /* Question content full (khi cÃƒÂ³ inline blanks) */
    .question-content-full {
      flex: 1;
      padding: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .question-content-full .question-text-blanks {
      font-size: clamp(24px, 4vw, 36px);
      line-height: 2.2;
      text-align: center;
    }

    .question-footer.centered {
      text-align: center;
      padding: 16px;
    }

    .fill-blank {
      display: inline-block;
      min-width: clamp(60px, 15vw, 100px);
      border-bottom: 2px dashed #3b82f6;
      margin: 0 4px;
      text-align: center;
      color: #3b82f6;
    }

    /* ========== FILLKEOTHA ========== */
    .fillkeotha-text {
      font-size: clamp(15px, 2.5vw, 18px);
      line-height: 2.4;
    }

    .fill-slot {
      display: inline-block;
      min-width: clamp(70px, 18vw, 100px);
      padding: 4px 14px;
      border: 2px dashed #94a3b8;
      border-radius: 8px;
      margin: 0 4px;
      text-align: center;
      vertical-align: middle;
      transition: all 0.15s;
    }

    .fill-slot.preview {
      border-color: #a855f7;
      background: linear-gradient(135deg, #f5f3ff, #ede9fe);
      color: #7c3aed;
      font-weight: 600;
      border-style: solid;
    }

    .fill-slot.drag-over {
      border-color: #3b82f6;
      background: #eff6ff;
    }

    .fill-slot.filled {
      border-style: solid;
      border-color: #22c55e;
      background: #dcfce7;
    }

    .fill-options {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 20px;
      justify-content: center;
    }

    .fill-option {
      padding: 10px 20px;
      background: #dbeafe;
      border: 2px solid #3b82f6;
      border-radius: 8px;
      cursor: grab;
      font-weight: 500;
      transition: transform 0.2s;
    }

    .fill-option.dragging {
      opacity: 0.5;
      transform: scale(0.95);
    }

    /* ========== SORT ========== */
    .sort-list {
      display: flex;
      flex-direction: column;
      gap: clamp(12px, 2vw, 20px);
    }

    .sort-item {
      display: flex;
      align-items: center;
      gap: clamp(14px, 2.5vw, 24px);
      padding: clamp(18px, 3vw, 28px) clamp(20px, 3.5vw, 32px);
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
      border: 3px solid #e2e8f0;
      border-radius: clamp(12px, 2vw, 18px);
      cursor: grab;
      transition: all 0.2s;
      font-size: clamp(20px, 3vw, 28px);
      font-weight: 500;
      min-height: clamp(60px, 9vw, 80px);
    }

    .sort-item:hover {
      border-color: #3b82f6;
      transform: translateY(-2px);
      box-shadow: 0 6px 16px rgba(59, 130, 246, 0.15);
    }

    .sort-item.dragging {
      opacity: 0.5;
      background: #dbeafe;
    }

    .sort-item.drag-over {
      border-color: #3b82f6;
      transform: translateY(4px);
    }

    .sort-handle {
      color: #64748b;
      font-size: clamp(18px, 2.5vw, 24px);
    }

    .sort-number {
      width: clamp(36px, 5vw, 52px);
      height: clamp(36px, 5vw, 52px);
      border-radius: 50%;
      background: linear-gradient(135deg, #e2e8f0, #cbd5e1);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: clamp(16px, 2.5vw, 24px);
      flex-shrink: 0;
    }

    /* ========== SAPXEPCAU ========== */
    .sentence-container {
      display: flex;
      flex-direction: column;
      gap: clamp(24px, 4vw, 40px);
    }

    .sentence-result {
      min-height: clamp(80px, 12vw, 120px);
      padding: clamp(18px, 3vw, 28px);
      border: 3px dashed #94a3b8;
      border-radius: clamp(14px, 2.5vw, 22px);
      display: flex;
      flex-wrap: wrap;
      gap: clamp(10px, 2vw, 16px);
      align-items: center;
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
    }

    .sentence-result.drag-over {
      border-color: #3b82f6;
      background: linear-gradient(135deg, #eff6ff, #dbeafe);
    }

    .sentence-words {
      display: flex;
      flex-wrap: wrap;
      gap: clamp(10px, 2vw, 16px);
      justify-content: center;
    }

    .sentence-word {
      padding: clamp(14px, 2.5vw, 22px) clamp(20px, 3.5vw, 32px);
      background: linear-gradient(135deg, #dbeafe, #bfdbfe);
      border: 3px solid #3b82f6;
      border-radius: clamp(10px, 2vw, 16px);
      cursor: grab;
      font-weight: 600;
      font-size: clamp(18px, 3vw, 28px);
      transition: all 0.2s;
      box-shadow: 0 3px 10px rgba(59, 130, 246, 0.2);
    }

    .sentence-word:hover {
      transform: translateY(-3px);
      box-shadow: 0 6px 16px rgba(59, 130, 246, 0.3);
    }

    .sentence-word.dragging {
      opacity: 0.5;
      transform: scale(0.95);
    }

    .placeholder-text {
      color: #94a3b8;
      font-style: italic;
      font-size: clamp(16px, 2.5vw, 22px);
    }

    /* ========== GHEPNOI ========== */
    .match-container {
      display: flex;
      gap: clamp(32px, 6vw, 60px);
      justify-content: center;
      position: relative;
      padding: clamp(16px, 3vw, 32px);
    }

    .match-left,
    .match-right {
      display: flex;
      flex-direction: column;
      gap: clamp(14px, 2.5vw, 24px);
    }

    .match-left-item,
    .match-right-item {
      padding: clamp(16px, 3vw, 28px) clamp(20px, 4vw, 36px);
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
      border: 3px solid #e2e8f0;
      border-radius: clamp(12px, 2vw, 20px);
      cursor: pointer;
      transition: all 0.2s;
      font-size: clamp(18px, 3vw, 28px);
      font-weight: 500;
      display: flex;
      align-items: center;
      gap: clamp(10px, 2vw, 18px);
      min-height: clamp(60px, 10vw, 90px);
    }

    .match-left-item:hover,
    .match-right-item:hover {
      border-color: #3b82f6;
      transform: translateY(-2px);
      box-shadow: 0 6px 16px rgba(59, 130, 246, 0.2);
    }

    .match-left-item.selected {
      border-color: #3b82f6;
      background: linear-gradient(135deg, #dbeafe, #bfdbfe);
      box-shadow: 0 6px 20px rgba(59, 130, 246, 0.25);
    }

    .match-left-item.matched,
    .match-right-item.matched {
      border-color: #22c55e;
      background: linear-gradient(135deg, #dcfce7, #bbf7d0);
      box-shadow: 0 4px 12px rgba(34, 197, 94, 0.2);
    }

    .ghep-badge {
      width: clamp(36px, 5vw, 52px);
      height: clamp(36px, 5vw, 52px);
      border-radius: 50%;
      background: linear-gradient(135deg, #e2e8f0, #cbd5e1);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: clamp(16px, 2.5vw, 24px);
      flex-shrink: 0;
    }

    .match-left-item.selected .ghep-badge,
    .match-right-item.matched .ghep-badge {
      background: linear-gradient(135deg, #3b82f6, #2563eb);
      color: white;
    }

    .match-left-item.matched .ghep-badge {
      background: linear-gradient(135deg, #22c55e, #16a34a);
      color: white;
    }

    .ghep-text {
      flex: 1;
    }

    .match-lines {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }

    /* ========== GHEPHINH (GhÃƒÂ©p hÃƒÂ¬nh ?nh v?i text) ========== */
    .ghephinh-slide .match-container {
      gap: clamp(16px, 3vw, 28px);
    }

    .ghephinh-slide .match-left,
    .ghephinh-slide .match-right {
      gap: clamp(12px, 2.5vw, 20px);
    }

    .ghephinh-slide .match-left-item.ghep-image {
      min-height: clamp(80px, 15vw, 140px);
      padding: clamp(10px, 2vw, 16px);
    }

    .ghephinh-slide .match-left-item.ghep-image img {
      max-width: clamp(80px, 18vw, 160px);
      max-height: clamp(70px, 12vw, 120px);
      width: auto;
      height: auto;
      object-fit: contain;
      border-radius: clamp(8px, 1.5vw, 12px);
    }

    .ghephinh-slide .match-right-item {
      min-height: clamp(60px, 10vw, 90px);
      font-size: clamp(18px, 3vw, 26px);
    }

    .ghephinh-slide .ghep-badge {
      min-width: clamp(36px, 6vw, 52px);
      height: clamp(36px, 6vw, 52px);
      font-size: clamp(16px, 2.5vw, 22px);
    }

    /* ========== GHEPHINH MEMORY CARDS ========== */
    .ghephinh-container {
      display: flex;
      flex-direction: column;
      gap: clamp(20px, 4vw, 36px);
    }

    .ghephinh-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(clamp(120px, 20vw, 180px), 1fr));
      gap: clamp(14px, 2.5vw, 24px);
    }

    .ghephinh-card {
      aspect-ratio: 1;
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
      border: 3px solid #e2e8f0;
      border-radius: clamp(14px, 2.5vw, 20px);
      overflow: hidden;
      cursor: pointer;
      transition: all 0.2s;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
    }

    .ghephinh-card:hover {
      border-color: #3b82f6;
      transform: scale(1.03);
      box-shadow: 0 6px 16px rgba(59, 130, 246, 0.2);
    }

    .ghephinh-card.flipped {
      background: linear-gradient(135deg, #dbeafe, #bfdbfe);
      border-color: #3b82f6;
    }

    .ghephinh-card.matched {
      background: linear-gradient(135deg, #dcfce7, #bbf7d0);
      border-color: #22c55e;
      pointer-events: none;
    }

    .ghephinh-card img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .ghephinh-card .card-text {
      font-size: clamp(16px, 2.5vw, 22px);
      font-weight: 600;
      text-align: center;
      padding: clamp(10px, 2vw, 16px);
      word-break: break-word;
    }

    .ghephinh-card .card-back {
      font-size: clamp(36px, 7vw, 56px);
    }

    .ghephinh-score {
      text-align: center;
      padding: clamp(14px, 2.5vw, 20px);
      background: linear-gradient(135deg, #f0f9ff, #e0f2fe);
      border-radius: clamp(10px, 2vw, 16px);
      font-weight: 600;
      font-size: clamp(18px, 3vw, 26px);
      color: #0369a1;
    }

    /* ========== PUZZLE (alias for ghephinh) ========== */
    .puzzle-container {
      display: flex;
      flex-direction: column;
      gap: clamp(20px, 4vw, 36px);
    }

    .puzzle-slots {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
      gap: clamp(14px, 2.5vw, 24px);
    }

    .puzzle-slot {
      min-height: clamp(70px, 10vw, 100px);
      padding: clamp(12px, 2vw, 20px);
      border: 3px dashed #94a3b8;
      border-radius: clamp(12px, 2vw, 18px);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s;
      font-size: clamp(18px, 3vw, 26px);
    }

    .puzzle-slot.drag-over {
      border-color: #3b82f6;
      background: linear-gradient(135deg, #eff6ff, #dbeafe);
    }

    .puzzle-slot.filled {
      border-style: solid;
      border-color: #22c55e;
      background: linear-gradient(135deg, #dcfce7, #bbf7d0);
    }

    .puzzle-pieces {
      display: flex;
      flex-wrap: wrap;
      gap: clamp(14px, 2.5vw, 22px);
      justify-content: center;
      min-height: clamp(70px, 10vw, 100px);
      padding: clamp(18px, 3vw, 28px);
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
      border-radius: clamp(14px, 2.5vw, 20px);
    }

    .puzzle-piece {
      padding: clamp(14px, 2.5vw, 22px) clamp(20px, 3.5vw, 32px);
      background: linear-gradient(135deg, #dbeafe, #bfdbfe);
      border: 3px solid #3b82f6;
      border-radius: clamp(12px, 2vw, 16px);
      cursor: grab;
      font-size: clamp(18px, 3vw, 26px);
      font-weight: 600;
      transition: all 0.2s;
      user-select: none;
      -webkit-user-select: none;
    }

    .puzzle-piece:hover {
      transform: translateY(-3px);
      box-shadow: 0 6px 16px rgba(59, 130, 246, 0.35);
    }

    .puzzle-piece.dragging {
      opacity: 0.5;
      transform: scale(0.95);
    }

    /* ========== ESSAY ========== */
    .essay-input {
      width: 100%;
      box-sizing: border-box;
      padding: clamp(18px, 3vw, 28px);
      border: 3px solid #e2e8f0;
      border-radius: clamp(14px, 2.5vw, 20px);
      font-size: clamp(18px, 3vw, 26px);
      line-height: 1.7;
      resize: vertical;
      min-height: clamp(180px, 30vh, 300px);
      font-family: inherit;
    }

    .essay-input:focus {
      border-color: #3b82f6;
      outline: none;
      box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.15);
    }

    .essay-counter {
      text-align: right;
      font-size: clamp(14px, 2vw, 18px);
      color: #64748b;
      margin-top: 12px;
      font-weight: 500;
    }

    .essay-editable:empty:before {
      content: attr(data-placeholder);
      color: #94a3b8;
      pointer-events: none;
      font-style: italic;
    }

    .essay-editable:focus {
      outline: none;
      border-color: #3b82f6 !important;
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.12);
    }

    .essay-format-btn:hover, .essay-insert-img-btn:hover, .essay-attach-file-btn:hover {
      background: #e0f2fe !important;
    }

    .essay-submit-btn:hover {
      background: #164e6b !important;
      transform: translateY(-1px);
    }

    .essay-submit-btn:active {
      transform: translateY(0);
    }

    @media (max-width: 640px) {
      .essay-student-body {
        grid-template-columns: 1fr !important;
        grid-template-rows: auto auto !important;
      }
      .essay-student-right {
        grid-row: auto !important;
        grid-column: auto !important;
      }
      .essay-attach-section {
        grid-row: auto !important;
        grid-column: auto !important;
      }
    }

    /* ========== UPLOAD ========== */
    .upload-zone {
      border: 3px dashed #94a3b8;
      border-radius: clamp(18px, 3vw, 28px);
      padding: clamp(36px, 6vw, 64px);
      text-align: center;
      transition: all 0.2s;
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
    }

    .upload-zone.drag-over {
      border-color: #3b82f6;
      background: linear-gradient(135deg, #eff6ff, #dbeafe);
    }

    .upload-label {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: clamp(14px, 2.5vw, 24px);
      cursor: pointer;
    }

    .upload-icon {
      font-size: clamp(48px, 8vw, 72px);
    }

    .upload-text {
      font-size: clamp(20px, 3vw, 28px);
      font-weight: 600;
      color: #3b82f6;
    }

    .upload-hint {
      font-size: clamp(16px, 2.5vw, 20px);
      color: #64748b;
      margin-top: 8px;
    }

    .file-preview {
      display: flex;
      align-items: center;
      gap: clamp(16px, 3vw, 28px);
      padding: clamp(18px, 3vw, 28px);
      background: linear-gradient(135deg, #f8fafc, #f1f5f9);
      border-radius: clamp(12px, 2vw, 18px);
      margin-top: 20px;
      font-size: clamp(16px, 2.5vw, 22px);
    }

    .file-preview.oversize {
      background: linear-gradient(135deg, #fee2e2, #fecaca);
    }

    /* ========== QUANTAM / WORDCLOUD ========== */
    .quantam-input-container {
      display: flex;
      gap: clamp(14px, 2.5vw, 20px);
      margin-bottom: clamp(20px, 4vw, 32px);
    }

    .quantam-input {
      flex: 1;
      padding: clamp(16px, 3vw, 26px);
      border: 3px solid #e2e8f0;
      border-radius: clamp(12px, 2vw, 18px);
      font-size: clamp(18px, 3vw, 26px);
      font-family: inherit;
    }

    .quantam-input:focus {
      border-color: #3b82f6;
      outline: none;
      box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.15);
    }

    .quantam-cloud {
      min-height: clamp(250px, 40vh, 400px);
      background: linear-gradient(135deg, #0b1220, #1e293b);
      border-radius: clamp(16px, 3vw, 24px);
      padding: clamp(20px, 4vw, 36px);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .cloud-words {
      text-align: center;
      line-height: 2.2;
    }

    .cloud-word {
      display: inline-block;
      margin: clamp(4px, 1vw, 8px) clamp(8px, 1.5vw, 14px);
      transition: transform 0.2s;
    }

    .cloud-word:hover {
      transform: scale(1.15);
    }

    /* ========== BINHCHONSAO ========== */
    .star-rating-container {
      text-align: center;
      padding: clamp(24px, 5vw, 48px) 0;
    }

    .star-rating {
      font-size: clamp(48px, 10vw, 80px);
      cursor: pointer;
      display: inline-flex;
      gap: clamp(6px, 1.5vw, 14px);
    }

    .star-rating .star {
      color: #e2e8f0;
      transition: color 0.15s, transform 0.15s;
    }

    .star-rating .star:hover {
      transform: scale(1.2);
    }

    .star-rating .star.active {
      color: #fbbf24;
    }

    .star-rating .star.selected {
      color: #f59e0b;
      filter: drop-shadow(0 2px 6px rgba(245, 158, 11, 0.5));
    }

    .star-label {
      margin-top: clamp(14px, 2.5vw, 24px);
      font-size: clamp(18px, 3vw, 26px);
      color: #64748b;
      font-weight: 500;
    }

    /* ========== MASTER ========== */
    .master-slide {
      text-align: center;
    }

    .master-header {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      margin-bottom: 24px;
    }

    .master-icon {
      font-size: 48px;
    }

    .master-controls {
      display: flex;
      gap: 16px;
      justify-content: center;
      margin: 24px 0;
    }

    .master-leaderboard {
      background: #f8fafc;
      border-radius: 16px;
      padding: 20px;
      margin-top: 24px;
    }

    .leaderboard-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      border-bottom: 1px solid #e2e8f0;
    }

    .leaderboard-item.top-1 { background: #fef3c7; }
    .leaderboard-item.top-2 { background: #f3f4f6; }
    .leaderboard-item.top-3 { background: #fed7aa; }

    /* ========== MASTERMEDIA ========== */
    .mastermedia-slide {
      position: relative;
    }

    .mastermedia-title {
      font-size: clamp(18px, 4vw, 24px);
      font-weight: 700;
      color: #1e293b;
      margin-bottom: 12px;
      text-align: center;
    }

    .mastermedia-desc {
      text-align: center;
      color: #64748b;
      margin-bottom: 16px;
    }

    .mastermedia-player {
      position: relative;
      width: 100%;
      border-radius: 12px;
      overflow: hidden;
      background: #000;
    }

    .mastermedia-player video,
    .mastermedia-player audio,
    .mastermedia-player iframe {
      width: 100%;
      max-height: 60vh;
      display: block;
    }

    .mastermedia-player audio {
      height: 60px;
    }

    .mastermedia-cue-overlay {
      position: absolute;
      inset: 0;
      background: rgba(0,0,0,0.85);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      z-index: 10;
    }

    .mastermedia-progress {
      position: relative;
      height: 8px;
      background: #e2e8f0;
      border-radius: 4px;
      margin-top: 12px;
    }

    .cue-markers {
      position: relative;
      width: 100%;
      height: 100%;
    }

    .cue-marker {
      position: absolute;
      width: 12px;
      height: 12px;
      background: #f59e0b;
      border-radius: 50%;
      top: 50%;
      transform: translate(-50%, -50%);
      cursor: pointer;
    }

    .mastermedia-timeline {
      margin-top: 20px;
      background: #f8fafc;
      border-radius: 12px;
      padding: 16px;
    }

    .mastermedia-timeline h4 {
      margin-bottom: 12px;
      color: #1e293b;
    }

    .cue-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .cue-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 14px;
      background: white;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
    }

    .cue-time {
      font-weight: 700;
      color: #3b82f6;
      font-size: 13px;
      min-width: 50px;
    }

    .cue-text {
      flex: 1;
      font-size: 14px;
    }

    .mastermedia-controls {
      display: flex;
      gap: 12px;
      justify-content: center;
      margin-top: 16px;
    }

    .mastermedia-controls button {
      padding: 10px 20px;
      background: #3b82f6;
      color: white;
      border: none;
      border-radius: 8px;
      cursor: pointer;
      font-weight: 600;
    }

    /* ========== MINDMAP ========== */
    .mindmap-container {
      min-height: 400px;
      background: #0b1220;
      border-radius: 16px;
      overflow: hidden;
      position: relative;
    }

    .mindmap-tools {
      display: flex;
      gap: 8px;
      margin-top: 12px;
      justify-content: center;
    }

    .mm-tool {
      padding: 8px 16px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      background: white;
      cursor: pointer;
    }

    .mm-tree {
      padding: 24px;
    }

    .mm-node {
      margin-left: 24px;
      padding-left: 16px;
      border-left: 2px solid var(--node-color, #3b82f6);
    }

    .mm-node-content {
      padding: 8px 16px;
      background: var(--node-color, #3b82f6);
      color: white;
      border-radius: 8px;
      display: inline-block;
      margin: 4px 0;
    }

    /* ========== SPINNER ========== */
    .spinner {
      width: 40px;
      height: 40px;
      border: 3px solid #e2e8f0;
      border-top-color: #3b82f6;
      border-radius: 50%;
      animation: spin 1s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    /* ========== TITLE SLIDE ========== */
    .title-slide .title-slide-content {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: calc(100vh - 100px);
      height: 100%;
      width: 100%;
      text-align: center;
      padding: 40px 20px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border-radius: 20px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.25);
    }
    .title-slide .title-icon {
      font-size: clamp(48px, 10vw, 72px);
      margin-bottom: 20px;
      filter: drop-shadow(0 4px 8px rgba(0,0,0,0.2));
    }
    .title-slide .title-text {
      font-size: clamp(24px, 5vw, 42px);
      font-weight: 800;
      color: white;
      line-height: 1.3;
      margin: 0 0 16px 0;
      text-shadow: 2px 2px 8px rgba(0,0,0,0.25);
      max-width: 90%;
    }
    .title-slide .title-subtitle {
      font-size: clamp(14px, 2.5vw, 20px);
      color: rgba(255,255,255,0.9);
      font-weight: 500;
      margin: 0;
    }

    /* ========== SMOOTH TRANSITIONS ========== */
    .slide {
      transition: opacity 0.3s ease, transform 0.3s ease;
    }
    .slide.active {
      opacity: 1;
      transform: translateX(0);
    }
    .slide:not(.active) {
      opacity: 0;
      position: absolute;
      pointer-events: none;
    }

    /* ========== RESPONSIVE - Mobile First ========== */
    
    /* === Extra Small (< 360px) - ÃƒÂi?n tho?i nh? === */
    @media (max-width: 359px) {
      .slide-content {
        padding: 12px;
        min-height: auto;
      }
      .question-text {
        font-size: 15px;
        margin-bottom: 12px;
      }
      .question-content {
        padding: 10px;
        font-size: 14px;
      }
      .option-item {
        padding: 10px;
        gap: 8px;
      }
      .option-letter {
        width: 28px;
        height: 28px;
        font-size: 12px;
      }
      .option-text {
        font-size: 14px;
      }
      .submit-btn {
        width: 100%;
        padding: 12px 16px;
        font-size: 14px;
      }
      .bool-btn {
        padding: 12px 16px;
        font-size: 14px;
      }
      .boolean-buttons {
        flex-direction: column;
        gap: 8px;
      }
      .fill-input {
        min-width: 80px;
        font-size: 14px;
      }
      .essay-input {
        min-height: 120px;
        font-size: 14px;
      }
      .upload-zone {
        padding: 20px;
      }
      .upload-icon {
        font-size: 32px;
      }
      .star-rating {
        font-size: 32px;
      }
      .master-icon {
        font-size: 32px;
      }
      .quantam-input-container {
        flex-direction: column;
      }
      .match-container {
        flex-direction: column;
        gap: 16px;
      }
      .match-column {
        width: 100%;
      }
      .ghephinh-grid {
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 8px !important;
      }
      /* Ghephinh matching mode - mobile */
      .ghephinh-slide .match-container {
        flex-direction: column;
        gap: 12px;
      }
      .ghephinh-slide .match-left-item.ghep-image {
        min-height: 60px;
        padding: 8px;
      }
      .ghephinh-slide .match-left-item.ghep-image img {
        max-width: 60px;
        max-height: 50px;
      }
      .ghephinh-slide .ghep-badge {
        min-width: 28px;
        height: 28px;
        font-size: 13px;
      }
      .sort-item {
        padding: 10px 12px;
        font-size: 14px;
      }
    }

    /* === Small (360-480px) - ÃƒÂi?n tho?i thu?ng === */
    @media (min-width: 360px) and (max-width: 479px) {
      .slide-content {
        padding: 14px;
      }
      .question-text {
        font-size: 16px;
      }
      .option-item {
        padding: 12px;
      }
      .option-letter {
        width: 32px;
        height: 32px;
      }
      .option-text {
        font-size: 15px;
      }
      .submit-btn {
        width: 100%;
        padding: 14px 20px;
        font-size: 15px;
      }
      .boolean-buttons {
        flex-direction: column;
        gap: 10px;
      }
      .bool-btn {
        padding: 14px 20px;
        font-size: 15px;
      }
      .fill-slot {
        min-width: 80px;
        padding: 3px 10px;
      }
      .match-container {
        flex-direction: column;
        gap: 20px;
      }
      .ghephinh-grid {
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 10px !important;
      }
      /* Ghephinh matching mode - small */
      .ghephinh-slide .match-left-item.ghep-image {
        min-height: 70px;
        padding: 10px;
      }
      .ghephinh-slide .match-left-item.ghep-image img {
        max-width: 70px;
        max-height: 60px;
      }
      .ghephinh-slide .ghep-badge {
        min-width: 32px;
        height: 32px;
        font-size: 14px;
      }
    }

    /* === Medium (480-768px) - ÃƒÂi?n tho?i ngang / Tablet nh? === */
    @media (min-width: 480px) and (max-width: 767px) {
      .slide-content {
        padding: 16px;
      }
      .question-text {
        font-size: 17px;
      }
      .submit-btn {
        width: auto;
        min-width: 200px;
      }
      .boolean-buttons {
        flex-direction: row;
        gap: 12px;
      }
      .bool-btn {
        flex: 1;
        max-width: 200px;
      }
      .match-container {
        flex-direction: row;
        flex-wrap: wrap;
        gap: 16px;
      }
      .match-column {
        flex: 1;
        min-width: 180px;
      }
      .ghephinh-grid {
        grid-template-columns: repeat(3, 1fr) !important;
      }
    }

    /* === Large (768-1024px) - Tablet === */
    @media (min-width: 768px) and (max-width: 1023px) {
      .slide-content {
        padding: 20px;
      }
      .question-text {
        font-size: 19px;
      }
      .option-item {
        padding: 14px 16px;
      }
      .option-letter {
        width: 36px;
        height: 36px;
      }
      .bool-btn {
        padding: 18px 40px;
        font-size: 17px;
      }
      .essay-input {
        min-height: 180px;
      }
      .ghephinh-grid {
        grid-template-columns: repeat(4, 1fr) !important;
      }
      .quantam-cloud {
        min-height: 350px;
      }
      .master-controls {
        flex-wrap: wrap;
      }
    }

    /* === Extra Large (1024px+) - Desktop === */
    @media (min-width: 1024px) {
      .slide-content {
        padding: 24px;
        max-width: 900px;
        margin: 0 auto;
      }
      .question-text {
        font-size: 20px;
      }
      .option-item {
        padding: 16px;
      }
      .option-letter {
        width: 40px;
        height: 40px;
      }
      .option-text {
        font-size: 17px;
      }
      .bool-btn {
        padding: 20px 48px;
        font-size: 18px;
      }
      .essay-input {
        min-height: 220px;
        font-size: 17px;
      }
      .upload-zone {
        padding: 48px;
      }
      .star-rating {
        font-size: 56px;
      }
      .quantam-cloud {
        min-height: 400px;
      }
      .mindmap-container {
        min-height: 500px;
      }
    }

    /* === Wide Screen (1440px+) - MÃƒÂ n hÃƒÂ¬nh l?n === */
    @media (min-width: 1440px) {
      .slide-content {
        max-width: 1000px;
        padding: 32px;
      }
      .question-text {
        font-size: 22px;
      }
    }

    /* === Touch Device Optimizations === */
    @media (hover: none) and (pointer: coarse) {
      .option-item {
        min-height: 48px;
      }
      .submit-btn {
        min-height: 48px;
      }
      .bool-btn {
        min-height: 48px;
      }
      .fill-option {
        min-height: 44px;
        padding: 12px 20px;
      }
      .sort-item {
        min-height: 48px;
      }
      .match-item {
        min-height: 44px;
      }
      .mm-tool {
        min-height: 44px;
        padding: 10px 18px;
      }
      /* Larger tap targets */
      .option-item:active,
      .bool-btn:active,
      .sort-item:active {
        transform: scale(0.98);
      }
    }

    /* === Landscape Phone === */
    @media (max-height: 500px) and (orientation: landscape) {
      .slide-content {
        padding: 10px 16px;
        min-height: auto;
      }
      .question-text {
        font-size: 15px;
        margin-bottom: 8px;
      }
      .question-media img,
      .question-media video {
        max-height: 180px;
      }
      .options-list {
        gap: 6px;
      }
      .option-item {
        padding: 8px 12px;
      }
      .boolean-buttons {
        flex-direction: row;
        margin: 12px 0;
      }
      .bool-btn {
        padding: 10px 24px;
        font-size: 14px;
      }
      .essay-input {
        min-height: 80px;
      }
      .upload-zone {
        padding: 16px;
      }
      .star-rating {
        font-size: 36px;
      }
      .quantam-cloud,
      .mindmap-container {
        min-height: 200px;
      }
      .submit-btn {
        padding: 10px 24px;
        margin-top: 10px;
      }
    }

    /* === Safe Area (Notch, Rounded Corners) === */
    @supports (padding: env(safe-area-inset-bottom)) {
      .slide-content {
        padding-left: max(16px, env(safe-area-inset-left));
        padding-right: max(16px, env(safe-area-inset-right));
        padding-bottom: max(16px, env(safe-area-inset-bottom));
      }
      .submit-btn {
        margin-bottom: env(safe-area-inset-bottom);
      }
    }

    /* === High Contrast Mode === */
    @media (prefers-contrast: high) {
      .option-item {
        border-width: 3px;
      }
      .option-item.selected {
        border-color: #1d4ed8;
        background: #bfdbfe;
      }
      .fill-slot {
        border-width: 3px;
      }
      .submit-btn {
        border: 3px solid #1e40af;
      }
    }

    /* === Reduced Motion === */
    @media (prefers-reduced-motion: reduce) {
      .option-item,
      .bool-btn,
      .submit-btn,
      .sort-item,
      .fill-option,
      .cloud-word,
      .spinner {
        transition: none !important;
        animation: none !important;
      }
    }

    /* === Print Styles === */
    @media print {
      .slide-content {
        padding: 0;
        min-height: auto;
      }
      .submit-btn,
      .mm-tool,
      .master-controls {
        display: none !important;
      }
      .question-media img {
        max-height: 300px;
      }
    }

    /* === Dark Mode Support === */
    @media (prefers-color-scheme: dark) {
      .slide-content:not(.light-mode) {
        background: #0f172a;
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .question-title {
        background: linear-gradient(135deg, rgba(99, 102, 241, 0.95), rgba(79, 70, 229, 0.9));
        color: #fff;
      }
      .slide-content:not(.light-mode) .question-text {
        color: #f1f5f9;
      }
      .slide-content:not(.light-mode) .question-content-col {
        background: rgba(30, 41, 59, 0.95);
        border-color: rgba(71, 85, 105, 0.5);
      }
      .slide-content:not(.light-mode) .question-options-col {
        background: rgba(15, 23, 42, 0.8);
        border-color: rgba(51, 65, 85, 0.5);
      }
      .slide-content:not(.light-mode) .question-text-content {
        color: #f1f5f9;
      }
      .slide-content:not(.light-mode) .question-content {
        background: #334155;
        border-left-color: #60a5fa;
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .option-item {
        background: rgba(51, 65, 85, 0.8);
        border-color: rgba(71, 85, 105, 0.6);
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .option-item:hover {
        background: rgba(59, 130, 246, 0.2);
        border-color: #60a5fa;
      }
      .slide-content:not(.light-mode) .option-item.selected {
        background: rgba(37, 99, 235, 0.3);
        border-color: #3b82f6;
        box-shadow: 0 0 12px rgba(59, 130, 246, 0.25);
      }
      .slide-content:not(.light-mode) .bool-btn {
        background: rgba(51, 65, 85, 0.8);
        border-color: rgba(71, 85, 105, 0.6);
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .bool-btn:hover {
        background: rgba(59, 130, 246, 0.2);
        border-color: #60a5fa;
      }
      .slide-content:not(.light-mode) .bool-btn.selected {
        background: rgba(37, 99, 235, 0.4);
        border-color: #3b82f6;
      }
      .slide-content:not(.light-mode) .essay-input,
      .slide-content:not(.light-mode) .essay-editable {
        background: rgba(30, 41, 59, 0.9);
        border-color: rgba(71, 85, 105, 0.6);
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .fill-input {
        background: rgba(30, 41, 59, 0.9);
        border-color: #60a5fa;
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .sort-item {
        background: rgba(51, 65, 85, 0.8);
        border-color: rgba(71, 85, 105, 0.6);
        color: #e2e8f0;
      }
      .slide-content:not(.light-mode) .upload-zone {
        border-color: rgba(71, 85, 105, 0.6);
        background: rgba(30, 41, 59, 0.6);
        color: #94a3b8;
      }
      .slide-content:not(.light-mode) .hint-text,
      .slide-content:not(.light-mode) .empty-state {
        color: #94a3b8;
      }
      .slide-content:not(.light-mode) .question-footer {
        border-top-color: rgba(71, 85, 105, 0.4);
      }
      .slide-content:not(.light-mode) .star-rating .star {
        color: #64748b;
      }
      .slide-content:not(.light-mode) .star-rating .star.active,
      .slide-content:not(.light-mode) .star-rating .star:hover {
        color: #fbbf24;
      }
    }

    /* Dark mode m?c d?nh cho teacher.html */
    body.dark .slide-content,
    .slide-content.dark-mode {
      background: #0f172a;
      color: #e2e8f0;
    }
    body.dark .question-title,
    .slide-content.dark-mode .question-title {
      background: linear-gradient(135deg, rgba(99, 102, 241, 0.95), rgba(79, 70, 229, 0.9));
      color: #fff;
    }
    body.dark .question-content-col,
    .slide-content.dark-mode .question-content-col {
      background: rgba(30, 41, 59, 0.95);
      border-color: rgba(71, 85, 105, 0.5);
    }
    body.dark .question-options-col,
    .slide-content.dark-mode .question-options-col {
      background: rgba(15, 23, 42, 0.8);
      border-color: rgba(51, 65, 85, 0.5);
    }
    body.dark .question-text-content,
    .slide-content.dark-mode .question-text-content {
      color: #f1f5f9;
    }
    body.dark .option-item,
    .slide-content.dark-mode .option-item {
      background: rgba(51, 65, 85, 0.8);
      border-color: rgba(71, 85, 105, 0.6);
      color: #e2e8f0;
    }
    body.dark .option-item:hover,
    .slide-content.dark-mode .option-item:hover {
      background: rgba(59, 130, 246, 0.2);
      border-color: #60a5fa;
    }
    body.dark .option-item.selected,
    .slide-content.dark-mode .option-item.selected {
      background: rgba(37, 99, 235, 0.3);
      border-color: #3b82f6;
      box-shadow: 0 0 12px rgba(59, 130, 246, 0.25);
    }

    /* === Webkit/Safari Specific === */
    @supports (-webkit-touch-callout: none) {
      .option-item,
      .bool-btn,
      .sort-item,
      .fill-option {
        -webkit-tap-highlight-color: transparent;
      }
      .essay-input {
        -webkit-appearance: none;
      }
    }

    /* === Firefox Scrollbar === */
    @supports (scrollbar-width: thin) {
      .options-list,
      .sort-list,
      .match-column {
        scrollbar-width: thin;
        scrollbar-color: #94a3b8 transparent;
      }
    }

    /* === IE11 Fallback (just in case) === */
    @media all and (-ms-high-contrast: none) {
      .slide-content {
        display: block;
      }
      .options-list,
      .boolean-buttons,
      .match-container {
        display: block;
      }
      .option-item {
        display: block;
        margin-bottom: 10px;
      }
    }

    /* === FULLSCREEN MODE - B? h?t padding/margin cho slide cÃƒÂ¢u h?i === */
    body.teacher-slide-fullscreen .slide-content,
    body.presentation-mode .slide-content {
      padding: 0;
    }
  `;

  document.head.appendChild(style);
  console.log('[SlideRenderers] Styles loaded');
})();


// ========== index.js ==========
/**
 * Slide Renderers - Main Index
 * Registry qu?n lÃƒÂ½ t?t c? cÃƒÂ¡c renderer modules
 * T? d?ng load module theo lo?i slide
 */
(function() {
  'use strict';

  const SlideRenderers = {
    // Danh sÃƒÂ¡ch renderer dÃƒÂ£ dang kÃƒÂ½
    _registry: {},
    
    // Danh sÃƒÂ¡ch module dang load
    _loading: {},
    
    // Base path
    _basePath: '/modules/slide-renderers/',

    /**
     * ÃƒÂang kÃƒÂ½ m?t renderer
     * @param {string} type - Lo?i slide (choice, multiple, etc.)
     * @param {object} renderer - Object cÃƒÂ³ method render(host, slide, opts)
     */
    register(type, renderer) {
      const t = String(type).toLowerCase().trim();
      if (!t) return;
      this._registry[t] = renderer;
      console.log(`[SlideRenderers] Registered: ${t}`);
    },

    /**
     * Ki?m tra renderer dÃƒÂ£ cÃƒÂ³ chua
     */
    has(type) {
      const t = String(type || '').toLowerCase().trim();
      return !!(this._registry[t] && typeof this._registry[t].render === 'function');
    },

    /**
     * L?y renderer theo type
     */
    get(type) {
      const t = String(type || '').toLowerCase().trim();
      return this._registry[t] || null;
    },

    /**
     * Load m?t renderer module (lazy)
     * @param {string} type - Lo?i c?n load
     * @returns {Promise<boolean>}
     */
    async load(type) {
      const t = String(type || '').toLowerCase().trim();
      
      // ÃƒÂÃƒÂ£ cÃƒÂ³ s?n
      if (this.has(t)) return true;
      
      // ÃƒÂang load
      if (this._loading[t]) return this._loading[t];
      
      // B?t d?u load
      const promise = new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = `${this._basePath}${t}.js?v=${Date.now()}`;
        script.onload = () => {
          console.log(`[SlideRenderers] Loaded module: ${t}`);
          resolve(this.has(t));
        };
        script.onerror = () => {
          console.warn(`[SlideRenderers] Failed to load: ${t}`);
          resolve(false);
        };
        document.head.appendChild(script);
      });
      
      this._loading[t] = promise;
      const result = await promise;
      delete this._loading[t];
      return result;
    },

    /**
     * Render slide
     * @param {HTMLElement} host - Container element
     * @param {object} slide - D? li?u slide
     * @param {object} opts - Options { mode: 'student'|'teacher', slideNumber: N }
     * @returns {boolean}
     */
    render(host, slide, opts) {
      if (!host || !slide) {
        console.warn('[SlideRenderers] Missing host or slide');
        return false;
      }

      const type = String(slide.type || 'choice').toLowerCase().trim();
      const utils = window.SlideRenderUtils;

      // Th? render n?u dÃƒÂ£ cÃƒÂ³
      const renderer = this.get(type);
      if (renderer) {
        try {
          return renderer.render(host, slide, opts);
        } catch (e) {
          console.error(`[SlideRenderers] Error rendering ${type}:`, e);
        }
      }

      // Fallback: dÃƒÂ¹ng fallback renderer
      if (this.has('fallback')) {
        return this.get('fallback').render(host, slide, opts);
      }

      // Ultimate fallback: hi?n th? thÃƒÂ´ng bÃƒÂ¡o
      host.innerHTML = `
        <div class="slide-content slide-error" style="text-align:center; padding:40px;">
          <div style="font-size:48px; margin-bottom:16px;">??</div>
          <h3 style="color:#f59e0b; margin-bottom:12px;">KhÃƒÂ´ng th? hi?n th? slide</h3>
          <p style="color:#94a3b8;">Lo?i: ${utils?.escapeHtml(type) || type}</p>
          <button onclick="location.reload()" style="margin-top:16px; padding:10px 20px; background:#3b82f6; color:white; border:none; border-radius:8px; cursor:pointer;">T?i l?i trang</button>
        </div>
      `;
      return false;
    },

    /**
     * Render d?ng b? (khÃƒÂ´ng load module m?i)
     * DÃƒÂ¹ng khi bi?t ch?c module dÃƒÂ£ cÃƒÂ³ s?n
     */
    renderSync(host, slide, opts) {
      if (!host || !slide) return false;

      const type = String(slide.type || 'choice').toLowerCase().trim();
      const renderer = this.get(type) || this.get('fallback');

      if (renderer) {
        try {
          return renderer.render(host, slide, opts);
        } catch (e) {
          console.error(`[SlideRenderers] Error rendering ${type}:`, e);
        }
      }

      return false;
    },

    /**
     * Preload nhi?u module
     * @param {string[]} types - Danh sÃƒÂ¡ch lo?i c?n load
     */
    async preload(types) {
      const promises = types.map(t => this.load(t));
      await Promise.all(promises);
    },

    /**
     * Li?t kÃƒÂª cÃƒÂ¡c lo?i dÃƒÂ£ dang kÃƒÂ½
     */
    listTypes() {
      return Object.keys(this._registry);
    },

    /**
     * Alias cho has() - tuong thÃƒÂ­ch v?i code cu
     */
    hasRenderer(type) {
      return this.has(type);
    }
  };

  // Export
  window.SlideRenderers = SlideRenderers;
  console.log('[SlideRenderers] Registry initialized');
})();


// ========== choice.js ==========
/**
 * Slide Renderer - Choice (Tr?c nghi?m 1 dÃƒÂ¡p ÃƒÂ¡n)
 * Layout 2 c?t: N?i dung cÃƒÂ¢u h?i (trÃƒÂ¡i) | Options (ph?i)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const ChoiceRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const options = utils.normalizeOptions(q.options);
      const slideNumber = opts?.slideNumber || 1;

      // TiÃƒÂªu d? cÃƒÂ¢u h?i - s? d?ng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      // N?i dung cÃƒÂ¢u h?i (canvas ho?c text)
      const contentHtml = utils.renderQuestionContent(q);
      
      // Ki?m tra cÃƒÂ³ real content khÃƒÂ´ng
      const hasContent = utils.hasRealContent(contentHtml);
      console.log('[ChoiceRenderer] slideNumber:', slideNumber, 'hasContent:', hasContent, 'contentHtml:', contentHtml?.substring(0, 100));

      // T?o options HTML
      const optionsHtml = options.map((opt, i) => {
        const letter = utils.getOptionLetter(i);
        const hasImage = utils.isImageOption(opt);
        const optContent = hasImage ? utils.renderOptionWithImage(opt, 48) : utils.renderOption(opt, 50);
        const itemClass = hasImage ? 'option-item has-image' : 'option-item';
        
        return `
          <label class="${itemClass}" data-slide="${slideNumber}" data-idx="${i}" data-type="choice">
            <input type="radio" name="q${slideNumber}" value="${i}">
            <span class="option-letter">${letter}</span>
            <span class="option-text">${optContent}</span>
          </label>`;
      }).join('');

      const submitBtn = mode === 'student' 
        ? `<button class="submit-btn" onclick="StudentApp.submitChoice(${slideNumber})">G?i</button>` 
        : `<button class="submit-btn check-answer-btn" data-slide="${slideNumber}">Ki?m tra</button>`;

      // Layout 2 c?t n?u cÃƒÂ³ n?i dung, 1 c?t n?u khÃƒÂ´ng
      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content choice-slide">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  <div class="options-list">${optionsHtml}</div>
                </div>
                <div class="question-footer">
                  <div class="feedback" id="fb${slideNumber}"></div>
                  ${submitBtn}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        // Layout 1 c?t khi khÃƒÂ´ng cÃƒÂ³ n?i dung
        host.innerHTML = `
          <div class="slide-content choice-slide">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                <div class="options-list">${optionsHtml}</div>
              </div>
              <div class="question-footer">
                <div class="feedback" id="fb${slideNumber}"></div>
                ${submitBtn}
              </div>
            </div>
          </div>
        `;
      }

      // Mount auto-scale cho question canvas
      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      // Bind click events cho options (c? h?c sinh vÃƒÂ  giÃƒÂ¡o viÃƒÂªn)
      host.querySelectorAll('.option-item').forEach(item => {
        item.addEventListener('click', () => {
          host.querySelectorAll('.option-item').forEach(i => i.classList.remove('selected'));
          item.classList.add('selected');
          const radio = item.querySelector('input[type="radio"]');
          if (radio) radio.checked = true;
        });
      });

      // Bind nÃƒÂºt Ki?m tra cho giÃƒÂ¡o viÃƒÂªn
      const checkAnswerBtn = host.querySelector('.check-answer-btn');
      if (checkAnswerBtn && mode !== 'student') {
        checkAnswerBtn.addEventListener('click', () => {
          const selectedItem = host.querySelector('.option-item.selected');
          const feedback = host.querySelector(`#fb${slideNumber}`);
          
          if (!selectedItem) {
            if (feedback) {
              feedback.textContent = 'Vui lÃƒÂ²ng ch?n m?t dÃƒÂ¡p ÃƒÂ¡n';
              feedback.className = 'feedback';
            }
            return;
          }

          const selectedIdx = parseInt(selectedItem.getAttribute('data-idx'), 10);
          const correctAnswer = q.answer;
          const isCorrect = selectedIdx === correctAnswer;

          // Hi?n th? dÃƒÂ¡p ÃƒÂ¡n dÃƒÂºng
          host.querySelectorAll('.option-item').forEach(item => {
            const idx = parseInt(item.getAttribute('data-idx'), 10);
            if (idx === correctAnswer) {
              item.classList.add('correct');
            } else if (idx === selectedIdx && !isCorrect) {
              item.classList.add('wrong');
            }
          });

          // Hi?n th? feedback
          if (feedback) {
            feedback.textContent = isCorrect ? '? ChÃƒÂ­nh xÃƒÂ¡c!' : '? Sai r?i!';
            feedback.className = isCorrect ? 'feedback correct' : 'feedback wrong';
          }

          // Disable nÃƒÂºt sau khi ki?m tra
          checkAnswerBtn.disabled = true;
          checkAnswerBtn.textContent = 'ÃƒÂÃƒÂ£ ki?m tra';
        });
      }

      return true;
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('choice', ChoiceRenderer);
  window.SlideRenderers?.register('tracnghiem', ChoiceRenderer);
})();


// ========== multiple.js ==========
/**
 * Slide Renderer - Multiple (Tr?c nghi?m nhi?u dÃƒÂ¡p ÃƒÂ¡n)
 * Layout 2 c?t: N?i dung cÃƒÂ¢u h?i (trÃƒÂ¡i) | Options (ph?i)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const MultipleRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const options = utils.normalizeOptions(q.options);
      const slideNumber = opts?.slideNumber || 1;

      // Title - s? d?ng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      // N?i dung cÃƒÂ¢u h?i
      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = utils.hasRealContent(contentHtml);

      // Options HTML
      const optionsHtml = options.map((opt, i) => {
        const letter = utils.getOptionLetter(i);
        const hasImage = utils.isImageOption(opt);
        const optContent = hasImage ? utils.renderOptionWithImage(opt, 48) : utils.renderOption(opt, 50);
        const itemClass = hasImage ? 'option-item multiple-opt has-image' : 'option-item multiple-opt';
        
        return `
          <label class="${itemClass}" data-slide="${slideNumber}" data-idx="${i}" data-type="multiple">
            <input type="checkbox" name="q${slideNumber}_${i}" value="${i}">
            <span class="option-letter">${letter}</span>
            <span class="option-text">${optContent}</span>
          </label>`;
      }).join('');

      const submitBtn = mode === 'student' 
        ? `<button class="submit-btn" onclick="StudentApp.submitMultiple(${slideNumber})">G?i</button>` 
        : `<button class="submit-btn view-answer-btn" data-slide="${slideNumber}">Xem dÃƒÂ¡p ÃƒÂ¡n</button>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content multiple-slide">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  <p class="hint-text">?? Ch?n nhi?u dÃƒÂ¡p ÃƒÂ¡n dÃƒÂºng</p>
                  <div class="options-list multiple-list">${optionsHtml}</div>
                </div>
                <div class="question-footer">
                  <div class="feedback" id="fb${slideNumber}"></div>
                  ${submitBtn}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content multiple-slide">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                <p class="hint-text">?? Ch?n nhi?u dÃƒÂ¡p ÃƒÂ¡n dÃƒÂºng</p>
                <div class="options-list multiple-list">${optionsHtml}</div>
              </div>
              <div class="question-footer">
                <div class="feedback" id="fb${slideNumber}"></div>
                ${submitBtn}
              </div>
            </div>
          </div>
        `;
      }

      // Mount auto-scale
      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      // Bind click events cho options - toggle nhi?u l?a ch?n
      host.querySelectorAll('.option-item').forEach(item => {
        item.addEventListener('click', (e) => {
          // Ngan click lan truy?n n?u click vÃƒÂ o checkbox
          if (e.target.type === 'checkbox') return;
          
          item.classList.toggle('selected');
          const checkbox = item.querySelector('input[type="checkbox"]');
          if (checkbox) checkbox.checked = item.classList.contains('selected');
        });
      });

      // Bind nÃƒÂºt Xem dÃƒÂ¡p ÃƒÂ¡n cho giÃƒÂ¡o viÃƒÂªn
      const viewAnswerBtn = host.querySelector('.view-answer-btn');
      if (viewAnswerBtn && mode !== 'student') {
        viewAnswerBtn.addEventListener('click', () => {
          const sn = parseInt(viewAnswerBtn.getAttribute('data-slide'), 10);
          if (typeof window.revealPreviewAnswer === 'function') {
            window.revealPreviewAnswer(sn);
          } else if (typeof window.highlightCorrectAnswer === 'function') {
            window.highlightCorrectAnswer(sn);
          }
        });
      }

      return true;
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('multiple', MultipleRenderer);
})();


// ========== boolean.js ==========
/**
 * Slide Renderer - Boolean (ÃƒÂÃƒÂºng/Sai)
 * Layout 2 c?t: N?i dung cÃƒÂ¢u h?i (trÃƒÂ¡i) | Buttons (ph?i)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const BooleanRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const slideNumber = opts?.slideNumber || 1;

      // Title - s? d?ng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      // N?i dung cÃƒÂ¢u h?i
      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = utils.hasRealContent(contentHtml);

      // Buttons
      const buttonsHtml = `
        <div class="boolean-buttons">
          <button class="bool-btn true-btn" data-slide="${slideNumber}" data-value="true">? ÃƒÂÃƒÂºng</button>
          <button class="bool-btn false-btn" data-slide="${slideNumber}" data-value="false">? Sai</button>
        </div>`;

      const viewAnswerBtn = mode === 'teacher' 
        ? `<button class="submit-btn check-answer-btn" data-slide="${slideNumber}">Ki?m tra</button>` 
        : '';

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content boolean-slide">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll" style="display:flex;align-items:center;justify-content:center;">
                  ${buttonsHtml}
                </div>
                <div class="question-footer">
                  <div class="feedback" id="fb${slideNumber}"></div>
                  ${viewAnswerBtn}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content boolean-slide">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;display:flex;flex-direction:column;justify-content:center;">
              ${buttonsHtml}
              <div class="question-footer">
                <div class="feedback" id="fb${slideNumber}"></div>
                ${viewAnswerBtn}
              </div>
            </div>
          </div>
        `;
      }

      // Mount auto-scale
      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      // Bind click events
      host.querySelectorAll('.bool-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          host.querySelectorAll('.bool-btn').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          
          if (mode === 'student') {
            const value = btn.dataset.value === 'true';
            if (window.StudentApp?.submitBoolean) {
              window.StudentApp.submitBoolean(slideNumber, value);
            }
          }
        });
      });

      // Bind nÃƒÂºt Ki?m tra cho giÃƒÂ¡o viÃƒÂªn
      const checkAnswerBtn = host.querySelector('.check-answer-btn');
      if (checkAnswerBtn && mode !== 'student') {
        checkAnswerBtn.addEventListener('click', () => {
          const selectedBtn = host.querySelector('.bool-btn.selected');
          const feedback = host.querySelector(`#fb${slideNumber}`);
          
          if (!selectedBtn) {
            if (feedback) {
              feedback.textContent = 'Vui lÃƒÂ²ng ch?n ÃƒÂÃƒÂºng ho?c Sai';
              feedback.className = 'feedback';
            }
            return;
          }

          const selectedValue = selectedBtn.dataset.value === 'true';
          const correctAnswer = q.answer === true || q.answer === 'true' || q.answer === 1 || q.answer === '1';
          const isCorrect = selectedValue === correctAnswer;

          // Hi?n th? dÃƒÂ¡p ÃƒÂ¡n dÃƒÂºng
          host.querySelectorAll('.bool-btn').forEach(btn => {
            const btnValue = btn.dataset.value === 'true';
            if (btnValue === correctAnswer) {
              btn.classList.add('correct');
            } else if (btn.classList.contains('selected') && !isCorrect) {
              btn.classList.add('wrong');
            }
          });

          // Hi?n th? feedback
          if (feedback) {
            feedback.textContent = isCorrect ? '? ChÃƒÂ­nh xÃƒÂ¡c!' : '? Sai r?i!';
            feedback.className = isCorrect ? 'feedback correct' : 'feedback wrong';
          }

          // Disable nÃƒÂºt sau khi ki?m tra
          checkAnswerBtn.disabled = true;
          checkAnswerBtn.textContent = 'ÃƒÂÃƒÂ£ ki?m tra';
        });
      }

      return true;
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('boolean', BooleanRenderer);
  window.SlideRenderers?.register('truefalse', BooleanRenderer);
})();


// ========== fill.js ==========
/**
 * Slide Renderer - Fill (ÃƒÂi?n t?)
 * Layout 2 c?t: N?i dung cÃƒÂ¢u h?i (trÃƒÂ¡i) | Input (ph?i)
 * H? tr? blanks trong questionDesign (qce-blank)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const FillRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const slideNumber = opts?.slideNumber || 1;

      // Title - s? d?ng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      // Ki?m tra cÃƒÂ³ blanks trong questionDesign khÃƒÂ´ng
      const hasBlanksInDesign = q.questionDesign && utils.countBlanksInDesign(q.questionDesign) > 0;
      
      // N?i dung cÃƒÂ¢u h?i - truy?n opts d? x? lÃƒÂ½ blanks
      const contentHtml = utils.renderQuestionContent(q, { mode, slideNumber });
      const hasContent = contentHtml && contentHtml.trim();

      // N?u cÃƒÂ³ blanks inline trong content thÃƒÂ¬ khÃƒÂ´ng c?n input riÃƒÂªng bÃƒÂªn ph?i
      const hasInlineBlanks = hasBlanksInDesign || (q.text && /_{2,}|(?<=\s)_(?=\s)/.test(q.text));

      const submitBtn = mode === 'student' 
        ? `<button class="submit-btn" onclick="StudentApp.submitFill(${slideNumber})">G?i</button>` 
        : `<button class="submit-btn view-answer-btn" data-slide="${slideNumber}">Xem dÃƒÂ¡p ÃƒÂ¡n</button>`;

      if (hasInlineBlanks && hasContent) {
        // Blanks dÃƒÂ£ n?m trong content, khÃƒÂ´ng c?n c?t options
        host.innerHTML = `
          <div class="slide-content fill-slide fill-inline-mode">
            ${titleHtml}
            <div class="question-content-full">
              ${contentHtml}
            </div>
            <div class="question-footer centered">
              <div class="feedback" id="fb${slideNumber}"></div>
              ${submitBtn}
            </div>
          </div>
        `;
      } else if (hasContent) {
        // Layout 2 c?t: Content trÃƒÂ¡i, Input ph?i
        const fillHtml = `
          <div class="fill-input-wrapper">
            <input type="text" class="fill-input large" name="fill${slideNumber}_0" data-slide="${slideNumber}" data-blank-index="0" placeholder="Nh?p dÃƒÂ¡p ÃƒÂ¡n..." autocomplete="off">
          </div>`;

        host.innerHTML = `
          <div class="slide-content fill-slide">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll" style="display:flex;align-items:center;justify-content:center;">
                  ${fillHtml}
                </div>
                <div class="question-footer">
                  <div class="feedback" id="fb${slideNumber}"></div>
                  ${submitBtn}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        // KhÃƒÂ´ng cÃƒÂ³ content, ch? cÃƒÂ³ input
        const fillHtml = `
          <div class="fill-input-wrapper">
            <input type="text" class="fill-input large" name="fill${slideNumber}_0" data-slide="${slideNumber}" data-blank-index="0" placeholder="Nh?p dÃƒÂ¡p ÃƒÂ¡n..." autocomplete="off">
          </div>`;

        host.innerHTML = `
          <div class="slide-content fill-slide">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;display:flex;flex-direction:column;justify-content:center;">
              ${fillHtml}
              <div class="question-footer">
                <div class="feedback" id="fb${slideNumber}"></div>
                ${submitBtn}
              </div>
            </div>
          </div>
        `;
      }

      // Mount auto-scale
      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      return true;
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('fill', FillRenderer);
  window.SlideRenderers?.register('nhaplieu', FillRenderer);
})();


// ========== fillkeotha.js ==========
/**
 * Slide Renderer - FillKeoTha (ÃƒÂi?n t? kÃƒÂ©o th?)
 * Structure: Title ? 2-column layout (Content v?i blanks | Drag-Drop Options)
 * H? tr? blanks trong questionDesign (qce-blank)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const FillKeoThaRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const slideNumber = opts?.slideNumber || 1;

      // S? d?ng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      // Ki?m tra cÃƒÂ³ blanks trong questionDesign khÃƒÂ´ng
      const hasBlanksInDesign = q.questionDesign && utils.countBlanksInDesign(q.questionDesign) > 0;
      
      // N?i dung cÃƒÂ¢u h?i - truy?n opts d? x? lÃƒÂ½ blanks thÃƒÂ nh fill-slot
      const contentHtml = utils.renderQuestionContent(q, { mode, slideNumber });
      const hasContent = contentHtml && contentHtml.trim();

      // L?y options: t? slide.options ho?c t? answers trong design + distractors
      let options = utils.normalizeOptions(q.options);
      
      // N?u cÃƒÂ³ blanks trong design nhung chua cÃƒÂ³ options, l?y t? answers
      if (hasBlanksInDesign && (!options || options.length === 0)) {
        const answers = utils.getAnswersFromDesign(q.questionDesign);
        const distractors = String(q.distractors || '').split('\n').map(s => s.trim()).filter(Boolean);
        const seen = new Set();
        options = [];
        [...answers, ...distractors].forEach(it => {
          const key = it.toLowerCase();
          if (seen.has(key)) return;
          seen.add(key);
          options.push(it);
        });
      }

      // Shuffle options
      const shuffled = utils.shuffle(options);
      const optionsHtml = shuffled.map((opt, i) => 
        `<div class="fill-option" draggable="true" data-value="${utils.escapeHtml(opt)}">${utils.escapeHtml(opt)}</div>`
      ).join('');

      const isStudent = mode === 'student';
      const footerBtn = isStudent
        ? `<button class="submit-btn" onclick="StudentApp.submitFillKeoTha(${slideNumber})">?? N?p dÃƒÂ¡p ÃƒÂ¡n</button>`
        : `<button class="submit-btn" onclick="showCorrectFills && showCorrectFills(${slideNumber})">??? Xem dÃƒÂ¡p ÃƒÂ¡n</button>`;

      const dragArea = `
        <div class="fill-options-container">
          <div class="fill-options">${optionsHtml}</div>
        </div>
        <p class="hint-text" style="color:#64748b;font-size:13px;text-align:center;margin:8px 0 0;">?? KÃƒÂ©o th? t? vÃƒÂ o ÃƒÂ´ tr?ng</p>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content fillkeotha-slide ${mode}-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${dragArea}
                </div>
                <div class="question-footer">
                  <span class="feedback" id="fb${slideNumber}"></span>
                  ${footerBtn}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content fillkeotha-slide ${mode}-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${dragArea}
              </div>
              <div class="question-footer">
                <span class="feedback" id="fb${slideNumber}"></span>
                ${footerBtn}
              </div>
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      // Enable drag-drop
      this.enableDragDrop(host, slideNumber);
      return true;
    },

    enableDragDrop(host, slideNumber) {
      const options = host.querySelectorAll('.fill-option');
      const slots = host.querySelectorAll('.fill-slot');
      let draggedEl = null;

      options.forEach(opt => {
        opt.addEventListener('dragstart', (e) => {
          draggedEl = opt;
          opt.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
        });

        opt.addEventListener('dragend', () => {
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
            // N?u slot dÃƒÂ£ cÃƒÂ³ n?i dung, tr? v? options
            if (slot.textContent.trim()) {
              const oldValue = slot.dataset.value;
              const optionsContainer = host.querySelector('.fill-options');
              if (optionsContainer) {
                const newOpt = document.createElement('div');
                newOpt.className = 'fill-option';
                newOpt.draggable = true;
                newOpt.dataset.value = oldValue;
                newOpt.textContent = oldValue;
                optionsContainer.appendChild(newOpt);
                this.bindDragEvents(newOpt, host);
              }
            }

            slot.textContent = draggedEl.dataset.value;
            slot.dataset.value = draggedEl.dataset.value;
            slot.classList.add('filled');
            draggedEl.remove();
          }
        });

        // Click to remove
        slot.addEventListener('click', () => {
          if (slot.dataset.value) {
            const value = slot.dataset.value;
            const optionsContainer = host.querySelector('.fill-options');
            if (optionsContainer) {
              const newOpt = document.createElement('div');
              newOpt.className = 'fill-option';
              newOpt.draggable = true;
              newOpt.dataset.value = value;
              newOpt.textContent = value;
              optionsContainer.appendChild(newOpt);
              this.bindDragEvents(newOpt, host);
            }
            slot.textContent = '';
            slot.dataset.value = '';
            slot.classList.remove('filled');
          }
        });
      });
    },

    bindDragEvents(el, host) {
      el.addEventListener('dragstart', (e) => {
        el.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      el.addEventListener('dragend', () => {
        el.classList.remove('dragging');
      });
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('fillkeotha', FillKeoThaRenderer);
  window.SlideRenderers?.register('hoanvi', FillKeoThaRenderer);
})();


// ========== sort.js ==========
/**
 * Slide Renderer - Sort (S?p x?p th? t?)
 * Structure: Title ? 2-column layout (Content | Sort List)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const SortRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const options = utils.normalizeOptions(q.options);
      const slideNumber = opts?.slideNumber || 1;

      // S? d?ng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      // Shuffle items
      const shuffled = utils.shuffle(options);

      // Render items v?i h? tr? hÃƒÂ¬nh ?nh
      const itemsHtml = shuffled.map((opt, i) => {
        const hasImage = utils.isImageOption(opt);
        const content = hasImage ? utils.renderOptionWithImage(opt, 40) : utils.escapeHtml(opt);
        return `<div class="sort-item sortable-item${hasImage ? ' has-image' : ''}" draggable="true" data-value="${utils.escapeHtml(opt)}" data-slide="${slideNumber}" data-index="${i}">
          <span class="sort-handle">??</span>
          <span class="sort-text">${content}</span>
        </div>`;
      }).join('');

      const isStudent = mode === 'student';
      const footerBtn = isStudent
        ? `<button class="submit-btn" onclick="StudentApp.submitSort(${slideNumber})">?? N?p dÃƒÂ¡p ÃƒÂ¡n</button>`
        : `<button class="submit-btn" onclick="showCorrectOrder && showCorrectOrder(${slideNumber})">??? Xem dÃƒÂ¡p ÃƒÂ¡n</button>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content sort-slide ${mode}-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  <div class="sort-list sortable-list" id="sortList${slideNumber}">${itemsHtml}</div>
                </div>
                <div class="question-footer">
                  <span class="feedback" id="fb${slideNumber}"></span>
                  ${footerBtn}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content sort-slide ${mode}-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                <div class="sort-list sortable-list" id="sortList${slideNumber}">${itemsHtml}</div>
              </div>
              <div class="question-footer">
                <span class="feedback" id="fb${slideNumber}"></span>
                ${footerBtn}
              </div>
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      // Enable drag-drop
      this.enableDragSort(host, slideNumber);
      return true;
    },

    enableDragSort(host, slideNumber) {
      const list = host.querySelector(`#sortList${slideNumber}`);
      if (!list) return;

      let draggedItem = null;

      list.querySelectorAll('.sort-item').forEach(item => {
        item.addEventListener('dragstart', (e) => {
          draggedItem = item;
          item.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
        });

        item.addEventListener('dragend', () => {
          draggedItem = null;
          item.classList.remove('dragging');
          this.updateOrderNumbers(list);
        });

        item.addEventListener('dragover', (e) => {
          e.preventDefault();
          if (draggedItem && draggedItem !== item) {
            item.classList.add('drag-over');
          }
        });

        item.addEventListener('dragleave', () => {
          item.classList.remove('drag-over');
        });

        item.addEventListener('drop', (e) => {
          e.preventDefault();
          item.classList.remove('drag-over');
          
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
    },

    updateOrderNumbers(list) {
      list.querySelectorAll('.sort-item').forEach((item, idx) => {
        item.dataset.index = idx;
      });
    },

    getCurrentOrder(slideNumber) {
      const list = document.querySelector(`#sortList${slideNumber}`);
      if (!list) return [];
      return [...list.querySelectorAll('.sort-item')].map(item => item.dataset.value);
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('sort', SortRenderer);
  window.SortRenderer = SortRenderer;
})();


// ========== sapxepcau.js ==========
/**
 * Slide Renderer - SapXepCau (S?p x?p thÃƒÂ nh cÃƒÂ¢u)
 * Structure: Title ? 2-column layout (Content | Sentence Builder)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const SapXepCauRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const slideNumber = opts?.slideNumber || 1;

      // S? d?ng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      // L?y cÃƒÂ¡c t? t? answer ho?c options
      let sentence = '';
      if (typeof q.answer === 'string' && q.answer.trim()) {
        sentence = q.answer.trim();
      } else if (Array.isArray(q.answer)) {
        sentence = q.answer.map(x => String(x)).join(' ').trim();
      } else {
        const optLines = utils.normalizeOptions(q.options);
        if (optLines.length === 1) sentence = String(optLines[0]).trim();
        else if (optLines.length > 1) sentence = optLines.join(' ').trim();
      }

      let words = [];
      if (sentence.includes('/')) {
        words = sentence.split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean);
      } else {
        words = sentence.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
      }

      // Shuffle words
      const shuffled = utils.shuffle(words);
      const wordsHtml = shuffled.map((word, i) => 
        `<span class="sentence-word sortable-item" draggable="true" data-word="${utils.escapeHtml(word)}" data-slide="${slideNumber}">${utils.escapeHtml(word)}</span>`
      ).join('');

      const isStudent = mode === 'student';
      const footerBtn = isStudent
        ? `<button class="submit-btn" onclick="StudentApp.submitSapXepCau(${slideNumber})">?? N?p dÃƒÂ¡p ÃƒÂ¡n</button>`
        : `<button class="submit-btn" onclick="showCorrectSentence && showCorrectSentence(${slideNumber})">??? Xem dÃƒÂ¡p ÃƒÂ¡n</button>`;

      const sentenceArea = `
        <div class="sentence-container">
          <div class="sentence-result sortable-list" id="sentenceResult${slideNumber}">
            <span class="placeholder-text">KÃƒÂ©o th? t? vÃƒÂ o dÃƒÂ¢y...</span>
          </div>
          <div class="sentence-words" id="sentenceWords${slideNumber}">${wordsHtml}</div>
        </div>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content sapxepcau-slide ${mode}-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${sentenceArea}
                </div>
                <div class="question-footer">
                  <span class="feedback" id="fb${slideNumber}"></span>
                  ${footerBtn}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content sapxepcau-slide ${mode}-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${sentenceArea}
              </div>
              <div class="question-footer">
                <span class="feedback" id="fb${slideNumber}"></span>
                ${footerBtn}
              </div>
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      // Enable drag-drop cho c? teacher vÃƒÂ  student
      this.enableDragDrop(host, slideNumber);
      return true;
    },

    enableDragDrop(host, slideNumber) {
      const wordsContainer = host.querySelector(`#sentenceWords${slideNumber}`);
      const resultContainer = host.querySelector(`#sentenceResult${slideNumber}`);
      if (!wordsContainer || !resultContainer) return;

      let draggedWord = null;

      const bindWordEvents = (word) => {
        word.addEventListener('dragstart', (e) => {
          draggedWord = word;
          word.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
        });

        word.addEventListener('dragend', () => {
          draggedWord = null;
          word.classList.remove('dragging');
        });

        word.addEventListener('click', () => {
          const inResult = word.parentElement === resultContainer;
          if (inResult) {
            wordsContainer.appendChild(word);
          } else {
            const placeholder = resultContainer.querySelector('.placeholder-text');
            if (placeholder) placeholder.remove();
            resultContainer.appendChild(word);
          }
        });
      };

      wordsContainer.querySelectorAll('.sentence-word').forEach(bindWordEvents);

      resultContainer.addEventListener('dragover', (e) => {
        e.preventDefault();
        resultContainer.classList.add('drag-over');
      });

      resultContainer.addEventListener('dragleave', () => {
        resultContainer.classList.remove('drag-over');
      });

      resultContainer.addEventListener('drop', (e) => {
        e.preventDefault();
        resultContainer.classList.remove('drag-over');
        
        if (draggedWord) {
          const placeholder = resultContainer.querySelector('.placeholder-text');
          if (placeholder) placeholder.remove();

          const afterElement = this.getDragAfterElement(resultContainer, e.clientX);
          if (afterElement) {
            resultContainer.insertBefore(draggedWord, afterElement);
          } else {
            resultContainer.appendChild(draggedWord);
          }
        }
      });

      wordsContainer.addEventListener('dragover', (e) => {
        e.preventDefault();
      });

      wordsContainer.addEventListener('drop', (e) => {
        e.preventDefault();
        if (draggedWord) {
          wordsContainer.appendChild(draggedWord);
          
          if (resultContainer.querySelectorAll('.sentence-word').length === 0) {
            resultContainer.innerHTML = '<span class="placeholder-text">KÃƒÂ©o th? t? vÃƒÂ o dÃƒÂ¢y...</span>';
          }
        }
      });
    },

    getDragAfterElement(container, x) {
      const words = [...container.querySelectorAll('.sentence-word:not(.dragging)')];
      
      return words.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = x - box.left - box.width / 2;
        
        if (offset < 0 && offset > closest.offset) {
          return { offset, element: child };
        } else {
          return closest;
        }
      }, { offset: Number.NEGATIVE_INFINITY }).element;
    },

    getCurrentSentence(slideNumber) {
      const result = document.querySelector(`#sentenceResult${slideNumber}`);
      if (!result) return '';
      return [...result.querySelectorAll('.sentence-word')].map(w => w.dataset.word).join(' ');
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('sapxepcau', SapXepCauRenderer);
  window.SapXepCauRenderer = SapXepCauRenderer;
})();


// ========== ghepnoi.js ==========
/**
 * Slide Renderer - GhepNoi (GhÃƒÂ©p n?i)
 * Structure: Title ? 2-column layout (Content | Match Container)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const GhepNoiRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      let left = Array.isArray(q.left) ? q.left : utils.normalizeOptions(q.left);
      let right = Array.isArray(q.right) ? q.right : utils.normalizeOptions(q.right);
      const slideNumber = opts?.slideNumber || 1;

      // Parse t? answer n?u left/right r?ng
      if (!left.length || !right.length) {
        const parsed = utils.normalizeOptions(q.answer).map(p => String(p));
        if (parsed.length) {
          const leftKeys = Array.from(new Set(parsed.map(x => x.split('_')[0].trim()).filter(Boolean)));
          const rightKeys = Array.from(new Set(parsed.map(x => x.split('_').slice(1).join('_').trim()).filter(Boolean)));
          if (!left.length) left = leftKeys;
          if (!right.length) right = rightKeys;
        }
      }

      // S? d?ng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      // Shuffle right side
      const shuffledRight = utils.shuffle(right);

      // Render left items
      const leftHtml = left.map((item, i) => {
        const hasImage = utils.isImageOption(item);
        const content = hasImage ? utils.renderOptionWithImage(item, 40) : utils.escapeHtml(item);
        return `<div class="match-left-item ghep-pair${hasImage ? ' has-image' : ''}" data-idx="${i}" data-slide="${slideNumber}" data-side="left" data-key="${utils.escapeHtml(item)}">
          <span class="ghep-badge">${i + 1}</span>
          <span class="match-text ghep-text">${content}</span>
          <span class="match-connector" data-left="${i}"></span>
        </div>`;
      }).join('');

      // Render right items
      const rightHtml = shuffledRight.map((item, i) => {
        const hasImage = utils.isImageOption(item);
        const content = hasImage ? utils.renderOptionWithImage(item, 40) : utils.escapeHtml(item);
        return `<div class="match-right-item ghep-pair${hasImage ? ' has-image' : ''}" draggable="true" data-value="${utils.escapeHtml(item)}" data-original-idx="${right.indexOf(item)}" data-slide="${slideNumber}" data-side="right" data-key="${utils.escapeHtml(item)}">
          <span class="match-connector" data-right="${i}"></span>
          <span class="ghep-badge">${String.fromCharCode(65 + i)}</span>
          <span class="match-text ghep-text">${content}</span>
        </div>`;
      }).join('');

      const isStudent = mode === 'student';
      const footerBtn = isStudent
        ? `<button class="submit-btn" onclick="StudentApp.submitGhepNoi(${slideNumber})">?? N?p dÃƒÂ¡p ÃƒÂ¡n</button>`
        : `<button class="submit-btn" onclick="showCorrectMatches && showCorrectMatches(${slideNumber})">??? Xem dÃƒÂ¡p ÃƒÂ¡n</button>`;

      const matchArea = `
        <div class="match-container ghepnoi-wrap" id="matchContainer${slideNumber}">
          <div class="match-left ghep-left">${leftHtml}</div>
          <svg class="match-lines" id="matchLines${slideNumber}"></svg>
          <div class="match-right ghep-right">${rightHtml}</div>
        </div>
        <p class="hint-text" style="color:#64748b;font-size:13px;text-align:center;margin:8px 0 0;">?? Click trÃƒÂ¡i ? click ph?i d? n?i</p>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content ghepnoi-slide ${mode}-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${matchArea}
                </div>
                <div class="question-footer">
                  <span class="feedback" id="fb${slideNumber}"></span>
                  ${footerBtn}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content ghepnoi-slide ${mode}-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${matchArea}
              </div>
              <div class="question-footer">
                <span class="feedback" id="fb${slideNumber}"></span>
                ${footerBtn}
              </div>
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      // Enable matching
      this.enableMatching(host, slideNumber);
      return true;
    },

    enableMatching(host, slideNumber) {
      const container = host.querySelector(`#matchContainer${slideNumber}`);
      if (!container) return;

      let selectedLeft = null;
      const matches = new Map();

      const leftItems = container.querySelectorAll('.match-left-item');
      const rightItems = container.querySelectorAll('.match-right-item');

      leftItems.forEach(item => {
        item.addEventListener('click', () => {
          leftItems.forEach(i => i.classList.remove('selected'));
          item.classList.add('selected');
          selectedLeft = item.dataset.idx;
        });
      });

      rightItems.forEach(item => {
        item.addEventListener('click', () => {
          if (selectedLeft !== null) {
            matches.delete(selectedLeft);
            
            rightItems.forEach(r => {
              if (r.dataset.matchedWith === selectedLeft) {
                r.classList.remove('matched');
                delete r.dataset.matchedWith;
              }
            });

            matches.set(selectedLeft, item.dataset.value);
            item.classList.add('matched');
            item.dataset.matchedWith = selectedLeft;

            const leftItem = container.querySelector(`.match-left-item[data-idx="${selectedLeft}"]`);
            if (leftItem) {
              leftItem.classList.add('matched');
              leftItem.classList.remove('selected');
            }

            this.drawLines(container, slideNumber, matches);
            selectedLeft = null;
          }
        });
      });

      container._matches = matches;
    },

    drawLines(container, slideNumber, matches) {
      const svg = container.querySelector(`#matchLines${slideNumber}`);
      if (!svg) return;

      svg.innerHTML = '';
      const containerRect = container.getBoundingClientRect();

      matches.forEach((rightValue, leftIdx) => {
        const leftItem = container.querySelector(`.match-left-item[data-idx="${leftIdx}"]`);
        const rightItem = container.querySelector(`.match-right-item[data-value="${CSS.escape(rightValue)}"]`);

        if (leftItem && rightItem) {
          const leftRect = leftItem.getBoundingClientRect();
          const rightRect = rightItem.getBoundingClientRect();

          const x1 = leftRect.right - containerRect.left;
          const y1 = leftRect.top + leftRect.height / 2 - containerRect.top;
          const x2 = rightRect.left - containerRect.left;
          const y2 = rightRect.top + rightRect.height / 2 - containerRect.top;

          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', x1);
          line.setAttribute('y1', y1);
          line.setAttribute('x2', x2);
          line.setAttribute('y2', y2);
          line.setAttribute('stroke', '#3b82f6');
          line.setAttribute('stroke-width', '2');
          svg.appendChild(line);
        }
      });
    },

    getMatches(slideNumber) {
      const container = document.querySelector(`#matchContainer${slideNumber}`);
      return container?._matches ? Object.fromEntries(container._matches) : {};
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('ghepnoi', GhepNoiRenderer);
  window.SlideRenderers?.register('noighep', GhepNoiRenderer);
  window.GhepNoiRenderer = GhepNoiRenderer;
})();


// ========== ghephinh.js ==========
/**
 * Slide Renderer - GhepHinh (GhÃƒÂ©p hÃƒÂ¬nh / Puzzle)
 * Structure: Title ? 2-column layout (Content | Match Container)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const GhepHinhRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const options = utils.normalizeOptions(q.options);
      const slideNumber = opts?.slideNumber || 1;

      // Parse pairs t? answer n?u cÃƒÂ³
      const leftImages = [];
      const rightTexts = [];
      const pairs = utils.normalizeOptions(q.answer);
      pairs.forEach(pair => {
        const p = String(pair);
        const firstUnderscore = p.indexOf('_');
        if (firstUnderscore > 0) {
          const txt = p.substring(0, firstUnderscore).trim();
          const imgUrl = p.substring(firstUnderscore + 1).trim();
          if (imgUrl) leftImages.push(imgUrl);
          if (txt) rightTexts.push(txt);
        }
      });

      // S? d?ng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      const isStudent = mode === 'student';
      const footerBtn = isStudent
        ? `<button class="submit-btn" onclick="StudentApp.submitGhepHinh(${slideNumber})">?? N?p dÃƒÂ¡p ÃƒÂ¡n</button>`
        : `<button class="submit-btn" onclick="showCorrectPuzzle && showCorrectPuzzle(${slideNumber})">??? Xem dÃƒÂ¡p ÃƒÂ¡n</button>`;

      // N?u cÃƒÂ³ pairs t? answer
      if (leftImages.length && rightTexts.length) {
        const shuffledRight = utils.shuffle(rightTexts);

        const leftHtml = leftImages.map((imgUrl, i) => {
          const expectedText = String(rightTexts[i] ?? '').trim();
          return `<div class="match-left-item ghep-pair ghep-image" data-idx="${i}" data-slide="${slideNumber}" data-side="left" data-key="${utils.escapeHtml(expectedText)}">
            <span class="ghep-badge">${i + 1}</span>
            <span class="match-text ghep-text"><img src="${utils.escapeHtml(imgUrl)}" alt="HÃƒÂ¬nh ${i + 1}" onerror="this.style.display='none';"></span>
            <span class="match-connector" data-left="${i}"></span>
          </div>`;
        }).join('');

        const rightHtml = shuffledRight.map((txt, i) => 
          `<div class="match-right-item ghep-pair" draggable="true" data-value="${utils.escapeHtml(txt)}" data-slide="${slideNumber}" data-side="right" data-key="${utils.escapeHtml(txt)}">
            <span class="match-connector" data-right="${i}"></span>
            <span class="ghep-badge">${String.fromCharCode(65 + i)}</span>
            <span class="match-text ghep-text">${utils.escapeHtml(txt)}</span>
          </div>`
        ).join('');

        const matchArea = `
          <div class="match-container ghepnoi-wrap" id="puzzleContainer${slideNumber}">
            <div class="match-left ghep-left">${leftHtml}</div>
            <svg class="match-lines" id="puzzleLines${slideNumber}"></svg>
            <div class="match-right ghep-right">${rightHtml}</div>
          </div>
          <p class="hint-text" style="color:#64748b;font-size:13px;text-align:center;margin:8px 0 0;">?? Click hÃƒÂ¬nh ? click dÃƒÂ¡p ÃƒÂ¡n d? n?i</p>`;

        if (hasContent) {
          host.innerHTML = `
            <div class="slide-content ghephinh-slide ${mode}-view">
              ${titleHtml}
              <div class="question-layout-2col">
                <div class="question-content-col">
                  ${contentHtml}
                </div>
                <div class="question-options-col">
                  <div class="options-scroll">
                    ${matchArea}
                  </div>
                  <div class="question-footer">
                    <span class="feedback" id="fb${slideNumber}"></span>
                    ${footerBtn}
                  </div>
                </div>
              </div>
            </div>
          `;
        } else {
          host.innerHTML = `
            <div class="slide-content ghephinh-slide ${mode}-view">
              ${titleHtml}
              <div class="question-options-col" style="flex:1;">
                <div class="options-scroll">
                  ${matchArea}
                </div>
                <div class="question-footer">
                  <span class="feedback" id="fb${slideNumber}"></span>
                  ${footerBtn}
                </div>
              </div>
            </div>
          `;
        }

        try { utils.mountQuestionCanvasScale(host); } catch (_) {}
        this.enableMatching(host, slideNumber);
        return true;
      }

      // Fallback: puzzle t? options - cung dÃƒÂ¹ng 2-column layout
      const shuffled = utils.shuffle(options);

      const piecesHtml = shuffled.map((opt, i) => 
        `<div class="puzzle-piece" draggable="true" data-value="${utils.escapeHtml(opt)}" data-slide="${slideNumber}" data-index="${i}">
          ${utils.escapeHtml(opt)}
        </div>`
      ).join('');

      const slotsHtml = options.map((_, i) => 
        `<div class="puzzle-slot" data-slot="${i}"></div>`
      ).join('');

      const puzzleArea = `
        <div class="puzzle-container" id="puzzleContainer${slideNumber}">
          <div class="puzzle-slots">${slotsHtml}</div>
          <div class="puzzle-pieces">${piecesHtml}</div>
        </div>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content ghephinh-slide ${mode}-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${puzzleArea}
                </div>
                <div class="question-footer">
                  <span class="feedback" id="fb${slideNumber}"></span>
                  ${footerBtn}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content ghephinh-slide ${mode}-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${puzzleArea}
              </div>
              <div class="question-footer">
                <span class="feedback" id="fb${slideNumber}"></span>
                ${footerBtn}
              </div>
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}
      this.enableDragDrop(host, slideNumber);
      return true;
    },

    enableMatching(host, slideNumber) {
      const container = host.querySelector(`#puzzleContainer${slideNumber}`);
      if (!container) return;

      let selectedLeft = null;
      const matches = new Map();
      const self = this;

      const leftItems = container.querySelectorAll('.match-left-item');
      const rightItems = container.querySelectorAll('.match-right-item');

      leftItems.forEach(item => {
        item.addEventListener('click', () => {
          leftItems.forEach(i => i.classList.remove('selected'));
          item.classList.add('selected');
          selectedLeft = item.dataset.idx;
        });
      });

      rightItems.forEach(item => {
        item.addEventListener('click', () => {
          if (selectedLeft !== null) {
            matches.delete(selectedLeft);
            
            rightItems.forEach(r => {
              if (r.dataset.matchedWith === selectedLeft) {
                r.classList.remove('matched');
                delete r.dataset.matchedWith;
              }
            });

            matches.set(selectedLeft, item.dataset.value);
            item.classList.add('matched');
            item.dataset.matchedWith = selectedLeft;

            const leftItem = container.querySelector(`.match-left-item[data-idx="${selectedLeft}"]`);
            if (leftItem) {
              leftItem.classList.add('matched');
              leftItem.classList.remove('selected');
            }

            self.drawLines(container, slideNumber, matches);
            selectedLeft = null;
          }
        });
      });

      container._matches = matches;
    },

    drawLines(container, slideNumber, matches) {
      const svg = container.querySelector(`#puzzleLines${slideNumber}`);
      if (!svg) return;

      svg.innerHTML = '';
      const containerRect = container.getBoundingClientRect();

      matches.forEach((rightValue, leftIdx) => {
        const leftItem = container.querySelector(`.match-left-item[data-idx="${leftIdx}"]`);
        const rightItem = container.querySelector(`.match-right-item[data-value="${CSS.escape(rightValue)}"]`);

        if (leftItem && rightItem) {
          const leftRect = leftItem.getBoundingClientRect();
          const rightRect = rightItem.getBoundingClientRect();

          const x1 = leftRect.right - containerRect.left;
          const y1 = leftRect.top + leftRect.height / 2 - containerRect.top;
          const x2 = rightRect.left - containerRect.left;
          const y2 = rightRect.top + rightRect.height / 2 - containerRect.top;

          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', x1);
          line.setAttribute('y1', y1);
          line.setAttribute('x2', x2);
          line.setAttribute('y2', y2);
          line.setAttribute('stroke', '#3b82f6');
          line.setAttribute('stroke-width', '2');
          svg.appendChild(line);
        }
      });
    },

    enableDragDrop(host, slideNumber) {
      const container = host.querySelector(`#puzzleContainer${slideNumber}`);
      if (!container) return;

      const pieces = container.querySelectorAll('.puzzle-piece');
      const slots = container.querySelectorAll('.puzzle-slot');
      const piecesContainer = container.querySelector('.puzzle-pieces');
      let draggedPiece = null;

      const bindPieceEvents = (piece) => {
        piece.addEventListener('dragstart', (e) => {
          draggedPiece = piece;
          piece.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
        });

        piece.addEventListener('dragend', () => {
          draggedPiece = null;
          piece.classList.remove('dragging');
        });
      };

      pieces.forEach(bindPieceEvents);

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

          if (draggedPiece) {
            const existingPiece = slot.querySelector('.puzzle-piece');
            if (existingPiece) {
              piecesContainer.appendChild(existingPiece);
            }

            slot.appendChild(draggedPiece);
            slot.classList.add('filled');
          }
        });

        slot.addEventListener('click', (e) => {
          if (e.target === slot) return;
          const piece = slot.querySelector('.puzzle-piece');
          if (piece) {
            piecesContainer.appendChild(piece);
            slot.classList.remove('filled');
          }
        });
      });

      piecesContainer.addEventListener('dragover', (e) => {
        e.preventDefault();
      });

      piecesContainer.addEventListener('drop', (e) => {
        e.preventDefault();
        if (draggedPiece) {
          piecesContainer.appendChild(draggedPiece);
          slots.forEach(slot => {
            if (!slot.querySelector('.puzzle-piece')) {
              slot.classList.remove('filled');
            }
          });
        }
      });
    },

    getCurrentOrder(slideNumber) {
      const container = document.querySelector(`#puzzleContainer${slideNumber}`);
      if (!container) return [];

      const slots = container.querySelectorAll('.puzzle-slot');
      return [...slots].map(slot => {
        const piece = slot.querySelector('.puzzle-piece');
        return piece ? piece.dataset.value : null;
      });
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('ghephinh', GhepHinhRenderer);
  window.GhepHinhRenderer = GhepHinhRenderer;
})();


// ========== essay.js ==========
/**
 * Slide Renderer - Essay (Tá»± luáº­n) v2
 * 
 * Teacher: Slide hiá»ƒn thá»‹ bÃ¬nh thÆ°á»ng + popup floating á»Ÿ cáº¡nh Ä‘Æ°á»£c chá»n
 *   - NÃºt báº¥m hiá»‡n sá»‘ bÃ i ná»™p, click má»Ÿ popup danh sÃ¡ch bÃ i
 *   - Cháº¥m báº±ng cÃ¡ch chá»n sá»‘ (1-10) giá»‘ng paint
 *   - Tráº£ bÃ i, há»§y bÃ i, giao cháº¥m chÃ©o
 * 
 * Student: Slide hiá»ƒn thá»‹ bÃ¬nh thÆ°á»ng + popup floating canvas editor
 *   - Popup ná»•i, kÃ©o tháº£, phÃ³ng to/thu nhá», resize
 *   - Toolbar: Bold, Italic, Underline, chÃ¨n áº£nh, Ä‘Ã­nh kÃ¨m file
 *   - NÃºt ná»™p bÃ i, nháº­n láº¡i bÃ i sá»­a
 */
(function() {
  'use strict';

  const utils = window.SlideRenderUtils;
  const getModeration = () => window.ContentModeration;

  // ===== CSS inject =====
  function ensureStyles() {
    if (document.getElementById('essayV2Css')) return;
    const s = document.createElement('style');
    s.id = 'essayV2Css';
    s.textContent = `
      .essay-trigger{position:absolute;z-index:100;cursor:pointer;user-select:none;background:rgba(245,158,11,.95);color:#fff;border:none;border-radius:8px;padding:6px 14px;font-weight:900;font-size:13px;box-shadow:0 4px 16px rgba(0,0,0,.25);display:flex;align-items:center;gap:6px;transition:all .2s}
      .essay-trigger:hover{background:#d97706;transform:scale(1.05)}
      .essay-trigger .badge{background:#fff;color:#d97706;border-radius:999px;min-width:20px;height:20px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:900;padding:0 5px}
      .essay-trigger.pos-top{top:8px;left:50%;transform:translateX(-50%)}
      .essay-trigger.pos-bottom{bottom:8px;left:50%;transform:translateX(-50%)}
      .essay-trigger.pos-left{left:8px;top:50%;transform:translateY(-50%)}
      .essay-trigger.pos-right{right:8px;top:50%;transform:translateY(-50%)}

      .essay-t-popup{position:fixed;z-index:10000;background:rgba(15,23,42,.98);border:1px solid rgba(148,163,184,.3);border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.5);display:none;flex-direction:column;overflow:hidden;backdrop-filter:blur(12px);min-width:360px;min-height:300px;resize:both}
      .essay-t-popup.sz-s{width:420px;height:440px;top:50%;left:50%;transform:translate(-50%,-50%)}
      .essay-t-popup.sz-l{width:90vw;height:85vh;top:5vh;left:5vw;transform:none}
      .essay-t-popup.vis{display:flex}
      .essay-t-hdr{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;background:rgba(15,23,42,.95);border-bottom:1px solid rgba(148,163,184,.2);cursor:move;user-select:none}
      .essay-t-hdr .tt{font-weight:900;font-size:14px;color:#fbbf24}
      .essay-t-hdr .acts{display:flex;gap:6px}
      .essay-t-hdr .acts button{border:1px solid rgba(148,163,184,.3);background:rgba(148,163,184,.1);color:#e5e7eb;border-radius:6px;padding:4px 10px;font-size:13px;cursor:pointer;font-weight:700}
      .essay-t-hdr .acts button:hover{background:rgba(148,163,184,.25)}
      .essay-t-body{flex:1;min-height:0;overflow-y:auto;padding:10px}

      .essay-sc{background:rgba(30,41,59,.8);border:1px solid rgba(148,163,184,.2);border-radius:10px;padding:10px;margin-bottom:8px;transition:border-color .2s}
      .essay-sc.graded{border-color:rgba(34,197,94,.4)}
      .essay-sc.flagged{border-color:rgba(239,68,68,.4)}
      .essay-sc.returned{border-color:rgba(245,158,11,.4);opacity:.7}
      .essay-sc-hdr{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}
      .essay-sc-name{font-weight:900;font-size:13px;color:#e5e7eb}
      .essay-sc-time{font-size:11px;color:#94a3b8;font-weight:700}
      .essay-sc-acts{display:flex;gap:4px;margin-left:auto;flex-wrap:wrap}
      .essay-sc-acts button{border:none;border-radius:6px;padding:4px 10px;font-size:11px;font-weight:800;cursor:pointer;transition:all .15s}
      .essay-btn-view{background:#0f766e;color:#fff}
      .essay-btn-grade{background:#3b82f6;color:#fff}
      .essay-btn-return{background:#f59e0b;color:#fff}
      .essay-btn-reject{background:#ef4444;color:#fff}

      .essay-gi{display:none;margin-top:8px;padding:8px;background:rgba(15,23,42,.6);border-radius:8px;border:1px solid rgba(148,163,184,.15)}
      .essay-gi.open{display:block}
      .essay-gn-row{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px}
      .essay-gn{width:32px;height:32px;border:2px solid rgba(251,191,36,.3);background:rgba(251,191,36,.08);border-radius:8px;cursor:pointer;font-size:14px;font-weight:900;color:#fbbf24;display:flex;align-items:center;justify-content:center;transition:all .15s}
      .essay-gn:hover{background:rgba(251,191,36,.2);border-color:#fbbf24}
      .essay-gn.active{background:#fbbf24;color:#0f172a;border-color:#fbbf24}

      .essay-s-popup{position:fixed;z-index:10002;background:#fff;border:2px solid #3b82f6;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.3);display:flex;flex-direction:column;overflow:hidden;min-width:320px;min-height:250px;resize:both}
      .essay-s-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;background:#1e40af;color:#fff;cursor:move;user-select:none}
      .essay-s-hdr .tt{font-weight:900;font-size:13px}
      .essay-s-hdr .acts{display:flex;gap:4px}
      .essay-s-hdr .acts button{border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.15);color:#fff;border-radius:5px;padding:3px 8px;font-size:12px;cursor:pointer;font-weight:700}
      .essay-s-tb{display:flex;gap:3px;padding:6px 8px;background:#f1f5f9;border-bottom:1px solid #cbd5e1;flex-wrap:wrap;align-items:center}
      .essay-s-tb button{padding:4px 8px;border:1px solid #cbd5e1;background:#fff;border-radius:4px;cursor:pointer;font-size:13px;transition:all .1s}
      .essay-s-tb button:hover{background:#e2e8f0}
      .essay-s-ed{flex:1;min-height:100px;padding:12px;overflow-y:auto;outline:none;line-height:1.65;font-size:14px;color:#1e293b}
      .essay-s-ed:empty::before{content:attr(data-placeholder);color:#94a3b8;font-style:italic}
      .essay-s-ft{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#f8fafc;border-top:1px solid #e2e8f0;gap:8px;flex-wrap:wrap}
      .essay-s-ft .cnt{font-size:11px;color:#64748b;font-weight:700}
      .essay-s-ft .sub-btn{background:#1e5a7e;color:#fff;border:none;border-radius:8px;padding:8px 20px;font-weight:900;font-size:13px;cursor:pointer}
      .essay-s-ft .sub-btn:disabled{opacity:.5;cursor:not-allowed}
      .essay-s-fb{padding:4px 12px;text-align:center;font-weight:800;font-size:12px}
      .essay-s-files{padding:4px 12px;display:flex;gap:6px;flex-wrap:wrap;border-top:1px solid #e2e8f0;background:#f8fafc}
      .essay-s-fi{position:relative;border:1px solid #e2e8f0;border-radius:6px;padding:4px;background:#fff;max-width:120px}
      .essay-s-fi img{max-width:100%;max-height:80px;border-radius:4px}
      .essay-s-fi .rm{position:absolute;top:-4px;right:-4px;width:16px;height:16px;background:#ef4444;color:#fff;border:none;border-radius:50%;font-size:9px;cursor:pointer;display:flex;align-items:center;justify-content:center}
      .essay-ret-notice{background:#fef3c7;border:1px solid #f59e0b;border-radius:8px;padding:8px 12px;margin:0 12px;font-size:12px;font-weight:700;color:#92400e;display:none;align-items:center;gap:6px}
      .essay-ret-notice.vis{display:flex}
      .essay-overlay{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:9999;display:none}
      .essay-overlay.vis{display:block}
    `;
    document.head.appendChild(s);
  }

  // ===== DRAG =====
  function makeDraggable(el, handle) {
    let on = false, sx = 0, sy = 0, ox = 0, oy = 0;
    const md = (cx, cy) => { on = true; sx = cx; sy = cy; const r = el.getBoundingClientRect(); ox = r.left; oy = r.top; el.style.transition = 'none'; };
    const mm = (cx, cy) => { if (!on) return; el.style.left = (ox + cx - sx) + 'px'; el.style.top = (oy + cy - sy) + 'px'; el.style.transform = 'none'; el.style.right = 'auto'; el.style.bottom = 'auto'; };
    const mu = () => { on = false; };
    handle.addEventListener('mousedown', e => { if (e.target.tagName === 'BUTTON') return; md(e.clientX, e.clientY); e.preventDefault(); });
    document.addEventListener('mousemove', e => mm(e.clientX, e.clientY));
    document.addEventListener('mouseup', mu);
    handle.addEventListener('touchstart', e => { if (e.target.tagName === 'BUTTON') return; const t = e.touches[0]; md(t.clientX, t.clientY); }, { passive: true });
    document.addEventListener('touchmove', e => { const t = e.touches[0]; mm(t.clientX, t.clientY); }, { passive: true });
    document.addEventListener('touchend', mu);
  }

  function esc(s) { return utils?.escapeHtml?.(s) || String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function fmtTime(ts) { try { return new Date(ts).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); } catch(_) { return ''; } }

  // ============================================================
  const EssayRenderer = {
    render(host, slide, opts) {
      ensureStyles();
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const sn = opts?.slideNumber || 1;
      return mode === 'student'
        ? this.renderStudent(host, q, sn, opts)
        : this.renderTeacher(host, q, sn, opts);
    },

    // ==================== TEACHER ====================
    renderTeacher(host, q, sn) {
      const contentHtml = utils?.renderQuestionContent?.(q) || '';
      const titleHtml = utils?.renderTitle?.(q) || '';
      const pos = q.essayPopupPosition || 'right';

      host.innerHTML = `
        <div class="slide-content essay-slide teacher-view" style="position:relative;height:100%;display:flex;flex-direction:column;">
          ${titleHtml}
          <div style="flex:1;min-height:0;overflow:auto;padding:12px;">
            ${contentHtml && contentHtml.trim() ? contentHtml : '<div style="color:#94a3b8;text-align:center;padding:40px;font-size:18px;">Ná»™i dung cÃ¢u há»i tá»± luáº­n</div>'}
          </div>
          <button class="essay-trigger pos-${pos}" id="eTrig${sn}">âœï¸ BÃ i ná»™p <span class="badge" id="eBadge${sn}">0</span></button>
        </div>
      `;
      try { utils?.mountQuestionCanvasScale?.(host); } catch(_) {}
      this._tPopup(sn, q);
      return true;
    },

    _tPopup(sn, q) {
      const pid = `eTPopup${sn}`;
      let popup = document.getElementById(pid);
      let overlay = document.getElementById(`eOv${sn}`);
      if (!popup) {
        overlay = document.createElement('div');
        overlay.id = `eOv${sn}`;
        overlay.className = 'essay-overlay';
        document.body.appendChild(overlay);

        popup = document.createElement('div');
        popup.id = pid;
        popup.className = 'essay-t-popup sz-s';
        popup.innerHTML = `
          <div class="essay-t-hdr" id="eTHdr${sn}">
            <span class="tt">âœï¸ BÃ i ná»™p - Slide ${sn}</span>
            <div class="acts">
              <button id="eTSz${sn}" title="PhÃ³ng to/Thu nhá»">â›¶</button>
              <button id="eTHist${sn}" title="Lá»‹ch sá»­">ðŸ“‹</button>
              <button id="eTCl${sn}" title="ÄÃ³ng">âœ•</button>
            </div>
          </div>
          <div class="essay-t-body" id="eTBody${sn}">
            <div style="text-align:center;color:#94a3b8;padding:30px;">Äang táº£i...</div>
          </div>
        `;
        document.body.appendChild(popup);
        makeDraggable(popup, popup.querySelector(`#eTHdr${sn}`));
      }

      const trigger = document.getElementById(`eTrig${sn}`);
      const closeBtn = document.getElementById(`eTCl${sn}`);
      const sizeBtn = document.getElementById(`eTSz${sn}`);
      const histBtn = document.getElementById(`eTHist${sn}`);

      const show = () => { popup.classList.add('vis'); overlay.classList.add('vis'); this._tLoad(sn, q); };
      const hide = () => { popup.classList.remove('vis'); overlay.classList.remove('vis'); };

      trigger?.addEventListener('click', () => popup.classList.contains('vis') ? hide() : show());
      closeBtn?.addEventListener('click', hide);
      overlay?.addEventListener('click', hide);
      sizeBtn?.addEventListener('click', () => {
        const sm = popup.classList.contains('sz-s');
        popup.classList.toggle('sz-s', !sm);
        popup.classList.toggle('sz-l', sm);
        if (sm) { popup.style.left = ''; popup.style.top = ''; popup.style.transform = ''; }
      });
      histBtn?.addEventListener('click', () => this._tHist(sn, q));

      // Socket realtime
      if (window.socket) {
        window.socket.on('studentSubmitted', data => {
          if (Number(data.slideNumber) !== sn) return;
          const b = document.getElementById(`eBadge${sn}`);
          if (b) b.textContent = Number(b.textContent || 0) + 1;
          if (popup.classList.contains('vis')) this._tLoad(sn, q);
        });
      }
      this._tLoad(sn, q, true);
    },

    async _tLoad(sn, q, countOnly) {
      try {
        const res = await fetch(`/api/submissions/${sn}`);
        const data = await res.json();
        const badge = document.getElementById(`eBadge${sn}`);
        const body = document.getElementById(`eTBody${sn}`);
        const subs = (data.success && Array.isArray(data.submissions)) ? data.submissions : [];
        if (badge) badge.textContent = subs.length;
        if (countOnly || !body) return;

        const ms = Number(q?.maxScore) || 10;
        if (!subs.length) { body.innerHTML = '<div style="text-align:center;color:#94a3b8;padding:30px;">ChÆ°a cÃ³ bÃ i ná»™p</div>'; return; }

        body.innerHTML = `
          <div style="margin-bottom:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <span style="font-size:12px;color:#94a3b8;font-weight:800;">${subs.length} bÃ i, ${subs.filter(s=>s.graded).length} Ä‘Ã£ cháº¥m</span>
            <button id="eAssign${sn}" style="border:none;background:#8b5cf6;color:#fff;border-radius:6px;padding:4px 10px;font-size:11px;font-weight:800;cursor:pointer;">ðŸ”€ Giao cháº¥m</button>
            <button id="eRefr${sn}" style="border:none;background:rgba(148,163,184,.15);color:#e5e7eb;border-radius:6px;padding:4px 10px;font-size:11px;font-weight:800;cursor:pointer;">ðŸ”„</button>
          </div>
          ${subs.map((sub, i) => this._tCard(sub, i, sn, ms)).join('')}
        `;

        document.getElementById(`eRefr${sn}`)?.addEventListener('click', () => this._tLoad(sn, q));
        document.getElementById(`eAssign${sn}`)?.addEventListener('click', () => this._tAssign(sn));

        subs.forEach((sub, i) => {
          const p = `eS${sn}_${i}`;
          document.getElementById(`${p}_v`)?.addEventListener('click', () => this._tView(sub));
          document.getElementById(`${p}_g`)?.addEventListener('click', () => {
            document.getElementById(`${p}_gp`)?.classList.toggle('open');
          });
          document.querySelectorAll(`#${p}_gp .essay-gn`).forEach(btn => {
            btn.addEventListener('click', () => {
              const sc = Number(btn.dataset.score);
              document.querySelectorAll(`#${p}_gp .essay-gn`).forEach(b => b.classList.toggle('active', Number(b.dataset.score) <= sc));
              const inp = document.getElementById(`${p}_si`);
              if (inp) inp.value = sc;
            });
          });
          document.getElementById(`${p}_sg`)?.addEventListener('click', () => {
            const sc = parseFloat(document.getElementById(`${p}_si`)?.value);
            if (isNaN(sc)) { alert('Chá»n Ä‘iá»ƒm!'); return; }
            this._tGrade(sub.studentName, sn, sc, document.getElementById(`${p}_cm`)?.value || '', q);
          });
          document.getElementById(`${p}_r`)?.addEventListener('click', () => this._tReturn(sub.studentName, sn, q));
          document.getElementById(`${p}_x`)?.addEventListener('click', () => {
            if (confirm(`Há»§y bÃ i cá»§a ${sub.studentName}?`)) this._tReject(sub.studentName, sn, q);
          });
        });
      } catch(e) { console.error('Load subs:', e); }
    },

    _tCard(sub, i, sn, ms) {
      const p = `eS${sn}_${i}`;
      const graded = sub.graded || false;
      const returned = sub.returned || false;
      const mod = getModeration();
      const flagged = mod ? mod.check(sub.answer || '').flagged : false;
      const flagBadge = mod ? mod.checkAndBadge(sub.answer || '') : '';
      const preview = (sub.answer || '').replace(/<[^>]*>/g, ' ').trim();
      const short = preview.length > 80 ? preview.substring(0, 80) + '...' : preview;
      let cls = returned ? 'returned' : flagged ? 'flagged' : graded ? 'graded' : '';
      const nums = Array.from({ length: ms }, (_, n) => `<button class="essay-gn ${graded && sub.score >= n + 1 ? 'active' : ''}" data-score="${n + 1}">${n + 1}</button>`).join('');

      return `
        <div class="essay-sc ${cls}">
          <div class="essay-sc-hdr">
            <span class="essay-sc-name">${esc(sub.studentName)}</span>
            ${sub.className ? `<span style="font-size:11px;color:#64748b;font-weight:700;">${esc(sub.className)}</span>` : ''}
            <span class="essay-sc-time">${fmtTime(sub.timestamp)}</span>
            ${flagBadge}
            ${graded ? `<span style="font-size:12px;color:#10b981;font-weight:900;">âœ“ ${sub.score}/${ms}</span>` : ''}
            ${returned ? '<span style="font-size:11px;color:#f59e0b;font-weight:800;">â†© ÄÃ£ tráº£</span>' : ''}
          </div>
          <div style="font-size:12px;color:#94a3b8;margin-bottom:6px;line-height:1.4;">${esc(short)}</div>
          <div class="essay-sc-acts">
            <button class="essay-btn-view" id="${p}_v">ðŸ‘ï¸ Xem</button>
            ${!graded && !returned ? `<button class="essay-btn-grade" id="${p}_g">ðŸ“ Cháº¥m</button>` : ''}
            ${!returned ? `<button class="essay-btn-return" id="${p}_r">â†© Tráº£</button>` : ''}
            <button class="essay-btn-reject" id="${p}_x">ðŸ—‘ï¸</button>
          </div>
          ${!graded && !returned ? `
            <div class="essay-gi" id="${p}_gp">
              <div class="essay-gn-row">${nums}</div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <input type="number" id="${p}_si" placeholder="Äiá»ƒm" min="0" max="${ms}" step="0.5" style="width:60px;padding:4px 6px;border:1px solid rgba(148,163,184,.3);border-radius:6px;background:rgba(255,255,255,.95);font-weight:900;font-size:13px;text-align:center;">
                <input type="text" id="${p}_cm" placeholder="Nháº­n xÃ©t..." style="flex:1;min-width:100px;padding:4px 8px;border:1px solid rgba(148,163,184,.3);border-radius:6px;background:rgba(255,255,255,.95);font-size:12px;">
                <button class="essay-btn-grade" id="${p}_sg">ðŸ’¾ LÆ°u</button>
              </div>
            </div>
          ` : ''}
        </div>`;
    },

    _tView(sub) {
      const m = document.createElement('div');
      m.style.cssText = 'position:fixed;inset:0;z-index:20000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);';
      const c = document.createElement('div');
      c.style.cssText = 'background:#fff;border-radius:14px;max-width:90vw;max-height:90vh;overflow:auto;padding:20px;min-width:400px;';
      c.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><div style="font-weight:900;font-size:16px;">âœï¸ ${esc(sub.studentName)}</div><button id="evClose" style="background:none;border:none;font-size:22px;cursor:pointer;">âœ•</button></div><div style="line-height:1.7;font-size:14px;color:#1e293b;">${sub.answer || '<em>KhÃ´ng cÃ³ ná»™i dung</em>'}</div>`;
      m.appendChild(c);
      document.body.appendChild(m);
      m.addEventListener('click', e => { if (e.target === m) m.remove(); });
      c.querySelector('#evClose').addEventListener('click', () => m.remove());
    },

    async _tGrade(name, sn, score, comment, q) {
      try {
        const r = await fetch('/api/grade-submission', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentName: name, slideNumber: sn, score, comment }) });
        if ((await r.json()).success) this._tLoad(sn, q);
      } catch(e) { console.error(e); }
    },
    async _tReturn(name, sn, q) {
      try {
        const r = await fetch('/api/essay/return', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentName: name, slideNumber: sn }) });
        if ((await r.json()).success) this._tLoad(sn, q);
      } catch(e) { console.error(e); }
    },
    async _tReject(name, sn, q) {
      try {
        const r = await fetch('/api/essay/reject', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentName: name, slideNumber: sn }) });
        if ((await r.json()).success) this._tLoad(sn, q);
      } catch(e) { console.error(e); }
    },
    async _tAssign(sn) {
      try {
        const r = await fetch('/api/essay/assign-peer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slideNumber: sn }) });
        const d = await r.json();
        if (d.success) alert(`ÄÃ£ giao cháº¥m chÃ©o cho ${d.assignedCount || 0} há»c sinh`);
      } catch(e) { console.error(e); }
    },

    async _tHist(sn, q) {
      try {
        const r = await fetch(`/api/essay/history/${sn}`);
        const d = await r.json();
        const body = document.getElementById(`eTBody${sn}`);
        if (!body || !d.success) return;
        const files = Array.isArray(d.files) ? d.files : [];

        body.innerHTML = `
          <div style="margin-bottom:8px;">
            <button id="eBack${sn}" style="border:none;background:#3b82f6;color:#fff;border-radius:6px;padding:4px 12px;font-size:12px;font-weight:800;cursor:pointer;">â† Quay láº¡i</button>
            <span style="font-size:12px;color:#94a3b8;font-weight:800;margin-left:8px;">ðŸ“‹ Lá»‹ch sá»­ (${files.length})</span>
          </div>
          ${files.length ? files.map(f => `
            <div style="background:rgba(30,41,59,.6);border:1px solid rgba(148,163,184,.2);border-radius:8px;padding:8px;margin-bottom:6px;display:flex;align-items:center;gap:8px;">
              <span style="font-size:12px;color:#e5e7eb;font-weight:700;flex:1;">${esc(f.name)}</span>
              <span style="font-size:11px;color:#94a3b8;">${f.date || ''}</span>
              <button class="ehd" data-file="${esc(f.name)}" style="border:none;background:#ef4444;color:#fff;border-radius:4px;padding:3px 8px;font-size:11px;font-weight:800;cursor:pointer;">ðŸ—‘ï¸</button>
            </div>`).join('') : '<div style="text-align:center;color:#94a3b8;padding:20px;">KhÃ´ng cÃ³ lá»‹ch sá»­</div>'}
        `;

        document.getElementById(`eBack${sn}`)?.addEventListener('click', () => this._tLoad(sn, q));
        body.querySelectorAll('.ehd').forEach(btn => {
          btn.addEventListener('click', async () => {
            if (!confirm(`XÃ³a ${btn.dataset.file}?`)) return;
            await fetch('/api/essay/history-delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slideNumber: sn, fileName: btn.dataset.file }) });
            this._tHist(sn, q);
          });
        });
      } catch(e) { console.error(e); }
    },

    // ==================== STUDENT ====================
    renderStudent(host, q, sn) {
      const contentHtml = utils?.renderQuestionContent?.(q) || '';
      const titleHtml = utils?.renderTitle?.(q) || '';

      host.innerHTML = `
        <div class="slide-content essay-slide student-view" style="position:relative;height:100%;display:flex;flex-direction:column;">
          ${titleHtml}
          <div style="flex:1;min-height:0;overflow:auto;padding:12px;">
            ${contentHtml && contentHtml.trim() ? contentHtml : '<div style="color:#94a3b8;text-align:center;padding:40px;font-size:18px;">Ná»™i dung cÃ¢u há»i</div>'}
          </div>
        </div>
      `;
      try { utils?.mountQuestionCanvasScale?.(host); } catch(_) {}
      try { this._sPopup(sn, q); } catch(e) { console.error('Essay _sPopup error:', e); }
      return true;
    },

    _sPopup(sn, q) {
      const pid = `eSPopup${sn}`;
      let popup = document.getElementById(pid);
      if (popup) popup.remove();

      const ph = q.placeholder || 'Viáº¿t cÃ¢u tráº£ lá»i cá»§a báº¡n táº¡i Ä‘Ã¢y...';
      const minL = q.minLength || 0;
      const maxL = q.maxLength || 5000;

      popup = document.createElement('div');
      popup.id = pid;
      popup.className = 'essay-s-popup';
      popup.style.cssText = 'position:fixed;z-index:10002;display:flex;flex-direction:column;width:500px;height:400px;right:20px;bottom:20px;background:#fff;border:2px solid #3b82f6;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.3);overflow:hidden;resize:both;';
      popup.innerHTML = `
        <div class="essay-s-hdr" id="eSHdr${sn}">
          <span class="tt">âœï¸ Soáº¡n cÃ¢u tráº£ lá»i</span>
          <div class="acts">
            <button id="eSMin${sn}" title="Thu nhá»">_</button>
            <button id="eSMax${sn}" title="PhÃ³ng to">â›¶</button>
          </div>
        </div>
        <div class="essay-s-tb" id="eSTb${sn}">
          <button type="button" data-cmd="bold" title="In Ä‘áº­m" style="font-weight:bold;">B</button>
          <button type="button" data-cmd="italic" title="In nghiÃªng" style="font-style:italic;">I</button>
          <button type="button" data-cmd="underline" title="Gáº¡ch chÃ¢n" style="text-decoration:underline;">U</button>
          <span style="width:1px;height:18px;background:#cbd5e1;margin:0 2px;"></span>
          <button type="button" data-cmd="insertUnorderedList" title="Danh sÃ¡ch">â˜°</button>
          <span style="width:1px;height:18px;background:#cbd5e1;margin:0 2px;"></span>
          <button type="button" id="eSImg${sn}" title="ChÃ¨n áº£nh">ðŸ–¼ï¸</button>
          <button type="button" id="eSAtt${sn}" title="ÄÃ­nh kÃ¨m">ðŸ“Ž</button>
        </div>
        <div class="essay-ret-notice" id="eSRet${sn}">â†© GiÃ¡o viÃªn yÃªu cáº§u sá»­a bÃ i. HÃ£y chá»‰nh sá»­a vÃ  ná»™p láº¡i.</div>
        <div class="essay-s-ed" id="eSEd${sn}" contenteditable="true" data-placeholder="${esc(ph)}"></div>
        <div class="essay-s-files" id="eSFi${sn}" style="display:none;"></div>
        <div class="essay-s-ft">
          <span class="cnt"><span id="eSCnt${sn}">0</span>/${maxL}${minL > 0 ? ` (tá»‘i thiá»ƒu ${minL})` : ''}</span>
          <button class="sub-btn" id="eSSub${sn}">Ná»™p bÃ i</button>
        </div>
        <div class="essay-s-fb" id="eSFb${sn}"></div>
      `;
      document.body.appendChild(popup);
      makeDraggable(popup, popup.querySelector(`#eSHdr${sn}`));

      const ed = popup.querySelector(`#eSEd${sn}`);
      const cnt = popup.querySelector(`#eSCnt${sn}`);
      const subBtn = popup.querySelector(`#eSSub${sn}`);
      const fb = popup.querySelector(`#eSFb${sn}`);
      const files = popup.querySelector(`#eSFi${sn}`);
      const tb = popup.querySelector(`#eSTb${sn}`);
      const ft = popup.querySelector('.essay-s-ft');

      // Min/Max
      popup.querySelector(`#eSMin${sn}`)?.addEventListener('click', () => {
        popup.style.width = '280px'; popup.style.height = '50px';
        ed.style.display = 'none'; tb.style.display = 'none'; ft.style.display = 'none'; files.style.display = 'none';
        fb.style.display = 'none';
        popup.querySelector('.essay-ret-notice').style.display = 'none';
      });
      popup.querySelector(`#eSMax${sn}`)?.addEventListener('click', () => {
        popup.style.width = '85vw'; popup.style.height = '80vh';
        popup.style.left = '7.5vw'; popup.style.top = '10vh'; popup.style.right = 'auto'; popup.style.bottom = 'auto';
        ed.style.display = ''; tb.style.display = ''; ft.style.display = '';
        fb.style.display = '';
      });

      // Format buttons
      popup.querySelectorAll('.essay-s-tb button[data-cmd]').forEach(btn => {
        btn.addEventListener('click', e => { e.preventDefault(); document.execCommand(btn.dataset.cmd, false, null); ed.focus(); });
      });

      // Insert image
      popup.querySelector(`#eSImg${sn}`)?.addEventListener('click', () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = async () => {
          const f = inp.files?.[0]; if (!f) return;
          try {
            const fd = new FormData(); fd.append('file', f);
            fd.append('studentName', window.StudentState?.studentName || window.studentName || 'student');
            fd.append('slideNumber', sn);
            const r = await fetch('/api/essay/attachment', { method: 'POST', body: fd });
            const d = await r.json();
            ed.focus();
            document.execCommand('insertHTML', false, `<img src="${d?.filePath || URL.createObjectURL(f)}" style="max-width:100%;max-height:200px;border-radius:8px;margin:4px 0;">`);
          } catch(e) { console.error(e); }
        };
        inp.click();
      });

      // Attach file
      popup.querySelector(`#eSAtt${sn}`)?.addEventListener('click', () => {
        const inp = document.createElement('input'); inp.type = 'file';
        inp.onchange = async () => {
          const f = inp.files?.[0]; if (!f) return;
          try {
            const fd = new FormData(); fd.append('file', f);
            fd.append('studentName', window.StudentState?.studentName || window.studentName || 'student');
            fd.append('slideNumber', sn);
            const r = await fetch('/api/essay/attachment', { method: 'POST', body: fd });
            const d = await r.json();
            if (!d?.filePath) throw new Error('Upload failed');
            const ext = (d.originalName || f.name).split('.').pop().toLowerCase();
            const isImg = /^(jpg|jpeg|png|gif|webp|svg|bmp)$/.test(ext);
            ed.focus();
            if (isImg) {
              document.execCommand('insertHTML', false, `<img src="${d.filePath}" style="max-width:100%;border-radius:8px;margin:4px 0;">`);
            } else {
              document.execCommand('insertHTML', false, `<a href="${d.filePath}" target="_blank">ðŸ“Ž ${esc(d.originalName || f.name)}</a> `);
            }
            files.style.display = 'flex';
            const item = document.createElement('div');
            item.className = 'essay-s-fi';
            item.innerHTML = isImg
              ? `<img src="${d.filePath}"><button class="rm">âœ•</button>`
              : `<span style="font-size:11px;">ðŸ“Ž ${esc(d.originalName || f.name)}</span><button class="rm">âœ•</button>`;
            item.querySelector('.rm').addEventListener('click', () => item.remove());
            files.appendChild(item);
          } catch(e) { console.error(e); }
        };
        inp.click();
      });

      // Counter
      ed?.addEventListener('input', () => {
        const len = (ed.textContent || '').length;
        if (cnt) cnt.textContent = len;
        if (cnt && minL > 0) cnt.style.color = len < minL ? '#ef4444' : '#10b981';
        if (maxL > 0 && len > maxL) ed.textContent = (ed.textContent || '').substring(0, maxL);
      });

      // Submit
      subBtn?.addEventListener('click', () => {
        const content = ed.innerHTML?.trim() || '';
        const text = ed.textContent?.trim() || '';
        if (!text && !/<\s*(img|a)\b/i.test(content)) {
          fb.innerHTML = '<span style="color:#ef4444;">âš ï¸ Nháº­p ná»™i dung!</span>'; return;
        }
        if (minL > 0 && text.length < minL) {
          fb.innerHTML = `<span style="color:#ef4444;">âš ï¸ Tá»‘i thiá»ƒu ${minL} kÃ½ tá»±!</span>`; return;
        }
        // Content moderation
        const mod = getModeration();
        if (mod) {
          const result = mod.check(text);
          if (result.level === 'danger') {
            fb.innerHTML = `<span style="color:#ef4444;">âš ï¸ Ná»™i dung khÃ´ng phÃ¹ há»£p (${result.warnings.map(w => w.label).join(', ')})</span>`; return;
          }
        }
        if (window.StudentApp?.submitEssay) window.StudentApp.submitEssay(sn, content);
        else if (window.submitAnswer) window.submitAnswer(sn, content, 'essay');
        fb.innerHTML = '<span style="color:#10b981;">âœ… ÄÃ£ ná»™p bÃ i!</span>';
        subBtn.disabled = true; subBtn.textContent = 'ÄÃ£ ná»™p';
        ed.contentEditable = 'false'; ed.style.opacity = '.7';
      });

      // Socket: nháº­n bÃ i tráº£ láº¡i + káº¿t quáº£ cháº¥m
      if (window.socket) {
        window.socket.on('essayReturned', data => {
          if (Number(data.slideNumber) !== sn) return;
          popup.querySelector(`#eSRet${sn}`).classList.add('vis');
          ed.contentEditable = 'true'; ed.style.opacity = '1';
          subBtn.disabled = false; subBtn.textContent = 'Ná»™p láº¡i';
          fb.innerHTML = '<span style="color:#f59e0b;">â†© Sá»­a vÃ  ná»™p láº¡i</span>';
        });
        window.socket.on('gradingResult', data => {
          if (Number(data.slideNumber) !== sn) return;
          fb.innerHTML = `<span style="color:#10b981;">ðŸ“ Äiá»ƒm: ${data.score} - ${data.comment || ''}</span>`;
        });
      }
    },

    getContent(sn) {
      const el = document.querySelector(`#eSEd${sn}`) || document.querySelector(`#essayInput${sn}`);
      return el ? (el.innerHTML?.trim() || '') : '';
    }
  };

  window.SlideRenderers?.register('essay', EssayRenderer);
  window.SlideRenderers?.register('tuluan', EssayRenderer);
  window.EssayRenderer = EssayRenderer;
})();


// ========== upload.js ==========
/**
 * Slide Renderer - Upload (N?p file)
 * Structure: Title ? 2-column layout (Content | Upload Area)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const UploadRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || q.question || '';
      const content = q.content || '';
      const url = q.url || q.image || q.media || '';
      const slideNumber = opts?.slideNumber || 1;
      const accept = q.accept || '*/*';
      const maxSize = q.maxSize || 10; // MB

      if (mode === 'student') {
        return this.renderStudent(host, q, slideNumber, { text, content, url, accept, maxSize });
      } else {
        return this.renderTeacher(host, q, slideNumber, { text, content, url });
      }
    },

    renderStudent(host, q, slideNumber, opts) {
      const { accept, maxSize } = opts;

      // S? d?ng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      const uploadArea = `
        <div class="upload-zone" id="uploadZone${slideNumber}">
          <input type="file" id="uploadFile${slideNumber}" accept="${accept}" style="display:none;">
          <label for="uploadFile${slideNumber}" class="upload-label">
            <span class="upload-drop-icon">??</span>
            <span class="upload-drop-text">Ch?n ho?c kÃƒÂ©o th? file</span>
            <span class="upload-drop-hint">T?i da ${maxSize}MB</span>
          </label>
        </div>
        <div class="upload-preview" id="uploadPreview${slideNumber}"></div>
        <div class="upload-link-section">
          <div class="upload-divider">Ã¢â‚¬â€ ho?c Ã¢â‚¬â€</div>
          <input type="url" class="upload-link-input" id="uploadLink${slideNumber}" placeholder="DÃƒÂ¡n link Google Drive, OneDrive...">
        </div>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content upload-slide student-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${uploadArea}
                </div>
                <div class="question-footer">
                  <span class="upload-feedback" id="uploadFeedback${slideNumber}"></span>
                  <button class="submit-btn" id="uploadSubmitBtn${slideNumber}">?? N?p bÃƒÂ i</button>
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content upload-slide student-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${uploadArea}
              </div>
              <div class="question-footer">
                <span class="upload-feedback" id="uploadFeedback${slideNumber}"></span>
                <button class="submit-btn" id="uploadSubmitBtn${slideNumber}">?? N?p bÃƒÂ i</button>
              </div>
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      this.bindStudentEvents(host, slideNumber, maxSize);
      return true;
    },

    renderTeacher(host, q, slideNumber, opts) {
      const title = q.title || 'N?p file bÃƒÂ i lÃƒÂ m';
      const titleHtml = `<div class="question-title">?? ${utils.escapeHtml(title)}</div>`;

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      const submissionsPanel = `
        <div class="upload-submissions-panel" id="uploadSubmissions${slideNumber}">
          <div class="panel-header" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;cursor:pointer;" onclick="toggleSubmissionList && toggleSubmissionList(${slideNumber})">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:24px;">??</span>
              <div>
                <div style="font-weight:600;color:#60a5fa;font-size:14px;">BÃƒÂ i n?p t? h?c sinh</div>
                <div id="submissionCount${slideNumber}" style="font-size:12px;color:#94a3b8;">ÃƒÂang t?i...</div>
              </div>
            </div>
            <button id="toggleBtn${slideNumber}" style="background:none;border:none;color:#60a5fa;font-size:20px;cursor:pointer;transition:transform 0.3s;">?</button>
          </div>
          <div id="submissionList${slideNumber}" style="flex:1;min-height:0;overflow:auto;">
            <div style="text-align:center;color:#94a3b8;padding:16px;">Chua cÃƒÂ³ h?c sinh nÃƒÂ o n?p bÃƒÂ i...</div>
          </div>
        </div>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content upload-slide teacher-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${submissionsPanel}
                </div>
                <div class="question-footer">
                  <button class="btn-expand" onclick="toggleUploadExpanded && toggleUploadExpanded(${slideNumber})" title="PhÃƒÂ³ng to">? PhÃƒÂ³ng to</button>
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content upload-slide teacher-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${submissionsPanel}
              </div>
              <div class="question-footer">
                <button class="btn-expand" onclick="toggleUploadExpanded && toggleUploadExpanded(${slideNumber})" title="PhÃƒÂ³ng to">? PhÃƒÂ³ng to</button>
              </div>
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      return true;
    },

    bindStudentEvents(host, slideNumber, maxSize) {
      const zone = host.querySelector(`#uploadZone${slideNumber}`);
      const input = host.querySelector(`#uploadFile${slideNumber}`);
      const preview = host.querySelector(`#uploadPreview${slideNumber}`);
      const submitBtn = host.querySelector(`#uploadSubmitBtn${slideNumber}`);

      if (input && preview) {
        input.addEventListener('change', () => {
          const file = input.files[0];
          if (file) this.showPreview(preview, file, slideNumber, maxSize);
        });
      }

      if (zone) {
        zone.addEventListener('dragover', (e) => {
          e.preventDefault();
          zone.classList.add('drag-over');
        });

        zone.addEventListener('dragleave', () => {
          zone.classList.remove('drag-over');
        });

        zone.addEventListener('drop', (e) => {
          e.preventDefault();
          zone.classList.remove('drag-over');
          const file = e.dataTransfer.files[0];
          if (file && input && preview) {
            const dt = new DataTransfer();
            dt.items.add(file);
            input.files = dt.files;
            this.showPreview(preview, file, slideNumber, maxSize);
          }
        });
      }

      if (submitBtn) {
        submitBtn.addEventListener('click', () => {
          this.submitUpload(slideNumber, maxSize);
        });
      }
    },

    showPreview(preview, file, slideNumber, maxSize) {
      const sizeMB = file.size / (1024 * 1024);
      const isOversize = sizeMB > maxSize;
      
      let icon = '??';
      const type = file.type.split('/')[0];
      const name = file.name.toLowerCase();
      
      if (type === 'image') {
        const url = URL.createObjectURL(file);
        preview.innerHTML = `
          <div class="file-preview ${isOversize ? 'oversize' : ''}">
            <img src="${url}" alt="${utils.escapeHtml(file.name)}" class="preview-image">
            <div class="preview-info">
              <div class="file-name">${utils.escapeHtml(file.name)}</div>
              <div class="file-size ${isOversize ? 'error' : ''}">${sizeMB.toFixed(2)} MB ${isOversize ? '(quÃƒÂ¡ l?n!)' : ''}</div>
            </div>
            <button class="remove-file" onclick="UploadRenderer.clearFile(${slideNumber})">?</button>
          </div>
        `;
        return;
      }
      
      if (type === 'video') icon = '??';
      else if (type === 'audio') icon = '??';
      else if (name.match(/\.pdf$/)) icon = '??';
      else if (name.match(/\.(doc|docx)$/)) icon = '??';
      else if (name.match(/\.(xls|xlsx)$/)) icon = '??';
      else if (name.match(/\.(ppt|pptx)$/)) icon = '???';
      else if (name.match(/\.(zip|rar|7z)$/)) icon = '??';

      preview.innerHTML = `
        <div class="file-preview ${isOversize ? 'oversize' : ''}">
          <div class="preview-icon">${icon}</div>
          <div class="preview-info">
            <div class="file-name">${utils.escapeHtml(file.name)}</div>
            <div class="file-size ${isOversize ? 'error' : ''}">${sizeMB.toFixed(2)} MB ${isOversize ? '(quÃƒÂ¡ l?n!)' : ''}</div>
          </div>
          <button class="remove-file" onclick="UploadRenderer.clearFile(${slideNumber})">?</button>
        </div>
      `;
    },

    clearFile(slideNumber) {
      const input = document.querySelector(`#uploadFile${slideNumber}`);
      const preview = document.querySelector(`#uploadPreview${slideNumber}`);
      if (input) input.value = '';
      if (preview) preview.innerHTML = '';
    },

    submitUpload(slideNumber, maxSize) {
      const input = document.querySelector(`#uploadFile${slideNumber}`);
      const linkInput = document.querySelector(`#uploadLink${slideNumber}`);
      const feedback = document.querySelector(`#uploadFeedback${slideNumber}`);
      
      const file = input?.files[0];
      const link = linkInput?.value.trim();
      
      if (!file && !link) {
        if (feedback) feedback.innerHTML = '<div class="upload-error">?? Vui lÃƒÂ²ng ch?n file ho?c nh?p link!</div>';
        return;
      }
      
      if (file) {
        const sizeMB = file.size / (1024 * 1024);
        if (sizeMB > maxSize) {
          if (feedback) feedback.innerHTML = `<div class="upload-error">?? File quÃƒÂ¡ l?n (t?i da ${maxSize}MB)!</div>`;
          return;
        }
      }

      if (window.StudentApp?.submitUpload) {
        window.StudentApp.submitUpload(slideNumber, file || link);
      } else if (window.submitAnswer) {
        window.submitAnswer(slideNumber, file || link, 'upload');
      }

      if (feedback) feedback.innerHTML = '<div class="upload-success">? ÃƒÂÃƒÂ£ n?p bÃƒÂ i!</div>';
    },

    toggleSubmissions(slideNumber) {
      const list = document.querySelector(`#uploadSubmissionList${slideNumber}`);
      const btn = document.querySelector(`#uploadToggleBtn${slideNumber}`);
      if (list && btn) {
        const hidden = list.style.display === 'none';
        list.style.display = hidden ? '' : 'none';
        btn.textContent = hidden ? '?' : '?';
      }
    },

    getFile(slideNumber) {
      const input = document.querySelector(`#uploadFile${slideNumber}`);
      return input?.files[0] || null;
    },

    getLink(slideNumber) {
      const input = document.querySelector(`#uploadLink${slideNumber}`);
      return input?.value.trim() || '';
    },

    updateSubmissions(slideNumber, submissions) {
      const countEl = document.querySelector(`#uploadSubmissionCount${slideNumber}`);
      const listEl = document.querySelector(`#uploadSubmissionList${slideNumber}`);
      if (!listEl) return;
      
      const count = Array.isArray(submissions) ? submissions.length : 0;
      if (countEl) countEl.textContent = `${count} bÃƒÂ i n?p`;
      
      if (count === 0) {
        listEl.innerHTML = '<div class="upload-empty-state">Chua cÃƒÂ³ h?c sinh nÃƒÂ o n?p bÃƒÂ i...</div>';
        return;
      }

      listEl.innerHTML = submissions.map(sub => {
        const isLink = typeof sub.content === 'string' && sub.content.startsWith('http');
        const fileInfo = isLink 
          ? `<a href="${utils.escapeHtml(sub.content)}" target="_blank" class="submission-link">?? ${utils.escapeHtml(sub.content)}</a>`
          : `<span class="submission-file">?? ${utils.escapeHtml(sub.fileName || sub.content || 'File')}</span>`;
        
        return `
          <div class="upload-submission-item">
            <div class="submission-header">
              <span class="student-name">${utils.escapeHtml(sub.studentName || sub.name || 'H?c sinh')}</span>
              <span class="submit-time">${sub.time || sub.timestamp || ''}</span>
            </div>
            <div class="submission-content">${fileInfo}</div>
          </div>
        `;
      }).join('');
    }
  };

  window.SlideRenderers?.register('upload', UploadRenderer);
  window.SlideRenderers?.register('guifile', UploadRenderer);
  window.UploadRenderer = UploadRenderer;
})();


// ========== quantam.js ==========
/**
 * Slide Renderer - QuanTam (Word Cloud)
 * Structure: Title ? 2-column layout (Content | Word Cloud)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const QuanTamRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const text = q.text || q.question || '';
      const url = q.url || q.image || q.media || '';
      const slideNumber = opts?.slideNumber || 1;
      const maxLength = q.maxLength || 50;

      if (mode === 'student') {
        return this.renderStudent(host, q, slideNumber, { text, url, maxLength });
      } else {
        return this.renderTeacher(host, q, slideNumber, { text, url });
      }
    },

    renderStudent(host, q, slideNumber, opts) {
      const { maxLength } = opts;

      // S? d?ng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      const inputArea = `
        <div class="quantam-input-container">
          <input type="text" class="quantam-input" id="quantam${slideNumber}" placeholder="Nh?p t? khÃƒÂ³a..." maxlength="${maxLength}">
          <button class="quantam-submit-btn" id="quantamSubmitBtn${slideNumber}">?? G?i</button>
        </div>
        <div class="quantam-cloud" id="quanTamCloud${slideNumber}">
          <div class="quantam-empty">Ch? cÃƒÂ¡c b?n g?i t? khÃƒÂ³a...</div>
        </div>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content quantam-slide student-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${inputArea}
                </div>
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content quantam-slide student-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${inputArea}
              </div>
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      this.bindStudentEvents(host, slideNumber);
      return true;
    },

    renderTeacher(host, q, slideNumber, opts) {
      const title = q.title || 'Quan TÃƒÂ¢m';
      const titleHtml = `<div class="question-title">?? ${utils.escapeHtml(title)}</div>`;

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      const cloudArea = `
        <div class="quantam-cloud-wrapper" id="quantamCloudWrapper${slideNumber}" style="flex:1;min-height:0;display:flex;flex-direction:column;">
          <div class="quantam-cloud large" id="quanTamCloud${slideNumber}" style="flex:1;">
            <div class="quantam-empty">Ch? h?c sinh g?i t? khÃƒÂ³a...</div>
          </div>
        </div>`;

      const statsFooter = `
        <div class="question-footer">
          <span class="quantam-teacher-stats" id="quantamStats${slideNumber}" style="font-size:12px;color:#94a3b8;">
            T?ng: <strong>0</strong> | KhÃƒÂ¡c nhau: <strong>0</strong>
          </span>
          <button class="btn-expand" onclick="toggleQuantamFullscreen && toggleQuantamFullscreen(${slideNumber})" title="PhÃƒÂ³ng to">? PhÃƒÂ³ng to</button>
        </div>`;

      if (hasContent) {
        host.innerHTML = `
          <div class="slide-content quantam-slide teacher-view">
            ${titleHtml}
            <div class="question-layout-2col">
              <div class="question-content-col">
                ${contentHtml}
              </div>
              <div class="question-options-col">
                <div class="options-scroll">
                  ${cloudArea}
                </div>
                ${statsFooter}
              </div>
            </div>
          </div>
        `;
      } else {
        host.innerHTML = `
          <div class="slide-content quantam-slide teacher-view">
            ${titleHtml}
            <div class="question-options-col" style="flex:1;">
              <div class="options-scroll">
                ${cloudArea}
              </div>
              ${statsFooter}
            </div>
          </div>
        `;
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      this.bindTeacherEvents(host, slideNumber);
      return true;
    },

    bindStudentEvents(host, slideNumber) {
      const input = host.querySelector(`#quantam${slideNumber}`);
      const submitBtn = host.querySelector(`#quantamSubmitBtn${slideNumber}`);

      if (input) {
        input.addEventListener('keypress', (e) => {
          if (e.key === 'Enter') {
            this.submitQuantam(slideNumber);
          }
        });
      }

      if (submitBtn) {
        submitBtn.addEventListener('click', () => {
          this.submitQuantam(slideNumber);
        });
      }
    },

    bindTeacherEvents(host, slideNumber) {
      const fullscreenBtn = host.querySelector(`#quantamFullscreenBtn${slideNumber}`);
      const root = host.querySelector(`#quantamTeacherRoot${slideNumber}`);

      if (fullscreenBtn && root) {
        fullscreenBtn.addEventListener('click', () => {
          this.toggleFullscreen(slideNumber);
        });
      }
    },

    toggleFullscreen(slideNumber) {
      const root = document.querySelector(`#quantamTeacherRoot${slideNumber}`);
      const btn = document.querySelector(`#quantamFullscreenBtn${slideNumber}`);
      if (!root) return;

      const isFullscreen = root.classList.toggle('quantam-fullscreen');
      if (btn) btn.textContent = isFullscreen ? '?' : '?';
      if (btn) btn.title = isFullscreen ? 'Thu nh?' : 'PhÃƒÂ³ng to 100%';

      // Re-render cloud after resize
      setTimeout(() => {
        const cloud = document.querySelector(`#quanTamCloud${slideNumber}`);
        if (cloud && window.renderQuanTamCloud) {
          window.renderQuanTamCloud(slideNumber);
        }
      }, 100);
    },

    submitQuantam(slideNumber) {
      const input = document.querySelector(`#quantam${slideNumber}`);
      const value = input?.value.trim();
      
      if (!value) return;

      if (window.StudentApp?.submitQuantam) {
        window.StudentApp.submitQuantam(slideNumber);
      } else if (window.socket) {
        window.socket.emit('submitQuanTam', { slideNumber, text: value });
      }

      if (input) input.value = '';
    },

    // C?p nh?t word cloud t? counts object { phrase: count }
    updateCloud(slideNumber, counts) {
      const cloud = document.querySelector(`#quanTamCloud${slideNumber}`);
      const stats = document.querySelector(`#quantamStats${slideNumber}`);
      if (!cloud) return;

      const items = Object.entries(counts || {})
        .filter(([k, v]) => String(k || '').trim() && Number(v) > 0)
        .sort((a, b) => b[1] - a[1]);

      if (!items.length) {
        cloud.innerHTML = '<div class="quantam-empty">Ch? h?c sinh g?i t? khÃƒÂ³a...</div>';
        if (stats) stats.innerHTML = '<span class="stats-total">T?ng: <strong>0</strong> t? khÃƒÂ³a</span>';
        return;
      }

      const totalCount = items.reduce((sum, [, v]) => sum + v, 0);
      const max = Math.max(...items.map(([, v]) => Number(v)));
      const min = Math.min(...items.map(([, v]) => Number(v)));
      
      const norm = (v) => max === min ? 0.6 : (v - min) / (max - min);
      const fontSize = (v) => Math.round(18 + norm(v) * 64);
      const fontWeight = (v) => Math.round(650 + norm(v) * 250);
      const colorByWeight = (v) => {
        const t = norm(v);
        const jitter = (Math.random() * 24) - 12;
        const hue = Math.round(210 - t * 170 + jitter);
        return `hsl(${hue} 88% ${Math.round(60 + t * 12)}%)`;
      };
      const angle = () => {
        const a = (Math.random() * 180) - 90;
        const bias = Math.random();
        return Math.round(a * (bias < 0.55 ? 0.4 : 1.0));
      };

      cloud.style.position = 'relative';
      cloud.style.overflow = 'hidden';
      cloud.innerHTML = '';

      const W = Math.max(1, cloud.clientWidth || 960);
      const H = Math.max(1, cloud.clientHeight || 520);
      const placed = [];
      const maxItems = 90;

      const intersects = (r1, r2) => !(
        r2.x > r1.x + r1.w || r2.x + r2.w < r1.x ||
        r2.y > r1.y + r1.h || r2.y + r2.h < r1.y
      );

      const tryPlace = (el, tries = 70) => {
        const rect0 = el.getBoundingClientRect();
        const w0 = Math.ceil(rect0.width);
        const h0 = Math.ceil(rect0.height);
        const cx = W / 2, cy = H / 2;

        for (let i = 0; i < tries; i++) {
          const t = i / Math.max(1, tries - 1);
          const radius = Math.min(W, H) * (0.05 + t * 0.48);
          const theta = Math.random() * Math.PI * 2;
          const x = Math.round(cx + Math.cos(theta) * radius - w0 / 2);
          const y = Math.round(cy + Math.sin(theta) * radius - h0 / 2);

          const r = { x, y, w: w0, h: h0 };
          if (r.x < 6 || r.y < 6 || r.x + r.w > W - 6 || r.y + r.h > H - 6) continue;
          if (placed.some(p => intersects(p, r))) continue;
          placed.push(r);
          el.style.left = x + 'px';
          el.style.top = y + 'px';
          return true;
        }
        return false;
      };

      const list = items.slice(0, maxItems);
      for (const [text, count] of list) {
        const fs = fontSize(count);
        const fw = fontWeight(count);
        const rot = angle();
        const col = colorByWeight(count);

        const el = document.createElement('div');
        el.className = 'qt-word';
        el.textContent = text;
        el.style.cssText = `
          position: absolute;
          left: 0; top: 0;
          transform: rotate(${rot}deg);
          transform-origin: center center;
          white-space: nowrap;
          user-select: none;
          font-size: ${fs}px;
          font-weight: ${fw};
          line-height: 1.05;
          color: ${col};
          text-shadow: 0 2px 10px rgba(0,0,0,0.25);
          opacity: 0.98;
        `;

        cloud.appendChild(el);

        let ok = tryPlace(el, 80);
        if (!ok) {
          el.style.fontSize = Math.max(14, Math.round(fs * 0.78)) + 'px';
          ok = tryPlace(el, 60);
        }

        if (!ok) {
          const rect = el.getBoundingClientRect();
          const ww = Math.ceil(rect.width);
          const hh = Math.ceil(rect.height);
          const x = Math.max(6, Math.min(W - ww - 6, Math.round(Math.random() * (W - ww))));
          const y = Math.max(6, Math.min(H - hh - 6, Math.round(H * 0.70 + Math.random() * (H * 0.25) - hh / 2)));
          el.style.left = x + 'px';
          el.style.top = y + 'px';
        }
      }

      if (stats) {
        stats.innerHTML = `
          <span class="stats-total">T?ng: <strong>${totalCount}</strong> t? khÃƒÂ³a</span>
          <span class="stats-unique">| <strong>${items.length}</strong> t? khÃƒÂ¡c nhau</span>
        `;
      }
    },

    getValue(slideNumber) {
      const input = document.querySelector(`#quantam${slideNumber}`);
      return input?.value.trim() || '';
    },

    clearInput(slideNumber) {
      const input = document.querySelector(`#quantam${slideNumber}`);
      if (input) input.value = '';
    }
  };

  // CSS cho fullscreen mode
  if (!document.getElementById('quantam-fullscreen-styles')) {
    const style = document.createElement('style');
    style.id = 'quantam-fullscreen-styles';
    style.textContent = `
      .quantam-teacher-root {
        display: flex;
        flex-direction: column;
        height: 100%;
        transition: all 0.3s ease;
      }
      .quantam-teacher-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 16px;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        border-radius: 12px 12px 0 0;
      }
      .quantam-teacher-title {
        font-size: 1.25rem;
        font-weight: 700;
        color: #fff;
      }
      .quantam-teacher-controls {
        display: flex;
        gap: 8px;
      }
      .quantam-fullscreen-btn {
        width: 36px;
        height: 36px;
        border: none;
        border-radius: 8px;
        background: rgba(255,255,255,0.2);
        color: #fff;
        font-size: 18px;
        cursor: pointer;
        transition: all 0.2s;
      }
      .quantam-fullscreen-btn:hover {
        background: rgba(255,255,255,0.3);
        transform: scale(1.1);
      }
      .quantam-cloud-wrapper {
        flex: 1;
        min-height: 300px;
        position: relative;
        background: linear-gradient(180deg, #1a1a2e 0%, #16213e 100%);
        border-radius: 0 0 12px 12px;
        overflow: hidden;
      }
      .quantam-cloud {
        position: absolute;
        inset: 0;
        padding: 20px;
      }
      .quantam-teacher-stats {
        display: flex;
        gap: 12px;
        padding: 12px 16px;
        background: #f8fafc;
        border-radius: 0 0 12px 12px;
        font-size: 0.95rem;
        color: #475569;
      }
      .quantam-teacher-stats strong {
        color: #3b82f6;
      }
      .quantam-empty {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        color: #9ca3af;
        font-weight: 600;
        font-size: 1.1rem;
      }
      
      /* Fullscreen mode */
      .quantam-fullscreen {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        z-index: 9999 !important;
        border-radius: 0 !important;
        background: #1a1a2e;
      }
      .quantam-fullscreen .quantam-teacher-header {
        border-radius: 0;
      }
      .quantam-fullscreen .quantam-cloud-wrapper {
        border-radius: 0;
      }
      .quantam-fullscreen .quantam-teacher-stats {
        border-radius: 0;
      }
      .quantam-fullscreen .quantam-cloud {
        padding: 40px;
      }
      
      /* Student view styles */
      .quantam-slide.student-view {
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding: 20px;
      }
      .quantam-header {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .quantam-icon {
        font-size: 2rem;
      }
      .quantam-title {
        margin: 0;
        font-size: 1.5rem;
        color: #1e293b;
      }
      .quantam-input-container {
        display: flex;
        gap: 12px;
        max-width: 500px;
      }
      .quantam-input {
        flex: 1;
        padding: 12px 16px;
        font-size: 1rem;
        border: 2px solid #e2e8f0;
        border-radius: 12px;
        outline: none;
        transition: border-color 0.2s;
      }
      .quantam-input:focus {
        border-color: #3b82f6;
      }
      .quantam-submit-btn {
        padding: 12px 24px;
        font-size: 1rem;
        font-weight: 600;
        color: #fff;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        border: none;
        border-radius: 12px;
        cursor: pointer;
        transition: transform 0.2s, box-shadow 0.2s;
      }
      .quantam-submit-btn:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
      }
    `;
    document.head.appendChild(style);
  }

  window.SlideRenderers?.register('quantam', QuanTamRenderer);
  window.SlideRenderers?.register('wordcloud', QuanTamRenderer);
  window.QuanTamRenderer = QuanTamRenderer;
})();


// ========== binhchonsao.js ==========
/**
 * Slide Renderer - BinhChonSao (BÃƒÂ¬nh ch?n sao / Star Rating)
 * Structure: Title ? 2-column layout (Content | Star Rating)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const BinhChonSaoRenderer = {
    render(host, slide, opts) {
      const mode = opts?.mode || 'student';
      const q = slide || {};
      const maxStars = q.maxStars || q.max || 5;
      const slideNumber = opts?.slideNumber || 1;

      // S? d?ng utils.renderTitle
      const titleHtml = utils.renderTitle(q);

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      const starsHtml = Array.from({ length: maxStars }, (_, i) => 
        `<span class="star" data-star="${i + 1}">?</span>`
      ).join('');

      if (mode === 'student') {
        const ratingArea = `
          <div class="star-rating-container">
            <div class="star-rating" id="starRating${slideNumber}" data-value="0">${starsHtml}</div>
            <div class="star-label" id="starLabel${slideNumber}">Ch?n s? sao</div>
          </div>`;

        if (hasContent) {
          host.innerHTML = `
            <div class="slide-content binhchonsao-slide student-view">
              ${titleHtml}
              <div class="question-layout-2col">
                <div class="question-content-col">
                  ${contentHtml}
                </div>
                <div class="question-options-col">
                  <div class="options-scroll">
                    ${ratingArea}
                  </div>
                  <div class="question-footer">
                    <span class="feedback" id="fb${slideNumber}"></span>
                    <button class="submit-btn" onclick="StudentApp.submitStarVote(${slideNumber})">?? G?i dÃƒÂ¡nh giÃƒÂ¡</button>
                  </div>
                </div>
              </div>
            </div>
          `;
        } else {
          host.innerHTML = `
            <div class="slide-content binhchonsao-slide student-view">
              ${titleHtml}
              <div class="question-options-col" style="flex:1;">
                <div class="options-scroll">
                  ${ratingArea}
                </div>
                <div class="question-footer">
                  <span class="feedback" id="fb${slideNumber}"></span>
                  <button class="submit-btn" onclick="StudentApp.submitStarVote(${slideNumber})">?? G?i dÃƒÂ¡nh giÃƒÂ¡</button>
                </div>
              </div>
            </div>
          `;
        }
        try { utils.mountQuestionCanvasScale(host); } catch (_) {}
        this.bindStarEvents(host, slideNumber);
      } else {
        // Teacher mode
        const summaryPanel = `
          <div class="star-summary-panel" id="starVoteSummary${slideNumber}" style="flex:1;min-height:0;border-radius:8px;border:1px solid rgba(226,232,240,0.12);background:rgba(15,23,42,0.55);padding:12px;overflow:auto;">
            <div style="text-align:center;color:#94a3b8;padding:16px;">Ch? h?c sinh dÃƒÂ¡nh giÃƒÂ¡...</div>
          </div>`;

        if (hasContent) {
          host.innerHTML = `
            <div class="slide-content binhchonsao-slide teacher-view">
              ${titleHtml}
              <div class="question-layout-2col">
                <div class="question-content-col">
                  ${contentHtml}
                </div>
                <div class="question-options-col">
                  <div class="options-scroll">
                    ${summaryPanel}
                  </div>
                  <div class="question-footer">
                    <span style="font-size:12px;color:#94a3b8;">T?i da: ${maxStars} sao Ã¢â‚¬Â¢ Realtime</span>
                  </div>
                </div>
              </div>
            </div>
          `;
        } else {
          host.innerHTML = `
            <div class="slide-content binhchonsao-slide teacher-view">
              ${titleHtml}
              <div class="question-options-col" style="flex:1;">
                <div class="options-scroll">
                  ${summaryPanel}
                </div>
                <div class="question-footer">
                  <span style="font-size:12px;color:#94a3b8;">T?i da: ${maxStars} sao Ã¢â‚¬Â¢ Realtime</span>
                </div>
              </div>
            </div>
          `;
        }
        try { utils.mountQuestionCanvasScale(host); } catch (_) {}
      }

      return true;
    },

    bindStarEvents(host, slideNumber) {
      const container = host.querySelector(`#starRating${slideNumber}`);
      const label = host.querySelector(`#starLabel${slideNumber}`);
      if (!container) return;

      const stars = container.querySelectorAll('.star');
      const labels = ['R?t t?', 'T?', 'BÃƒÂ¬nh thu?ng', 'T?t', 'Tuy?t v?i'];

      stars.forEach((star, idx) => {
        // Hover
        star.addEventListener('mouseenter', () => {
          this.highlightStars(stars, idx + 1);
          if (label) label.textContent = labels[idx] || `${idx + 1} sao`;
        });

        // Click
        star.addEventListener('click', () => {
          container.dataset.value = idx + 1;
          this.highlightStars(stars, idx + 1, true);
          if (label) label.textContent = labels[idx] || `${idx + 1} sao`;
        });
      });

      // Mouse leave - restore selected
      container.addEventListener('mouseleave', () => {
        const selected = parseInt(container.dataset.value) || 0;
        this.highlightStars(stars, selected, true);
        if (label) {
          label.textContent = selected > 0 ? (labels[selected - 1] || `${selected} sao`) : 'Ch?n s? sao';
        }
      });
    },

    highlightStars(stars, count, permanent = false) {
      stars.forEach((star, idx) => {
        if (idx < count) {
          star.textContent = '?';
          star.classList.add('active');
          if (permanent) star.classList.add('selected');
        } else {
          star.textContent = '?';
          star.classList.remove('active');
          if (permanent) star.classList.remove('selected');
        }
      });
    },

    // L?y giÃƒÂ¡ tr? dÃƒÂ£ ch?n
    getValue(slideNumber) {
      const container = document.querySelector(`#starRating${slideNumber}`);
      return parseInt(container?.dataset.value) || 0;
    },

    // C?p nh?t summary cho teacher
    updateSummary(slideNumber, votes) {
      const summary = document.querySelector(`#starSummary${slideNumber}`);
      if (!summary || !Array.isArray(votes)) return;

      const total = votes.length;
      const sum = votes.reduce((a, b) => a + b, 0);
      const avg = total > 0 ? (sum / total).toFixed(1) : 0;

      // Count by star
      const counts = [0, 0, 0, 0, 0];
      votes.forEach(v => {
        if (v >= 1 && v <= 5) counts[v - 1]++;
      });

      // Update average
      const avgValue = summary.querySelector('.avg-value');
      const avgStars = summary.querySelector('.avg-stars');
      if (avgValue) avgValue.textContent = avg;
      if (avgStars) {
        const fullStars = Math.floor(avg);
        avgStars.textContent = '?'.repeat(fullStars) + '?'.repeat(5 - fullStars);
      }

      // Update bars
      const bars = summary.querySelectorAll('.rating-bar');
      bars.forEach((bar, idx) => {
        const starCount = 5 - idx;
        const count = counts[starCount - 1];
        const percent = total > 0 ? (count / total * 100) : 0;

        const fill = bar.querySelector('.bar-fill');
        const countEl = bar.querySelector('.bar-count');
        if (fill) fill.style.width = `${percent}%`;
        if (countEl) countEl.textContent = count;
      });

      // Update total
      const totalEl = summary.querySelector('.total-votes strong');
      if (totalEl) totalEl.textContent = total;
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('binhchonsao', BinhChonSaoRenderer);
  window.SlideRenderers?.register('starvote', BinhChonSaoRenderer); // Alias
  window.BinhChonSaoRenderer = BinhChonSaoRenderer;
})();


// ========== info.js ==========
/**
 * Slide Renderer - Info (Slide thÃƒÂ´ng tin / SlideInfor)
 * X? lÃƒÂ½ slide type: info, masterinfor, content
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const InfoRenderer = {
    render(host, slide, opts) {
      const q = slide || {};
      const mode = opts?.mode || 'student';
      const slideNumber = opts?.slideNumber || 1;

      // N?u cÃƒÂ³ design object, th? dÃƒÂ¹ng SlideInfor modules
      if (q.design) {
        const rendered = this.renderDesign(host, q.design, opts);
        if (rendered) return true;
      }

      // Fallback: render t? cÃƒÂ¡c thu?c tÃƒÂ­nh co b?n
      return this.renderBasic(host, q, opts);
    },

    /**
     * Render t? design object (SlideInfor format)
     */
    renderDesign(host, design, opts) {
      let designObj = design;
      
      // Parse n?u lÃƒÂ  string
      if (typeof design === 'string') {
        try { designObj = JSON.parse(design); } catch (_) { return false; }
      }
      
      if (!designObj || typeof designObj !== 'object') return false;

      // Th? dÃƒÂ¹ng SlideInforPresent (yÃƒÂªu c?u SlideInfor s?n sÃƒÂ ng)
      if (window.SlideInforPresent && typeof window.SlideInforPresent.renderIntoHost === 'function' &&
          window.SlideInfor && typeof window.SlideInfor.renderInto === 'function') {
        try {
          window.SlideInforPresent.renderIntoHost(host, designObj, opts);
          // Ki?m tra cÃƒÂ³ render thÃƒÂ nh cÃƒÂ´ng khÃƒÂ´ng (cÃƒÂ³ sli-stage)
          if (host.querySelector('.sli-stage')) return true;
        } catch (e) {
          console.warn('[InfoRenderer] SlideInforPresent failed:', e);
        }
      }

      // Th? dÃƒÂ¹ng SlideInfor tr?c ti?p
      if (window.SlideInfor && typeof window.SlideInfor.renderInto === 'function') {
        try {
          window.SlideInfor.renderInto(host, designObj, opts);
          // Ki?m tra cÃƒÂ³ render thÃƒÂ nh cÃƒÂ´ng khÃƒÂ´ng
          if (host.querySelector('.sli-stage')) return true;
        } catch (e) {
          console.warn('[InfoRenderer] SlideInfor failed:', e);
        }
      }

      // Fallback: render cÃƒÂ¡c elements t? design
      return this.renderDesignElements(host, designObj, opts);
    },

    /**
     * Render elements t? design object
     */
    renderDesignElements(host, design, opts) {
      // SlideInfor design cÃƒÂ³ pages, l?y elements t? page active
      let elements = [];
      let bg = design.background || design.bg || '#ffffff';
      
      if (Array.isArray(design.pages) && design.pages.length > 0) {
        const pageIndex = Number(design.activePage) || 0;
        const page = design.pages[pageIndex] || design.pages[0];
        elements = Array.isArray(page.elements) ? page.elements : [];
        bg = page.background || page.bg || design.background || design.bg || '#ffffff';
      } else {
        elements = design.elements || design.items || [];
      }
      
      const slideNumber = opts?.slideNumber || 1;

      let html = `<div class="slide-content info-slide" style="background:${utils.escapeHtml(bg)}; min-height:400px; position:relative;">`;

      elements.forEach((el, idx) => {
        const type = String(el.type || '').toLowerCase();
        const style = this.buildElementStyle(el);

        switch (type) {
          case 'text':
          case 'title':
          case 'heading':
            html += `<div class="info-element text-element" style="${style}">${el.content || el.text || ''}</div>`;
            break;

          case 'image':
          case 'img':
            const src = utils.convertLocalPath(el.src || el.url || '');
            html += `<img class="info-element image-element" src="${utils.escapeHtml(src)}" style="${style}" alt="">`;
            break;

          case 'video':
            const videoSrc = utils.convertLocalPath(el.src || el.url || '');
            html += `<video class="info-element video-element" src="${utils.escapeHtml(videoSrc)}" style="${style}" controls></video>`;
            break;

          case 'audio':
            const audioSrc = utils.convertLocalPath(el.src || el.url || '');
            html += `<audio class="info-element audio-element" src="${utils.escapeHtml(audioSrc)}" style="${style}" controls></audio>`;
            break;

          case 'shape':
          case 'box':
            html += `<div class="info-element shape-element" style="${style}">${el.content || ''}</div>`;
            break;

          case 'button':
          case 'btn':
            html += `<button class="info-element button-element" style="${style}" onclick="${utils.escapeHtml(el.onclick || '')}">${el.text || el.label || 'Button'}</button>`;
            break;

          case 'iframe':
          case 'embed':
            html += `<iframe class="info-element iframe-element" src="${utils.escapeHtml(el.src || el.url || '')}" style="${style}" frameborder="0"></iframe>`;
            break;

          case 'html':
          case 'raw':
            html += `<div class="info-element html-element" style="${style}">${el.content || el.html || ''}</div>`;
            break;

          default:
            // Unknown element type
            if (el.content || el.text) {
              html += `<div class="info-element" style="${style}">${el.content || el.text}</div>`;
            }
        }
      });

      html += '</div>';
      host.innerHTML = html;
      return true;
    },

    /**
     * Build CSS style string from element properties
     */
    buildElementStyle(el) {
      const styles = [];

      if (el.x != null) styles.push(`left:${el.x}px`);
      if (el.y != null) styles.push(`top:${el.y}px`);
      if (el.width) styles.push(`width:${typeof el.width === 'number' ? el.width + 'px' : el.width}`);
      if (el.height) styles.push(`height:${typeof el.height === 'number' ? el.height + 'px' : el.height}`);
      if (el.fontSize) styles.push(`font-size:${el.fontSize}px`);
      if (el.fontWeight) styles.push(`font-weight:${el.fontWeight}`);
      if (el.color) styles.push(`color:${el.color}`);
      if (el.background || el.bg) styles.push(`background:${el.background || el.bg}`);
      if (el.borderRadius) styles.push(`border-radius:${el.borderRadius}px`);
      if (el.padding) styles.push(`padding:${el.padding}`);
      if (el.margin) styles.push(`margin:${el.margin}`);
      if (el.textAlign) styles.push(`text-align:${el.textAlign}`);
      if (el.opacity != null) styles.push(`opacity:${el.opacity}`);
      if (el.zIndex != null) styles.push(`z-index:${el.zIndex}`);
      if (el.transform) styles.push(`transform:${el.transform}`);

      // Position absolute for x/y positioning
      if (el.x != null || el.y != null) {
        styles.push('position:absolute');
      }

      // Custom styles
      if (el.style) {
        if (typeof el.style === 'string') {
          styles.push(el.style);
        } else if (typeof el.style === 'object') {
          Object.entries(el.style).forEach(([k, v]) => {
            styles.push(`${k.replace(/([A-Z])/g, '-$1').toLowerCase()}:${v}`);
          });
        }
      }

      return styles.join(';');
    },

    /**
     * Render t? cÃƒÂ¡c thu?c tÃƒÂ­nh co b?n (khÃƒÂ´ng cÃƒÂ³ design)
     */
    renderBasic(host, q, opts) {
      const text = q.text || q.title || '';
      const content = q.content || q.body || q.html || '';
      const url = q.url || q.image || q.media || q.video || '';
      const slideNumber = opts?.slideNumber || 1;

      const mediaHtml = url ? `<div class="info-media">${utils.renderMedia(url, 800)}</div>` : '';

      host.innerHTML = `
        <div class="slide-content info-slide">
          ${text ? `<h2 class="info-title">${utils.renderRichText(text)}</h2>` : ''}
          ${mediaHtml}
          ${content ? `<div class="info-content">${content}</div>` : ''}
        </div>
      `;

      return true;
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('info', InfoRenderer);
  window.SlideRenderers?.register('masterinfor', InfoRenderer);
  window.SlideRenderers?.register('content', InfoRenderer);
  window.SlideRenderers?.register('infor', InfoRenderer); // Alias
  window.InfoRenderer = InfoRenderer;
})();


// ========== master.js ==========
/**
 * Slide Renderer - Master (Master Game Slide)
 * H? tr? tuong tÃƒÂ¡c cho c? h?c sinh vÃƒÂ  giÃƒÂ¡o viÃƒÂªn
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const MasterRenderer = {
    // Luu tr?ng thÃƒÂ¡i game
    gameState: {},
    
    render(host, slide, opts) {
      const q = slide || {};
      const mode = opts?.mode || 'student';
      const slideNumber = opts?.slideNumber || 1;
      const text = q.text || q.title || '';
      const content = q.content || '';
      const url = q.url || q.image || q.media || '';
      const childSlides = q.childSlides || q.children || [];

      const mediaHtml = url ? `<div class="master-media">${utils.renderMedia(url, 600)}</div>` : '';

      if (mode === 'student') {
        host.innerHTML = `
          <div class="slide-content master-slide student-view" data-slide="${slideNumber}">
            <div class="master-header">
              <span class="master-icon">??</span>
              <h2 class="master-title">${utils.renderRichText(text) || 'Master Game'}</h2>
            </div>
            ${content ? `<div class="master-desc">${utils.escapeHtml(content)}</div>` : ''}
            ${mediaHtml}
            <div class="master-status" id="masterStatus${slideNumber}">
              <div class="waiting-indicator">
                <div class="spinner"></div>
                <p>Ch? giÃƒÂ¡o viÃƒÂªn b?t d?u...</p>
              </div>
            </div>
            <div class="master-question-area" id="masterQuestionArea${slideNumber}" style="display:none;"></div>
            <div class="master-progress" id="masterProgress${slideNumber}"></div>
            <div class="master-results" id="masterResults${slideNumber}"></div>
          </div>
        `;
        
        // Bind socket events cho student
        this.bindStudentEvents(host, slideNumber);
      } else {
        // Teacher view - render child slides d? cÃƒÂ³ th? ch?n vÃƒÂ  phÃƒÂ¡t
        const childListHtml = childSlides.length > 0 ? childSlides.map((c, i) => {
          const childType = c.type || 'choice';
          const childText = utils.escapeHtml(c.text || c.title || `CÃƒÂ¢u ${i + 1}`).substring(0, 50);
          return `<div class="child-card" data-index="${i}" data-slide="${slideNumber}" style="padding:8px 12px;background:#f1f5f9;border-radius:8px;margin:4px 0;cursor:pointer;display:flex;align-items:center;gap:8px;">
            <span style="background:#3b82f6;color:#fff;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;">${i + 1}</span>
            <span style="flex:1;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${childText}</span>
            <span style="font-size:11px;color:#64748b;">${childType}</span>
          </div>`;
        }).join('') : '<div style="text-align:center;color:#94a3b8;padding:16px;">Chua cÃƒÂ³ cÃƒÂ¢u h?i con</div>';

        host.innerHTML = `
          <div class="slide-content master-slide teacher-view" data-slide="${slideNumber}">
            <div class="master-header">
              <span class="master-icon">??</span>
              <h2 class="master-title">${utils.renderRichText(text) || 'Master Game'}</h2>
            </div>
            ${content ? `<div class="master-desc">${utils.escapeHtml(content)}</div>` : ''}
            ${mediaHtml}
            <div class="master-controls" id="masterControls${slideNumber}" style="display:flex;gap:8px;margin:12px 0;flex-wrap:wrap;">
              <button class="btn-start-master" id="btnStartMaster${slideNumber}" style="background:#10b981;color:#fff;border:none;padding:10px 16px;border-radius:8px;font-weight:700;cursor:pointer;">?? B?t d?u Game</button>
              <button class="btn-next-question" id="btnNextQuestion${slideNumber}" style="background:#3b82f6;color:#fff;border:none;padding:10px 16px;border-radius:8px;font-weight:700;cursor:pointer;display:none;">?? CÃƒÂ¢u ti?p</button>
              <button class="btn-end-master" id="btnEndMaster${slideNumber}" style="background:#ef4444;color:#fff;border:none;padding:10px 16px;border-radius:8px;font-weight:700;cursor:pointer;display:none;">?? K?t thÃƒÂºc</button>
            </div>
            <div class="master-current-question" id="masterCurrentQuestion${slideNumber}" style="display:none;background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:12px;margin:12px 0;">
              <div class="current-question-content"></div>
            </div>
            <div class="master-children-list" style="max-height:200px;overflow-y:auto;margin:12px 0;">
              <h4 style="margin:0 0 8px;font-size:14px;color:#475569;">?? Danh sÃƒÂ¡ch cÃƒÂ¢u h?i (${childSlides.length})</h4>
              ${childListHtml}
            </div>
            <div class="master-leaderboard" id="masterLeaderboard${slideNumber}">
              <h4 style="margin:12px 0 8px;font-size:14px;color:#475569;">?? B?ng x?p h?ng</h4>
              <div class="leaderboard-list" style="background:#f8fafc;border-radius:8px;padding:12px;">
                <div class="empty-state" style="text-align:center;color:#94a3b8;">Chua cÃƒÂ³ di?m</div>
              </div>
            </div>
          </div>
        `;
        
        // Bind teacher controls
        this.bindTeacherEvents(host, slideNumber, childSlides);
      }

      return true;
    },
    
    /**
     * Bind events cho student d? nh?n vÃƒÂ  tr? l?i cÃƒÂ¢u h?i Master
     */
    bindStudentEvents(host, slideNumber) {
      const self = this;
      
      // L?ng nghe events t? StudentSocket
      document.addEventListener('student:master:start', function handler(e) {
        const data = e.detail;
        if (data.slideNumber != slideNumber && data.masterSlideNumber != slideNumber) return;
        self.showStudentQuestion(slideNumber, data);
      });
      
      document.addEventListener('student:master:next', function handler(e) {
        const data = e.detail;
        self.showStudentQuestion(slideNumber, data);
      });
      
      document.addEventListener('student:master:finished', function handler(e) {
        self.showStudentFinished(slideNumber, e.detail);
      });
      
      document.addEventListener('student:master:results', function handler(e) {
        self.showStudentResults(slideNumber, e.detail);
      });
      
      document.addEventListener('student:master:ended', function handler(e) {
        self.resetStudentView(slideNumber);
      });
    },
    
    /**
     * Hi?n th? cÃƒÂ¢u h?i cho student
     */
        _getChildSlideData(childSlideNumber) {
      const qd = window.questionsData;
      if (!Array.isArray(qd) || !childSlideNumber) return null;
      const idx = Number(childSlideNumber) - 1;
      if (idx < 0 || idx >= qd.length) return null;
      const obj = qd[idx];
      return (obj && typeof obj === 'object') ? obj : null;
    },

    showStudentQuestion(slideNumber, data) {
      const statusEl = document.querySelector(`#masterStatus${slideNumber}`);
      const questionArea = document.querySelector(`#masterQuestionArea${slideNumber}`);
      
      if (statusEl) statusEl.style.display = 'none';
      if (!questionArea) return;
      
      questionArea.style.display = 'block';

      // Lấy dữ liệu slide con từ questionsData
      const childSlideNum = data.nextSlideNumber || data.slideNumber;
      const slideData = this._getChildSlideData(childSlideNum);
      const q = slideData || data.question || data;
      const qType = String(q.type || 'choice').toLowerCase();
      const qText = q.text || q.question || q.title || 'Câu hỏi';
      const options = utils.normalizeOptions(q.options);
      const currentQ = data.currentQuestion || 1;
      const totalQ = data.totalQuestions || '?';

      // Render nội dung câu hỏi (hình, video, questionDesign...)
      let contentHtml = '';
      try { contentHtml = utils.renderQuestionContent(q, { mode: 'student', slideNumber: childSlideNum }) || ''; } catch (_) {}

      // Media từ url/image/media
      const mediaUrl = q.url || q.image || q.media || '';
      let mediaHtml = '';
      if (mediaUrl) {
        try { mediaHtml = `<div class="master-child-media" style="margin-bottom:12px;">${utils.renderMedia(mediaUrl, 500)}</div>`; } catch (_) {}
      }

      // Render options theo loại
      let optionsHtml = '';
      if (qType === 'choice' || qType === 'tracnghiem') {
        optionsHtml = options.map((opt, i) => {
          const letter = utils.getOptionLetter(i);
          const hasImage = utils.isImageOption ? utils.isImageOption(opt) : false;
          const optContent = hasImage && utils.renderOptionWithImage ? utils.renderOptionWithImage(opt, 48) : utils.escapeHtml(opt);
          return `<button class="master-option-btn" data-index="${i}" style="display:block;width:100%;padding:12px;margin:6px 0;background:#f1f5f9;border:2px solid #e2e8f0;border-radius:8px;text-align:left;cursor:pointer;font-size:14px;">
            <span style="font-weight:700;margin-right:8px;">${letter}.</span> <span>${optContent}</span>
          </button>`;
        }).join('');
      } else if (qType === 'multiple') {
        optionsHtml = options.map((opt, i) => {
          const letter = utils.getOptionLetter(i);
          const hasImage = utils.isImageOption ? utils.isImageOption(opt) : false;
          const optContent = hasImage && utils.renderOptionWithImage ? utils.renderOptionWithImage(opt, 48) : utils.escapeHtml(opt);
          return `<button class="master-option-btn master-multi-btn" data-index="${i}" data-selected="false" style="display:block;width:100%;padding:12px;margin:6px 0;background:#f1f5f9;border:2px solid #e2e8f0;border-radius:8px;text-align:left;cursor:pointer;font-size:14px;">
            <span style="font-weight:700;margin-right:8px;">☐ ${letter}.</span> <span>${optContent}</span>
          </button>`;
        }).join('');
        optionsHtml += `<button class="master-submit-btn" style="width:100%;padding:12px;background:#3b82f6;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;margin-top:8px;">Gửi đáp án</button>`;
      } else if (qType === 'boolean' || qType === 'truefalse') {
        optionsHtml = `
          <button class="master-option-btn" data-value="true" style="display:inline-block;width:45%;padding:16px;margin:8px 2%;background:#10b981;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:16px;font-weight:700;">✓ Đúng</button>
          <button class="master-option-btn" data-value="false" style="display:inline-block;width:45%;padding:16px;margin:8px 2%;background:#ef4444;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:16px;font-weight:700;">✗ Sai</button>
        `;
      } else if (qType === 'fill' || qType === 'nhaplieu') {
        optionsHtml = `
          <input type="text" class="master-fill-input" placeholder="Nhập đáp án..." style="width:100%;padding:12px;border:2px solid #e2e8f0;border-radius:8px;font-size:16px;margin:8px 0;">
          <button class="master-submit-btn" style="width:100%;padding:12px;background:#3b82f6;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;margin-top:8px;">Gửi đáp án</button>
        `;
      } else if (qType === 'sort' || qType === 'sapxepcau') {
        optionsHtml = options.map((opt, i) => {
          return `<div class="master-sort-item" data-index="${i}" draggable="true" style="padding:12px;margin:6px 0;background:#f1f5f9;border:2px solid #e2e8f0;border-radius:8px;cursor:grab;font-size:14px;display:flex;align-items:center;gap:8px;">
            <span style="color:#94a3b8;">☰</span> <span>${utils.escapeHtml(opt)}</span>
          </div>`;
        }).join('');
        optionsHtml += `<button class="master-submit-btn" style="width:100%;padding:12px;background:#3b82f6;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;margin-top:8px;">Gửi đáp án</button>`;
      }

      // Kiểm tra nếu là slide info có design -> render bằng SlideInfor
      const isDesignSlide = (qType === 'info' || qType === 'masterinfor') && q.design;

      questionArea.innerHTML = `
        <div class="master-question-box" style="background:#fff;border-radius:12px;padding:16px;box-shadow:0 4px 12px rgba(0,0,0,0.1);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <span style="font-size:12px;color:#64748b;">Câu ${currentQ}/${totalQ}</span>
            <span class="master-timer" id="masterTimer${slideNumber}" style="font-size:14px;font-weight:700;color:#f59e0b;"></span>
          </div>
          <div style="font-size:16px;font-weight:600;margin-bottom:12px;line-height:1.5;">${utils.renderRichText(qText)}</div>
          ${mediaHtml}
          ${contentHtml ? `<div class="master-child-content" style="margin-bottom:12px;">${contentHtml}</div>` : ''}
          ${isDesignSlide ? `<div class="master-child-design" id="masterDesignHost${slideNumber}" style="margin-bottom:12px;min-height:200px;"></div>` : ''}
          <div class="master-options">${optionsHtml}</div>
          <div class="master-feedback" id="masterFeedback${slideNumber}" style="margin-top:12px;"></div>
        </div>
      `;

      // Render SlideInfor design nếu có
      if (isDesignSlide) {
        const designHost = questionArea.querySelector(`#masterDesignHost${slideNumber}`);
        if (designHost) {
          const renderDesign = () => {
            if (window.SlideInforPresent?.renderIntoHost) {
              try { window.SlideInforPresent.renderIntoHost(designHost, q.design, { mode: 'student', slideNumber: childSlideNum }); return true; } catch (_) {}
            }
            if (window.SlideInfor?.renderInto) {
              try { window.SlideInfor.renderInto(designHost, q.design, { mode: 'student', slideNumber: childSlideNum }); return true; } catch (_) {}
            }
            return false;
          };
          if (!renderDesign()) { setTimeout(renderDesign, 300); }
        }
      }

      // Math formulas
      if (window.MathFormulaModule) {
        try { MathFormulaModule.renderAll(questionArea); } catch (_) {}
      }

      // Lưu childSlideNumber để submit đúng
      this.gameState[slideNumber] = this.gameState[slideNumber] || {};
      this.gameState[slideNumber].childSlideNumber = childSlideNum;
      this.gameState[slideNumber].startTime = Date.now();
      
      // Bind click events
      this.bindQuestionEvents(questionArea, slideNumber, data);
    },
    
    bindQuestionEvents(container, slideNumber, data) {
      const self = this;
      const childSlideNum = data.nextSlideNumber || data.slideNumber;
      const slideData = this._getChildSlideData(childSlideNum);
      const qType = String((slideData || data)?.type || 'choice').toLowerCase();
      
      if (qType === 'multiple') {
        // Multiple: toggle chọn nhiều đáp án
        container.querySelectorAll('.master-multi-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const sel = btn.dataset.selected === 'true';
            btn.dataset.selected = sel ? 'false' : 'true';
            btn.style.borderColor = sel ? '#e2e8f0' : '#3b82f6';
            btn.style.background = sel ? '#f1f5f9' : '#dbeafe';
            const letterSpan = btn.querySelector('span');
            if (letterSpan) {
              const letter = utils.getOptionLetter(parseInt(btn.dataset.index));
              letterSpan.textContent = (sel ? '☐' : '☑') + ' ' + letter + '.';
            }
          });
        });
        const submitBtn = container.querySelector('.master-submit-btn');
        if (submitBtn) {
          submitBtn.addEventListener('click', () => {
            const selected = [];
            container.querySelectorAll('.master-multi-btn[data-selected="true"]').forEach(b => {
              selected.push(parseInt(b.dataset.index));
            });
            if (selected.length > 0) {
              self.submitMasterAnswer(slideNumber, selected, data);
              container.querySelectorAll('.master-multi-btn').forEach(b => { b.style.pointerEvents = 'none'; b.style.opacity = '0.7'; });
              submitBtn.style.display = 'none';
            }
          });
        }
      } else if (qType === 'sort' || qType === 'sapxepcau') {
        // Sort: drag-drop đơn giản
        const items = container.querySelectorAll('.master-sort-item');
        let dragItem = null;
        items.forEach(item => {
          item.addEventListener('dragstart', () => { dragItem = item; item.style.opacity = '0.5'; });
          item.addEventListener('dragend', () => { item.style.opacity = '1'; dragItem = null; });
          item.addEventListener('dragover', (e) => { e.preventDefault(); });
          item.addEventListener('drop', (e) => {
            e.preventDefault();
            if (dragItem && dragItem !== item) {
              const parent = item.parentNode;
              const allItems = [...parent.querySelectorAll('.master-sort-item')];
              const dragIdx = allItems.indexOf(dragItem);
              const dropIdx = allItems.indexOf(item);
              if (dragIdx < dropIdx) { parent.insertBefore(dragItem, item.nextSibling); }
              else { parent.insertBefore(dragItem, item); }
            }
          });
        });
        const submitBtn = container.querySelector('.master-submit-btn');
        if (submitBtn) {
          submitBtn.addEventListener('click', () => {
            const sortedItems = container.querySelectorAll('.master-sort-item');
            const order = [...sortedItems].map(el => parseInt(el.dataset.index));
            self.submitMasterAnswer(slideNumber, order, data);
            sortedItems.forEach(el => { el.style.pointerEvents = 'none'; el.style.opacity = '0.7'; el.draggable = false; });
            submitBtn.style.display = 'none';
          });
        }
      } else {
        // Choice / Boolean: chọn 1
        container.querySelectorAll('.master-option-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            container.querySelectorAll('.master-option-btn').forEach(b => {
              b.style.borderColor = '#e2e8f0';
              b.style.background = '#f1f5f9';
              b.style.color = '#0f172a';
            });
            btn.style.borderColor = '#3b82f6';
            btn.style.background = '#dbeafe';
            
            const answer = btn.dataset.index !== undefined ? parseInt(btn.dataset.index) : btn.dataset.value;
            self.submitMasterAnswer(slideNumber, answer, data);
          });
        });
      }
      
      // Submit cho câu hỏi điền (fill)
      const fillSubmit = container.querySelector('.master-submit-btn:not([style*="display"])');
      if ((qType === 'fill' || qType === 'nhaplieu') && fillSubmit) {
        // Đã có submit btn riêng cho fill
      }
      const fillInput = container.querySelector('.master-fill-input');
      const fillBtn = container.querySelector('.master-submit-btn');
      if (fillInput && fillBtn && (qType === 'fill' || qType === 'nhaplieu')) {
        fillBtn.addEventListener('click', () => {
          const answer = fillInput.value?.trim();
          if (answer) {
            self.submitMasterAnswer(slideNumber, answer, data);
            fillInput.disabled = true;
            fillBtn.style.display = 'none';
          }
        });
      }
    },
    /**
     * G?i cÃƒÂ¢u tr? l?i Master
     */
    submitMasterAnswer(slideNumber, answer, data) {
      const feedback = document.querySelector(`#masterFeedback${slideNumber}`);
      
      if (window.StudentSocket?.submitMasterAnswer) {
        window.StudentSocket.submitMasterAnswer({
          slideNumber: data.childSlideNumber || slideNumber,
          answer,
          responseTime: Date.now() - (this.gameState[slideNumber]?.startTime || Date.now()),
          studentName: window.StudentState?.studentName
        });
      }
      
      if (feedback) {
        feedback.innerHTML = '<div style="text-align:center;color:#10b981;font-weight:600;">? ÃƒÂÃƒÂ£ g?i dÃƒÂ¡p ÃƒÂ¡n</div>';
      }
      
      // Disable cÃƒÂ¡c nÃƒÂºt sau khi g?i
      document.querySelectorAll(`#masterQuestionArea${slideNumber} .master-option-btn`).forEach(btn => {
        btn.style.pointerEvents = 'none';
        btn.style.opacity = '0.7';
      });
    },
    
    /**
     * Hi?n th? k?t qu? hoÃƒÂ n thÃƒÂ nh
     */
    showStudentFinished(slideNumber, data) {
      const questionArea = document.querySelector(`#masterQuestionArea${slideNumber}`);
      if (!questionArea) return;
      
      questionArea.innerHTML = `
        <div style="text-align:center;padding:24px;">
          <div style="font-size:48px;margin-bottom:12px;">??</div>
          <div style="font-size:18px;font-weight:700;color:#10b981;">HoÃƒÂ n thÃƒÂ nh!</div>
          <div style="font-size:24px;font-weight:900;margin:12px 0;">${data.score || 0} di?m</div>
          <div style="color:#64748b;">ÃƒÂÃƒÂºng ${data.correct || 0}/${data.total || 0} cÃƒÂ¢u</div>
        </div>
      `;
    },
    
    /**
     * Hi?n th? b?ng x?p h?ng cho student
     */
    showStudentResults(slideNumber, data) {
      const resultsEl = document.querySelector(`#masterResults${slideNumber}`);
      if (!resultsEl || !Array.isArray(data.players)) return;
      
      const sorted = [...data.players].sort((a, b) => (b.score || 0) - (a.score || 0));
      
      resultsEl.innerHTML = `
        <div style="background:#f8fafc;border-radius:8px;padding:12px;margin-top:12px;">
          <h4 style="margin:0 0 8px;font-size:14px;">?? B?ng x?p h?ng</h4>
          ${sorted.slice(0, 10).map((p, i) => `
            <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #e2e8f0;">
              <span style="width:24px;text-align:center;font-weight:700;">${i === 0 ? '??' : i === 1 ? '??' : i === 2 ? '??' : (i + 1)}</span>
              <span style="flex:1;">${utils.escapeHtml(p.name || 'H?c sinh')}</span>
              <span style="font-weight:700;color:#3b82f6;">${p.score || 0}</span>
            </div>
          `).join('')}
        </div>
      `;
    },
    
    /**
     * Reset v? tr?ng thÃƒÂ¡i ch?
     */
    resetStudentView(slideNumber) {
      const statusEl = document.querySelector(`#masterStatus${slideNumber}`);
      const questionArea = document.querySelector(`#masterQuestionArea${slideNumber}`);
      
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.innerHTML = `
          <div class="waiting-indicator">
            <div class="spinner"></div>
            <p>Ch? giÃƒÂ¡o viÃƒÂªn b?t d?u...</p>
          </div>
        `;
      }
      if (questionArea) {
        questionArea.style.display = 'none';
        questionArea.innerHTML = '';
      }
    },
    
    /**
     * Bind events cho teacher controls
     */
    bindTeacherEvents(host, slideNumber, childSlides) {
      const self = this;
      const startBtn = host.querySelector(`#btnStartMaster${slideNumber}`);
      const nextBtn = host.querySelector(`#btnNextQuestion${slideNumber}`);
      const endBtn = host.querySelector(`#btnEndMaster${slideNumber}`);
      
      // State cho game
      this.gameState[slideNumber] = {
        currentIndex: 0,
        started: false,
        childSlides
      };
      
      if (startBtn) {
        startBtn.addEventListener('click', () => {
          // G?i startMaster global function n?u cÃƒÂ³
          if (typeof window.startMaster === 'function') {
            window.startMaster({ slideNumber });
          } else if (typeof window.startSlideMasterGame === 'function') {
            window.startSlideMasterGame();
          }
          
          self.gameState[slideNumber].started = true;
          self.gameState[slideNumber].currentIndex = 0;
          
          startBtn.style.display = 'none';
          nextBtn.style.display = 'inline-block';
          endBtn.style.display = 'inline-block';
          
          // Hi?n th? cÃƒÂ¢u h?i d?u tiÃƒÂªn
          self.showTeacherCurrentQuestion(slideNumber, 0);
        });
      }
      
      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          const state = self.gameState[slideNumber];
          if (state.currentIndex < childSlides.length - 1) {
            state.currentIndex++;
            self.showTeacherCurrentQuestion(slideNumber, state.currentIndex);
            
            // Emit next question event
            if (window.socket) {
              window.socket.emit('masterNextQuestion', {
                slideNumber,
                childIndex: state.currentIndex,
                question: childSlides[state.currentIndex]
              });
            }
          }
        });
      }
      
      if (endBtn) {
        endBtn.addEventListener('click', () => {
          self.gameState[slideNumber].started = false;
          
          startBtn.style.display = 'inline-block';
          nextBtn.style.display = 'none';
          endBtn.style.display = 'none';
          
          const currentQ = host.querySelector(`#masterCurrentQuestion${slideNumber}`);
          if (currentQ) currentQ.style.display = 'none';
          
          // Emit end event
          if (window.socket) {
            window.socket.emit('masterEnded', { slideNumber });
          }
        });
      }
      
      // Click on child cards
      host.querySelectorAll('.child-card').forEach(card => {
        card.addEventListener('click', () => {
          const index = parseInt(card.dataset.index);
          if (self.gameState[slideNumber].started) {
            self.gameState[slideNumber].currentIndex = index;
            self.showTeacherCurrentQuestion(slideNumber, index);
          }
        });
      });
    },
    
    /**
     * Hi?n th? cÃƒÂ¢u h?i hi?n t?i cho teacher
     */
    showTeacherCurrentQuestion(slideNumber, index) {
      const state = this.gameState[slideNumber];
      if (!state || !state.childSlides) return;
      
      const q = state.childSlides[index];
      if (!q) return;
      
      const container = document.querySelector(`#masterCurrentQuestion${slideNumber}`);
      if (!container) return;
      
      container.style.display = 'block';
      const contentEl = container.querySelector('.current-question-content');
      if (contentEl) {
        contentEl.innerHTML = `
          <div style="font-size:12px;color:#0369a1;margin-bottom:8px;">CÃƒÂ¢u ${index + 1}/${state.childSlides.length} Ã¢â‚¬Â¢ ${q.type || 'choice'}</div>
          <div style="font-size:15px;font-weight:600;">${utils.renderRichText(q.text || q.title || 'CÃƒÂ¢u h?i')}</div>
          ${q.options ? `<div style="margin-top:8px;font-size:13px;color:#475569;">${utils.normalizeOptions(q.options).map((o, i) => `${utils.getOptionLetter(i)}. ${utils.escapeHtml(o)}`).join(' | ')}</div>` : ''}
        `;
      }
      
      // Highlight card dang active
      document.querySelectorAll(`[data-slide="${slideNumber}"].child-card`).forEach((card, i) => {
        card.style.background = i === index ? '#dbeafe' : '#f1f5f9';
        card.style.borderLeft = i === index ? '3px solid #3b82f6' : 'none';
      });
    },

    // C?p nh?t tr?ng thÃƒÂ¡i cho student
    updateStudentStatus(slideNumber, status) {
      const statusEl = document.querySelector(`#masterStatus${slideNumber}`);
      if (!statusEl) return;

      switch (status.state) {
        case 'waiting':
          statusEl.innerHTML = `
            <div class="waiting-indicator">
              <div class="spinner"></div>
              <p>Ch? giÃƒÂ¡o viÃƒÂªn b?t d?u...</p>
            </div>
          `;
          break;

        case 'playing':
          statusEl.innerHTML = `
            <div class="playing-indicator">
              <p>?? ÃƒÂang choi - CÃƒÂ¢u ${status.current || 1}/${status.total || '?'}</p>
            </div>
          `;
          break;

        case 'finished':
          statusEl.innerHTML = `
            <div class="finished-indicator">
              <span class="trophy">??</span>
              <p>HoÃƒÂ n thÃƒÂ nh!</p>
              <p class="score">ÃƒÂi?m: ${status.score || 0}</p>
            </div>
          `;
          break;
      }
    },

    // C?p nh?t progress
    updateProgress(slideNumber, current, total) {
      const progressEl = document.querySelector(`#masterProgress${slideNumber}`);
      if (!progressEl) return;

      const percent = total > 0 ? (current / total * 100) : 0;
      progressEl.innerHTML = `
        <div class="progress-bar">
          <div class="progress-fill" style="width:${percent}%"></div>
        </div>
        <div class="progress-text">${current}/${total}</div>
      `;
    },

    // C?p nh?t leaderboard cho teacher
    updateLeaderboard(slideNumber, players) {
      const leaderboardEl = document.querySelector(`#masterLeaderboard${slideNumber} .leaderboard-list`);
      if (!leaderboardEl || !Array.isArray(players)) return;

      if (players.length === 0) {
        leaderboardEl.innerHTML = '<div class="empty-state"><p>Chua cÃƒÂ³ di?m</p></div>';
        return;
      }

      // Sort by score descending
      const sorted = [...players].sort((a, b) => (b.score || 0) - (a.score || 0));

      leaderboardEl.innerHTML = sorted.map((p, i) => `
        <div class="leaderboard-item ${i < 3 ? 'top-' + (i + 1) : ''}">
          <span class="rank">${i === 0 ? '??' : i === 1 ? '??' : i === 2 ? '??' : (i + 1)}</span>
          <span class="name">${utils.escapeHtml(p.name || 'H?c sinh')}</span>
          <span class="score">${p.score || 0} di?m</span>
        </div>
      `).join('');
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('master', MasterRenderer);
  window.SlideRenderers?.register('game', MasterRenderer); // Alias
  window.MasterRenderer = MasterRenderer;
})();


// ========== mastermedia.js ==========
/**
 * Slide Renderer - MasterMedia (Video/Audio v?i cÃƒÂ¢u h?i theo timeline)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const MasterMediaRenderer = {
    render(host, slide, opts) {
      const q = slide || {};
      const mode = opts?.mode || 'student';
      const slideNumber = opts?.slideNumber || 1;
      const text = q.text || q.title || '';
      const content = q.content || '';
      const url = q.url || q.video || q.audio || '';
      const cues = q.cues || q.questions || []; // CÃƒÂ¡c cÃƒÂ¢u h?i theo timeline

      // XÃƒÂ¡c d?nh lo?i media
      const mediaType = this.detectMediaType(url);

      if (mode === 'student') {
        host.innerHTML = `
          <div class="slide-content mastermedia-slide student-view">
            ${text ? `<h2 class="mastermedia-title">${utils.renderRichText(text)}</h2>` : ''}
            ${content ? `<div class="mastermedia-desc">${utils.escapeHtml(content)}</div>` : ''}
            <div class="mastermedia-player" id="mmPlayer${slideNumber}">
              ${this.renderMedia(url, mediaType, slideNumber)}
            </div>
            <div class="mastermedia-cue-overlay" id="mmCueOverlay${slideNumber}" style="display:none;">
              <!-- CÃƒÂ¢u h?i s? hi?n ? dÃƒÂ¢y -->
            </div>
            <div class="mastermedia-progress" id="mmProgress${slideNumber}">
              <div class="cue-markers">
                ${cues.map((c, i) => `<span class="cue-marker" data-time="${c.time || 0}" style="left:${(c.time || 0) / (q.duration || 100) * 100}%"></span>`).join('')}
              </div>
            </div>
          </div>
        `;
      } else {
        // Teacher view
        host.innerHTML = `
          <div class="slide-content mastermedia-slide teacher-view">
            ${text ? `<h2 class="mastermedia-title">${utils.renderRichText(text)}</h2>` : ''}
            ${content ? `<div class="mastermedia-desc">${utils.escapeHtml(content)}</div>` : ''}
            <div class="mastermedia-player" id="mmPlayer${slideNumber}">
              ${this.renderMedia(url, mediaType, slideNumber)}
            </div>
            <div class="mastermedia-timeline" id="mmTimeline${slideNumber}">
              <h4>?? CÃƒÂ¢u h?i theo timeline (${cues.length})</h4>
              <div class="cue-list">
                ${cues.length > 0 ? cues.map((c, i) => `
                  <div class="cue-item" data-index="${i}">
                    <span class="cue-time">${this.formatTime(c.time || 0)}</span>
                    <span class="cue-text">${utils.escapeHtml(c.text || c.question || `CÃƒÂ¢u ${i + 1}`)}</span>
                  </div>
                `).join('') : '<div class="empty-state"><p>Chua cÃƒÂ³ cÃƒÂ¢u h?i</p></div>'}
              </div>
            </div>
            <div class="mastermedia-controls">
              <button onclick="MasterMediaRenderer.syncToStudents(${slideNumber})">?? ÃƒÂ?ng b? cho h?c sinh</button>
            </div>
          </div>
        `;
      }

      // Bind events
      if (mode === 'student') {
        this.bindMediaEvents(host, slideNumber, cues);
      }

      return true;
    },

    detectMediaType(url) {
      if (!url) return 'unknown';
      const lower = String(url).toLowerCase();
      
      if (/youtube\.com|youtu\.be/.test(lower)) return 'youtube';
      if (/\.(mp4|webm|ogg|mov)$/i.test(lower)) return 'video';
      if (/\.(mp3|wav|ogg|m4a)$/i.test(lower)) return 'audio';
      
      return 'video'; // Default
    },

    renderMedia(url, type, slideNumber) {
      if (!url) return '<div class="empty-state"><p>Chua cÃƒÂ³ media</p></div>';

      const src = utils.convertLocalPath(url);

      switch (type) {
        case 'youtube':
          const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
          if (ytMatch) {
            return `<iframe id="mmVideo${slideNumber}" src="https://www.youtube.com/embed/${ytMatch[1]}?enablejsapi=1" style="width:100%; aspect-ratio:16/9; border:0; border-radius:12px;" allowfullscreen></iframe>`;
          }
          break;

        case 'video':
          return `<video id="mmVideo${slideNumber}" src="${utils.escapeHtml(src)}" controls style="width:100%; max-height:500px; border-radius:12px;"></video>`;

        case 'audio':
          return `
            <div class="audio-player-container" style="text-align:center; padding:40px;">
              <span style="font-size:64px;">??</span>
              <audio id="mmVideo${slideNumber}" src="${utils.escapeHtml(src)}" controls style="width:100%; max-width:500px; margin-top:20px;"></audio>
            </div>
          `;
      }

      return '<div class="empty-state"><p>KhÃƒÂ´ng th? phÃƒÂ¡t media</p></div>';
    },

    formatTime(seconds) {
      const m = Math.floor(seconds / 60);
      const s = Math.floor(seconds % 60);
      return `${m}:${s.toString().padStart(2, '0')}`;
    },

    bindMediaEvents(host, slideNumber, cues) {
      const video = host.querySelector(`#mmVideo${slideNumber}`);
      const overlay = host.querySelector(`#mmCueOverlay${slideNumber}`);
      if (!video || !overlay || !cues.length) return;

      let lastCueIndex = -1;

      video.addEventListener('timeupdate', () => {
        const currentTime = video.currentTime;
        
        // TÃƒÂ¬m cue dang active
        const activeIdx = cues.findIndex((c, i) => {
          const nextCue = cues[i + 1];
          const start = c.time || 0;
          const end = nextCue ? (nextCue.time || 0) : Infinity;
          return currentTime >= start && currentTime < end;
        });

        if (activeIdx !== lastCueIndex && activeIdx >= 0) {
          lastCueIndex = activeIdx;
          const cue = cues[activeIdx];
          
          // Pause video and show question
          video.pause();
          this.showCueQuestion(overlay, cue, slideNumber, activeIdx, () => {
            // Resume after answering
            overlay.style.display = 'none';
            video.play();
          });
        }
      });
    },

    showCueQuestion(overlay, cue, slideNumber, cueIndex, onComplete) {
      overlay.style.display = 'flex';
      overlay.innerHTML = `
        <div class="cue-question-box">
          <h3>${utils.escapeHtml(cue.text || cue.question || 'CÃƒÂ¢u h?i')}</h3>
          ${cue.options ? `
            <div class="cue-options">
              ${utils.normalizeOptions(cue.options).map((opt, i) => `
                <button class="cue-option" data-idx="${i}">${utils.escapeHtml(opt)}</button>
              `).join('')}
            </div>
          ` : `
            <input type="text" class="cue-input" placeholder="Nh?p cÃƒÂ¢u tr? l?i...">
            <button class="cue-submit">Tr? l?i</button>
          `}
        </div>
      `;

      // Bind answer events
      overlay.querySelectorAll('.cue-option').forEach(btn => {
        btn.addEventListener('click', () => {
          // Handle answer
          if (onComplete) onComplete();
        });
      });

      const submitBtn = overlay.querySelector('.cue-submit');
      if (submitBtn) {
        submitBtn.addEventListener('click', () => {
          if (onComplete) onComplete();
        });
      }
    },

    syncToStudents(slideNumber) {
      const video = document.querySelector(`#mmVideo${slideNumber}`);
      if (video && window.socket) {
        window.socket.emit('masterMediaSync', {
          slideNumber,
          currentTime: video.currentTime,
          playing: !video.paused
        });
      }
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('mastermedia', MasterMediaRenderer);
  window.SlideRenderers?.register('videocue', MasterMediaRenderer); // Alias
  window.MasterMediaRenderer = MasterMediaRenderer;
})();


// ========== mindmap.js ==========
/**
 * Slide Renderer - Mindmap (B?n d? tu duy)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const MindmapRenderer = {
    render(host, slide, opts) {
      const q = slide || {};
      const mode = opts?.mode || 'student';
      const slideNumber = opts?.slideNumber || 1;
      const text = q.text || q.title || '';
      const data = q.data || q.mindmap || q.nodes || null;

      host.innerHTML = `
        <div class="slide-content mindmap-slide">
          ${text ? `<h2 class="mindmap-title">${utils.renderRichText(text)}</h2>` : ''}
          <div class="mindmap-container" id="mindmap${slideNumber}" data-slide="${slideNumber}">
            <div class="mindmap-loading">
              <div class="spinner"></div>
              <p>ÃƒÂang t?i mindmap...</p>
            </div>
          </div>
          ${mode === 'student' ? `
            <div class="mindmap-tools student-tools" id="mindmapTools${slideNumber}">
              <button class="mm-tool" data-action="zoom-in" title="PhÃƒÂ³ng to">??+</button>
              <button class="mm-tool" data-action="zoom-out" title="Thu nh?">??-</button>
              <button class="mm-tool" data-action="fit" title="V?a mÃƒÂ n hÃƒÂ¬nh">?</button>
            </div>
          ` : `
            <div class="mindmap-tools teacher-tools" id="mindmapTools${slideNumber}">
              <button class="mm-tool" data-action="zoom-in" title="PhÃƒÂ³ng to">??+</button>
              <button class="mm-tool" data-action="zoom-out" title="Thu nh?">??-</button>
              <button class="mm-tool" data-action="fit" title="V?a mÃƒÂ n hÃƒÂ¬nh">?</button>
              <button class="mm-tool" data-action="reveal" title="Hi?n t?ng node">???</button>
              <button class="mm-tool" data-action="reveal-all" title="Hi?n t?t c?">??</button>
            </div>
          `}
        </div>
      `;

      // Load mindmap data
      this.loadMindmap(host, slideNumber, data, opts);

      // Bind tool events
      this.bindToolEvents(host, slideNumber);

      return true;
    },

    loadMindmap(host, slideNumber, data, opts) {
      const container = host.querySelector(`#mindmap${slideNumber}`);
      if (!container) return;

      // Th? dÃƒÂ¹ng MindmapModule n?u cÃƒÂ³
      if (window.MindmapModule && typeof window.MindmapModule.render === 'function') {
        try {
          window.MindmapModule.render(container, data, opts);
          return;
        } catch (e) {
          console.warn('[MindmapRenderer] MindmapModule failed:', e);
        }
      }

      // Th? dÃƒÂ¹ng MindmapInteractiveModule
      if (window.MindmapInteractiveModule && typeof window.MindmapInteractiveModule.renderIntoHost === 'function') {
        try {
          window.MindmapInteractiveModule.renderIntoHost(container, data, opts);
          return;
        } catch (e) {
          console.warn('[MindmapRenderer] MindmapInteractiveModule failed:', e);
        }
      }

      // Fallback: render simple tree
      if (data) {
        this.renderSimpleMindmap(container, data);
      } else {
        container.innerHTML = `
          <div class="empty-state">
            <span style="font-size:48px;">??</span>
            <p>Chua cÃƒÂ³ d? li?u mindmap</p>
          </div>
        `;
      }
    },

    renderSimpleMindmap(container, data) {
      // Simple tree rendering
      const renderNode = (node, level = 0) => {
        if (!node) return '';
        
        const text = node.text || node.label || node.name || '';
        const children = node.children || node.nodes || [];
        const color = node.color || this.getLevelColor(level);

        let html = `
          <div class="mm-node" data-level="${level}" style="--node-color:${color}">
            <div class="mm-node-content">${utils.escapeHtml(text)}</div>
            ${children.length > 0 ? `
              <div class="mm-children">
                ${children.map(c => renderNode(c, level + 1)).join('')}
              </div>
            ` : ''}
          </div>
        `;
        return html;
      };

      // Data cÃƒÂ³ th? lÃƒÂ  node don ho?c array
      const rootData = Array.isArray(data) ? { text: 'Mindmap', children: data } : data;
      
      container.innerHTML = `<div class="mm-tree">${renderNode(rootData)}</div>`;
    },

    getLevelColor(level) {
      const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
      return colors[level % colors.length];
    },

    bindToolEvents(host, slideNumber) {
      const tools = host.querySelector(`#mindmapTools${slideNumber}`);
      const container = host.querySelector(`#mindmap${slideNumber}`);
      if (!tools || !container) return;

      let scale = 1;

      tools.querySelectorAll('.mm-tool').forEach(btn => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.action;

          switch (action) {
            case 'zoom-in':
              scale = Math.min(2, scale + 0.1);
              container.style.transform = `scale(${scale})`;
              break;

            case 'zoom-out':
              scale = Math.max(0.5, scale - 0.1);
              container.style.transform = `scale(${scale})`;
              break;

            case 'fit':
              scale = 1;
              container.style.transform = 'scale(1)';
              break;

            case 'reveal':
              this.revealNextNode(slideNumber);
              break;

            case 'reveal-all':
              this.revealAllNodes(slideNumber);
              break;
          }
        });
      });
    },

    revealNextNode(slideNumber) {
      const container = document.querySelector(`#mindmap${slideNumber}`);
      if (!container) return;

      const hiddenNodes = container.querySelectorAll('.mm-node.hidden');
      if (hiddenNodes.length > 0) {
        hiddenNodes[0].classList.remove('hidden');
        
        // Emit to students
        if (window.socket) {
          window.socket.emit('mindmapReveal', { slideNumber, step: 1 });
        }
      }
    },

    revealAllNodes(slideNumber) {
      const container = document.querySelector(`#mindmap${slideNumber}`);
      if (!container) return;

      container.querySelectorAll('.mm-node.hidden').forEach(node => {
        node.classList.remove('hidden');
      });

      if (window.socket) {
        window.socket.emit('mindmapReveal', { slideNumber, step: 'all' });
      }
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('mindmap', MindmapRenderer);
  window.MindmapRenderer = MindmapRenderer;
})();


// ========== peergrade.js ==========
/**
 * Slide Renderer - Peergrade (Ch?m di?m b?n bÃƒÂ¨)
 * Structure: Title ? 2-column layout (Content | Grading Area)
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const PeergradeRenderer = {
    render(host, slide, opts) {
      const q = slide || {};
      const mode = opts?.mode || 'student';
      const slideNumber = opts?.slideNumber || 1;
      const criteria = q.criteria || [];

      const title = q.title || 'Ch?m di?m bÃƒÂ i lÃƒÂ m';
      const titleHtml = `<div class="question-title">?? ${utils.escapeHtml(title)}</div>`;

      const contentHtml = utils.renderQuestionContent(q);
      const hasContent = contentHtml && contentHtml.trim();

      if (mode === 'student') {
        const waitingArea = `
          <div class="peergrade-container" id="peergrade${slideNumber}">
            <div class="waiting-state" style="text-align:center;padding:20px;">
              <span style="font-size:48px;">??</span>
              <p style="color:#94a3b8;margin-top:12px;">Ch? giÃƒÂ¡o viÃƒÂªn phÃƒÂ¡t bÃƒÂ i d? ch?m...</p>
            </div>
          </div>`;

        if (hasContent) {
          host.innerHTML = `
            <div class="slide-content peergrade-slide student-view">
              ${titleHtml}
              <div class="question-layout-2col">
                <div class="question-content-col">
                  ${contentHtml}
                </div>
                <div class="question-options-col">
                  <div class="options-scroll">
                    ${waitingArea}
                  </div>
                </div>
              </div>
            </div>
          `;
        } else {
          host.innerHTML = `
            <div class="slide-content peergrade-slide student-view">
              ${titleHtml}
              <div class="question-options-col" style="flex:1;">
                <div class="options-scroll">
                  ${waitingArea}
                </div>
              </div>
            </div>
          `;
        }
      } else {
        // Teacher view
        const criteriaHtml = criteria.length > 0 ? `
          <div class="peergrade-criteria" style="margin-bottom:12px;">
            <h4 style="font-size:14px;color:#e2e8f0;margin:0 0 8px;">TiÃƒÂªu chÃƒÂ­ ch?m:</h4>
            <ul style="margin:0;padding-left:20px;color:#94a3b8;font-size:13px;">
              ${criteria.map(c => `<li>${utils.escapeHtml(c.name || c)}: ${c.maxScore || 10}d</li>`).join('')}
            </ul>
          </div>
        ` : '';

        const resultsArea = `
          ${criteriaHtml}
          <div class="peergrade-results" id="peergradeResults${slideNumber}" style="flex:1;min-height:0;overflow:auto;background:rgba(15,23,42,0.55);border-radius:8px;padding:12px;">
            <div class="empty-state" style="text-align:center;color:#94a3b8;padding:16px;">Chua cÃƒÂ³ k?t qu?</div>
          </div>`;

        if (hasContent) {
          host.innerHTML = `
            <div class="slide-content peergrade-slide teacher-view">
              ${titleHtml}
              <div class="question-layout-2col">
                <div class="question-content-col">
                  ${contentHtml}
                </div>
                <div class="question-options-col">
                  <div class="options-scroll">
                    ${resultsArea}
                  </div>
                  <div class="question-footer">
                    <button class="submit-btn" onclick="PeergradeRenderer.distributeWorks(${slideNumber})">?? PhÃƒÂ¡t bÃƒÂ i</button>
                    <button class="submit-btn" onclick="PeergradeRenderer.collectGrades(${slideNumber})">?? Thu di?m</button>
                  </div>
                </div>
              </div>
            </div>
          `;
        } else {
          host.innerHTML = `
            <div class="slide-content peergrade-slide teacher-view">
              ${titleHtml}
              <div class="question-options-col" style="flex:1;">
                <div class="options-scroll">
                  ${resultsArea}
                </div>
                <div class="question-footer">
                  <button class="submit-btn" onclick="PeergradeRenderer.distributeWorks(${slideNumber})">?? PhÃƒÂ¡t bÃƒÂ i</button>
                  <button class="submit-btn" onclick="PeergradeRenderer.collectGrades(${slideNumber})">?? Thu di?m</button>
                </div>
              </div>
            </div>
          `;
        }
      }

      try { utils.mountQuestionCanvasScale(host); } catch (_) {}

      return true;
    },

    // Hi?n th? bÃƒÂ i c?n ch?m cho student
    showWorkToGrade(slideNumber, work) {
      const container = document.querySelector(`#peergrade${slideNumber}`);
      if (!container || !work) return;

      const criteria = work.criteria || [];

      container.innerHTML = `
        <div class="work-to-grade">
          <div class="work-header">
            <span class="work-label">BÃƒÂ i lÃƒÂ m c?a: ${work.anonymous ? '?n danh' : utils.escapeHtml(work.studentName || 'H?c sinh')}</span>
          </div>
          <div class="work-content">
            ${work.type === 'essay' ? `<div class="essay-content">${utils.escapeHtml(work.content || '')}</div>` : ''}
            ${work.type === 'upload' && work.url ? `<div class="upload-preview">${utils.renderMedia(work.url, 400)}</div>` : ''}
            ${work.type === 'image' && work.url ? `<img src="${utils.escapeHtml(work.url)}" style="max-width:100%; border-radius:8px;">` : ''}
          </div>
          
          <div class="grading-form">
            <h4>?? Ch?m di?m</h4>
            ${criteria.length > 0 ? criteria.map((c, i) => `
              <div class="criteria-row">
                <label>${utils.escapeHtml(c.name || `TiÃƒÂªu chÃƒÂ­ ${i + 1}`)}</label>
                <div class="score-input">
                  <input type="range" min="0" max="${c.maxScore || 10}" value="0" name="criteria${i}">
                  <span class="score-value">0</span>/${c.maxScore || 10}
                </div>
              </div>
            `).join('') : `
              <div class="total-score-row">
                <label>ÃƒÂi?m t?ng</label>
                <input type="number" min="0" max="10" value="" name="totalScore" placeholder="0-10">
              </div>
            `}
            
            <div class="feedback-row">
              <label>Nh?n xÃƒÂ©t (tÃƒÂ¹y ch?n)</label>
              <textarea name="feedback" rows="3" placeholder="Nh?n xÃƒÂ©t cho b?n..."></textarea>
            </div>
            
            <button class="submit-grade-btn" onclick="PeergradeRenderer.submitGrade(${slideNumber})">? G?i di?m</button>
          </div>
        </div>
      `;

      // Bind range input events
      container.querySelectorAll('input[type="range"]').forEach(input => {
        const valueSpan = input.parentElement.querySelector('.score-value');
        input.addEventListener('input', () => {
          if (valueSpan) valueSpan.textContent = input.value;
        });
      });
    },

    submitGrade(slideNumber) {
      const container = document.querySelector(`#peergrade${slideNumber}`);
      if (!container) return;

      const scores = {};
      container.querySelectorAll('input[type="range"], input[type="number"]').forEach(input => {
        scores[input.name] = parseFloat(input.value) || 0;
      });

      const feedback = container.querySelector('textarea[name="feedback"]')?.value || '';

      // Emit to server
      if (window.StudentSocket) {
        window.StudentSocket.emit('peergrade:submit', {
          slideNumber,
          scores,
          feedback
        });
      }

      // Show confirmation
      container.innerHTML = `
        <div class="grade-submitted">
          <span style="font-size:48px;">?</span>
          <p>ÃƒÂÃƒÂ£ g?i di?m thÃƒÂ nh cÃƒÂ´ng!</p>
        </div>
      `;
    },

    distributeWorks(slideNumber) {
      if (window.socket) {
        window.socket.emit('peergrade:distribute', { slideNumber });
      }
    },

    collectGrades(slideNumber) {
      if (window.socket) {
        window.socket.emit('peergrade:collect', { slideNumber });
      }
    },

    updateResults(slideNumber, results) {
      const container = document.querySelector(`#peergradeResults${slideNumber} .results-list`);
      if (!container || !Array.isArray(results)) return;

      if (results.length === 0) {
        container.innerHTML = '<div class="empty-state"><p>Chua cÃƒÂ³ k?t qu?</p></div>';
        return;
      }

      container.innerHTML = results.map(r => `
        <div class="result-item">
          <span class="student-name">${utils.escapeHtml(r.studentName || 'H?c sinh')}</span>
          <span class="avg-score">${r.averageScore?.toFixed(1) || '--'} di?m</span>
          <span class="graders-count">(${r.gradersCount || 0} ngu?i ch?m)</span>
        </div>
      `).join('');
    }
  };

  // ÃƒÂang kÃƒÂ½
  window.SlideRenderers?.register('peergrade', PeergradeRenderer);
  window.SlideRenderers?.register('rubric', PeergradeRenderer); // Alias
  window.PeergradeRenderer = PeergradeRenderer;
})();


// ========== fallback.js ==========
/**
 * Slide Renderer - Fallback (Lo?i khÃƒÂ´ng xÃƒÂ¡c d?nh)
 * Hi?n th? n?i dung co b?n cho cÃƒÂ¡c lo?i slide chua du?c h? tr?
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const FallbackRenderer = {
    render(host, slide, opts) {
      const q = slide || {};
      const mode = opts?.mode || 'student';
      const slideNumber = opts?.slideNumber || 1;
      const type = q.type || 'unknown';
      
      // L?y t?t c? thÃƒÂ´ng tin cÃƒÂ³ th? hi?n th?
      const text = q.text || q.question || q.title || '';
      const content = q.content || q.body || q.html || '';
      const url = q.url || q.image || q.media || q.video || q.audio || '';
      const options = q.options ? utils.normalizeOptions(q.options) : [];

      const mediaHtml = url ? `<div class="fallback-media">${utils.renderMedia(url, 500)}</div>` : '';

      const optionsHtml = options.length > 0 ? `
        <div class="fallback-options">
          ${options.map((opt, i) => `
            <div class="fallback-option">
              <span class="option-letter">${utils.getOptionLetter(i)}</span>
              <span class="option-text">${utils.escapeHtml(opt)}</span>
            </div>
          `).join('')}
        </div>
      ` : '';

      host.innerHTML = `
        <div class="slide-content fallback-slide">
          <div class="fallback-warning" style="background:#fef3c7; color:#92400e; padding:12px 16px; border-radius:8px; margin-bottom:16px; display:flex; align-items:center; gap:8px;">
            <span>??</span>
            <span>Lo?i slide <strong>${utils.escapeHtml(type)}</strong> chua du?c h? tr? d?y d?</span>
          </div>
          
          ${text ? `<div class="fallback-title" style="font-size:20px; font-weight:600; margin-bottom:16px;">${utils.renderRichText(text)}</div>` : ''}
          
          ${mediaHtml}
          
          ${content ? `<div class="fallback-content" style="margin:16px 0; line-height:1.6;">${content}</div>` : ''}
          
          ${optionsHtml}
          
          ${mode === 'student' && (options.length > 0 || text) ? `
            <button class="submit-btn" onclick="StudentApp.submitFallback(${slideNumber})" style="margin-top:16px;">G?i</button>
          ` : ''}
          
          <div class="feedback" id="fb${slideNumber}"></div>
        </div>
      `;

      return true;
    }
  };

  // ÃƒÂang kÃƒÂ½ lÃƒÂ m fallback
  window.SlideRenderers?.register('fallback', FallbackRenderer);
  window.SlideRenderers?.register('unknown', FallbackRenderer);
  window.FallbackRenderer = FallbackRenderer;
})();


