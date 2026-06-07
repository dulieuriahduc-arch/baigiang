(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M7 9h10"/><path d="M7 15h10"/></svg>';

  S.registerEditorTool({
    id: 'image.fit',
    row: 2,
    group: 'Media',
    order: 30,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = el && el.type === 'image';
      const mode = ok ? String(el.objectFit || 'contain') : 'contain';
      const btn = ctx.createIconButton({
        title: 'Đổi chế độ fit (contain/cover)',
        label: mode === 'cover' ? 'Cover' : 'Contain',
        iconSvg: ICON
      });
      ctx.setDisabled(btn, !ok);
      btn.addEventListener('click', () => {
        const cur = ctx.getSelected();
        if (!cur || cur.type !== 'image') return;
        cur.objectFit = (String(cur.objectFit || 'contain') === 'cover') ? 'contain' : 'cover';
        ctx.notifyUiChanged(true);
      });
      host.appendChild(btn);
    }
  });
})();
