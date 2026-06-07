(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 5h8"/><path d="M6 19h8"/><path d="M14 5l-4 14"/></svg>';

  S.registerEditorTool({
    id: 'text.italic',
    row: 2,
    group: 'Text',
    order: 20,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = el && el.type === 'text';
      const st = ok ? (el.style || (el.style = {})) : null;
      const active = !!st?.italic;
      const btn = ctx.createIconButton({ title: 'Nghiêng', label: active ? 'I✓' : 'I', iconSvg: ICON });
      ctx.setDisabled(btn, !ok);
      btn.addEventListener('click', () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'text') return;
        const s = cur.style || (cur.style = {});
        s.italic = !s.italic;
        ctx.notifyUiChanged(true);
      });
      host.appendChild(btn);
    }
  });
})();
