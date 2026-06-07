(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  S.registerEditorTool({
    id: 'text.fontSize',
    row: 2,
    group: 'Text',
    order: 70,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = el && el.type === 'text';
      const st = ok ? (el.style || (el.style = {})) : null;

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const lab = document.createElement('span');
      lab.className = 'sli-ctrl-label';
      lab.textContent = 'Cỡ';

      const input = document.createElement('input');
      input.className = 'sli-ctrl-input';
      input.type = 'number';
      input.min = '8';
      input.max = '200';
      input.value = String(ctx.clamp(st?.fontSize ?? 60, 8, 200));
      input.disabled = !ok;

      input.addEventListener('input', () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'text') return;
        const s = cur.style || (cur.style = {});
        s.fontSize = ctx.clamp(input.value, 8, 200);
        ctx.notifyUiChanged(true);
      });

      wrap.appendChild(lab);
      wrap.appendChild(input);
      host.appendChild(wrap);
    }
  });
})();
