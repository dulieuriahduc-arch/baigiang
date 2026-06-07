// Sắp xếp câu (Sentence ordering) question module
(function(){
  'use strict';
  const SapXepCauForm = {
    label: 'Sắp xếp câu',
    renderStaticHtml(q, { utils }) {
      let sentence = '';
      if (typeof q.answer === 'string' && q.answer.trim()) {
        sentence = q.answer.trim();
      } else if (Array.isArray(q.answer)) {
        sentence = q.answer.map(x => String(x)).join(' ').trim();
      } else {
        const optLines = utils.normalizeOptions(q.options);
        if (optLines.length === 1) sentence = String(optLines[0]).trim();
        else if (optLines.length > 1) sentence = optLines.join(' ').trim();
      }

      let words = [];
      if (sentence.includes('/')) {
        words = sentence.split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean);
      } else {
        words = sentence.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
      }

      // Shuffle words
      const shuffled = words.slice();
      for (let k = shuffled.length - 1; k > 0; k--) {
        const r = Math.floor(Math.random() * (k + 1));
        [shuffled[k], shuffled[r]] = [shuffled[r], shuffled[k]];
      }

      return `
        <ul class="sortable-list sapxepcau-preview" style="list-style:none; padding:0; display:flex; flex-wrap:wrap; gap:8px;">
          ${shuffled.map(w => `<li class="sortable-item sapxepcau-word" style="cursor:default; white-space:nowrap; background:#f1f5f9; padding:8px 12px; border-radius:6px; border:1px solid #e2e8f0;">${utils.escapeHtml(w)}</li>`).join('')}
        </ul>
      `;
    }
  };
  if (typeof window !== 'undefined') window.SapXepCauForm = SapXepCauForm;
})();
