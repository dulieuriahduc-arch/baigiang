(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  S.registerEditorTool({
    id: 'shape.strokeWidth',
    row: 2,
    group: 'Shape',
    order: 40,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = el && el.type === 'shape';
      const st = ok ? (el.style || (el.style = {})) : null;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const lab = document.createElement('span');
      lab.className = 'sli-ctrl-label';
      lab.textContent = 'Dày';

      const input = document.createElement('input');
      input.className = 'sli-ctrl-input';
      input.type = 'number';
      input.min = '0';
      input.max = '20';
      input.value = String(ctx.clamp(st?.strokeWidth ?? 2, 0, 20));
      input.disabled = !ok;

      input.addEventListener('input', () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'shape') return;
        const s = cur.style || (cur.style = {});
        s.strokeWidth = ctx.clamp(input.value, 0, 20);
        ctx.notifyUiChanged(true);
      });

      wrap.appendChild(lab);
      wrap.appendChild(input);
      host.appendChild(wrap);
    }
  });
})();
