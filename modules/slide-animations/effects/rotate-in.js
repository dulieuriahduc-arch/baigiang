(function () {
  'use strict';

  if (!window.SliAnimations || typeof window.SliAnimations.registerEffect !== 'function') return;

  window.SliAnimations.registerEffect({
    id: 'rotate-in',
    label: 'Rotate In',
    group: 'enter',
    defaultParams: {
      durationMs: 550,
      delayMs: 0,
      easing: 'cubic-bezier(0.2, 0.9, 0.2, 1)',
      rotateDeg: -90
    },
    play: function ({ node, baseTransform, durationMs, delayMs, easing, anim }) {
      let rotateDeg = -90;
      try {
        const v = Number(anim?.params?.rotateDeg);
        if (Number.isFinite(v)) rotateDeg = v;
      } catch {}

      const fromTf = `rotate(${rotateDeg}deg) scale(0.8)`;
      const toTf = `${baseTransform}`;

      try {
        if (node && typeof node.animate === 'function') {
          return node.animate(
            [
              { opacity: 0, transform: fromTf, transformOrigin: 'center center' },
              { opacity: 1, transform: toTf, transformOrigin: 'center center' }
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
