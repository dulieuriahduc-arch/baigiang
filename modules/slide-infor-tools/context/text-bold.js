(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 5h7a4 4 0 0 1 0 8H7z"/><path d="M7 13h8a4 4 0 0 1 0 8H7z"/></svg>';

  S.registerEditorTool({
    id: 'text.bold',
    row: 2,
    group: 'Text',
    order: 10,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = el && el.type === 'text';
      const st = ok ? (el.style || (el.style = {})) : null;
      const active = !!st?.bold;
      const btn = ctx.createIconButton({ title: 'Đậm', label: active ? 'B✓' : 'B', iconSvg: ICON });
      ctx.setDisabled(btn, !ok);
      btn.addEventListener('click', () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'text') return;
        const s = cur.style || (cur.style = {});
        s.bold = !s.bold;
        ctx.notifyUiChanged(true);
      });
      host.appendChild(btn);
    }
  });
})();
