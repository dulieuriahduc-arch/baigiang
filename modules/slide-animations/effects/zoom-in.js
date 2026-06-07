(function () {
  'use strict';

  if (!window.SliAnimations || typeof window.SliAnimations.registerEffect !== 'function') return;

  window.SliAnimations.registerEffect({
    id: 'zoom-in',
    label: 'Zoom In',
    group: 'enter',
    defaultParams: {
      durationMs: 480,
      delayMs: 0,
      easing: 'cubic-bezier(0.2, 0.9, 0.2, 1)',
      startScale: 0.85
    },
    play: function ({ node, baseTransform, durationMs, delayMs, easing, anim }) {
      let startScale = 0.85;
      try {
        const v = Number(anim?.params?.startScale);
        if (Number.isFinite(v)) startScale = v;
      } catch {}
      const fromTf = `scale(${startScale}) ${baseTransform}`;
      const toTf = `${baseTransform}`;

      try {
        if (node && typeof node.animate === 'function') {
          return node.animate(
            [
              { opacity: 0, transform: fromTf },
              { opacity: 1, transform: toTf }
            ],
            { duration: durationMs, delay: delayMs, easing, fill: 'both' }
          );
        }
      } catch {}

      // Fallback: fade only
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
