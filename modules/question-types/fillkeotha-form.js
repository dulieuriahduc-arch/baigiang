// Fillkeotha (Điền từ kéo thả) question module
(function(){
  'use strict';
  const FillKeoThaForm = {
    label: 'Điền Từ (Kéo Thả)',
    renderStaticHtml(q, { utils }) {
      const text = String(q.text ?? '');
      const parts = text.split('_');
      const numBlanks = parts.length - 1;
      let out = '<p style="margin:15px 0; line-height:1.8;">';
      parts.forEach((part, i) => {
        out += utils.escapeHtml(part);
        if (i < numBlanks) {
          out += '<span class="fill-slot" data-blank-index="' + i + '" style="cursor:default;"></span>';
        }
      });
      out += '</p>';
      const opts = utils.normalizeOptions(q.options);
      out += '<div class="fill-options" style="display:flex; flex-wrap:wrap; margin-top:15px;">'
        + opts.map((opt) => '<div class="fill-option" style="cursor:default;">' + utils.escapeHtml(opt) + '</div>').join('')
        + '</div>';
      return out;
    }
  };
  if (typeof window !== 'undefined') window.FillKeoThaForm = FillKeoThaForm;
})();