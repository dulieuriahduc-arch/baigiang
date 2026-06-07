/**
 * Slide Renderers - Bundle Loader
 * Load tất cả các renderer modules cùng lúc
 * Sử dụng: <script src="/modules/slide-renderers/bundle.js"></script>
 */
(function() {
  'use strict';

  const BASE_PATH = '/modules/slide-renderers/';
  const MODULES_PATH = '/modules/';
  
  // Danh sách modules cần load theo thứ tự
  const MODULES = [
    { path: MODULES_PATH, file: 'option-image-helper.js' }, // Helper cho hình trong đáp án
    { path: MODULES_PATH, file: 'celebration-fireworks.js' }, // Hiệu ứng nổ màu khi chọn đáp án
    { path: BASE_PATH, file: 'utils.js' },      // Utils phải load trước
    { path: BASE_PATH, file: 'styles.js' },     // Styles
    { path: BASE_PATH, file: 'index.js' },      // Registry
    // Các renderers
    { path: BASE_PATH, file: 'choice.js' },
    { path: BASE_PATH, file: 'multiple.js' },
    { path: BASE_PATH, file: 'boolean.js' },
    { path: BASE_PATH, file: 'fill.js' },
    { path: BASE_PATH, file: 'fillkeotha.js' },
    { path: BASE_PATH, file: 'sort.js' },
    { path: BASE_PATH, file: 'sapxepcau.js' },
    { path: BASE_PATH, file: 'ghepnoi.js' },
    { path: BASE_PATH, file: 'ghephinh.js' },
    { path: BASE_PATH, file: 'essay.js' },
    { path: BASE_PATH, file: 'upload.js' },
    { path: BASE_PATH, file: 'quantam.js' },
    { path: BASE_PATH, file: 'binhchonsao.js' },
    { path: BASE_PATH, file: 'info.js' },
    { path: BASE_PATH, file: 'htmlpage.js' },
    { path: BASE_PATH, file: 'master.js' },
    { path: BASE_PATH, file: 'mastermedia.js' },
    { path: BASE_PATH, file: 'mindmap.js' },
    { path: BASE_PATH, file: 'peergrade.js' },
    { path: BASE_PATH, file: 'fallback.js' }   // Fallback cuối cùng
  ];

  // Load tuần tự
  async function loadModules() {
    console.log('[SlideRenderers] Loading bundle...');
    
    for (const mod of MODULES) {
      const src = (typeof mod === 'string') ? (BASE_PATH + mod) : (mod.path + mod.file);
      await loadScript(src);
    }
    
    console.log('[SlideRenderers] Bundle loaded. Types:', window.SlideRenderers?.listTypes?.().join(', '));
    
    // Dispatch ready event
    document.dispatchEvent(new CustomEvent('slide-renderers:ready'));
  }

  function loadScript(src) {
    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = src + '?v=' + Date.now();
      script.onload = () => resolve(true);
      script.onerror = () => {
        console.warn('[SlideRenderers] Failed to load:', src);
        resolve(false);
      };
      document.head.appendChild(script);
    });
  }

  // Auto load khi DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadModules);
  } else {
    loadModules();
  }
})();
