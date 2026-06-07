(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  S.registerEditorTool({
    id: 'shape.fill',
    row: 2,
    group: 'Shape',
    order: 20,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = el && el.type === 'shape';
      const st = ok ? (el.style || (el.style = {})) : null;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const lab = document.createElement('span');
      lab.className = 'sli-ctrl-label';
      lab.textContent = 'Fill';

      const input = document.createElement('input');
      input.className = 'sli-ctrl-input';
      input.type = 'color';
      input.value = ctx.safeCssColor(st?.fill, '#e2e8f0');
      input.disabled = !ok;

      input.addEventListener('input', () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'shape') return;
        const s = cur.style || (cur.style = {});
        s.fill = String(input.value || '').trim();
        ctx.notifyUiChanged(true);
      });

      wrap.appendChild(lab);
      wrap.appendChild(input);
      host.appendChild(wrap);
    }
  });
})();
