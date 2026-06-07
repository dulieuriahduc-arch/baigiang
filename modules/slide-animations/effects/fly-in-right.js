(function () {
  'use strict';

  if (!window.SliAnimations || typeof window.SliAnimations.registerEffect !== 'function') return;

  window.SliAnimations.registerEffect({
    id: 'fly-in-right',
    label: 'Fly In Right',
    group: 'enter',
    defaultParams: {
      durationMs: 500,
      delayMs: 0,
      easing: 'cubic-bezier(0.2, 0.9, 0.2, 1)',
      distancePx: 100
    },
    play: function ({ node, baseTransform, durationMs, delayMs, easing, anim }) {
      let distancePx = 100;
      try {
        const v = Number(anim?.params?.distancePx);
        if (Number.isFinite(v)) distancePx = v;
      } catch {}

      const fromTf = `translateX(${Math.abs(distancePx)}px) ${baseTransform}`;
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
