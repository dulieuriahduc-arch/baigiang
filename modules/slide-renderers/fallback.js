/**
 * Slide Renderer - Fallback (Loại không xác định)
 * Hiển thị nội dung cơ bản cho các loại slide chưa được hỗ trợ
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
      
      // Lấy tất cả thông tin có thể hiển thị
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
            <span>⚠️</span>
            <span>Loại slide <strong>${utils.escapeHtml(type)}</strong> chưa được hỗ trợ đầy đủ</span>
          </div>
          
          ${text ? `<div class="fallback-title" style="font-size:20px; font-weight:600; margin-bottom:16px;">${utils.renderRichText(text)}</div>` : ''}
          
          ${mediaHtml}
          
          ${content ? `<div class="fallback-content" style="margin:16px 0; line-height:1.6;">${content}</div>` : ''}
          
          ${optionsHtml}
          
          ${mode === 'student' && (options.length > 0 || text) ? `
            <button class="submit-btn" onclick="StudentApp.submitFallback(${slideNumber})" style="margin-top:16px;">Gửi</button>
          ` : ''}
          
          <div class="feedback" id="fb${slideNumber}"></div>
        </div>
      `;

      return true;
    }
  };

  // Đăng ký làm fallback
  window.SlideRenderers?.register('fallback', FallbackRenderer);
  window.SlideRenderers?.register('unknown', FallbackRenderer);
  window.FallbackRenderer = FallbackRenderer;
})();
