// Ghepnối (Ghép nối) question module
(function(){
  'use strict';
  const GhepNoiForm = {
    label: 'Ghép Nối',
    renderStaticHtml(q, { utils }) {
      let leftArr = Array.isArray(q.left) ? q.left.slice() : [];
      let rightArr = Array.isArray(q.right) ? q.right.slice() : [];
      if (!leftArr.length || !rightArr.length) {
        const parsed = utils.normalizeOptions(q.answer).map((p) => String(p));
        if (parsed.length) {
          const leftKeys = Array.from(new Set(parsed.map((x) => String(x).split('_')[0].trim()).filter(Boolean)));
          const rightKeys = Array.from(new Set(parsed.map((x) => String(x).split('_').slice(1).join('_').trim()).filter(Boolean)));
          if (!leftArr.length) leftArr = leftKeys;
          if (!rightArr.length) rightArr = rightKeys;
        }
      }
      const rightShuffled = rightArr.slice();
      for (let k = rightShuffled.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        const tmp = rightShuffled[k];
        rightShuffled[k] = rightShuffled[r];
        rightShuffled[r] = tmp;
      }
      if (rightShuffled.length > 1) {
        const sameOrder = rightShuffled.every((v, i) => String(v) === String(rightArr[i]));
        if (sameOrder) rightShuffled.push(rightShuffled.shift());
      }
      const leftHtml = leftArr.map((lbl, i) => {
        const key = String(lbl ?? '').trim();
        return '<li class="ghep-pair" data-side="left" data-key="' + utils.escapeHtml(key) + '" style="cursor:default;"><span class="ghep-badge">' + (i + 1) + '</span><span class="ghep-text">' + utils.escapeHtml(lbl) + '</span></li>';
      }).join('');
      const rightHtml = rightShuffled.map((rt, i) => {
        const key = String(rt ?? '').trim();
        const badge = String.fromCharCode(65 + (i % 26));
        return '<li class="ghep-pair" data-side="right" data-key="' + utils.escapeHtml(key) + '" style="cursor:default;"><span class="ghep-badge">' + utils.escapeHtml(badge) + '</span><span class="ghep-text">' + utils.escapeHtml(rt) + '</span></li>';
      }).join('');
      return '<div class="ghepnoi-wrap" style="display:flex; gap:16px; align-items:flex-start;"><ul class="ghep-left" style="list-style:none; padding:0; width:48%;">' + leftHtml + '</ul><div style="width:4%;"></div><ul class="ghep-right" style="list-style:none; padding:0; width:48%;">' + rightHtml + '</ul></div>';
    }
  };
  if (typeof window !== 'undefined') window.GhepNoiForm = GhepNoiForm;
})();