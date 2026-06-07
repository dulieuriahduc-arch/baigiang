// SliAnimations: registry + runtime player for SlideInfor element animations
// Non-ESM, global attach: window.SliAnimations

(function () {
  'use strict';

  const FLAG = '__sli_animations_manager_v1';
  if (window[FLAG]) return;
  window[FLAG] = true;

  const STYLE_ID = 'sli-anim-style-v1';

  /** @type {{effects: any[], byId: Record<string, any>}} */
  const state = {
    effects: [],
    byId: Object.create(null)
  };

  // slideNumber -> click-advance step (server-synced, best-effort)
  const syncStateBySlide = Object.create(null);

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      /* Keep animations from blocking interaction */
      .sli-el[data-sli-anim-playing="1"]{ will-change: transform, opacity; }
    `;
    document.head.appendChild(style);
  }

  function clamp(n, min, max) {
    const x = Number(n);
    if (!Number.isFinite(x)) return min;
    return Math.max(min, Math.min(max, x));
  }

  function normalizeGroup(g) {
    const s = String(g || '').trim();
    if (s === 'enter' || s === 'exit' || s === 'idle' || s === 'move' || s === 'page' || s === 'transition') return s;
    return '';
  }

  function normalizeAnim(a) {
    if (!a || typeof a !== 'object') return null;
    const type = String(a.type || '').trim();
    const group = normalizeGroup(a.group);
    if (!type || !group) return null;
    const params = (a.params && typeof a.params === 'object') ? a.params : {};
    return { type, group, params };
  }

  function normalizeTrigger(t) {
    const s = String(t || '').trim();
    return (s === 'click') ? 'click' : 'auto';
  }

  function ensureDesign(design) {
    try {
      if (window.SlideInfor && typeof window.SlideInfor.ensureDesign === 'function') {
        return window.SlideInfor.ensureDesign(design);
      }
    } catch {}
    return design;
  }

  function getPageElements(design, opts) {
    const d = ensureDesign(design);
    const pages = Array.isArray(d?.pages) ? d.pages : null;
    if (pages && pages.length) {
      let pageIndex = Number.isFinite(Number(opts?.pageIndex)) ? Number(opts.pageIndex) : Number(d?.activePage) || 0;
      pageIndex = clamp(pageIndex, 0, Math.max(0, pages.length - 1));
      const els = (pages[pageIndex] && Array.isArray(pages[pageIndex].elements)) ? pages[pageIndex].elements : [];
      return Array.isArray(els) ? els : [];
    }

    // Backward-compatible legacy designs
    const legacy = Array.isArray(d?.elements) ? d.elements : [];
    return Array.isArray(legacy) ? legacy : [];
  }

  function isPresentMode(opts) {
    const mode = String(opts?.mode || '');
    return mode === 'present' || mode === 'teacher' || mode === 'student';
  }

  function getBaseTransformFromEl(el, node) {
    const rot = Number(el?.rotate) || 0;
    const inline = node && node.style ? String(node.style.transform || '').trim() : '';
    return inline || `rotate(${rot}deg)`;
  }

  function playEffect(effect, { node, el, anim, opts, extraDelayMs }) {
    if (!effect || typeof effect.play !== 'function') return;
    if (!node || node.nodeType !== 1) return;

    const baseTransform = getBaseTransformFromEl(el, node);
    const params0 = (effect.defaultParams && typeof effect.defaultParams === 'object') ? effect.defaultParams : {};
    const params = Object.assign({}, params0, (anim?.params && typeof anim.params === 'object') ? anim.params : {});

    let durationMs = clamp(params.durationMs ?? params.duration ?? 450, 0, 20000);
    let delayMs = clamp(params.delayMs ?? params.delay ?? 0, 0, 20000);
    const extra = clamp(extraDelayMs ?? 0, 0, 600000);
    delayMs = clamp(delayMs + extra, 0, 600000);
    const easing = String(params.easing || 'ease-out');

    try { ensureStyle(); } catch {}

    // Mark playing (useful for debugging / perf)
    try { node.setAttribute('data-sli-anim-playing', '1'); } catch {}

    const ctx = {
      node,
      el,
      anim,
      opts,
      baseTransform,
      durationMs,
      delayMs,
      easing
    };

    let handle = null;
    try {
      handle = effect.play(ctx);
    } catch (e) {
      handle = null;
    }

    // If effect returns a Web Animations handle, clear marker when done.
    try {
      if (handle && typeof handle.finished?.then === 'function') {
        handle.finished.finally(() => {
          try { node.removeAttribute('data-sli-anim-playing'); } catch {}
        });
      } else {
        // Best-effort cleanup
        setTimeout(() => {
          try { node.removeAttribute('data-sli-anim-playing'); } catch {}
        }, Math.max(0, durationMs + delayMs + 50));
      }
    } catch {}

    return handle;
  }

  function buildEnterSteps(host, design, opts) {
    const els = getPageElements(design, opts);
    if (!els.length) return [];

    // Stable order: use animOrder (if set), fallback to z-index.
    const sorted = els.slice().sort((a, b) => {
      const ao = Number(a?.animOrder);
      const bo = Number(b?.animOrder);
      const aHas = Number.isFinite(ao);
      const bHas = Number.isFinite(bo);
      if (aHas && bHas && ao !== bo) return ao - bo;
      if (aHas && !bHas) return -1;
      if (!aHas && bHas) return 1;
      return (Number(a?.z) || 0) - (Number(b?.z) || 0);
    });

    const steps = [];
    sorted.forEach((el) => {
      if (!el || el.editorOnly) return;
      const id = String(el.id || '').trim();
      if (!id) return;
      const node = host.querySelector ? host.querySelector(`[data-el="${CSS.escape(id)}"]`) : null;
      if (!node) return;

      const anims = Array.isArray(el.animations) ? el.animations.map(normalizeAnim).filter(Boolean) : [];
      if (!anims.length) return;
      const enterAnims = anims.filter((a) => a.group === 'enter');
      if (!enterAnims.length) return;

      enterAnims.forEach((anim) => {
        const eff = state.byId[String(anim.type || '').trim()];
        if (!eff) return;
        const p = (anim.params && typeof anim.params === 'object') ? anim.params : {};
        const durationMs = clamp(p.durationMs ?? p.duration ?? 450, 0, 20000);
        const delayMs = clamp(p.delayMs ?? p.delay ?? 0, 0, 20000);
        const trigger = normalizeTrigger(p.trigger);
        steps.push({ node, el, anim, eff, trigger, durationMs, delayMs });
      });
    });

    return steps;
  }

  function getSlideNumberFromHostId(hostId) {
    const id = String(hostId || '');
    let m = id.match(/^sliTeacherHost(\d+)$/);
    if (!m) m = id.match(/^sliStudentHost(\d+)$/);
    // HTMLPage hosts
    if (!m) m = id.match(/^shpTeacherHost(\d+)$/);
    if (!m) m = id.match(/^shpStudentHost(\d+)$/);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isFinite(n) ? n : null;
  }

  function shouldIgnoreClickTarget(t) {
    const el = t && t.nodeType === 1 ? t : null;
    if (!el) return false;
    const tag = String(el.tagName || '').toLowerCase();
    if (tag === 'a' || tag === 'button' || tag === 'input' || tag === 'select' || tag === 'textarea') return true;
    if (el.isContentEditable) return true;
    return false;
  }

  function createController(host, design, opts) {
    const steps = buildEnterSteps(host, design, opts);

    // Pre-hide all elements that have enter animations so they only appear
    // when their animation is actually executed (especially for click-trigger).
    try {
      steps.forEach((s) => {
        if (!s || !s.node || s.node.nodeType !== 1) return;
        if (s.node.__sliAnimPrehidden) return;
        s.node.__sliAnimPrehidden = true;
        // Opacity-only prehide to avoid interfering with rotation/position.
        s.node.style.opacity = '0';
      });
    } catch {}

    const ctrl = {
      host,
      opts,
      design,
      steps,
      idx: 0,
      playing: false,
      waiting: false,
      stopped: false,
      _timer: null,
      _lastRunToken: 0,
      _syncedClickStep: 0,
      _clickCount: 0,
      stop() {
        this.stopped = true;
        this.waiting = false;
        this.playing = false;
        try { if (this._timer) clearTimeout(this._timer); } catch {}
        this._timer = null;
      },
      isWaiting() { return !!this.waiting && !this.stopped; },
      hasSteps() { return Array.isArray(this.steps) && this.steps.length > 0; },
      getClickStep() { return this._clickCount; },
      syncToClickStep(step) {
        const target = Number(step);
        const desired = Number.isFinite(target) && target > 0 ? Math.floor(target) : 0;
        this._syncedClickStep = desired;

        let clicksDone = 0;
        let cutIndex = 0;
        for (let i = 0; i < (this.steps ? this.steps.length : 0); i += 1) {
          const s = this.steps[i];
          if (!s || !s.node || s.node.nodeType !== 1) continue;

          if (s.trigger === 'click') {
            clicksDone += 1;
            if (clicksDone > desired) {
              // Dừng trước bước click này
              cutIndex = i;
              break;
            }
            // Reveal bước click này
            try { s.node.style.opacity = '1'; } catch {}
            cutIndex = i + 1;
          } else {
            // Bước auto: reveal nếu thuộc về click group đã qua
            if (clicksDone <= desired) {
              try { s.node.style.opacity = '1'; } catch {}
              cutIndex = i + 1;
            }
          }
        }

        this.idx = cutIndex;
        this.waiting = false;
        this.playing = false;
        try { if (this._timer) clearTimeout(this._timer); } catch {}
        this._timer = null;

        try { this._runNext(false); } catch {}
      },
      start(initialClickStep) {
        this.stop();
        this.stopped = false;
        this.idx = 0;
        this._lastRunToken += 1;
        this._clickCount = 0;

        const desired = Number(initialClickStep);
        if (Number.isFinite(desired) && desired > 0) {
          this._clickCount = desired;
          this.syncToClickStep(desired);
          return;
        }

        this._runNext(false);
      },
      advance() {
        if (this.stopped) return;
        if (this.playing) return;
        if (!this.waiting) return;
        this._clickCount += 1;
        this._runNext(true);
      },
      _runNext(fromClick) {
        if (this.stopped) return;
        this.waiting = false;
        this.playing = false;

        const step = this.steps && this.steps[this.idx];
        if (!step) return;

        // Nếu bước hiện tại là click-trigger và chưa click → dừng chờ
        if (step.trigger === 'click' && !fromClick) {
          this.waiting = true;
          return;
        }

        const token = this._lastRunToken;
        this.playing = true;

        // Thu thập tất cả các bước cần chạy trong lượt này:
        // - Bước hiện tại (trigger=click hoặc trigger=auto)
        // - Các bước tiếp theo liên tiếp có trigger=auto
        const stepsToRun = [step];
        let lookIdx = this.idx + 1;
        while (lookIdx < this.steps.length) {
          const nextStep = this.steps[lookIdx];
          if (!nextStep || nextStep.trigger === 'click') break;
          stepsToRun.push(nextStep);
          lookIdx += 1;
        }

        // Chạy tất cả các bước trong nhóm này (parallel với delay riêng của mỗi bước)
        let maxWaitMs = 0;
        stepsToRun.forEach((s, i) => {
          // Tính extra delay dựa vào thứ tự trong nhóm nếu không có delay riêng
          const extraDelayMs = 0;
          playEffect(s.eff, {
            node: s.node,
            el: s.el,
            anim: s.anim,
            opts: this.opts,
            extraDelayMs: extraDelayMs
          });
          const waitMs = Math.max(0, Number(s.delayMs || 0) + Number(s.durationMs || 0) + 50);
          if (waitMs > maxWaitMs) maxWaitMs = waitMs;
        });

        // Cập nhật index để nhảy qua tất cả các bước đã chạy
        this.idx = lookIdx;

        const done = () => {
          if (this.stopped) return;
          if (this._lastRunToken !== token) return;
          this.playing = false;
          this._runNext(false);
        };

        // Đợi thời gian dài nhất trong nhóm rồi tiếp tục
        this._timer = setTimeout(done, maxWaitMs);
      }
    };
    return ctrl;
  }

  function bindAdvanceControls(host, ctrl) {
    if (!host || host.__sliAnimAdvanceBound) return;
    host.__sliAnimAdvanceBound = true;

    // Helper: advance animation and sync to students
    function doAdvance(source) {
      let consumed = false;
      try {
        const currentCtrl = host.__sliAnimCtrl;
        if (!currentCtrl) return false;
        if (!currentCtrl.isWaiting()) return false;
        currentCtrl.advance();
        consumed = true;
      } catch {}

      // Best-effort sync teacher -> students
      if (consumed) {
        try {
          const socket = (typeof window !== 'undefined' ? window.socket : null);
          if (!socket || typeof socket.emit !== 'function') return consumed;
          const hid = String(host.id || '');
          const isTeacher = hid.startsWith('sliTeacherHost') || hid.startsWith('shpTeacherHost');
          if (!isTeacher) return consumed;
          const slideNumber = getSlideNumberFromHostId(hid);
          const currentCtrl = host.__sliAnimCtrl;
          const clickStep = currentCtrl && typeof currentCtrl.getClickStep === 'function' ? currentCtrl.getClickStep() : 0;
          socket.emit('slideinfor:anim:advance', { slideNumber, step: clickStep, ts: Date.now() });
        } catch {}
      }
      return consumed;
    }

    // Expose advance helper on host for external triggers (actions)
    host.__sliAnimAdvance = doAdvance;

    // Local click -> advance
    host.addEventListener('click', (ev) => {
      try {
        if (shouldIgnoreClickTarget(ev?.target)) return;
      } catch {}
      const consumed = doAdvance('click');
      if (consumed) {
        try { ev.preventDefault(); } catch {}
        try { ev.stopPropagation(); } catch {}
      }
    }, { passive: false });

    // Keyboard: Arrow keys and Space -> advance
    function onKeyDown(ev) {
      try {
        const key = String(ev?.key || '');
        const validKeys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', ' ', 'Space', 'Enter'];
        if (!validKeys.includes(key)) return;
        
        // Ignore if focus is on input/textarea/contenteditable
        const active = document.activeElement;
        if (active) {
          const tag = String(active.tagName || '').toLowerCase();
          if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
          if (active.isContentEditable) return;
        }

        // Only advance for ArrowRight, ArrowDown, Space, Enter (forward keys)
        const forwardKeys = ['ArrowRight', 'ArrowDown', ' ', 'Space', 'Enter'];
        if (!forwardKeys.includes(key)) return;

        const consumed = doAdvance('keyboard');
        if (consumed) {
          try { ev.preventDefault(); } catch {}
          try { ev.stopPropagation(); } catch {}
        }
      } catch {}
    }

    // Bind keyboard to document (once per host)
    if (!host.__sliAnimKeyBound) {
      host.__sliAnimKeyBound = true;
      document.addEventListener('keydown', onKeyDown, { passive: false });
    }

    // Remote advance/sync (student side)
    try {
      const socket = (typeof window !== 'undefined' ? window.socket : null);
      if (socket && typeof socket.on === 'function' && !socket.__sliAnimAdvanceListener) {
        socket.__sliAnimAdvanceListener = true;
        socket.on('slideinfor:anim:advance', (payload) => {
          try {
            const slideNumber = payload?.slideNumber;
            const step = payload?.step;
            if (slideNumber != null && step != null) {
              const n = Number(step);
              if (Number.isFinite(n) && n >= 0) syncStateBySlide[String(slideNumber)] = n;
            }
            // Query both SlideInfor and HTMLPage hosts
            const hosts = document.querySelectorAll ? document.querySelectorAll('[id^="sliStudentHost"], [id^="shpStudentHost"]') : [];
            Array.from(hosts || []).forEach((h) => {
              const sn = getSlideNumberFromHostId(h?.id);
              if (sn == null || slideNumber == null) return;
              if (Number(sn) !== Number(slideNumber)) return;
              const c = h.__sliAnimCtrl;
              if (c && typeof c.advance === 'function' && c.isWaiting()) c.advance();
            });
          } catch {}
        });

        socket.on('slideinfor:anim:sync', (payload) => {
          try {
            const slideNumber = payload?.slideNumber;
            const step = payload?.step;
            if (slideNumber == null) return;
            const n = Number(step);
            if (Number.isFinite(n) && n >= 0) syncStateBySlide[String(slideNumber)] = n;

            // Query both SlideInfor and HTMLPage hosts
            const hosts = document.querySelectorAll ? document.querySelectorAll('[id^="sliStudentHost"], [id^="shpStudentHost"]') : [];
            Array.from(hosts || []).forEach((h) => {
              const sn = getSlideNumberFromHostId(h?.id);
              if (sn == null) return;
              if (Number(sn) !== Number(slideNumber)) return;
              const c = h.__sliAnimCtrl;
              if (c && typeof c.syncToClickStep === 'function') c.syncToClickStep(n);
            });
          } catch {}
        });
      }
    } catch {}
  }

  function clearPrehiddenInHost(host) {
    if (!host || host.nodeType !== 1) return;
    try {
      const nodes = host.querySelectorAll ? host.querySelectorAll('[data-el]') : [];
      Array.from(nodes || []).forEach((n) => {
        if (!n || n.nodeType !== 1) return;
        if (!n.__sliAnimPrehidden) return;
        try { n.style.opacity = ''; } catch {}
        try { delete n.__sliAnimPrehidden; } catch { n.__sliAnimPrehidden = false; }
      });
    } catch {}
  }

  function applyToHost(host, design, opts) {
    if (!host || host.nodeType !== 1) return;
    if (!isPresentMode(opts)) return;

    // Reset any previous pre-hide so changes in config don't leave elements invisible.
    clearPrehiddenInHost(host);

    const ctrl = createController(host, design, opts);
    host.__sliAnimCtrl = ctrl;
    bindAdvanceControls(host, ctrl);

    if (!ctrl.hasSteps()) return;

    let initialStep = 0;
    try {
      const slideNumber = getSlideNumberFromHostId(host.id);
      if (slideNumber != null) {
        const v = Number(syncStateBySlide[String(slideNumber)]);
        if (Number.isFinite(v) && v > 0) initialStep = Math.floor(v);
      }
    } catch {}

    ctrl.start(initialStep);
  }

  function registerEffect(effect) {
    const e = (effect && typeof effect === 'object') ? effect : null;
    const id = String(e?.id || '').trim();
    const label = String(e?.label || id).trim();
    const group = normalizeGroup(e?.group);
    if (!id || !label || !group) return;
    if (state.byId[id]) return;
    if (typeof e.play !== 'function') return;

    const normalized = Object.assign({}, e, { id, label, group });
    state.byId[id] = normalized;
    state.effects.push(normalized);

    try {
      window.dispatchEvent(new CustomEvent('sli-animations-changed', { detail: { id } }));
    } catch {
      try { window.dispatchEvent(new Event('sli-animations-changed')); } catch {}
    }
  }

  function listEffects(filter) {
    const group = normalizeGroup(filter?.group);
    const out = state.effects.slice();
    return out
      .filter((e) => !group || e.group === group)
      .sort((a, b) => String(a.label || '').localeCompare(String(b.label || '')))
      .map((e) => ({ id: e.id, label: e.label, group: e.group }));
  }

  // Preview hiệu ứng trên node DOM (dùng trong editor)
  function previewEffect(effectId, node, el) {
    if (!node || node.nodeType !== 1) return;
    const id = String(effectId || '').trim();
    if (!id) return;
    const effect = state.byId[id];
    if (!effect) return;

    // Tạo animation giả để preview
    const anim = {
      type: id,
      group: 'enter',
      params: { durationMs: 450, delayMs: 0 }
    };

    playEffect(effect, {
      node,
      el: el || {},
      anim,
      opts: {},
      extraDelayMs: 0
    });
  }

  // Advance animation từ bên ngoài (dùng cho action trigger)
  // host: DOM element của slide host, hoặc null để tìm host đang active
  function advanceAnimation(host) {
    let targetHost = host;
    
    // Nếu không truyền host, tìm host đang visible/active
    if (!targetHost) {
      try {
        const hosts = document.querySelectorAll('[id^="sliTeacherHost"], [id^="shpTeacherHost"], [id^="sliStudentHost"], [id^="shpStudentHost"]');
        for (const h of Array.from(hosts || [])) {
          if (h && h.__sliAnimCtrl && h.offsetParent !== null) {
            targetHost = h;
            break;
          }
        }
      } catch {}
    }
    
    if (!targetHost) return false;
    
    // Sử dụng helper đã bind trên host
    if (typeof targetHost.__sliAnimAdvance === 'function') {
      return targetHost.__sliAnimAdvance('action');
    }
    
    // Fallback: gọi trực tiếp
    try {
      const ctrl = targetHost.__sliAnimCtrl;
      if (ctrl && typeof ctrl.advance === 'function' && ctrl.isWaiting()) {
        ctrl.advance();
        return true;
      }
    } catch {}
    
    return false;
  }

  // Global API
  window.SliAnimations = {
    registerEffect,
    listEffects,
    applyToHost,
    previewEffect,
    advanceAnimation
  };

  // Auto-mount on SlideInforPresent re-renders
  window.addEventListener('sli:rendered', (ev) => {
    try {
      const detail = ev?.detail || null;
      const host = detail?.host;
      const design = detail?.design;
      const opts = detail?.opts || null;
      applyToHost(host, design, opts);
    } catch {}
  });
})();
