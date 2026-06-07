// Sort question module
(function(){
  'use strict';
  const SortForm = {
    label: 'Sắp xếp thứ tự',
    renderStaticHtml(q, { utils }) {
      let sortItems = [];
      const opts = utils.normalizeOptions(q.options);
      if (opts.length) {
        sortItems = opts.slice();
      } else {
        const ansItems = utils.normalizeOptions(q.answer);
        if (ansItems.length) sortItems = ansItems.slice();
      }
      for (let k = sortItems.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        const tmp = sortItems[k];
        sortItems[k] = sortItems[r];
        sortItems[r] = tmp;
      }
      return '<div style="display:flex;gap:16px;align-items:flex-start;">'
        + '<div style="flex:1;display:flex;flex-direction:column;gap:8px;">'
        + sortItems.map(opt => '<div style="display:flex;align-items:center;background:#fff;border:2px solid #e2e8f0;border-radius:8px;padding:10px 14px;gap:8px;">'
          + '<span style="flex:1;">' + utils.escapeHtml(opt) + '</span>'
          + '<span style="flex:0 0 36px;height:36px;display:flex;align-items:center;justify-content:center;background:#2c6faa;color:#fff;border-radius:6px;font-size:0.85rem;">&#9654;</span>'
          + '</div>').join('')
        + '</div>'
        + '<div style="flex:1;min-height:120px;border:2px dashed #3b82f6;border-radius:12px;padding:16px;background:#f8fbff;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-style:italic;font-size:1.3em;">Vùng chứa</div>'
        + '</div>';
    }
  };
  if (typeof window !== 'undefined') window.SortForm = SortForm;
})();