(function () {
  'use strict';

  if (!window.SliAnimations || typeof window.SliAnimations.registerEffect !== 'function') return;

  window.SliAnimations.registerEffect({
    id: 'page-slide',
    label: 'Page Slide',
    group: 'page',
    defaultParams: {
      durationMs: 450,
      delayMs: 0,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
      direction: 'left'
    },
    play: function ({ node, durationMs, delayMs, easing, anim }) {
      let direction = 'left';
      try {
        const d = String(anim?.params?.direction || '').toLowerCase();
        if (['left', 'right', 'up', 'down'].includes(d)) direction = d;
      } catch {}

      const distance = '100%';
      let fromTransform = '';
      switch (direction) {
        case 'right': fromTransform = `translateX(${distance})`; break;
        case 'up': fromTransform = `translateY(-${distance})`; break;
        case 'down': fromTransform = `translateY(${distance})`; break;
        default: fromTransform = `translateX(-${distance})`; break;
      }

      try {
        if (node && typeof node.animate === 'function') {
          return node.animate(
            [
              { opacity: 0.5, transform: fromTransform },
              { opacity: 1, transform: 'translate(0, 0)' }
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
