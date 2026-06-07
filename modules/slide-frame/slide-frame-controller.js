/**
 * Slide Frame Controller
 * Module để teacher/student gọi iframe chứa slide
 * Đơn giản: 1 iframe, không border, full size
 */
(function() {
  'use strict';

  const FRAME_URL = 'modules/slide-frame/slide-frame.html';
  
  class SlideFrameController {
    constructor(containerEl) {
      this.container = containerEl;
      this.iframe = null;
      this.ready = false;
      this.pendingSlide = null;
      this.onReady = null;
      
      this._init();
    }
    
    _init() {
      // Tạo iframe không border, full size
      this.iframe = document.createElement('iframe');
      this.iframe.src = FRAME_URL;
      this.iframe.style.cssText = `
        width: 100%;
        height: 100%;
        border: 0;
        display: block;
        background: #fff;
      `;
      
      // Lắng nghe message từ iframe
      window.addEventListener('message', (e) => this._onMessage(e));
      
      // Thêm vào container
      this.container.innerHTML = '';
      this.container.appendChild(this.iframe);
    }
    
    _onMessage(e) {
      const { type } = e.data || {};
      
      if (type === 'slide-frame-ready') {
        this.ready = true;
        console.log('[SlideFrameController] Frame ready');
        
        // Render pending slide nếu có
        if (this.pendingSlide) {
          this.render(this.pendingSlide);
          this.pendingSlide = null;
        }
        
        if (this.onReady) this.onReady();
      }
      
      if (type === 'slide-rendered') {
        console.log('[SlideFrameController] Slide rendered:', e.data.qtype);
      }
    }
    
    /**
     * Render slide
     * @param {Object} slideData - Dữ liệu slide
     */
    render(slideData) {
      if (!this.ready) {
        this.pendingSlide = slideData;
        return;
      }
      
      this.iframe.contentWindow.postMessage({
        type: 'render-slide',
        data: slideData
      }, '*');
    }
    
    /**
     * Clear slide
     */
    clear() {
      if (!this.ready) return;
      this.iframe.contentWindow.postMessage({ type: 'clear-slide' }, '*');
    }
    
    /**
     * Destroy
     */
    destroy() {
      if (this.iframe) {
        this.iframe.remove();
        this.iframe = null;
      }
      this.ready = false;
    }
  }
  
  // Export
  window.SlideFrameController = SlideFrameController;
  
  console.log('[SlideFrameController] Module loaded');
})();
