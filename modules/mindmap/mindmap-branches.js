(function () {
  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripMarkers(text) {
    // Used only for width estimation.
    return String(text || '')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .trim();
  }

  function estimateLabelWidth(text, fontPx, { min = 90, max = 520, padding = 18 } = {}) {
    // Fast heuristic; avoids DOM measuring.
    const t = stripMarkers(text);
    const len = t.length;
    const fp = Math.max(12, Number(fontPx) || 14);
    // Latin-ish average width. Vietnamese diacritics still roughly similar.
    const base = len * fp * 0.56;
    const w = base + padding;
    return Math.max(min, Math.min(max, Math.round(w)));
  }

  function mkSmoothConnectorPath(x1, y1, x2, y2, dir) {
    // Gentle S-curve that starts at the parent's endpoint and lands at the child's start.
    const dx = Math.abs(x2 - x1);
    const ctrl = Math.max(40, Math.min(150, dx * 0.45));
    const c1x = x1 + dir * ctrl;
    const c2x = x2 - dir * ctrl;
    const dy = y2 - y1;
    const c1y = y1 + dy * 0.12;
    const c2y = y2 - dy * 0.12;
    return `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`;
  }

  window.MindmapBranches = {
    escapeHtml,
    estimateLabelWidth,
    mkSmoothConnectorPath
  };
})();
