(function () {
  const stateBySlide = {}; // { [slideNumber]: { deltaPx, color, bold, italic, underline } }

  const DEFAULT_STATE = {
    deltaPx: 0,
    color: '',
    bold: false,
    italic: false,
    underline: false
  };

  function clamp(n, a, b) {
    return Math.min(b, Math.max(a, n));
  }

  function getSlideNumber(getter) {
    try {
      const n = getter ? getter() : window.selectedSlide;
      const nn = Number(n);
      return Number.isFinite(nn) ? nn : null;
    } catch {
      return null;
    }
  }

  function getOrInitState(slideNumber) {
    const key = String(slideNumber);
    if (!stateBySlide[key]) stateBySlide[key] = { ...DEFAULT_STATE };
    return stateBySlide[key];
  }

  function isStylableTextElement(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = String(el.tagName || '').toUpperCase();

    // Skip controls/media
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return false;
    if (tag === 'IMG' || tag === 'VIDEO' || tag === 'AUDIO' || tag === 'IFRAME' || tag === 'CANVAS') return false;
    if (tag === 'SVG' || tag === 'PATH') return false;

    // Skip known UI wrappers
    const cls = String(el.className || '');
    if (cls.includes('pill-btn')) return false;
    if (cls.includes('file-viewer')) return false;

    return true;
  }

  function collectElements(root) {
    const out = [];
    if (!root) return out;
    // include root itself for global style
    out.push(root);
    root.querySelectorAll('*').forEach((el) => out.push(el));
    return out;
  }

  function applyFontDeltaPx(root, deltaPx) {
    if (!root) return;
    const delta = Number(deltaPx) || 0;
    if (!delta) return;

    const els = collectElements(root);
    els.forEach((el) => {
      if (!isStylableTextElement(el)) return;
      const ds = el.dataset || {};

      let base = ds.stsFs0;
      if (!base) {
        try {
          const cs = window.getComputedStyle(el);
          const fs = parseFloat(cs.fontSize || '');
          if (Number.isFinite(fs) && fs > 0) {
            base = String(fs);
            ds.stsFs0 = base;
          }
        } catch {
          // ignore
        }
      }

      const baseNum = Number(base);
      if (!Number.isFinite(baseNum) || baseNum <= 0) return;
      const next = clamp(baseNum + delta, 8, 200);
      el.style.fontSize = `${next}px`;
      ds.stsApplied = '1';
    });
  }

  function applyColor(root, color) {
    if (!root) return;
    const c = String(color || '').trim();
    if (!c) return;

    const els = collectElements(root);
    els.forEach((el) => {
      if (!isStylableTextElement(el)) return;
      el.style.color = c;
      if (el.dataset) el.dataset.stsApplied = '1';
    });
  }

  function applyTextStyles(root, st) {
    if (!root) return;

    // Apply to root scope; inherited by most elements
    root.style.fontWeight = st.bold ? '700' : '';
    root.style.fontStyle = st.italic ? 'italic' : '';
    root.style.textDecoration = st.underline ? 'underline' : '';
  }

  function clearApplied(root) {
    if (!root) return;
    const els = collectElements(root);
    els.forEach((el) => {
      if (!el || el.nodeType !== 1) return;
      if (!el.dataset || el.dataset.stsApplied !== '1') return;

      // Only clear what we set
      try {
        el.style.fontSize = '';
        el.style.color = '';
      } catch {
        // ignore
      }

      try {
        delete el.dataset.stsApplied;
        delete el.dataset.stsFs0;
      } catch {
        // ignore
      }
    });

    // Also clear root-level text styles
    try {
      root.style.fontWeight = '';
      root.style.fontStyle = '';
      root.style.textDecoration = '';
    } catch {
      // ignore
    }
  }

  function getTeacherSlideInner() {
    return document.querySelector('#teacherSlideCanvas .teacher-slide-inner');
  }

  function applyForSlide(slideNumber) {
    const sn = Number(slideNumber);
    if (!Number.isFinite(sn) || sn <= 0) return;

    const root = getTeacherSlideInner();
    if (!root) return;

    // reset previous applied styles on the current DOM
    clearApplied(root);

    const st = getOrInitState(sn);
    applyTextStyles(root, st);

    if (st.deltaPx) applyFontDeltaPx(root, st.deltaPx);
    if (st.color) applyColor(root, st.color);
  }

  function applyCurrent(getSlideNumberFn) {
    const sn = getSlideNumber(getSlideNumberFn);
    if (!sn) return;
    applyForSlide(sn);
  }

  function renderUi(host, getSlideNumberFn) {
    host.innerHTML = `
      <div style="margin-top: 10px; border-top: 1px dashed #e2e8f0; padding-top: 10px;">
        <div style="font-weight: 800; font-size: 12px; color: #334155; margin-bottom: 8px;">📝 Định dạng chữ (toàn slide)</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom: 8px;">
          <button class="btn btn-secondary" id="stsDec" type="button">A-</button>
          <button class="btn btn-secondary" id="stsInc" type="button">A+</button>
          <input id="stsColor" type="color" title="Màu chữ" style="width:42px; height:36px; border:none; background:transparent; padding:0;" />
          <button class="btn btn-secondary" id="stsBold" type="button"><b>B</b></button>
          <button class="btn btn-secondary" id="stsItalic" type="button"><i>I</i></button>
          <button class="btn btn-secondary" id="stsUnderline" type="button"><u>U</u></button>
          <button class="btn btn-secondary" id="stsReset" type="button">↺ Reset</button>
        </div>
        <div style="font-size: 11px; color:#64748b; font-weight:600;">Áp dụng ngay trên preview. Khi tải lại trang sẽ về mặc định.</div>
      </div>
    `;

    const btnDec = host.querySelector('#stsDec');
    const btnInc = host.querySelector('#stsInc');
    const btnBold = host.querySelector('#stsBold');
    const btnItalic = host.querySelector('#stsItalic');
    const btnUnderline = host.querySelector('#stsUnderline');
    const btnReset = host.querySelector('#stsReset');
    const inpColor = host.querySelector('#stsColor');

    function syncButtonStates() {
      const sn = getSlideNumber(getSlideNumberFn);
      if (!sn) return;
      const st = getOrInitState(sn);

      const setActive = (btn, on) => {
        if (!btn) return;
        btn.classList.toggle('btn-primary', !!on);
        btn.classList.toggle('btn-secondary', !on);
      };

      setActive(btnBold, st.bold);
      setActive(btnItalic, st.italic);
      setActive(btnUnderline, st.underline);

      if (inpColor) {
        // default to black-ish if unset
        inpColor.value = st.color || '#0f172a';
      }
    }

    function updateState(mutator) {
      const sn = getSlideNumber(getSlideNumberFn);
      if (!sn) return;
      const st = getOrInitState(sn);
      mutator(st);
      syncButtonStates();
      applyForSlide(sn);
    }

    btnDec?.addEventListener('click', () => {
      updateState((st) => {
        st.deltaPx = clamp((Number(st.deltaPx) || 0) - 2, -12, 24);
      });
    });

    btnInc?.addEventListener('click', () => {
      updateState((st) => {
        st.deltaPx = clamp((Number(st.deltaPx) || 0) + 2, -12, 24);
      });
    });

    btnBold?.addEventListener('click', () => {
      updateState((st) => {
        st.bold = !st.bold;
      });
    });

    btnItalic?.addEventListener('click', () => {
      updateState((st) => {
        st.italic = !st.italic;
      });
    });

    btnUnderline?.addEventListener('click', () => {
      updateState((st) => {
        st.underline = !st.underline;
      });
    });

    inpColor?.addEventListener('input', () => {
      const c = String(inpColor.value || '').trim();
      updateState((st) => {
        st.color = c;
      });
    });

    btnReset?.addEventListener('click', () => {
      const sn = getSlideNumber(getSlideNumberFn);
      if (!sn) return;
      stateBySlide[String(sn)] = { ...DEFAULT_STATE };
      syncButtonStates();
      applyForSlide(sn);
    });

    syncButtonStates();

    return { syncButtonStates };
  }

  function mount(hostId, options) {
    const host = typeof hostId === 'string' ? document.getElementById(hostId) : hostId;
    if (!host) return;

    const getSlideNumberFn = options && typeof options.getSlideNumber === 'function'
      ? options.getSlideNumber
      : () => window.selectedSlide;

    const ui = renderUi(host, getSlideNumberFn);

    return {
      applyCurrent: () => applyCurrent(getSlideNumberFn),
      applyForSlide,
      syncUi: ui && ui.syncButtonStates ? ui.syncButtonStates : () => {}
    };
  }

  window.SlideTextStyle = {
    mount,
    applyForSlide,
    applyCurrent
  };
})();
