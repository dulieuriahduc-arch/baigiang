(function () {
  'use strict';

  if (!window.SliAnimations || typeof window.SliAnimations.registerEffect !== 'function') return;

  window.SliAnimations.registerEffect({
    id: 'fade-in',
    label: 'Fade In',
    group: 'enter',
    defaultParams: {
      durationMs: 450,
      delayMs: 0,
      easing: 'ease-out'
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

      // Fallback: CSS transition
      try {
        node.style.opacity = '0';
        node.style.transition = `opacity ${durationMs}ms ${easing} ${delayMs}ms`;
        requestAnimationFrame(() => {
          node.style.opacity = '1';
        });
      } catch {}
      return null;
    }
  });
})();
