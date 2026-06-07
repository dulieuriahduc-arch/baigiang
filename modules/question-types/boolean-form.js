// Boolean (True/False) question module
(function(){
  'use strict';
  const BooleanForm = {
    label: 'Đúng/Sai',
    renderStaticHtml(_q, { utils }) {
      return `<div class="options-list"><div class="opt-item" data-val="true" style="cursor:default;"><input type="radio" disabled style="pointer-events:none;"><span>${utils.escapeHtml('Đúng')}</span></div><div class="opt-item" data-val="false" style="cursor:default;"><input type="radio" disabled style="pointer-events:none;"><span>${utils.escapeHtml('Sai')}</span></div></div>`;
    },
    renderInteractiveInto(host, _q, { utils, name, onChange }) {
      const groupName = String(name || ('qt_bool_' + Math.random().toString(36).slice(2)));
      host.innerHTML = `<div class="options-list"><label class="opt opt-item" data-val="true" style="display:flex; gap:10px; align-items:flex-start; cursor:pointer; user-select:none; margin:6px 0;"><input type="radio" name="${utils.escapeHtml(groupName)}" value="true"><span>${utils.escapeHtml('Đúng')}</span></label><label class="opt opt-item" data-val="false" style="display:flex; gap:10px; align-items:flex-start; cursor:pointer; user-select:none; margin:6px 0;"><input type="radio" name="${utils.escapeHtml(groupName)}" value="false"><span>${utils.escapeHtml('Sai')}</span></label></div>`;
      const getAnswer = () => {
        const el = host.querySelector('input[type="radio"]:checked');
        if (!el) return null;
        return String(el.value) === 'true';
      };
      const onChangeSafe = (typeof onChange === 'function') ? onChange : null;
      if (onChangeSafe) {
        host.querySelectorAll('input[type="radio"]').forEach((inp) => {
          inp.addEventListener('change', () => onChangeSafe(getAnswer()));
        });
      }
      return { getAnswer };
    }
  };
  if (typeof window !== 'undefined') window.BooleanForm = BooleanForm;
})();