(function () {
  'use strict';

  if (!window.SliAnimations || typeof window.SliAnimations.registerEffect !== 'function') return;

  window.SliAnimations.registerEffect({
    id: 'transition-fade',
    label: 'Fade Transition',
    group: 'transition',
    defaultParams: {
      durationMs: 350,
      delayMs: 0,
      easing: 'ease-in-out'
    },
    // Transition có 2 pha: exit (old) và enter (new)
    playExit: function ({ node, durationMs, easing }) {
      try {
        if (node && typeof node.animate === 'function') {
          return node.animate(
            [{ opacity: 1 }, { opacity: 0 }],
            { duration: durationMs / 2, easing, fill: 'forwards' }
          );
        }
      } catch {}
      return null;
    },
    play: function ({ node, durationMs, delayMs, easing }) {
      try {
        if (node && typeof node.animate === 'function') {
          return node.animate(
            [{ opacity: 0 }, { opacity: 1 }],
            { duration: durationMs / 2, delay: delayMs + durationMs / 2, easing, fill: 'both' }
          );
        }
      } catch {}

      // Fallback
      try {
        node.style.opacity = '0';
        node.style.transition = `opacity ${durationMs / 2}ms ${easing} ${delayMs + durationMs / 2}ms`;
        requestAnimationFrame(() => { node.style.opacity = '1'; });
      } catch {}
      return null;
    }
  });
})();
