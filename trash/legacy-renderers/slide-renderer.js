// Unified Slide Renderer Module
// Tập trung logic render cho tất cả các loại slide
// Sử dụng: SlideRenderer.renderIntoHost(hostEl, slide, { mode: 'teacher'|'student'|'present' })

(function() {
  'use strict';

  const SlideRenderer = {};

  // Các loại slide đặc biệt cần renderer riêng
  const SPECIAL_TYPES = {
    // SlideInfor types (PowerPoint-like với drag-drop elements)
    info: 'slideinfor',
    masterinfor: 'slideinfor',
    
    // MasterMedia types (video/audio với cue points)
    mastermedia: 'mastermedia',
    
    // SlideInforPresent (present mode)
    master: 'master'
  };

  // Fallback escape HTML
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Normalize options array
  function normalizeOptions(input) {
    if (Array.isArray(input)) {
      return input.map(x => String(x ?? '').trim()).filter(Boolean);
    }
    const s = String(input ?? '').trim();
    if (!s) return [];
    return s.split(/\r?\n|\s*;\s*|\s*,\s*/g).map(x => x.trim()).filter(Boolean);
  }

  // Render media từ URL
  function renderMediaFromUrl(url, maxWidth) {
    if (!url) return '';
    const src = String(url).trim();
    if (!src) return '';
    
    const lower = src.toLowerCase();
    const mw = maxWidth || 500;
    
    // YouTube
    const ytMatch = src.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch) {
      return `<iframe src="https://www.youtube.com/embed/${ytMatch[1]}" style="width:100%; max-width:${mw}px; aspect-ratio:16/9; border:0; border-radius:12px;" allowfullscreen></iframe>`;
    }
    
    // Video
    if (/\.(mp4|webm|ogg|mov)$/i.test(lower)) {
      return `<video src="${escapeHtml(src)}" controls style="max-width:100%; max-height:400px; border-radius:12px;"></video>`;
    }
    
    // Audio
    if (/\.(mp3|wav|ogg|m4a)$/i.test(lower)) {
      return `<audio src="${escapeHtml(src)}" controls style="width:100%; max-width:${mw}px;"></audio>`;
    }
    
    // Image
    if (/\.(jpg|jpeg|png|gif|webp|svg|bmp)$/i.test(lower)) {
      return `<img src="${escapeHtml(src)}" alt="" style="max-width:100%; max-height:500px; border-radius:12px; object-fit:contain;">`;
    }
    
    // Default: link
    return `<a href="${escapeHtml(src)}" target="_blank" style="color:#60a5fa;">${escapeHtml(src.substring(0, 50))}${src.length > 50 ? '...' : ''}</a>`;
  }

  // ============ Renderer Functions ============

  // Render SlideInfor type (info, masterinfor)
  function renderSlideInfor(host, slide, opts) {
    const mode = opts?.mode || 'present';
    
    // Parse design if string
    let design = slide.design;
    if (typeof design === 'string') {
      try { design = JSON.parse(design); } catch (_) { design = null; }
    }
    
    // Use SlideInforPresent for present/teacher modes
    if (mode === 'present' || mode === 'teacher') {
      if (window.SlideInforPresent && typeof window.SlideInforPresent.renderIntoHost === 'function') {
        try {
          window.SlideInforPresent.renderIntoHost(host, design, { mode, slideNumber: opts?.slideNumber });
          console.log('[SlideRenderer] Rendered SlideInfor via SlideInforPresent, mode:', mode);
          return true;
        } catch (e) {
          console.error('[SlideRenderer] SlideInforPresent.renderIntoHost failed:', e);
        }
      }
    }
    
    // Fallback to SlideInfor.renderInto
    if (window.SlideInfor && typeof window.SlideInfor.renderInto === 'function') {
      try {
        window.SlideInfor.renderInto(host, design, opts);
        console.log('[SlideRenderer] Rendered SlideInfor via SlideInfor.renderInto');
        return true;
      } catch (e) {
        console.error('[SlideRenderer] SlideInfor.renderInto failed:', e);
      }
    }
    
    // Last fallback: basic render
    if (window.SlideInfor && typeof window.SlideInfor.renderHtml === 'function') {
      try {
        host.innerHTML = window.SlideInfor.renderHtml(design, opts);
        if (typeof window.SlideInfor.mountAutoFit === 'function') {
          window.SlideInfor.mountAutoFit(host);
        }
        console.log('[SlideRenderer] Rendered SlideInfor via SlideInfor.renderHtml');
        return true;
      } catch (e) {
        console.error('[SlideRenderer] SlideInfor.renderHtml failed:', e);
      }
    }
    
    // No renderer available
    host.innerHTML = `<div style="padding:20px; color:#94a3b8; text-align:center;">
      <div style="font-size:48px; margin-bottom:12px;">📊</div>
      <div>SlideInfor chưa được tải</div>
    </div>`;
    return false;
  }

  // Render MasterMedia type (video/audio với cue points)
  function renderMasterMedia(host, slide, opts) {
    const mode = opts?.mode || 'present';
    const url = slide.url || '';
    const text = slide.text || '';
    const content = slide.content || '';
    
    // Check for dedicated MasterMedia renderer
    if (window.MasterMediaPlayer && typeof window.MasterMediaPlayer.renderIntoHost === 'function') {
      try {
        window.MasterMediaPlayer.renderIntoHost(host, slide, opts);
        console.log('[SlideRenderer] Rendered MasterMedia via MasterMediaPlayer');
        return true;
      } catch (e) {
        console.error('[SlideRenderer] MasterMediaPlayer failed:', e);
      }
    }
    
    // Fallback: basic media render
    const mediaHtml = renderMediaFromUrl(url, 800);
    host.innerHTML = `
      <div style="padding:20px; background:#0b1220; min-height:400px; color:#e2e8f0;">
        ${text ? `<h2 style="margin:0 0 16px 0; font-size:24px; font-weight:700;">${escapeHtml(text)}</h2>` : ''}
        <div style="display:flex; justify-content:center; margin:20px 0;">
          ${mediaHtml || '<div style="color:#64748b;">Chưa có media</div>'}
        </div>
        ${content ? `<div style="margin-top:16px; font-size:16px; line-height:1.6; white-space:pre-wrap;">${escapeHtml(content)}</div>` : ''}
      </div>
    `;
    return true;
  }

  // Render Master type (game master slide)
  function renderMaster(host, slide, opts) {
    const mode = opts?.mode || 'present';
    const text = slide.text || '';
    const url = slide.url || '';
    
    // Try SlideInforPresent if design exists
    if (slide.design) {
      return renderSlideInfor(host, slide, opts);
    }
    
    // Basic master slide render
    const mediaHtml = url ? renderMediaFromUrl(url, 600) : '';
    host.innerHTML = `
      <div style="padding:30px; background:linear-gradient(135deg, #1e3a5f, #0b1220); min-height:400px; color:#e2e8f0; text-align:center;">
        <div style="font-size:36px; margin-bottom:20px;">🎮</div>
        ${text ? `<h2 style="margin:0 0 20px 0; font-size:28px; font-weight:700;">${escapeHtml(text)}</h2>` : ''}
        ${mediaHtml ? `<div style="margin:20px auto; max-width:600px;">${mediaHtml}</div>` : ''}
      </div>
    `;
    return true;
  }

  // Render Question types (choice, multiple, fill, etc.)
  function renderQuestion(host, slide, opts) {
    const type = String(slide.type || '').trim();
    const mode = opts?.mode || 'present';
    
    // Use QuestionTypeModules if available
    if (window.QuestionTypeModules) {
      const mod = window.QuestionTypeModules.get(type);
      if (mod) {
        // Try renderInteractiveInto first for interactive modes
        if (mode === 'student' && typeof mod.renderInteractiveInto === 'function') {
          try {
            mod.renderInteractiveInto(host, slide, opts);
            console.log('[SlideRenderer] Rendered question via renderInteractiveInto:', type);
            return true;
          } catch (e) {
            console.error('[SlideRenderer] renderInteractiveInto failed:', e);
          }
        }
        
        // Fallback to renderStaticHtml
        if (typeof mod.renderStaticHtml === 'function') {
          try {
            const utils = { escapeHtml, normalizeOptions, renderMediaHtmlFromUrl: renderMediaFromUrl };
            host.innerHTML = mod.renderStaticHtml(slide, { ...opts, utils });
            console.log('[SlideRenderer] Rendered question via renderStaticHtml:', type);
            return true;
          } catch (e) {
            console.error('[SlideRenderer] renderStaticHtml failed:', e);
          }
        }
      }
    }
    
    // Generic fallback
    const text = slide.text || '';
    const options = normalizeOptions(slide.options);
    const url = slide.url || '';
    const mediaHtml = url ? renderMediaFromUrl(url, 500) : '';
    
    let optionsHtml = '';
    if (options.length) {
      optionsHtml = `<div style="margin-top:20px;">
        ${options.map((opt, i) => `
          <div style="padding:12px 16px; margin:8px 0; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:8px; cursor:pointer;">
            <span style="margin-right:10px; font-weight:700;">${String.fromCharCode(65 + i)}.</span>
            ${escapeHtml(opt)}
          </div>
        `).join('')}
      </div>`;
    }
    
    host.innerHTML = `
      <div style="padding:20px; background:#0b1220; min-height:300px; color:#e2e8f0;">
        ${text ? `<div style="font-size:20px; line-height:1.6; margin-bottom:16px;">${escapeHtml(text)}</div>` : ''}
        ${mediaHtml ? `<div style="margin:16px 0; text-align:center;">${mediaHtml}</div>` : ''}
        ${optionsHtml}
      </div>
    `;
    return true;
  }

  // ============ Main API ============

  /**
   * Render a slide into a host element
   * @param {HTMLElement} hostEl - Target element to render into
   * @param {Object} slide - Slide data object
   * @param {Object} opts - Options { mode: 'teacher'|'student'|'present', slideNumber: number }
   * @returns {boolean} - True if render succeeded
   */
  SlideRenderer.renderIntoHost = function(hostEl, slide, opts) {
    if (!hostEl || !slide) {
      console.warn('[SlideRenderer] Missing host or slide');
      return false;
    }
    
    const type = String(slide.type || '').trim().toLowerCase();
    const rendererType = SPECIAL_TYPES[type];
    const options = { ...opts, slideType: type };
    
    console.log('[SlideRenderer] Rendering slide type:', type, 'renderer:', rendererType || 'question');
    
    switch (rendererType) {
      case 'slideinfor':
        return renderSlideInfor(hostEl, slide, options);
      
      case 'mastermedia':
        return renderMasterMedia(hostEl, slide, options);
      
      case 'master':
        return renderMaster(hostEl, slide, options);
      
      default:
        // All other types use question renderer
        return renderQuestion(hostEl, slide, options);
    }
  };

  /**
   * Get renderer type for a slide type
   */
  SlideRenderer.getRendererType = function(type) {
    const t = String(type || '').trim().toLowerCase();
    return SPECIAL_TYPES[t] || 'question';
  };

  /**
   * Check if a slide type needs special renderer
   */
  SlideRenderer.isSpecialType = function(type) {
    const t = String(type || '').trim().toLowerCase();
    return t in SPECIAL_TYPES;
  };

  /**
   * Create a host element ID for a slide
   */
  SlideRenderer.createHostId = function(slideNumber, mode) {
    const m = mode || 'host';
    return `slideRenderer_${m}_${slideNumber}`;
  };

  /**
   * Utility functions exposed for external use
   */
  SlideRenderer.utils = {
    escapeHtml,
    normalizeOptions,
    renderMediaFromUrl
  };

  // Export
  window.SlideRenderer = SlideRenderer;
  
  console.log('[SlideRenderer] Module loaded');
})();
