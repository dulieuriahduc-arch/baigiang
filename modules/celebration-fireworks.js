/* CelebrationFireworks
 * Lightweight fullscreen confetti/fireworks effect.
 * Runs locally on clients (student) to avoid server load.
 */

(function () {
  const Api = {};

  let canvas = null;
  let ctx = null;
  let raf = 0;
  let particles = [];
  let stopAt = 0;

  function ensureCanvas() {
    if (canvas && canvas.isConnected) return canvas;
    canvas = document.createElement('canvas');
    canvas.id = 'celebrationFxCanvas';
    canvas.style.position = 'fixed';
    canvas.style.left = '0';
    canvas.style.top = '0';
    canvas.style.width = '100vw';
    canvas.style.height = '100vh';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '99999';
    canvas.style.display = 'none';
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    return canvas;
  }

  function resize() {
    if (!canvas) return;
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function pickColor() {
    const colors = ['#f59e0b', '#22c55e', '#3b82f6', '#ef4444', '#a855f7', '#06b6d4', '#f97316', '#10b981'];
    return colors[(Math.random() * colors.length) | 0];
  }

  function spawnBurst(x, y, count) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(2.5, 7.5);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - rand(1, 4),
        g: rand(0.06, 0.12),
        r: rand(2, 4),
        w: rand(6, 12),
        h: rand(2, 4),
        rot: rand(0, Math.PI * 2),
        vr: rand(-0.18, 0.18),
        alpha: 1,
        fade: rand(0.006, 0.014),
        color: pickColor()
      });
    }
  }

  function spawnConfettiRain(count) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = 0; i < count; i++) {
      particles.push({
        x: rand(0, w),
        y: rand(-h * 0.2, 0),
        vx: rand(-1.5, 1.5),
        vy: rand(1.5, 4.5),
        g: rand(0.02, 0.06),
        r: rand(2, 4),
        w: rand(6, 12),
        h: rand(2, 4),
        rot: rand(0, Math.PI * 2),
        vr: rand(-0.12, 0.12),
        alpha: 1,
        fade: rand(0.002, 0.006),
        color: pickColor()
      });
    }
  }

  function step() {
    if (!ctx || !canvas) return;
    raf = requestAnimationFrame(step);

    const t = Date.now();
    const w = window.innerWidth;
    const h = window.innerHeight;

    ctx.clearRect(0, 0, w, h);

    // Occasional fireworks bursts
    if (t < stopAt && Math.random() < 0.08) {
      spawnBurst(rand(w * 0.15, w * 0.85), rand(h * 0.15, h * 0.45), (Math.random() < 0.4 ? 40 : 22));
    }

    const next = [];
    for (const p of particles) {
      p.vy += p.g;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.alpha -= p.fade;

      if (p.alpha <= 0) continue;
      if (p.y > h + 40) continue;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
      next.push(p);
    }
    particles = next;

    if (t >= stopAt && particles.length === 0) {
      Api.stop();
    }
  }

  Api.play = function (opts) {
    ensureCanvas();
    if (!canvas) return;

    const durationMs = Math.max(800, Math.min(12000, Number(opts?.durationMs || 4200)));

    stopAt = Date.now() + durationMs;
    particles = [];
    canvas.style.display = 'block';

    // Start with confetti rain
    spawnConfettiRain(220);

    if (!raf) raf = requestAnimationFrame(step);
  };

  Api.burstAt = function (x, y, opts) {
    ensureCanvas();
    if (!canvas) return;

    const count = Math.max(12, Math.min(120, Number(opts?.count || 40)));
    const durationMs = Math.max(500, Math.min(4000, Number(opts?.durationMs || 1200)));

    stopAt = Math.max(stopAt, Date.now() + durationMs);
    canvas.style.display = 'block';
    spawnBurst(Number(x) || (window.innerWidth / 2), Number(y) || (window.innerHeight / 2), count);

    if (!raf) raf = requestAnimationFrame(step);
  };

  Api.stop = function () {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    particles = [];
    if (canvas) canvas.style.display = 'none';
  };

  window.CelebrationFx = Api;
})();
