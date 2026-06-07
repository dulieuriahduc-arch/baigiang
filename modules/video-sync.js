/* VideoSync
 * - Sync HTML5 media playback (<video> + <audio>) from teacher -> students via Socket.IO
 * - Students load video locally (HTTP range via express.static), only receive control signals
 */

(function () {
  const Api = {};

  const ROLE = { TEACHER: 'teacher', STUDENT: 'student' };

  let role = '';
  let getSlideIndex = null;
  let socket = null;

  let teacherTickTimer = 0;
  let lastTickAt = 0;
  let lastSent = { action: '', at: 0, t: NaN, rate: NaN, src: '' };

  const pendingBySrc = new Map();
  let applyingRemote = false;

  function now() { return Date.now(); }

  function normalizeSrc(s) {
    const raw = String(s || '').trim();
    if (!raw) return '';
    try {
      // Prefer absolute URL to match currentSrc
      return new URL(raw, window.location.href).toString();
    } catch {
      return raw;
    }
  }

  function getTeacherMedia() {
    try {
      const vp = document.getElementById('teacherSlideViewport');
      const root = vp || document;
      return Array.from(root.querySelectorAll('video,audio'));
    } catch {
      return [];
    }
  }

  function getStudentMedia() {
    try {
      const root = document.querySelector('.slide.active') || document;
      return Array.from(root.querySelectorAll('video,audio'));
    } catch {
      return [];
    }
  }

  function pickSyncMediaTeacher() {
    const els = getTeacherMedia();
    if (!els.length) return null;
    // Prefer currently playing media
    const playing = els.find(v => !v.paused && !v.ended);
    return playing || els[0];
  }

  function describeMedia(v) {
    try {
      const src = normalizeSrc(v.currentSrc || v.src || '');
      return {
        src,
        currentTime: Number(v.currentTime || 0),
        paused: !!v.paused,
        playbackRate: Number(v.playbackRate || 1)
      };
    } catch {
      return { src: '', currentTime: 0, paused: true, playbackRate: 1 };
    }
  }

  function emitSync(action, mediaEl, extra) {
    if (!socket || !socket.connected) return;
    if (!mediaEl) return;
    const d = describeMedia(mediaEl);
    if (!d.src) return;

    const slideIndex = (typeof getSlideIndex === 'function') ? Number(getSlideIndex()) : NaN;

    const payload = {
      action: String(action || 'state'),
      slideIndex: Number.isFinite(slideIndex) ? slideIndex : null,
      src: d.src,
      currentTime: d.currentTime,
      paused: d.paused,
      playbackRate: d.playbackRate,
      sentAt: now(),
      mediaTag: String(mediaEl.tagName || '').toLowerCase(),
      ...(extra && typeof extra === 'object' ? extra : {})
    };

    try { socket.emit('media:video:sync', payload); } catch (_) {}
  }

  let activeTeacherEl = null;

  function startTeacherTick(mediaEl) {
    stopTeacherTick();
    if (!mediaEl) return;
    activeTeacherEl = mediaEl;

    teacherTickTimer = window.setInterval(() => {
      try {
        if (!socket || !socket.connected) return;
        if (!activeTeacherEl || activeTeacherEl.paused || activeTeacherEl.ended) return;
        const t = now();
        if (t - lastTickAt < 1800) return;
        lastTickAt = t;
        emitSync('tick', activeTeacherEl);
      } catch (_) {}
    }, 2000);
  }

  function stopTeacherTick() {
    if (teacherTickTimer) {
      clearInterval(teacherTickTimer);
      teacherTickTimer = 0;
    }
    activeTeacherEl = null;
  }

  function shouldDedupe(action, v) {
    try {
      const d = describeMedia(v);
      const t = now();
      if (!d.src) return true;
      if (lastSent.src !== d.src) return false;

      if (action === lastSent.action && t - lastSent.at < 250) return true;

      if (Number.isFinite(lastSent.t) && Math.abs(d.currentTime - lastSent.t) < 0.05 &&
          Number.isFinite(lastSent.rate) && Math.abs(d.playbackRate - lastSent.rate) < 0.001 &&
          t - lastSent.at < 250) {
        return true;
      }

      return false;
    } catch {
      return false;
    }
  }

  function rememberSent(action, v) {
    try {
      const d = describeMedia(v);
      lastSent = { action, at: now(), t: d.currentTime, rate: d.playbackRate, src: d.src };
    } catch {
      lastSent = { action: String(action || ''), at: now(), t: NaN, rate: NaN, src: '' };
    }
  }

  function bindTeacherMedia(mediaEl) {
    if (!mediaEl) return;
    if (typeof mediaEl.__videoSyncUnbind === 'function') return;

    const onPlay = () => {
      if (applyingRemote) return;
      if (shouldDedupe('play', mediaEl)) return;
      rememberSent('play', mediaEl);
      emitSync('play', mediaEl);
      startTeacherTick(mediaEl);
    };

    const onPause = () => {
      if (applyingRemote) return;
      if (shouldDedupe('pause', mediaEl)) return;
      rememberSent('pause', mediaEl);
      emitSync('pause', mediaEl);
      if (activeTeacherEl === mediaEl) stopTeacherTick();
    };

    const onSeeked = () => {
      if (applyingRemote) return;
      if (shouldDedupe('seek', mediaEl)) return;
      rememberSent('seek', mediaEl);
      emitSync('seek', mediaEl);
    };

    const onRate = () => {
      if (applyingRemote) return;
      if (shouldDedupe('rate', mediaEl)) return;
      rememberSent('rate', mediaEl);
      emitSync('rate', mediaEl);
    };

    const onLoaded = () => {
      if (applyingRemote) return;
      // Send a state snapshot once metadata is ready
      if (shouldDedupe('state', mediaEl)) return;
      rememberSent('state', mediaEl);
      emitSync('state', mediaEl);
    };

    mediaEl.addEventListener('play', onPlay);
    mediaEl.addEventListener('pause', onPause);
    mediaEl.addEventListener('seeked', onSeeked);
    mediaEl.addEventListener('ratechange', onRate);
    mediaEl.addEventListener('loadedmetadata', onLoaded);

    // Store unbind
    mediaEl.__videoSyncUnbind = () => {
      try { mediaEl.removeEventListener('play', onPlay); } catch (_) {}
      try { mediaEl.removeEventListener('pause', onPause); } catch (_) {}
      try { mediaEl.removeEventListener('seeked', onSeeked); } catch (_) {}
      try { mediaEl.removeEventListener('ratechange', onRate); } catch (_) {}
      try { mediaEl.removeEventListener('loadedmetadata', onLoaded); } catch (_) {}
    };
  }

  function unbindAllTeacherMedia() {
    for (const v of getTeacherMedia()) {
      try {
        if (typeof v.__videoSyncUnbind === 'function') v.__videoSyncUnbind();
        delete v.__videoSyncUnbind;
      } catch (_) {}
    }
  }

  function matchesSrc(videoEl, src) {
    try {
      const s = normalizeSrc(videoEl.currentSrc || videoEl.src || '');
      return !!(s && src && s === src);
    } catch {
      return false;
    }
  }

  function applyToMediaEl(mediaEl, data) {
    if (!mediaEl || !data) return;

    const ready = (mediaEl.readyState || 0) >= 1;
    if (!ready) {
      // Queue until metadata is available
      pendingBySrc.set(String(data.src || ''), data);
      return;
    }

    applyingRemote = true;
    const finish = () => { applyingRemote = false; };

    try {
      const rate = Number(data.playbackRate);
      if (Number.isFinite(rate) && rate > 0) {
        try { mediaEl.playbackRate = rate; } catch (_) {}
      }

      const t = Number(data.currentTime);
      if (Number.isFinite(t) && t >= 0) {
        const drift = Math.abs((Number(mediaEl.currentTime) || 0) - t);
        const threshold = (data.action === 'tick') ? 0.9 : 0.35;
        if (drift > threshold) {
          try { mediaEl.currentTime = t; } catch (_) {}
        }
      }

      if (data.action === 'pause') {
        try { if (!mediaEl.paused) mediaEl.pause(); } catch (_) {}
      } else if (data.action === 'play') {
        try {
          const p = mediaEl.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) {}
      }
    } finally {
      // Release shortly to avoid echo effects
      window.setTimeout(finish, 50);
    }
  }

  function handleStudentSync(data) {
    try {
      if (!data || typeof data !== 'object') return;
      const slideIndex = (data.slideIndex == null) ? null : Number(data.slideIndex);
      if (slideIndex != null && Number.isFinite(slideIndex)) {
        const cur = (typeof getSlideIndex === 'function') ? Number(getSlideIndex()) : NaN;
        if (Number.isFinite(cur) && cur !== slideIndex) return;
      }

      const src = normalizeSrc(data.src || '');
      if (!src) return;

      const els = getStudentMedia();
      if (!els.length) return;

      // Ensure loading is local and starts ASAP
      for (const v of els) {
        try {
          v.preload = v.preload || 'auto';
          if (v.preload !== 'auto') v.preload = 'auto';
          if (matchesSrc(v, src) && (v.readyState || 0) < 2) {
            try { v.load(); } catch (_) {}
          }
        } catch (_) {}
      }

      const matched = els.filter(v => matchesSrc(v, src));
      if (!matched.length) return;

      for (const v of matched) applyToMediaEl(v, { ...data, src });
    } catch (_) {}
  }

  function bindStudentMedia(mediaEl) {
    if (!mediaEl) return;
    if (typeof mediaEl.__videoSyncUnbind === 'function') return;
    const onLoaded = () => {
      try {
        const src = normalizeSrc(mediaEl.currentSrc || mediaEl.src || '');
        if (!src) return;
        const pending = pendingBySrc.get(src);
        if (pending) {
          pendingBySrc.delete(src);
          applyToMediaEl(mediaEl, pending);
        }
      } catch (_) {}
    };

    mediaEl.addEventListener('loadedmetadata', onLoaded);
    mediaEl.__videoSyncUnbind = () => {
      try { mediaEl.removeEventListener('loadedmetadata', onLoaded); } catch (_) {}
    };
  }

  function bindAllStudentMedia() {
    for (const v of getStudentMedia()) {
      try {
        if (typeof v.__videoSyncUnbind === 'function') continue;
        bindStudentMedia(v);
      } catch (_) {}
    }
  }

  function setupTeacherObserver() {
    try {
      const detail = document.getElementById('slideDetail');
      const vp = document.getElementById('teacherSlideViewport');
      if ((!detail && !vp) || !('MutationObserver' in window)) return;

      const obs = new MutationObserver(() => {
        try {
          unbindAllTeacherMedia();
          stopTeacherTick();
          const els = getTeacherMedia();
          for (const el of els) bindTeacherMedia(el);
          const active = pickSyncMediaTeacher();
          if (active && !active.paused && !active.ended) startTeacherTick(active);
        } catch (_) {}
      });

      if (detail) obs.observe(detail, { childList: true, subtree: true });
      if (vp && vp !== detail) obs.observe(vp, { childList: true, subtree: true });

      // Initial bind
      try {
        const els = getTeacherMedia();
        for (const el of els) bindTeacherMedia(el);
        const active = pickSyncMediaTeacher();
        if (active) bindTeacherMedia(active);
      } catch (_) {}
    } catch (_) {}
  }

  function setupStudentObserver() {
    try {
      if (!('MutationObserver' in window)) return;
      const obs = new MutationObserver(() => {
        try { bindAllStudentMedia(); } catch (_) {}
      });
      obs.observe(document.body || document.documentElement, { childList: true, subtree: true });
      bindAllStudentMedia();
    } catch (_) {}
  }

  function initSocket() {
    socket = window.socket;
    if (!socket || !socket.on) return false;

    if (role === ROLE.STUDENT) {
      try {
        socket.off('media:video:sync', handleStudentSync);
      } catch (_) {}
      socket.on('media:video:sync', handleStudentSync);
    }

    return true;
  }

  Api.init = function (opts) {
    role = String(opts?.role || '').toLowerCase().trim();
    getSlideIndex = (typeof opts?.getSlideIndex === 'function') ? opts.getSlideIndex : null;

    const ready = initSocket();
    if (!ready) {
      // Wait for socket init
      let tries = 0;
      const t = setInterval(() => {
        tries++;
        if (initSocket() || tries > 30) clearInterval(t);
      }, 200);
    }

    if (role === ROLE.TEACHER) {
      setupTeacherObserver();
    } else if (role === ROLE.STUDENT) {
      setupStudentObserver();
    }
  };

  window.VideoSync = Api;
})();
