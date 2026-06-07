(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16"/><path d="M10 10h10"/><path d="M4 14h16"/><path d="M10 18h10"/></svg>';

  S.registerEditorTool({
    id: 'text.align.right',
    row: 2,
    group: 'Text',
    order: 60,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = el && el.type === 'text';
      const st = ok ? (el.style || (el.style = {})) : null;
      const active = String(st?.align || '') === 'right';
      const btn = ctx.createIconButton({ title: 'Canh phải', label: active ? 'Phải✓' : 'Phải', iconSvg: ICON });
      ctx.setDisabled(btn, !ok);
      btn.addEventListener('click', () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'text') return;
        const s = cur.style || (cur.style = {});
        s.align = 'right';
        ctx.notifyUiChanged(true);
      });
      host.appendChild(btn);
    }
  });
})();
