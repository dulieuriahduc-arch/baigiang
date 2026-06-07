(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  S.registerEditorTool({
    id: 'text.color',
    row: 2,
    group: 'Text',
    order: 80,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = el && el.type === 'text';
      const st = ok ? (el.style || (el.style = {})) : null;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const lab = document.createElement('span');
      lab.className = 'sli-ctrl-label';
      lab.textContent = 'Màu';

      const input = document.createElement('input');
      input.className = 'sli-ctrl-input';
      input.type = 'color';
      input.value = ctx.safeCssColor(st?.color, '#0f172a');
      input.disabled = !ok;

      input.addEventListener('input', () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'text') return;
        const s = cur.style || (cur.style = {});
        s.color = String(input.value || '').trim();
        ctx.notifyUiChanged(true);
      });

      wrap.appendChild(lab);
      wrap.appendChild(input);
      host.appendChild(wrap);
    }
  });
})();
