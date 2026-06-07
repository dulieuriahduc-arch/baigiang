/* SystemOptimizerTeacherPanel - UI mount for teacher.html sidebar
 * Depends on window.SystemOptimizer
 */

(function () {
  const SystemOptimizerTeacherPanel = {};

  function $(id) { return document.getElementById(id); }

  function setText(el, text) {
    if (!el) return;
    el.textContent = String(text || '');
  }

  function fmtN(n) {
    const v = Math.max(0, Number(n) || 0);
    return String(v);
  }

  function fmtKbps(bps) {
    const v = Math.max(0, Number(bps) || 0);
    return `${Math.round(v / 1000)} kbps`;
  }

  function fmtRes(p) {
    if (!p) return '';
    return `${p.width}×${p.height} @ ${p.fps}fps`;
  }

  SystemOptimizerTeacherPanel.mount = function mount() {
    const sel = $('optTeacherTier');
    const nEl = $('optOnlineCount');
    const recEl = $('optRecommendation');

    if (!sel || !nEl || !recEl) return;
    if (!window.SystemOptimizer) return;

    // Init UI value
    try {
      const st = window.SystemOptimizer.getState();
      sel.value = st.teacherTier || 'i5';
    } catch (_) {}

    sel.addEventListener('change', () => {
      try { window.SystemOptimizer.setTeacherTier(sel.value); } catch (_) {}
    });

    window.SystemOptimizer.onChange(() => {
      try {
        const st = window.SystemOptimizer.getState();
        const rec = window.SystemOptimizer.getRecommendations();
        const ss = rec && rec.screenShare ? rec.screenShare : null;

        setText(nEl, fmtN(st.onlineStudents));

        if (ss && ss.profile) {
          setText(recEl, `ScreenShare: ${fmtRes(ss.profile)} • video ${fmtKbps(ss.profile.vMaxBitrate)} • audio ${fmtKbps(ss.profile.aMaxBitrate)} • connect x${ss.concurrency}`);
        } else {
          setText(recEl, 'Chưa có khuyến nghị.');
        }
      } catch (_) {}
    });
  };

  window.SystemOptimizerTeacherPanel = SystemOptimizerTeacherPanel;
})();
