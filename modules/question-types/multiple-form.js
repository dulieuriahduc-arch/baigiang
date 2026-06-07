// Multiple choice question module
(function(){
  'use strict';
  const MultipleForm = {
    label: 'Nhiều Đáp Án',
    renderStaticHtml(q, { utils }) {
      const opts = utils.normalizeOptions(q.options);
      return `<div class="options-list">${opts.map((o, i) => {
        const parsed = window.OptionImageHelper?.parseOption(o) || { text: o, image: '' };
        const hasImg = !!parsed.image;
        let content = utils.escapeHtml(parsed.text);
        if (hasImg) {
          content = `<span style="display:inline-flex;align-items:center;gap:6px;"><img src="${utils.escapeHtml(parsed.image)}" style="max-height:36px;max-width:60px;border-radius:4px;object-fit:contain;cursor:pointer;" onclick="window.OptionImageHelper?.showImagePopup(this.src,event)" onerror="this.style.display='none'">${content ? `<span>${content}</span>` : ''}</span>`;
        }
        return `<div class="opt-item${hasImg ? ' has-image' : ''}" data-idx="${i}" style="cursor:default;"><input type="checkbox" disabled style="pointer-events:none;"><span>${content}</span></div>`;
      }).join('')}</div>`;
    },
    renderInteractiveInto(host, q, { utils, name, onChange }) {
      const opts = utils.normalizeOptions(q.options);
      const groupName = String(name || ('qt_multi_' + Math.random().toString(36).slice(2)));
      host.innerHTML = `<div class="options-list">${opts.map((o, i) => {
        const parsed = window.OptionImageHelper?.parseOption(o) || { text: o, image: '' };
        const hasImg = !!parsed.image;
        let content = utils.escapeHtml(parsed.text);
        if (hasImg) {
          content = `<span style="display:inline-flex;align-items:center;gap:6px;"><img src="${utils.escapeHtml(parsed.image)}" style="max-height:40px;max-width:70px;border-radius:4px;object-fit:contain;cursor:pointer;" onclick="window.OptionImageHelper?.showImagePopup(this.src,event);event.stopPropagation();" onerror="this.style.display='none'">${content ? `<span>${content}</span>` : ''}</span>`;
        }
        return `<label class="opt opt-item${hasImg ? ' has-image' : ''}" data-idx="${i}" style="display:flex; gap:10px; align-items:flex-start; cursor:pointer; user-select:none; margin:6px 0;"><input type="checkbox" name="${utils.escapeHtml(groupName)}" value="${i}"><span>${content}</span></label>`;
      }).join('')}</div>`;
      const getAnswer = () => {
        const picked = [];
        host.querySelectorAll('input[type="checkbox"]:checked').forEach((el) => {
          const v = Number(el.value);
          if (Number.isFinite(v)) picked.push(v);
        });
        return picked;
      };
      const onChangeSafe = (typeof onChange === 'function') ? onChange : null;
      if (onChangeSafe) {
        host.querySelectorAll('input[type="checkbox"]').forEach((inp) => {
          inp.addEventListener('change', () => onChangeSafe(getAnswer()));
        });
      }
      return { getAnswer };
    }
  };
  if (typeof window !== 'undefined') window.MultipleForm = MultipleForm;
})();