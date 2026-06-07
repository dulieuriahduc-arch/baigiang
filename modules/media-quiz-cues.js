/* MediaQuizCues
 * - Teacher: create/edit timestamp-based questions tied to current video/audio time
 * - Student: shows a small popup when playback reaches a cue, uses QuestionTypeModules to answer
 * - Transport via Socket.IO:
 *    - mediaQuiz:cues:init { bySlide }
 *    - mediaQuiz:cues { slideNumber, cues }
 *    - mediaQuiz:cues:set (teacher)
 *    - mediaQuiz:answer (student)
 */

(function () {
  const Api = {};

  const ROLE = { TEACHER: 'teacher', STUDENT: 'student' };

  let role = '';
  let getSlideIndex = null;
  let socket = null;

  const cuesBySlide = {}; // { [slideNumber]: Cue[] }
  const triggeredCueIds = new Set();

  const teacherFiredCueIdsBySlide = {}; // { [slideNumber]: Set<cueId> }

  let pollTimer = 0;
  let teacherFireTimer = 0;
  let uiMounted = false;
  let activePopup = null;

  let autoHydrateTimer = 0;
  let timelineTimer = 0;
  let lastHydrateSigBySlide = {}; // slideNumber -> signature
  let timelineEl = null;
  let teacherFormOpen = null;

  // Student: store last submitted result per cueId for deferred reveal
  const studentAnswerByCueId = {}; // { [cueId]: { isCorrect, points, ts } }

  // Teacher: popup for current cue control
  let activeTeacherCuePopup = null;

  function now() { return Date.now(); }

  function clamp(n, lo, hi) {
    const x = Number(n);
    if (!Number.isFinite(x)) return lo;
    return Math.max(lo, Math.min(hi, x));
  }

  function normalizeSrc(s) {
    const raw = String(s || '').trim();
    if (!raw) return '';
    try { return new URL(raw, window.location.href).toString(); } catch { return raw; }
  }

  function getSlideNumber() {
    const n = (typeof getSlideIndex === 'function') ? Number(getSlideIndex()) : NaN;
    return Number.isFinite(n) ? n : 0;
  }

  function getTeacherMediaEls() {
    try {
      const vp = document.getElementById('teacherSlideViewport');
      const root = vp || document;
      return Array.from(root.querySelectorAll('video,audio'));
    } catch {
      return [];
    }
  }

  function getStudentMediaEls() {
    try {
      const root = document.querySelector('.slide.active') || document;
      return Array.from(root.querySelectorAll('video,audio'));
    } catch {
      return [];
    }
  }

  function pickActiveMedia(els) {
    if (!Array.isArray(els) || !els.length) return null;
    const playing = els.find((m) => {
      try { return !m.paused && !m.ended; } catch { return false; }
    });
    return playing || els[0];
  }

  function getMediaKeyForEl(mediaEl) {
    if (!mediaEl) return '';
    try {
      return normalizeSrc(mediaEl.currentSrc || mediaEl.src || '');
    } catch {
      return '';
    }
  }

  function ensureBaseStyles() {
    if (document.getElementById('mediaQuizCuesStyles')) return;
    const style = document.createElement('style');
    style.id = 'mediaQuizCuesStyles';
    style.textContent = `
      .mqc-btn { position: fixed; right: 18px; bottom: 18px; z-index: 99998; }
      .mqc-btn button { border: 0; border-radius: 999px; padding: 10px 14px; font-weight: 800; cursor: pointer; }
      .mqc-overlay { position: fixed; inset: 0; background: rgba(2,6,23,0.45); display:none; z-index: 99999; align-items:center; justify-content:center; padding: 14px; }
      .mqc-overlay.mqc-overlay--student { background: transparent; -webkit-backdrop-filter: none; backdrop-filter: none; align-items:flex-end; justify-content:flex-end; pointer-events:none; }
      .mqc-overlay.mqc-overlay--student .mqc-dialog { pointer-events:auto; width: min(520px, 94vw); }
      .mqc-dialog { width: min(560px, 94vw); background: #ffffff; border-radius: 14px; box-shadow: 0 18px 50px rgba(0,0,0,0.25); overflow:hidden; }
      .mqc-head { padding: 12px 14px; display:flex; align-items:center; justify-content:space-between; gap:10px; border-bottom: 1px solid rgba(226,232,240,0.9); }
      .mqc-title { font-weight: 900; color: #0f172a; font-size: 14px; }
      .mqc-body { padding: 12px 14px; max-height: min(72vh, 640px); overflow:auto; }
      .mqc-row { display:flex; gap:10px; flex-wrap:wrap; margin: 10px 0; }
      .mqc-row label { font-size: 12px; font-weight: 800; color: #475569; display:block; margin-bottom: 6px; }
      .mqc-input, .mqc-select, .mqc-textarea { width: 100%; padding: 10px 12px; border-radius: 12px; border: 1px solid rgba(148,163,184,0.65); font-weight: 800; }
      .mqc-textarea { min-height: 92px; resize: vertical; }
      .mqc-actions { display:flex; gap:10px; padding: 12px 14px; border-top: 1px solid rgba(226,232,240,0.9); }
      .mqc-actions button { flex:1; border:0; border-radius: 12px; padding: 10px 12px; font-weight: 900; cursor:pointer; }
      .mqc-secondary { background: #e2e8f0; color:#0f172a; }
      .mqc-primary { background: #10b981; color:white; }
      .mqc-danger { background: #ef4444; color:white; }
      .mqc-smallnote { font-size: 12px; color:#64748b; font-weight: 700; margin-top: 6px; }
      .mqc-cuelist { margin-top: 10px; border-top: 1px dashed rgba(148,163,184,0.7); padding-top: 10px; }
      .mqc-cue { display:flex; align-items:center; justify-content:space-between; gap:10px; padding: 10px 0; border-bottom: 1px solid rgba(226,232,240,0.9); }
      .mqc-cue:last-child { border-bottom: 0; }
      .mqc-cue b { font-weight: 900; }
      .mqc-mini { font-size: 12px; color:#475569; font-weight: 700; }

      .mqc-timeline { margin-top: 10px; position: relative; height: 10px; border-radius: 999px; background: rgba(148,163,184,0.35); overflow: hidden; }
      .mqc-timeline[data-clickable="1"] { cursor: pointer; }
      .mqc-timeline-progress { position:absolute; inset:0 auto 0 0; width:0%; background: rgba(16,185,129,0.75); }
      .mqc-timeline-marker { position:absolute; top: 0; width: 2px; height: 100%; background: rgba(15,23,42,0.8); opacity: 0.85; }
      .mqc-timeline-marker[data-hit="1"] { background: rgba(239,68,68,0.9); }
      .mqc-timeline-label { margin-top: 6px; font-size: 12px; color:#475569; font-weight: 800; }

      .mqc-timeline-actions { margin-top: 10px; display:flex; gap:10px; justify-content:flex-end; }
      .mqc-timeline-actions button { border:0; border-radius: 12px; padding: 9px 12px; font-weight: 900; cursor:pointer; background: #10b981; color:white; }
    `;
    document.head.appendChild(style);
  }

  function normalizeLessonPathFromLocalStorage() {
    try {
      let p = localStorage.getItem('currentLesson') || 'questions.js';
      p = String(p || 'questions.js');
      if (p.startsWith('/')) p = p.slice(1);
      return p;
    } catch {
      return 'questions.js';
    }
  }

  function makeId(prefix) {
    const pre = String(prefix || 'id');
    return `${pre}_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
  }

  function fmtTime(t) {
    const s = Number(t);
    if (!Number.isFinite(s) || s < 0) return `${Number.isFinite(s) ? s.toFixed(1) : '0.0'}s`;
    const mm = Math.floor(s / 60);
    const ss = s - mm * 60;
    return `${String(mm).padStart(2, '0')}:${ss.toFixed(1).padStart(4, '0')}`;
  }

  function openStepOverlay(opts) {
    ensureBaseStyles();
    const title = String(opts?.title || '').trim() || 'Xác nhận';
    const bodyHtml = String(opts?.bodyHtml || '');
    const actions = Array.isArray(opts?.actions) ? opts.actions : [];

    const overlay = document.createElement('div');
    overlay.className = 'mqc-overlay';
    overlay.style.display = 'flex';
    overlay.innerHTML = `
      <div class="mqc-dialog" role="dialog" aria-modal="true">
        <div class="mqc-head">
          <div class="mqc-title">${escapeHtml(title)}</div>
          <button type="button" class="mqc-secondary" id="mqcStepClose" style="flex:0; padding:8px 10px; border-radius:10px; font-weight:900;">Đóng</button>
        </div>
        <div class="mqc-body">${bodyHtml}</div>
        <div class="mqc-actions" id="mqcStepActions"></div>
      </div>`;

    document.body.appendChild(overlay);

    const close = () => { try { overlay.remove(); } catch (_) {} };
    overlay.querySelector('#mqcStepClose')?.addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    const actionsHost = overlay.querySelector('#mqcStepActions');
    actions.forEach((a, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = a?.kind === 'primary' ? 'mqc-primary' : 'mqc-secondary';
      btn.textContent = String(a?.label || `OK ${idx + 1}`);
      btn.addEventListener('click', async () => {
        try {
          const r = a && typeof a.onClick === 'function' ? a.onClick({ overlay }) : null;
          if (r && typeof r.then === 'function') await r;
        } finally {
          if (!a || a.autoClose !== false) close();
        }
      });
      actionsHost?.appendChild(btn);
    });
  }

  function openConfirmAddAtTime(timeSec, onConfirm) {
    const t = Math.round(Number(timeSec) * 10) / 10;
    openStepOverlay({
      title: 'Thêm câu hỏi theo mốc',
      bodyHtml: `<div style="font-weight:900; color:#0f172a; margin-bottom:10px;">Thêm câu hỏi tại ${escapeHtml(fmtTime(t))}?</div>
        <div class="mqc-smallnote">Sau khi lưu, câu hỏi sẽ được chèn thành slide con của mastermedia.</div>`,
      actions: [
        { kind: 'secondary', label: 'Hủy', onClick() {} },
        { kind: 'primary', label: 'Tiếp tục', onClick() { if (typeof onConfirm === 'function') onConfirm(t); } }
      ]
    });
  }

  function openPickType(timeSec, onPicked) {
    const t = Math.round(Number(timeSec) * 10) / 10;
    const id = makeId('mqcTypePick');
    openStepOverlay({
      title: 'Chọn loại câu hỏi',
      bodyHtml: `
        <div style="margin-bottom:10px; font-weight:900; color:#0f172a;">Mốc: ${escapeHtml(fmtTime(t))}</div>
        <label style="display:block; font-size:12px; font-weight:800; color:#475569; margin-bottom:6px;">Loại</label>
        <select class="mqc-select" id="${escapeHtml(id)}">
          <option value="choice">Trắc nghiệm (1 đáp án)</option>
          <option value="multiple">Nhiều đáp án</option>
          <option value="boolean">Đúng/Sai</option>
          <option value="fill">Điền từ</option>
        </select>
        <div class="mqc-smallnote" style="margin-top:8px;">Chỉ hiển thị các loại có chấm điểm được trong popup mốc thời gian.</div>
      `,
      actions: [
        { kind: 'secondary', label: 'Quay lại', onClick() { openConfirmAddAtTime(t, (x) => openPickType(x, onPicked)); } },
        { kind: 'primary', label: 'Soạn câu hỏi', onClick({ overlay }) {
          const sel = overlay?.querySelector(`#${CSS.escape(id)}`);
          const type = sel ? String(sel.value || 'choice') : 'choice';
          if (typeof onPicked === 'function') onPicked({ timeSec: t, type });
        } }
      ]
    });
  }

  function getQuestionsDataOffset() {
    const qd = (window.questionsData && Array.isArray(window.questionsData)) ? window.questionsData : null;
    if (!qd) return 1;
    return (typeof qd[0] === 'string') ? 2 : 1;
  }

  function getSlideObjBySlideNumberFromQuestionsData(slideNumber) {
    const sn = Number(slideNumber);
    const qd = (window.questionsData && Array.isArray(window.questionsData)) ? window.questionsData : null;
    if (!qd) return null;
    const offset = getQuestionsDataOffset();
    const idx = (offset - 1) + (sn - offset);
    if (!Number.isFinite(idx) || idx < 0 || idx >= qd.length) return null;
    const raw = qd[idx];
    return (raw && typeof raw === 'object') ? raw : null;
  }

  function buildMasterMediaCuesFromLesson(slideNumber) {
    const sn = Number(slideNumber);
    if (!Number.isFinite(sn) || sn <= 0) return { cues: [], sig: '' };

    const qd = (window.questionsData && Array.isArray(window.questionsData)) ? window.questionsData : null;
    if (!qd) return { cues: [], sig: '' };

    const offset = getQuestionsDataOffset();
    const masterObj = getSlideObjBySlideNumberFromQuestionsData(sn);
    if (!masterObj || String(masterObj.type || '') !== 'mastermedia') return { cues: [], sig: '' };

    const masterId = masterObj.id ? String(masterObj.id) : `master_${sn}`;
    const slidesOnly = qd.slice(offset - 1);

    const cues = [];
    slidesOnly.forEach((s, i) => {
      if (!s || typeof s !== 'object') return;
      if (!s.parentMasterId || String(s.parentMasterId) !== masterId) return;
      const qt = String(s.type || '').toLowerCase();
      if (!qt) return;
      if (qt === 'master' || qt === 'masterinfor' || qt === 'mastermedia' || qt === 'peergrade' || qt === 'rubric' || qt === 'info' || qt === 'content' || qt === 'mindmap') return;

      const t = Number(s.timeSec);
      if (!Number.isFinite(t) || t < 0) return;

      const cueId = s.id ? String(s.id) : `cue_slide_${offset + i}`;
      const childSlideNumber = offset + i;
      const pointsRaw = Number(s.points ?? s.point ?? 1);
      const points = (Number.isFinite(pointsRaw) && pointsRaw > 0) ? Math.floor(pointsRaw) : 1;

      const question = { ...s };
      // Keep the question shape close to normal slides.
      try { delete question.parentMasterId; } catch {}
      try { delete question.timeSec; } catch {}
      try { delete question.points; } catch {}
      try { delete question.point; } catch {}

      cues.push({
        id: cueId,
        slideNumber: sn,
        childSlideNumber,
        timeSec: Math.round(t * 10) / 10,
        mediaSrc: '',
        points,
        question
      });
    });

    cues.sort((a, b) => Number(a.timeSec) - Number(b.timeSec));
    const sig = cues.map(c => `${String(c.id)}@${Number(c.timeSec).toFixed(1)}:${Number(c.points)}`).join('|');
    return { cues, sig };
  }

  function tryHydrateMasterMediaCuesForCurrentSlide() {
    const sn = getSlideNumber();
    if (!sn) return;
    const masterObj = getSlideObjBySlideNumberFromQuestionsData(sn);
    if (!masterObj || String(masterObj.type || '') !== 'mastermedia') return;

    const built = buildMasterMediaCuesFromLesson(sn);
    const sig = String(built.sig || '');
    if (!built.cues.length) return;

    const prevSig = String(lastHydrateSigBySlide[String(sn)] || '');
    if (sig && prevSig === sig) return;
    lastHydrateSigBySlide[String(sn)] = sig;

    upsertCues(sn, built.cues);
    if (role === ROLE.TEACHER) {
      emitSetCues(sn);
    }
  }

  function ensureTimelineMounted() {
    ensureBaseStyles();

    const make = () => {
      const wrap = document.createElement('div');
      wrap.className = 'mqc-timeline-wrap';
      wrap.innerHTML = `
        <div class="mqc-timeline" id="mqcTimeline">
          <div class="mqc-timeline-progress" id="mqcTimelineProgress"></div>
          <div class="mqc-timeline-markers" id="mqcTimelineMarkers"></div>
        </div>
        <div class="mqc-timeline-label" id="mqcTimelineLabel"></div>
        <div class="mqc-timeline-actions" id="mqcTimelineActions" style="display:none;">
          <button type="button" id="mqcAddNowBtn" title="Thêm câu hỏi tại thời điểm đang phát">+ Thêm câu hỏi (đang phát)</button>
        </div>
      `;
      return wrap;
    };

    const attachTo = (host) => {
      if (!host) return null;
      // Prefer to attach right after the first media element if possible.
      const media = host.querySelector && host.querySelector('video,audio');
      const wrap = make();
      try {
        if (media && media.parentElement) {
          media.parentElement.insertBefore(wrap, media.nextSibling);
        } else {
          host.appendChild(wrap);
        }
      } catch {
        try { host.appendChild(wrap); } catch {}
      }
      return wrap;
    };

    const host = (role === ROLE.TEACHER)
      ? (document.getElementById('teacherSlideViewport') || document.body)
      : (document.querySelector('.slide.active') || document.body);

    if (timelineEl && timelineEl.isConnected) {
      // Keep it in the right host when slide DOM changes.
      try {
        if (host && timelineEl.parentElement !== host && host.contains && !host.contains(timelineEl)) {
          host.appendChild(timelineEl);
        }
      } catch {}
      return;
    }

    timelineEl = attachTo(host);

    // Enable click-to-add flow for teacher on mastermedia slides.
    try {
      const bar = timelineEl && timelineEl.querySelector ? timelineEl.querySelector('#mqcTimeline') : null;
      if (bar && !bar.dataset.mqcBound) {
        bar.dataset.mqcBound = '1';
        bar.dataset.clickable = '1';
        bar.title = 'Click để thêm câu hỏi tại vị trí này';
        bar.addEventListener('click', (e) => {
          try {
            if (role !== ROLE.TEACHER) return;
            const sn = getSlideNumber();
            const masterObj = getSlideObjBySlideNumberFromQuestionsData(sn);
            if (!masterObj || String(masterObj.type || '') !== 'mastermedia') return;

            const root = document.getElementById('teacherSlideViewport') || document;
            const els = Array.from(root.querySelectorAll('video,audio'));
            const media = pickActiveMedia(els) || els[0] || null;
            const cur = media ? Number(media.currentTime || 0) : 0;
            const dur = media ? Number(media.duration || 0) : 0;

            const rect = bar.getBoundingClientRect();
            const x = Number(e.clientX) - Number(rect.left);
            const ratio = (rect.width > 0) ? clamp(x / rect.width, 0, 1) : 0;
            const t = (Number.isFinite(dur) && dur > 0) ? (ratio * dur) : cur;
            const timeSec = Math.round(Number(t) * 10) / 10;

            openConfirmAddAtTime(timeSec, (ts) => {
              openPickType(ts, ({ timeSec: ts2, type }) => {
                if (typeof teacherFormOpen === 'function') {
                  teacherFormOpen({ timeSec: ts2, type, insertChild: true });
                }
              });
            });
          } catch (_) {}
        });
      }
    } catch (_) {}

    // Teacher quick-add button at current playback time.
    try {
      const actions = timelineEl && timelineEl.querySelector ? timelineEl.querySelector('#mqcTimelineActions') : null;
      const btn = timelineEl && timelineEl.querySelector ? timelineEl.querySelector('#mqcAddNowBtn') : null;
      if (actions) actions.style.display = (role === ROLE.TEACHER) ? '' : 'none';
      if (btn && !btn.dataset.mqcBound) {
        btn.dataset.mqcBound = '1';
        btn.addEventListener('click', () => {
          try {
            if (role !== ROLE.TEACHER) return;
            const sn = getSlideNumber();
            const masterObj = getSlideObjBySlideNumberFromQuestionsData(sn);
            if (!masterObj || String(masterObj.type || '') !== 'mastermedia') return;

            const els = getTeacherMediaEls();
            const media = pickActiveMedia(els) || els[0] || null;
            const cur = media ? Number(media.currentTime || 0) : 0;
            const timeSec = Math.round(cur * 10) / 10;

            openPickType(timeSec, ({ timeSec: ts2, type }) => {
              if (typeof teacherFormOpen === 'function') {
                teacherFormOpen({ timeSec: ts2, type, insertChild: true });
              }
            });
          } catch (_) {}
        });
      }
    } catch (_) {}
  }

  function updateTimeline() {
    tryHydrateMasterMediaCuesForCurrentSlide();
    ensureTimelineMounted();
    if (!timelineEl) return;

    const sn = getSlideNumber();
    if (!sn) return;

    const masterObj = getSlideObjBySlideNumberFromQuestionsData(sn);
    const isMasterMedia = !!(masterObj && String(masterObj.type || '') === 'mastermedia');

    const cues = Array.isArray(cuesBySlide[String(sn)]) ? cuesBySlide[String(sn)] : [];

    // Hide when not relevant
    if (!isMasterMedia && (!cues || !cues.length)) {
      try { timelineEl.style.display = 'none'; } catch (_) {}
      return;
    }
    try { timelineEl.style.display = ''; } catch (_) {}

    const root = (role === ROLE.TEACHER)
      ? (document.getElementById('teacherSlideViewport') || document)
      : (document.querySelector('.slide.active') || document);

    const els = Array.from(root.querySelectorAll('video,audio'));
    const media = pickActiveMedia(els) || els[0] || null;
    const cur = media ? Number(media.currentTime || 0) : 0;
    const dur = media ? Number(media.duration || 0) : 0;

    const progressEl = timelineEl.querySelector('#mqcTimelineProgress');
    const markersEl = timelineEl.querySelector('#mqcTimelineMarkers');
    const labelEl = timelineEl.querySelector('#mqcTimelineLabel');

    if (progressEl && Number.isFinite(dur) && dur > 0) {
      const pct = Math.max(0, Math.min(1, Number.isFinite(cur) ? (cur / dur) : 0)) * 100;
      progressEl.style.width = `${pct.toFixed(2)}%`;
    } else if (progressEl) {
      progressEl.style.width = '0%';
    }

    if (labelEl) {
      if (Number.isFinite(dur) && dur > 0) {
        labelEl.textContent = `Tiến trình: ${cur.toFixed(1)}s / ${dur.toFixed(1)}s • Mốc hỏi: ${cues.length}`;
      } else {
        labelEl.textContent = `Tiến trình: ${cur.toFixed(1)}s • Mốc hỏi: ${cues.length}`;
      }
    }

    if (!markersEl) return;
    if (!Number.isFinite(dur) || dur <= 0) {
      markersEl.innerHTML = '';
      return;
    }

    const parts = cues.map((cue) => {
      const when = Number(cue?.timeSec);
      if (!Number.isFinite(when) || when < 0) return '';
      const left = Math.max(0, Math.min(1, when / dur)) * 100;
      const key = `${sn}:${String(cue?.id || '')}`;
      const hit = triggeredCueIds.has(key) ? '1' : '0';
      return `<div class="mqc-timeline-marker" data-hit="${hit}" style="left:${left.toFixed(2)}%"></div>`;
    }).filter(Boolean);
    markersEl.innerHTML = parts.join('');
  }

  function ensureTimelineClickBound() {
    try {
      const bar = timelineEl && timelineEl.querySelector ? timelineEl.querySelector('#mqcTimeline') : null;
      if (!bar) return;
      if (bar.dataset.mqcBound) return;
      bar.dataset.mqcBound = '1';
      bar.dataset.clickable = '1';
      bar.title = 'Click để thêm câu hỏi tại vị trí này';
      bar.addEventListener('click', (e) => {
        try {
          if (role !== ROLE.TEACHER) return;
          const sn = getSlideNumber();
          const masterObj = getSlideObjBySlideNumberFromQuestionsData(sn);
          if (!masterObj || String(masterObj.type || '') !== 'mastermedia') return;

          const root = document.getElementById('teacherSlideViewport') || document;
          const els = Array.from(root.querySelectorAll('video,audio'));
          const media = pickActiveMedia(els) || els[0] || null;
          const cur = media ? Number(media.currentTime || 0) : 0;
          const dur = media ? Number(media.duration || 0) : 0;

          const rect = bar.getBoundingClientRect();
          const x = Number(e.clientX) - Number(rect.left);
          const ratio = (rect.width > 0) ? clamp(x / rect.width, 0, 1) : 0;
          const t = (Number.isFinite(dur) && dur > 0) ? (ratio * dur) : cur;
          const timeSec = Math.round(Number(t) * 10) / 10;

          openConfirmAddAtTime(timeSec, (ts) => {
            openPickType(ts, ({ timeSec: ts2, type }) => {
              if (typeof teacherFormOpen === 'function') {
                teacherFormOpen({ timeSec: ts2, type, insertChild: true });
              }
            });
          });
        } catch (_) {}
      });
    } catch (_) {}
  }

  function ensureTeacherButton() {
    if (uiMounted) return;
    uiMounted = true;
    ensureBaseStyles();

    const wrap = document.createElement('div');
    wrap.className = 'mqc-btn';
    wrap.innerHTML = `<button type="button" id="mqcOpenBtn">⏱️ Câu hỏi theo thời gian</button>`;
    document.body.appendChild(wrap);

    const overlay = document.createElement('div');
    overlay.className = 'mqc-overlay';
    overlay.id = 'mqcOverlay';
    overlay.innerHTML = `
      <div class="mqc-dialog" role="dialog" aria-modal="true">
        <div class="mqc-head">
          <div class="mqc-title">Câu hỏi theo thời gian</div>
          <button type="button" id="mqcCloseBtn" class="mqc-secondary" style="flex:0; padding:8px 10px; border-radius:10px; font-weight:900;">Đóng</button>
        </div>
        <div class="mqc-body">
          <div class="mqc-row">
            <div style="flex:1; min-width: 160px;">
              <label>Thời điểm (giây)</label>
              <input class="mqc-input" id="mqcTimeSec" type="number" min="0" step="0.1" />
              <div class="mqc-smallnote" id="mqcMediaNote"></div>
            </div>
            <div style="width: 140px;">
              <label>Điểm</label>
              <input class="mqc-input" id="mqcPoints" type="number" min="1" step="1" value="1" />
            </div>
          </div>

          <div class="mqc-row">
            <div style="flex:1; min-width: 200px;">
              <label>Loại câu hỏi</label>
              <select class="mqc-select" id="mqcType">
                <option value="choice">Trắc nghiệm (1 đáp án)</option>
                <option value="multiple">Nhiều đáp án</option>
                <option value="boolean">Đúng/Sai</option>
                <option value="fill">Điền từ</option>
              </select>
            </div>
          </div>

          <div class="mqc-row">
            <div style="flex:1;">
              <label>Câu hỏi</label>
              <textarea class="mqc-textarea" id="mqcText" placeholder="Nhập nội dung câu hỏi..."></textarea>
              <div class="mqc-smallnote">Với “Điền từ”, dùng dấu “_” để tạo ô trống.</div>
            </div>
          </div>

          <div class="mqc-row" id="mqcOptionsRow">
            <div style="flex:1;">
              <label>Tuỳ chọn (mỗi dòng 1 đáp án)</label>
              <textarea class="mqc-textarea" id="mqcOptions" placeholder="Đáp án A\nĐáp án B\nĐáp án C..."></textarea>
            </div>
          </div>

          <div class="mqc-row" id="mqcAnswerRow">
            <div style="flex:1; min-width: 220px;">
              <label>Đáp án đúng</label>
              <input class="mqc-input" id="mqcAnswer" placeholder="Ví dụ: 0 (choice), 0,2 (multiple), true/false (boolean), từ cần điền (fill)" />
            </div>
          </div>

          <div class="mqc-row">
            <div style="flex:1;">
              <label>Xem trước</label>
              <div id="mqcPreviewHost" style="padding:12px; border-radius:12px; border:1px solid rgba(148,163,184,0.55); background: rgba(248,250,252,0.8);"></div>
              <div class="mqc-smallnote">Preview dùng lại module câu hỏi (tương tự học sinh sẽ thấy).</div>
            </div>
          </div>

          <div class="mqc-cuelist" id="mqcCueList"></div>
        </div>
        <div class="mqc-actions">
          <button type="button" class="mqc-secondary" id="mqcClearForm">Làm mới</button>
          <button type="button" class="mqc-primary" id="mqcSaveCue">Lưu mốc hỏi</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    let teacherProgressTimer = 0;
    let lastTeacherMediaEl = null;

    function close() {
      if (teacherProgressTimer) {
        clearInterval(teacherProgressTimer);
        teacherProgressTimer = 0;
      }
      lastTeacherMediaEl = null;
      overlay.style.display = 'none';
    }

    function open(opts) {
      try {
        const slideNumber = getSlideNumber();
        const els = getTeacherMediaEls();
        const media = pickActiveMedia(els);
        const t = media ? Number(media.currentTime || 0) : 0;
        const mediaSrc = media ? getMediaKeyForEl(media) : '';
        const prefillTime = (opts && Number.isFinite(Number(opts.timeSec)))
          ? Math.round(Number(opts.timeSec) * 10) / 10
          : (Math.round(t * 10) / 10);
        overlay.querySelector('#mqcTimeSec').value = String(prefillTime);
        overlay.querySelector('#mqcMediaNote').textContent = mediaSrc ? `Media: ${mediaSrc}` : 'Không tìm thấy video/nhạc trong slide.';
        overlay.dataset.slideNumber = String(slideNumber);
        overlay.dataset.mediaSrc = String(mediaSrc || '');
        overlay.dataset.insertChild = (opts && opts.insertChild) ? '1' : '';

        // Optional: preselect type
        try {
          const preType = opts && opts.type ? String(opts.type) : '';
          if (preType) overlay.querySelector('#mqcType').value = preType;
        } catch (_) {}

        // Toggle button label based on mode
        try {
          const saveBtn = overlay.querySelector('#mqcSaveCue');
          if (saveBtn) saveBtn.textContent = (overlay.dataset.insertChild === '1') ? 'Lưu & chèn slide' : 'Lưu mốc hỏi';
        } catch (_) {}

        renderCueList();
        updatePreview();

        // Live progress (do not auto-modify time input while editing)
        lastTeacherMediaEl = media || null;
        if (teacherProgressTimer) {
          clearInterval(teacherProgressTimer);
          teacherProgressTimer = 0;
        }
        teacherProgressTimer = window.setInterval(() => {
          try {
            const note = overlay.querySelector('#mqcMediaNote');
            if (!note) return;

            const els2 = getTeacherMediaEls();
            const m = pickActiveMedia(els2) || lastTeacherMediaEl || els2[0] || null;
            lastTeacherMediaEl = m || lastTeacherMediaEl;

            const src = m ? getMediaKeyForEl(m) : String(overlay.dataset.mediaSrc || '');
            const cur = m ? Number(m.currentTime || 0) : NaN;
            const dur = m ? Number(m.duration || 0) : NaN;
            const playing = m ? (!m.paused && !m.ended) : false;
            const state = m ? (playing ? 'Đang phát' : 'Tạm dừng') : '';

            if (src) {
              if (Number.isFinite(cur) && Number.isFinite(dur) && dur > 0) {
                note.textContent = `Media: ${src} • Tiến trình: ${cur.toFixed(1)}s / ${dur.toFixed(1)}s (${state})`;
              } else if (Number.isFinite(cur)) {
                note.textContent = `Media: ${src} • Tiến trình: ${cur.toFixed(1)}s (${state})`;
              } else {
                note.textContent = `Media: ${src}`;
              }
            } else {
              note.textContent = 'Không tìm thấy video/nhạc trong slide.';
            }
          } catch (_) {}
        }, 250);
      } catch (_) {}
      overlay.style.display = 'flex';
    }

    document.getElementById('mqcOpenBtn')?.addEventListener('click', open);
    document.getElementById('mqcCloseBtn')?.addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    overlay.querySelector('#mqcType')?.addEventListener('change', () => {
      const type = String(overlay.querySelector('#mqcType').value || 'choice');
      const optRow = overlay.querySelector('#mqcOptionsRow');
      if (optRow) optRow.style.display = (type === 'choice' || type === 'multiple') ? '' : 'none';
      updatePreview();
    });

    // Live preview updates
    overlay.querySelector('#mqcText')?.addEventListener('input', updatePreview);
    overlay.querySelector('#mqcOptions')?.addEventListener('input', updatePreview);
    overlay.querySelector('#mqcAnswer')?.addEventListener('input', updatePreview);

    overlay.querySelector('#mqcClearForm')?.addEventListener('click', () => {
      overlay.querySelector('#mqcPoints').value = '1';
      overlay.querySelector('#mqcType').value = 'choice';
      overlay.querySelector('#mqcText').value = '';
      overlay.querySelector('#mqcOptions').value = '';
      overlay.querySelector('#mqcAnswer').value = '';
      const optRow = overlay.querySelector('#mqcOptionsRow');
      if (optRow) optRow.style.display = '';
      delete overlay.dataset.editCueId;
      updatePreview();
    });

    async function insertChildSlideIntoLesson(lessonPath, slideNumber, timeSec, points, question) {
      const lp = String(lessonPath || '').trim();
      if (!lp) throw new Error('Thiếu lessonPath');

      const sn = Number(slideNumber);
      if (!Number.isFinite(sn) || sn <= 0) throw new Error('Slide không hợp lệ');

      const resp = await fetch(`/api/lesson/parse?path=${encodeURIComponent(lp)}`);
      const parsed = await resp.json();
      if (!parsed || parsed.success !== true) {
        throw new Error(parsed?.message || 'Không parse được bài giảng');
      }

      const title = String(parsed.title || '');
      const slides = Array.isArray(parsed.slides) ? parsed.slides : [];
      const offset = getQuestionsDataOffset();
      const masterIndex0 = (offset === 2) ? (sn - 2) : (sn - 1);
      if (!Number.isFinite(masterIndex0) || masterIndex0 < 0 || masterIndex0 >= slides.length) {
        throw new Error('Không tìm thấy slide mastermedia trong bài giảng');
      }

      const masterSlide = slides[masterIndex0];
      if (!masterSlide || typeof masterSlide !== 'object' || String(masterSlide.type || '') !== 'mastermedia') {
        throw new Error('Slide hiện tại không phải mastermedia');
      }

      let masterId = masterSlide.id ? String(masterSlide.id) : '';
      if (!masterId) {
        masterId = makeId('mastermedia');
        masterSlide.id = masterId;
        slides[masterIndex0] = masterSlide;
      }

      const child = {
        id: makeId('cueSlide'),
        type: String(question?.type || 'choice'),
        text: String(question?.text || ''),
        parentMasterId: masterId,
        timeSec: clamp(Number(timeSec), 0, 24 * 3600),
        points: (Number.isFinite(Number(points)) && Number(points) > 0) ? Math.floor(Number(points)) : 1
      };

      if (child.type === 'choice' || child.type === 'multiple') {
        child.options = String(question?.options || '');
        child.answer = question?.answer;
      } else if (child.type === 'boolean' || child.type === 'fill') {
        child.answer = question?.answer;
      }

      slides.push(child);

      const saveResp = await fetch('/api/lesson/save-visual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: lp, title, slides })
      });
      const saved = await saveResp.json();
      if (!saved || saved.success !== true) {
        throw new Error(saved?.message || 'Không lưu được bài giảng');
      }

      // Patch in-memory data for immediate hydration without reload
      try {
        const qd = (window.questionsData && Array.isArray(window.questionsData)) ? window.questionsData : null;
        if (qd) {
          const off = getQuestionsDataOffset();
          const masterIdxQd = (off === 2) ? (sn - 2 + 1) : (sn - 1);
          const masterObjQd = (masterIdxQd >= 0 && masterIdxQd < qd.length) ? qd[masterIdxQd] : null;
          if (masterObjQd && typeof masterObjQd === 'object' && String(masterObjQd.type || '') === 'mastermedia') {
            masterObjQd.id = masterId;
          }
          qd.push({ ...child });
        }
      } catch (_) {}

      try {
        if (Array.isArray(window.questions)) {
          window.questions.push({ ...child });
        }
      } catch (_) {}

      return { masterId, child };
    }

    overlay.querySelector('#mqcSaveCue')?.addEventListener('click', async () => {
      try {
        const slideNumber = Number(overlay.dataset.slideNumber || getSlideNumber());
        if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;

        const timeSec = Number(overlay.querySelector('#mqcTimeSec').value);
        const points = Number(overlay.querySelector('#mqcPoints').value);
        const type = String(overlay.querySelector('#mqcType').value || '').trim();
        const text = String(overlay.querySelector('#mqcText').value || '').trim();
        const options = String(overlay.querySelector('#mqcOptions').value || '');
        const answerRaw = String(overlay.querySelector('#mqcAnswer').value || '').trim();

        if (!text) return;

        const mediaSrc = String(overlay.dataset.mediaSrc || '').trim();

        const insertChild = String(overlay.dataset.insertChild || '') === '1';

        const saveBtn = overlay.querySelector('#mqcSaveCue');
        if (saveBtn) saveBtn.disabled = true;

        const question = { type, text };
        if (type === 'choice' || type === 'multiple') {
          question.options = options;
          if (type === 'choice') {
            const idx = Number(answerRaw);
            question.answer = Number.isFinite(idx) ? idx : 0;
          } else {
            const arr = answerRaw
              .split(/\s*,\s*/g)
              .map(s => Number(String(s).trim()))
              .filter(n => Number.isFinite(n));
            question.answer = arr;
          }
        } else if (type === 'boolean') {
          question.answer = (answerRaw.toLowerCase() === 'true' || answerRaw === '1' || answerRaw.toLowerCase() === 'đúng');
        } else if (type === 'fill') {
          question.answer = answerRaw;
        }

        if (insertChild) {
          const lessonPath = normalizeLessonPathFromLocalStorage();
          await insertChildSlideIntoLesson(lessonPath, slideNumber, timeSec, points, question);

          // Force re-hydrate and broadcast so students see it immediately.
          lastHydrateSigBySlide[String(slideNumber)] = '';
          tryHydrateMasterMediaCuesForCurrentSlide();
          emitSetCues(slideNumber);
          renderCueList();
          updatePreview();
          try { updateTimeline(); } catch (_) {}

          const note = overlay.querySelector('#mqcMediaNote');
          if (note) note.textContent = (note.textContent ? note.textContent + ' • ' : '') + '✅ Đã chèn slide con.';
        } else {
          const cueId = overlay.dataset.editCueId ? String(overlay.dataset.editCueId) : (`cue_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`);

          const cue = {
            id: cueId,
            slideNumber,
            timeSec: clamp(timeSec, 0, 24 * 3600),
            mediaSrc: mediaSrc || '',
            points: Number.isFinite(points) && points > 0 ? Math.floor(points) : 1,
            question
          };

          const list = Array.isArray(cuesBySlide[String(slideNumber)]) ? cuesBySlide[String(slideNumber)] : [];
          const idx = list.findIndex(c => String(c.id) === cueId);
          if (idx >= 0) list[idx] = cue;
          else list.push(cue);
          list.sort((a, b) => Number(a.timeSec) - Number(b.timeSec));
          cuesBySlide[String(slideNumber)] = list;

          emitSetCues(slideNumber);
          renderCueList();

          delete overlay.dataset.editCueId;
          updatePreview();
        }

        if (saveBtn) saveBtn.disabled = false;
      } catch (_) {}
    });

    function buildQuestionFromForm() {
      const type = String(overlay.querySelector('#mqcType')?.value || '').trim();
      const text = String(overlay.querySelector('#mqcText')?.value || '').trim();
      const options = String(overlay.querySelector('#mqcOptions')?.value || '');
      const answerRaw = String(overlay.querySelector('#mqcAnswer')?.value || '').trim();

      const q = { type, text };
      if (type === 'choice' || type === 'multiple') {
        q.options = options;
        if (type === 'choice') {
          const idx = Number(answerRaw);
          q.answer = Number.isFinite(idx) ? idx : 0;
        } else {
          const arr = answerRaw
            .split(/\s*,\s*/g)
            .map(s => Number(String(s).trim()))
            .filter(n => Number.isFinite(n));
          q.answer = arr;
        }
      } else if (type === 'boolean') {
        q.answer = (answerRaw.toLowerCase() === 'true' || answerRaw === '1' || answerRaw.toLowerCase() === 'đúng');
      } else if (type === 'fill') {
        q.answer = answerRaw;
      }
      return q;
    }

    function updatePreview() {
      try {
        const host = overlay.querySelector('#mqcPreviewHost');
        if (!host) return;
        const q = buildQuestionFromForm();
        if (!q.type || !q.text) {
          host.innerHTML = '<div class="mqc-smallnote">Nhập “Loại câu hỏi” và “Câu hỏi” để xem trước.</div>';
          return;
        }
        if (!window.QuestionTypeModules || typeof window.QuestionTypeModules.renderInteractiveInto !== 'function') {
          host.innerHTML = '<div class="mqc-smallnote">Thiếu QuestionTypeModules để render preview.</div>';
          return;
        }
        // Interactive preview (closest to student view)
        host.innerHTML = '';
        window.QuestionTypeModules.renderInteractiveInto(host, q, { name: `mqc_preview_${now()}` });
      } catch (_) {}
    }

    function renderCueList() {
      const slideNumber = Number(overlay.dataset.slideNumber || getSlideNumber());
      const host = overlay.querySelector('#mqcCueList');
      if (!host) return;

      const list = Array.isArray(cuesBySlide[String(slideNumber)]) ? cuesBySlide[String(slideNumber)] : [];
      if (!list.length) {
        host.innerHTML = `<div class="mqc-smallnote">Chưa có mốc hỏi nào trong slide này.</div>`;
        return;
      }

      host.innerHTML = list.map((c) => {
        const t = Number(c.timeSec) || 0;
        const pts = Number(c.points) || 1;
        const q = c.question || {};
        return `
          <div class="mqc-cue" data-id="${String(c.id)}">
            <div>
              <div><b>${t.toFixed(1)}s</b> <span class="mqc-mini">(${pts}đ) • ${String(q.type || '')}</span></div>
              <div class="mqc-mini">${escapeHtml(String(q.text || ''))}</div>
            </div>
            <div style="display:flex; gap:8px;">
              <button type="button" class="mqc-secondary" data-act="edit" style="padding:8px 10px; border-radius:10px; font-weight:900;">Sửa</button>
              <button type="button" class="mqc-danger" data-act="del" style="padding:8px 10px; border-radius:10px; font-weight:900;">Xóa</button>
            </div>
          </div>`;
      }).join('');

      host.querySelectorAll('button[data-act]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          const act = String(btn.getAttribute('data-act') || '');
          const row = btn.closest('.mqc-cue');
          const id = String(row?.getAttribute('data-id') || '');
          if (!id) return;
          const list = Array.isArray(cuesBySlide[String(slideNumber)]) ? cuesBySlide[String(slideNumber)] : [];
          const cue = list.find(c => String(c.id) === id);
          if (!cue) return;

          if (act === 'del') {
            cuesBySlide[String(slideNumber)] = list.filter(c => String(c.id) !== id);
            emitSetCues(slideNumber);
            renderCueList();
            return;
          }

          if (act === 'edit') {
            overlay.dataset.editCueId = id;
            overlay.querySelector('#mqcTimeSec').value = String(Number(cue.timeSec) || 0);
            overlay.querySelector('#mqcPoints').value = String(Number(cue.points) || 1);
            overlay.querySelector('#mqcType').value = String(cue.question?.type || 'choice');
            overlay.querySelector('#mqcText').value = String(cue.question?.text || '');
            overlay.querySelector('#mqcOptions').value = String(cue.question?.options || '');
            overlay.querySelector('#mqcAnswer').value = (cue.question?.answer == null) ? '' : String(cue.question.answer);
            const optRow = overlay.querySelector('#mqcOptionsRow');
            if (optRow) optRow.style.display = (String(cue.question?.type || '') === 'choice' || String(cue.question?.type || '') === 'multiple') ? '' : 'none';
            updatePreview();
          }
        });
      });
    }

    // Expose opener for timeline click flow
    teacherFormOpen = open;
  }

  function escapeHtml(input) {
    return String(input ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function emitSetCues(slideNumber) {
    try {
      if (!socket || !socket.connected) return;
      const cues = Array.isArray(cuesBySlide[String(slideNumber)]) ? cuesBySlide[String(slideNumber)] : [];
      socket.emit('mediaQuiz:cues:set', { slideNumber, cues });
    } catch (_) {}
  }

  function upsertCues(slideNumber, cues) {
    const sn = Number(slideNumber);
    if (!Number.isFinite(sn) || sn <= 0) return;
    cuesBySlide[String(sn)] = Array.isArray(cues) ? cues : [];
  }

  function initSocket() {
    socket = window.socket;
    if (!socket || !socket.on) return false;

    try { socket.off('mediaQuiz:cues:init'); } catch (_) {}
    try { socket.off('mediaQuiz:cues'); } catch (_) {}
    try { socket.off('mediaQuiz:cue:fire'); } catch (_) {}
    try { socket.off('mediaQuiz:reveal'); } catch (_) {}

    socket.on('mediaQuiz:cues:init', (payload) => {
      try {
        const bySlide = payload && typeof payload === 'object' ? payload.bySlide : null;
        if (!bySlide || typeof bySlide !== 'object') return;
        Object.keys(bySlide).forEach((k) => {
          upsertCues(Number(k), bySlide[k]);
        });
      } catch (_) {}
    });

    socket.on('mediaQuiz:cues', (payload) => {
      try {
        const slideNumber = Number(payload?.slideNumber);
        if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;
        upsertCues(slideNumber, payload?.cues);
      } catch (_) {}
    });

    // Students: follow teacher timeline progress (cue fired by teacher)
    socket.on('mediaQuiz:cue:fire', (payload) => {
      try {
        if (role !== ROLE.STUDENT) return;
        const slideNumber = Number(payload?.slideNumber);
        const cueId = String(payload?.cueId || '').trim();
        if (!Number.isFinite(slideNumber) || slideNumber <= 0) return;
        if (!cueId) return;

        // Only show on current slide
        const curSn = getSlideNumber();
        if (Number(curSn) !== Number(slideNumber)) return;

        const key = `${slideNumber}:${cueId}`;
        if (triggeredCueIds.has(key)) return;

        const cues = Array.isArray(cuesBySlide[String(slideNumber)]) ? cuesBySlide[String(slideNumber)] : [];
        const cue = cues.find(c => String(c?.id || '') === cueId);
        if (!cue) return;

        triggeredCueIds.add(key);
        showStudentPopup(cue);
      } catch (_) {}
    });

    // Students: teacher reveals result later (deferred reveal)
    socket.on('mediaQuiz:reveal', (payload) => {
      try {
        if (role !== ROLE.STUDENT) return;
        const cueId = String(payload?.cueId || '').trim();
        if (!cueId) return;

        const rec = studentAnswerByCueId[cueId];
        const ok = rec ? !!rec.isCorrect : false;

        // Prefer shared notification if available
        try {
          if (typeof window.showAnswerNotification === 'function') {
            window.showAnswerNotification(ok, null);
            return;
          }
        } catch (_) {}

        // Fallback lightweight popup
        ensureBaseStyles();
        const overlay = document.createElement('div');
        overlay.className = 'mqc-overlay mqc-overlay--student';
        overlay.style.display = 'flex';
        overlay.innerHTML = `
          <div class="mqc-dialog" role="dialog" aria-modal="true" style="width:min(380px, 94vw);">
            <div class="mqc-head">
              <div class="mqc-title">Kết quả</div>
              <button type="button" class="mqc-secondary" id="mqcResClose" style="flex:0; padding:8px 10px; border-radius:10px; font-weight:900;">Đóng</button>
            </div>
            <div class="mqc-body">
              <div style="font-weight:900; font-size:16px; color:#0f172a;">${rec ? (ok ? '✅ Đúng' : '❌ Sai') : '⚠️ Bạn chưa nộp bài.'}</div>
            </div>
          </div>`;
        document.body.appendChild(overlay);
        overlay.querySelector('#mqcResClose')?.addEventListener('click', () => { try { overlay.remove(); } catch (_) {} });
        overlay.addEventListener('click', (e) => { if (e.target === overlay) { try { overlay.remove(); } catch (_) {} } });
      } catch (_) {}
    });

    return true;
  }

  function getTeacherFiredSet(slideNumber) {
    const sn = Number(slideNumber);
    const key = String(sn);
    if (!teacherFiredCueIdsBySlide[key]) teacherFiredCueIdsBySlide[key] = new Set();
    return teacherFiredCueIdsBySlide[key];
  }

  function clearTeacherFiredForSlide(slideNumber) {
    try {
      const sn = Number(slideNumber);
      const key = String(sn);
      if (teacherFiredCueIdsBySlide[key]) teacherFiredCueIdsBySlide[key].clear();
    } catch (_) {}
  }

  function startTeacherCueFiring() {
    stopTeacherCueFiring();
    let lastSlideNumber = 0;
    let lastTime = NaN;
    teacherFireTimer = window.setInterval(() => {
      try {
        if (role !== ROLE.TEACHER) return;
        if (!socket || !socket.connected) return;

        const sn = getSlideNumber();
        if (!sn) return;

        const masterObj = getSlideObjBySlideNumberFromQuestionsData(sn);
        if (!masterObj || String(masterObj.type || '') !== 'mastermedia') return;

        const cues = Array.isArray(cuesBySlide[String(sn)]) ? cuesBySlide[String(sn)] : [];
        if (!cues.length) return;

        const media = pickActiveMedia(getTeacherMediaEls()) || null;
        if (!media) return;
        const t = Number(media.currentTime || 0);

        if (Number(lastSlideNumber) !== Number(sn)) {
          lastSlideNumber = sn;
          lastTime = t;
          clearTeacherFiredForSlide(sn);
        } else if (Number.isFinite(lastTime) && t < lastTime - 0.6) {
          // Seek backward: allow firing again
          clearTeacherFiredForSlide(sn);
        }
        lastTime = t;

        const firedSet = getTeacherFiredSet(sn);
        for (const cue of cues) {
          const cueId = String(cue?.id || '').trim();
          if (!cueId) continue;
          if (firedSet.has(cueId)) continue;
          const when = Number(cue?.timeSec);
          if (!Number.isFinite(when)) continue;

          if (t >= when - 0.20) {
            firedSet.add(cueId);
            // mark hit on teacher timeline UI too
            try { triggeredCueIds.add(`${sn}:${cueId}`); } catch (_) {}
            socket.emit('mediaQuiz:cue:fire', { slideNumber: sn, cueId, firedAt: Date.now() });

            // Pause teacher media and show reveal control
            try {
              if (media && !media.paused) media.pause();
            } catch (_) {}
            try { showTeacherCuePopup(cue, media); } catch (_) {}
          }
        }
      } catch (_) {}
    }, 200);
  }

  function stopTeacherCueFiring() {
    if (teacherFireTimer) {
      clearInterval(teacherFireTimer);
      teacherFireTimer = 0;
    }
  }

  function gradeAnswer(question, answer) {
    try {
      const q = question || {};
      const type = String(q.type || '').toLowerCase();
      if (type === 'choice') {
        return Number(answer) === Number(q.answer);
      }
      if (type === 'multiple') {
        const a = Array.isArray(answer) ? answer.map(Number).filter(Number.isFinite) : [];
        const b = Array.isArray(q.answer) ? q.answer.map(Number).filter(Number.isFinite) : [];
        a.sort((x, y) => x - y);
        b.sort((x, y) => x - y);
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
        return true;
      }
      if (type === 'boolean') {
        return Boolean(answer) === Boolean(q.answer);
      }
      if (type === 'fill') {
        const expect = q.answer;
        const norm = (s) => String(s ?? '').trim().toLowerCase();
        if (Array.isArray(expect)) {
          if (!Array.isArray(answer)) return false;
          if (answer.length !== expect.length) return false;
          for (let i = 0; i < expect.length; i++) {
            if (norm(answer[i]) !== norm(expect[i])) return false;
          }
          return true;
        }
        if (Array.isArray(answer)) {
          if (answer.length !== 1) return false;
          return norm(answer[0]) === norm(expect);
        }
        return norm(answer) === norm(expect);
      }
      return false;
    } catch {
      return false;
    }
  }

  function showStudentPopup(cue) {
    try {
      if (!cue || !cue.question) return;
      if (activePopup) return;

      ensureBaseStyles();

      const overlay = document.createElement('div');
      overlay.className = 'mqc-overlay mqc-overlay--student';
      overlay.style.display = 'flex';

      // Pause media while answering, then resume after close/submit.
      const els = getStudentMediaEls();
      const media = pickActiveMedia(els) || els[0] || null;
      const shouldResume = !!(media && !media.paused && !media.ended);
      try { if (media && !media.paused) media.pause(); } catch (_) {}

      const q = cue.question;
      const pts = Number(cue.points) || 1;

      overlay.innerHTML = `
        <div class="mqc-dialog" role="dialog" aria-modal="true">
          <div class="mqc-head">
            <div class="mqc-title">Câu hỏi (${pts}đ)</div>
            <button type="button" id="mqcStuClose" class="mqc-secondary" style="flex:0; padding:8px 10px; border-radius:10px; font-weight:900;">Đóng</button>
          </div>
          <div class="mqc-body">
            <div style="font-weight:900; color:#0f172a; margin-bottom:10px;">${escapeHtml(String(q.text || ''))}</div>
            <div id="mqcStuHost"></div>
            <div class="mqc-smallnote" id="mqcStuMsg"></div>
          </div>
          <div class="mqc-actions">
            <button type="button" class="mqc-secondary" id="mqcStuLater">Để sau</button>
            <button type="button" class="mqc-primary" id="mqcStuSubmit">Trả lời</button>
          </div>
        </div>`;

      document.body.appendChild(overlay);
      activePopup = overlay;

      const host = overlay.querySelector('#mqcStuHost');
      const msg = overlay.querySelector('#mqcStuMsg');

      let ctrl = null;
      try {
        if (window.QuestionTypeModules && typeof window.QuestionTypeModules.renderInteractiveInto === 'function') {
          ctrl = window.QuestionTypeModules.renderInteractiveInto(host, q, { name: `mqc_${cue.id}` });
        } else {
          host.innerHTML = '<div class="mqc-smallnote">Thiếu QuestionTypeModules để hiển thị câu hỏi.</div>';
        }
      } catch (_) {}

      function close() {
        try {
          if (media && shouldResume && media.paused && !media.ended) {
            const p = media.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          }
        } catch (_) {}
        try { overlay.remove(); } catch (_) {}
        activePopup = null;
      }

      overlay.querySelector('#mqcStuClose')?.addEventListener('click', close);
      overlay.querySelector('#mqcStuLater')?.addEventListener('click', close);
      overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

      overlay.querySelector('#mqcStuSubmit')?.addEventListener('click', () => {
        try {
          const answer = ctrl && typeof ctrl.getAnswer === 'function' ? ctrl.getAnswer() : null;
          const isCorrect = gradeAnswer(q, answer);

          const studentName = String(window.studentName || '').trim();
          if (!studentName) {
            if (msg) msg.textContent = 'Bạn chưa đăng nhập.';
            return;
          }

          if (!socket || !socket.connected) {
            if (msg) msg.textContent = 'Mất kết nối máy chủ.';
            return;
          }

          const cueId = String(cue.id || '').trim();
          if (!cueId) {
            if (msg) msg.textContent = 'Thiếu mã câu hỏi.';
            return;
          }

          // Store for deferred reveal
          studentAnswerByCueId[cueId] = { isCorrect: !!isCorrect, points: Number(cue.points) || 1, ts: Date.now() };

          socket.emit('mediaQuiz:answer', {
            studentName,
            cueId,
            slideNumber: Number(cue.slideNumber) || getSlideNumber(),
            answer,
            isCorrect,
            points: Number(cue.points) || 1
          });

          if (msg) msg.textContent = '✅ Học sinh làm bài xong';

          // Close quickly, resume media, keep only a small confirmation
          window.setTimeout(() => {
            try { close(); } catch (_) {}
            try { showStudentDoneToast(); } catch (_) {}
          }, 220);
        } catch (e) {
          if (msg) msg.textContent = 'Không thể gửi câu trả lời.';
        }
      });
    } catch (_) {}
  }

  function showStudentDoneToast() {
    try {
      ensureBaseStyles();
      const toast = document.createElement('div');
      toast.style.position = 'fixed';
      toast.style.right = '18px';
      toast.style.bottom = '18px';
      toast.style.zIndex = '99999';
      toast.style.background = '#ffffff';
      toast.style.borderRadius = '14px';
      toast.style.boxShadow = '0 18px 50px rgba(0,0,0,0.20)';
      toast.style.padding = '12px 14px';
      toast.style.fontWeight = '900';
      toast.style.color = '#0f172a';
      toast.textContent = 'Học sinh làm bài xong';
      document.body.appendChild(toast);
      window.setTimeout(() => { try { toast.remove(); } catch (_) {} }, 1600);
    } catch (_) {}
  }

  function showTeacherCuePopup(cue, mediaEl) {
    try {
      if (!cue || !cue.question) return;
      if (activeTeacherCuePopup) return;
      if (role !== ROLE.TEACHER) return;
      if (!socket || !socket.connected) return;

      ensureBaseStyles();

      const overlay = document.createElement('div');
      overlay.className = 'mqc-overlay';
      overlay.style.display = 'flex';

      const q = cue.question;
      const pts = Number(cue.points) || 1;
      const cueId = String(cue.id || '').trim();

      overlay.innerHTML = `
        <div class="mqc-dialog" role="dialog" aria-modal="true">
          <div class="mqc-head">
            <div class="mqc-title">Mốc câu hỏi (${pts}đ)</div>
            <button type="button" id="mqcTeaClose" class="mqc-secondary" style="flex:0; padding:8px 10px; border-radius:10px; font-weight:900;">Đóng</button>
          </div>
          <div class="mqc-body">
            <div style="font-weight:900; color:#0f172a; margin-bottom:10px;">${escapeHtml(String(q.text || ''))}</div>
            <div class="mqc-smallnote">Học sinh sẽ trả lời trong popup. Khi muốn công bố kết quả, bấm “Xem đáp án”.</div>
          </div>
          <div class="mqc-actions">
            <button type="button" class="mqc-secondary" id="mqcTeaContinue">Tiếp tục</button>
            <button type="button" class="mqc-primary" id="mqcTeaReveal">Xem đáp án</button>
          </div>
        </div>`;

      document.body.appendChild(overlay);
      activeTeacherCuePopup = overlay;

      const shouldResume = !!(mediaEl && !mediaEl.ended);

      const close = (resume) => {
        try {
          if (resume && mediaEl && shouldResume && mediaEl.paused && !mediaEl.ended) {
            const p = mediaEl.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          }
        } catch (_) {}
        try { overlay.remove(); } catch (_) {}
        activeTeacherCuePopup = null;
      };

      overlay.querySelector('#mqcTeaClose')?.addEventListener('click', () => close(false));
      overlay.addEventListener('click', (e) => { if (e.target === overlay) close(false); });
      overlay.querySelector('#mqcTeaContinue')?.addEventListener('click', () => close(true));
      overlay.querySelector('#mqcTeaReveal')?.addEventListener('click', () => {
        try {
          if (!cueId) return;
          socket.emit('mediaQuiz:reveal', {
            slideNumber: Number(cue.slideNumber) || getSlideNumber(),
            cueId
          });
        } catch (_) {}
      });
    } catch (_) {}
  }

  function startStudentPolling() {
    stopStudentPolling();
    pollTimer = window.setInterval(() => {
      try {
        const slideNumber = getSlideNumber();
        if (!slideNumber) return;

        tryHydrateMasterMediaCuesForCurrentSlide();

        const cues = Array.isArray(cuesBySlide[String(slideNumber)]) ? cuesBySlide[String(slideNumber)] : [];
        if (!cues.length) return;

        const els = getStudentMediaEls();
        const media = pickActiveMedia(els) || els[0];
        if (!media) return;

        const mediaSrc = getMediaKeyForEl(media);
        const t = Number(media.currentTime || 0);

        for (const cue of cues) {
          const id = String(cue?.id || '');
          if (!id) continue;
          const key = `${slideNumber}:${id}`;
          if (triggeredCueIds.has(key)) continue;

          // Optional: match mediaSrc if provided
          const cueMedia = String(cue.mediaSrc || '').trim();
          if (cueMedia) {
            if (normalizeSrc(cueMedia) !== normalizeSrc(mediaSrc)) continue;
          }

          const when = Number(cue.timeSec);
          if (!Number.isFinite(when)) continue;

          if (t >= when - 0.20) {
            triggeredCueIds.add(key);
            showStudentPopup(cue);
            break;
          }
        }
      } catch (_) {}
    }, 250);
  }

  function stopStudentPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = 0;
    }
  }

  function startAutoHydrateAndTimeline() {
    stopAutoHydrateAndTimeline();
    autoHydrateTimer = window.setInterval(() => {
      try { tryHydrateMasterMediaCuesForCurrentSlide(); } catch (_) {}
    }, 400);

    timelineTimer = window.setInterval(() => {
      try { updateTimeline(); } catch (_) {}
    }, 250);
  }

  function stopAutoHydrateAndTimeline() {
    if (autoHydrateTimer) {
      clearInterval(autoHydrateTimer);
      autoHydrateTimer = 0;
    }
    if (timelineTimer) {
      clearInterval(timelineTimer);
      timelineTimer = 0;
    }
  }

  Api.init = function (opts) {
    role = String(opts?.role || '').toLowerCase().trim();
    getSlideIndex = (typeof opts?.getSlideIndex === 'function') ? opts.getSlideIndex : null;

    const ok = initSocket();
    if (!ok) {
      let tries = 0;
      const t = setInterval(() => {
        tries++;
        if (initSocket() || tries > 30) clearInterval(t);
      }, 200);
    }

    if (role === ROLE.TEACHER) {
      ensureTeacherButton();
      startTeacherCueFiring();
    }

    if (role === ROLE.STUDENT) {
      startStudentPolling();
    }

    // Both roles: auto-hydrate cues for mastermedia + show timeline markers.
    startAutoHydrateAndTimeline();
  };

  window.MediaQuizCues = Api;
})();
