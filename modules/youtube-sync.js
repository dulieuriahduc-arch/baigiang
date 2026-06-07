/* YouTubeSync
 * - Sync YouTube iframe playback (IFrame API) from teacher -> students via Socket.IO
 * - Works with <iframe src="https://www.youtube.com/embed/..."> style embeds
 */

(function () {
  const Api = {};

  const ROLE = { TEACHER: 'teacher', STUDENT: 'student' };

  let role = '';
  let getSlideIndex = null;
  let socket = null;

  let ytReadyPromise = null;

  const playersByIframe = new Map(); // iframeEl -> { player, ready, videoId, ytKey }
  const pendingByKey = new Map(); // ytKey -> last payload

  let applyingRemote = false;

  let teacherTickTimer = 0;
  let lastTickAt = 0;
  const lastSentByKey = new Map(); // ytKey -> { action, at, t, rate }
  let activeTeacher = null; // { iframe, player, ytKey }

  let teacherSeekPollTimer = 0;
  const lastTimeByKey = new Map(); // ytKey -> { t, at }

  function now() { return Date.now(); }

  function safeLower(s) { return String(s || '').toLowerCase(); }

  function isYouTubeEmbedUrl(url) {
    const s = safeLower(url);
    return s.includes('youtube.com/embed/') || s.includes('youtube-nocookie.com/embed/');
  }

  function normalizeEmbedSrc(url) {
    const raw = String(url || '').trim();
    if (!raw) return '';
    try {
      const u = new URL(raw, window.location.href);
      // strip volatile params
      const p = u.searchParams;
      p.delete('enablejsapi');
      p.delete('origin');
      // keep playsinline/start/end/etc.
      // Normalize ordering by reconstructing URL from params
      const base = `${u.origin}${u.pathname}`;
      const params = [];
      for (const [k, v] of Array.from(p.entries())) {
        params.push([k, v]);
      }
      params.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
      const qs = params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
      return qs ? `${base}?${qs}` : base;
    } catch {
      return raw;
    }
  }

  function parseYouTubeVideoId(url) {
    const raw = String(url || '').trim();
    if (!raw) return '';
    try {
      const u = new URL(raw, window.location.href);
      const host = safeLower(u.hostname);
      if (!host.includes('youtube.com') && !host.includes('youtube-nocookie.com')) return '';
      const parts = u.pathname.split('/').filter(Boolean);
      const embedIdx = parts.indexOf('embed');
      if (embedIdx >= 0 && parts[embedIdx + 1]) return parts[embedIdx + 1];
      return '';
    } catch {
      // fallback
      const m = raw.match(/\/embed\/([^?&#/]+)/i);
      return m ? String(m[1] || '') : '';
    }
  }

  function ensureEnableJsApi(iframeEl) {
    try {
      if (!iframeEl) return;
      const srcRaw = String(iframeEl.getAttribute('src') || '').trim();
      if (!srcRaw || !isYouTubeEmbedUrl(srcRaw)) return;

      const u = new URL(srcRaw, window.location.href);
      const p = u.searchParams;
      if (p.get('enablejsapi') !== '1') p.set('enablejsapi', '1');
      // origin helps the API validate postMessage origin
      if (!p.get('origin')) {
        try { p.set('origin', window.location.origin); } catch (_) {}
      }
      // keep playback inline where possible
      if (!p.get('playsinline')) p.set('playsinline', '1');

      const next = u.toString();
      if (next !== srcRaw) iframeEl.setAttribute('src', next);
    } catch (_) {}
  }

  function ensureYouTubeApi() {
    if (window.YT && window.YT.Player) return Promise.resolve(true);
    if (ytReadyPromise) return ytReadyPromise;

    ytReadyPromise = new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve(!!(window.YT && window.YT.Player));
      };

      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        try { if (typeof prev === 'function') prev(); } catch (_) {}
        finish();
      };

      // If script already loaded and callback already fired, poll briefly
      const poll = window.setInterval(() => {
        if (window.YT && window.YT.Player) {
          clearInterval(poll);
          finish();
        }
      }, 100);
      window.setTimeout(() => {
        try { clearInterval(poll); } catch (_) {}
        finish();
      }, 4000);

      try {
        const existing = Array.from(document.getElementsByTagName('script') || []).some(s => String(s?.src || '').includes('youtube.com/iframe_api'));
        if (!existing) {
          const tag = document.createElement('script');
          tag.src = 'https://www.youtube.com/iframe_api';
          document.head.appendChild(tag);
        }
      } catch (_) {
        // ignore
      }
    });

    return ytReadyPromise;
  }

  function getTeacherIframes() {
    try {
      const vp = document.getElementById('teacherSlideViewport');
      const root = vp || document;
      return Array.from(root.querySelectorAll('iframe')).filter(f => isYouTubeEmbedUrl(f.getAttribute('src') || ''));
    } catch {
      return [];
    }
  }

  function getStudentIframes() {
    try {
      const root = document.querySelector('.slide.active') || document;
      return Array.from(root.querySelectorAll('iframe')).filter(f => isYouTubeEmbedUrl(f.getAttribute('src') || ''));
    } catch {
      return [];
    }
  }

  function computeKeysForIframes(iframes) {
    const used = new Set();
    const out = [];
    for (let i = 0; i < iframes.length; i++) {
      const iframe = iframes[i];
      const src = String(iframe.getAttribute('src') || '');
      const vid = parseYouTubeVideoId(src);
      if (!vid) continue;
      let key = `${vid}#${i}`;
      // extremely defensive: ensure uniqueness
      while (used.has(key)) key = `${vid}#${i}-${Math.random().toString(16).slice(2, 6)}`;
      used.add(key);
      try { iframe.dataset.ytSyncKey = key; } catch (_) {}
      try { iframe.dataset.ytVideoId = vid; } catch (_) {}
      out.push({ iframe, ytKey: key, videoId: vid });
    }
    return out;
  }

  function shouldDedupe(ytKey, action, t, rate) {
    try {
      const prev = lastSentByKey.get(ytKey);
      const ts = now();
      if (!prev) return false;
      if (prev.action === action && ts - prev.at < 250) return true;
      if (Number.isFinite(prev.t) && Number.isFinite(t) && Math.abs(prev.t - t) < 0.12 &&
          Number.isFinite(prev.rate) && Number.isFinite(rate) && Math.abs(prev.rate - rate) < 0.001 &&
          ts - prev.at < 250) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  function rememberSent(ytKey, action, t, rate) {
    lastSentByKey.set(ytKey, { action: String(action || ''), at: now(), t: Number(t), rate: Number(rate) });
  }

  function emitSync(action, meta, extra) {
    try {
      if (!socket || !socket.connected) return;
      if (!meta || !meta.player || !meta.ytKey) return;

      const embedSrcRaw = String(meta.iframe?.getAttribute?.('src') || '').trim();
      const embedSrc = normalizeEmbedSrc(embedSrcRaw);

      const slideIndex = (typeof getSlideIndex === 'function') ? Number(getSlideIndex()) : NaN;
      const t = Number(meta.player.getCurrentTime ? meta.player.getCurrentTime() : 0);
      const rate = Number(meta.player.getPlaybackRate ? meta.player.getPlaybackRate() : 1);
      const state = Number(meta.player.getPlayerState ? meta.player.getPlayerState() : -1);
      const paused = state !== 1; // 1 = PLAYING

      if (shouldDedupe(meta.ytKey, action, t, rate)) return;
      rememberSent(meta.ytKey, action, t, rate);

      const payload = {
        action: String(action || 'state'),
        slideIndex: Number.isFinite(slideIndex) ? slideIndex : null,
        ytKey: String(meta.ytKey || ''),
        videoId: String(meta.videoId || ''),
        embedSrc,
        currentTime: Number.isFinite(t) && t >= 0 ? t : 0,
        paused: !!paused,
        playbackRate: Number.isFinite(rate) && rate > 0 ? rate : 1,
        sentAt: now(),
        ...(extra && typeof extra === 'object' ? extra : {})
      };

      socket.emit('media:youtube:sync', payload);
    } catch (_) {}
  }

  function startTeacherTick(meta) {
    stopTeacherTick();
    if (!meta || !meta.player || !meta.ytKey) return;
    activeTeacher = meta;

    teacherTickTimer = window.setInterval(() => {
      try {
        if (!socket || !socket.connected) return;
        if (!activeTeacher || !activeTeacher.player) return;
        const state = Number(activeTeacher.player.getPlayerState ? activeTeacher.player.getPlayerState() : -1);
        if (state !== 1) return; // not playing

        const t = now();
        if (t - lastTickAt < 1800) return;
        lastTickAt = t;
        emitSync('tick', activeTeacher);
      } catch (_) {}
    }, 2000);
  }

  function stopTeacherTick() {
    if (teacherTickTimer) {
      clearInterval(teacherTickTimer);
      teacherTickTimer = 0;
    }
    activeTeacher = null;
  }

  function startTeacherSeekPoll() {
    stopTeacherSeekPoll();
    teacherSeekPollTimer = window.setInterval(() => {
      try {
        if (role !== ROLE.TEACHER) return;
        if (applyingRemote) return;
        if (!socket || !socket.connected) return;

        for (const meta of playersByIframe.values()) {
          if (!meta || !meta.player || !meta.ready || !meta.ytKey) continue;
          const ytKey = String(meta.ytKey);

          const t = Number(meta.player.getCurrentTime ? meta.player.getCurrentTime() : 0);
          const rate = Number(meta.player.getPlaybackRate ? meta.player.getPlaybackRate() : 1);
          const st = Number(meta.player.getPlayerState ? meta.player.getPlayerState() : -1);

          if (!Number.isFinite(t)) continue;

          const prev = lastTimeByKey.get(ytKey);
          const ts = now();
          lastTimeByKey.set(ytKey, { t, at: ts });
          if (!prev) continue;

          // Heuristic: large jump in time within short interval -> likely seek/drag
          const dt = Math.abs(t - Number(prev.t || 0));
          const elapsed = ts - Number(prev.at || ts);

          // When playing, time moves forward; don't treat as seek unless jump is huge.
          // When paused/buffering, any noticeable jump is likely manual seek.
          const isPlaying = st === 1;
          const threshold = isPlaying ? 2.0 : 0.6;

          if (elapsed < 1200 && dt > threshold) {
            emitSync('seek', meta, {
              // provide state hint
              paused: st !== 1,
              playbackRate: Number.isFinite(rate) && rate > 0 ? rate : 1
            });
          }
        }
      } catch (_) {}
    }, 350);
  }

  function stopTeacherSeekPoll() {
    if (teacherSeekPollTimer) {
      clearInterval(teacherSeekPollTimer);
      teacherSeekPollTimer = 0;
    }
  }

  function bindTeacherPlayer(meta) {
    if (!meta || !meta.player) return;
    if (meta.__bound) return;
    meta.__bound = true;

    // no direct add/remove listener API; we attach via YT.Player events at creation time
    // Here, we only ensure we can send an initial state snapshot.
    try { emitSync('state', meta); } catch (_) {}
  }

  function createPlayerForIframe(item, events) {
    try {
      if (!item || !item.iframe || !item.ytKey) return null;
      if (playersByIframe.has(item.iframe)) return playersByIframe.get(item.iframe);

      const meta = {
        iframe: item.iframe,
        ytKey: item.ytKey,
        videoId: item.videoId,
        player: null,
        ready: false,
        __bound: false
      };

      meta.player = new window.YT.Player(item.iframe, {
        events: {
          onReady: (ev) => {
            meta.ready = true;
            try { bindTeacherPlayer(meta); } catch (_) {}
            try {
              const pending = pendingByKey.get(meta.ytKey);
              if (pending) {
                pendingByKey.delete(meta.ytKey);
                applyToPlayer(meta, pending);
              }
            } catch (_) {}
          },
          onStateChange: (ev) => {
            try {
              if (role !== ROLE.TEACHER) return;
              if (applyingRemote) return;
              const st = Number(ev?.data);
              if (st === 1) {
                emitSync('play', meta);
                startTeacherTick(meta);
              } else if (st === 2) {
                emitSync('pause', meta);
                if (activeTeacher && activeTeacher.ytKey === meta.ytKey) stopTeacherTick();
              } else if (st === 0) {
                emitSync('pause', meta, { ended: true });
                if (activeTeacher && activeTeacher.ytKey === meta.ytKey) stopTeacherTick();
              }
            } catch (_) {}
          },
          onPlaybackRateChange: (ev) => {
            try {
              if (role !== ROLE.TEACHER) return;
              if (applyingRemote) return;
              emitSync('rate', meta);
            } catch (_) {}
          },
          ...(events && typeof events === 'object' ? events : {})
        }
      });

      playersByIframe.set(item.iframe, meta);
      return meta;
    } catch (_) {
      return null;
    }
  }

  function refreshPlayers() {
    const iframes = (role === ROLE.TEACHER) ? getTeacherIframes() : getStudentIframes();
    for (const f of iframes) ensureEnableJsApi(f);

    const items = computeKeysForIframes(iframes);

    // Remove metas whose iframe is gone
    for (const [iframeEl, meta] of Array.from(playersByIframe.entries())) {
      if (!document.documentElement.contains(iframeEl)) {
        try { meta.player && meta.player.destroy && meta.player.destroy(); } catch (_) {}
        playersByIframe.delete(iframeEl);
      }
    }

    if (!items.length) return;

    ensureYouTubeApi().then((ok) => {
      if (!ok) return;
      for (const it of items) {
        try {
          createPlayerForIframe(it);
        } catch (_) {}
      }
    });
  }

  function applyToPlayer(meta, data) {
    if (!meta || !meta.player || !data) return;

    if (!meta.ready) {
      pendingByKey.set(String(meta.ytKey || data.ytKey || ''), data);
      return;
    }

    applyingRemote = true;
    const finish = () => { applyingRemote = false; };

    try {
      const rate = Number(data.playbackRate);
      if (Number.isFinite(rate) && rate > 0) {
        try { meta.player.setPlaybackRate(rate); } catch (_) {}
      }

      const t = Number(data.currentTime);
      if (Number.isFinite(t) && t >= 0) {
        const cur = Number(meta.player.getCurrentTime ? meta.player.getCurrentTime() : 0);
        const drift = Math.abs(cur - t);
        const threshold = (data.action === 'tick') ? 1.2 : (data.action === 'seek' ? 0.05 : 0.55);
        if (drift > threshold) {
          try { meta.player.seekTo(t, true); } catch (_) {}
        }
      }

      if (data.action === 'pause') {
        try { meta.player.pauseVideo(); } catch (_) {}
      } else if (data.action === 'play') {
        try { meta.player.playVideo(); } catch (_) {}
      } else if (data.action === 'seek') {
        // After seeking, keep the same play/pause state as teacher.
        if (data.paused === false) {
          try { meta.player.playVideo(); } catch (_) {}
        } else if (data.paused === true) {
          try { meta.player.pauseVideo(); } catch (_) {}
        }
      } else if (data.action === 'state') {
        // Apply paused state best-effort
        if (data.paused === false) {
          try { meta.player.playVideo(); } catch (_) {}
        } else if (data.paused === true) {
          try { meta.player.pauseVideo(); } catch (_) {}
        }
      }
    } finally {
      window.setTimeout(finish, 80);
    }
  }

  function handleStudentSync(data) {
    try {
      if (!data || typeof data !== 'object') return;
      if (!data.ytKey && !data.videoId) return;

      const slideIndex = (data.slideIndex == null) ? null : Number(data.slideIndex);
      if (slideIndex != null && Number.isFinite(slideIndex)) {
        const cur = (typeof getSlideIndex === 'function') ? Number(getSlideIndex()) : NaN;
        if (Number.isFinite(cur) && cur !== slideIndex) return;
      }

      refreshPlayers();

      const iframes = getStudentIframes();
      if (!iframes.length) return;

      const ytKey = String(data.ytKey || '').trim();
      const videoId = String(data.videoId || '').trim();
      const embedSrc = normalizeEmbedSrc(String(data.embedSrc || '').trim());

      let target = null;
      if (embedSrc) {
        target = iframes.find(f => normalizeEmbedSrc(String(f?.getAttribute?.('src') || '')) === embedSrc) || null;
      }
      if (ytKey) {
        target = iframes.find(f => String(f?.dataset?.ytSyncKey || '') === ytKey) || null;
      }
      if (!target && videoId) {
        target = iframes.find(f => String(f?.dataset?.ytVideoId || '') === videoId) || null;
      }
      if (!target) return;

      let meta = playersByIframe.get(target);
      if (!meta) {
        // Create on demand
        ensureEnableJsApi(target);
        ensureYouTubeApi().then((ok) => {
          if (!ok) return;
          refreshPlayers();
          meta = playersByIframe.get(target);
          if (!meta) return;
          applyToPlayer(meta, data);
        });
        return;
      }

      applyToPlayer(meta, data);
    } catch (_) {}
  }

  function initSocket() {
    socket = window.socket;
    if (!socket || !socket.on) return false;

    if (role === ROLE.STUDENT) {
      try { socket.off('media:youtube:sync', handleStudentSync); } catch (_) {}
      socket.on('media:youtube:sync', handleStudentSync);
    }

    return true;
  }

  function setupObservers() {
    try {
      if (!('MutationObserver' in window)) {
        refreshPlayers();
        return;
      }

      const targets = [];
      if (role === ROLE.TEACHER) {
        const detail = document.getElementById('slideDetail');
        const vp = document.getElementById('teacherSlideViewport');
        if (detail) targets.push(detail);
        if (vp && vp !== detail) targets.push(vp);
      } else {
        targets.push(document.body || document.documentElement);
      }

      if (!targets.length) {
        refreshPlayers();
        return;
      }

      const obs = new MutationObserver(() => {
        try { refreshPlayers(); } catch (_) {}
      });

      for (const t of targets) {
        try { obs.observe(t, { childList: true, subtree: true }); } catch (_) {}
      }

      refreshPlayers();
    } catch (_) {
      refreshPlayers();
    }
  }

  Api.init = function (opts) {
    role = String(opts?.role || '').toLowerCase().trim();
    getSlideIndex = (typeof opts?.getSlideIndex === 'function') ? opts.getSlideIndex : null;

    const ready = initSocket();
    if (!ready) {
      let tries = 0;
      const t = setInterval(() => {
        tries++;
        if (initSocket() || tries > 30) clearInterval(t);
      }, 200);
    }

    setupObservers();

    if (role === ROLE.TEACHER) {
      startTeacherSeekPoll();
    }
  };

  window.YouTubeSync = Api;
})();
