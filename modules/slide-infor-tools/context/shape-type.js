(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  S.registerEditorTool({
    id: 'shape.type',
    row: 2,
    group: 'Shape',
    order: 10,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = el && el.type === 'shape';

      const wrap = document.createElement('div');
      wrap.className = 'sli-toolctrl' + (ok ? '' : ' is-disabled');

      const lab = document.createElement('span');
      lab.className = 'sli-ctrl-label';
      lab.textContent = 'Loại';

      const sel = document.createElement('select');
      sel.className = 'sli-ctrl-input';
      sel.disabled = !ok;

      const opt1 = document.createElement('option');
      opt1.value = 'rect';
      opt1.textContent = 'Rect';
      const opt2 = document.createElement('option');
      opt2.value = 'ellipse';
      opt2.textContent = 'Ellipse';
      sel.appendChild(opt1);
      sel.appendChild(opt2);

      sel.value = ok ? String(el.shape || 'rect') : 'rect';

      sel.addEventListener('change', () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'shape') return;
        cur.shape = String(sel.value || 'rect');
        ctx.notifyUiChanged(true);
      });

      wrap.appendChild(lab);
      wrap.appendChild(sel);
      host.appendChild(wrap);
    }
  });
})();
