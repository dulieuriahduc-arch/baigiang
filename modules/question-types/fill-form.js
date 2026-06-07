// Fill-in-the-blank question module
(function(){
  'use strict';
  const FillForm = {
    label: 'Điền Từ',
    renderStaticHtml(q, { utils }) {
      const srcText = (q.text !== undefined && q.text !== null) ? String(q.text) : '';
      const parts = srcText.split('_');
      const numBlanks = parts.length - 1;
      if (numBlanks <= 0) return '';
      let out = '<p style="margin:15px 0; line-height:1.8;">';
      parts.forEach((part, i) => {
        out += utils.escapeHtml(part);
        if (i < numBlanks) {
          out += '<span class="fill-slot" data-blank-index="' + i + '" style="cursor:default;"></span>';
        }
      });
      out += '</p>';
      return out;
    },
    renderInteractiveInto(host, q, { utils, name, onChange }) {
      const srcText = (q.text !== undefined && q.text !== null) ? String(q.text) : '';
      const parts = srcText.split('_');
      const numBlanks = parts.length - 1;
      if (numBlanks <= 0) {
        host.innerHTML = '';
        return { getAnswer() { return null; } };
      }
      const groupName = String(name || ('qt_fill_' + Math.random().toString(36).slice(2)));
      let html = '<div class="qt-fill" style="margin:10px 0; line-height:1.8; font-weight:700;">';
      parts.forEach((part, i) => {
        html += utils.escapeHtml(part);
        if (i < numBlanks) {
          html += ` <input type="text" data-blank-index="${i}" name="${utils.escapeHtml(groupName)}_${i}" style="display:inline-block; min-width:120px; max-width:220px; padding:8px 10px; border-radius:10px; border:1px solid rgba(148,163,184,0.9); margin:0 6px; font-weight:800;" /> `;
        }
      });
      html += '</div>';
      host.innerHTML = html;
      const getAnswer = () => {
        const vals = [];
        host.querySelectorAll('input[type="text"][data-blank-index]').forEach((inp) => {
          vals.push(String(inp.value || '').trim());
        });
        if (vals.length === 0) return null;
        return (vals.length === 1) ? vals[0] : vals;
      };
      const onChangeSafe = (typeof onChange === 'function') ? onChange : null;
      if (onChangeSafe) {
        host.querySelectorAll('input[type="text"]').forEach((inp) => {
          inp.addEventListener('input', () => onChangeSafe(getAnswer()));
        });
      }
      return { getAnswer };
    }
  };
  if (typeof window !== 'undefined') window.FillForm = FillForm;
})();