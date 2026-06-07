(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v7a5 5 0 0 0 10 0V4"/><path d="M5 20h14"/></svg>';

  S.registerEditorTool({
    id: 'text.underline',
    row: 2,
    group: 'Text',
    order: 30,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = el && el.type === 'text';
      const st = ok ? (el.style || (el.style = {})) : null;
      const active = !!st?.underline;
      const btn = ctx.createIconButton({ title: 'Gạch chân', label: active ? 'U✓' : 'U', iconSvg: ICON });
      ctx.setDisabled(btn, !ok);
      btn.addEventListener('click', () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'text') return;
        const s = cur.style || (cur.style = {});
        s.underline = !s.underline;
        ctx.notifyUiChanged(true);
      });
      host.appendChild(btn);
    }
  });
})();
