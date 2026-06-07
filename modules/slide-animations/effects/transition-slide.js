(function () {
  'use strict';

  if (!window.SliAnimations || typeof window.SliAnimations.registerEffect !== 'function') return;

  window.SliAnimations.registerEffect({
    id: 'transition-slide',
    label: 'Slide Transition',
    group: 'transition',
    defaultParams: {
      durationMs: 400,
      delayMs: 0,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
      direction: 'left'
    },
    playExit: function ({ node, durationMs, easing, anim }) {
      let direction = 'left';
      try {
        const d = String(anim?.params?.direction || '').toLowerCase();
        if (['left', 'right', 'up', 'down'].includes(d)) direction = d;
      } catch {}

      let toTransform = '';
      switch (direction) {
        case 'right': toTransform = 'translateX(100%)'; break;
        case 'up': toTransform = 'translateY(-100%)'; break;
        case 'down': toTransform = 'translateY(100%)'; break;
        default: toTransform = 'translateX(-100%)'; break;
      }

      try {
        if (node && typeof node.animate === 'function') {
          return node.animate(
            [
              { opacity: 1, transform: 'translate(0, 0)' },
              { opacity: 0.5, transform: toTransform }
            ],
            { duration: durationMs / 2, easing, fill: 'forwards' }
          );
        }
      } catch {}
      return null;
    },
    play: function ({ node, durationMs, delayMs, easing, anim }) {
      let direction = 'left';
      try {
        const d = String(anim?.params?.direction || '').toLowerCase();
        if (['left', 'right', 'up', 'down'].includes(d)) direction = d;
      } catch {}

      // Enter from opposite direction
      let fromTransform = '';
      switch (direction) {
        case 'right': fromTransform = 'translateX(-100%)'; break;
        case 'up': fromTransform = 'translateY(100%)'; break;
        case 'down': fromTransform = 'translateY(-100%)'; break;
        default: fromTransform = 'translateX(100%)'; break;
      }

      try {
        if (node && typeof node.animate === 'function') {
          return node.animate(
            [
              { opacity: 0.5, transform: fromTransform },
              { opacity: 1, transform: 'translate(0, 0)' }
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
