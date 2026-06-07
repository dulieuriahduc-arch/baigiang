(function () {
  'use strict';

  const qs = new URLSearchParams(window.location.search);
  const token = String(qs.get('token') || '').trim();
  const initialSrc = String(qs.get('src') || '').trim();

  const fileVideo = document.getElementById('fileVideo');
  const fileAudio = document.getElementById('fileAudio');
  const fpsEl = document.getElementById('fps');

  const btnRender = document.getElementById('btnRender');
  const btnInsert = document.getElementById('btnInsert');
  const btnClose = document.getElementById('btnClose');

  const statusEl = document.getElementById('status');
  const downloadEl = document.getElementById('download');

  const renderProgressWrap = document.getElementById('renderProgressWrap');
  const renderProgressBar = document.getElementById('renderProgressBar');
  const renderProgressText = document.getElementById('renderProgressText');

  const playerVideo = document.getElementById('playerVideo');
  const playerVideoAudio = document.getElementById('playerVideoAudio');
  const playerAudio = document.getElementById('playerAudio');
  let player = playerVideo;
  const bar = document.getElementById('bar');
  const sel = document.getElementById('sel');
  const hL = document.getElementById('hL');
  const hR = document.getElementById('hR');
  const playhead = document.getElementById('playhead');

  const tStartEl = document.getElementById('tStart');
  const tNowEl = document.getElementById('tNow');
  const tEndEl = document.getElementById('tEnd');

  const btnAddVideoClip = document.getElementById('btnAddVideoClip');
  const btnAddAudioClip = document.getElementById('btnAddAudioClip');
  const btnDelClip = document.getElementById('btnDelClip');
  const btnSplitClip = document.getElementById('btnSplitClip');
  const btnPreview = document.getElementById('btnPreview');
  const btnStop = document.getElementById('btnStop');
  const tracksHost = document.getElementById('tracksHost');
  const ruler = document.getElementById('ruler');
  const rulerInner = document.getElementById('rulerInner');
  const tlPlayhead = document.getElementById('tlPlayhead');
  const zoomEl = document.getElementById('zoom');
  const snapEl = document.getElementById('snap');
  const tlCursorEl = document.getElementById('tlCursor');
  const scrubAudioEl = document.getElementById('scrubAudio');

  const PX_PER_SEC_DEFAULT = 90;

  let objectUrlVideo = '';
  let objectUrlAudio = '';
  let duration = 0;

  // selection in seconds
  let selStart = 0;
  let selEnd = 0;

  let dragMode = ''; // 'start' | 'end' | 'scrub'

  let lastBlob = null;
  let lastMeta = null;

  const state = {
    // Loaded sources
    srcVideo: '',
    srcAudio: '',
    // Detect video has audio
    videoHasAudio: false,
    // Tracks
    // track: { id, kind:'video'|'audio', label, clips: Clip[] }
    // clip: { id, start, end, tStart, source:'video'|'audio' }
    tracks: [],
    // Selection
    selectedClip: null, // { trackId, id }
    // Timeline
    pxPerSec: PX_PER_SEC_DEFAULT,
    timelineCursor: 0,
    snapSec: 0.05,
    scrubAudio: false,
    isScrubbing: false,
    // Dragging clip on time-axis
    dragging: null // { trackId, id, startClientX, baseTStart }
  };

  let isRendering = false;

  const preview = {
    active: false,
    baseCursor: 0,
    startedAtMs: 0,
    lastVid: '',
    lastAud: ''
  };

  const onLoadedMetadata = () => {
    duration = Number(player.duration) || 0;
    if (!Number.isFinite(duration) || duration <= 0) duration = 0;
    initSelection();
    if (duration > 0) setStatus('');
  };

  const onTimeUpdate = () => {
    // Loop within selection if user plays past end
    const t = Number(player.currentTime) || 0;
    if (duration > 0 && t > selEnd + 0.02) {
      try { player.currentTime = selStart; } catch (_) {}
    }
    syncTimelineUi();
  };

  const onError = () => {
    const src = String(player.currentSrc || player.src || '');
    setStatus('❌ Không nạp được media. Hãy thử đổi file/định dạng. ' + (src ? `(${src})` : ''));
  };

  function unbindPlayer(p) {
    if (!p) return;
    try { p.removeEventListener('loadedmetadata', onLoadedMetadata); } catch (_) {}
    try { p.removeEventListener('timeupdate', onTimeUpdate); } catch (_) {}
    try { p.removeEventListener('error', onError); } catch (_) {}
  }

  function bindPlayer(p) {
    if (!p) return;
    try { p.addEventListener('loadedmetadata', onLoadedMetadata); } catch (_) {}
    try { p.addEventListener('timeupdate', onTimeUpdate); } catch (_) {}
    try { p.addEventListener('error', onError); } catch (_) {}
  }

  function guessKindFromSrc(src, mime) {
    const mt = String(mime || '').toLowerCase();
    if (mt.startsWith('audio/')) return 'audio';
    if (mt.startsWith('video/')) return 'video';
    const s = String(src || '');
    const ext = (s.split('?')[0].split('#')[0].split('.').pop() || '').toLowerCase();
    if (['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'].includes(ext)) return 'audio';
    if (ext) return 'video';
    return 'video';
  }

  function setPlayerKind(kind) {
    const k = (kind === 'audio') ? 'audio' : 'video';
    const next = (k === 'audio') ? playerAudio : playerVideo;
    const prev = player;
    if (prev === next) return;

    unbindPlayer(prev);
    try { prev.pause(); } catch (_) {}
    player = next;
    bindPlayer(player);

    if (playerVideo) playerVideo.classList.toggle('is-hidden', k !== 'video');
    if (playerAudio) playerAudio.classList.toggle('is-hidden', k !== 'audio');
  }

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = String(msg || '');
  }

  function setPreviewUi(active) {
    const on = !!active;
    if (btnStop) btnStop.disabled = !on;
    if (btnPreview) btnPreview.textContent = on ? 'Playing…' : 'Play';
    if (btnPreview) btnPreview.disabled = on || isRendering;
  }

  function setProgress(p) {
    const v = clamp(Number(p), 0, 1);
    if (renderProgressWrap) renderProgressWrap.classList.toggle('is-hidden', !(v > 0 && v < 1));
    if (renderProgressBar) renderProgressBar.style.width = `${Math.round(v * 100)}%`;
    if (renderProgressText) renderProgressText.textContent = `${Math.round(v * 100)}%`;
  }

  function currentKind() {
    return (player === playerAudio) ? 'audio' : 'video';
  }

  function clamp(n, a, b) {
    n = Number(n);
    if (!Number.isFinite(n)) n = a;
    return Math.max(a, Math.min(b, n));
  }

  function fmt(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '0.00';
    return v.toFixed(2);
  }

  function setDownload(blob) {
    if (!downloadEl) return;
    downloadEl.textContent = '';
    if (!blob) return;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clip_${Date.now()}.webm`;
    a.textContent = '⬇ Tải WEBM';
    downloadEl.appendChild(a);
  }

  function clipId() {
    return 'c_' + Date.now() + '_' + Math.random().toString(16).slice(2);
  }

  function clipDur(c) {
    const s = Number(c && c.start) || 0;
    const e = Number(c && c.end) || 0;
    return Math.max(0, e - s);
  }

  function trackId() {
    return 't_' + Date.now() + '_' + Math.random().toString(16).slice(2);
  }

  function ensureBaseTracks() {
    if (!Array.isArray(state.tracks)) state.tracks = [];
    // Always keep at least 1 video track and 1 audio track (for external audio + video-audio)
    if (!state.tracks.some((t) => t && t.kind === 'video')) {
      state.tracks.push({ id: trackId(), kind: 'video', label: 'Video', clips: [] });
    }
    if (!state.tracks.some((t) => t && t.kind === 'audio')) {
      state.tracks.push({ id: trackId(), kind: 'audio', label: 'Nhạc', clips: [] });
    }
  }

  function listTracks(kind) {
    ensureBaseTracks();
    const k = (kind === 'audio') ? 'audio' : 'video';
    return state.tracks.filter((t) => t && t.kind === k);
  }

  function getTrack(trackIdStr) {
    ensureBaseTracks();
    const sid = String(trackIdStr || '');
    return state.tracks.find((t) => String(t.id) === sid) || null;
  }

  function getClipRef(trackIdStr, clipIdStr) {
    const t = getTrack(trackIdStr);
    if (!t || !Array.isArray(t.clips)) return null;
    const sid = String(clipIdStr || '');
    const idx = t.clips.findIndex((c) => String(c.id) === sid);
    if (idx < 0) return null;
    return { track: t, clip: t.clips[idx], index: idx };
  }

  function allClips(kind) {
    const out = [];
    for (const t of listTracks(kind)) {
      for (const c of (t.clips || [])) out.push({ track: t, clip: c });
    }
    return out;
  }

  function allFlat(kind) {
    return allClips(kind).map((x) => x.clip);
  }

  function overlapsInTrack(trackObj, clipObj, ignoreId) {
    if (!trackObj || !Array.isArray(trackObj.clips) || !clipObj) return false;
    const a0 = clipTStart(clipObj);
    const a1 = clipEndTime(clipObj);
    const ig = String(ignoreId || clipObj.id || '');
    for (const c of trackObj.clips) {
      if (!c) continue;
      if (String(c.id) === ig) continue;
      const b0 = clipTStart(c);
      const b1 = clipEndTime(c);
      if (a0 < b1 - 0.001 && b0 < a1 - 0.001) return true;
    }
    return false;
  }

  function createTrack(kind) {
    const k = (kind === 'audio') ? 'audio' : 'video';
    const label = (k === 'audio') ? 'Nhạc' : 'Video';
    const t = { id: trackId(), kind: k, label, clips: [] };
    state.tracks.push(t);
    return t;
  }

  function findTrackForClip(kind, clipObj, preferredTrackId) {
    const k = (kind === 'audio') ? 'audio' : 'video';
    const tracks = listTracks(k);
    const pref = preferredTrackId ? tracks.find((t) => String(t.id) === String(preferredTrackId)) : null;
    const order = pref ? [pref].concat(tracks.filter((t) => t !== pref)) : tracks;

    for (const t of order) {
      if (!overlapsInTrack(t, clipObj, clipObj && clipObj.id)) return t;
    }
    return createTrack(k);
  }

  function setSelectedClip(track, id) {
    const tid = String(track || '');
    const sid = String(id || '');
    state.selectedClip = (tid && sid) ? { trackId: tid, id: sid } : null;
    if (btnDelClip) btnDelClip.disabled = !state.selectedClip;
    renderTracks();
  }

  function removeClip(trackIdStr, id) {
    const ref = getClipRef(trackIdStr, id);
    if (!ref) return;
    ref.track.clips.splice(ref.index, 1);
    if (state.selectedClip && state.selectedClip.trackId === String(trackIdStr) && state.selectedClip.id === String(id)) {
      state.selectedClip = null;
      if (btnDelClip) btnDelClip.disabled = true;
    }
    renderTracks();
  }

  function splitClipAtCursor(trackIdStr, id, cursorT) {
    const ref = getClipRef(trackIdStr, id);
    if (!ref) return false;
    const c = ref.clip;

    const ts = clipTStart(c);
    const dur = clipDur(c);
    if (!(dur > 0.10)) return false;
    const tc = clamp(Number(cursorT) || 0, 0, 36_000);
    const off = tc - ts;
    if (!(off > 0.05 && off < dur - 0.05)) return false;

    const s0 = clamp(Number(c.start) || 0, 0, 1e9);
    const e0 = clamp(Number(c.end) || 0, 0, 1e9);
    const mid = clamp(s0 + off, s0, e0);

    const a = { id: clipId(), start: s0, end: mid, tStart: ts, source: String(c.source || '') || 'video' };
    const b = { id: clipId(), start: mid, end: e0, tStart: tc, source: String(c.source || '') || 'video' };
    // Keep both durations sane
    if (clipDur(a) <= 0.05 || clipDur(b) <= 0.05) return false;

    ref.track.clips.splice(ref.index, 1, a, b);
    setSelectedClip(ref.track.id, b.id);
    return true;
  }

  function clipTStart(c) {
    const t = Number(c && c.tStart);
    if (!Number.isFinite(t) || t < 0) return 0;
    return t;
  }

  function clipEndTime(c) {
    return clipTStart(c) + clipDur(c);
  }

  function timelineTotalDuration() {
    let m = 0;
    for (const c of allFlat('video')) m = Math.max(m, clipEndTime(c));
    for (const c of allFlat('audio')) m = Math.max(m, clipEndTime(c));
    return m;
  }

  function isMultiTimeline() {
    const n = allFlat('video').length + allFlat('audio').length;
    if (n <= 0) return false;
    if (n > 1) return true;
    const only = allFlat('video')[0] || allFlat('audio')[0];
    return clipTStart(only) > 0.001;
  }

  function suggestInsertTime(track) {
    const list = (track === 'audio') ? allFlat('audio') : allFlat('video');
    let m = 0;
    for (const c of list) m = Math.max(m, clipEndTime(c));
    return m;
  }

  function ensureTStart(list) {
    if (!Array.isArray(list) || !list.length) return;
    let cursor = 0;
    for (const c of list) {
      const t = Number(c && c.tStart);
      if (!Number.isFinite(t) || t < 0) {
        c.tStart = cursor;
      }
      cursor = Math.max(cursor, clipEndTime(c));
    }
  }

  function setLaneWidth(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const px = Math.max(320, Math.ceil(s * state.pxPerSec) + 80);
    if (rulerInner) rulerInner.style.width = `${px}px`;
    // Update all laneInner widths
    try {
      const lanes = tracksHost ? tracksHost.querySelectorAll('.laneInner') : [];
      lanes.forEach((el) => { el.style.width = `${px}px`; });
    } catch (_) {}
  }

  function renderRuler(sec) {
    if (!rulerInner) return;
    rulerInner.textContent = '';
    const total = Math.max(0, Number(sec) || 0);
    const maxS = Math.max(5, Math.ceil(total));
    const majorStep = 5;
    for (let s = 0; s <= maxS; s += 1) {
      const x = s * state.pxPerSec;
      const tick = document.createElement('div');
      tick.className = 'tick' + (s % majorStep === 0 ? ' major' : '');
      tick.style.left = `${x}px`;
      rulerInner.appendChild(tick);

      if (s % majorStep === 0) {
        const lab = document.createElement('div');
        lab.className = 'tickLabel';
        lab.style.left = `${x}px`;
        lab.textContent = `${s}s`;
        rulerInner.appendChild(lab);
      }
    }
  }

  function syncRulerToScroll(scrollLeft) {
    const sl = Math.max(0, Number(scrollLeft) || 0);
    if (rulerInner) {
      rulerInner.style.transform = `translateX(${-sl}px)`;
    }
    if (tlPlayhead) {
      const x = state.timelineCursor * state.pxPerSec - sl;
      tlPlayhead.style.left = `${x}px`;
    }
    if (tlCursorEl) tlCursorEl.textContent = fmt(state.timelineCursor);
  }

  function applySnap(t) {
    const step = Math.max(0, Number(state.snapSec) || 0);
    if (!(step > 0)) return t;
    return Math.round(t / step) * step;
  }

  function snapThresholdSec() {
    const px = Math.max(1, Number(state.pxPerSec) || 1);
    const byPx = 8 / px; // ~8px magnetic range
    const byGrid = Math.max(0, Number(state.snapSec) || 0);
    return Math.max(byPx, byGrid);
  }

  function listAllEdgeTimes(kind, ignoreClipId) {
    const out = [];
    const ig = String(ignoreClipId || '');
    for (const it of allClips(kind)) {
      const c = it.clip;
      if (!c) continue;
      if (ig && String(c.id) === ig) continue;
      out.push(clipTStart(c));
      out.push(clipEndTime(c));
    }
    return out;
  }

  function snapTimeToEdges(t, opts) {
    const tt = Math.max(0, Number(t) || 0);
    const kind = (opts && opts.kind === 'audio') ? 'audio' : (opts && opts.kind === 'video' ? 'video' : 'all');
    const ignoreId = opts && opts.ignoreId ? String(opts.ignoreId) : '';
    const dur = Math.max(0, Number(opts && opts.dur) || 0);

    const th = snapThresholdSec();
    if (!(th > 0)) return tt;

    let edges = [];
    if (kind === 'all') {
      edges = listAllEdgeTimes('video').concat(listAllEdgeTimes('audio'));
    } else {
      edges = listAllEdgeTimes(kind, ignoreId);
    }
    if (!edges.length) return tt;

    // Consider snapping clip start to edge, or clip end to edge.
    let bestT = tt;
    let bestD = th + 1;

    for (const e of edges) {
      const ee = Number(e) || 0;
      const d0 = Math.abs(tt - ee);
      if (d0 < bestD) {
        bestD = d0;
        bestT = ee;
      }
      if (dur > 0) {
        const t2 = ee - dur;
        const d1 = Math.abs(tt - t2);
        if (d1 < bestD) {
          bestD = d1;
          bestT = t2;
        }
      }
    }

    if (bestD <= th) return Math.max(0, bestT);
    return tt;
  }

  let scrubRaf = 0;
  let scrubPendingT = null;
  function scheduleScrubTo(t) {
    scrubPendingT = Number(t);
    if (scrubRaf) return;
    scrubRaf = requestAnimationFrame(async () => {
      scrubRaf = 0;
      const tt = Number(scrubPendingT);
      scrubPendingT = null;
      if (!Number.isFinite(tt)) return;
      try { await scrubTimelineTo(tt); } catch (_) {}
    });
  }

  async function scrubTimelineTo(t) {
    if (isRendering) return;
    if (preview.active) return;
    const total = timelineTotalDuration();
    const tt0 = clamp(Number(t) || 0, 0, Math.max(0, total));
    const tt = snapTimeToEdges(applySnap(tt0), { kind: 'all' });
    state.timelineCursor = tt;
    try { syncRulerToScroll(getScrollLeft()); } catch (_) {}
    updateLanePlayheads();

    // Seek video frame (no play)
    const vHit = (state.srcVideo && allFlat('video').length) ? findClipAtTime('video', tt) : null;
    if (vHit && vHit.clip) {
      const vClip = vHit.clip;
      const mapped = (Number(vClip.start) || 0) + (tt - clipTStart(vClip));
      try { if (state.srcVideo) setVideoSource(state.srcVideo); } catch (_) {}
      try { await ensureSrc(playerVideo, state.srcVideo); } catch (_) {}
      try { await seekAndMaybePlay(playerVideo, mapped, false); } catch (_) {}
      try { if (playerVideo) playerVideo.pause(); } catch (_) {}
      try { if (playerVideo) playerVideo.muted = true; } catch (_) {}
    }

    // Seek audio position (optional play while dragging)
    const wantAudio = !!(state.isScrubbing && state.scrubAudio);
    const aHit = (allFlat('audio').length) ? findClipAtTime('audio', tt) : null;
    if (aHit && aHit.clip) {
      const aClip = aHit.clip;
      const src = String(aClip.source || 'audio');
      const mapped = (Number(aClip.start) || 0) + (tt - clipTStart(aClip));
      if (src === 'video') {
        try { await ensureSrc(playerVideoAudio, state.srcVideo); } catch (_) {}
        try { await seekAndMaybePlay(playerVideoAudio, mapped, wantAudio); } catch (_) {}
        if (!wantAudio) {
          try { if (playerVideoAudio) playerVideoAudio.pause(); } catch (_) {}
        } else {
          try { if (playerAudio) playerAudio.pause(); } catch (_) {}
        }
      } else {
        try { await ensureSrc(playerAudio, state.srcAudio); } catch (_) {}
        try { await seekAndMaybePlay(playerAudio, mapped, wantAudio); } catch (_) {}
        if (!wantAudio) {
          try { if (playerAudio) playerAudio.pause(); } catch (_) {}
        } else {
          try { if (playerVideoAudio) playerVideoAudio.pause(); } catch (_) {}
        }
      }
    } else {
      if (wantAudio) pauseAllPlayers();
    }
  }

  function findClipAtTime(kind, t) {
    const tt = Number(t) || 0;
    const items = allClips(kind);
    // Prefer the clip with the latest start <= t (topmost feel)
    let best = null;
    let bestStart = -1;
    for (const it of items) {
      const c = it.clip;
      const ts = clipTStart(c);
      const te = ts + clipDur(c);
      if (tt >= ts && tt < te && ts >= bestStart) {
        best = it;
        bestStart = ts;
      }
    }
    return best; // {track, clip} | null
  }

  async function ensureSrc(el, src) {
    if (!el) return false;
    const u = String(src || '');
    if (!u) return false;
    try {
      if (String(el.currentSrc || el.src || '') !== u) {
        el.src = u;
        el.load();
      }
    } catch (_) {}

    if (!(Number(el.duration) > 0)) {
      await new Promise((resolve) => {
        const on = () => { cleanup(); resolve(true); };
        const cleanup = () => {
          try { el.removeEventListener('loadedmetadata', on); } catch (_) {}
        };
        try { el.addEventListener('loadedmetadata', on, { once: true }); } catch (_) {}
        setTimeout(on, 600);
      });
    }
    return true;
  }

  async function seekAndMaybePlay(el, t, wantPlay) {
    if (!el) return;
    const target = clamp(Number(t) || 0, 0, Math.max(0, Number(el.duration) || 0));
    try {
      const cur = Number(el.currentTime) || 0;
      if (Math.abs(cur - target) > 0.22) {
        await new Promise((resolve) => {
          const on = () => { cleanup(); resolve(true); };
          const cleanup = () => {
            try { el.removeEventListener('seeked', on); } catch (_) {}
          };
          try { el.addEventListener('seeked', on, { once: true }); } catch (_) {}
          try { el.currentTime = target; } catch (_) {}
          setTimeout(on, 350);
        });
      }
    } catch (_) {}

    if (wantPlay) {
      try { await el.play().catch(() => {}); } catch (_) {}
    } else {
      try { el.pause(); } catch (_) {}
    }
  }

  function pauseAllPlayers() {
    try { if (playerVideo) playerVideo.pause(); } catch (_) {}
    try { if (playerVideoAudio) playerVideoAudio.pause(); } catch (_) {}
    try { if (playerAudio) playerAudio.pause(); } catch (_) {}
  }

  async function stopPreview() {
    if (!preview.active) {
      setPreviewUi(false);
      return;
    }
    preview.active = false;
    preview.lastVid = '';
    preview.lastAud = '';
    try { if (playerVideo) playerVideo.pause(); } catch (_) {}
    try { if (playerVideoAudio) playerVideoAudio.pause(); } catch (_) {}
    try { if (playerAudio) playerAudio.pause(); } catch (_) {}
    setPreviewUi(false);
    setStatus('');
  }

  async function startPreview() {
    if (preview.active) return;
    if (isRendering) return;

    const total = timelineTotalDuration();
    if (!(total > 0.01)) {
      alert('Chưa có timeline để preview.');
      return;
    }

    preview.active = true;
    preview.baseCursor = clamp(state.timelineCursor, 0, total);
    preview.startedAtMs = performance.now();
    preview.lastVid = '';
    preview.lastAud = '';
    setPreviewUi(true);
    setStatus('▶ Preview timeline…');

    // Best-effort: ensure metadata ready
    if (state.srcVideo) {
      try { await ensureSrc(playerVideo, state.srcVideo); } catch (_) {}
      try { await ensureSrc(playerVideoAudio, state.srcVideo); } catch (_) {}
    }
    if (state.srcAudio) {
      try { await ensureSrc(playerAudio, state.srcAudio); } catch (_) {}
    }

    // Keep visible video muted; audio will come from audio timelines
    try { if (playerVideo) playerVideo.muted = true; } catch (_) {}

    const loop = async () => {
      if (!preview.active) return;

      const elapsed = (performance.now() - preview.startedAtMs) / 1000;
      const t = clamp(preview.baseCursor + elapsed, 0, total);
      state.timelineCursor = t;
      try {
        const any = tracksHost ? tracksHost.querySelector('.laneScroll') : null;
        syncRulerToScroll(Number(any && any.scrollLeft) || 0);
      } catch (_) {}

      // Video follow
      const vHit = (state.srcVideo && allFlat('video').length) ? findClipAtTime('video', t) : null;
      if (vHit && vHit.clip) {
        const vClip = vHit.clip;
        const mapped = (Number(vClip.start) || 0) + (t - clipTStart(vClip));
        if (preview.lastVid !== String(vClip.id)) preview.lastVid = String(vClip.id);
        try { await ensureSrc(playerVideo, state.srcVideo); } catch (_) {}
        try { await seekAndMaybePlay(playerVideo, mapped, true); } catch (_) {}
      } else {
        preview.lastVid = '';
        try { if (playerVideo) playerVideo.pause(); } catch (_) {}
      }

      // Audio follow
      const aHit = (allFlat('audio').length) ? findClipAtTime('audio', t) : null;
      if (aHit && aHit.clip) {
        const aClip = aHit.clip;
        const src = String(aClip.source || 'audio');
        const mapped = (Number(aClip.start) || 0) + (t - clipTStart(aClip));
        if (preview.lastAud !== String(aClip.id)) preview.lastAud = String(aClip.id);
        if (src === 'video') {
          try { await ensureSrc(playerVideoAudio, state.srcVideo); } catch (_) {}
          try { await seekAndMaybePlay(playerVideoAudio, mapped, true); } catch (_) {}
          try { if (playerAudio) playerAudio.pause(); } catch (_) {}
        } else {
          try { await ensureSrc(playerAudio, state.srcAudio); } catch (_) {}
          try { await seekAndMaybePlay(playerAudio, mapped, true); } catch (_) {}
          try { if (playerVideoAudio) playerVideoAudio.pause(); } catch (_) {}
        }
      } else {
        preview.lastAud = '';
        try { if (playerVideoAudio) playerVideoAudio.pause(); } catch (_) {}
        try { if (playerAudio) playerAudio.pause(); } catch (_) {}
      }

      if (t >= total - 0.01) {
        await stopPreview();
        return;
      }

      requestAnimationFrame(loop);
    };

    requestAnimationFrame(loop);
  }

  function clipLabel(trackKind, idx, c) {
    const ts = clipTStart(c);
    const d = clipDur(c);
    const src = `${fmt(c.start)}–${fmt(c.end)}`;
    const tl = `@${fmt(ts)}s`;
    return `${trackKind === 'audio' ? 'Nhạc' : 'Video'} ${idx + 1} ${tl} (${fmt(d)}s) • ${src}`;
  }

  function renderOneLane(trackObj, idx) {
    const wrap = document.createElement('div');
    wrap.className = 'trackWrap';

    const label = document.createElement('div');
    label.className = 'trackLabel';
    const left = document.createElement('span');
    left.textContent = `${trackObj.kind === 'audio' ? 'Nhạc' : 'Video'} `;

    const z = document.createElement('input');
    z.type = 'range';
    z.className = 'trackZoom';
    z.min = '40';
    z.max = '220';
    z.step = '1';
    z.value = String(clamp(Number(state.pxPerSec), 40, 220));
    z.title = 'Zoom timeline (Ctrl + lăn chuột)';
    z.addEventListener('input', () => {
      const px = clamp(Number(z.value), 40, 220);
      const sl = getScrollLeft();
      state.pxPerSec = px;
      if (zoomEl) zoomEl.value = String(px);
      renderTracks();
      try { syncRulerToScroll(sl); } catch (_) {}
    });
    const right = document.createElement('span');
    right.className = 'tag';
    right.textContent = `Track ${idx + 1}`;
    label.appendChild(left);
    label.appendChild(z);
    label.appendChild(right);

    const scroll = document.createElement('div');
    scroll.className = 'trackLane laneScroll';
    scroll.setAttribute('data-trackid', String(trackObj.id));
    scroll.setAttribute('data-kind', String(trackObj.kind));

    const lane = document.createElement('div');
    lane.className = 'laneInner';
    lane.setAttribute('data-trackid', String(trackObj.id));
    lane.setAttribute('data-kind', String(trackObj.kind));

    // Playhead line inside lane (vertical)
    const ph = document.createElement('div');
    ph.className = 'lanePlayhead';
    ph.style.left = `${state.timelineCursor * state.pxPerSec}px`;
    lane.appendChild(ph);

    const list = Array.isArray(trackObj.clips) ? trackObj.clips : [];
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'hint';
      empty.textContent = trackObj.kind === 'audio' ? 'Chưa có đoạn nhạc. Bấm “+ Đoạn Nhạc”.' : 'Chưa có đoạn video. Bấm “+ Đoạn Video”.';
      lane.appendChild(empty);
    } else {
      const sorted = list.slice().sort((a, b) => clipTStart(a) - clipTStart(b));
      sorted.forEach((c, ci) => {
        const b = document.createElement('div');
        const active = state.selectedClip && state.selectedClip.trackId === trackObj.id && state.selectedClip.id === c.id;
        b.className = 'clip' + (active ? ' is-active' : '');
        b.setAttribute('data-trackid', String(trackObj.id));
        b.setAttribute('data-id', String(c.id));
        b.setAttribute('data-kind', String(trackObj.kind));
        b.setAttribute('data-source', String(c.source || ''));

        const dur = Math.max(0.05, clipDur(c));
        const leftPx = clipTStart(c) * state.pxPerSec;
        const widthPx = Math.max(18, dur * state.pxPerSec);
        b.style.left = `${leftPx}px`;
        b.style.width = `${widthPx}px`;

        const tag = document.createElement('span');
        tag.className = 'tag';
        tag.textContent = trackObj.kind === 'audio' ? (String(c.source || '') === 'video' ? 'VID-AUD' : 'MUSIC') : 'VIDEO';

        const name = document.createElement('span');
        name.textContent = `Đoạn ${ci + 1}`;
        name.title = clipLabel(trackObj.kind, ci, c);

        const time = document.createElement('span');
        time.className = 'time';
        time.textContent = `@${fmt(clipTStart(c))}s • ${fmt(c.start)}–${fmt(c.end)}`;

        b.appendChild(tag);
        b.appendChild(name);
        b.appendChild(time);

        b.addEventListener('click', () => setSelectedClip(trackObj.id, c.id));
        b.addEventListener('dblclick', () => {
          try {
            if (trackObj.kind === 'audio') {
              if (String(c.source || '') === 'video') {
                if (state.srcVideo) setVideoSource(state.srcVideo);
              } else {
                if (state.srcAudio) setAudioSource(state.srcAudio);
              }
            } else {
              if (state.srcVideo) setVideoSource(state.srcVideo);
            }
            selStart = Number(c.start) || 0;
            selEnd = Number(c.end) || 0;
            syncTimelineUi();
          } catch (_) {}
        });

        b.addEventListener('pointerdown', (ev) => {
          if (isRendering) return;
          if (preview.active) return;
          if (ev.button !== 0) return;
          state.dragging = {
            trackId: String(trackObj.id),
            id: String(c.id),
            startClientX: Number(ev.clientX) || 0,
            baseTStart: clipTStart(c)
          };
          try { b.setPointerCapture(ev.pointerId); } catch (_) {}
          ev.preventDefault();
        });

        lane.appendChild(b);
      });
    }

    scroll.appendChild(lane);
    wrap.appendChild(label);
    wrap.appendChild(scroll);

    // Sync scroll across lanes
    scroll.addEventListener('scroll', (ev) => {
      if (preview.active) return;
      const sl = Number(ev.target && ev.target.scrollLeft) || 0;
      try {
        const all = tracksHost ? tracksHost.querySelectorAll('.laneScroll') : [];
        all.forEach((s) => { if (s !== ev.target) s.scrollLeft = sl; });
      } catch (_) {}
      try { syncRulerToScroll(sl); } catch (_) {}
      // move lane playheads
      try {
        const phs = tracksHost ? tracksHost.querySelectorAll('.lanePlayhead') : [];
        phs.forEach((p) => { p.style.left = `${state.timelineCursor * state.pxPerSec}px`; });
      } catch (_) {}
    }, { passive: true });

    // Click empty lane to set cursor
    scroll.addEventListener('pointerdown', (ev) => {
      if (isRendering) return;
      const t = ev.target;
      if (t && t.closest && t.closest('.clip')) return;
      const rect = scroll.getBoundingClientRect();
      const sl = Math.max(0, Number(scroll.scrollLeft) || 0);
      const x = clamp((Number(ev.clientX) || 0) - rect.left + sl, 0, 1e9);
      const t0 = Math.max(0, x / Math.max(1, state.pxPerSec));
      const t1 = applySnap(t0);
      state.timelineCursor = snapTimeToEdges(t1, { kind: 'all' });
      try { syncRulerToScroll(sl); } catch (_) {}
      try {
        const phs = tracksHost ? tracksHost.querySelectorAll('.lanePlayhead') : [];
        phs.forEach((p) => { p.style.left = `${state.timelineCursor * state.pxPerSec}px`; });
      } catch (_) {}
      scheduleScrubTo(state.timelineCursor);
    });

    // Ctrl + mousewheel to zoom (global). Keep time under pointer stable.
    scroll.addEventListener('wheel', (ev) => {
      if (!ev.ctrlKey) return;
      if (isRendering) return;
      if (preview.active) return;
      const rect = scroll.getBoundingClientRect();
      const oldPx = Math.max(1, Number(state.pxPerSec) || 1);
      const sl0 = Math.max(0, Number(scroll.scrollLeft) || 0);
      const xIn = clamp((Number(ev.clientX) || 0) - rect.left + sl0, 0, 1e12);
      const tAtPointer = xIn / oldPx;

      const delta = Number(ev.deltaY) || 0;
      const step = 6;
      const dir = delta > 0 ? -1 : 1;
      const nextPx = clamp(oldPx + dir * step, 40, 220);
      if (nextPx === oldPx) {
        ev.preventDefault();
        return;
      }

      state.pxPerSec = nextPx;
      if (zoomEl) zoomEl.value = String(nextPx);

      renderTracks();

      // After rerender, apply new scrollLeft so the same time stays under pointer.
      const newX = tAtPointer * nextPx;
      const sl1 = Math.max(0, newX - ((Number(ev.clientX) || 0) - rect.left));
      try {
        const all = tracksHost ? tracksHost.querySelectorAll('.laneScroll') : [];
        all.forEach((s) => { s.scrollLeft = sl1; });
      } catch (_) {}
      try { syncRulerToScroll(sl1); } catch (_) {}
      updateLanePlayheads();

      ev.preventDefault();
    }, { passive: false });

    return wrap;
  }

  function renderTracks() {
    ensureBaseTracks();
    for (const t of state.tracks) ensureTStart(t.clips);
    const total = timelineTotalDuration();
    setLaneWidth(total);
    renderRuler(total);
    if (tracksHost) {
      // preserve scrollLeft
      let sl = 0;
      try {
        const any = tracksHost.querySelector('.laneScroll');
        sl = Number(any && any.scrollLeft) || 0;
      } catch (_) {}

      tracksHost.textContent = '';
      const vids = listTracks('video');
      const auds = listTracks('audio');
      vids.forEach((t, i) => tracksHost.appendChild(renderOneLane(t, i)));
      auds.forEach((t, i) => tracksHost.appendChild(renderOneLane(t, i)));

      // restore scroll
      try {
        const all = tracksHost.querySelectorAll('.laneScroll');
        all.forEach((s) => { s.scrollLeft = sl; });
      } catch (_) {}
      try { syncRulerToScroll(sl); } catch (_) {}
    }
    if (btnDelClip) btnDelClip.disabled = !state.selectedClip;
    if (btnSplitClip) btnSplitClip.disabled = (allFlat('video').length + allFlat('audio').length) <= 0;
    if (!preview.active) setPreviewUi(false);
  }

  function splitAtCursorAction() {
    // Split selected if any; otherwise split all clips intersecting cursor
    let did = false;
    if (state.selectedClip) {
      did = splitClipAtCursor(state.selectedClip.trackId, state.selectedClip.id, state.timelineCursor);
    } else {
      const t = state.timelineCursor;
      for (const it of allClips('video')) {
        const c = it.clip;
        if (t > clipTStart(c) + 0.05 && t < clipEndTime(c) - 0.05) {
          did = splitClipAtCursor(it.track.id, c.id, t) || did;
        }
      }
      for (const it of allClips('audio')) {
        const c = it.clip;
        if (t > clipTStart(c) + 0.05 && t < clipEndTime(c) - 0.05) {
          did = splitClipAtCursor(it.track.id, c.id, t) || did;
        }
      }
    }

    if (!did) {
      alert('Không có đoạn nào để cắt tại vị trí Cursor (hoặc Cursor quá sát mép).');
      return;
    }
    renderTracks();
  }

  function secToX(sec) {
    const r = bar.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const p = duration > 0 ? clamp(sec / duration, 0, 1) : 0;
    return p * w;
  }

  function xToSec(x) {
    const r = bar.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const p = clamp(x / w, 0, 1);
    return p * duration;
  }

  function syncTimelineUi() {
    if (!duration || duration <= 0) return;
    selStart = clamp(selStart, 0, duration);
    selEnd = clamp(selEnd, 0, duration);
    if (selEnd < selStart + 0.05) selEnd = Math.min(duration, selStart + 0.05);

    const x1 = secToX(selStart);
    const x2 = secToX(selEnd);
    sel.style.left = `${x1}px`;
    sel.style.width = `${Math.max(0, x2 - x1)}px`;

    const now = clamp(player.currentTime || 0, 0, duration);
    playhead.style.left = `${secToX(now)}px`;

    if (tStartEl) tStartEl.textContent = fmt(selStart);
    if (tEndEl) tEndEl.textContent = fmt(selEnd);
    if (tNowEl) tNowEl.textContent = fmt(now);
  }

  function getSupportedMime() {
    const list = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    for (const m of list) {
      try {
        if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m;
      } catch (_) {}
    }
    return '';
  }

  function bestStageSize() {
    try {
      if (playerVideo && Number(playerVideo.videoWidth) > 0 && Number(playerVideo.videoHeight) > 0) {
        return { w: Number(playerVideo.videoWidth), h: Number(playerVideo.videoHeight) };
      }
    } catch (_) {}
    return { w: 1280, h: 720 };
  }

  async function fetchArrayBuffer(src) {
    const u = String(src || '');
    if (!u) throw new Error('no src');
    const res = await fetch(u);
    if (!res.ok) throw new Error('fetch failed');
    return await res.arrayBuffer();
  }

  async function decodeAudioBuffer(src) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error('no AudioContext');
    const ac = new AudioCtx();
    try {
      const buf = await fetchArrayBuffer(src);
      const audioBuf = await new Promise((resolve, reject) => {
        try {
          ac.decodeAudioData(buf, resolve, reject);
        } catch (e) {
          reject(e);
        }
      });
      return { ac, audioBuf };
    } catch (e) {
      try { await ac.close(); } catch (_) {}
      throw e;
    }
  }

  async function renderTimelineWebm() {
    if (isRendering) return;
    isRendering = true;
    setDownload(null);
    lastBlob = null;
    lastMeta = null;
    if (btnInsert) btnInsert.disabled = true;
    setProgress(0);

    const fps = clamp(Number(fpsEl && fpsEl.value), 10, 60);
    const mime = getSupportedMime();
    if (!mime) {
      alert('Trình duyệt không hỗ trợ MediaRecorder WEBM.');
      isRendering = false;
      return;
    }

    const total = timelineTotalDuration();
    if (!(total > 0)) {
      alert('Chưa có đoạn video/nhạc để xuất.');
      isRendering = false;
      return;
    }

    const videoClips = allFlat('video');
    const audioClips = allFlat('audio');
    const hasVideo = videoClips.length > 0 && !!state.srcVideo;
    const hasAudio = audioClips.length > 0 && (!!state.srcAudio || !!state.srcVideo);

    setStatus('Đang xuất Timeline (WEBM)…');

    const size = bestStageSize();
    const outW = clamp(size.w || 1280, 320, 3840);
    const outH = clamp(size.h || 720, 240, 2160);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const c2 = canvas.getContext('2d');

    const canvasStream = canvas.captureStream(fps);

    // Prepare audio (decoded) if needed
    let ac = null;
    let audioDest = null;
    let audioSources = [];
    let audioBufExternal = null;
    let audioBufFromVideo = null;
    if (hasAudio) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          ac = new AudioCtx();
          audioDest = ac.createMediaStreamDestination();
        }
      } catch (_) {
        ac = null;
        audioDest = null;
      }

      if (ac && audioDest) {
        // Decode each source buffer best-effort
        const needExt = audioClips.some((c) => String(c.source || 'audio') !== 'video') && !!state.srcAudio;
        const needVid = audioClips.some((c) => String(c.source || '') === 'video') && !!state.srcVideo;
        if (needExt) {
          try {
            const decoded = await decodeAudioBuffer(state.srcAudio);
            audioBufExternal = decoded.audioBuf;
            // close decoded.ac and reuse ours
            try { await decoded.ac.close(); } catch (_) {}
          } catch (e) {
            console.warn('external audio decode failed', e);
          }
        }
        if (needVid) {
          try {
            const decoded = await decodeAudioBuffer(state.srcVideo);
            audioBufFromVideo = decoded.audioBuf;
            try { await decoded.ac.close(); } catch (_) {}
          } catch (e) {
            console.warn('video-audio decode failed', e);
          }
        }

        // Resume context
        try { await ac.resume(); } catch (_) {}
      }
    }

    const tracks = [];
    try {
      const vt = canvasStream.getVideoTracks();
      if (vt && vt[0]) tracks.push(vt[0]);
    } catch (_) {}
    if (audioDest) {
      try {
        const at = audioDest.stream.getAudioTracks();
        if (at && at[0]) tracks.push(at[0]);
      } catch (_) {}
    }

    const outStream = new MediaStream(tracks);
    const chunks = [];
    const rec = new MediaRecorder(outStream, { mimeType: mime, videoBitsPerSecond: 3_500_000 });
    rec.ondataavailable = (e) => {
      try { if (e.data && e.data.size) chunks.push(e.data); } catch (_) {}
    };

    const done = new Promise((resolve, reject) => {
      rec.onerror = (e) => reject(e);
      rec.onstop = () => {
        try {
          const blob = new Blob(chunks, { type: 'video/webm' });
          resolve(blob);
        } catch (e) {
          reject(e);
        }
      };
    });

    // Schedule audio clips by timeline offsets
    if (ac && audioDest) {
      try {
        const base = ac.currentTime + 0.10;
        const sorted = audioClips.slice().sort((a, b) => clipTStart(a) - clipTStart(b));
        for (const c of sorted) {
          const t0 = clipTStart(c);
          if (t0 >= total) continue;
          const srcKind = String(c.source || 'audio');
          const buf = (srcKind === 'video') ? audioBufFromVideo : audioBufExternal;
          if (!buf) continue;
          const s = clamp(Number(c.start) || 0, 0, Math.max(0, buf.duration));
          const e = clamp(Number(c.end) || 0, 0, Math.max(0, buf.duration));
          const dur = Math.max(0, e - s);
          if (dur <= 0.01) continue;
          const src = ac.createBufferSource();
          src.buffer = buf;
          src.connect(audioDest);
          src.start(base + t0, s, dur);
          audioSources.push(src);
        }
      } catch (e) {
        console.warn('audio schedule failed', e);
      }
    }

    // Prepare video element for drawing/playing segments
    const vEl = playerVideo;
    if (hasVideo && vEl) {
      try {
        vEl.crossOrigin = 'anonymous';
      } catch (_) {}
    }

    let stopRequested = false;
    let drawVideoActive = false;
    const startMs = performance.now();
    const totalMs = total * 1000;

    const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms || 0)));

    const drawFrame = () => {
      if (stopRequested) return;
      const elapsedMs = performance.now() - startMs;
      const p = clamp(elapsedMs / totalMs, 0, 1);
      setProgress(p);

      try {
        c2.clearRect(0, 0, outW, outH);
        c2.fillStyle = '#000000';
        c2.fillRect(0, 0, outW, outH);

        if (hasVideo && drawVideoActive && vEl && vEl.readyState >= 2) {
          const vw = Number(vEl.videoWidth) || outW;
          const vh = Number(vEl.videoHeight) || outH;
          const sx = outW / Math.max(1, vw);
          const sy = outH / Math.max(1, vh);
          const s = Math.min(sx, sy);
          const dw = vw * s;
          const dh = vh * s;
          const dx = (outW - dw) / 2;
          const dy = (outH - dh) / 2;
          c2.drawImage(vEl, dx, dy, dw, dh);
        } else if (!hasVideo) {
          c2.fillStyle = 'rgba(226,232,240,0.95)';
          c2.font = "900 64px 'Segoe UI', Tahoma, Arial, sans-serif";
          c2.textAlign = 'center';
          c2.textBaseline = 'middle';
          c2.fillText('AUDIO', outW / 2, outH / 2 - 16);
          c2.fillStyle = 'rgba(56,189,248,0.85)';
          c2.fillRect(outW * 0.2, outH / 2 + 60, outW * 0.6 * p, 14);
        }
      } catch (e) {
        // ignore draw errors
      }

      requestAnimationFrame(drawFrame);
    };

    requestAnimationFrame(drawFrame);

    try { rec.start(250); } catch (e) { console.error(e); }

    async function playVideoSegments() {
      if (!hasVideo || !vEl) return;
      // Ensure correct src
      try {
        if (String(vEl.src || '') !== String(state.srcVideo || '')) {
          vEl.src = String(state.srcVideo);
          vEl.load();
        }
      } catch (_) {}

      // Wait metadata
      if (!(Number(vEl.duration) > 0)) {
        await new Promise((resolve) => {
          const on = () => { cleanup(); resolve(true); };
          const cleanup = () => {
            try { vEl.removeEventListener('loadedmetadata', on); } catch (_) {}
          };
          try { vEl.addEventListener('loadedmetadata', on, { once: true }); } catch (_) {}
          setTimeout(on, 1500);
        });
      }

      const sorted = videoClips.slice().sort((a, b) => clipTStart(a) - clipTStart(b));
      let cursor = 0;

      for (const seg of sorted) {
        if (stopRequested) break;
        const ts = clipTStart(seg);
        const gap = ts - cursor;
        if (gap > 0.01) {
          drawVideoActive = false;
          await sleep(gap * 1000);
          cursor = ts;
        }
        const s = clamp(Number(seg.start) || 0, 0, Number(vEl.duration) || 0);
        const e = clamp(Number(seg.end) || 0, 0, Number(vEl.duration) || 0);
        if (e <= s + 0.01) continue;

        // Seek
        drawVideoActive = true;
        await new Promise((resolve) => {
          const on = () => { cleanup(); resolve(true); };
          const cleanup = () => {
            try { vEl.removeEventListener('seeked', on); } catch (_) {}
          };
          try { vEl.addEventListener('seeked', on, { once: true }); } catch (_) {}
          try { vEl.currentTime = s; } catch (_) {}
          setTimeout(on, 800);
        });

        // Play until end
        await new Promise((resolve) => {
          let finished = false;
          const tick = () => {
            if (finished) return;
            const t = Number(vEl.currentTime) || 0;
            if (t >= e - 0.02) {
              finished = true;
              try { vEl.pause(); } catch (_) {}
              resolve(true);
              return;
            }
            if (stopRequested) {
              finished = true;
              try { vEl.pause(); } catch (_) {}
              resolve(true);
              return;
            }
            requestAnimationFrame(tick);
          };
          try { vEl.play().catch(() => {}); } catch (_) {}
          requestAnimationFrame(tick);
        });

        drawVideoActive = false;
        cursor = Math.max(cursor, ts + Math.max(0, e - s));
      }

      // Tail gap
      if (!stopRequested && total > cursor + 0.01) {
        drawVideoActive = false;
        await sleep((total - cursor) * 1000);
      }
    }

    // Stop recorder after total timeline duration
    const stopTimer = setTimeout(() => {
      if (stopRequested) return;
      stopRequested = true;
      try { rec.stop(); } catch (_) {}
    }, Math.round(totalMs) + 300);

    try {
      await playVideoSegments();
    } catch (e) {
      console.warn('video segments failed', e);
    }

    // Ensure stop
    if (!stopRequested) {
      stopRequested = true;
      try { clearTimeout(stopTimer); } catch (_) {}
      try { rec.stop(); } catch (_) {}
    }

    const blob = await done;

    // Cleanup audio
    try {
      audioSources.forEach((s) => {
        try { s.stop(); } catch (_) {}
      });
    } catch (_) {}
    if (ac) {
      try { await ac.close(); } catch (_) {}
    }

    lastBlob = blob;
    lastMeta = { start: 0, end: total, duration: total, mime: 'video/webm', mode: 'timeline' };
    setDownload(blob);
    if (btnInsert) btnInsert.disabled = false;
    setStatus('✅ Đã xuất Timeline (WEBM).');
    setProgress(0);
    isRendering = false;
  }

  function isAudioOnlySource() {
    const t = String(player.getAttribute('data-kind') || '');
    if (t === 'audio') return true;
    return player === playerAudio;
  }

  async function waitForSeek(t) {
    const target = clamp(t, 0, duration || 0);
    return new Promise((resolve) => {
      const on = () => {
        cleanup();
        resolve(true);
      };
      const cleanup = () => {
        try { player.removeEventListener('seeked', on); } catch (_) {}
      };
      try { player.addEventListener('seeked', on, { once: true }); } catch (_) {}
      try { player.currentTime = target; } catch (_) {}
      // safety timeout
      setTimeout(on, 800);
    });
  }

  async function renderWebm() {
    if (isMultiTimeline()) {
      await renderTimelineWebm();
      return;
    }
    // If user selected a clip in the timeline, export that exact segment.
    try {
      if (state.selectedClip) {
        const ref = getClipRef(state.selectedClip.trackId, state.selectedClip.id);
        if (ref && ref.clip && ref.track) {
          const targetKind = (String(ref.track.kind) === 'audio' && String(ref.clip.source || 'audio') !== 'video') ? 'audio' : 'video';
          setPlayerKind(targetKind);
          selStart = Number(ref.clip.start) || 0;
          selEnd = Number(ref.clip.end) || 0;
          syncTimelineUi();
        }
      }
    } catch (_) {}

    lastBlob = null;
    lastMeta = null;
    if (btnInsert) btnInsert.disabled = true;
    setDownload(null);
    setProgress(0);

    if (!duration || duration <= 0) {
      alert('Chưa có media hợp lệ.');
      return;
    }

    const fps = clamp(Number(fpsEl && fpsEl.value), 10, 60);
    const mime = getSupportedMime();
    if (!mime) {
      alert('Trình duyệt không hỗ trợ MediaRecorder WEBM.');
      return;
    }

    const start = clamp(selStart, 0, duration);
    const end = clamp(selEnd, 0, duration);
    if (end <= start + 0.05) {
      alert('Đoạn cắt quá ngắn.');
      return;
    }

    setStatus('Đang tạo WEBM…');

    // Ensure we can play
    try { await player.play().catch(() => {}); } catch (_) {}
    try { player.pause(); } catch (_) {}

    const isAudioOnly = isAudioOnlySource();

    // If audio-only, create a black canvas video track so the output is a proper video/webm.
    let canvas = null;
    let canvasCtx = null;
    let canvasStream = null;

    if (isAudioOnly) {
      canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      canvasCtx = canvas.getContext('2d');
      canvasStream = canvas.captureStream(fps);
    }

    // Capture stream from player for audio (and video if not audio-only).
    let mediaStream = null;
    try {
      mediaStream = player.captureStream ? player.captureStream(fps) : null;
    } catch (_) {
      mediaStream = null;
    }

    if (!mediaStream) {
      alert('Không captureStream được. Hãy thử trên Chrome/Edge.');
      setStatus('');
      return;
    }

    let outStream = mediaStream;

    if (isAudioOnly && canvasStream) {
      // Build output stream: canvas video track + audio tracks from media
      const tracks = [];
      try {
        const vts = canvasStream.getVideoTracks();
        if (vts && vts[0]) tracks.push(vts[0]);
      } catch (_) {}
      try {
        const ats = mediaStream.getAudioTracks();
        if (ats && ats.length) tracks.push.apply(tracks, ats);
      } catch (_) {}
      outStream = new MediaStream(tracks);
    }

    const chunks = [];
    const rec = new MediaRecorder(outStream, { mimeType: mime, videoBitsPerSecond: 3_500_000 });
    rec.ondataavailable = (e) => {
      try { if (e.data && e.data.size) chunks.push(e.data); } catch (_) {}
    };

    const done = new Promise((resolve, reject) => {
      rec.onerror = (e) => reject(e);
      rec.onstop = () => {
        try {
          const blob = new Blob(chunks, { type: 'video/webm' });
          resolve(blob);
        } catch (e) {
          reject(e);
        }
      };
    });

    // Seek to start
    await waitForSeek(start);

    // Start recording and playback
    try { rec.start(250); } catch (e) { console.error(e); }
    // Progress updater (best-effort)
    const startedAt = performance.now();
    const segMs = Math.max(1, (end - start) * 1000);
    const progTimer = setInterval(() => {
      try {
        if (stopRequested) return;
        let p = 0;
        if (isAudioOnly) {
          p = clamp((performance.now() - startedAt) / segMs, 0, 1);
        } else {
          const t = Number(player.currentTime) || 0;
          p = clamp((t - start) / Math.max(0.001, (end - start)), 0, 1);
        }
        setProgress(p);
      } catch (_) {}
    }, 120);

    let stopRequested = false;

    const onTime = () => {
      const t = Number(player.currentTime) || 0;
      if (t >= end && !stopRequested) {
        stopRequested = true;
        try { clearInterval(progTimer); } catch (_) {}
        try { setProgress(1); } catch (_) {}
        try { player.pause(); } catch (_) {}
        try { player.removeEventListener('timeupdate', onTime); } catch (_) {}
        try { rec.stop(); } catch (_) {}
      }
    };

    player.addEventListener('timeupdate', onTime);

    if (isAudioOnly && canvasCtx) {
      const startMs = performance.now();
      const durMs = (end - start) * 1000;
      const drawLoop = () => {
        if (stopRequested) return;
        const elapsed = performance.now() - startMs;
        const p = clamp(elapsed / durMs, 0, 1);
        canvasCtx.clearRect(0, 0, canvas.width, canvas.height);
        canvasCtx.fillStyle = '#000000';
        canvasCtx.fillRect(0, 0, canvas.width, canvas.height);
        canvasCtx.fillStyle = 'rgba(226,232,240,0.95)';
        canvasCtx.font = "900 64px 'Segoe UI', Tahoma, Arial, sans-serif";
        canvasCtx.textAlign = 'center';
        canvasCtx.textBaseline = 'middle';
        canvasCtx.fillText('AUDIO', canvas.width / 2, canvas.height / 2 - 16);
        canvasCtx.fillStyle = 'rgba(56,189,248,0.85)';
        canvasCtx.fillRect(canvas.width * 0.2, canvas.height / 2 + 60, canvas.width * 0.6 * p, 14);
        requestAnimationFrame(drawLoop);
      };
      requestAnimationFrame(drawLoop);
    }

    try { await player.play(); } catch (e) { console.error(e); }

    // Safety timeout
    const safetyMs = Math.max(800, Math.round((end - start) * 1000) + 1200);
    setTimeout(() => {
      if (stopRequested) return;
      stopRequested = true;
      try { clearInterval(progTimer); } catch (_) {}
      try { setProgress(1); } catch (_) {}
      try { player.pause(); } catch (_) {}
      try { player.removeEventListener('timeupdate', onTime); } catch (_) {}
      try { rec.stop(); } catch (_) {}
    }, safetyMs);

    const blob = await done;

    lastBlob = blob;
    lastMeta = { start, end, duration, mime: 'video/webm' };

    setDownload(blob);
    if (btnInsert) btnInsert.disabled = false;
    setStatus('✅ Đã tạo WEBM.');
    try { setProgress(0); } catch (_) {}
  }

  function postResult() {
    if (!lastBlob) return;
    if (!window.opener) {
      alert('Không có cửa sổ cha để chèn.');
      return;
    }

    try {
      window.opener.postMessage({
        type: 'sli_mediaedit.result',
        token,
        blob: lastBlob,
        filename: `clip_${Date.now()}.webm`,
        meta: lastMeta
      }, '*');
    } catch (e) {
      console.error(e);
      alert('Không gửi được dữ liệu về cửa sổ cha.');
      return;
    }

    try { window.close(); } catch (_) {}
  }

  function cleanupObjectUrl() {
    if (objectUrlVideo) {
      try { URL.revokeObjectURL(objectUrlVideo); } catch (_) {}
      objectUrlVideo = '';
    }
    if (objectUrlAudio) {
      try { URL.revokeObjectURL(objectUrlAudio); } catch (_) {}
      objectUrlAudio = '';
    }
  }

  function setSource(src, kind) {
    // Do not revoke other track's object URL.
    lastBlob = null;
    lastMeta = null;
    if (btnInsert) btnInsert.disabled = true;
    setDownload(null);

    const k = guessKindFromSrc(src, kind);
    setPlayerKind(k);

    player.removeAttribute('data-kind');
    player.setAttribute('data-kind', k);

    try {
      setStatus('Đang nạp media…');
      player.src = src;
      player.load();
    } catch (_) {
      setStatus('❌ Không nạp được media.');
    }
  }

  function setVideoSource(src) {
    state.srcVideo = String(src || '');
    if (playerVideo) {
      unbindPlayer(player);
      player = playerVideo;
      bindPlayer(player);
      player.removeAttribute('data-kind');
      player.setAttribute('data-kind', 'video');
      if (playerAudio) playerAudio.classList.add('is-hidden');
      if (playerVideo) playerVideo.classList.remove('is-hidden');
      try {
        setStatus('Đang nạp media…');
        player.src = state.srcVideo;
        player.load();
      } catch (_) {
        setStatus('❌ Không nạp được video.');
      }

      // Prepare hidden video-audio element for independent audio timeline preview
      if (playerVideoAudio) {
        try {
          playerVideoAudio.src = state.srcVideo;
          playerVideoAudio.load();
        } catch (_) {}
      }

      // Detect audio track best-effort
      state.videoHasAudio = false;
      try {
        const check = () => {
          let has = false;
          try {
            if (typeof playerVideo.mozHasAudio === 'boolean') has = playerVideo.mozHasAudio;
          } catch (_) {}
          if (!has) {
            try {
              const s = playerVideo.captureStream ? playerVideo.captureStream() : null;
              const ats = s ? s.getAudioTracks() : [];
              has = !!(ats && ats.length);
            } catch (_) {}
          }
          state.videoHasAudio = !!has;
        };
        // delay slightly so metadata/audio tracks are ready
        setTimeout(check, 200);
      } catch (_) {}
    }
  }

  function setAudioSource(src) {
    state.srcAudio = String(src || '');
    if (playerAudio) {
      unbindPlayer(player);
      player = playerAudio;
      bindPlayer(player);
      player.removeAttribute('data-kind');
      player.setAttribute('data-kind', 'audio');
      if (playerVideo) playerVideo.classList.add('is-hidden');
      if (playerAudio) playerAudio.classList.remove('is-hidden');
      try {
        setStatus('Đang nạp media…');
        player.src = state.srcAudio;
        player.load();
      } catch (_) {
        setStatus('❌ Không nạp được nhạc.');
      }
    }
  }

  function initSelection() {
    selStart = 0;
    selEnd = duration;
    syncTimelineUi();
  }

  function pointerX(ev) {
    const r = bar.getBoundingClientRect();
    return clamp((ev.clientX - r.left), 0, r.width);
  }

  function onDown(ev) {
    if (!duration) return;
    if (isRendering) return;
    const x = pointerX(ev);
    const sec = xToSec(x);
    const xStart = secToX(selStart);
    const xEnd = secToX(selEnd);

    // Decide mode by proximity to handles / selection
    if (Math.abs(x - xStart) <= 14) dragMode = 'start';
    else if (Math.abs(x - xEnd) <= 14) dragMode = 'end';
    else dragMode = 'scrub';

    if (dragMode === 'start') selStart = clamp(sec, 0, selEnd - 0.05);
    if (dragMode === 'end') selEnd = clamp(sec, selStart + 0.05, duration);
    if (dragMode === 'scrub') {
      try { player.currentTime = clamp(sec, selStart, selEnd); } catch (_) {}
    }
    syncTimelineUi();

    try { bar.setPointerCapture(ev.pointerId); } catch (_) {}
    ev.preventDefault();
  }

  function onMove(ev) {
    if (!duration) return;
    if (isRendering) return;
    if (!dragMode) return;
    const x = pointerX(ev);
    const sec = xToSec(x);

    if (dragMode === 'start') selStart = clamp(sec, 0, selEnd - 0.05);
    else if (dragMode === 'end') selEnd = clamp(sec, selStart + 0.05, duration);
    else if (dragMode === 'scrub') {
      try { player.currentTime = clamp(sec, selStart, selEnd); } catch (_) {}
    }

    syncTimelineUi();
    ev.preventDefault();
  }

  function onUp(ev) {
    if (!dragMode) return;
    dragMode = '';
    syncTimelineUi();

    // If a clip is selected on the current track, update its bounds (cắt chỉnh)
    try {
      if (state.selectedClip) {
        const ref = getClipRef(state.selectedClip.trackId, state.selectedClip.id);
        if (ref && ref.clip && duration > 0) {
          // Only update if the current player corresponds to the clip source kind.
          const kind = currentKind();
          const isAudioClip = String(ref.track.kind) === 'audio';
          const clipSrc = String(ref.clip.source || '') || (isAudioClip ? 'audio' : 'video');
          const ok = (kind === 'video' && !isAudioClip) || (kind === 'audio' && isAudioClip && clipSrc === 'audio') || (kind === 'video' && isAudioClip && clipSrc === 'video');
          if (ok) {
            ref.clip.start = clamp(selStart, 0, duration);
            ref.clip.end = clamp(selEnd, 0, duration);
            if (ref.clip.end < ref.clip.start + 0.05) ref.clip.end = Math.min(duration, ref.clip.start + 0.05);
            renderTracks();
          }
        }
      }
    } catch (_) {}

    ev.preventDefault();
  }

  // Wire
  bindPlayer(player);

  // Timeline interactions (dynamic tracks)
  function getScrollLeft() {
    try {
      const any = tracksHost ? tracksHost.querySelector('.laneScroll') : null;
      return Math.max(0, Number(any && any.scrollLeft) || 0);
    } catch (_) {
      return 0;
    }
  }

  function updateLanePlayheads() {
    try {
      const phs = tracksHost ? tracksHost.querySelectorAll('.lanePlayhead') : [];
      phs.forEach((p) => { p.style.left = `${state.timelineCursor * state.pxPerSec}px`; });
    } catch (_) {}
  }

  function setCursorFromX(clientX, hostEl) {
    const el = hostEl || ruler;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const sl = getScrollLeft();
    const x = clamp((Number(clientX) || 0) - rect.left + sl, 0, 1e9);
    const t0 = Math.max(0, x / Math.max(1, state.pxPerSec));
    const t1 = applySnap(t0);
    state.timelineCursor = snapTimeToEdges(t1, { kind: 'all' });
    try { syncRulerToScroll(sl); } catch (_) {}
    updateLanePlayheads();
  }

  if (ruler) {
    let rulerDrag = false;
    const onMove = (ev) => {
      if (!rulerDrag) return;
      setCursorFromX(ev.clientX, ruler);
      scheduleScrubTo(state.timelineCursor);
      try { ev.preventDefault(); } catch (_) {}
    };
    const onUp = () => {
      rulerDrag = false;
      state.isScrubbing = false;
      pauseAllPlayers();
      try { document.removeEventListener('pointermove', onMove); } catch (_) {}
      try { document.removeEventListener('pointerup', onUp); } catch (_) {}
      try { document.removeEventListener('pointercancel', onUp); } catch (_) {}
    };
    ruler.addEventListener('pointerdown', (ev) => {
      if (isRendering) return;
      if (preview.active) return;
      rulerDrag = true;
      state.isScrubbing = true;
      setCursorFromX(ev.clientX, ruler);
      scheduleScrubTo(state.timelineCursor);
      try { document.addEventListener('pointermove', onMove, { passive: false }); } catch (_) {}
      try { document.addEventListener('pointerup', onUp); } catch (_) {}
      try { document.addEventListener('pointercancel', onUp); } catch (_) {}
    });
  }

  // Drag on empty lanes to scrub playhead
  (function wireLaneScrub() {
    if (!tracksHost) return;
    let laneScrub = false;
    let laneEl = null;

    const onMove = (ev) => {
      if (!laneScrub || !laneEl) return;
      setCursorFromX(ev.clientX, laneEl);
      scheduleScrubTo(state.timelineCursor);
      try { ev.preventDefault(); } catch (_) {}
    };

    const onUp = () => {
      laneScrub = false;
      laneEl = null;
      state.isScrubbing = false;
      pauseAllPlayers();
      try { document.removeEventListener('pointermove', onMove); } catch (_) {}
      try { document.removeEventListener('pointerup', onUp); } catch (_) {}
      try { document.removeEventListener('pointercancel', onUp); } catch (_) {}
    };

    tracksHost.addEventListener('pointerdown', (ev) => {
      if (isRendering) return;
      if (preview.active) return;
      if (!ev || ev.button !== 0) return;
      const t = ev.target;
      if (t && t.closest && t.closest('.clip')) return;
      const scroll = t && t.closest ? t.closest('.laneScroll') : null;
      if (!scroll) return;
      laneScrub = true;
      laneEl = scroll;
      state.isScrubbing = true;
      setCursorFromX(ev.clientX, scroll);
      scheduleScrubTo(state.timelineCursor);
      try { document.addEventListener('pointermove', onMove, { passive: false }); } catch (_) {}
      try { document.addEventListener('pointerup', onUp); } catch (_) {}
      try { document.addEventListener('pointercancel', onUp); } catch (_) {}
    });
  })();

  // Drag clips: horizontal move + move across tracks by dropping on another lane
  document.addEventListener('pointermove', (ev) => {
    if (!state.dragging) return;
    if (isRendering) return;
    if (preview.active) return;
    const dx = (Number(ev.clientX) || 0) - (Number(state.dragging.startClientX) || 0);
    const dt = dx / Math.max(1, state.pxPerSec);
    let t = (Number(state.dragging.baseTStart) || 0) + dt;
    t = clamp(t, 0, 36_000);
    t = applySnap(t);

    // Snap to nearest clip edges (magnet) in same kind
    try {
      const ref0 = getClipRef(state.dragging.trackId, state.dragging.id);
      const kind = ref0 && ref0.track ? String(ref0.track.kind) : 'video';
      const dur = ref0 && ref0.clip ? clipDur(ref0.clip) : 0;
      t = snapTimeToEdges(t, { kind: kind === 'audio' ? 'audio' : 'video', dur, ignoreId: state.dragging.id });
    } catch (_) {}

    const ref = getClipRef(state.dragging.trackId, state.dragging.id);
    if (ref && ref.clip) ref.clip.tStart = t;

    // Determine target track under pointer
    let targetTrackId = '';
    try {
      const under = document.elementFromPoint(Number(ev.clientX) || 0, Number(ev.clientY) || 0);
      const lane = under && under.closest ? under.closest('.laneInner') : null;
      const tid = lane && lane.getAttribute ? lane.getAttribute('data-trackid') : '';
      if (tid) targetTrackId = tid;
    } catch (_) {}
    state.dragging.targetTrackId = targetTrackId;

    // Live update the dragged element
    try {
      const el = tracksHost ? tracksHost.querySelector(`.clip[data-trackid="${String(state.dragging.trackId)}"][data-id="${String(state.dragging.id)}"]`) : null;
      if (el) {
        el.style.left = `${t * state.pxPerSec}px`;
        const time = el.querySelector('.time');
        if (time && ref && ref.clip) time.textContent = `@${fmt(t)}s • ${fmt(ref.clip.start)}–${fmt(ref.clip.end)}`;
      }
    } catch (_) {}

    try { syncRulerToScroll(getScrollLeft()); } catch (_) {}
    updateLanePlayheads();
    try { ev.preventDefault(); } catch (_) {}
  }, { passive: false });

  function endDrag() {
    if (!state.dragging) return;
    const fromTid = String(state.dragging.trackId || '');
    const toTid = String(state.dragging.targetTrackId || '');
    const cid = String(state.dragging.id || '');
    state.dragging = null;

    // Resolve final placement (including auto-create track on overlap)
    const from = getClipRef(fromTid, cid);
    const fromTrack = from ? from.track : null;
    const moved = from ? from.clip : null;
    if (from && moved) {
      // If dropped over another lane with same kind, move there first.
      let desiredTrack = null;
      if (toTid && toTid !== fromTid) {
        const toT = getTrack(toTid);
        if (toT && String(toT.kind) === String(fromTrack.kind)) desiredTrack = toT;
      }

      if (desiredTrack) {
        from.track.clips.splice(from.index, 1);
        desiredTrack.clips.push(moved);
      }

      // Auto-create/move to a non-overlapping track of same kind.
      const kind = String((desiredTrack || fromTrack).kind) === 'audio' ? 'audio' : 'video';
      const currentTrackId = String((desiredTrack || fromTrack).id);
      const curRef = getClipRef(currentTrackId, cid);
      const clipObj = curRef ? curRef.clip : moved;
      let curTrack = curRef ? curRef.track : (desiredTrack || fromTrack);
      if (clipObj && curTrack && overlapsInTrack(curTrack, clipObj, clipObj.id)) {
        const target = findTrackForClip(kind, clipObj, currentTrackId);
        if (target && String(target.id) !== String(curTrack.id)) {
          // remove from current and push to target
          const rr = getClipRef(curTrack.id, clipObj.id);
          if (rr) rr.track.clips.splice(rr.index, 1);
          target.clips.push(clipObj);
          curTrack = target;
        }
      }

      state.selectedClip = { trackId: String(curTrack.id), id: String(clipObj.id) };
    }

    renderTracks();
  }

  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);

  if (zoomEl) {
    zoomEl.addEventListener('input', () => {
      const px = clamp(Number(zoomEl.value), 40, 220);
      const sl = getScrollLeft();
      state.pxPerSec = px;
      renderTracks();
      try { syncRulerToScroll(sl); } catch (_) {}
    });
  }

  if (snapEl) {
    snapEl.addEventListener('change', () => {
      const v = Number(snapEl.value);
      state.snapSec = (Number.isFinite(v) && v >= 0) ? v : 0;
      // snap cursor too
      state.timelineCursor = applySnap(state.timelineCursor);
      try { syncRulerToScroll(getScrollLeft()); } catch (_) {}
      updateLanePlayheads();
    });
  }

  if (scrubAudioEl) {
    state.scrubAudio = !!scrubAudioEl.checked;
    scrubAudioEl.addEventListener('change', () => {
      state.scrubAudio = !!scrubAudioEl.checked;
      if (!state.scrubAudio && state.isScrubbing) pauseAllPlayers();
    });
  }

  if (btnSplitClip) {
    btnSplitClip.addEventListener('click', () => {
      splitAtCursorAction();
    });
  }

  // Hotkey: S to split at cursor (Camtasia-like)
  document.addEventListener('keydown', (ev) => {
    if (isRendering) return;
    if (preview.active) return;
    if (!ev) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = String(ev.key || '');
    if (k !== 's' && k !== 'S') return;
    const ae = document.activeElement;
    const tag = String(ae && ae.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    ev.preventDefault();
    splitAtCursorAction();
  });

  // Hotkeys: Space = play/stop preview, Delete = delete selected clip
  document.addEventListener('keydown', async (ev) => {
    if (!ev) return;
    if (isRendering) return;
    const ae = document.activeElement;
    const tag = String(ae && ae.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    const key = String(ev.key || '');

    if (key === ' ' || key === 'Spacebar') {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      ev.preventDefault();
      try {
        if (preview.active) await stopPreview();
        else await startPreview();
      } catch (e) {
        console.error(e);
        try { await stopPreview(); } catch (_) {}
      }
      return;
    }

    if (key === 'Delete' || key === 'Backspace') {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (!state.selectedClip) return;
      if (preview.active) return;
      ev.preventDefault();
      removeClip(state.selectedClip.trackId, state.selectedClip.id);
    }
  });

  if (btnPreview) {
    btnPreview.addEventListener('click', async () => {
      try {
        await startPreview();
      } catch (e) {
        console.error(e);
        await stopPreview();
        alert('Preview lỗi.');
      }
    });
  }

  if (btnStop) {
    btnStop.addEventListener('click', async () => {
      await stopPreview();
    });
  }

  if (bar) {
    bar.addEventListener('pointerdown', onDown);
    bar.addEventListener('pointermove', onMove);
    bar.addEventListener('pointerup', onUp);
    bar.addEventListener('pointercancel', onUp);
    bar.addEventListener('pointerleave', onUp);
  }

  if (fileVideo) {
    fileVideo.addEventListener('change', () => {
      const f = fileVideo.files && fileVideo.files[0];
      if (!f) return;
      if (objectUrlVideo) {
        try { URL.revokeObjectURL(objectUrlVideo); } catch (_) {}
      }
      objectUrlVideo = URL.createObjectURL(f);
      setVideoSource(objectUrlVideo);
      renderTracks();
    });
  }

  if (fileAudio) {
    fileAudio.addEventListener('change', () => {
      const f = fileAudio.files && fileAudio.files[0];
      if (!f) return;
      if (objectUrlAudio) {
        try { URL.revokeObjectURL(objectUrlAudio); } catch (_) {}
      }
      objectUrlAudio = URL.createObjectURL(f);
      setAudioSource(objectUrlAudio);
      renderTracks();
    });
  }

  if (btnAddVideoClip) {
    btnAddVideoClip.addEventListener('click', () => {
      if (!state.srcVideo) {
        alert('Chưa chọn video.');
        return;
      }
      // Ensure we trim within the video source
      setVideoSource(state.srcVideo);
      if (!duration || duration <= 0) {
        alert('Video chưa sẵn sàng.');
        return;
      }
      ensureBaseTracks();
      const c = { id: clipId(), start: clamp(selStart, 0, duration), end: clamp(selEnd, 0, duration), tStart: suggestInsertTime('video'), source: 'video' };
      if (c.end <= c.start + 0.05) {
        alert('Đoạn quá ngắn.');
        return;
      }
      const vTrack = findTrackForClip('video', c);
      vTrack.clips.push(c);
      // Auto create a matching audio clip from video audio (if present)
      if (state.videoHasAudio) {
        const ac = { id: clipId(), start: c.start, end: c.end, tStart: c.tStart, source: 'video' };
        const aTrack = findTrackForClip('audio', ac);
        aTrack.clips.push(ac);
      }
      setSelectedClip(vTrack.id, c.id);
      renderTracks();
    });
  }

  if (btnAddAudioClip) {
    btnAddAudioClip.addEventListener('click', () => {
      if (!state.srcAudio) {
        alert('Chưa chọn nhạc (mp3).');
        return;
      }
      setAudioSource(state.srcAudio);
      if (!duration || duration <= 0) {
        alert('Nhạc chưa sẵn sàng.');
        return;
      }
      ensureBaseTracks();
      const c = { id: clipId(), start: clamp(selStart, 0, duration), end: clamp(selEnd, 0, duration), tStart: suggestInsertTime('audio'), source: 'audio' };
      if (c.end <= c.start + 0.05) {
        alert('Đoạn quá ngắn.');
        return;
      }
      const aTrack = findTrackForClip('audio', c);
      aTrack.clips.push(c);
      setSelectedClip(aTrack.id, c.id);
      renderTracks();
    });
  }

  if (btnDelClip) {
    btnDelClip.addEventListener('click', () => {
      if (!state.selectedClip) return;
      removeClip(state.selectedClip.trackId, state.selectedClip.id);
    });
  }

  if (btnRender) {
    btnRender.addEventListener('click', async () => {
      try {
        await stopPreview();
        btnRender.disabled = true;
        setStatus('');
        await renderWebm();
      } catch (e) {
        console.error(e);
        setStatus('❌ Render thất bại.');
      } finally {
        btnRender.disabled = false;
      }
    });
  }

  if (btnInsert) {
    btnInsert.addEventListener('click', () => {
      try { stopPreview(); } catch (_) {}
      postResult();
    });
  }

  if (btnClose) {
    btnClose.addEventListener('click', () => {
      try { stopPreview(); } catch (_) {}
      try { window.close(); } catch (_) {}
    });
  }

  // Init with src from opener if provided
  if (initialSrc) {
    const k = guessKindFromSrc(initialSrc, '');
    if (k === 'audio') {
      setAudioSource(initialSrc);
    } else {
      setVideoSource(initialSrc);
    }
  }

  renderTracks();

  // Initial UI update loop
  (function rafLoop() {
    try { syncTimelineUi(); } catch (_) {}
    requestAnimationFrame(rafLoop);
  })();

  window.addEventListener('beforeunload', () => {
    cleanupObjectUrl();
  });
})();
