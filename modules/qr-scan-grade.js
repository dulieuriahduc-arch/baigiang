// QR Scan Grade Popup (realtime)
// - Listens for server event: 'qrGradePopup'
// - Clears on 'syncSlide'
// - Renders a lightweight popup overlay with rows: NAME + TOTAL SCORE
// - Correct => green, Wrong => faded red

(function () {
  'use strict';

  const EVENT_NAME = 'qrGradePopup';
  const POPUP_ID = 'qrGradePopupV1';
  const STYLE_ID = 'qrGradePopupStyleV1';
  const TOGGLE_ID = 'qrGradePopupToggleV1';
  const STORAGE_KEY = 'qrGradePopupCollapsedV1';

  function safeCall(fn) {
    try { fn(); } catch (_) {}
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .qr-grade-popup{ position:fixed; right:16px; bottom:16px; width:min(420px, calc(100vw - 32px));
        max-height:40vh; overflow:hidden; z-index:999999; pointer-events:none; }
      .qr-grade-popup__card{ background:rgba(255,255,255,0.92); border:1px solid rgba(226,232,240,0.95);
        border-radius:12px; padding:10px 10px; box-shadow:0 12px 30px rgba(15,23,42,0.18); }
      .qr-grade-popup__title{ font:700 12px/1.2 system-ui,Segoe UI,Arial; color:#0f172a; margin:0 0 8px 0; opacity:0.9; }
      .qr-grade-popup__list{ display:flex; flex-direction:column; gap:6px; overflow:auto; max-height:32vh; padding-right:4px; }
      .qr-grade-popup__row{ display:flex; justify-content:space-between; gap:10px; align-items:center;
        border-radius:10px; padding:8px 10px; border:1px solid rgba(226,232,240,0.8); }
      .qr-grade-popup__name{ font:800 13px/1.1 system-ui,Segoe UI,Arial; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; color:#0f172a; }
      .qr-grade-popup__score{ font:900 13px/1.1 system-ui,Segoe UI,Arial; }
      .qr-grade-popup__row.is-correct{ background:rgba(16,185,129,0.12); border-color:rgba(16,185,129,0.35); }
      .qr-grade-popup__row.is-correct .qr-grade-popup__score{ color:rgba(5,150,105,0.95); }
      .qr-grade-popup__row.is-wrong{ background:rgba(239,68,68,0.10); border-color:rgba(239,68,68,0.20); opacity:0.75; }
      .qr-grade-popup__row.is-wrong .qr-grade-popup__score{ color:rgba(220,38,38,0.85); }

      /* Toggle tab (clickable) */
      .qr-grade-popup-toggle{ position:fixed; right:0; bottom:16px; z-index:1000000; pointer-events:auto; }
      .qr-grade-popup-toggle__btn{ border:1px solid rgba(226,232,240,0.95); border-right:none;
        background:rgba(255,255,255,0.92); color:#0f172a; box-shadow:0 12px 30px rgba(15,23,42,0.18);
        width:26px; height:54px; border-radius:12px 0 0 12px; font:900 16px/1 system-ui,Segoe UI,Arial;
        cursor:pointer; user-select:none; }
      .qr-grade-popup-toggle__btn:active{ transform: translateY(1px); }
    `;
    document.head.appendChild(style);
  }

  function getSocket() {
    // teacher.html and student.html both have global `socket`
    return (typeof window.socket !== 'undefined' && window.socket) ? window.socket : null;
  }

  function getCurrentSlideNumber() {
    const n = Number(window.selectedSlide);
    if (Number.isFinite(n) && n > 0) return n;
    const cs = Number(window.currentSlide);
    if (Number.isFinite(cs) && cs > 0) return cs;
    return null;
  }

  function ensurePopupHost() {
    ensureStyle();
    let host = document.getElementById(POPUP_ID);
    if (host) return host;

    host = document.createElement('div');
    host.id = POPUP_ID;
    host.className = 'qr-grade-popup';
    host.innerHTML = `
      <div class="qr-grade-popup__card">
        <div class="qr-grade-popup__title">📲 Quét QR • Điểm realtime</div>
        <div class="qr-grade-popup__list" id="${POPUP_ID}_list"></div>
      </div>
    `;
    document.body.appendChild(host);
    return host;
  }

  function ensureToggle() {
    ensureStyle();
    let wrap = document.getElementById(TOGGLE_ID);
    if (wrap) return wrap;

    wrap = document.createElement('div');
    wrap.id = TOGGLE_ID;
    wrap.className = 'qr-grade-popup-toggle';
    wrap.innerHTML = `<button type="button" class="qr-grade-popup-toggle__btn" aria-label="Toggle QR popup"></button>`;
    document.body.appendChild(wrap);
    return wrap;
  }

  function getCollapsed() {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      // Default: hidden
      if (v == null) return true;
      return v === '1';
    } catch (_) {
      return true;
    }
  }

  function setCollapsed(collapsed) {
    const host = document.getElementById(POPUP_ID);
    const toggle = document.getElementById(TOGGLE_ID);
    const btn = toggle ? toggle.querySelector('button') : null;

    if (host) host.style.display = collapsed ? 'none' : '';
    if (btn) btn.textContent = collapsed ? '<' : '>';

    try { localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0'); } catch (_) {}
  }

  function clearRows() {
    const list = document.getElementById(`${POPUP_ID}_list`);
    if (list) list.innerHTML = '';
  }

  function addRow(payload) {
    const list = document.getElementById(`${POPUP_ID}_list`);
    if (!list) return;

    const studentName = String(payload?.student_name || payload?.student_id || '').trim();
    const totalScore = payload?.total_score;
    const isCorrect = !!payload?.is_correct;
    const key = String(payload?.student_id || studentName || '').trim();
    if (!studentName) return;

    // one line per student in current question (client-side guard)
    const existing = list.querySelector(`[data-student="${CSS.escape(key)}"]`);
    if (existing) return;

    const row = document.createElement('div');
    row.className = `qr-grade-popup__row ${isCorrect ? 'is-correct' : 'is-wrong'}`;
    row.setAttribute('data-student', key);
    row.innerHTML = `
      <div class="qr-grade-popup__name">${escapeHtml(studentName)}</div>
      <div class="qr-grade-popup__score">${escapeHtml(String(totalScore ?? ''))}</div>
    `;

    list.appendChild(row);
    // keep newest at bottom (as requested "tự động thêm dòng")
    list.scrollTop = list.scrollHeight;
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function mount() {
    const socket = getSocket();
    if (!socket || typeof socket.on !== 'function') return;

    ensurePopupHost();
    const toggle = ensureToggle();
    const btn = toggle.querySelector('button');
    if (btn && !btn.__qrBound) {
      btn.__qrBound = true;
      btn.addEventListener('click', () => {
        setCollapsed(!getCollapsed());
      });
    }
    setCollapsed(getCollapsed());

    // Clear when slide changes
    safeCall(() => {
      socket.on('syncSlide', () => {
        clearRows();
      });
    });

    safeCall(() => {
      socket.on(EVENT_NAME, (payload) => {
        // Only show for current slide if provided
        const current = getCurrentSlideNumber();
        const qid = payload?.question_id;
        if (current != null && qid != null) {
          const qn = Number(qid);
          if (Number.isFinite(qn) && qn > 0 && qn !== Number(current)) return;
        }
        ensurePopupHost();
        // If currently hidden, still allow reopening manually; don't auto-pop open.
        if (getCollapsed()) return;
        addRow(payload);
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
