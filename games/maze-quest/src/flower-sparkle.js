let _raf = 0;

export const FlowerSparkle = (() => {
  let ctx = null;
  let dpr = 1;
  let flowers = [];
  let sparks = [];
  let running = false;

  function resize(canvas) {
    if (!canvas || !ctx) return;
    dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(window.innerWidth || canvas.clientWidth || 1));
    const h = Math.max(1, Math.floor(window.innerHeight || canvas.clientHeight || 1));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function bloom(x, y, opts = {}) {
    if (!ctx) return;
    const petals = Number(opts.petals || 20);
    const radius = Number(opts.radius || 55);
    const color = String(opts.color || '255,190,255');
    const glow = Number(opts.glow || 35);
    const maxLife = Number.isFinite(Number(opts.maxLife)) ? Number(opts.maxLife) : 5;
    const sparkleRate = Number.isFinite(Number(opts.sparkleRate)) ? Number(opts.sparkleRate) : 0.4;

    flowers.push({
      x: Number(x) || 0,
      y: Number(y) || 0,
      petals: Math.max(6, Math.min(40, petals)),
      radius: Math.max(10, Math.min(140, radius)),
      color,
      glow: Math.max(0, Math.min(80, glow)),
      life: 0,
      maxLife,
      sparkleRate: Math.max(0, Math.min(1, sparkleRate)),
      angle: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() * 0.01 + 0.004)
    });
  }

  function createSpark(x, y, color) {
    sparks.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.6,
      life: 1,
      color
    });
  }

  function drawFlower(f) {
    const t = Math.min(f.life / 1.2, 1);
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.angle);

    for (let i = 0; i < f.petals; i++) {
      const a = (Math.PI * 2 / f.petals) * i;
      const r = f.radius * t;

      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(r * 0.4, r * 0.2, r * 0.8, 0, r, 0);
      ctx.bezierCurveTo(r * 0.8, 0, r * 0.4, -r * 0.2, 0, 0);
      ctx.closePath();

      ctx.fillStyle = `rgba(${f.color},${0.45})`;
      ctx.shadowBlur = f.glow;
      ctx.shadowColor = `rgba(${f.color},1)`;
      ctx.fill();
      ctx.restore();
    }

    // Center glow
    ctx.beginPath();
    ctx.arc(0, 0, 6 + 4 * t, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.shadowBlur = 20;
    ctx.fill();

    ctx.restore();
  }

  function step() {
    if (!running || !ctx) return;

    const canvas = ctx.canvas;
    const w = (window.innerWidth || canvas.clientWidth || 1);
    const h = (window.innerHeight || canvas.clientHeight || 1);

    ctx.clearRect(0, 0, w, h);

    for (const f of flowers) {
      f.life += 0.016;
      f.angle += f.rotSpeed;
      drawFlower(f);

      if (Math.random() < f.sparkleRate) {
        createSpark(f.x, f.y, f.color);
      }
    }

    for (const s of sparks) {
      s.x += s.vx;
      s.y += s.vy;
      s.life -= 0.02;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${s.color},${s.life})`;
      ctx.shadowBlur = 12;
      ctx.fill();
    }

    // Cull
    flowers = flowers.filter(f => f.life < f.maxLife);
    sparks = sparks.filter(s => s.life > 0);

    _raf = requestAnimationFrame(step);
  }

  function init(canvas) {
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    resize(canvas);

    const onResize = () => resize(canvas);
    window.addEventListener('resize', onResize);

    running = true;
    if (_raf) cancelAnimationFrame(_raf);
    _raf = requestAnimationFrame(step);

    return () => {
      try { window.removeEventListener('resize', onResize); } catch (_) {}
    };
  }

  function clear() {
    flowers = [];
    sparks = [];
    try {
      if (ctx) {
        const w = (window.innerWidth || ctx.canvas.clientWidth || 1);
        const h = (window.innerHeight || ctx.canvas.clientHeight || 1);
        ctx.clearRect(0, 0, w, h);
      }
    } catch (_) {}
  }

  function destroy() {
    running = false;
    if (_raf) cancelAnimationFrame(_raf);
    _raf = 0;
    clear();
    ctx = null;
  }

  return { init, bloom, clear, destroy };
})();
