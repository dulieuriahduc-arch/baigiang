// SlideTransition: registry + runtime helper for slide change transitions (teacher & student)
// Usage:
//  - window.SlideTransition.setEffect('fade' | 'slide' | 'zoom' | ...)
//  - Teacher: call setNavHint({from,to}) before re-render, then animateTeacherOverlay after render.
//  - Student: call animateStudent(toEl, {fromIndex,toIndex}) after toggling .active.

(function () {
  'use strict';

  const SlideTransition = {};

  const STYLE_ID = 'sli-slide-transition-style-v1';
  const LS_EFFECT_KEY = 'sli.slideTransition.effect';

  const DEFAULT_EFFECT = 'none';

  const effects = Object.create(null);

  // A short-lived hint so teacher rendering (which rebuilds DOM) knows whether
  // the current re-render is a slide navigation.
  let navHint = null; // { from, to, ts }

  function nowMs() {
    return Date.now();
  }

  function clamp(n, min, max) {
    const x = Number(n);
    if (!Number.isFinite(x)) return min;
    return Math.max(min, Math.min(max, x));
  }

  function safeCall(fn) {
    try { return fn(); } catch (_) { return undefined; }
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      /* Teacher slide-detail overlay transitions */
      .stm-root{ position:relative; overflow:hidden; }
      .stm-root .stm-old{ position:absolute; inset:0; pointer-events:none; z-index:5; }
      .stm-root .stm-new{ position:relative; z-index:1; }

      .stm-root{ --stm-dur: 260ms; --stm-ease: ease; }

      @keyframes stmFadeIn { from { opacity: 0; } to { opacity: 1; } }
      @keyframes stmFadeOut { from { opacity: 1; } to { opacity: 0; } }

      @keyframes stmSlideInRight { from { transform: translateX(36px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
      @keyframes stmSlideOutLeft { from { transform: translateX(0); opacity: 1; } to { transform: translateX(-36px); opacity: 0; } }

      @keyframes stmSlideInLeft { from { transform: translateX(-36px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
      @keyframes stmSlideOutRight { from { transform: translateX(0); opacity: 1; } to { transform: translateX(36px); opacity: 0; } }

      @keyframes stmZoomIn { from { transform: scale(0.985); opacity: 0; } to { transform: scale(1); opacity: 1; } }
      @keyframes stmZoomOut { from { transform: scale(1); opacity: 1; } to { transform: scale(1.01); opacity: 0; } }

      .stm-root.stm-running[data-stm-effect="fade"] .stm-new{ animation: stmFadeIn var(--stm-dur) var(--stm-ease) both; }
      .stm-root.stm-running[data-stm-effect="fade"] .stm-old{ animation: stmFadeOut var(--stm-dur) var(--stm-ease) both; }

      .stm-root.stm-running[data-stm-effect="slide"][data-stm-dir="next"] .stm-new{ animation: stmSlideInRight var(--stm-dur) var(--stm-ease) both; }
      .stm-root.stm-running[data-stm-effect="slide"][data-stm-dir="next"] .stm-old{ animation: stmSlideOutLeft var(--stm-dur) var(--stm-ease) both; }

      .stm-root.stm-running[data-stm-effect="slide"][data-stm-dir="prev"] .stm-new{ animation: stmSlideInLeft var(--stm-dur) var(--stm-ease) both; }
      .stm-root.stm-running[data-stm-effect="slide"][data-stm-dir="prev"] .stm-old{ animation: stmSlideOutRight var(--stm-dur) var(--stm-ease) both; }

      .stm-root.stm-running[data-stm-effect="zoom"] .stm-new{ animation: stmZoomIn var(--stm-dur) var(--stm-ease) both; }
      .stm-root.stm-running[data-stm-effect="zoom"] .stm-old{ animation: stmZoomOut var(--stm-dur) var(--stm-ease) both; }
    `;
    document.head.appendChild(style);
  }

  function getStoredEffect() {
    try {
      const v = localStorage.getItem(LS_EFFECT_KEY);
      return v ? String(v) : '';
    } catch (_) {
      return '';
    }
  }

  function setStoredEffect(effectId) {
    try {
      localStorage.setItem(LS_EFFECT_KEY, String(effectId || ''));
    } catch (_) {}
  }

  function getEffectId() {
    const stored = getStoredEffect();
    const id = stored || DEFAULT_EFFECT;
    return effects[id] ? id : DEFAULT_EFFECT;
  }

  function registerEffect(effectId, def) {
    const id = String(effectId || '').trim();
    if (!id) return;
    effects[id] = Object.assign({
      id,
      label: id,
      durationMs: 260,
      teacherEffect: null,
      // studentEnterClass: (dir) => 'transition-fadeIn'
      studentEnterClass: null
    }, def || {});
  }

  function listEffects() {
    return Object.keys(effects).map((k) => effects[k]).filter(Boolean);
  }

  function setEffect(effectId) {
    const id = String(effectId || '').trim();
    if (!id || !effects[id]) {
      setStoredEffect(DEFAULT_EFFECT);
      return DEFAULT_EFFECT;
    }
    setStoredEffect(id);
    return id;
  }

  function setNavHint(h) {
    const from = Number(h && h.from);
    const to = Number(h && h.to);
    if (!Number.isFinite(from) || !Number.isFinite(to)) {
      navHint = null;
      return;
    }
    navHint = { from, to, ts: nowMs() };
  }

  function consumeNavHint() {
    const h = navHint;
    navHint = null;
    if (!h) return null;
    // Expire quickly to avoid animating unrelated re-renders.
    if (nowMs() - Number(h.ts || 0) > 2500) return null;
    return h;
  }

  function stripIds(rootEl) {
    if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return;
    try {
      if (rootEl.id) rootEl.removeAttribute('id');
    } catch (_) {}
    let nodes = [];
    try { nodes = Array.from(rootEl.querySelectorAll('[id]')); } catch (_) { nodes = []; }
    for (const n of nodes) {
      try { n.removeAttribute('id'); } catch (_) {}
    }
  }

  function animateTeacherOverlay(containerEl, oldViewportEl, meta) {
    if (!containerEl || !oldViewportEl) return;

    const hint = meta && typeof meta === 'object' ? meta : null;
    const from = Number(hint && hint.from);
    const to = Number(hint && hint.to);
    if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return;

    const effectId = getEffectId();
    const def = effects[effectId] || effects[DEFAULT_EFFECT];
    const teacherEffect = String(def.teacherEffect || 'none');
    if (!teacherEffect || teacherEffect === 'none') return;

    ensureStyle();

    const newViewport = containerEl.querySelector('.teacher-slide-viewport');
    if (!newViewport) return;

    // Avoid duplicate IDs while overlaying old content.
    stripIds(oldViewportEl);

    const dir = (to > from) ? 'next' : 'prev';

    containerEl.classList.add('stm-root');
    containerEl.dataset.stmEffect = teacherEffect;
    containerEl.dataset.stmDir = dir;

    // Mark new viewport; old will be absolutely positioned on top.
    newViewport.classList.add('stm-new');
    oldViewportEl.classList.add('stm-old');

    // Ensure old viewport covers the same box.
    try {
      oldViewportEl.style.position = 'absolute';
      oldViewportEl.style.inset = '0';
      oldViewportEl.style.margin = '0';
      oldViewportEl.style.pointerEvents = 'none';
    } catch (_) {}

    // Append old viewport as overlay.
    try { containerEl.appendChild(oldViewportEl); } catch (_) { return; }

    const durationMs = clamp(def.durationMs, 80, 1200);
    try {
      containerEl.style.setProperty('--stm-dur', `${durationMs}ms`);
    } catch (_) {}

    // Start animation on next frame.
    requestAnimationFrame(() => {
      containerEl.classList.add('stm-running');
    });

    const cleanup = () => {
      try { containerEl.classList.remove('stm-running'); } catch (_) {}
      try { delete containerEl.dataset.stmEffect; } catch (_) {}
      try { delete containerEl.dataset.stmDir; } catch (_) {}
      try { newViewport.classList.remove('stm-new'); } catch (_) {}
      try {
        if (oldViewportEl && oldViewportEl.parentElement === containerEl) containerEl.removeChild(oldViewportEl);
      } catch (_) {}
      try { containerEl.style.removeProperty('--stm-dur'); } catch (_) {}
      // Keep stm-root on container; it's harmless and stabilizes layout.
    };

    // Use timeout (reliable across nested animations/iframes).
    setTimeout(cleanup, durationMs + 50);
  }

  function animateStudent(toSlideEl, opts) {
    if (!toSlideEl) return;

    const effectId = getEffectId();
    const def = effects[effectId] || effects[DEFAULT_EFFECT];

    const fromIndex = Number(opts && opts.fromIndex);
    const toIndex = Number(opts && opts.toIndex);
    const dir = (Number.isFinite(fromIndex) && Number.isFinite(toIndex) && toIndex !== fromIndex)
      ? (toIndex > fromIndex ? 'next' : 'prev')
      : 'next';

    const clsFn = def.studentEnterClass;
    const cls = (typeof clsFn === 'function') ? String(clsFn(dir) || '') : '';
    if (!cls) return;

    // Remove any previous transition-* classes we know about.
    try {
      for (const e of listEffects()) {
        if (typeof e.studentEnterClass === 'function') {
          const c1 = String(e.studentEnterClass('next') || '');
          const c2 = String(e.studentEnterClass('prev') || '');
          if (c1) toSlideEl.classList.remove(c1);
          if (c2) toSlideEl.classList.remove(c2);
        }
      }
    } catch (_) {}

    // Apply and remove after animation completes.
    try { toSlideEl.classList.add(cls); } catch (_) {}

    const cleanup = () => {
      try { toSlideEl.classList.remove(cls); } catch (_) {}
      try { toSlideEl.removeEventListener('animationend', onEnd); } catch (_) {}
    };

    const onEnd = (ev) => {
      if (!ev || ev.target !== toSlideEl) return;
      cleanup();
    };

    try { toSlideEl.addEventListener('animationend', onEnd); } catch (_) {}
    // Fallback timeout.
    setTimeout(cleanup, clamp(def.durationMs, 80, 2000) + 80);
  }

  // Built-in effects
  registerEffect('none', {
    label: 'Không hiệu ứng',
    durationMs: 0,
    teacherEffect: 'none',
    studentEnterClass: null
  });

  registerEffect('fade', {
    label: 'Mờ dần',
    durationMs: 260,
    teacherEffect: 'fade',
    studentEnterClass: () => 'transition-fadeIn'
  });

  registerEffect('slide', {
    label: 'Trượt ngang',
    durationMs: 280,
    teacherEffect: 'slide',
    studentEnterClass: (dir) => (dir === 'prev' ? 'transition-slideInLeft' : 'transition-slideInRight')
  });

  registerEffect('zoom', {
    label: 'Phóng to nhẹ',
    durationMs: 260,
    teacherEffect: 'zoom',
    studentEnterClass: () => 'transition-zoomIn'
  });

  // Public API
  SlideTransition.registerEffect = registerEffect;
  SlideTransition.listEffects = listEffects;
  SlideTransition.getEffect = getEffectId;
  SlideTransition.setEffect = setEffect;

  SlideTransition.renderHtml = function (containerId) {
    const current = getEffectId();
    const items = listEffects();
    const optionsHtml = items.map((e) => {
      const id = String(e && e.id || '').trim();
      if (!id) return '';
      const label = String(e && e.label || id);
      return `<option value="${id}" ${id === current ? 'selected' : ''}>${label}</option>`;
    }).join('');

    return `
      <div style="padding: 14px; background: #f8f9fa; border-radius: 8px; border: 1px solid #e2e8f0; margin-top: 10px;">
        <div style="font-size: 12px; color:#475569; font-weight:900; margin-bottom:10px;">🎞️ Slide transition</div>

        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end;">
          <div style="flex:1; min-width:220px;">
            <div style="font-size: 12px; color:#475569; font-weight:800; margin-bottom:6px;">Hiệu ứng</div>
            <select id="${containerId}_effect" style="width:100%; padding:8px 10px; border-radius:8px; border:1px solid #cbd5e1; background:#fff; font-weight:800;">
              ${optionsHtml}
            </select>
          </div>
        </div>

        <div style="margin-top:10px; font-size:12px; color:#64748b; font-weight:700;">Áp dụng ngay khi chuyển slide.</div>
      </div>
    `;
  };

  SlideTransition.mount = function (containerId, opts) {
    const host = document.getElementById(containerId);
    if (!host) return;
    host.innerHTML = SlideTransition.renderHtml(containerId);

    const socket = (opts && opts.socket) || (typeof window !== 'undefined' ? window.socket : null);

    function emitToServer(effectId) {
      try {
        if (socket && typeof socket.emit === 'function') {
          socket.emit('setSlideTransition', { effectId: String(effectId || '') });
        }
      } catch (_) {}
    }

    const sel = document.getElementById(`${containerId}_effect`);
    const applyFromUi = (shouldEmit) => {
      const next = sel ? String(sel.value || DEFAULT_EFFECT) : DEFAULT_EFFECT;
      const applied = setEffect(next);
      SlideTransition._state = { effect: applied };
      if (shouldEmit) emitToServer(applied);
    };

    if (sel) sel.addEventListener('change', () => applyFromUi(true));
    // Emit once on mount so late-joining students get current teacher preference.
    applyFromUi(true);
  };

  SlideTransition.setNavHint = setNavHint;
  SlideTransition.consumeNavHint = consumeNavHint;

  SlideTransition.animateTeacherOverlay = animateTeacherOverlay;
  SlideTransition.animateStudent = animateStudent;

  window.SlideTransition = SlideTransition;
})();
