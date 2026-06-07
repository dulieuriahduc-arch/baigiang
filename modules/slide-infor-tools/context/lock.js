(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON_LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  const ICON_UNLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7-2"/></svg>';

  S.registerEditorTool({
    id: 'common.lock',
    row: 2,
    group: 'Common',
    order: 10,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const has = !!el;
      const locked = !!el?.locked;
      const btn = ctx.createIconButton({
        title: 'Khóa/Mở khóa',
        label: locked ? 'Khóa' : 'Mở',
        iconSvg: locked ? ICON_LOCK : ICON_UNLOCK
      });
      ctx.setDisabled(btn, !has);
      btn.addEventListener('click', () => {
        const cur = ctx.getSelected();
        if (!cur) return;
        cur.locked = !cur.locked;
        ctx.notifyUiChanged(true);
      });
      host.appendChild(btn);
    }
  });
})();
