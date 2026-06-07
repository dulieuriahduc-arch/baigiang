(function () {
  function qs() {
    const out = {};
    try {
      const u = new URL(window.location.href);
      u.searchParams.forEach((v, k) => (out[k] = v));
    } catch {
      // ignore
    }
    return out;
  }

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  function fitCanvas(canvas, ctx) {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
    return { w: rect.width, h: rect.height, dpr };
  }

  function drawButton(ctx, cx, cy, r, pressed) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.closePath();

    const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.2, 0, 0, r);
    grad.addColorStop(0, pressed ? 'rgba(59,130,246,0.95)' : 'rgba(14,165,233,0.95)');
    grad.addColorStop(1, pressed ? 'rgba(29,78,216,0.95)' : 'rgba(3,105,161,0.95)');

    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '900 22px Segoe UI, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CLICK', 0, -2);

    ctx.restore();
  }

  function main() {
    const params = qs();
    const role = String(params.role || 'student');
    const masterSlideNumber = Number(params.master || 0) || 0;
    const autoStart = String(params.autostart || '') === '1';

    const canvas = document.getElementById('gameCanvas');
    const overlay = document.getElementById('overlay');
    const btnStart = document.getElementById('btnStart');
    const btnReset = document.getElementById('btnReset');

    const elScore = document.getElementById('scoreVal');
    const elTime = document.getElementById('timeVal');
    const elStatus = document.getElementById('statusText');

    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });

    // socket
    const socket = (window.io) ? window.io() : null;

    let state = {
      running: false,
      startedAt: 0,
      durationMs: 10000,
      score: 0,
      pressed: false,
      sentDone: false
    };

    function setUi() {
      elScore.textContent = String(state.score);
      const left = state.running
        ? Math.max(0, Math.ceil((state.durationMs - (nowMs() - state.startedAt)) / 1000))
        : Math.ceil(state.durationMs / 1000);
      elTime.textContent = String(left);
      elStatus.textContent = state.running
        ? 'Đang chạy…'
        : (state.sentDone ? 'Đã gửi điểm' : 'Sẵn sàng');
    }

    function start() {
      if (state.running) return;
      state.running = true;
      state.startedAt = nowMs();
      state.score = 0;
      state.sentDone = false;
      setUi();
      overlay.style.display = 'none';
    }

    function reset() {
      state.running = false;
      state.score = 0;
      state.sentDone = false;
      overlay.style.display = 'flex';
      setUi();
    }

    function finish() {
      if (!state.running) return;
      state.running = false;
      overlay.style.display = 'flex';

      if (socket && socket.connected && !state.sentDone) {
        socket.emit('masterWebGameSubmitScore', {
          masterSlideNumber,
          score: state.score,
          done: true
        });
        state.sentDone = true;
      }
      setUi();
    }

    function insideCircle(x, y, cx, cy, r) {
      const dx = x - cx;
      const dy = y - cy;
      return (dx * dx + dy * dy) <= (r * r);
    }

    function loop() {
      const { w, h } = fitCanvas(canvas, ctx);

      // bg
      ctx.fillStyle = '#08101f';
      ctx.fillRect(0, 0, w, h);

      // time + score ribbon
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(12, 12, w - 24, 42);
      ctx.strokeStyle = 'rgba(226,232,240,0.12)';
      ctx.strokeRect(12, 12, w - 24, 42);

      ctx.fillStyle = 'rgba(226,232,240,0.9)';
      ctx.font = '800 14px Segoe UI, Tahoma, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(`Điểm: ${state.score}`, 22, 33);

      const leftMs = state.running ? Math.max(0, state.durationMs - (nowMs() - state.startedAt)) : state.durationMs;
      const leftSec = Math.ceil(leftMs / 1000);
      ctx.textAlign = 'right';
      ctx.fillText(`Còn: ${leftSec}s`, w - 22, 33);

      const cx = w * 0.5;
      const cy = h * 0.58;
      const r = clamp(Math.min(w, h) * 0.16, 70, 150);

      drawButton(ctx, cx, cy, r, state.pressed);

      if (state.running && leftMs <= 0) {
        finish();
      }

      requestAnimationFrame(loop);
    }

    function pointerPos(ev) {
      const rect = canvas.getBoundingClientRect();
      const x = (ev.clientX - rect.left);
      const y = (ev.clientY - rect.top);
      return { x, y };
    }

    canvas.addEventListener('pointerdown', (ev) => {
      if (!state.running) return;
      const { x, y } = pointerPos(ev);
      const rect = canvas.getBoundingClientRect();
      const cx = rect.width * 0.5;
      const cy = rect.height * 0.58;
      const r = clamp(Math.min(rect.width, rect.height) * 0.16, 70, 150);
      if (insideCircle(x, y, cx, cy, r)) {
        state.pressed = true;
        state.score += 1;
        setUi();
      }
    });

    canvas.addEventListener('pointerup', () => {
      state.pressed = false;
    });
    canvas.addEventListener('pointercancel', () => {
      state.pressed = false;
    });

    if (btnStart) btnStart.addEventListener('click', start);
    if (btnReset) btnReset.addEventListener('click', reset);

    // Teacher iframe can also send postMessage to start/reset
    window.addEventListener('message', (ev) => {
      const msg = ev?.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'game:start') start();
      if (msg.type === 'game:reset') reset();
    });

    // Optional: show role badge
    const roleBadge = document.getElementById('roleBadge');
    if (roleBadge) {
      roleBadge.textContent = role === 'teacher' ? 'Teacher' : 'Student';
    }

    // Auto-hide overlay for teacher preview? Keep overlay.
    setUi();
    requestAnimationFrame(loop);

    if (autoStart) {
      // Start on next tick to ensure layout ready
      setTimeout(() => start(), 0);
    }

    // Send heartbeats / realtime score? (lightweight)
    if (socket) {
      socket.on('connect', () => {
        // noop
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', main);
  } else {
    main();
  }
})();
