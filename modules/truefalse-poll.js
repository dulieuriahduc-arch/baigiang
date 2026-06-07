/* True/False quick poll module (used by chat.js)
 * Exposes: window.TrueFalsePollModule
 */
(function () {
  function safeText(s) {
    return String(s ?? '').replace(/\s+/g, ' ').trim();
  }

  function clamp(s, n) {
    const t = safeText(s);
    if (!t) return '';
    return t.length > n ? t.slice(0, n) : t;
  }

  function promptCreate() {
    const title = clamp(prompt('Nhập tiêu đề câu hỏi Đúng/Sai:'), 200);
    if (!title) return null;

    const ok = confirm('Đáp án đúng là “Đúng”?\nOK = Đúng\nCancel = Sai');
    return { title, correct: !!ok };
  }

  function formatMs(ms) {
    const n = Math.max(0, Number(ms) || 0);
    if (n < 1000) return `${n} ms`;
    const s = n / 1000;
    if (s < 60) return `${s.toFixed(2)} s`;
    const m = Math.floor(s / 60);
    const r = (s - m * 60).toFixed(1);
    return `${m}m ${r}s`;
  }

  function renderPie(percentCorrect) {
    const pc = Math.max(0, Math.min(100, Number(percentCorrect) || 0));
    const wrong = 100 - pc;

    // Uses existing palette values already present in chat module CSS.
    const bg = `conic-gradient(#667eea 0 ${pc}%, #e2e8f0 ${pc}% 100%)`;

    return {
      background: bg,
      text: `${pc.toFixed(0)}% đúng / ${wrong.toFixed(0)}% sai`
    };
  }

  window.TrueFalsePollModule = {
    promptCreate,
    formatMs,
    renderPie
  };
})();
