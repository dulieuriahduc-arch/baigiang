// SlideInforPresent: full-screen presentation helper for SlideInfor (type: 'info')
// Applies to teacher.html and student.html.
// Dependencies: window.SlideInfor.renderInto(host, design)

(function () {
  'use strict';

  const STYLE_ID = 'sli-present-style-v1';

  const DEFAULT_FRAME_MARGIN_PX = 0;
  const STUDENT_VIEWPORT_ID = 'sliStudentViewport';
  const TEACHER_VIEWPORT_ID = 'sliTeacherViewport';
  const BGM_AUDIO_ID = 'sliBgmAudio';

  function normalizeCssToken(value) {
    return String(value || '').replace(/\s+/g, '').toLowerCase();
  }

  function hasLegacyCorrectHighlight(style) {
    if (!style || !style._qCorrect) return false;
    return normalizeCssToken(style.bg) === '#dcfce7'
      && normalizeCssToken(style.stroke) === '#16a34a'
      && Number(style.strokeWidth) === 3;
  }

  function ensureBgmAudioEl() {
    let a = document.getElementById(BGM_AUDIO_ID);
    if (a) return a;
    a = document.createElement('audio');
    a.id = BGM_AUDIO_ID;
    a.preload = 'auto';
    a.style.position = 'fixed';
    a.style.left = '-99999px';
    a.style.top = '0';
    a.style.width = '1px';
    a.style.height = '1px';
    a.style.opacity = '0';
    a.setAttribute('aria-hidden', 'true');
    document.body.appendChild(a);
    return a;
  }

  function normalizeBgm(design) {
    const raw = design && typeof design === 'object' ? design.bgm : null;
    if (!raw || typeof raw !== 'object') return null;
    const url = String(raw.url || '').trim();
    if (!url) return null;
    const loop = (raw.loop === undefined || raw.loop === null) ? true : !!raw.loop;
    const vr = (raw.volume === undefined || raw.volume === null) ? 0.7 : Number(raw.volume);
    const volume = Number.isFinite(vr) ? clamp(vr, 0, 1) : 0.7;
    return { url, loop, volume };
  }

  function applyBgmForDesign(isInfo, design) {
    const a = ensureBgmAudioEl();
    const bgm = normalizeBgm(design);

    if (!isInfo || !bgm) {
      try { a.pause(); } catch (_) {}
      // Keep src so resume is instant when toggling fullscreen, but stop playback.
      return;
    }

    try { a.loop = !!bgm.loop; } catch (_) {}
    try { a.volume = bgm.volume; } catch (_) {}

    const curSrc = String(a.getAttribute('data-sli-bgm-src') || '');
    if (curSrc !== bgm.url) {
      try {
        a.src = bgm.url;
        a.setAttribute('data-sli-bgm-src', bgm.url);
        a.load();
      } catch (_) {}
    }

    // Try play (may be blocked by autoplay policy; ignore quietly)
    try {
      const p = a.play();
      if (p && typeof p.catch === 'function') p.catch(() => { /* ignore */ });
    } catch (_) {}
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      body.sli-present-info { overflow:hidden; background:#0b1220 !important; }

      /* Student: hide top info bar when presenting SlideInfor */
      body.sli-present-info #infoBar { display:none !important; }

      /* Student: dedicated viewport (teacher-like) to avoid layout clipping */
      #${STUDENT_VIEWPORT_ID}{
        position:fixed;
        inset:0;
        z-index:1000;
        background:#0b1220;
        overflow:hidden;
        display:none;
      }
      body.sli-present-info #${STUDENT_VIEWPORT_ID}{ display:block; }

      /* Teacher: dedicated viewport (same technique as student) */
      #${TEACHER_VIEWPORT_ID}{
        position:fixed;
        inset:0;
        z-index:1000;
        background:#0b1220;
        overflow:hidden;
        display:none;
      }
      body.sli-present-info #${TEACHER_VIEWPORT_ID}{ display:block; }

      /* Student slide container: true fullscreen */
      .slide.sli-info-full {
        position: fixed !important;
        inset: 0 !important;
        z-index: 1000 !important;
        margin: 0 !important;
        padding: 0 !important;
        width: 100vw !important;
        max-width: none !important;
        min-height: 100vh !important;
        max-height: 100vh !important;
        height: 100vh !important;
        min-height: 100dvh !important;
        max-height: 100dvh !important;
        height: 100dvh !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        background: #0b1220 !important;
        overflow: hidden !important;
        animation: none !important;
      }

      /* Fixed 16:9 frame with equal margins (sized in JS). */
      .slide.sli-info-full { --sli-present-margin: ${DEFAULT_FRAME_MARGIN_PX}px; }
      .slide.sli-info-full .sli-present-frame{ display:none; }

      #${STUDENT_VIEWPORT_ID} { --sli-present-margin: ${DEFAULT_FRAME_MARGIN_PX}px; }
      #${STUDENT_VIEWPORT_ID} .sli-present-frame{
        position:absolute;
        left:0;
        top:0;
        width:100px;
        height:100px;
        background:#0b1220;
        overflow-y:auto;
        overflow-x:hidden;
      }
      #${TEACHER_VIEWPORT_ID} { --sli-present-margin: ${DEFAULT_FRAME_MARGIN_PX}px; }
      #${TEACHER_VIEWPORT_ID} .sli-present-frame{
        position:absolute;
        left:0;
        top:0;
        width:100px;
        height:100px;
        background:#0b1220;
        overflow-y:auto;
        overflow-x:hidden;
      }
      .slide.sli-info-full .sli-present-frame::before{
        content:'';
        position:absolute;
        inset:0;
        border: 1px solid rgba(226, 232, 240, 0.18);
        pointer-events:none;
      }
      .slide.sli-info-full [id^="sliStudentHost"],
      .slide.sli-info-full [id^="slideHost"],
      .teacher-slide-viewport.sli-info-full [id^="sliTeacherHost"],
      .teacher-slide-viewport.sli-info-full [id^="slideHost"] {
        position: absolute !important;
        inset: 0 !important;
        width: 100% !important;
        height: 100% !important;
      }
      .slide.sli-info-full [id^="sliStudentHost"],
      .slide.sli-info-full [id^="slideHost"],
      .teacher-slide-viewport.sli-info-full [id^="sliTeacherHost"],
      .teacher-slide-viewport.sli-info-full [id^="slideHost"] {
        overflow: hidden !important;
      }

      #${STUDENT_VIEWPORT_ID} [id^="sliStudentHost"],
      #${STUDENT_VIEWPORT_ID} [id^="slideHost"]{
        position:absolute;
        inset:0;
        width:100%;
        height:auto;
        min-height:100%;
        overflow-y:auto;
        overflow-x:hidden;
      }

      #${TEACHER_VIEWPORT_ID} [id^="sliTeacherHost"],
      #${TEACHER_VIEWPORT_ID} [id^="slideHost"]{
        position:absolute;
        inset:0;
        width:100%;
        height:auto;
        min-height:100%;
        overflow-y:auto;
        overflow-x:hidden;
      }

      /* Teacher: remove page padding when presenting SlideInfor */
      body.sli-present-info { padding: 0 !important; }
      body.sli-present-info .container { height: 100vh !important; }

      /* Teacher slide viewport: full-bleed */
      .teacher-slide-viewport.sli-info-full { background:#0b1220; border:0 !important; border-radius:0 !important; }
      .teacher-slide-viewport.sli-info-full .teacher-slide-inner { overflow:hidden !important; }

      /* ===== Question Bundle Interaction ===== */
      .sli-q-opt {
        position: relative;
        cursor: pointer !important;
        transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
        user-select: none;
      }
      .sli-q-opt[data-qcorrect="1"]::before {
        content: '';
        position: absolute;
        top: 20px;
        right: 20px;
        width: 12px;
        height: 12px;
        border-radius: 999px;
        background: radial-gradient(circle, rgba(74, 222, 128, 0.55) 0%, rgba(74, 222, 128, 0.18) 35%, rgba(74, 222, 128, 0) 75%);
        opacity: 0;
        transform: translate(50%, -50%) scale(0.15);
        pointer-events: none;
      }
      .sli-q-opt[data-qcorrect="1"]::after {
        content: '✓';
        position: absolute;
        top: 8px;
        right: 8px;
        width: 24px;
        height: 24px;
        border-radius: 999px;
        background: linear-gradient(135deg, #22c55e 0%, #16a34a 55%, #34d399 100%);
        color: #fff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
        font-weight: 900;
        box-shadow: 0 8px 20px rgba(22,163,74,0.30), 0 0 0 4px rgba(74,222,128,0.16);
        opacity: 0;
        transform: scale(0.8);
        transition: opacity 0.15s, transform 0.15s;
        pointer-events: none;
      }
      .sli-q-opt:hover {
        border-color: #3b82f6 !important;
        box-shadow: 0 0 0 3px rgba(59,130,246,0.15);
      }
      .sli-q-opt.sli-q-selected {
        border-color: #3b82f6 !important;
        border-width: 4px !important;
        background: #f8fafc !important;
        box-shadow: 0 0 0 4px rgba(59,130,246,0.18), 0 10px 26px rgba(59,130,246,0.10);
      }
      /* Sau khi reveal đáp án */
      .sli-q-revealed .sli-q-opt[data-qcorrect="1"] {
        border-color: #16a34a !important;
        border-width: 4px !important;
        background: #f8fafc !important;
        box-shadow: 0 0 0 4px rgba(22,163,74,0.12), 0 14px 34px rgba(22,163,74,0.14);
      }
      .sli-q-revealed .sli-q-opt[data-qcorrect="1"]::before {
        animation: sliQCorrectBurst 560ms cubic-bezier(0.2, 0.85, 0.25, 1) both;
      }
      .sli-q-revealed .sli-q-opt[data-qcorrect="1"]::after {
        opacity: 1;
        transform: scale(1);
        animation: sliQCorrectPop 620ms cubic-bezier(0.18, 0.9, 0.25, 1.35) both;
      }
      .sli-q-revealed .sli-q-opt.sli-q-selected[data-qcorrect="0"] {
        border-color: #ef4444 !important;
        border-width: 4px !important;
        background: #fee2e2 !important;
        box-shadow: 0 0 0 4px rgba(239,68,68,0.2);
      }
      @keyframes sliQCorrectPop {
        0% { opacity: 0; transform: scale(0.2) rotate(-18deg); }
        55% { opacity: 1; transform: scale(1.22) rotate(4deg); }
        78% { transform: scale(0.92) rotate(-2deg); }
        100% { opacity: 1; transform: scale(1) rotate(0deg); }
      }
      @keyframes sliQCorrectBurst {
        0% { opacity: 0; transform: translate(50%, -50%) scale(0.15); }
        35% { opacity: 0.95; transform: translate(50%, -50%) scale(3.8); }
        100% { opacity: 0; transform: translate(50%, -50%) scale(6.4); }
      }
      .sli-q-revealed .sli-q-opt {
        pointer-events: none;
      }
      /* Đã gửi nhưng chưa reveal */
      .sli-q-submitted .sli-q-opt {
        pointer-events: none;
        opacity: 0.85;
      }
      /* Thanh nút hành động */
      .sli-q-bar {
        position: fixed;
        bottom: calc(8px + env(safe-area-inset-bottom));
        left: 50%;
        transform: translateX(-50%);
        z-index: 10001;
        display: flex;
        gap: 12px;
        align-items: center;
        max-width: calc(100vw - 24px);
      }
      .sli-q-bar button {
        padding: 10px 24px;
        border: none;
        border-radius: 12px;
        font-size: 18px;
        font-weight: 800;
        cursor: pointer;
        transition: transform 0.1s, box-shadow 0.15s;
        font-family: inherit;
          white-space: nowrap;
      }
      .sli-q-bar button:hover { transform: scale(1.04); }
      .sli-q-bar button:active { transform: scale(0.97); }
      .sli-q-bar .sli-q-reveal-btn {
        background: linear-gradient(135deg, #6366f1, #8b5cf6);
        color: #fff;
        box-shadow: 0 4px 16px rgba(99,102,241,0.35);
      }
      .sli-q-bar .sli-q-submit-btn {
        background: linear-gradient(135deg, #3b82f6, #2563eb);
        color: #fff;
        box-shadow: 0 4px 16px rgba(59,130,246,0.35);
      }
      .sli-q-bar .sli-q-submit-btn:disabled {
        background: #94a3b8;
        box-shadow: none;
        cursor: default;
        transform: none;
      }
      .sli-q-bar .sli-q-feedback {
        padding: 10px 24px;
        border-radius: 10px;
        font-size: 20px;
        font-weight: 700;
      }
      .sli-q-bar .sli-q-feedback.sent {
        background: #f0f9ff;
        color: #0369a1;
        border: 2px solid #7dd3fc;
      }
      @media (max-width: 767px) {
        .sli-q-bar {
          bottom: calc(6px + env(safe-area-inset-bottom));
          left: 12px;
          right: 12px;
          transform: none;
          justify-content: center;
        }
        .sli-q-bar button {
          min-height: 42px;
          padding: 8px 16px;
          border-radius: 12px;
          font-size: 14px;
        }
        .sli-q-bar .sli-q-feedback {
          max-width: 100%;
          padding: 9px 14px;
          font-size: 15px;
          text-align: center;
        }
      }

      /* ===== Sort Question Drop Zone ===== */
      .sli-q-drop {
        cursor: default;
      }
      .sli-q-sort-slot {
        background: #f8fafc;
        border: 2px solid #cbd5e1;
        border-radius: 8px;
        padding: 6px 14px;
        font-weight: 600;
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        min-width: 80px;
        min-height: 36px;
        transition: transform 0.1s, background 0.15s;
      }
      .sli-q-sort-slot.filled {
        background: #dbeafe;
        border-color: #3b82f6;
        cursor: pointer;
      }
      .sli-q-sort-slot.filled:hover { transform: scale(1.03); }
      .sli-q-sort-slot.correct {
        background: #dcfce7 !important;
        border-color: #16a34a !important;
      }
      .sli-q-sort-slot.wrong {
        background: #fee2e2 !important;
        border-color: #ef4444 !important;
      }
      .sli-q-sort-num {
        background: #3b82f6;
        color: #fff;
        border-radius: 50%;
        width: 24px;
        height: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 13px;
        flex-shrink: 0;
      }
      .sli-q-sort-slot.correct .sli-q-sort-num { background: #16a34a; }
      .sli-q-sort-slot.wrong .sli-q-sort-num { background: #ef4444; }
      .sli-q-sort-empty {
        color: #cbd5e1;
        font-style: italic;
      }
      .sli-q-opt.sli-q-sorted {
        opacity: 0.4 !important;
        border-style: dashed !important;
        pointer-events: auto !important;
      }
      .sli-q-revealed .sli-q-opt.sli-q-sorted { opacity: 0.85 !important; }

      /* ═══ Fillblank trong canvas ═══ */
      .sli-fb-slot {
        display: inline-block; min-width: 80px; min-height: 36px;
        border: 2px dashed #6366f1; border-radius: 8px;
        background: #eef2ff; text-align: center; vertical-align: middle;
        margin: 2px 4px; padding: 4px 10px; cursor: pointer;
        transition: all .2s; font-weight: 700; color: #1e293b;
      }
      .sli-fb-slot.filled {
        border-style: solid; border-color: #6366f1; background: #e0e7ff;
      }
      .sli-fb-slot.active {
        border-color: #4338ca; border-style: solid; background: #c7d2fe;
        box-shadow: 0 0 0 3px rgba(99,102,241,.3);
      }
      .sli-fb-slot.correct {
        border-color: #16a34a; background: #dcfce7; color: #15803d;
      }
      .sli-fb-slot.wrong {
        border-color: #ef4444; background: #fef2f2; color: #dc2626;
      }
      .sli-fb-placeholder {
        color: #6366f1; font-weight: 800; font-size: 0.85em;
      }
      .sli-fb-input {
        display: inline-block; width: 120px; min-height: 32px;
        border: 2px solid #6366f1; border-radius: 8px;
        padding: 4px 8px; font-size: inherit; font-weight: 700;
        text-align: center; outline: none; background: #fff;
        vertical-align: middle;
      }
      .sli-fb-input:focus { border-color: #4338ca; box-shadow: 0 0 0 3px rgba(99,102,241,.2); }
      .sli-fb-input.correct { border-color: #16a34a; background: #dcfce7; }
      .sli-fb-input.wrong { border-color: #ef4444; background: #fef2f2; }
      .sli-fb-bank {
        display: flex; flex-wrap: wrap; gap: 10px;
        padding: 12px; background: rgba(248,250,252,0.95); border-radius: 12px;
        border: 1px solid #e2e8f0; justify-content: center;
      }
      .sli-fb-chip {
        padding: 8px 16px; border: 2px solid #6366f1; border-radius: 999px;
        background: #fff; color: #4338ca; font-weight: 800; cursor: pointer;
        font-size: 0.9em; transition: all .15s;
        user-select: none; -webkit-user-select: none;
      }
      .sli-fb-chip:hover { background: #eef2ff; transform: scale(1.05); }
      .sli-fb-chip.used { opacity: .35; pointer-events: none; text-decoration: line-through; }
      .sli-q-submitted .sli-fb-slot,
      .sli-q-submitted .sli-fb-input,
      .sli-q-submitted .sli-fb-chip { pointer-events: none; }
      .sli-q-revealed .sli-fb-bank { display: none !important; }

      /* === Presentation mode: full-width, cuộn dọc === */
      body.presentation-mode #${TEACHER_VIEWPORT_ID} {
        overflow-y: auto !important;
        overflow-x: hidden !important;
        background: #fff !important;
      }
      body.presentation-mode #${TEACHER_VIEWPORT_ID} .sli-present-frame {
        position: relative !important;
        left: 0 !important;
        top: 0 !important;
        width: 100% !important;
        height: auto !important;
        min-height: 100vh;
        background: #fff !important;
      }
      body.presentation-mode #${TEACHER_VIEWPORT_ID} [id^="sliTeacherHost"],
      body.presentation-mode #${TEACHER_VIEWPORT_ID} [id^="slideHost"] {
        position: relative !important;
        width: 100% !important;
        height: auto !important;
        min-height: 100vh;
        overflow: visible !important;
        inset: auto !important;
      }

      /* === Essay Student Overlay === */
      .sli-essay-student-overlay {
        font-family: 'Segoe UI', Tahoma, sans-serif;
      }
      .sli-essay-editable:empty::before {
        content: attr(data-placeholder);
        color: #94a3b8;
        font-style: italic;
        pointer-events: none;
      }
      .sli-essay-editable:focus {
        border-color: #3b82f6 !important;
        box-shadow: 0 0 0 3px rgba(59,130,246,0.15);
      }
      .sli-essay-fmt:hover {
        background: #dcfce7 !important;
        border-color: #22c55e !important;
      }
      .sli-essay-submit-btn:hover:not(:disabled) {
        background: #164e6b !important;
        box-shadow: 0 4px 12px rgba(30,90,126,0.4);
        transform: translateY(-1px);
      }
      .sli-essay-submit-btn:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
      .sli-essay-browse-btn:hover {
        background: #164e6b !important;
      }
      .sli-essay-img-btn:hover {
        background: #d97706 !important;
      }
      @media (max-width: 640px) {
        .sli-essay-student-overlay {
          grid-template-columns: 1fr !important;
          grid-template-rows: auto auto 1fr auto !important;
        }
        .sli-essay-slide-col {
          grid-row: 1/2 !important;
          grid-column: 1/2 !important;
          max-height: 30vh !important;
        }
        .sli-essay-attach {
          grid-row: 2/3 !important;
          grid-column: 1/2 !important;
        }
        .sli-essay-editor-col {
          grid-row: 3/5 !important;
          grid-column: 1/2 !important;
        }
      }

      /* === Essay Teacher Panel === */
      .sli-essay-teacher-panel {
        font-family: 'Segoe UI', Tahoma, sans-serif;
      }
      .sli-essay-zoom-btn:hover {
        background: #f59e0b !important;
        color: #1a1a0f !important;
      }
      .sli-essay-teacher-panel[data-expanded="1"] {
        border-left: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  function ensureStudentViewport() {
    let el = document.getElementById(STUDENT_VIEWPORT_ID);
    if (el) return el;
    el = document.createElement('div');
    el.id = STUDENT_VIEWPORT_ID;
    document.body.appendChild(el);
    return el;
  }

  function ensureTeacherViewport() {
    let el = document.getElementById(TEACHER_VIEWPORT_ID);
    if (el) return el;
    el = document.createElement('div');
    el.id = TEACHER_VIEWPORT_ID;
    document.body.appendChild(el);
    return el;
  }

  function moveElTo(el, newParent) {
    if (!el || !newParent) return;
    if (!el.__sliOriginalParent) {
      el.__sliOriginalParent = el.parentElement;
      el.__sliOriginalNextSibling = el.nextSibling;
      el.__sliOriginalCssText = el.style.cssText || '';
    }
    if (el.parentElement !== newParent) {
      try { newParent.appendChild(el); } catch (_) {}
    }
  }

  function restoreEl(el) {
    if (!el || !el.__sliOriginalParent) return;
    const parent = el.__sliOriginalParent;
    const next = el.__sliOriginalNextSibling;
    try {
      if (next && next.parentNode === parent) parent.insertBefore(el, next);
      else parent.appendChild(el);
    } catch (_) {}
    try { el.style.cssText = el.__sliOriginalCssText || ''; } catch (_) {}
    el.__sliOriginalParent = null;
    el.__sliOriginalNextSibling = null;
    el.__sliOriginalCssText = null;
  }

  function clamp(n, min, max) {
    const x = Number(n);
    if (!Number.isFinite(x)) return min;
    return Math.max(min, Math.min(max, x));
  }

  function getPresentAudioEls(root) {
    try {
      if (!root || !root.querySelectorAll) return [];
      return Array.from(root.querySelectorAll('audio[data-sli-audio="1"]'));
    } catch (_) {
      return [];
    }
  }

  function stopPresentAudios(root, { resetTime } = {}) {
    const els = getPresentAudioEls(root);
    for (let i = 0; i < els.length; i += 1) {
      const a = els[i];
      try { a.pause(); } catch (_) {}
      if (resetTime) {
        try { a.currentTime = 0; } catch (_) {}
      }
    }
  }

  function capturePresentAudioState(root) {
    const els = getPresentAudioEls(root);
    const states = [];
    for (let i = 0; i < els.length; i += 1) {
      const a = els[i];
      const src = String(a.currentSrc || a.src || '').trim();
      if (!src) continue;
      let t = 0;
      try { t = Number(a.currentTime); } catch (_) { t = 0; }
      if (!Number.isFinite(t) || t < 0) t = 0;
      let playing = false;
      try { playing = !a.paused && !a.ended; } catch (_) { playing = false; }
      states.push({ src, t, playing });
    }
    return states;
  }

  function applyPresentAudioAutoplay(root, { prevStates, resetTime } = {}) {
    const els = getPresentAudioEls(root);
    if (!els.length) return;

    const prev = Array.isArray(prevStates) ? prevStates : [];
    function findPrevBySrc(src) {
      const s = String(src || '').trim();
      if (!s) return null;
      for (let i = 0; i < prev.length; i += 1) {
        if (String(prev[i].src || '') === s) return prev[i];
      }
      return null;
    }

    for (let i = 0; i < els.length; i += 1) {
      const a = els[i];
      const src = String(a.currentSrc || a.src || '').trim();
      const auto = String(a.getAttribute('data-sli-autoplay') || '') === '1';
      const vr = Number(a.getAttribute('data-sli-volume'));
      const vol = Number.isFinite(vr) ? clamp(vr, 0, 1) : 1;
      try { a.volume = vol; } catch (_) {}

      const ps = findPrevBySrc(src);
      if (resetTime) {
        try { a.currentTime = 0; } catch (_) {}
      } else if (ps && Number.isFinite(ps.t) && ps.t > 0) {
        try { a.currentTime = ps.t; } catch (_) {}
      }

      const shouldPlay = auto || (ps && ps.playing);
      if (!shouldPlay) continue;
      try {
        const p = a.play();
        if (p && typeof p.catch === 'function') p.catch(() => { /* ignore */ });
      } catch (_) {}
    }
  }

  function getFrameMarginPx(rootEl) {
    // Allow future tuning via CSS variable.
    try {
      const cs = rootEl ? window.getComputedStyle(rootEl) : null;
      const raw = cs ? String(cs.getPropertyValue('--sli-present-margin') || '').trim() : '';
      if (raw) {
        const v = Number(String(raw).replace('px', '').trim());
        if (Number.isFinite(v)) return clamp(v, 0, 64);
      }
    } catch (_) {}
    return DEFAULT_FRAME_MARGIN_PX;
  }

  function getViewportSize() {
    try {
      if (window.visualViewport && Number.isFinite(window.visualViewport.width) && Number.isFinite(window.visualViewport.height)) {
        const w = Math.max(1, Math.floor(window.visualViewport.width));
        const h = Math.max(1, Math.floor(window.visualViewport.height));
        return { w, h };
      }
    } catch (_) {}
    const w = Math.max(1, Math.floor(window.innerWidth || 1));
    const h = Math.max(1, Math.floor(window.innerHeight || 1));
    return { w, h };
  }

  function sizeFrame16x9WithBox({ boxW, boxH, marginPx, frameEl }) {
    if (!frameEl) return;
    const vw = Math.max(1, Number(boxW) || 1);
    const vh = Math.max(1, Number(boxH) || 1);
    const m = clamp(marginPx ?? DEFAULT_FRAME_MARGIN_PX, 0, 64);

    const availW = Math.max(1, vw - 2 * m);
    const availH = Math.max(1, vh - 2 * m);

    // Height-first: grow until touching top/bottom margins (m),
    // unless too narrow (then width-limited).
    let frameH = availH;
    let frameW = frameH * (16 / 9);
    if (frameW > availW) {
      frameW = availW;
      frameH = frameW * (9 / 16);
    }

    const left = (vw - frameW) / 2;
    const top = (vh - frameH) / 2;

    frameEl.style.left = left + 'px';
    frameEl.style.top = top + 'px';
    frameEl.style.width = frameW + 'px';
    frameEl.style.height = frameH + 'px';
  }

  function sizeFrame16x9({ rootEl, frameEl }) {
    if (!rootEl || !frameEl) return;
    const vw = rootEl.clientWidth;
    const vh = rootEl.clientHeight;
    if (!vw || !vh) return;
    const m = getFrameMarginPx(rootEl);
    sizeFrame16x9WithBox({ boxW: vw, boxH: vh, marginPx: m, frameEl });
  }

  function safeCall(fn) {
    try { return fn(); } catch (_) { return undefined; }
  }

  function debounceRaf(fn) {
    let raf = 0;
    return function () {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        fn();
      });
    };
  }

  function rerenderSoon(host, design, opts) {
    if (!host || !design) return;
    const d = normalizeDesign(design);
    if (!d) return;
    if (host.__sliPresentRerenderRaf) return;
    host.__sliPresentRerenderRaf = requestAnimationFrame(() => {
      host.__sliPresentRerenderRaf = 0;
      renderIntoHost(host, d, opts);
    });
  }

  function normalizeDesign(design) {
    if (!design) return null;
    if (typeof design === 'string') {
      const s = String(design).trim();
      if (!s) return null;
      try {
        return JSON.parse(s);
      } catch (_) {
        return null;
      }
    }
    return design;
  }

  function escapeHtml(raw) {
    return String(raw ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttr(raw) {
    return escapeHtml(raw).replace(/`/g, '&#96;');
  }

  function hostHasRenderedStageContent(host) {
    if (!host || !host.querySelector) return false;
    const stage = host.querySelector('.sli-stage');
    if (!stage) return false;
    if (stage.children && stage.children.length > 0) return true;
    const txt = String(stage.textContent || '').trim();
    return txt.length > 0;
  }

  function buildFallbackQuestionAttrs(el) {
    const attrs = [];
    if (!el || !el.style || !el.style._qRole) return '';
    attrs.push('data-qrole="' + escapeAttr(el.style._qRole) + '"');
    if (el.bundleId) attrs.push('data-bundleid="' + escapeAttr(el.bundleId) + '"');
    if (el.style._qType) attrs.push('data-qtype="' + escapeAttr(el.style._qType) + '"');
    if (el.style._qIdx != null) attrs.push('data-qidx="' + escapeAttr(el.style._qIdx) + '"');
    if (el.style._qLabel) attrs.push('data-qlabel="' + escapeAttr(el.style._qLabel) + '"');
    if (el.style._qCorrect != null) attrs.push('data-qcorrect="' + (el.style._qCorrect ? '1' : '0') + '"');
    return attrs.length ? ' ' + attrs.join(' ') : '';
  }

  function buildFallbackElementHtml(el) {
    if (!el || typeof el !== 'object') return '';
    const left = Number(el.x) || 0;
    const top = Number(el.y) || 0;
    const width = Math.max(10, Number(el.w) || 10);
    const height = Math.max(10, Number(el.h) || 10);
    const rotate = Number(el.rotate) || 0;
    const z = Number(el.z) || 0;
    const style = (el.style && typeof el.style === 'object') ? el.style : {};
    const qRole = String(style._qRole || '').trim();
    const qAttrs = buildFallbackQuestionAttrs(el);
    const baseStyle = [
      'position:absolute',
      'left:' + left + 'px',
      'top:' + top + 'px',
      'width:' + width + 'px',
      'height:' + height + 'px',
      'transform:rotate(' + rotate + 'deg)',
      'transform-origin:center center',
      'z-index:' + z,
      'box-sizing:border-box'
    ].join(';');

    if (el.type === 'text') {
      const legacyCorrectHighlight = qRole === 'option' && hasLegacyCorrectHighlight(style);
      const strokeWidth = Math.max(0, Number(style.strokeWidth) || 0);
      const borderStyle = legacyCorrectHighlight
        ? '2px solid #94a3b8'
        : (strokeWidth > 0 ? (strokeWidth + 'px solid ' + String(style.stroke || '#cbd5e1')) : '0 solid transparent');
      const align = String(style.align || 'left');
      const vAlign = String(style.vAlign || 'center');
      const justify = align === 'center' ? 'center' : (align === 'right' ? 'flex-end' : 'flex-start');
      const items = vAlign === 'top' ? 'flex-start' : (vAlign === 'bottom' ? 'flex-end' : 'center');
      const cls = ['sli-el', 'sli-text'];
      if (qRole === 'option') cls.push('sli-q-opt');
      if (qRole === 'dropzone') cls.push('sli-q-drop');
      const boxStyle = [
        baseStyle,
        'display:flex',
        'justify-content:' + justify,
        'align-items:' + items,
        'padding:10px 12px',
        'overflow:hidden',
        'font-family:' + escapeAttr(style.fontFamily || 'Arial') + ', sans-serif',
        'font-size:' + (Number(style.fontSize) || 18) + 'px',
        'color:' + escapeAttr(style.color || '#0f172a'),
        'text-align:' + align,
        'font-weight:' + (style.bold ? '800' : '500'),
        'font-style:' + (style.italic ? 'italic' : 'normal'),
        'text-decoration:' + (style.underline ? 'underline' : 'none'),
        'background:' + escapeAttr(legacyCorrectHighlight ? '#f1f5f9' : (style.bg || 'transparent')),
        'border:' + borderStyle,
        'border-radius:10px',
        'line-height:1.45',
        'white-space:normal',
        'word-break:break-word',
        'overflow-wrap:anywhere'
      ].join(';');
      const html = (el.html != null ? String(el.html) : escapeHtml(el.text || ''));
      return '<div class="' + cls.join(' ') + '" data-el="' + escapeAttr(el.id || '') + '"' + qAttrs + ' style="' + boxStyle + '">' + html + '</div>';
    }

    if (el.type === 'image') {
      const cls = ['sli-el', 'sli-image'];
      const fit = String(el.objectFit || 'contain') === 'cover' ? 'cover' : 'contain';
      const isPageBg = !!(style && style._pageBgMedia);
      const boxStyle = [
        baseStyle,
        'overflow:hidden',
        'border-radius:' + (isPageBg ? '0' : '12px'),
        'background:' + escapeAttr(style.bg || '#f1f5f9'),
        'border:' + (isPageBg ? '0' : Math.max(0, Number(style.strokeWidth) || 0)) + 'px solid ' + escapeAttr(isPageBg ? 'transparent' : (style.stroke || '#cbd5e1'))
      ].join(';');
      const url = String(el.url || '').trim();
      const inner = url
        ? '<img src="' + escapeAttr(url) + '" alt="" style="width:100%;height:100%;object-fit:' + fit + ';display:block;" />'
        : '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#64748b;font-weight:700;">(Chưa có ảnh)</div>';
      return '<div class="' + cls.join(' ') + '" data-el="' + escapeAttr(el.id || '') + '"' + qAttrs + ' style="' + boxStyle + '">' + inner + '</div>';
    }

    if (el.type === 'video') {
      const cls = ['sli-el', 'sli-video'];
      const fit = String(el.objectFit || 'contain') === 'cover' ? 'cover' : 'contain';
      const isPageBg = !!(style && style._pageBgMedia);
      const boxStyle = [
        baseStyle,
        'overflow:hidden',
        'border-radius:' + (isPageBg ? '0' : '12px'),
        'background:' + escapeAttr(style.bg || '#0b1220'),
        'border:' + (isPageBg ? '0' : Math.max(0, Number(style.strokeWidth) || 0)) + 'px solid ' + escapeAttr(isPageBg ? 'transparent' : (style.stroke || '#cbd5e1'))
      ].join(';');
      const url = String(el.url || '').trim();
      const inner = url
        ? '<video src="' + escapeAttr(url) + '" controls style="width:100%;height:100%;object-fit:' + fit + ';display:block;background:transparent;"></video>'
        : '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-weight:700;">(Chưa có video)</div>';
      return '<div class="' + cls.join(' ') + '" data-el="' + escapeAttr(el.id || '') + '"' + qAttrs + ' style="' + boxStyle + '">' + inner + '</div>';
    }

    return '';
  }

  function renderFallbackStage(host, design, opts) {
    if (!host || !design) return false;
    const pages = Array.isArray(design.pages) ? design.pages : [];
    const pageIndex = getDesignPageIndex(design, opts);
    const page = pages[pageIndex] || pages[0] || null;
    const pageEls = page && Array.isArray(page.elements) ? page.elements : [];
    const sortedEls = pageEls.slice().sort((a, b) => (Number(a?.z) || 0) - (Number(b?.z) || 0));
    const stageW = Math.max(10, Number(design.stage?.width) || 1920);
    const stageH = Math.max(10, Number(design.stage?.height) || 1080);
    const bg = String(design.background?.color || '#ffffff').trim() || '#ffffff';
    const markup = sortedEls.map(buildFallbackElementHtml).join('');
    host.innerHTML = '<div class="sli-fit" style="position:relative;width:100%;overflow:hidden auto;">'
      + '<div class="sli-stage" data-sli-stage="1" data-w="' + stageW + '" data-h="' + stageH + '" '
      + 'style="width:' + stageW + 'px;height:' + stageH + 'px;position:absolute;left:0;top:0;background:' + escapeAttr(bg) + ';">'
      + markup
      + '</div></div>';
    safeCall(function () {
      if (!opts?.disableAutoFit && !host.__sli_disableAutoFit && window.SlideInfor && typeof window.SlideInfor.mountAutoFit === 'function') {
        window.SlideInfor.mountAutoFit(host);
      }
    });
    return hostHasRenderedStageContent(host);
  }

  // === Embed drag handles for presentation mode ===
  function mountEmbedDragHandles(host, design) {
    if (!host) return;
    const stage = host.querySelector('.sli-stage');
    if (!stage) return;

    // Get scale factor from stage transform
    const getScale = () => {
      try {
        const st = stage.style.transform || '';
        const m = st.match(/scale\(([^)]+)\)/);
        return m ? parseFloat(m[1]) : 1;
      } catch { return 1; }
    };

    const embedEls = stage.querySelectorAll('.sli-embed');
    embedEls.forEach((el) => {
      // Add drag handle bar at top
      const existingHandle = el.querySelector('.sli-embed-drag-handle');
      if (existingHandle) return;

      const handle = document.createElement('div');
      handle.className = 'sli-embed-drag-handle';
      handle.style.cssText = 'position:absolute; top:0; left:0; right:0; height:28px; background:linear-gradient(180deg, rgba(59,130,246,0.85) 0%, rgba(59,130,246,0.6) 100%); cursor:move; display:flex; align-items:center; justify-content:center; z-index:10; border-radius:8px 8px 0 0; opacity:0; transition:opacity 0.2s;';
      handle.innerHTML = '<span style="color:#fff; font-size:12px; font-weight:700; text-shadow:0 1px 2px rgba(0,0,0,0.3);">⋮⋮ Kéo để di chuyển</span>';
      
      el.style.position = 'absolute';
      el.appendChild(handle);

      // Show handle on hover
      el.addEventListener('mouseenter', () => { handle.style.opacity = '1'; });
      el.addEventListener('mouseleave', () => { if (!handle.__dragging) handle.style.opacity = '0'; });

      // Drag logic
      let startX = 0, startY = 0, origLeft = 0, origTop = 0;

      const onMouseDown = (e) => {
        e.preventDefault();
        e.stopPropagation();
        handle.__dragging = true;
        handle.style.opacity = '1';
        
        const scale = getScale();
        startX = e.clientX;
        startY = e.clientY;
        origLeft = parseFloat(el.style.left) || 0;
        origTop = parseFloat(el.style.top) || 0;

        const onMouseMove = (ev) => {
          const dx = (ev.clientX - startX) / scale;
          const dy = (ev.clientY - startY) / scale;
          el.style.left = (origLeft + dx) + 'px';
          el.style.top = (origTop + dy) + 'px';
        };

        const onMouseUp = () => {
          handle.__dragging = false;
          handle.style.opacity = '0';
          document.removeEventListener('mousemove', onMouseMove);
          document.removeEventListener('mouseup', onMouseUp);
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
      };

      handle.addEventListener('mousedown', onMouseDown);

      // Touch support
      handle.addEventListener('touchstart', (e) => {
        if (!e.touches || !e.touches.length) return;
        e.preventDefault();
        handle.__dragging = true;
        handle.style.opacity = '1';
        
        const scale = getScale();
        const touch = e.touches[0];
        startX = touch.clientX;
        startY = touch.clientY;
        origLeft = parseFloat(el.style.left) || 0;
        origTop = parseFloat(el.style.top) || 0;

        const onTouchMove = (ev) => {
          if (!ev.touches || !ev.touches.length) return;
          const t = ev.touches[0];
          const dx = (t.clientX - startX) / scale;
          const dy = (t.clientY - startY) / scale;
          el.style.left = (origLeft + dx) + 'px';
          el.style.top = (origTop + dy) + 'px';
        };

        const onTouchEnd = () => {
          handle.__dragging = false;
          handle.style.opacity = '0';
          document.removeEventListener('touchmove', onTouchMove);
          document.removeEventListener('touchend', onTouchEnd);
        };

        document.addEventListener('touchmove', onTouchMove, { passive: false });
        document.addEventListener('touchend', onTouchEnd);
      }, { passive: false });
    });
  }

  function renderIntoHost(host, design, opts) {
    if (!host || !design) return;
    if (!window.SlideInfor || typeof window.SlideInfor.renderInto !== 'function') return;
    const prevDesignRef = host.__sliPresentDesign;
    const prevAudioState = capturePresentAudioState(host);
    const d = normalizeDesign(design);
    if (!d) {
      safeCall(function () {
        host.innerHTML = '<div style="padding:14px; color:#e2e8f0; font-family:system-ui,Segoe UI,Arial;">Không thể hiển thị slide (design không hợp lệ).</div>';
      });
      return;
    }

    // IMPORTANT: keep the latest design on the host so resize/visibility re-renders
    // never revert to an older design when this host is reused for another slide.
    try { host.__sliPresentDesign = d; } catch (_) {}

    const isSlideChanged = !!(prevDesignRef && prevDesignRef !== d);
    if (isSlideChanged) {
      try { stopPresentAudios(host, { resetTime: true }); } catch (_) {}
    }

    const extra = (typeof opts === 'number') ? { pageIndex: Number(opts) } : ((opts && typeof opts === 'object') ? opts : null);
    // Presentation mode: hide safe-area guides (editor-only visual aids)
    // Mode can be 'student', 'teacher', or 'present' - passed from caller
    const renderOpts = Object.assign({ showSafeGuides: false, mode: 'present' }, extra || {});
    const useResponsiveBundle = shouldUseResponsiveBundleLayout(d, renderOpts);
    host.__sli_disableAutoFit = !!useResponsiveBundle;
    if (useResponsiveBundle) renderOpts.disableAutoFit = true;
    safeCall(() => window.SlideInfor.renderInto(host, d, renderOpts));

    // If this is a SlideInfor master (design.sliMaster), mount an iframe overlay
    // that renders the active child question slide.
    safeCall(() => mountSlideInforMasterFrame(host, d));

    // Some legacy/imported info slides currently normalize correctly but still
    // render an empty stage in SlideInfor. Fall back to a local absolute-layout
    // renderer so student/teacher interaction can continue.
    if (!hostHasRenderedStageContent(host)) {
      safeCall(() => renderFallbackStage(host, d, renderOpts));
    }

    // If rendering produced no stage, show a helpful message.
    safeCall(function () {
      if (hostHasRenderedStageContent(host)) return;
      host.innerHTML = '<div style="padding:14px; color:#e2e8f0; font-family:system-ui,Segoe UI,Arial;">Không thể hiển thị slide trên trình duyệt này. Hãy thử cập nhật trình duyệt hoặc dùng Chrome/Edge.</div>';
    });

    // Notify listeners (student runtime can mount interactive widgets after SlideInfor re-renders).
    safeCall(function () {
      try {
        window.dispatchEvent(new CustomEvent('sli:rendered', {
          detail: {
            host: host,
            hostId: host && host.id,
            design: d,
            opts: renderOpts
          }
        }));
      } catch (_) {}
    });

    // Auto-play SlideInfor audio elements marked autoplay.
    safeCall(() => requestAnimationFrame(() => applyPresentAudioAutoplay(host, {
      prevStates: prevAudioState,
      resetTime: isSlideChanged
    })));
    safeCall(() => setTimeout(() => applyPresentAudioAutoplay(host, {
      prevStates: prevAudioState,
      resetTime: isSlideChanged
    }), 80));

    // Mount drag handles for embed elements in presentation mode
    safeCall(() => mountEmbedDragHandles(host, d));

    // Reflow student question bundles into a touch-friendly vertical layout on narrow screens.
    safeCall(() => applyResponsiveBundleLayout(host, d, renderOpts));

    // Mount question bundle interaction (choice/multiple/boolean/sort)
    safeCall(() => mountQuestionBundle(host, d, renderOpts));
  }

  // ===== Question Bundle Interaction =====
  // State lưu trên host: host.__sliQState = { selected: Set<number>, submitted: bool, revealed: bool }
  const _qBundleBarByHost = new WeakMap();

  function findBundleInDesign(design, pageIndex) {
    if (!design) return null;
    const pages = Array.isArray(design.pages) ? design.pages : [];
    const pi = (Number.isFinite(pageIndex) && pageIndex >= 0) ? pageIndex : 0;
    const pageEls = (pages[pi] && Array.isArray(pages[pi].elements)) ? pages[pi].elements : [];
    const prompt = pageEls.find(e => e.style && e.style._qRole === 'prompt');
    if (!prompt) return null;
    const bid = prompt.bundleId;
    const qtype = String(prompt.style._qType || 'choice');
    const options = pageEls.filter(e => e.style && e.style._qRole === 'option' && e.bundleId === bid);
    const correctIndices = options.filter(e => e.style._qCorrect).map(e => Number(e.style._qIdx));
    var result = { bundleId: bid, qtype, correctIndices, optionCount: options.length };
    // Fillblank: trích thêm data từ prompt
    if (qtype === 'fillblank') {
      result.promptHtml = String(prompt.html || '');
      var qData = prompt.style._qData || {};
      result.fbMode = qData.mode || 'select';
      result.distractors = Array.isArray(qData.distractors) ? qData.distractors : [];
      // Parse blanks
      var tmp = document.createElement('div');
      tmp.innerHTML = result.promptHtml;
      var spans = tmp.querySelectorAll('span.fb-blank[data-fb-answer]');
      result.blanks = [];
      spans.forEach(function(s, i) { result.blanks.push({ idx: i, answer: s.getAttribute('data-fb-answer') || '' }); });
    }
    return result;
  }

  function getDesignPageIndex(design, opts) {
    const raw = Number.isFinite(Number(opts?.pageIndex)) ? Number(opts.pageIndex) : Number(design?.activePage) || 0;
    const pages = Array.isArray(design?.pages) ? design.pages : [];
    return clamp(raw, 0, Math.max(0, pages.length - 1));
  }

  function isNarrowStudentViewport() {
    const vp = getViewportSize();
    return vp.w <= 1024 && (vp.w <= 820 || vp.w < vp.h);
  }

  function shouldUseResponsiveBundleLayout(design, opts) {
    if (String(opts?.mode || '') !== 'student') return false;
    if (!isNarrowStudentViewport()) return false;
    const bundle = findBundleInDesign(design, getDesignPageIndex(design, opts));
    if (!bundle) return false;
    const qtype = String(bundle.qtype || '').toLowerCase();
    return qtype === 'choice' || qtype === 'multiple' || qtype === 'boolean' || qtype === 'truefalse';
  }

  function applyResponsiveBundleLayout(host, design, opts) {
    if (!shouldUseResponsiveBundleLayout(design, opts)) return false;

    const stage = host.querySelector('.sli-stage');
    const fit = host.querySelector('.sli-fit');
    if (!stage || !fit) return false;

    const promptEl = stage.querySelector('[data-qrole="prompt"]');
    const optionEls = Array.from(stage.querySelectorAll('.sli-q-opt[data-qrole="option"]')).sort(function(a, b) {
      return Number(a.getAttribute('data-qidx')) - Number(b.getAttribute('data-qidx'));
    });
    if (!promptEl || !optionEls.length) return false;

    const mediaEl = stage.querySelector('[data-qrole="media"]');
    const vp = getViewportSize();
    const stageW = Math.round(clamp(vp.w - 24, 320, 880));
    const gutter = Math.round(clamp(stageW * 0.04, 14, 28));
    const gap = Math.round(clamp(stageW * 0.03, 10, 20));
    const contentW = Math.max(220, stageW - gutter * 2);
    const promptFont = Math.round(clamp(stageW * 0.072, 26, 40));
    const optionFont = Math.round(clamp(stageW * 0.05, 18, 26));
    const optionPadY = Math.round(clamp(stageW * 0.034, 12, 18));
    const optionPadX = Math.round(clamp(stageW * 0.048, 14, 20));
    const minOptionH = Math.round(clamp(stageW * 0.22, 78, vp.w < 480 ? 108 : 126));

    host.classList.add('sli-mobile-question');
    host.style.overflowY = 'auto';
    host.style.overflowX = 'hidden';
    host.style.paddingBottom = vp.w < 480 ? '92px' : '104px';

    fit.style.width = '100%';
    fit.style.overflowX = 'hidden';
    fit.style.overflowY = 'visible';

    stage.style.left = '0';
    stage.style.top = '0';
    stage.style.margin = '0 auto';
    stage.style.transform = 'none';
    stage.style.transformOrigin = 'top left';
    stage.style.width = stageW + 'px';
    stage.setAttribute('data-w', String(stageW));

    let top = gutter;

    promptEl.style.left = gutter + 'px';
    promptEl.style.top = top + 'px';
    promptEl.style.width = contentW + 'px';
    promptEl.style.height = 'auto';
    promptEl.style.minHeight = '0';
    promptEl.style.overflow = 'visible';
    promptEl.style.padding = '18px 20px';
    promptEl.style.borderRadius = '20px';
    promptEl.style.display = 'flex';
    promptEl.style.alignItems = 'center';
    promptEl.style.justifyContent = 'center';
    promptEl.style.boxSizing = 'border-box';
    promptEl.style.fontSize = promptFont + 'px';
    promptEl.style.lineHeight = '1.18';
    promptEl.style.wordBreak = 'normal';
    promptEl.style.overflowWrap = 'break-word';
    promptEl.style.textAlign = 'center';
    const promptH = Math.max(promptEl.scrollHeight || 0, Math.round(clamp(vp.h * 0.12, 110, 220)));
    promptEl.style.height = promptH + 'px';
    top += promptH + gap;

    if (mediaEl) {
      const mediaText = String(mediaEl.textContent || '').trim();
      const hasMediaNode = !!mediaEl.querySelector('img[src], video[src], iframe');
      const hasRealMedia = hasMediaNode && !/chưa có/i.test(mediaText);
      if (hasRealMedia) {
        const mediaH = Math.round(clamp(stageW * 0.56, 180, 320));
        mediaEl.style.display = 'block';
        mediaEl.style.left = gutter + 'px';
        mediaEl.style.top = top + 'px';
        mediaEl.style.width = contentW + 'px';
        mediaEl.style.height = mediaH + 'px';
        mediaEl.style.borderRadius = '18px';
        mediaEl.style.overflow = 'hidden';
        mediaEl.style.boxSizing = 'border-box';
        top += mediaH + gap;
      } else {
        mediaEl.style.display = 'none';
      }
    }

    optionEls.forEach(function(optEl) {
      optEl.style.left = gutter + 'px';
      optEl.style.top = top + 'px';
      optEl.style.width = contentW + 'px';
      optEl.style.height = 'auto';
      optEl.style.minHeight = minOptionH + 'px';
      optEl.style.overflow = 'visible';
      optEl.style.padding = optionPadY + 'px ' + optionPadX + 'px';
      optEl.style.borderRadius = '20px';
      optEl.style.display = 'block';
      optEl.style.boxSizing = 'border-box';
      optEl.style.whiteSpace = 'normal';
      optEl.style.wordBreak = 'break-word';
      optEl.style.fontSize = optionFont + 'px';
      optEl.style.lineHeight = '1.32';
      optEl.style.textAlign = 'left';
      optEl.style.overflowWrap = 'break-word';
      const optH = Math.max(optEl.scrollHeight || 0, minOptionH);
      optEl.style.height = optH + 'px';
      top += optH + gap;
    });

    const stageH = top + gutter + 110;
    stage.style.height = stageH + 'px';
    stage.setAttribute('data-h', String(stageH));

    safeCall(function() {
      const fitEl = host.querySelector('.sli-fit');
      if (fitEl) {
        fitEl.style.height = stageH + 'px';
        fitEl.style.position = 'relative';
      }
    });

    return true;
  }

  // ===== Essay trong SlideInfor =====
  function mountEssayInBundle(host, design, bundle, slideNumber, mode) {
    if (!host) return;
    const stage = host.querySelector('.sli-stage');
    if (!stage) return;

    // Tìm question element trong stage
    const qEl = stage.querySelector('[data-qtype="essay"]') || stage.querySelector('[data-eltype="question"]');

    if (mode === 'student') {
      // Đánh dấu tránh mount lại
      if (host.__sliEssayMounted === slideNumber) return;
      host.__sliEssayMounted = slideNumber;

      // Tạo overlay essay nằm dưới stage, bên ngoài để không bị scale ảnh hưởng
      let overlay = host.querySelector('.sli-essay-student-overlay');
      if (overlay) overlay.remove();

      overlay = document.createElement('div');
      overlay.className = 'sli-essay-student-overlay';
      overlay.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto 1fr auto;gap:10px;padding:10px 12px;width:100%;box-sizing:border-box;';

      // Lấy slide content HTML từ stage (nội dung bài giảng)
      const stageClone = stage.cloneNode(true);
      // Ẩn question element trong clone
      const qClone = stageClone.querySelector('[data-qtype="essay"]') || stageClone.querySelector('[data-eltype="question"]');
      if (qClone) qClone.style.display = 'none';

      const studentName = String(window.StudentState?.studentName || window.studentName || document.getElementById('info-name')?.textContent || '').trim();
      const className = String(window.StudentState?.className || window.className || document.getElementById('info-class')?.textContent || '').trim();

      overlay.innerHTML = `
        <!-- Cột trái trên: Slide bài giảng -->
        <div class="sli-essay-slide-col" style="grid-row:1/2;grid-column:1/2;min-height:0;overflow:auto;border:2px solid #e2e8f0;border-radius:10px;background:#fafafa;padding:8px;min-height:200px;max-height:50vh;">
          <div class="sli-essay-slide-preview" style="width:100%;"></div>
        </div>
        <!-- Cột trái dưới: Đính kèm tệp + Xem trước -->
        <div class="sli-essay-attach" style="grid-row:2/4;grid-column:1/2;display:flex;flex-direction:column;gap:6px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="font-weight:800;font-size:13px;color:#334155;">📎 Đính kèm tệp tin:</span>
            <button type="button" class="sli-essay-browse-btn" style="background:#1e5a7e;color:#fff;border:0;border-radius:6px;padding:6px 16px;font-weight:700;cursor:pointer;font-size:13px;">Browse</button>
            <button type="button" class="sli-essay-img-btn" title="Chèn ảnh" style="background:#f59e0b;color:#fff;border:0;border-radius:6px;padding:6px 12px;font-weight:700;cursor:pointer;font-size:13px;">🖼️ Ảnh</button>
          </div>
          <div class="sli-essay-file-preview" style="min-height:50px;flex:1;overflow:auto;border:2px solid #e2e8f0;border-radius:10px;background:#f8fafc;padding:10px;display:flex;flex-direction:column;gap:6px;">
            <div data-placeholder="1" style="font-weight:700;font-size:12px;color:#94a3b8;text-align:center;">Xem trước file chèn</div>
          </div>
        </div>
        <!-- Cột phải: Toolbar + Editor + Gửi bài -->
        <div class="sli-essay-editor-col" style="grid-row:1/4;grid-column:2/3;display:flex;flex-direction:column;gap:0;min-height:0;">
          <div class="sli-essay-toolbar" style="display:flex;gap:4px;padding:7px 10px;background:linear-gradient(135deg,#f0fdf4,#ecfdf5);border:2px solid #86efac;border-radius:10px 10px 0 0;flex-wrap:wrap;align-items:center;">
            <button type="button" class="sli-essay-fmt" data-cmd="bold" title="In đậm" style="padding:5px 10px;border:1px solid #86efac;background:#fff;border-radius:6px;cursor:pointer;font-weight:bold;font-size:14px;">B</button>
            <button type="button" class="sli-essay-fmt" data-cmd="italic" title="In nghiêng" style="padding:5px 10px;border:1px solid #86efac;background:#fff;border-radius:6px;cursor:pointer;font-style:italic;font-size:14px;">I</button>
            <button type="button" class="sli-essay-fmt" data-cmd="underline" title="Gạch chân" style="padding:5px 10px;border:1px solid #86efac;background:#fff;border-radius:6px;cursor:pointer;text-decoration:underline;font-size:14px;">U</button>
            <span style="width:1px;height:20px;background:#86efac;margin:0 4px;"></span>
            <button type="button" class="sli-essay-fmt" data-cmd="insertOrderedList" title="Danh sách số" style="padding:5px 10px;border:1px solid #86efac;background:#fff;border-radius:6px;cursor:pointer;font-size:14px;">1.</button>
            <button type="button" class="sli-essay-fmt" data-cmd="insertUnorderedList" title="Gạch đầu dòng" style="padding:5px 10px;border:1px solid #86efac;background:#fff;border-radius:6px;cursor:pointer;font-size:14px;">•</button>
            <span style="width:1px;height:20px;background:#86efac;margin:0 4px;"></span>
            <button type="button" class="sli-essay-fmt" data-cmd="justifyLeft" title="Căn trái" style="padding:5px 10px;border:1px solid #86efac;background:#fff;border-radius:6px;cursor:pointer;font-size:13px;">⫷</button>
            <button type="button" class="sli-essay-fmt" data-cmd="justifyCenter" title="Căn giữa" style="padding:5px 10px;border:1px solid #86efac;background:#fff;border-radius:6px;cursor:pointer;font-size:13px;">☰</button>
          </div>
          <div class="sli-essay-editable" contenteditable="true" data-placeholder="Viết câu trả lời của bạn tại đây..."
            style="flex:1;min-height:150px;padding:14px;background:#fff;border:2px solid #e2e8f0;border-top:none;border-radius:0 0 10px 10px;color:#1e293b;line-height:1.7;overflow-y:auto;outline:none;font-size:15px;"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0 0;gap:10px;">
            <span class="sli-essay-counter" style="font-size:12px;color:#64748b;">0 ký tự</span>
            <button class="sli-essay-submit-btn" type="button" style="background:#1e5a7e;color:#fff;border:0;border-radius:10px;padding:12px 40px;font-weight:800;cursor:pointer;font-size:16px;box-shadow:0 2px 8px rgba(30,90,126,0.3);">Gửi bài</button>
          </div>
          <div class="sli-essay-feedback" style="text-align:center;padding:4px 0 0;"></div>
        </div>
      `;

      // Chèn nội dung slide vào cột trái
      const previewHost = overlay.querySelector('.sli-essay-slide-preview');
      if (previewHost && stageClone) {
        // Render nhỏ gọn nội dung bài giảng
        stageClone.style.cssText = 'position:relative;width:100%;height:auto;min-height:100px;transform-origin:top left;';
        previewHost.appendChild(stageClone);
      }

      // Ẩn stage gốc, hiển thị overlay
      stage.style.display = 'none';
      host.appendChild(overlay);

      // --- Bind events ---
      const editor = overlay.querySelector('.sli-essay-editable');
      const counterEl = overlay.querySelector('.sli-essay-counter');
      const submitBtn = overlay.querySelector('.sli-essay-submit-btn');
      const feedbackEl = overlay.querySelector('.sli-essay-feedback');
      const filePreview = overlay.querySelector('.sli-essay-file-preview');

      // Format buttons
      overlay.querySelectorAll('.sli-essay-fmt').forEach(function(btn) {
        btn.addEventListener('click', function(e) {
          e.preventDefault();
          var cmd = btn.getAttribute('data-cmd');
          if (cmd) { document.execCommand(cmd, false, null); if (editor) editor.focus(); }
        });
      });

      // Character counter
      if (editor && counterEl) {
        var updatePlaceholder = function() {
          var text = (editor.textContent || '').trim();
          editor.classList.toggle('empty', !text);
        };
        updatePlaceholder();
        editor.addEventListener('input', function() {
          var len = (editor.textContent || '').length;
          counterEl.textContent = len + ' ký tự';
          updatePlaceholder();
        });
        editor.addEventListener('focus', updatePlaceholder);
        editor.addEventListener('blur', updatePlaceholder);
      }

      // Browse file button
      var browseBtn = overlay.querySelector('.sli-essay-browse-btn');
      if (browseBtn) {
        browseBtn.addEventListener('click', function(e) {
          e.preventDefault();
          var inp = document.createElement('input');
          inp.type = 'file';
          inp.onchange = async function() {
            var file = inp.files && inp.files[0];
            if (!file) return;
            browseBtn.disabled = true;
            try {
              var fd = new FormData();
              fd.append('file', file);
              fd.append('studentName', studentName);
              fd.append('slideNumber', String(slideNumber));
              var r = await fetch('/api/essay/attachment', { method: 'POST', body: fd });
              var d = await r.json();
              if (d && d.filePath) {
                _addEssayFilePreview(filePreview, d.filePath, d.originalName || file.name, d.mimeType || file.type);
                if (editor) {
                  editor.focus();
                  if (/^image\//i.test(file.type)) {
                    document.execCommand('insertHTML', false, '<img src="' + _escHtml(d.filePath) + '" style="max-width:100%;border-radius:8px;margin:4px 0;">');
                  } else {
                    document.execCommand('insertHTML', false, '<a href="' + _escHtml(d.filePath) + '" target="_blank">📎 ' + _escHtml(d.originalName || file.name) + '</a> ');
                  }
                }
              }
            } catch (err) { console.error('Attach error:', err); }
            browseBtn.disabled = false;
          };
          inp.click();
        });
      }

      // Insert image button
      var imgBtn = overlay.querySelector('.sli-essay-img-btn');
      if (imgBtn) {
        imgBtn.addEventListener('click', function(e) {
          e.preventDefault();
          var inp = document.createElement('input');
          inp.type = 'file';
          inp.accept = 'image/*';
          inp.onchange = async function() {
            var file = inp.files && inp.files[0];
            if (!file) return;
            imgBtn.disabled = true;
            try {
              var fd = new FormData();
              fd.append('file', file);
              fd.append('studentName', studentName);
              fd.append('slideNumber', String(slideNumber));
              var r = await fetch('/api/essay/attachment', { method: 'POST', body: fd });
              var d = await r.json();
              if (d && d.filePath) {
                _addEssayFilePreview(filePreview, d.filePath, d.originalName || file.name, 'image/*');
                if (editor) {
                  editor.focus();
                  document.execCommand('insertHTML', false, '<img src="' + _escHtml(d.filePath) + '" style="max-width:100%;border-radius:8px;margin:4px 0;">');
                }
              }
            } catch (err) { console.error('Image upload error:', err); }
            imgBtn.disabled = false;
          };
          inp.click();
        });
      }

      // Submit button
      if (submitBtn) {
        submitBtn.addEventListener('click', async function() {
          var html = editor ? (editor.innerHTML || '').trim() : '';
          var text = editor ? (editor.textContent || '').trim() : '';
          if (!text && !/<\s*(img|a)\b/i.test(html)) {
            if (feedbackEl) feedbackEl.innerHTML = '<span style="color:#ef4444;font-weight:700;">⚠️ Vui lòng viết bài trước khi gửi</span>';
            return;
          }
          if (!studentName || !className) {
            if (feedbackEl) feedbackEl.innerHTML = '<span style="color:#ef4444;font-weight:700;">⚠️ Thiếu thông tin học sinh</span>';
            return;
          }
          submitBtn.disabled = true;
          submitBtn.textContent = '⏳ Đang gửi...';
          if (feedbackEl) feedbackEl.innerHTML = '<span style="color:#f59e0b;">⏳ Đang gửi bài...</span>';
          try {
            var res = await fetch('/api/submit-essay', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ studentName: studentName, className: className, slideNumber: slideNumber, essayText: html })
            });
            var data = await res.json().catch(function() { return null; });
            if (!data || !data.success) throw new Error((data && data.message) || 'Nộp bài thất bại');
            if (feedbackEl) feedbackEl.innerHTML = '<span style="color:#10b981;font-weight:800;">✅ Đã nộp bài thành công!</span>';
            submitBtn.textContent = '✓ Đã nộp';
            submitBtn.style.background = '#10b981';
            editor.setAttribute('contenteditable', 'false');
            editor.style.opacity = '0.7';
            // Emit event cho StudentApp
            if (window.StudentApp && window.StudentApp.submitEssay) {
              window.StudentApp.submitEssay(slideNumber, html);
            } else if (window.StudentState) {
              window.StudentState.markAnswered(slideNumber, true);
            }
          } catch (err) {
            if (feedbackEl) feedbackEl.innerHTML = '<span style="color:#ef4444;font-weight:700;">❌ ' + _escHtml(err.message) + '</span>';
            submitBtn.disabled = false;
            submitBtn.textContent = 'Gửi bài';
          }
        });
      }
    }

    if (mode === 'teacher') {
      if (host.__sliEssayMounted === slideNumber) return;
      host.__sliEssayMounted = slideNumber;

      // Ẩn element câu hỏi essay (box đen) trong stage
      if (qEl) qEl.style.display = 'none';

      // Tạo panel danh sách bài làm bên phải slide
      var oldPanel = host.querySelector('.sli-essay-teacher-panel');
      if (oldPanel) oldPanel.remove();

      var panel = document.createElement('div');
      panel.className = 'sli-essay-teacher-panel';
      panel.style.cssText = 'position:absolute;top:0;right:0;width:340px;height:100%;display:flex;flex-direction:column;background:#1a1a0f;border-left:2px solid #f59e0b;z-index:50;transition:width 0.3s;';
      panel.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;background:#1a1a0f;border-bottom:1px solid #f59e0b;flex-shrink:0;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="font-size:18px;">✍️</span>
            <div>
              <span style="font-weight:700;color:#fbbf24;font-size:13px;">Bài viết học sinh</span>
              <span id="submissionCount${slideNumber}" style="font-size:11px;color:#a8a29e;margin-left:6px;">Đang tải...</span>
            </div>
          </div>
          <button class="sli-essay-zoom-btn" type="button" title="Phóng to / Thu nhỏ" style="background:none;border:1px solid #f59e0b;border-radius:6px;padding:3px 8px;cursor:pointer;font-size:14px;color:#fbbf24;font-weight:700;">⛶</button>
        </div>
        <div id="uploadSubmissions${slideNumber}" style="flex:1;min-height:0;overflow:auto;background:#1a1a0f;">
          <div id="submissionList${slideNumber}" style="padding:8px;">
            <div style="text-align:center;color:#94a3b8;padding:20px;font-size:13px;">Chưa có học sinh nào nộp bài...</div>
          </div>
        </div>
      `;

      // Đảm bảo host có position relative để panel absolute hoạt động
      var hostPos = window.getComputedStyle(host).position;
      if (hostPos === 'static' || !hostPos) host.style.position = 'relative';

      host.appendChild(panel);

      // Zoom toggle: phóng to chiếm full / thu nhỏ
      var zoomBtn = panel.querySelector('.sli-essay-zoom-btn');
      if (zoomBtn) {
        zoomBtn.addEventListener('click', function(e) {
          e.preventDefault();
          var isExpanded = panel.getAttribute('data-expanded') === '1';
          if (isExpanded) {
            // Thu nhỏ
            panel.style.width = '340px';
            panel.style.position = 'absolute';
            panel.removeAttribute('data-expanded');
            if (stage) stage.style.display = '';
          } else {
            // Phóng to full
            panel.style.width = '100%';
            panel.style.position = 'absolute';
            panel.style.left = '0';
            panel.setAttribute('data-expanded', '1');
            if (stage) stage.style.display = 'none';
          }
        });
      }

      // Gọi hàm updateSubmissionsList có sẵn trong teacher.html
      try {
        if (typeof window.updateSubmissionsList === 'function') {
          window.updateSubmissionsList(slideNumber);
        }
      } catch (_) {}
    }
  }

  function _escHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function _addEssayFilePreview(container, filePath, fileName, mimeType) {
    if (!container) return;
    var placeholder = container.querySelector('[data-placeholder]');
    if (placeholder) placeholder.remove();

    var ext = String(fileName || '').split('.').pop().toLowerCase();
    var isImage = /^image\//i.test(mimeType) || /^(jpg|jpeg|png|gif|webp|svg|bmp)$/.test(ext);

    var wrap = document.createElement('div');
    wrap.style.cssText = 'position:relative;border:1px solid #e2e8f0;border-radius:6px;padding:6px;background:#fff;';

    if (isImage) {
      wrap.innerHTML = '<img src="' + filePath + '" style="max-width:100%;max-height:120px;border-radius:6px;cursor:pointer;" onclick="window.open(this.src)">';
    } else {
      wrap.innerHTML = '<a href="' + filePath + '" target="_blank" style="display:flex;align-items:center;gap:6px;padding:6px;color:#1e40af;font-weight:700;font-size:13px;text-decoration:none;">📎 ' + _escHtml(fileName) + '</a>';
    }

    var removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.textContent = '✕';
    removeBtn.style.cssText = 'position:absolute;top:2px;right:2px;background:#ef4444;color:#fff;border:0;border-radius:50%;width:18px;height:18px;font-size:10px;cursor:pointer;line-height:1;';
    removeBtn.addEventListener('click', function() {
      wrap.remove();
      if (!container.querySelector('div[style*="position:relative"]')) {
        var ph = document.createElement('div');
        ph.setAttribute('data-placeholder', '1');
        ph.style.cssText = 'font-weight:700;font-size:12px;color:#94a3b8;text-align:center;';
        ph.textContent = 'Xem trước file chèn';
        container.appendChild(ph);
      }
    });
    wrap.appendChild(removeBtn);
    container.appendChild(wrap);
  }

  function mountQuestionBundle(host, design, opts) {
    if (!host) return;
    const currentPage = (opts && Number.isFinite(opts.pageIndex)) ? opts.pageIndex : undefined;
    const bundle = findBundleInDesign(design, currentPage);

    const mode = (opts && opts.mode) || 'present';
    const isTeacher = (mode === 'teacher');
    const isStudent = (mode === 'student');
    if (!isTeacher && !isStudent) return;

    const slideNumber = getSlideNumberFromHostId(host.id);
    if (!slideNumber) return;

    // Xóa bar cũ nếu trang hiện tại không có câu hỏi
    if (!bundle) {
      const oldBar = document.querySelector('.sli-q-bar[data-slide="' + slideNumber + '"]');
      if (oldBar) oldBar.remove();
      return;
    }

    // Essay type: xử lý riêng - student thấy editor, teacher thấy static preview
    if (bundle.qtype === 'essay') {
      mountEssayInBundle(host, design, bundle, slideNumber, mode);
      return;
    }

    // Khởi tạo/khôi phục state
    if (!host.__sliQState) host.__sliQState = { selected: new Set(), submitted: false, revealed: false, sortOrder: [], fbAnswers: {} };
    const state = host.__sliQState;
    if (!state.sortOrder) state.sortOrder = [];
    if (!state.fbAnswers) state.fbAnswers = {};
    const isSortType = (bundle.qtype === 'sort' || bundle.qtype === 'sapxepcau');
    const isFillBlank = (bundle.qtype === 'fillblank');

    // Phục hồi trạng thái selected/submitted/revealed trên DOM sau khi re-render
    const stage = host.querySelector('.sli-stage');
    if (!stage) return;

    if (state.revealed) stage.classList.add('sli-q-revealed');
    if (state.submitted) stage.classList.add('sli-q-submitted');
    stage.querySelectorAll('.sli-q-opt').forEach(el => {
      const idx = Number(el.getAttribute('data-qidx'));
      if (isSortType) {
        if (state.sortOrder.includes(idx)) el.classList.add('sli-q-sorted');
      } else {
        if (state.selected.has(idx)) el.classList.add('sli-q-selected');
      }
    });

    // Sort: sử dụng vùng chứa (dropzone element) có sẵn trong design, hoặc tạo mới nếu chưa có
    var sortDropZone = null;
    var sortUpdateDrop = null;
    if (isSortType) {
      var optEls = stage.querySelectorAll('.sli-q-opt[data-qrole="option"]');
      var optCount = optEls.length;

      // Tìm dropzone element từ design (class sli-q-drop)
      sortDropZone = stage.querySelector('.sli-q-drop[data-qrole="dropzone"]');
      if (!sortDropZone) {
        // Fallback: tạo drop zone nếu design cũ chưa có
        var maxBottom = 0;
        optEls.forEach(function(el) {
          var t = parseFloat(el.style.top) || 0;
          var h = parseFloat(el.style.height) || 50;
          if (t + h > maxBottom) maxBottom = t + h;
        });
        var stageW = parseFloat(stage.dataset.w || 960);
        var stageH = parseFloat(stage.dataset.h || 540);
        var dropTop = maxBottom + 20;
        var dropH = Math.max(stageH - dropTop - 10, 80);
        if (dropTop + 90 > stageH) {
          var newH = dropTop + 100;
          stage.style.height = newH + 'px';
          stage.dataset.h = String(newH);
        }
        sortDropZone = document.createElement('div');
        sortDropZone.className = 'sli-q-drop';
        sortDropZone.setAttribute('data-qrole', 'dropzone');
        sortDropZone.style.cssText = 'position:absolute;left:20px;top:' + dropTop + 'px;width:' + (stageW - 40) + 'px;min-height:' + dropH + 'px;border:3px dashed #93c5fd;border-radius:12px;background:rgba(239,246,255,0.5);padding:10px;overflow:hidden;box-sizing:border-box;';
        stage.appendChild(sortDropZone);
      }

      // Xóa nội dung cũ trong dropzone, thay bằng slot grid
      sortDropZone.innerHTML = '';
      sortDropZone.style.display = 'flex';
      sortDropZone.style.flexWrap = 'wrap';
      sortDropZone.style.gap = '8px';
      sortDropZone.style.alignContent = 'flex-start';
      sortDropZone.style.overflow = 'hidden';

      sortUpdateDrop = function() {
        sortDropZone.innerHTML = '';
        for (var si = 0; si < optCount; si++) {
          var slot = document.createElement('div');
          slot.className = 'sli-q-sort-slot';
          slot.dataset.slotIndex = si;
          // Tìm item đã chọn cho slot này
          var chosen = (si < state.sortOrder.length) ? state.sortOrder[si] : -1;
          if (chosen >= 0) {
            var srcEl = stage.querySelector('.sli-q-opt[data-qidx="' + chosen + '"]');
            var txt = srcEl ? (srcEl.textContent || '').replace(/^\d+[\.\)]\s*/, '').trim() : String(chosen + 1);
            slot.innerHTML = '<span class="sli-q-sort-num">' + (si + 1) + '</span><span>' + txt.replace(/</g, '&lt;') + '</span>';
            slot.classList.add('filled');
            slot.dataset.qidx = chosen;
            // Click slot đã chọn → bỏ chọn
            (function(idx, qIdx) {
              slot.addEventListener('click', function(ev) {
                ev.stopPropagation();
                if (state.submitted || state.revealed) return;
                state.sortOrder.splice(idx, 1);
                var srcOpt = stage.querySelector('.sli-q-opt[data-qidx="' + qIdx + '"]');
                if (srcOpt) srcOpt.classList.remove('sli-q-sorted');
                sortUpdateDrop();
              });
            })(si, chosen);
          } else {
            slot.innerHTML = '<span class="sli-q-sort-num">' + (si + 1) + '</span><span class="sli-q-sort-empty">—</span>';
          }
          sortDropZone.appendChild(slot);
        }
      };
      sortUpdateDrop();
      stage.__sliQSortUpdate = sortUpdateDrop;
    }

    // Fillblank: thay fb-blank spans thành slot tương tác + tạo word bank
    if (isFillBlank && bundle.blanks && bundle.blanks.length > 0 && !stage.__sliQFbInit) {
      stage.__sliQFbInit = true;
      var promptEl = stage.querySelector('[data-qrole="prompt"][data-qtype="fillblank"]');
      if (promptEl) {
        var blankSpans = promptEl.querySelectorAll('span.fb-blank[data-fb-answer]');
        blankSpans.forEach(function(s, idx) {
          if (bundle.fbMode === 'type') {
            var inp = document.createElement('input');
            inp.type = 'text';
            inp.className = 'sli-fb-input';
            inp.setAttribute('data-fb-idx', String(idx));
            inp.placeholder = '(' + (idx + 1) + ')';
            inp.autocomplete = 'off';
            // Khôi phục giá trị đã nhập
            if (state.fbAnswers[idx]) inp.value = state.fbAnswers[idx];
            inp.addEventListener('input', function() {
              if (state.submitted || state.revealed) return;
              state.fbAnswers[idx] = inp.value;
            });
            s.parentNode.replaceChild(inp, s);
          } else {
            var slot = document.createElement('span');
            slot.className = 'sli-fb-slot';
            slot.setAttribute('data-fb-idx', String(idx));
            slot.setAttribute('data-fb-answer', bundle.blanks[idx].answer);
            // Khôi phục giá trị đã chọn
            if (state.fbAnswers[idx]) {
              slot.textContent = state.fbAnswers[idx];
              slot.classList.add('filled');
            } else {
              slot.innerHTML = '<span class="sli-fb-placeholder">(' + (idx + 1) + ')</span>';
            }
            // Click slot → bỏ chọn nếu filled, hoặc chọn active nếu trống
            slot.addEventListener('click', function(ev) {
              ev.stopPropagation();
              if (state.submitted || state.revealed) return;
              if (slot.classList.contains('filled')) {
                // Bỏ chọn: trả từ về bank
                var word = state.fbAnswers[idx];
                delete state.fbAnswers[idx];
                slot.classList.remove('filled');
                slot.innerHTML = '<span class="sli-fb-placeholder">(' + (idx + 1) + ')</span>';
                var bank = stage.querySelector('.sli-fb-bank');
                if (bank) {
                  var chips = bank.querySelectorAll('.sli-fb-chip');
                  for (var ci = 0; ci < chips.length; ci++) {
                    if (chips[ci].classList.contains('used') && chips[ci].getAttribute('data-fb-word') === word) {
                      chips[ci].classList.remove('used');
                      break;
                    }
                  }
                }
              } else {
                // Chọn ô trống: đánh dấu active
                promptEl.querySelectorAll('.sli-fb-slot.active').forEach(function(s) { s.classList.remove('active'); });
                slot.classList.add('active');
              }
            });
            s.parentNode.replaceChild(slot, s);
          }
        });

        // Word bank (chỉ cho mode select)
        if (bundle.fbMode === 'select') {
          var words = bundle.blanks.map(function(b) { return b.answer; });
          (bundle.distractors || []).forEach(function(d) { if (d) words.push(d); });
          // Trộn ngẫu nhiên
          for (var wi = words.length - 1; wi > 0; wi--) {
            var wj = Math.floor(Math.random() * (wi + 1));
            var tmp = words[wi]; words[wi] = words[wj]; words[wj] = tmp;
          }
          var bankDiv = document.createElement('div');
          bankDiv.className = 'sli-fb-bank';
          words.forEach(function(w) {
            var chip = document.createElement('span');
            chip.className = 'sli-fb-chip';
            chip.setAttribute('data-fb-word', w);
            chip.textContent = w;
            // Khôi phục trạng thái used
            var usedValues = Object.values(state.fbAnswers);
            var usedCount = usedValues.filter(function(v) { return v === w; }).length;
            if (usedCount > 0) {
              var sameWordChips = bankDiv.querySelectorAll('.sli-fb-chip[data-fb-word="' + CSS.escape(w) + '"].used');
              if (sameWordChips.length < usedCount) chip.classList.add('used');
            }
            chip.addEventListener('click', function(ev) {
              ev.stopPropagation();
              if (state.submitted || state.revealed) return;
              if (chip.classList.contains('used')) return;
              // Ưu tiên ô đang active, nếu không thì ô trống đầu tiên
              var activeSlot = promptEl.querySelector('.sli-fb-slot.active:not(.filled)');
              var emptySlots = promptEl.querySelectorAll('.sli-fb-slot:not(.filled)');
              if (emptySlots.length === 0) return;
              var targetSlot = activeSlot || emptySlots[0];
              var si = Number(targetSlot.getAttribute('data-fb-idx'));
              state.fbAnswers[si] = w;
              targetSlot.textContent = w;
              targetSlot.classList.remove('active');
              targetSlot.classList.add('filled');
              chip.classList.add('used');
            });
            bankDiv.appendChild(chip);
          });
          // Đặt word bank ngay dưới prompt element
          promptEl.style.overflow = 'visible';
          var promptRect = promptEl.getBoundingClientRect();
          var stageRect = stage.getBoundingClientRect();
          var scaleX = parseFloat(stage.dataset.w || 960) / stageRect.width;
          bankDiv.style.cssText = 'position:absolute;left:0;right:0;bottom:-' + Math.round(10 * scaleX) + 'px;transform:translateY(100%);z-index:10;';
          promptEl.appendChild(bankDiv);
        }
      }
    }

    // Event delegation cho click option (chỉ đăng ký 1 lần trên stage)
    if (!stage.__sliQClick) {
      stage.__sliQClick = true;
      stage.addEventListener('click', function(e) {
        var optEl = e.target.closest('.sli-q-opt[data-qrole="option"]');
        if (!optEl) return;
        if (state.submitted || state.revealed) return;

        var idx = Number(optEl.getAttribute('data-qidx'));
        if (isSortType) {
          // Sort: toggle in/out of sort order
          if (optEl.classList.contains('sli-q-sorted')) {
            state.sortOrder = state.sortOrder.filter(function(i) { return i !== idx; });
            optEl.classList.remove('sli-q-sorted');
          } else {
            state.sortOrder.push(idx);
            optEl.classList.add('sli-q-sorted');
          }
          if (stage.__sliQSortUpdate) stage.__sliQSortUpdate();
        } else if (bundle.qtype === 'choice' || bundle.qtype === 'boolean') {
          // Single select: bỏ chọn tất cả, chọn cái được click
          if (state.selected.has(idx)) {
            state.selected.clear();
            stage.querySelectorAll('.sli-q-opt').forEach(el => el.classList.remove('sli-q-selected'));
          } else {
            state.selected.clear();
            stage.querySelectorAll('.sli-q-opt').forEach(el => el.classList.remove('sli-q-selected'));
            state.selected.add(idx);
            optEl.classList.add('sli-q-selected');
          }
        } else if (bundle.qtype === 'multiple') {
          // Multi select: toggle
          if (state.selected.has(idx)) {
            state.selected.delete(idx);
            optEl.classList.remove('sli-q-selected');
          } else {
            state.selected.add(idx);
            optEl.classList.add('sli-q-selected');
          }
        }
      });
    }

    // Tạo thanh nút hành động (fixed ở cuối màn hình)
    const frame = host.closest('.sli-present-frame');

    // Xóa bar cũ nếu có (tìm trong body)
    const oldBar = document.querySelector('.sli-q-bar[data-slide="' + slideNumber + '"]');
    if (oldBar) oldBar.remove();

    const bar = document.createElement('div');
    bar.className = 'sli-q-bar';
    bar.setAttribute('data-slide', slideNumber);

    if (isTeacher) {
      // Nút Xem đáp án đã chuyển sang QTP toolbar — không tạo sli-q-bar cho teacher
    }

    if (false && isTeacher) {
      if (!state.revealed) {
        const btn = document.createElement('button');
        btn.className = 'sli-q-reveal-btn';
        btn.textContent = '👁 Xem đáp án';
        btn.onclick = function() {
          state.revealed = true;
          stage.classList.add('sli-q-revealed');
          // Sort reveal: đánh dấu đúng/sai trên các slot
          if (isSortType && sortDropZone) {
            var slots = sortDropZone.querySelectorAll('.sli-q-sort-slot');
            var allCorrect = true;
            slots.forEach(function(slot, i) {
              var chosen = (i < state.sortOrder.length) ? state.sortOrder[i] : -1;
              if (chosen === i) {
                slot.classList.add('correct');
              } else {
                slot.classList.add('wrong');
                allCorrect = false;
              }
              var correctEl = stage.querySelector('.sli-q-opt[data-qidx="' + i + '"]');
              var correctTxt = correctEl ? (correctEl.textContent || '').replace(/^\d+[\.\)]\s*/, '').trim() : '';
              if (correctTxt && chosen !== i) {
                var fix = document.createElement('span');
                fix.style.cssText = 'margin-left:8px;color:#16a34a;font-size:0.85em;';
                fix.textContent = '→ ' + correctTxt;
                slot.appendChild(fix);
              }
            });
            var fb = document.createElement('div');
            fb.className = 'sli-q-sort-result';
            fb.style.cssText = 'width:100%;text-align:center;padding:8px;font-weight:700;font-size:16px;border-radius:8px;margin-top:4px;';
            if (state.sortOrder.length === 0) {
              fb.textContent = 'Chưa có học sinh trả lời';
              fb.style.background = '#fef3c7'; fb.style.color = '#b45309';
            } else if (allCorrect) {
              fb.textContent = '✅ Đáp án đúng!';
              fb.style.background = '#dcfce7'; fb.style.color = '#16a34a';
            } else {
              fb.textContent = '❌ Sai thứ tự';
              fb.style.background = '#fee2e2'; fb.style.color = '#ef4444';
            }
            sortDropZone.appendChild(fb);
          }
          // Fillblank reveal: đánh dấu đúng/sai trên từng slot/input
          if (isFillBlank && bundle.blanks) {
            var fbPrompt = stage.querySelector('[data-qrole="prompt"][data-qtype="fillblank"]');
            if (fbPrompt) {
              bundle.blanks.forEach(function(b) {
                var slotEl = fbPrompt.querySelector('.sli-fb-slot[data-fb-idx="' + b.idx + '"]');
                var inputEl = fbPrompt.querySelector('.sli-fb-input[data-fb-idx="' + b.idx + '"]');
                var userAns = state.fbAnswers[b.idx] || '';
                var correct = userAns.trim().toLowerCase() === b.answer.trim().toLowerCase();
                if (slotEl) {
                  var oldSlotFix = slotEl.querySelector('.sli-fb-correct-answer');
                  if (oldSlotFix) oldSlotFix.remove();
                  slotEl.classList.add(correct ? 'correct' : 'wrong');
                  if (!correct) {
                    var fix = document.createElement('span');
                    fix.className = 'sli-fb-correct-answer';
                    fix.style.cssText = 'margin-left:6px;color:#16a34a;font-size:0.85em;font-weight:700;';
                    fix.textContent = '→ ' + b.answer;
                    slotEl.appendChild(fix);
                  }
                }
                if (inputEl) {
                  var oldInputFix = inputEl.parentNode && inputEl.parentNode.querySelector('.sli-fb-correct-answer[data-fb-idx="' + b.idx + '"]');
                  if (oldInputFix) oldInputFix.remove();
                  inputEl.classList.add(correct ? 'correct' : 'wrong');
                  inputEl.readOnly = true;
                  if (!correct) {
                    var fixSpan = document.createElement('span');
                    fixSpan.className = 'sli-fb-correct-answer';
                    fixSpan.setAttribute('data-fb-idx', String(b.idx));
                    fixSpan.style.cssText = 'margin-left:6px;color:#16a34a;font-size:0.85em;font-weight:700;';
                    fixSpan.textContent = '→ ' + b.answer;
                    inputEl.parentNode.insertBefore(fixSpan, inputEl.nextSibling);
                  }
                }
              });
              // Ẩn word bank
              var bankEl = fbPrompt.querySelector('.sli-fb-bank');
              if (bankEl) bankEl.style.display = 'none';
            }
          }
          bar.remove();
          if (typeof window.revealPreviewAnswer === 'function') {
            window.revealPreviewAnswer(slideNumber);
          }
        };
        bar.appendChild(btn);
      }
    }

    if (isStudent) {
      if (state.submitted) {
        const remainingMs = Math.max(0, 2200 - (Date.now() - Number(state.submittedAt || 0)));
        if (!state.submittedFeedbackHidden && remainingMs > 0) {
          const fb = document.createElement('div');
          fb.className = 'sli-q-feedback sent';
          fb.textContent = '✅ Đã gửi bài — chờ giáo viên công bố đáp án';
          bar.appendChild(fb);
          if (bar.__sliFeedbackTimer) clearTimeout(bar.__sliFeedbackTimer);
          bar.__sliFeedbackTimer = setTimeout(function() {
            state.submittedFeedbackHidden = true;
            try { bar.remove(); } catch (_) {}
          }, remainingMs);
        }
      } else {
        const btn = document.createElement('button');
        btn.className = 'sli-q-submit-btn';
        btn.textContent = '📤 Gửi đáp án';
        btn.onclick = function() {
          if (isFillBlank) {
            if (Object.keys(state.fbAnswers).length === 0) return;
          } else if (isSortType) {
            if (state.sortOrder.length === 0) return;
          } else {
            if (state.selected.size === 0) return;
          }
          state.submitted = true;
          state.submittedAt = Date.now();
          state.submittedFeedbackHidden = false;
          stage.classList.add('sli-q-submitted');

          // Xác định đáp án
          let answer, isCorrect;
          if (isFillBlank) {
            answer = {};
            var allCorrect = true;
            (bundle.blanks || []).forEach(function(b) {
              var userAns = state.fbAnswers[b.idx] || '';
              answer[b.idx] = userAns;
              if (userAns.trim().toLowerCase() !== b.answer.trim().toLowerCase()) allCorrect = false;
            });
            isCorrect = allCorrect;
          } else if (isSortType) {
            answer = state.sortOrder.slice();
            var correctOrder = [];
            for (var ci = 0; ci < bundle.optionCount; ci++) correctOrder.push(ci);
            isCorrect = answer.length === correctOrder.length && answer.every(function(v, i) { return v === correctOrder[i]; });
          } else if (bundle.qtype === 'choice') {
            answer = [...state.selected][0];
            isCorrect = bundle.correctIndices.includes(answer);
          } else if (bundle.qtype === 'boolean') {
            const selIdx = [...state.selected][0];
            answer = selIdx === 0 ? 'true' : 'false';
            isCorrect = bundle.correctIndices.includes(selIdx);
          } else if (bundle.qtype === 'multiple') {
            answer = [...state.selected].sort((a, b) => a - b);
            isCorrect = answer.length === bundle.correctIndices.length &&
              answer.every(i => bundle.correctIndices.includes(i));
          }

          // Gửi qua socket
          try {
            if (window.StudentSocket && typeof window.StudentSocket.submitAnswer === 'function') {
              window.StudentSocket.submitAnswer({
                slideNumber: slideNumber,
                answer: answer,
                questionType: bundle.qtype,
                isCorrect: isCorrect
              });
            }
          } catch (_) {}

          // Lưu pending result để hiển thị khi GV reveal
          try {
            if (!window._pendingResults) window._pendingResults = {};
            window._pendingResults[slideNumber] = {
              result: { isCorrect, userAnswer: answer, correctAnswer: bundle.correctIndices },
              slideEl: host,
              question: { type: bundle.qtype }
            };
          } catch (_) {}

          // Cập nhật UI
          btn.disabled = true;
          btn.textContent = '✅ Đã gửi bài';
          setTimeout(() => {
            if (!document.body.contains(bar)) return;
            bar.innerHTML = '';
            const fb = document.createElement('div');
            fb.className = 'sli-q-feedback sent';
            fb.textContent = '✅ Đã gửi bài — chờ giáo viên công bố đáp án';
            bar.appendChild(fb);
            if (bar.__sliFeedbackTimer) clearTimeout(bar.__sliFeedbackTimer);
            bar.__sliFeedbackTimer = setTimeout(function() {
              state.submittedFeedbackHidden = true;
              try { bar.remove(); } catch (_) {}
            }, 2200);
          }, 350);
        };
        bar.appendChild(btn);
      }
    }

    if (bar.children.length) document.body.appendChild(bar);
  }

  // Ẩn/hiện sli-q-bar theo slide hiện tại khi student chuyển slide
  document.addEventListener('student:slide:changed', function(e) {
    const current = e.detail && e.detail.to;
    document.querySelectorAll('.sli-q-bar').forEach(function(bar) {
      bar.style.display = (Number(bar.getAttribute('data-slide')) === current) ? '' : 'none';
    });
  });

  // Lắng nghe sự kiện reveal đáp án từ socket (dispatch từ teacher/student handlers)
  window.addEventListener('sli:q-reveal', function(e) {
    const slideNum = Number(e.detail && e.detail.slideNumber);
    if (!slideNum) return;
    ['sliTeacherHost', 'sliStudentHost'].forEach(prefix => {
      const host = document.getElementById(prefix + slideNum);
      if (!host || !host.__sliQState) return;
      host.__sliQState.revealed = true;
      const stage = host.querySelector('.sli-stage');
      if (stage) {
        stage.classList.add('sli-q-revealed');
        // Sort: đánh dấu đúng/sai trên các slot và hiện đáp án đúng
        var dropZone = stage.querySelector('.sli-q-drop[data-qrole="dropzone"]');
        if (dropZone && !dropZone.querySelector('.sli-q-sort-result')) {
          var slots = dropZone.querySelectorAll('.sli-q-sort-slot');
          var sortOrder = host.__sliQState.sortOrder || [];
          var allCorrect = true;
          slots.forEach(function(slot, i) {
            var chosen = (i < sortOrder.length) ? sortOrder[i] : -1;
            if (chosen === i) {
              slot.classList.add('correct');
            } else {
              slot.classList.add('wrong');
              allCorrect = false;
            }
            // Hiện thứ tự đúng bên cạnh
            var correctEl = stage.querySelector('.sli-q-opt[data-qidx="' + i + '"]');
            var correctTxt = correctEl ? (correctEl.textContent || '').replace(/^\d+[\.\)]\s*/, '').trim() : '';
            if (correctTxt && chosen !== i) {
              var fix = document.createElement('span');
              fix.style.cssText = 'margin-left:8px;color:#16a34a;font-size:0.85em;';
              fix.textContent = '→ ' + correctTxt;
              slot.appendChild(fix);
            }
          });
          // Thông báo kết quả
          var fb = dropZone.querySelector('.sli-q-sort-result');
          if (!fb) {
            fb = document.createElement('div');
            fb.className = 'sli-q-sort-result';
            fb.style.cssText = 'width:100%;text-align:center;padding:8px;font-weight:700;font-size:16px;border-radius:8px;margin-top:4px;';
            dropZone.appendChild(fb);
          }
          if (sortOrder.length === 0) {
            fb.textContent = 'Chưa chọn đáp án';
            fb.style.background = '#fef3c7';
            fb.style.color = '#b45309';
          } else if (allCorrect) {
            fb.textContent = '✅ Chính xác! +10 điểm';
            fb.style.background = '#dcfce7';
            fb.style.color = '#16a34a';
          } else {
            fb.textContent = '❌ Sai thứ tự';
            fb.style.background = '#fee2e2';
            fb.style.color = '#ef4444';
          }
        }
        // Fillblank: đánh dấu đúng/sai khi reveal từ socket
        var fbPromptReveal = stage.querySelector('[data-qrole="prompt"][data-qtype="fillblank"]');
        if (fbPromptReveal) {
          var fbSlots = fbPromptReveal.querySelectorAll('.sli-fb-slot, .sli-fb-input');
          var fbState = host.__sliQState.fbAnswers || {};
          fbSlots.forEach(function(el) {
            var idx = Number(el.getAttribute('data-fb-idx'));
            var answer = el.getAttribute('data-fb-answer') || '';
            // Tìm đáp án đúng từ design nếu không có data-fb-answer trên slot
            if (!answer) {
              var blankSpan = fbPromptReveal.querySelector('span.fb-blank[data-fb-idx="' + idx + '"]');
              if (blankSpan) answer = blankSpan.getAttribute('data-fb-answer') || '';
            }
            var userAns = fbState[idx] || (el.value != null ? el.value : (el.textContent || ''));
            var correct = userAns.trim().toLowerCase() === answer.trim().toLowerCase();
            var oldFixEl = null;
            if (el.tagName === 'INPUT') {
              oldFixEl = el.parentNode && el.parentNode.querySelector('.sli-fb-correct-answer[data-fb-idx="' + idx + '"]');
            } else {
              oldFixEl = el.querySelector('.sli-fb-correct-answer');
            }
            if (oldFixEl) oldFixEl.remove();
            el.classList.add(correct ? 'correct' : 'wrong');
            if (el.tagName === 'INPUT') el.readOnly = true;
            if (!correct && answer) {
              var fixEl = document.createElement('span');
              fixEl.className = 'sli-fb-correct-answer';
              fixEl.setAttribute('data-fb-idx', String(idx));
              fixEl.style.cssText = 'margin-left:6px;color:#16a34a;font-size:0.85em;font-weight:700;';
              fixEl.textContent = '→ ' + answer;
              if (el.tagName === 'INPUT') el.parentNode.insertBefore(fixEl, el.nextSibling);
              else el.appendChild(fixEl);
            }
          });
          var bankReveal = fbPromptReveal.querySelector('.sli-fb-bank');
          if (bankReveal) bankReveal.style.display = 'none';
        }
      }
      const bar = document.querySelector('.sli-q-bar[data-slide="' + slideNum + '"]');
      if (bar) bar.remove();
    });
  });

  // ===== SlideInfor Master Frame (iframe overlay) =====
  const _masterHostByParentSlide = new Map(); // parentSlideNumber -> host

  function getSlideNumberFromHostId(hostId) {
    const id = String(hostId || '');
    let m = id.match(/^sliTeacherHost(\d+)$/);
    if (m) return Number(m[1]);
    m = id.match(/^sliStudentHost(\d+)$/);
    if (m) return Number(m[1]);
    m = id.match(/^slideHost(\d+)$/);
    if (m) return Number(m[1]);
    return null;
  }

  function getQuestionById(childId) {
    const id = String(childId || '').trim();
    if (!id) return null;
    const arr = window.questions;
    if (!Array.isArray(arr)) return null;
    for (let i = 0; i < arr.length; i += 1) {
      const q = arr[i];
      if (!q || typeof q !== 'object') continue;
      if (q.id && String(q.id) === id) return { question: q, slideNumber: i + 1 };
    }
    return null;
  }

  function getQuestionBySlideNumber(slideNumber) {
    const n = Number(slideNumber);
    if (!Number.isFinite(n) || n <= 0) return null;
    const arr = window.questions;
    if (!Array.isArray(arr) || n > arr.length) return null;
    const q = arr[n - 1];
    if (!q || typeof q !== 'object') return null;
    return { question: q, slideNumber: n };
  }

  function getActiveChildForParent({ parentSlideNumber, design }) {
    const m = design && typeof design === 'object' ? design.sliMaster : null;
    if (!m || typeof m !== 'object') return null;
    const kids = Array.isArray(m.children) ? m.children.map((x) => String(x || '').trim()).filter(Boolean) : [];
    if (!kids.length) return null;

    // Runtime override (teacher/student sync): prefer child slideNumber if provided.
    try {
      const byParent = window.__sliMasterActiveChildByParentSlideNumber;
      const forced = byParent ? byParent[String(parentSlideNumber)] : null;
      if (forced != null) {
        // forced can be a slideNumber or an id
        const forcedNum = Number(forced);
        if (Number.isFinite(forcedNum) && forcedNum > 0) {
          const hit = getQuestionBySlideNumber(forcedNum);
          if (hit) return hit;
        }
        const forcedId = String(forced || '').trim();
        if (forcedId) {
          const hit = getQuestionById(forcedId);
          if (hit) return hit;
        }
      }
    } catch (_) {}

    const activeId = String(m.activeChildId || '').trim();
    const pickId = activeId && kids.includes(activeId) ? activeId : kids[0];
    return getQuestionById(pickId);
  }

  function buildMasterFrameSrcdoc() {
    // NOTE: This iframe runs same-origin via srcdoc and communicates with parent via postMessage.
    // It intentionally does NOT open sockets.
    return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    html, body { margin:0; padding:0; width:100%; height:100%; background:transparent; }
    body { font-family: system-ui, Segoe UI, Arial, sans-serif; overflow:hidden; }
    .wrap { width:100%; height:100%; box-sizing:border-box; background:rgba(255,255,255,0.96); border-radius:12px; overflow:hidden; display:flex; flex-direction:column; }
    .head { padding:10px 12px; border-bottom:1px solid rgba(15,23,42,0.10); display:flex; gap:10px; align-items:center; justify-content:space-between; }
    .title { font-weight:900; color:#0f172a; font-size:14px; }
    .meta { color:#64748b; font-size:12px; font-weight:700; }
    .body { padding:12px; overflow:auto; flex:1; min-height:0; }
    .prompt { white-space:pre-wrap; line-height:1.55; font-weight:900; color:#0f172a; margin:0 0 10px 0; }
    .actions { padding:10px 12px; border-top:1px solid rgba(15,23,42,0.10); display:flex; gap:10px; align-items:center; justify-content:center; }
    button { appearance:none; border:0; border-radius:10px; padding:10px 14px; font-weight:900; cursor:pointer; background:#0f172a; color:#fff; }
    button[disabled] { opacity:0.55; cursor:not-allowed; }
    .msg { font-size:12px; color:#64748b; font-weight:700; text-align:center; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="head">
      <div>
        <div class="title" id="t">Câu hỏi</div>
        <div class="meta" id="m"></div>
      </div>
      <div class="msg" id="status"></div>
    </div>
    <div class="body">
      <div class="prompt" id="prompt"></div>
      <div id="app"></div>
    </div>
    <div class="actions" id="actions" style="display:none;">
      <button id="submitBtn" type="button">Nộp bài</button>
    </div>
  </div>

  <script src="/modules/question-type-modules.js?v=20260107_10"></script>
  <script>
    (function(){
      const origin = window.location.origin;
      let payload = null;
      let ctrl = null;

      function setStatus(txt){
        const el = document.getElementById('status');
        if (el) el.textContent = String(txt || '');
      }

      function normalizeAnswerSpec(q){
        const t = String(q && q.type || '').trim();
        const a = (q && Object.prototype.hasOwnProperty.call(q, 'answer')) ? q.answer : null;
        if (t === 'boolean') {
          if (a === true || String(a) === 'true') return true;
          if (a === false || String(a) === 'false') return false;
          return null;
        }
        return a;
      }

      function isCorrect(q, ans){
        const t = String(q && q.type || '').trim();
        const spec = normalizeAnswerSpec(q);

        if (t === 'choice') {
          const correctIdx = Number(spec);
          const picked = Number(ans);
          if (!Number.isFinite(correctIdx) || !Number.isFinite(picked)) return false;
          return correctIdx === picked;
        }

        if (t === 'multiple') {
          const correctRaw = Array.isArray(spec) ? spec : String(spec || '').split(/\r?\n|\s*,\s*|\s*;\s*/g);
          const correct = correctRaw.map(x => Number(x)).filter(Number.isFinite).sort((a,b)=>a-b);
          const picked = Array.isArray(ans) ? ans.map(x => Number(x)).filter(Number.isFinite).sort((a,b)=>a-b) : [];
          if (correct.length !== picked.length) return false;
          for (let i=0;i<correct.length;i++){ if (correct[i] !== picked[i]) return false; }
          return true;
        }

        if (t === 'boolean') {
          if (spec == null) return false;
          return spec === !!ans;
        }

        if (t === 'fill') {
          const norm = (x) => String(x ?? '').trim().toLowerCase();
          const picked = norm(ans);
          if (!picked) return false;
          if (Array.isArray(spec)) return spec.map(norm).includes(picked);
          const s = String(spec ?? '');
          if (!s.trim()) return false;
          const alts = s.split(/\r?\n|\s*;\s*/g).map(norm).filter(Boolean);
          return alts.includes(picked);
        }

        // Default: unknown type -> cannot reliably score
        return false;
      }

      function render(p){
        payload = p || null;
        const q = payload && payload.question && typeof payload.question === 'object' ? payload.question : null;
        const role = String(payload && payload.role || '').toLowerCase();

        const title = document.getElementById('t');
        const meta = document.getElementById('m');
        const prompt = document.getElementById('prompt');
        const host = document.getElementById('app');
        const actions = document.getElementById('actions');
        const submitBtn = document.getElementById('submitBtn');

        if (!q || !host) {
          if (host) host.innerHTML = '';
          setStatus('');
          if (prompt) prompt.textContent = '';
          if (meta) meta.textContent = '';
          if (title) title.textContent = 'Câu hỏi';
          if (actions) actions.style.display = 'none';
          return;
        }

        const t = String(q.type || '').trim() || 'question';
        if (title) title.textContent = (role === 'student') ? 'Câu hỏi (trong master infor)' : 'Câu hỏi (preview)';
        if (meta) meta.textContent = payload && payload.childSlideNumber ? ('Slide ' + payload.childSlideNumber + ' • ' + t) : t;
        if (prompt) prompt.textContent = String(q.text || '').replace(/<[^>]+>/g, '').trim();

        host.innerHTML = '';
        ctrl = null;
        if (window.QuestionTypeModules && typeof window.QuestionTypeModules.renderInteractiveInto === 'function') {
          try {
            ctrl = window.QuestionTypeModules.renderInteractiveInto(host, q, {
              name: 'sli_master_' + String(payload.childSlideNumber || '0'),
              role,
              slideNumber: Number(payload.childSlideNumber || 0),
              parentSlideNumber: Number(payload.parentSlideNumber || 0),
              childSlideNumber: Number(payload.childSlideNumber || 0),
              studentName: (payload && payload.studentName) ? String(payload.studentName) : '',
              className: (payload && payload.className) ? String(payload.className) : ''
            });
          } catch (e) {
            ctrl = null;
          }
        }

        // Some question types (essay/upload) manage their own submit (REST upload) and are not auto-scored here.
        const canSubmit = (role === 'student') && (t !== 'upload') && (t !== 'essay');
        if (actions) actions.style.display = canSubmit ? 'flex' : 'none';
        if (submitBtn) submitBtn.disabled = !canSubmit;
        setStatus('');

        if (submitBtn) {
          submitBtn.onclick = function(){
            try {
              const ans = ctrl && typeof ctrl.getAnswer === 'function' ? ctrl.getAnswer() : null;
              const ok = isCorrect(q, ans);
              parent.postMessage({
                type: 'sliMasterChild:submit',
                parentSlideNumber: Number(payload.parentSlideNumber || 0),
                childSlideNumber: Number(payload.childSlideNumber || 0),
                answer: ans,
                isCorrect: !!ok
              }, origin);
              setStatus(ok ? '✅ Đúng' : '❌ Sai');
            } catch (e) {
              setStatus('Lỗi nộp bài');
            }
          };
        }
      }

      window.addEventListener('message', function(ev){
        try {
          if (!ev || ev.origin !== origin) return;
          const d = ev.data;
          if (!d || typeof d !== 'object') return;
          if (d.type === 'sliMasterChild:render') {
            // Defer a tick to ensure QuestionTypeModules is ready.
            setTimeout(function(){ render(d); }, 0);
          }
        } catch(e) {}
      });
    })();
  </script>
</body>
</html>`;
  }

  function mountSlideInforMasterFrame(host, design) {
    if (!host || !design || typeof design !== 'object') return;
    const parentSlideNumber = getSlideNumberFromHostId(host.id);
    if (!Number.isFinite(parentSlideNumber) || parentSlideNumber <= 0) return;
    const m = design.sliMaster;
    if (!m || typeof m !== 'object') return;

    const picked = getActiveChildForParent({ parentSlideNumber, design });
    if (!picked || !picked.question) return;

    const stage = host.querySelector ? host.querySelector('.sli-stage') : null;
    if (!stage) return;

    // Track host so update API can find it later.
    _masterHostByParentSlide.set(String(parentSlideNumber), host);

    let wrap = host.__sliMasterFrameWrap;
    if (!wrap || !wrap.parentElement) {
      wrap = document.createElement('div');
      wrap.className = 'sli-master-frame-wrap';
      wrap.style.position = 'absolute';
      wrap.style.boxSizing = 'border-box';
      wrap.style.zIndex = '99999';
      wrap.style.borderRadius = '12px';
      wrap.style.overflow = 'hidden';
      // Subtle border to hint it's a frame
      wrap.style.border = '1px solid rgba(15, 23, 42, 0.12)';
      wrap.style.background = 'transparent';

      const iframe = document.createElement('iframe');
      iframe.className = 'sli-master-frame';
      iframe.setAttribute('title', 'Master infor');
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.border = '0';
      iframe.style.display = 'block';
      iframe.style.background = 'transparent';
      iframe.srcdoc = buildMasterFrameSrcdoc();
      wrap.appendChild(iframe);
      stage.appendChild(wrap);
      host.__sliMasterFrameWrap = wrap;
      host.__sliMasterFrameIframe = iframe;

      iframe.addEventListener('load', () => {
        try {
          let sn = '';
          let cn = '';
          if ((host.id || '').startsWith('sliStudentHost')) {
            try { sn = String(window.studentName || '').trim(); } catch (_) { sn = ''; }
            try {
              const el = document.getElementById('infoClass');
              cn = el ? String(el.textContent || '').trim() : '';
            } catch (_) { cn = ''; }
          }
          iframe.contentWindow.postMessage({
            type: 'sliMasterChild:render',
            role: (host.id || '').startsWith('sliStudentHost') ? 'student' : 'teacher',
            parentSlideNumber,
            childSlideNumber: picked.slideNumber,
            question: picked.question,
            studentName: sn,
            className: cn
          }, window.location.origin);
        } catch (_) {}
      });
    }

    // Update geometry
    const frame = (m && m.frame && typeof m.frame === 'object') ? m.frame : { x: 320, y: 190, w: 1280, h: 620 };
    wrap.style.left = (Number(frame.x) || 0) + 'px';
    wrap.style.top = (Number(frame.y) || 0) + 'px';
    wrap.style.width = Math.max(50, Number(frame.w) || 50) + 'px';
    wrap.style.height = Math.max(50, Number(frame.h) || 50) + 'px';

    // Update content if changed
    const iframe = host.__sliMasterFrameIframe;
    if (iframe && iframe.contentWindow) {
      const last = host.__sliMasterFrameLastChildSlideNumber;
      if (Number(last) !== Number(picked.slideNumber)) {
        host.__sliMasterFrameLastChildSlideNumber = Number(picked.slideNumber);
        try {
          let sn = '';
          let cn = '';
          if ((host.id || '').startsWith('sliStudentHost')) {
            try { sn = String(window.studentName || '').trim(); } catch (_) { sn = ''; }
            try {
              const el = document.getElementById('infoClass');
              cn = el ? String(el.textContent || '').trim() : '';
            } catch (_) { cn = ''; }
          }
          iframe.contentWindow.postMessage({
            type: 'sliMasterChild:render',
            role: (host.id || '').startsWith('sliStudentHost') ? 'student' : 'teacher',
            parentSlideNumber,
            childSlideNumber: picked.slideNumber,
            question: picked.question,
            studentName: sn,
            className: cn
          }, window.location.origin);
        } catch (_) {}
      }
    }
  }

  function updateMasterFrame(parentSlideNumber) {
    const key = String(parentSlideNumber || '');
    const host = _masterHostByParentSlide.get(key);
    if (!host) return false;
    const d = host.__sliPresentDesign;
    if (!d) return false;
    try { mountSlideInforMasterFrame(host, d); } catch (_) { return false; }
    return true;
  }

  function attachAutoRerender(host, design, opts) {
    if (!host) return;

    // Always refresh the host's current design reference.
    const d = normalizeDesign(design);
    if (d) {
      try { host.__sliPresentDesign = d; } catch (_) {}
    }
    // Lưu mode để re-render giữ nguyên
    if (opts && opts.mode) {
      try { host.__sliPresentMode = opts.mode; } catch (_) {}
    }

    if (host.__sliPresentObserverAttached) return;
    host.__sliPresentObserverAttached = true;

    // NOTE: do NOT close over a specific design here.
    // This host can be reused across multiple SlideInfor designs (e.g., sequential child questions).
    const rerender = debounceRaf(() => {
      const cur = host.__sliPresentDesign;
      if (cur) renderIntoHost(host, cur, { mode: host.__sliPresentMode || 'present' });
    });

    // ResizeObserver is best (container size changes).
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => rerender());
      ro.observe(host);
      host.__sliPresentRO = ro;
    }

    // Window resize fallback/extra.
    window.addEventListener('resize', rerender, { passive: true });
    host.__sliPresentResizeHandler = rerender;

    // Visibility/orientation changes (some browsers don't trigger ResizeObserver reliably on display toggles)
    const onVis = () => {
      if (document.visibilityState === 'visible') rerender();
    };
    document.addEventListener('visibilitychange', onVis, { passive: true });
    window.addEventListener('orientationchange', rerender, { passive: true });
    host.__sliPresentVisHandler = onVis;
  }

  function applyCommonBody(isInfo) {
    ensureStyle();
    safeCall(() => document.body.classList.toggle('sli-present-info', !!isInfo));
  }

  function applyStudent({ slideEl, question }) {
    const q = question && typeof question === 'object' ? question : null;
    const design = q ? normalizeDesign(q.design) : null;
    const qt = q ? String(q.type || '').trim() : '';
    const isInfo = !!(q && (qt === 'info' || qt === 'masterinfor') && design);

    applyCommonBody(isInfo);

    if (slideEl && slideEl.classList) {
      slideEl.classList.toggle('sli-info-full', isInfo);
    }

    // Teacher-like: render into a dedicated fixed viewport to avoid clipping.
    const viewport = ensureStudentViewport();
    viewport.style.display = isInfo ? 'block' : 'none';

    // Xóa question bundle bar khi không phải info slide
    if (!isInfo) {
      document.querySelectorAll('.sli-q-bar').forEach(b => b.remove());
    }

    if (isInfo && slideEl) {
      const host = slideEl.querySelector('[id^="sliStudentHost"]') || slideEl.querySelector('[id^="slideHost"]');
      if (host) {
        // Build frame inside viewport and move host into it.
        let frame = viewport.querySelector('.sli-present-frame');
        if (!frame) {
          frame = document.createElement('div');
          frame.className = 'sli-present-frame';
          viewport.appendChild(frame);
        }

        // Restore tất cả host cũ trước khi move host mới
        frame.querySelectorAll('[id^="sliStudentHost"],[id^="slideHost"]').forEach(old => {
          if (old !== host) restoreEl(old);
        });

        moveElTo(host, frame);
        try { frame.style.position = 'relative'; } catch (_) {}

        // Student question bundles on narrow screens should use the full viewport,
        // not a desktop presentation frame that shrinks touch targets.
        try {
          if (shouldUseResponsiveBundleLayout(design, { mode: 'student' })) {
            frame.style.left = '0';
            frame.style.top = '0';
            frame.style.width = '100%';
            frame.style.height = '100%';
          } else {
            const m = getFrameMarginPx(viewport);
            const vp = getViewportSize();
            sizeFrame16x9WithBox({ boxW: vp.w, boxH: vp.h, marginPx: m, frameEl: frame });
          }
        } catch (_) {}

        // Ensure stage auto-fit is recomputed after frame sizing.
        try { rerenderSoon(host, design); } catch (_) {}

        host.style.cssText = 'width:100%;height:auto;min-height:100%;overflow-y:auto;overflow-x:hidden;';
        renderIntoHost(host, design, { mode: 'student' });
        attachAutoRerender(host, design, { mode: 'student' });

        // Đồng bộ nền viewport/frame với nền slide design
        try {
          const dBg = design && design.background && typeof design.background.color === 'string' ? design.background.color.trim() : '';
          if (dBg) {
            viewport.style.setProperty('background', dBg, 'important');
            frame.style.setProperty('background', dBg, 'important');
          }
        } catch (_) {}

        // Background music (SlideInfor-only)
        try { applyBgmForDesign(true, design); } catch (_) {}

        // Re-size frame on viewport changes.
        try {
          const resync = () => {
            try {
              if (shouldUseResponsiveBundleLayout(design, { mode: 'student' })) {
                frame.style.left = '0';
                frame.style.top = '0';
                frame.style.width = '100%';
                frame.style.height = '100%';
              } else {
                const m = getFrameMarginPx(viewport);
                const vp = getViewportSize();
                sizeFrame16x9WithBox({ boxW: vp.w, boxH: vp.h, marginPx: m, frameEl: frame });
              }
            } catch (_) {}
            try { rerenderSoon(host, design); } catch (_) {}
          };
          if (!viewport.__sliPresentFrameResizeHandler) {
            window.addEventListener('resize', resync, { passive: true });
            window.addEventListener('orientationchange', resync, { passive: true });
            viewport.__sliPresentFrameResizeHandler = resync;
          }
          if (!viewport.__sliPresentFrameVV && window.visualViewport) {
            try {
              window.visualViewport.addEventListener('resize', resync, { passive: true });
              viewport.__sliPresentFrameVV = true;
            } catch (_) {}
          }
        } catch (_) {}

        // When a slide becomes visible, some layouts report 0 size on the same tick.
        // 🚀 OPTIMIZED: Chỉ render 1 lần sau khi layout ổn định, thay vì 3 lần
        const deferredRender = () => {
          try { renderIntoHost(host, design, { mode: 'student' }); } catch (_) {}
        };
        // Sử dụng debounce để tránh render nhiều lần
        if (!host.__sliPendingRender) {
          host.__sliPendingRender = true;
          requestAnimationFrame(() => {
            host.__sliPendingRender = false;
            deferredRender();
          });
        }
      }
    } else {
      try { applyBgmForDesign(false, null); } catch (_) {}
      try { stopPresentAudios(viewport, { resetTime: true }); } catch (_) {}
      // Leaving info: restore ALL hosts back to their original slide containers.
      try {
        viewport.querySelectorAll('[id^="sliStudentHost"],[id^="slideHost"]').forEach(h => restoreEl(h));
      } catch (_) {}
    }
  }

  function applyTeacher({ viewportEl, question }) {
    const q = question && typeof question === 'object' ? question : null;
    const design = q ? normalizeDesign(q.design) : null;
    const qt = q ? String(q.type || '').trim() : '';
    const isInfo = !!(q && (qt === 'info' || qt === 'masterinfor') && design);

    applyCommonBody(isInfo);

    if (viewportEl && viewportEl.classList) {
      viewportEl.classList.toggle('sli-info-full', isInfo);
    }

    const overlay = ensureTeacherViewport();
    overlay.style.display = isInfo ? 'block' : 'none';

    // Xóa question bundle bar khi không phải info slide
    if (!isInfo) {
      document.querySelectorAll('.sli-q-bar').forEach(b => b.remove());
    }

    if (isInfo) {
      const scope = viewportEl || document;
      const host = scope.querySelector ? (scope.querySelector('[id^="sliTeacherHost"]') || scope.querySelector('[id^="slideHost"]')) : (document.querySelector('[id^="sliTeacherHost"]') || document.querySelector('[id^="slideHost"]'));
      if (host) {
        let frame = overlay.querySelector('.sli-present-frame');
        if (!frame) {
          frame = document.createElement('div');
          frame.className = 'sli-present-frame';
          overlay.appendChild(frame);
        }

        // Restore tất cả host cũ trước khi move host mới
        frame.querySelectorAll('[id^="sliTeacherHost"],[id^="slideHost"]').forEach(old => {
          if (old !== host) restoreEl(old);
        });

        moveElTo(host, frame);
        try { frame.style.position = 'relative'; } catch (_) {}

        // Presentation mode: full-width, không giới hạn 16:9
        const isPresentMode = document.body.classList.contains('presentation-mode');

        // Size frame against real viewport (same as student).
        if (!isPresentMode) {
          try {
            const m = getFrameMarginPx(overlay);
            const vp = getViewportSize();
            sizeFrame16x9WithBox({ boxW: vp.w, boxH: vp.h, marginPx: m, frameEl: frame });
          } catch (_) {}
        }

        host.style.cssText = 'width:100%;height:auto;min-height:100%;overflow-y:auto;overflow-x:hidden;';
        renderIntoHost(host, design, { mode: 'teacher' });
        attachAutoRerender(host, design, { mode: 'teacher' });

        // Đồng bộ nền viewport/frame với nền slide design
        try {
          const dBg = design && design.background && typeof design.background.color === 'string' ? design.background.color.trim() : '';
          if (dBg) {
            overlay.style.setProperty('background', dBg, 'important');
            frame.style.setProperty('background', dBg, 'important');
          }
        } catch (_) {}

        // Background music (SlideInfor-only)
        try { applyBgmForDesign(true, design); } catch (_) {}

        // Re-size + re-render on viewport changes.
        try {
          const resync = () => {
            if (!document.body.classList.contains('presentation-mode')) {
              try {
                const m = getFrameMarginPx(overlay);
                const vp = getViewportSize();
                sizeFrame16x9WithBox({ boxW: vp.w, boxH: vp.h, marginPx: m, frameEl: frame });
              } catch (_) {}
            }
            try { rerenderSoon(host, design); } catch (_) {}
          };
          if (!overlay.__sliPresentFrameResizeHandler) {
            window.addEventListener('resize', resync, { passive: true });
            window.addEventListener('orientationchange', resync, { passive: true });
            overlay.__sliPresentFrameResizeHandler = resync;
          }
          if (!overlay.__sliPresentFrameVV && window.visualViewport) {
            try {
              window.visualViewport.addEventListener('resize', resync, { passive: true });
              overlay.__sliPresentFrameVV = true;
            } catch (_) {}
          }
        } catch (_) {}

        // 🚀 OPTIMIZED: Chỉ render 1 lần sau khi layout ổn định
        const deferredRender = () => {
          try { renderIntoHost(host, design, { mode: 'teacher' }); } catch (_) {}
        };
        if (!host.__sliPendingRender) {
          host.__sliPendingRender = true;
          requestAnimationFrame(() => {
            host.__sliPendingRender = false;
            deferredRender();
          });
        }
      }
    } else {
      try { applyBgmForDesign(false, null); } catch (_) {}
      try { stopPresentAudios(overlay, { resetTime: true }); } catch (_) {}
      // Leaving info: restore ALL hosts back to their original container.
      try {
        overlay.querySelectorAll('[id^="sliTeacherHost"],[id^="slideHost"]').forEach(h => restoreEl(h));
      } catch (_) {}
    }
  }

  window.SlideInforPresent = {
    applyStudent,
    applyTeacher,
    renderIntoHost,
    updateMasterFrame
  };
})();
