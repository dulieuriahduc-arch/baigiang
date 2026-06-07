(function () {
  'use strict';

  if (!window.SliAnimations || typeof window.SliAnimations.registerEffect !== 'function') return;

  window.SliAnimations.registerEffect({
    id: 'bounce-in',
    label: 'Bounce In',
    group: 'enter',
    defaultParams: {
      durationMs: 600,
      delayMs: 0,
      easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)'
    },
    play: function ({ node, baseTransform, durationMs, delayMs, easing }) {
      try {
        if (node && typeof node.animate === 'function') {
          return node.animate(
            [
              { opacity: 0, transform: `scale(0.3) ${baseTransform}`, offset: 0 },
              { opacity: 1, transform: `scale(1.05) ${baseTransform}`, offset: 0.5 },
              { opacity: 1, transform: `scale(0.95) ${baseTransform}`, offset: 0.7 },
              { opacity: 1, transform: `scale(1) ${baseTransform}`, offset: 1 }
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
