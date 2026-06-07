(function () {
  'use strict';

  if (!window.SliAnimations || typeof window.SliAnimations.registerEffect !== 'function') return;

  window.SliAnimations.registerEffect({
    id: 'page-zoom',
    label: 'Page Zoom',
    group: 'page',
    defaultParams: {
      durationMs: 400,
      delayMs: 0,
      easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
      startScale: 0.9
    },
    play: function ({ node, durationMs, delayMs, easing, anim }) {
      let startScale = 0.9;
      try {
        const v = Number(anim?.params?.startScale);
        if (Number.isFinite(v) && v > 0 && v < 2) startScale = v;
      } catch {}

      try {
        if (node && typeof node.animate === 'function') {
          return node.animate(
            [
              { opacity: 0, transform: `scale(${startScale})` },
              { opacity: 1, transform: 'scale(1)' }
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
