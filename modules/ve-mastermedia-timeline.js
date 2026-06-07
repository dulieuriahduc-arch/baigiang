/* ve-mastermedia-timeline.js
 * Visual Editor helper: show a cue button that follows media timeline progress for mastermedia.
 * - Renders a slim timeline track under the preview video/audio.
 * - Shows a pill button (time + "+ Lệnh hỏi") that moves with currentTime.
 * - Click pill: add question at current time.
 * - Click track: add question at clicked time.
 */

(function () {
  const Api = {};

  const STYLE_ID = 'veMastermediaCueTimelineStyles';
  const WRAP_ID = 'veMastermediaCueTimelineWrap';

  function clamp(n, lo, hi) {
    const x = Number(n);
    if (!Number.isFinite(x)) return lo;
    return Math.max(lo, Math.min(hi, x));
  }

  function fmtTime(t) {
    const s = Number(t);
    if (!Number.isFinite(s) || s < 0) return '00:00.0';
    const mm = Math.floor(s / 60);
    const ss = s - mm * 60;
    return `${String(mm).padStart(2, '0')}:${ss.toFixed(1).padStart(4, '0')}`;
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .ve-mmc-wrap{margin-top:10px}
      .ve-mmc-track{position:relative; height:12px; border-radius:999px; background:rgba(148,163,184,0.35); overflow:visible; cursor:pointer}
      .ve-mmc-progress{position:absolute; inset:0 auto 0 0; width:0%; height:12px; border-radius:999px; background:rgba(16,185,129,0.55)}
      .ve-mmc-markers{position:absolute; inset:0; pointer-events:none}
      .ve-mmc-marker{position:absolute; top:0; width:2px; height:12px; background:rgba(15,23,42,0.75); opacity:.8}

      .ve-mmc-pill{position:absolute; top: 20px; transform:translateX(-50%); z-index:3;
        border:2px solid rgba(234,88,12,0.55);
        background:rgba(253,186,116,0.95);
        color:#0f172a;
        border-radius:999px;
        padding:10px 16px;
        font-weight:900;
        cursor:pointer;
        white-space:nowrap;
        box-shadow:0 12px 26px rgba(15,23,42,0.18);
        line-height:1.1;
      }
      .ve-mmc-pill:active{transform:translateX(-50%) scale(0.98)}
      .ve-mmc-pill[disabled]{opacity:.65; cursor:not-allowed}
      .ve-mmc-pill-time{display:block; font-size:18px; font-weight:900; margin-bottom:2px}
      .ve-mmc-pill-label{display:block; font-size:16px; font-weight:900}

      .ve-mmc-pointer{position:absolute; top: 12px; transform:translateX(-50%); width:0; height:0;
        border-left:20px solid transparent;
        border-right:20px solid transparent;
        border-bottom:24px solid rgba(16,185,129,0.35);
        filter: drop-shadow(0 10px 18px rgba(15,23,42,0.14));
        pointer-events:none;
      }
      .ve-mmc-label{margin-top:6px; font-size:12px; color:#475569; font-weight:800}
    `;
    document.head.appendChild(style);
  }

  function findPreviewMedia(previewRoot) {
    try {
      if (!previewRoot) return null;
      return previewRoot.querySelector('video,audio');
    } catch {
      return null;
    }
  }

  function ensureWrap(previewRoot, insertAfterEl) {
    ensureStyles();
    let wrap = null;
    try {
      wrap = document.getElementById(WRAP_ID);
    } catch {}
    if (!wrap) {
      try { wrap = previewRoot.querySelector(`#${WRAP_ID}`); } catch {}
    }
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = WRAP_ID;
      wrap.className = 've-mmc-wrap';
      wrap.innerHTML = `
        <div class="ve-mmc-track" id="veMmcTrack" title="Click để chọn mốc thời gian">
          <div class="ve-mmc-progress" id="veMmcProgress"></div>
          <div class="ve-mmc-markers" id="veMmcMarkers"></div>
          <div class="ve-mmc-pointer" id="veMmcPointer"></div>
          <button type="button" class="ve-mmc-pill" id="veMmcPill" title="Thêm câu hỏi tại mốc đang phát">
            <span class="ve-mmc-pill-time" id="veMmcPillTime">00:00</span>
            <span class="ve-mmc-pill-label">+ Lệnh hỏi</span>
          </button>
        </div>
        <div class="ve-mmc-label" id="veMmcLabel"></div>
      `;
    }

    try {
      const p = insertAfterEl && insertAfterEl.parentElement ? insertAfterEl.parentElement : null;
      if (p) {
        if (wrap.parentElement !== p) {
          try { wrap.remove(); } catch {}
          p.insertBefore(wrap, insertAfterEl.nextSibling);
        } else {
          // keep order just after media
          if (wrap.previousSibling !== insertAfterEl) {
            try { wrap.remove(); } catch {}
            p.insertBefore(wrap, insertAfterEl.nextSibling);
          }
        }
      } else {
        // If we cannot find a parent to insert after, attach to previewRoot.
        if (wrap.parentElement !== previewRoot) {
          try { wrap.remove(); } catch {}
          previewRoot.appendChild(wrap);
        }
      }
    } catch {
      try {
        if (wrap.parentElement !== previewRoot) {
          try { wrap.remove(); } catch {}
          previewRoot.appendChild(wrap);
        }
      } catch {}
    }

    return wrap;
  }

  function setLeft(el, pct) {
    try { el.style.left = `${clamp(pct, 0, 100).toFixed(2)}%`; } catch {}
  }

  function renderMarkers(markersEl, markers, dur) {
    try {
      if (!markersEl) return;
      markersEl.innerHTML = '';
      if (!Array.isArray(markers) || !markers.length) return;
      const d = Number(dur);
      if (!Number.isFinite(d) || d <= 0) return;
      for (const m of markers) {
        const t = Number(m?.timeSec);
        if (!Number.isFinite(t) || t < 0) continue;
        const x = clamp((t / d) * 100, 0, 100);
        const el = document.createElement('div');
        el.className = 've-mmc-marker';
        el.style.left = `${x.toFixed(2)}%`;
        const title = m?.title ? String(m.title) : '';
        el.title = title ? `${fmtTime(t)} • ${title}` : fmtTime(t);
        markersEl.appendChild(el);
      }
    } catch {}
  }

  let __veMmcAuto = {
    rafId: 0,
    active: false,
    lastTickMs: 0,
    opts: null,
  };

  function nowMs() {
    try {
      if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') return performance.now();
    } catch {}
    return Date.now();
  }

  function cancelAutoLoop() {
    try {
      if (__veMmcAuto.rafId) {
        cancelAnimationFrame(__veMmcAuto.rafId);
      }
    } catch {}
    __veMmcAuto.rafId = 0;
    __veMmcAuto.active = false;
  }

  function autoLoop() {
    if (!__veMmcAuto.active) return;

    const t = nowMs();
    const minIntervalMs = Number(__veMmcAuto.opts?.minIntervalMs);
    const minMs = Number.isFinite(minIntervalMs) && minIntervalMs > 0 ? minIntervalMs : 140;

    if (!__veMmcAuto.lastTickMs || (t - __veMmcAuto.lastTickMs) >= minMs) {
      __veMmcAuto.lastTickMs = t;
      try {
        if (__veMmcAuto.opts && __veMmcAuto.opts.previewRoot) {
          Api.mountOrUpdate(__veMmcAuto.opts);
        }
      } catch {}
    }

    try {
      __veMmcAuto.rafId = requestAnimationFrame(autoLoop);
    } catch {
      // If RAF is not available, stop looping.
      cancelAutoLoop();
    }
  }

  Api.mountOrUpdate = function (opts) {
    try {
      const previewRoot = opts?.previewRoot;
      if (!previewRoot) return;

      const media = findPreviewMedia(previewRoot);
      if (!media) {
        Api.stop(previewRoot);
        return;
      }

      const mediaBlock = (media && typeof media.closest === 'function') ? (media.closest('.preview-media') || null) : null;
      const insertAfterEl = mediaBlock || media;
      const wrap = ensureWrap(previewRoot, insertAfterEl);

      const track = wrap.querySelector('#veMmcTrack');
      const progressEl = wrap.querySelector('#veMmcProgress');
      const labelEl = wrap.querySelector('#veMmcLabel');
      const pill = wrap.querySelector('#veMmcPill');
      const pillTime = wrap.querySelector('#veMmcPillTime');
      const pointer = wrap.querySelector('#veMmcPointer');
      const markersEl = wrap.querySelector('#veMmcMarkers');

      const cur = Number(media.currentTime || 0);
      const dur = Number(media.duration || 0);
      const pct = (Number.isFinite(dur) && dur > 0) ? clamp((cur / dur) * 100, 0, 100) : 0;

      if (progressEl) progressEl.style.width = `${pct.toFixed(2)}%`;
      if (pillTime) pillTime.textContent = fmtTime(cur).slice(0, 5);
      if (labelEl) {
        labelEl.textContent = (Number.isFinite(dur) && dur > 0)
          ? `Timeline: ${fmtTime(cur)} / ${fmtTime(dur)}`
          : `Timeline: ${fmtTime(cur)}`;
      }

      if (pill) {
        pill.disabled = !media;
        setLeft(pill, pct);
      }
      if (pointer) setLeft(pointer, pct);

      // markers
      try {
        const getMarkers = typeof opts?.getMarkers === 'function' ? opts.getMarkers : null;
        const markers = getMarkers ? getMarkers() : [];
        const sig = JSON.stringify({ dur: Number.isFinite(dur) ? Math.round(dur * 10) / 10 : 0, m: (markers || []).map(x => Number(x?.timeSec) || 0) });
        if (markersEl && markersEl.dataset.sig !== sig) {
          markersEl.dataset.sig = sig;
          renderMarkers(markersEl, markers, dur);
        }
      } catch {}

      // bind click handlers once
      if (track && !track.dataset.bound) {
        track.dataset.bound = '1';
        track.addEventListener('click', (ev) => {
          try {
            // if click on pill -> ignore (pill handler)
            const t = ev?.target && ev.target.closest ? ev.target.closest('#veMmcPill') : null;
            if (t) return;

            const rect = track.getBoundingClientRect();
            const x = Number(ev.clientX) - Number(rect.left);
            const ratio = rect.width > 0 ? clamp(x / rect.width, 0, 1) : 0;
            const cur2 = Number(media.currentTime || 0);
            const dur2 = Number(media.duration || 0);
            const timeSec = (Number.isFinite(dur2) && dur2 > 0) ? (ratio * dur2) : cur2;

            const onPickAtTime = typeof opts?.onPickAtTime === 'function' ? opts.onPickAtTime : null;
            if (onPickAtTime) onPickAtTime(Math.round(Math.max(0, timeSec) * 10) / 10, ev);
          } catch {}
        });
      }

      if (pill && !pill.dataset.bound) {
        pill.dataset.bound = '1';
        pill.addEventListener('click', (ev) => {
          try {
            ev?.preventDefault?.();
            ev?.stopPropagation?.();
            const cur2 = Number(media.currentTime || 0);
            const onPickAtCurrent = typeof opts?.onPickAtCurrent === 'function' ? opts.onPickAtCurrent : null;
            if (onPickAtCurrent) onPickAtCurrent(Math.round(Math.max(0, cur2) * 10) / 10, ev);
          } catch {}
        });
      }
    } catch {}
  };

  Api.enableAutoUpdate = function (opts) {
    try {
      __veMmcAuto.opts = opts || null;
      __veMmcAuto.active = true;
      __veMmcAuto.lastTickMs = 0;
      if (!__veMmcAuto.rafId) {
        __veMmcAuto.rafId = requestAnimationFrame(autoLoop);
      }
    } catch {}
  };

  Api.disableAutoUpdate = function () {
    cancelAutoLoop();
    __veMmcAuto.opts = null;
    __veMmcAuto.lastTickMs = 0;
  };

  Api.stop = function (previewRoot) {
    try {
      const wrap = document.getElementById(WRAP_ID);
      if (!wrap) return;

      // If a root is provided, only remove when the wrap is within that root.
      // This prevents other UI refresh loops (that don't have media) from removing
      // the currently visible timeline mounted elsewhere.
      try {
        if (previewRoot && previewRoot !== document) {
          if (typeof previewRoot.contains === 'function' && !previewRoot.contains(wrap)) return;
        }
      } catch {}

      if (wrap && wrap.parentElement) wrap.parentElement.removeChild(wrap);
    } catch {}
  };

  window.VeMastermediaTimeline = Api;
})();
