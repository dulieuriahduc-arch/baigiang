/**
 * Slide Renderers - Main Index
 * Registry quản lý tất cả các renderer modules
 * Tự động load module theo loại slide
 */
(function() {
  'use strict';

  const SlideRenderers = {
    // Danh sách renderer đã đăng ký
    _registry: {},
    
    // Danh sách module đang load
    _loading: {},
    
    // Base path
    _basePath: '/modules/slide-renderers/',

    /**
     * Đăng ký một renderer
     * @param {string} type - Loại slide (choice, multiple, etc.)
     * @param {object} renderer - Object có method render(host, slide, opts)
     */
    register(type, renderer) {
      const t = String(type).toLowerCase().trim();
      if (!t) return;
      this._registry[t] = renderer;
      console.log(`[SlideRenderers] Registered: ${t}`);
    },

    /**
     * Kiểm tra renderer đã có chưa
     */
    has(type) {
      const t = String(type || '').toLowerCase().trim();
      return !!(this._registry[t] && typeof this._registry[t].render === 'function');
    },

    /**
     * Lấy renderer theo type
     */
    get(type) {
      const t = String(type || '').toLowerCase().trim();
      return this._registry[t] || null;
    },

    /**
     * Load một renderer module (lazy)
     * @param {string} type - Loại cần load
     * @returns {Promise<boolean>}
     */
    async load(type) {
      const t = String(type || '').toLowerCase().trim();
      
      // Đã có sẵn
      if (this.has(t)) return true;
      
      // Đang load
      if (this._loading[t]) return this._loading[t];
      
      // Bắt đầu load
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
     * @param {object} slide - Dữ liệu slide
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

      // Thử render nếu đã có
      const renderer = this.get(type);
      if (renderer) {
        try {
          return renderer.render(host, slide, opts);
        } catch (e) {
          console.error(`[SlideRenderers] Error rendering ${type}:`, e);
        }
      }

      // Fallback: dùng fallback renderer
      if (this.has('fallback')) {
        return this.get('fallback').render(host, slide, opts);
      }

      // Ultimate fallback: hiển thị thông báo
      host.innerHTML = `
        <div class="slide-content slide-error" style="text-align:center; padding:40px;">
          <div style="font-size:48px; margin-bottom:16px;">⚠️</div>
          <h3 style="color:#f59e0b; margin-bottom:12px;">Không thể hiển thị slide</h3>
          <p style="color:#94a3b8;">Loại: ${utils?.escapeHtml(type) || type}</p>
          <button onclick="location.reload()" style="margin-top:16px; padding:10px 20px; background:#3b82f6; color:white; border:none; border-radius:8px; cursor:pointer;">Tải lại trang</button>
        </div>
      `;
      return false;
    },

    /**
     * Render đồng bộ (không load module mới)
     * Dùng khi biết chắc module đã có sẵn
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
     * Preload nhiều module
     * @param {string[]} types - Danh sách loại cần load
     */
    async preload(types) {
      const promises = types.map(t => this.load(t));
      await Promise.all(promises);
    },

    /**
     * Liệt kê các loại đã đăng ký
     */
    listTypes() {
      return Object.keys(this._registry);
    },

    /**
     * Alias cho has() - tương thích với code cũ
     */
    hasRenderer(type) {
      return this.has(type);
    }
  };

  // Export
  window.SlideRenderers = SlideRenderers;
  console.log('[SlideRenderers] Registry initialized');
})();
