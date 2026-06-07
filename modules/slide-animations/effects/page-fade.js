(function () {
  'use strict';

  if (!window.SliAnimations || typeof window.SliAnimations.registerEffect !== 'function') return;

  window.SliAnimations.registerEffect({
    id: 'page-fade',
    label: 'Page Fade',
    group: 'page',
    defaultParams: {
      durationMs: 400,
      delayMs: 0,
      easing: 'ease-in-out'
    },
    play: function ({ node, durationMs, delayMs, easing }) {
      try {
        if (node && typeof node.animate === 'function') {
          return node.animate(
            [
              { opacity: 0 },
              { opacity: 1 }
            ],
            { duration: durationMs, delay: delayMs, easing, fill: 'both' }
          );
        }
      } catch {}

      // Fallback
      try {
        node.style.opacity = '0';
        node.style.transition = `opacity ${durationMs}ms ${easing} ${delayMs}ms`;
        requestAnimationFrame(() => { node.style.opacity = '1'; });
      } catch {}
      return null;
    }
  });
})();
