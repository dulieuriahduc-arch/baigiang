(function () {
  'use strict';
  const S = window.SlideInfor;
  if (!S || typeof S.registerEditorTool !== 'function') return;

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h6l2 2h10v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 11v6"/><path d="M9 14h6"/></svg>';

  function isMedia(el) {
    return !!el && (el.type === 'image' || el.type === 'video');
  }

  S.registerEditorTool({
    id: 'media.pick',
    row: 2,
    group: 'Media',
    order: 20,
    render: ({ ctx, host }) => {
      const el = ctx.getSelected();
      const ok = isMedia(el) && typeof ctx.onRequestUpload === 'function';
      const btn = ctx.createIconButton({ title: 'Chọn tệp', label: 'Tệp', iconSvg: ICON });
      ctx.setDisabled(btn, !ok);

      btn.addEventListener('click', async () => {
        const cur = ctx.getSelected();
        if (!isMedia(cur)) return;
        if (typeof ctx.onRequestUpload !== 'function') return;
        const next = await ctx.onRequestUpload({
          selectedElId: cur.id,
          oldUrl: String(cur.url || ''),
          kind: cur.type
        });
        if (next && typeof next === 'string') {
          cur.url = String(next);
          ctx.notifyUiChanged(true);
        }
      });

      host.appendChild(btn);
    }
  });
})();
