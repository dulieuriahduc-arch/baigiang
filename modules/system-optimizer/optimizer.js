/* SystemOptimizer - central adaptive tuning helper
 * Teacher sets machine tier; student count is derived from Socket.IO studentList.
 * Modules can query recommended params (currently used by ScreenShareTeacher).
 */

(function () {
  const SystemOptimizer = {};

  const STORAGE_KEY = 'sysopt.teacherTier.v1';

  const state = {
    teacherTier: 'i5', // 'i3' | 'i5' | 'i7'
    onlineStudents: 0,
    lastUpdatedAtMs: Date.now()
  };

  const listeners = new Set();

  function clampTier(raw) {
    const t = String(raw || '').trim().toLowerCase();
    if (t === 'i3' || t === 'i5' || t === 'i7') return t;
    return 'i5';
  }

  function safeGetLocalStorage(key) {
    try { return window.localStorage ? window.localStorage.getItem(key) : null; } catch (_) { return null; }
  }

  function safeSetLocalStorage(key, value) {
    try { if (window.localStorage) window.localStorage.setItem(key, String(value)); } catch (_) {}
  }

  function emitChange() {
    state.lastUpdatedAtMs = Date.now();
    for (const fn of listeners) {
      try { fn(SystemOptimizer.getState()); } catch (_) {}
    }
  }

  function setTeacherTier(tier) {
    const next = clampTier(tier);
    if (state.teacherTier === next) return;
    state.teacherTier = next;
    safeSetLocalStorage(STORAGE_KEY, next);
    emitChange();
  }

  function setOnlineStudents(n) {
    const v = Math.max(0, Number(n) || 0);
    if (state.onlineStudents === v) return;
    state.onlineStudents = v;
    emitChange();
  }

  function deriveOnlineStudentsFromStudentList(list) {
    const arr = Array.isArray(list) ? list : [];
    let c = 0;
    for (const s of arr) {
      if (!s || typeof s !== 'object') continue;
      if (s.online === false) continue;
      c += 1;
    }
    return c;
  }

  // Recommendation model:
  // - P2P screen-share scales poorly, so for large N we prioritize low bitrate/FPS.
  // - Teacher tier adjusts concurrency and headroom.
  function getScreenShareRecommendation() {
    const n = Math.max(0, Number(state.onlineStudents) || 0);
    const tier = state.teacherTier;

    // Base profiles by audience size
    let prof;
    if (n <= 15) prof = { label: 'HD (<=15)', width: 1280, height: 720, fps: 30, vMaxBitrate: 2500000, aMaxBitrate: 96000 };
    else if (n <= 30) prof = { label: 'Balanced (<=30)', width: 1280, height: 720, fps: 20, vMaxBitrate: 1500000, aMaxBitrate: 80000 };
    else if (n <= 60) prof = { label: 'SD (<=60)', width: 854, height: 480, fps: 15, vMaxBitrate: 900000, aMaxBitrate: 72000 };
    else if (n <= 90) prof = { label: 'Low (61-90)', width: 640, height: 360, fps: 12, vMaxBitrate: 550000, aMaxBitrate: 64000 };
    else prof = { label: 'Ultra (91+)', width: 480, height: 270, fps: 10, vMaxBitrate: 380000, aMaxBitrate: 56000 };

    // Concurrency: i7 can handle a bit more burst during connect.
    let concurrency = (n >= 60) ? 6 : 4;
    if (tier === 'i3') concurrency = (n >= 60) ? 4 : 3;
    if (tier === 'i7') concurrency = (n >= 60) ? 7 : 5;

    return {
      profile: prof,
      concurrency
    };
  }

  function initFromStorage() {
    const saved = safeGetLocalStorage(STORAGE_KEY);
    if (saved) state.teacherTier = clampTier(saved);
  }

  SystemOptimizer.init = function init(opts) {
    initFromStorage();

    const socket = opts && opts.socket;
    if (socket && typeof socket.on === 'function') {
      socket.on('studentList', (list) => {
        try {
          setOnlineStudents(deriveOnlineStudentsFromStudentList(list));
        } catch (_) {}
      });
    }

    emitChange();
  };

  SystemOptimizer.onChange = function onChange(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    try { fn(SystemOptimizer.getState()); } catch (_) {}
    return () => {
      try { listeners.delete(fn); } catch (_) {}
    };
  };

  SystemOptimizer.getState = function getState() {
    return {
      teacherTier: state.teacherTier,
      onlineStudents: state.onlineStudents,
      lastUpdatedAtMs: state.lastUpdatedAtMs
    };
  };

  SystemOptimizer.setTeacherTier = setTeacherTier;

  SystemOptimizer.getRecommendations = function getRecommendations() {
    return {
      screenShare: getScreenShareRecommendation()
    };
  };

  window.SystemOptimizer = SystemOptimizer;
})();
