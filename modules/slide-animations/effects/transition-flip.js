(function () {
  'use strict';

  if (!window.SliAnimations || typeof window.SliAnimations.registerEffect !== 'function') return;

  window.SliAnimations.registerEffect({
    id: 'transition-flip',
    label: 'Flip Transition',
    group: 'transition',
    defaultParams: {
      durationMs: 500,
      delayMs: 0,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
      axis: 'y'
    },
    playExit: function ({ node, durationMs, easing, anim }) {
      let axis = 'y';
      try {
        const a = String(anim?.params?.axis || '').toLowerCase();
        if (a === 'x' || a === 'y') axis = a;
      } catch {}

      const rotateAxis = axis === 'x' ? 'rotateX' : 'rotateY';

      try {
        if (node && typeof node.animate === 'function') {
          node.style.transformStyle = 'preserve-3d';
          node.style.backfaceVisibility = 'hidden';
          return node.animate(
            [
              { opacity: 1, transform: `perspective(1000px) ${rotateAxis}(0deg)` },
              { opacity: 0, transform: `perspective(1000px) ${rotateAxis}(90deg)` }
            ],
            { duration: durationMs / 2, easing, fill: 'forwards' }
          );
        }
      } catch {}
      return null;
    },
    play: function ({ node, durationMs, delayMs, easing, anim }) {
      let axis = 'y';
      try {
        const a = String(anim?.params?.axis || '').toLowerCase();
        if (a === 'x' || a === 'y') axis = a;
      } catch {}

      const rotateAxis = axis === 'x' ? 'rotateX' : 'rotateY';

      try {
        if (node && typeof node.animate === 'function') {
          node.style.transformStyle = 'preserve-3d';
          node.style.backfaceVisibility = 'hidden';
          return node.animate(
            [
              { opacity: 0, transform: `perspective(1000px) ${rotateAxis}(-90deg)` },
              { opacity: 1, transform: `perspective(1000px) ${rotateAxis}(0deg)` }
            ],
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
