let _styleInjected = false;

function ensureStyle() {
  if (_styleInjected) return;
  _styleInjected = true;

  const css = `
  .mq-explosion-particle{
    position: fixed;
    left: 0;
    top: 0;
    width: 10px;
    height: 10px;
    border-radius: 9999px;
    pointer-events: none;
    /* Keep below question modal (qmodal) so the question UI is always topmost. */
    z-index: 1200;
    opacity: 1;
    transform: translate(-50%, -50%) translate(0,0) scale(1);
    will-change: transform, opacity, filter;
    filter: drop-shadow(0 0 6px rgba(250,204,21,0.35));
  }

  .mq-explosion-flash{
    position: fixed;
    left: 0;
    top: 0;
    width: 42px;
    height: 42px;
    border-radius: 9999px;
    pointer-events: none;
    /* Keep below question modal (qmodal) so the question UI is always topmost. */
    z-index: 1200;
    opacity: 0.95;
    transform: translate(-50%, -50%) scale(0.65);
    will-change: transform, opacity, filter;
    background: radial-gradient(circle at 35% 35%, rgba(255,255,255,0.92), rgba(250,204,21,0.55) 45%, rgba(239,68,68,0.00) 72%);
    filter: blur(0.2px) drop-shadow(0 0 14px rgba(250,204,21,0.25));
    transition: transform 360ms ease-out, opacity 360ms ease-out;
  }
  `;

  const style = document.createElement('style');
  style.setAttribute('data-mq-explosion', '1');
  style.textContent = css;
  document.head.appendChild(style);
}

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function pick(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

export const Explosion = {
  show(x, y, opts = {}) {
    ensureStyle();

    const count = Math.max(6, Math.min(40, Number(opts.count ?? 18) || 18));
    const spread = Math.max(18, Math.min(160, Number(opts.spread ?? 86) || 86));
    const durationMs = Math.max(220, Math.min(1200, Number(opts.durationMs ?? 520) || 520));

    const colors = Array.isArray(opts.colors) && opts.colors.length
      ? opts.colors
      : [
        'rgba(239,68,68,0.95)',
        'rgba(250,204,21,0.95)',
        'rgba(248,113,113,0.90)',
        'rgba(253,186,116,0.90)',
        'rgba(226,232,240,0.90)'
      ];

    // Small flash burst
    try {
      const flash = document.createElement('div');
      flash.className = 'mq-explosion-flash';
      flash.style.left = `${x}px`;
      flash.style.top = `${y}px`;
      document.body.appendChild(flash);
      requestAnimationFrame(() => {
        flash.style.opacity = '0';
        flash.style.transform = 'translate(-50%, -50%) scale(1.35)';
      });
      window.setTimeout(() => {
        try { flash.remove(); } catch (_) {}
      }, durationMs + 80);
    } catch (_) {}

    const particles = [];
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'mq-explosion-particle';
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;

      const size = randRange(6, 14);
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;

      const base = pick(colors) || 'rgba(250,204,21,0.95)';
      el.style.background = `radial-gradient(circle at 35% 35%, rgba(255,255,255,0.9), ${base} 55%, rgba(0,0,0,0) 72%)`;

      const angle = randRange(0, Math.PI * 2);
      const dist = randRange(spread * 0.45, spread);
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;

      // Use transition per particle for natural variation
      const d = randRange(durationMs * 0.82, durationMs * 1.08);
      el.style.transition = `transform ${Math.floor(d)}ms cubic-bezier(0.2,0.8,0.2,1), opacity ${Math.floor(d)}ms ease-out, filter ${Math.floor(d)}ms ease-out`;

      document.body.appendChild(el);
      particles.push({ el, dx, dy });
    }

    requestAnimationFrame(() => {
      for (const p of particles) {
        try {
          const drift = randRange(-8, 8);
          p.el.style.opacity = '0';
          p.el.style.filter = 'drop-shadow(0 0 2px rgba(250,204,21,0.12))';
          p.el.style.transform = `translate(-50%, -50%) translate(${p.dx}px, ${p.dy + drift}px) scale(0.25)`;
        } catch (_) {}
      }
    });

    window.setTimeout(() => {
      for (const p of particles) {
        try { p.el.remove(); } catch (_) {}
      }
    }, durationMs + 120);
  }
};
