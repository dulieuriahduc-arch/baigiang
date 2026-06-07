/**
 * Visual Editor - Module Loader
 * Load tất cả các module của Visual Editor theo thứ tự đúng
 */
(function() {
  'use strict';

  const BASE_PATH = '/modules/visual-editor/';
  
  // Danh sách modules theo thứ tự load
  const MODULES = [
    // Core utilities
    've-utils.js',
    've-question-types.js',
    
    // Editor tools
    've-option-media.js',
    
    // Slide type editors
    've-editor-choice.js',
    've-editor-boolean.js',
    've-editor-sort.js',
    've-editor-poll.js',
    've-editor-essay.js',
    // TODO: Thêm các editor khác khi migrate
    // 've-editor-fill.js',
    // 've-editor-ghep.js',
    // 've-editor-mindmap.js',
    // 've-editor-master.js',
    // 've-editor-infor.js',
    // 've-editor-grade.js',
  ];

  let loadedCount = 0;

  function loadModule(src, callback) {
    const script = document.createElement('script');
    script.src = BASE_PATH + src;
    script.async = false;
    script.onload = () => {
      loadedCount++;
      console.log(`[VE] Loaded module: ${src} (${loadedCount}/${MODULES.length})`);
      if (callback) callback();
    };
    script.onerror = (err) => {
      console.error(`[VE] Failed to load module: ${src}`, err);
      if (callback) callback();
    };
    document.head.appendChild(script);
  }

  function loadAllModules(callback) {
    if (!MODULES.length) {
      if (callback) callback();
      return;
    }

    let idx = 0;
    function loadNext() {
      if (idx >= MODULES.length) {
        console.log('[VE] All modules loaded');
        if (callback) callback();
        return;
      }
      loadModule(MODULES[idx], () => {
        idx++;
        loadNext();
      });
    }
    loadNext();
  }

  // Auto-load on DOMContentLoaded or immediately if ready
  function init() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => loadAllModules());
    } else {
      loadAllModules();
    }
  }

  // Export
  window.VE_ModuleLoader = {
    loadAllModules,
    loadModule,
    MODULES,
    BASE_PATH
  };

  // Auto-init
  init();
})();
