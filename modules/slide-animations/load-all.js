(function () {
  'use strict';

  // Loads SlideInfor animation manager + default effects (non-ESM)
  // Expected usage:
  //   <script src="/modules/slide-animations/load-all.js"></script>

  const FLAG = '__sli_animations_loaded_v1';
  if (window[FLAG]) return;
  window[FLAG] = true;

  const scripts = [
    'animation-manager.js',
    // Hiệu ứng đối tượng (enter)
    'effects/fade-in.js',
    'effects/slide-in-left.js',
    'effects/zoom-in.js',
    'effects/bounce-in.js',
    'effects/fly-in-right.js',
    'effects/rotate-in.js',
    // Hiệu ứng trang (page)
    'effects/page-fade.js',
    'effects/page-slide.js',
    'effects/page-zoom.js',
    // Hiệu ứng chuyển trang (transition)
    'effects/transition-fade.js',
    'effects/transition-slide.js',
    'effects/transition-flip.js'
  ];

  const currentSrc = (document.currentScript && document.currentScript.src) ? document.currentScript.src : '';
  const baseUrl = new URL('./', new URL(currentSrc || document.baseURI));

  function loadAt(i) {
    if (i >= scripts.length) return;
    const rel = scripts[i];
    const url = new URL(rel, baseUrl).toString();

    const s = document.createElement('script');
    s.src = url;
    s.async = false;
    s.onload = () => loadAt(i + 1);
    s.onerror = () => {
      console.warn('[SliAnimations] Failed to load:', url);
      loadAt(i + 1);
    };
    document.head.appendChild(s);
  }

  loadAt(0);
})();
