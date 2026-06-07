/* global window, document */

(function () {
  'use strict';

  const listeners = new Set();

  function safeCall(fn) {
    try { fn && fn(); } catch (_) {}
  }

  function getVisibility() {
    try {
      return String(document.visibilityState || 'visible');
    } catch (_) {
      return 'visible';
    }
  }

  function hasFocusSafe() {
    try {
      return typeof window.hasFocus === 'function' ? !!window.hasFocus() : true;
    } catch (_) {
      return true;
    }
  }

  function getState() {
    const visibility = getVisibility();
    const focused = hasFocusSafe();
    let level = 'active';
    if (visibility !== 'visible') level = 'hidden';
    else if (!focused) level = 'idle';
    return { visibility, focused, level, ts: Date.now() };
  }

  let lastState = getState();

  function notify() {
    const next = getState();
    const changed = (next.visibility !== lastState.visibility) || (next.focused !== lastState.focused);
    lastState = next;
    if (!changed) return;
    for (const cb of Array.from(listeners)) {
      safeCall(() => cb(lastState));
    }
  }

  // Track page activity
  safeCall(() => document.addEventListener('visibilitychange', notify));
  safeCall(() => window.addEventListener('focus', notify));
  safeCall(() => window.addEventListener('blur', notify));

  function onChange(cb) {
    if (typeof cb !== 'function') return () => {};
    listeners.add(cb);
    safeCall(() => cb(lastState));
    return () => listeners.delete(cb);
  }

  /**
   * Create an interval that adapts to page activity.
   *
   * Options:
   * - getIntervalMs(state): number (preferred)
   * - activeMs / inactiveMs / hiddenMs: numbers (fallback)
   * - runImmediatelyOnStart: boolean
   */
  function createManagedInterval(fn, opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const tick = typeof fn === 'function' ? fn : () => {};

    let enabled = true;
    let timer = null;
    let unsubscribe = null;

    const resolveIntervalMs = (state) => {
      try {
        if (typeof options.getIntervalMs === 'function') {
          const v = Number(options.getIntervalMs(state));
          if (Number.isFinite(v) && v >= 0) return v;
        }
      } catch (_) {}

      const activeMs = Number(options.activeMs);
      const inactiveMs = Number(options.inactiveMs);
      const hiddenMs = Number(options.hiddenMs);

      if (state.level === 'hidden') {
        return Number.isFinite(hiddenMs) ? hiddenMs : (Number.isFinite(inactiveMs) ? inactiveMs : 20000);
      }
      if (state.level === 'idle') {
        return Number.isFinite(inactiveMs) ? inactiveMs : 15000;
      }
      return Number.isFinite(activeMs) ? activeMs : 5000;
    };

    const clear = () => {
      if (timer) {
        try { window.clearTimeout(timer); } catch (_) {}
        timer = null;
      }
    };

    const scheduleNext = () => {
      if (!enabled) return;
      clear();
      const state = lastState;
      const ms = Math.max(0, resolveIntervalMs(state));
      timer = window.setTimeout(() => {
        if (!enabled) return;
        safeCall(tick);
        scheduleNext();
      }, ms);
    };

    const start = () => {
      if (unsubscribe) return;
      enabled = true;
      unsubscribe = onChange(() => scheduleNext());
      if (options.runImmediatelyOnStart) safeCall(tick);
      scheduleNext();
    };

    const stop = () => {
      enabled = false;
      clear();
      if (unsubscribe) {
        try { unsubscribe(); } catch (_) {}
        unsubscribe = null;
      }
    };

    return {
      start,
      stop,
      setEnabled: (v) => {
        enabled = !!v;
        if (enabled) scheduleNext();
        else clear();
      }
    };
  }

  window.SystemActivity = {
    getState: () => ({ ...lastState }),
    onChange,
    createManagedInterval
  };
})();
