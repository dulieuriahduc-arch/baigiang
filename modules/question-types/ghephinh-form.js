// Ghephinh (Ghép hình) question module
(function(){
  'use strict';
  const GhepHinhForm = {
    label: 'Ghép Hình',
    renderStaticHtml(q, { utils }) {
      const leftImages = [];
      const rightTexts = [];
      const pairs = utils.normalizeOptions(q.answer);
      pairs.forEach((pair) => {
        const p = String(pair);
        const firstUnderscore = p.indexOf('_');
        if (firstUnderscore > 0) {
          const text = p.substring(0, firstUnderscore).trim();
          const url = p.substring(firstUnderscore + 1).trim();
          if (url) leftImages.push(url);
          if (text) rightTexts.push(text);
        }
      });
      const rightShuffled = rightTexts.slice();
      for (let k = rightShuffled.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        const tmp = rightShuffled[k];
        rightShuffled[k] = rightShuffled[r];
        rightShuffled[r] = tmp;
      }
      if (rightShuffled.length > 1) {
        const sameOrder = rightShuffled.every((v, i) => String(v) === String(rightTexts[i]));
        if (sameOrder) rightShuffled.push(rightShuffled.shift());
      }
      const leftHtml = leftImages.map((url, i) => {
        const expectedText = String(rightTexts[i] ?? '').trim();
        return '<li class="ghep-pair ghep-image" data-side="left" data-key="' + utils.escapeHtml(expectedText) + '" style="cursor:default;"><span class="ghep-badge">' + (i + 1) + '</span><span class="ghep-text"><img src="' + utils.escapeHtml(url) + '" alt="Hình ' + (i + 1) + '" onerror="this.style.display=\'none\';"></span></li>';
      }).join('');
      const rightHtml = rightShuffled.map((txt, i) => {
        const key = String(txt ?? '').trim();
        const badge = String.fromCharCode(65 + (i % 26));
        return '<li class="ghep-pair" data-side="right" data-key="' + utils.escapeHtml(key) + '" style="cursor:default;"><span class="ghep-badge">' + utils.escapeHtml(badge) + '</span><span class="ghep-text">' + utils.escapeHtml(txt) + '</span></li>';
      }).join('');
      return '<div class="ghepnoi-wrap" style="display:flex; gap:16px; align-items:flex-start;"><ul class="ghep-left" style="list-style:none; padding:0; width:48%;">' + leftHtml + '</ul><div style="width:4%;"></div><ul class="ghep-right" style="list-style:none; padding:0; width:48%;">' + rightHtml + '</ul></div>';
    }
  };
  if (typeof window !== 'undefined') window.GhepHinhForm = GhepHinhForm;
})();