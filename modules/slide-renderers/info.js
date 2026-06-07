/**
 * Slide Renderer - Info (Slide thông tin / SlideInfor)
 * Xử lý slide type: info, masterinfor, content
 */
(function() {
  'use strict';
  
  const utils = window.SlideRenderUtils;

  const InfoRenderer = {
    render(host, slide, opts) {
      const q = slide || {};
      const mode = opts?.mode || 'student';
      const slideNumber = opts?.slideNumber || 1;

      // Nếu có design object, thử dùng SlideInfor modules
      if (q.design) {
        const rendered = this.renderDesign(host, q.design, opts);
        if (rendered) return true;
      }

      // Fallback: render từ các thuộc tính cơ bản
      return this.renderBasic(host, q, opts);
    },

    /**
     * Render từ design object (SlideInfor format)
     */
    renderDesign(host, design, opts) {
      let designObj = design;
      
      // Parse nếu là string
      if (typeof design === 'string') {
        try { designObj = JSON.parse(design); } catch (_) { return false; }
      }
      
      if (!designObj || typeof designObj !== 'object') return false;

      // Thử dùng SlideInforPresent (yêu cầu SlideInfor sẵn sàng)
      if (window.SlideInforPresent && typeof window.SlideInforPresent.renderIntoHost === 'function' &&
          window.SlideInfor && typeof window.SlideInfor.renderInto === 'function') {
        try {
          window.SlideInforPresent.renderIntoHost(host, designObj, opts);
          // Kiểm tra có render thành công không (có sli-stage)
          if (host.querySelector('.sli-stage')) return true;
        } catch (e) {
          console.warn('[InfoRenderer] SlideInforPresent failed:', e);
        }
      }

      // Thử dùng SlideInfor trực tiếp
      if (window.SlideInfor && typeof window.SlideInfor.renderInto === 'function') {
        try {
          window.SlideInfor.renderInto(host, designObj, opts);
          // Kiểm tra có render thành công không
          if (host.querySelector('.sli-stage')) return true;
        } catch (e) {
          console.warn('[InfoRenderer] SlideInfor failed:', e);
        }
      }

      // Fallback: render các elements từ design
      return this.renderDesignElements(host, designObj, opts);
    },

    /**
     * Render elements từ design object
     */
    renderDesignElements(host, design, opts) {
      // SlideInfor design có pages, lấy elements từ page active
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
      
      let html = `<div class="slide-content info-slide" style="background:${this.resolveBackground(bg)}; min-height:400px; position:relative;">`;

      elements.forEach((el, idx) => {
        const type = String(el.type || '').toLowerCase();
        const style = this.buildElementStyle(el);
        const contentHtml = String(el.html || el.content || el.text || '').trim();

        switch (type) {
          case 'text':
          case 'title':
          case 'heading':
            html += `<div class="info-element text-element" style="${style}">${contentHtml}</div>`;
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
            html += `<div class="info-element shape-element" style="${style}">${contentHtml}</div>`;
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
            html += `<div class="info-element html-element" style="${style}">${contentHtml}</div>`;
            break;

          default:
            // Unknown element type
            if (contentHtml) {
              html += `<div class="info-element" style="${style}">${contentHtml}</div>`;
            }
        }
      });

      html += '</div>';
      host.innerHTML = html;
      return true;
    },

    resolveBackground(bg) {
      if (!bg) return '#ffffff';
      if (typeof bg === 'string') return utils.escapeHtml(bg);
      if (typeof bg === 'object') {
        const color = bg.color || bg.fill || bg.background || '#ffffff';
        return utils.escapeHtml(String(color));
      }
      return '#ffffff';
    },

    /**
     * Build CSS style string from element properties
     */
    buildElementStyle(el) {
      const styles = [];
      const elementStyle = (el && typeof el.style === 'object' && el.style) ? el.style : null;
      const width = el.width ?? el.w;
      const height = el.height ?? el.h;
      const fontSize = el.fontSize ?? elementStyle?.fontSize;
      const fontWeight = el.fontWeight ?? elementStyle?.fontWeight;
      const color = el.color ?? elementStyle?.color;
      const background = el.background || el.bg || elementStyle?.background || elementStyle?.bg;
      const borderRadius = el.borderRadius ?? elementStyle?.borderRadius;
      const padding = el.padding ?? elementStyle?.padding;
      const margin = el.margin ?? elementStyle?.margin;
      const textAlign = el.textAlign ?? elementStyle?.textAlign ?? elementStyle?.align;
      const opacity = el.opacity ?? elementStyle?.opacity;
      const zIndex = el.zIndex ?? el.z ?? elementStyle?.zIndex;
      const objectFit = el.objectFit ?? elementStyle?.objectFit;
      const borderColor = el.stroke ?? elementStyle?.stroke;
      const borderWidth = el.strokeWidth ?? elementStyle?.strokeWidth;
      const transform = el.transform || elementStyle?.transform;

      if (el.x != null) styles.push(`left:${el.x}px`);
      if (el.y != null) styles.push(`top:${el.y}px`);
      if (width != null) styles.push(`width:${typeof width === 'number' ? width + 'px' : width}`);
      if (height != null) styles.push(`height:${typeof height === 'number' ? height + 'px' : height}`);
      if (fontSize != null) styles.push(`font-size:${typeof fontSize === 'number' ? fontSize + 'px' : fontSize}`);
      if (fontWeight) styles.push(`font-weight:${fontWeight}`);
      if (color) styles.push(`color:${color}`);
      if (background) styles.push(`background:${background}`);
      if (borderRadius != null) styles.push(`border-radius:${typeof borderRadius === 'number' ? borderRadius + 'px' : borderRadius}`);
      if (padding) styles.push(`padding:${padding}`);
      if (margin) styles.push(`margin:${margin}`);
      if (textAlign) styles.push(`text-align:${textAlign}`);
      if (opacity != null) styles.push(`opacity:${opacity}`);
      if (zIndex != null) styles.push(`z-index:${zIndex}`);
      if (objectFit) styles.push(`object-fit:${objectFit}`);
      if (transform) styles.push(`transform:${transform}`);
      if (borderColor) styles.push(`border-color:${borderColor}`);
      if (borderWidth != null) styles.push(`border-style:solid;border-width:${typeof borderWidth === 'number' ? borderWidth + 'px' : borderWidth}`);

      // Position absolute for x/y positioning
      if (el.x != null || el.y != null) {
        styles.push('position:absolute');
      }

      if (elementStyle?.vAlign) {
        styles.push('display:flex');
        styles.push('justify-content:' + (textAlign === 'center' ? 'center' : (textAlign === 'right' ? 'flex-end' : 'flex-start')));
        styles.push('align-items:' + (elementStyle.vAlign === 'center' ? 'center' : (elementStyle.vAlign === 'bottom' ? 'flex-end' : 'flex-start')));
      }

      // Custom styles
      if (el.style) {
        if (typeof el.style === 'string') {
          styles.push(el.style);
        } else if (typeof el.style === 'object') {
          Object.entries(el.style).forEach(([k, v]) => {
            if (k.startsWith('_') || v == null || v === '') return;
            if (['fontSize', 'fontWeight', 'color', 'background', 'bg', 'borderRadius', 'padding', 'margin', 'textAlign', 'align', 'opacity', 'zIndex', 'objectFit', 'transform', 'stroke', 'strokeWidth', 'vAlign'].includes(k)) return;
            styles.push(`${k.replace(/([A-Z])/g, '-$1').toLowerCase()}:${v}`);
          });
        }
      }

      return styles.join(';');
    },

    /**
     * Render từ các thuộc tính cơ bản (không có design)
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

  // Đăng ký
  window.SlideRenderers?.register('info', InfoRenderer);
  window.SlideRenderers?.register('masterinfor', InfoRenderer);
  window.SlideRenderers?.register('content', InfoRenderer);
  window.SlideRenderers?.register('infor', InfoRenderer); // Alias
  window.InfoRenderer = InfoRenderer;
})();
